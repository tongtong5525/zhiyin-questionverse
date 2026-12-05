from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[2]
SOURCE_DIR = ROOT / "素材" / "复古"
OUTPUT_DIR = ROOT / "questionverse" / "public" / "vintage"


def remove_flat_checkerboard(image: Image.Image) -> Image.Image:
    """Keep the warm brass artwork and drop the neutral checkerboard backdrop."""
    rgba = image.convert("RGBA")
    pixels = list(rgba.getdata())
    cleaned = []

    for red, green, blue, alpha in pixels:
        chroma = max(red, green, blue) - min(red, green, blue)
        edge_alpha = max(0, min(255, round((chroma - 4) * 24)))
        cleaned.append((red, green, blue, min(alpha, edge_alpha)))

    rgba.putdata(cleaned)
    return rgba


def main() -> None:
    source = next(SOURCE_DIR.glob("*120_364.png"))
    image = Image.open(source).convert("RGBA")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    assets = {
        "voice-sound-wave.webp": (850, 430, 1180, 610),
        "voice-speech-bubble.webp": (1060, 195, 1375, 360),
    }

    for filename, box in assets.items():
        crop = remove_flat_checkerboard(image.crop(box))
        crop.save(
            OUTPUT_DIR / filename,
            "WEBP",
            quality=92,
            method=6,
            lossless=False,
        )
        print(f"{filename}: {crop.width}x{crop.height}")


if __name__ == "__main__":
    main()
