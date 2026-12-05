from collections import deque
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(
    r"D:\HuaweiMoveData\Users\李彤\Documents\xwechat_files"
    r"\wxid_9dlsfunuybhf11_2504\temp\RWTemp\2026-11"
    r"\9e20f478899dc29eb19741386f9343c8"
    r"\414b28fa059ca7df88358464457ecc0e.png"
)
OUT = ROOT / "public" / "celestial"

CROPS = {
    "portal-tech": (18, 20, 218, 312),
    "portal-education": (230, 20, 436, 312),
    "portal-culture": (440, 20, 646, 312),
    "portal-society": (650, 20, 856, 312),
    "portal-life": (840, 20, 1046, 312),
    "portal-art": (1018, 20, 1236, 320),
    "portal-trending": (1176, 4, 1530, 324),
    "star-gate": (12, 328, 600, 663),
    "orbit-rings": (542, 325, 756, 585),
    "knowledge-tree": (745, 328, 1162, 632),
    "knowledge-sprout": (1128, 348, 1354, 566),
    "light-tunnel": (12, 608, 472, 1008),
    "nebula-wisp": (394, 638, 760, 846),
    "crystal-world": (1320, 820, 1530, 1020),
}


def remove_connected_white(image: Image.Image, tolerance: int = 18) -> Image.Image:
    rgba = image.convert("RGBA")
    pixels = rgba.load()
    width, height = rgba.size
    visited = bytearray(width * height)
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))

    while queue:
        x, y = queue.popleft()
        index = y * width + x
        if visited[index]:
            continue
        visited[index] = 1
        red, green, blue, alpha = pixels[x, y]
        if alpha == 0:
            continue
        if min(red, green, blue) < 255 - tolerance:
            continue

        pixels[x, y] = (red, green, blue, 0)
        if x > 0:
            queue.append((x - 1, y))
        if x + 1 < width:
            queue.append((x + 1, y))
        if y > 0:
            queue.append((x, y - 1))
        if y + 1 < height:
            queue.append((x, y + 1))

    return rgba


def matte_portal(image: Image.Image) -> Image.Image:
    rgba = image.convert("RGBA")
    pixels = rgba.load()
    width, height = rgba.size
    background = bytearray(width * height)
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))

    # Remove the connected warm-white studio field, including pale haze.
    while queue:
        x, y = queue.popleft()
        index = y * width + x
        if background[index]:
            continue
        background[index] = 1
        red, green, blue, alpha = pixels[x, y]
        if alpha == 0:
            continue
        if min(red, green, blue) < 214 or max(red, green, blue) - min(red, green, blue) > 24:
            continue

        pixels[x, y] = (red, green, blue, 0)
        if x > 0:
            queue.append((x - 1, y))
        if x + 1 < width:
            queue.append((x + 1, y))
        if y > 0:
            queue.append((x, y - 1))
        if y + 1 < height:
            queue.append((x, y + 1))

    # Keep only the actual arch. Detached orbit fragments, neighboring pillars
    # and decorative wisps from the source sheet are not part of the portal.
    source_alpha = rgba.getchannel("A")
    foreground = bytearray(
        1 if source_alpha.getpixel((x, y)) > 18 else 0
        for y in range(height)
        for x in range(width)
    )
    visited = bytearray(width * height)
    largest: list[int] = []

    for y in range(height):
        for x in range(width):
            index = y * width + x
            if not foreground[index] or visited[index]:
                continue

            component: list[int] = []
            pending = deque([(x, y)])
            visited[index] = 1
            while pending:
                point_x, point_y = pending.popleft()
                point_index = point_y * width + point_x
                component.append(point_index)
                for offset_y in (-1, 0, 1):
                    for offset_x in (-1, 0, 1):
                        next_x = point_x + offset_x
                        next_y = point_y + offset_y
                        if not (0 <= next_x < width and 0 <= next_y < height):
                            continue
                        next_index = next_y * width + next_x
                        if visited[next_index] or not foreground[next_index]:
                            continue
                        visited[next_index] = 1
                        pending.append((next_x, next_y))
            if len(component) > len(largest):
                largest = component

    component_mask = Image.new("L", (width, height), 0)
    component_pixels = component_mask.load()
    for index in largest:
        component_pixels[index % width, index // width] = 255

    # A one-pixel contract plus a soft edge removes leftover white fringes
    # without flattening the painted frame.
    alpha = ImageChops.multiply(source_alpha, component_mask)
    alpha = alpha.filter(ImageFilter.MinFilter(3))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.55))
    rgba.putalpha(alpha)

    # Crop the transparent margin so each arch fills the intended slot.
    visible = alpha.point(lambda value: 255 if value > 10 else 0)
    box = visible.getbbox()
    if box:
        left, top, right, bottom = box
        rgba = rgba.crop(
            (
                max(0, left - 2),
                max(0, top - 2),
                min(width, right + 2),
                min(height, bottom + 2),
            )
        )
    return rgba


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    atlas = Image.open(SOURCE)
    atlas.save(OUT / "element-atlas.png", optimize=True)

    for name, crop in CROPS.items():
        image = atlas.crop(crop)
        if name.startswith("portal-"):
            matte_portal(image).save(OUT / f"{name}-matte.png", optimize=True)
            continue
        image = remove_connected_white(image)
        image.save(OUT / f"{name}.png", optimize=True)


if __name__ == "__main__":
    main()
