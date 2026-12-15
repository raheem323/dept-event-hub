from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from api.auth import assert_event_access, require_roles
from api.firebase_client import get_db
from api.services.email_service import send_batch_email
from api.services.fcm_service import send_push_notifications

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


class EventScheduleUpdateRequest(BaseModel):
    subEventId: str
    startTime: Optional[str] = None
    venue: Optional[str] = None
    liveStatus: Optional[str] = None  # Not Started | Reporting Open | Delayed | Live Now | Completed
    liveNotice: Optional[str] = None
    notifyStudents: bool = True


@router.post("/event-update")
async def update_event_and_notify(
    payload: EventScheduleUpdateRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """
    Update sub-event start time, venue, live status, or notice.
    Records an immutable Coordinator Change Log and sends FCM Push + Batch Email
    to all registered students.
    """
    db = get_db()
    ev_ref = db.collection("subEvents").document(payload.subEventId)
    ev_snap = ev_ref.get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    now_iso = datetime.now(timezone.utc).isoformat()
    changes: Dict[str, Dict[str, Any]] = {}
    updates: Dict[str, Any] = {"updatedAt": now_iso}

    for field in ("startTime", "venue", "liveStatus", "liveNotice"):
        new_val = getattr(payload, field)
        if new_val is not None and new_val != ev.get(field):
            changes[field] = {"from": ev.get(field, ""), "to": new_val}
            updates[field] = new_val

    ev_ref.update(updates)

    # Write Coordinator Change Log for Admin audit
    if changes:
        db.collection("changeLogs").add({
            "subEventId": payload.subEventId,
            "subEventName": ev.get("name", ""),
            "changedByUid": user["uid"],
            "changedByName": user["name"],
            "changedByRole": user["role"],
            "changes": changes,
            "timestamp": now_iso,
        })

    email_result = {"sent": 0, "skipped": 0}
    push_result = {"success": 0, "failure": 0}

    if payload.notifyStudents and changes:
        regs = list(
            db.collection("registrations")
            .where("subEventId", "==", payload.subEventId)
            .stream()
        )
        recipients = []
        fcm_tokens = []
        seen_uids = set()

        for doc in regs:
            r = doc.to_dict()
            if r.get("studentEmail"):
                recipients.append({"email": r["studentEmail"], "name": r.get("studentName", "")})
            uid = r.get("studentUid")
            if uid and uid not in seen_uids:
                seen_uids.add(uid)
                u_snap = db.collection("users").document(uid).get()
                if u_snap.exists:
                    tokens = u_snap.to_dict().get("fcmTokens", [])
                    fcm_tokens.extend(tokens)

        event_name = ev.get("name", "Event")
        new_time = updates.get("startTime", ev.get("startTime", "TBA"))
        new_venue = updates.get("venue", ev.get("venue", "TBA"))
        new_status = updates.get("liveStatus", ev.get("liveStatus", "Not Started"))
        notice = updates.get("liveNotice", ev.get("liveNotice", ""))

        title = f"Live Update: {event_name} ({new_status})"
        body = f"Time: {new_time} | Venue: {new_venue}" + (f" — {notice}" if notice else "")

        push_result = send_push_notifications(
            tokens=fcm_tokens,
            title=title,
            body=body,
            data={"eventId": payload.subEventId, "status": new_status},
        )
        email_result = await send_batch_email(
            recipients=recipients,
            subject=title,
            html_content=(
                f"<h3>{event_name} — Schedule & Status Update</h3>"
                f"<p><strong>Status:</strong> {new_status}<br/>"
                f"<strong>Start Time:</strong> {new_time}<br/>"
                f"<strong>Venue:</strong> {new_venue}</p>"
                + (f"<p><strong>Coordinator Note:</strong> {notice}</p>" if notice else "")
                + "<p>Check your student dashboard for live updates.</p>"
            ),
        )

    return {
        "status": "ok",
        "changes": changes,
        "push": push_result,
        "email": email_result,
    }
