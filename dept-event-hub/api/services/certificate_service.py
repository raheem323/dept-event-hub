import html
from typing import Any, Dict
from urllib.parse import quote


def generate_certificate_html(
    template_url: str,
    fields: Dict[str, Dict[str, Any]],
    values: Dict[str, str],
    verify_url: str,
) -> str:
    """
    Generate a self-contained, print-ready HTML E-Certificate overlaying student
    fields and verification QR onto the Admin's uploaded Canva PNG template
    using normalized percentage coordinates (0-100%).
    """
    safe_template = html.escape(template_url, quote=True)
    safe_student = html.escape(values.get("studentName", "Participant"))
    safe_event = html.escape(values.get("eventName", "Event"))
    qr_img_url = f"https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=4&data={quote(verify_url, safe='')}"

    overlay_parts = []
    for field_key, cfg in fields.items():
        if not cfg.get("enabled", True):
            continue

        x_pct = float(cfg.get("xPct", 50))
        y_pct = float(cfg.get("yPct", 50))

        if field_key == "qrCode":
            size_pct = float(cfg.get("sizePct", 12))
            overlay_parts.append(
                f'<img src="{qr_img_url}" alt="Verification QR" '
                f'style="position:absolute;left:{x_pct}%;top:{y_pct}%;width:{size_pct}%;'
                f'transform:translate(-50%,-50%);background:#fff;padding:4px;border-radius:4px;" />'
            )
            continue

        text_val = str(values.get(field_key, "")).strip()
        if not text_val:
            continue

        font_size = float(cfg.get("fontSize", 36))
        color = html.escape(str(cfg.get("color", "#111827")), quote=True)
        align = str(cfg.get("align", "center"))
        max_w = float(cfg.get("maxWidthPct", 70))
        transform_x = "-50%" if align == "center" else "0%"

        overlay_parts.append(
            f'<div style="position:absolute;left:{x_pct}%;top:{y_pct}%;'
            f'transform:translate({transform_x},-50%);max-width:{max_w}%;'
            f'font-size:{round(font_size * 0.75, 1)}px;font-weight:700;color:{color};'
            f'text-align:{align};white-space:nowrap;line-height:1.15;">'
            f"{html.escape(text_val)}</div>"
        )

    overlays_html = "\n".join(overlay_parts)

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_student} — {safe_event} Certificate</title>
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      background: #09090b;
      color: #f4f4f5;
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }}
    .toolbar {{
      width: 100%;
      max-width: 1100px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
      background: #111318;
      border: 1px solid #27272a;
      border-radius: 10px;
      padding: 12px 16px;
    }}
    .toolbar-title {{ font-size: 14px; font-weight: 600; color: #fff; }}
    .toolbar-sub {{ font-size: 12px; color: #a1a1aa; margin-top: 2px; }}
    .btn {{
      background: #6366f1;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 9px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }}
    .btn:hover {{ background: #4f46e5; }}
    .cert-stage {{
      position: relative;
      width: 100%;
      max-width: 1100px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      border-radius: 6px;
      overflow: hidden;
      background: #fff;
    }}
    .cert-bg {{
      display: block;
      width: 100%;
      height: auto;
    }}
    @media print {{
      @page {{ size: landscape; margin: 0; }}
      body {{ background: #fff; padding: 0; display: block; }}
      .toolbar {{ display: none !important; }}
      .cert-stage {{
        max-width: none;
        width: 100vw;
        box-shadow: none;
        border-radius: 0;
      }}
    }}
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div class="toolbar-title">{safe_student} — {safe_event}</div>
      <div class="toolbar-sub">Click "Save as PDF / Print" and choose Destination: Save as PDF (Landscape).</div>
    </div>
    <button class="btn" onclick="window.print()">Save as PDF / Print</button>
  </div>
  <div class="cert-stage">
    <img class="cert-bg" src="{safe_template}" alt="Certificate Template" />
    {overlays_html}
  </div>
</body>
</html>"""
