from collections import deque
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parent
SOURCE = WORKSPACE / "星球"
OUT = ROOT / "public" / "celestial" / "planets"
PREVIEW = ROOT / "shots" / "planet-cutout-preview.jpg"

NAMES = {
    "url_1795529608_08015279_c1a43ad8.png": "nebula-shard",
    "url_1795530400_0b46e328_77a63622.png": "amber-crater",
    "url_1795530446_5f8715e9_114135a4.png": "glacial-swirl",
    "url_1795530577_ff6a58c4_5a7bb975.png": "jupiter-bands",
    "url_1795530748_cfad17a8_ef4d9e44.png": "rose-quartz",
    "url_1795530815_c6923389_54d2a462.png": "blush-cloud",
    "url_1795530861_b9b72bca_4c092923.png": "aqua-turquoise",
    "url_1795530938_5f466f3b_23d411b1.png": "ivory-halo",
    "url_1795530995_8f076593_76e94dc2.png": "amethyst-cloud",
    "url_1795531039_4af79f2c_b739d3ea.png": "blue-rose-cloud",
    "url_1795531172_8152bf5e_b1c7df2e.png": "ice-mist",
    "url_1795531201_ae1a1974_f678a11d.png": "violet-rings",
    "url_1795531258_79eaac46_a67d242c.png": "glacier-rings",
    "url_1795531365_a3cd5ad4_2fb84ce1.png": "earth-gold-rings",
    "url_1795531431_095d02d2_e4a3385c.png": "opal-rings",
    "url_1795531563_d7ed30bb_7d9b926e.png": "pastel-rings",
    "url_1795531754_6f7f3cbc_c8b8de99.png": "azure-rings",
    "url_1795533514_91100809_5dbe04e4.png": "pearl-gold-rings",
    "url_1795533912_0f4af804_36cc344f.png": "ember-crystal",
    "url_1795534164_544aa44b_2f4a4f44.png": "rose-aurora-rings",
    "url_1795534272_32df2fa7_c6be1e0c.png": "emerald-gold",
    "url_1795534355_4d8761be_ac48115b.png": "moonstone-rings",
    "url_1795701890_e495ede4_3265dceb.png": "copper-swirl",
    "url_1795702078_a81ad88a_82e96647.png": "lavender-mist",
    "url_1795702199_e4705d05_7983c820.png": "solar-molten",
    "url_1795702366_2ea00c21_82541332.png": "seafoam-cloud",
    "url_1795702517_676a13d4_2541f4a2.png": "peach-bands",
    "url_1795702717_538fbce9_1f286fdb.png": "aurora-current",
    "url_1795702777_a3a52e3d_7aae72e2.png": "jade-rings",
    "url_1795703030_aeea01cb_b3c2218f.png": "rose-flare",
    "url_1795705425_3cdd2272_58b0025f.png": "rust-moon",
    "url_1795705468_99ba5ad8_af70f709.png": "earth-blue",
    "url_1795705528_28db7a91_53f8da45.png": "mars-dust",
    "url_1795705562_da5dd8c3_fb417ebe.png": "banded-giant",
    "url_1795705607_5ed6a09b_63c760ad.png": "classic-saturn",
    "url_1795705747_3181a6f2_874176ec.png": "cream-world",
    "url_1795705798_030d9c1d_0248ef08.png": "cyan-world",
    "url_1795705836_8c194eea_efe8131c.png": "cobalt-world",
    "url_1795705925_ded12da4_8a81a98f.png": "mineral-bands",
    "url_1795705995_7ac21d80_3ef3469b.png": "molten-craters",
    "url_1795706082_6a199496_4bb72fc1.png": "frost-cloud",
    "url_1795706152_7eb986d4_1a58906e.png": "lilac-rings",
    "url_1795706381_4c76295d_74f2c1c6.png": "lavender-cloud",
    "url_1795706427_6b23ef13_2f6f28d8.png": "deep-ocean",
}

