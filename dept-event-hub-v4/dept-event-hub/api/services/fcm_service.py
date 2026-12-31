from typing import Dict, List

from api.firebase_client import get_messaging


def send_push_notifications(
    tokens: List[str],
    title: str,
    body: str,
    data: Dict[str, str] | None = None,
) -> Dict[str, int]:
    """Send Firebase Cloud Messaging multicast push notifications."""
    clean_tokens = list({t.strip() for t in tokens if t and t.strip()})
    if not clean_tokens:
        return {"success": 0, "failure": 0}

    messaging = get_messaging()
    success = 0
    failure = 0

    # FCM multicast supports up to 500 tokens per call
    for i in range(0, len(clean_tokens), 500):
        batch = clean_tokens[i : i + 500]
        msg = messaging.MulticastMessage(
            notification=messaging.Notification(title=title, body=body),
            data={k: str(v) for k, v in (data or {}).items()},
            tokens=batch,
        )
        response = messaging.send_each_for_multicast(msg)
        success += response.success_count
        failure += response.failure_count

    return {"success": success, "failure": failure}
