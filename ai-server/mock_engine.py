from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont


def _cover(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    image = image.convert("RGB")
    scale = max(size[0] / image.width, size[1] / image.height)
    resized = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    left = max(0, (resized.width - size[0]) // 2)
    top = max(0, (resized.height - size[1]) // 2)
    return resized.crop((left, top, left + size[0], top + size[1]))


def _contain(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    image = image.convert("RGBA")
    image.thumbnail(size, Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", size, (255, 255, 255, 0))
    canvas.alpha_composite(image, ((size[0] - image.width) // 2, (size[1] - image.height) // 2))
    return canvas


def _font(size: int, bold: bool = False) -> ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def generate_mock(
    person_path: Path,
    garment_path: Path,
    studio_path: Path | None,
    output_path: Path,
    model_name: str,
    pose_name: str,
    studio_name: str,
) -> Path:
    """Creates a deterministic preview when a GPU/CatVTON is unavailable.

    This is deliberately labelled DEMO; it never pretends to be virtual try-on.
    """
    width, height = 896, 1120
    if studio_path and studio_path.exists():
        background = _cover(Image.open(studio_path), (width, height))
    else:
        background = Image.new("RGB", (width, height), "#e9ddce")
    background = ImageEnhance.Brightness(background).enhance(0.92).filter(ImageFilter.GaussianBlur(0.6))

    person = _cover(Image.open(person_path), (560, 860))
    # Slight pose-like transforms so each selection is visibly different in demo mode.
    pose_key = pose_name.lower()
    angle = 0
    if "yon" in pose_key:
        angle = -2.5
    elif "burilish" in pose_key:
        angle = 2.5
    elif "yurish" in pose_key:
        angle = -1.2
    if angle:
        person = person.rotate(angle, resample=Image.Resampling.BICUBIC, expand=False, fillcolor=(241, 234, 224))

    person_card = Image.new("RGBA", (620, 930), (255, 255, 255, 238))
    person_card.alpha_composite(person.convert("RGBA"), (30, 30))
    shadow = Image.new("RGBA", person_card.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((8, 8, 612, 922), radius=35, fill=(0, 0, 0, 75))
    shadow = shadow.filter(ImageFilter.GaussianBlur(22))

    canvas = background.convert("RGBA")
    canvas.alpha_composite(shadow, (146, 84))
    canvas.alpha_composite(person_card, (138, 70))

    garment = _contain(Image.open(garment_path), (245, 300))
    garment_card = Image.new("RGBA", (285, 380), (255, 255, 255, 244))
    ImageDraw.Draw(garment_card).rounded_rectangle((0, 0, 284, 379), radius=25, outline=(211, 165, 73, 220), width=3)
    garment_card.alpha_composite(garment, (20, 24))
    draw_card = ImageDraw.Draw(garment_card)
    draw_card.text((142, 335), "Yuklangan kiyim", anchor="mm", font=_font(20, True), fill=(55, 43, 31, 255))
    canvas.alpha_composite(garment_card, (32, 700))

    overlay = Image.new("RGBA", (width, 215), (28, 22, 17, 188))
    canvas.alpha_composite(overlay, (0, height - 215))
    draw = ImageDraw.Draw(canvas)
    draw.text((width / 2, height - 155), f"{model_name} · {pose_name}", anchor="mm", font=_font(34, True), fill="white")
    draw.text((width / 2, height - 105), studio_name, anchor="mm", font=_font(24), fill=(249, 225, 183, 255))
    draw.rounded_rectangle((width - 185, 24, width - 24, 72), radius=18, fill=(177, 124, 38, 235))
    draw.text((width - 104, 48), "DEMO REJIM", anchor="mm", font=_font(17, True), fill="white")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(output_path, quality=94, optimize=True)
    return output_path