OPAQUE_LIGHT_BACKGROUND = {
    "url_1795705425_3cdd2272_58b0025f.png",
}


def remove_light_background(image: Image.Image) -> Image.Image:
    """Cut one otherwise opaque planet away from its near-white studio field."""
    width, height = image.size
    red, green, blue = image.convert("RGB").split()
    minimum = ImageChops.darker(ImageChops.darker(red, green), blue)
    maximum = ImageChops.lighter(ImageChops.lighter(red, green), blue)
    chroma = ImageChops.subtract(maximum, minimum)
    bright = minimum.point(lambda value: 255 if value >= 205 else 0)
    neutral = chroma.point(lambda value: 255 if value <= 38 else 0)
    background_like = ImageChops.multiply(bright, neutral)
    source = background_like.tobytes()
    removed = bytearray(width * height)
    pending: deque[int] = deque()

    for x in range(width):
        pending.append(x)
        pending.append((height - 1) * width + x)
    for y in range(height):
        pending.append(y * width)
        pending.append(y * width + width - 1)

    while pending:
        index = pending.popleft()
        if removed[index] or not source[index]:
            continue
        removed[index] = 1
        x = index % width
        if x:
            pending.append(index - 1)
        if x + 1 < width:
            pending.append(index + 1)
        if index >= width:
            pending.append(index - width)
        if index + width < width * height:
            pending.append(index + width)

    alpha = Image.frombytes(
        "L",
        image.size,
        bytes(0 if removed[index] else 255 for index in range(width * height)),
    ).filter(ImageFilter.GaussianBlur(0.7))
    cutout = image.copy()
    cutout.putalpha(alpha)
    return cutout


def prepare(path: Path, name: str) -> Image.Image:
    rgba = Image.open(path).convert("RGBA")
    if path.name in OPAQUE_LIGHT_BACKGROUND:
        rgba = remove_light_background(rgba)
    box = rgba.getchannel("A").getbbox()
    if box:
        left, top, right, bottom = box
        padding = max(6, round(max(right - left, bottom - top) * 0.012))
        rgba = rgba.crop(
            (
                max(0, left - padding),
                max(0, top - padding),
                min(rgba.width, right + padding),
                min(rgba.height, bottom + padding),
            )
        )

    rgba.thumbnail((1000, 1000), Image.Resampling.LANCZOS)
    rgba.save(OUT / f"{name}.png", optimize=True)
    rgba.save(
        OUT / f"{name}.webp",
        format="WEBP",
        quality=90,
        method=6,
    )
    return rgba


def make_preview(images: list[tuple[str, Image.Image]]) -> None:
    cell_width, cell_height = 330, 300
    columns = 4
    rows = (len(images) + columns - 1) // columns
    canvas = Image.new("RGB", (columns * cell_width, rows * cell_height), "#071020")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default(size=18)

    for index, (name, image) in enumerate(images):
        thumb = image.copy()
        thumb.thumbnail((268, 244), Image.Resampling.LANCZOS)
        x0 = (index % columns) * cell_width
        y0 = (index // columns) * cell_height
        canvas.paste(
            thumb,
            (
                x0 + (cell_width - thumb.width) // 2,
                y0 + 12 + (244 - thumb.height) // 2,
            ),
            thumb,
        )
        draw.text((x0 + 16, y0 + 268), name, fill="#efe2c8", font=font)

    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PREVIEW, quality=88, optimize=True)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    prepared: list[tuple[str, Image.Image]] = []

    for path in sorted(SOURCE.glob("*.png")):
        name = NAMES.get(path.name)
        if not name:
            raise ValueError(f"Unmapped planet source: {path.name}")
        with Image.open(path) as source:
            if source.mode not in {"RGBA", "LA"}:
                raise ValueError(
                    f"Planet source must preserve transparency: {path.name}"
                )
        prepared.append((name, prepare(path, name)))

    make_preview(prepared)
    print(f"Prepared {len(prepared)} planet cutouts in {OUT}")


if __name__ == "__main__":
    main()
