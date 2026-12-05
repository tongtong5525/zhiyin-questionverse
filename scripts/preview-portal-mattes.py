from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public" / "celestial"
PREVIEW = ROOT / ".taste-skill" / "portal-matte-preview.png"

NAMES = [
    "portal-tech",
    "portal-education",
    "portal-culture",
    "portal-society",
    "portal-life",
    "portal-art",
    "portal-trending",
]


def main() -> None:
    canvas = Image.new("RGB", (1120, 440), "#080c20")
    x = 20
    for name in NAMES:
        image = Image.open(ASSETS / f"{name}-matte.png").convert("RGBA")
        image.thumbnail((145, 350))
        canvas.paste(image, (x, 40), image)
        x += 156
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(PREVIEW)


if __name__ == "__main__":
    main()
