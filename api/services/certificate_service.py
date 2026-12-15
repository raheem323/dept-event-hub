import io
import os
from typing import Any, Dict

import httpx
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


def _load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidate_paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for path in candidate_paths:
        if os.path.exists(path):
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default()


def _fit_text(draw: ImageDraw.ImageDraw, text: str, base_size: int, max_width: int):
    """Auto-shrink font size slightly if a student has a very long name or college name."""
    size = max(12, int(base_size))
    font = _load_font(size)
    while size > 14:
        bbox = draw.textbbox((0, 0), text, font=font)
        if (bbox[2] - bbox[0]) <= max_width:
            break
        size -= 2
        font = _load_font(size)
    return font


def _make_qr_image(verify_url: str, box_px: int) -> Image.Image:
    try:
        import qrcode

        qr = qrcode.QRCode(border=1, box_size=8)
        qr.add_data(verify_url)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color="#09090B", back_color="white").convert("RGBA")
        return qr_img.resize((box_px, box_px), Image.Resampling.NEAREST)
    except ImportError:
        # Clean fallback placeholder if qrcode is unavailable in local dev
        img = Image.new("RGBA", (box_px, box_px), (255, 255, 255, 255))
        d = ImageDraw.Draw(img)
        d.rectangle([2, 2, box_px - 3, box_px - 3], outline=(0, 0, 0, 255), width=3)
        return img


def generate_certificate_pdf(
    template_bytes: bytes,
    fields: Dict[str, Dict[str, Any]],
    values: Dict[str, str],
    verify_url: str,
) -> bytes:
    """
    Stamp student details and Verification QR onto a blank Canva PNG template
    using normalized percentage coordinates (0-100%) saved by the Visual Designer,
    then wrap cleanly into a high-resolution PDF.
    """
    base_img = Image.open(io.BytesIO(template_bytes)).convert("RGBA")
    width, height = base_img.size
    draw = ImageDraw.Draw(base_img)

    for field_key, cfg in fields.items():
        if not cfg.get("enabled", True):
            continue

        x = int((float(cfg.get("xPct", 50)) / 100.0) * width)
        y = int((float(cfg.get("yPct", 50)) / 100.0) * height)

        if field_key == "qrCode":
            qr_size = int((float(cfg.get("sizePct", 12)) / 100.0) * width)
            qr_img = _make_qr_image(verify_url, max(60, qr_size))
            base_img.paste(qr_img, (x - qr_img.width // 2, y - qr_img.height // 2), qr_img)
            continue

        text = str(values.get(field_key, "")).strip()
        if not text:
            continue

        font_size = int(float(cfg.get("fontSize", 36)) * (width / 1200.0))
        color = cfg.get("color", "#111827")
        align = cfg.get("align", "center")
        max_w = int((float(cfg.get("maxWidthPct", 70)) / 100.0) * width)

        font = _fit_text(draw, text, font_size, max_w)
        bbox = draw.textbbox((0, 0), text, font=font)
        text_w = bbox[2] - bbox[0]
        text_h = bbox[3] - bbox[1]

        draw_x = x - text_w // 2 if align == "center" else x
        draw_y = y - text_h // 2
        draw.text((draw_x, draw_y), text, fill=color, font=font)

    # Convert stamped RGBA image to high-resolution single-page PDF
    rgb_img = base_img.convert("RGB")
    img_buf = io.BytesIO()
    rgb_img.save(img_buf, format="PNG")
    img_buf.seek(0)

    pdf_buf = io.BytesIO()
    c = canvas.Canvas(pdf_buf, pagesize=(width, height))
    c.drawImage(ImageReader(img_buf), 0, 0, width=width, height=height)
    c.showPage()
    c.save()
    pdf_buf.seek(0)
    return pdf_buf.read()


async def fetch_template_bytes(template_url: str) -> bytes:
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(template_url)
        resp.raise_for_status()
        return resp.content
