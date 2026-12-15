import base64
import html
from typing import Any, Dict

import requests


def generate_certificate_pdf(
    template_bytes: bytes,
    fields: Dict[str, Dict[str, Any]],
    values: Dict[str, str],
    verify_url: str,
) -> bytes:
    """Render a print-ready vector certificate overlaying student details & QR onto the Canva PNG."""
    b64_img = base64.b64encode(template_bytes).decode("ascii")
    overlays = []
    for key, cfg in fields.items():
        if not cfg.get("enabled", True):
            continue
        x = float(cfg.get("xPct", 50))
        y = float(cfg.get("yPct", 50))
        if key == "qrCode":
            size = float(cfg.get("sizePct", 12))
            qr_src = f"https://api.qrserver.com/v1/create-qr-code/?size=240x240&data={requests.utils.quote(verify_url)}"
            overlays.append(
                f'<img src="{qr_src}" style="position:absolute;left:{x}%;top:{y}%;width:{size}%;transform:translate(-50%,-50%);background:#fff;padding:4px;border-radius:4px;" />'
            )
            continue
        text = html.escape(str(values.get(key, "")).strip())
        if not text:
            continue
        font_size = float(cfg.get("fontSize", 36))
        color = html.escape(str(cfg.get("color", "#111827")))
        align = html.escape(str(cfg.get("align", "center")))
        max_w = float(cfg.get("maxWidthPct", 70))
        tx = "-50%" if align == "center" else "0%"
        overlays.append(
            f'<div style="position:absolute;left:{x}%;top:{y}%;max-width:{max_w}%;transform:translate({tx},-50%);'
            f'font-size:{font_size}px;font-weight:700;color:{color};text-align:{align};font-family:sans-serif;line-height:1.2;">{text}</div>'
        )

    page = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>E-Certificate</title>
<style>
  body{{margin:0;background:#09090B;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:sans-serif;}}
  .bar{{padding:12px;}} .bar button{{background:#4F46E5;color:#fff;border:0;padding:10px 18px;border-radius:8px;font-weight:600;cursor:pointer;}}
  .wrap{{position:relative;width:100%;max-width:1100px;}} .wrap img.bg{{width:100%;display:block;}}
  @media print{{body{{background:#fff;}} .bar{{display:none;}} .wrap{{max-width:none;width:100vw;}}}}
</style></head>
<body>
  <div class="bar"><button onclick="window.print()">Save as PDF / Print Certificate</button></div>
  <div class="wrap"><img class="bg" src="data:image/png;base64,{b64_img}"/>{''.join(overlays)}</div>
</body></html>"""
    return page.encode("utf-8")


async def fetch_template_bytes(template_url: str) -> bytes:
    resp = requests.get(template_url, timeout=8)
    resp.raise_for_status()
    return resp.content
