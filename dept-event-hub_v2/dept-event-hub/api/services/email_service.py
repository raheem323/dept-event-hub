import os
from typing import Dict, List

import requests


async def send_batch_email(
    recipients: List[Dict[str, str]],
    subject: str,
    html_content: str,
) -> Dict[str, int]:
    """
    Send batch emails via Brevo HTTP API using lightweight requests library.
    """
    api_key = os.getenv("BREVO_API_KEY", "").strip()
    sender_email = os.getenv("SENDER_EMAIL", "events@college.edu").strip()
    sender_name = os.getenv("SENDER_NAME", "Department Event Hub").strip()

    clean_recipients = [
        {"email": r["email"], "name": r.get("name", "Participant")}
        for r in recipients
        if r.get("email")
    ]
    if not api_key or not clean_recipients:
        return {"sent": 0, "skipped": len(clean_recipients)}

    sent_count = 0
    headers = {
        "accept": "application/json",
        "api-key": api_key,
        "content-type": "application/json",
    }

    for i in range(0, len(clean_recipients), 50):
        chunk = clean_recipients[i : i + 50]
        payload = {
            "sender": {"name": sender_name, "email": sender_email},
            "to": [{"email": sender_email, "name": sender_name}],
            "bcc": chunk,
            "subject": subject,
            "htmlContent": html_content,
        }
        try:
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers=headers,
                json=payload,
                timeout=8.0,
            )
            if resp.status_code in (200, 201, 202):
                sent_count += len(chunk)
        except requests.RequestException:
            continue

    return {"sent": sent_count, "skipped": len(clean_recipients) - sent_count}
