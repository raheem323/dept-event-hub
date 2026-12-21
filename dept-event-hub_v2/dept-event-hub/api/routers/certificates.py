import os
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Response

from api.auth import get_current_user
from api.firebase_client import get_db
from api.services.certificate_service import generate_certificate_html

router = APIRouter(prefix="/api/certificates", tags=["certificates"])


@router.get("/download/{registration_id}")
async def download_certificate(
    registration_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Generate and return a personalized print-ready HTML E-Certificate
    and record download tracking on the student's registration.
    """
    db = get_db()
    reg_ref = db.collection("registrations").document(registration_id)
    reg_snap = reg_ref.get()
    if not reg_snap.exists:
        raise HTTPException(status_code=404, detail="Registration not found.")
    reg = reg_snap.to_dict()

    if user["role"] == "student" and reg.get("studentUid") != user["uid"] and reg.get("studentEmail") != user["email"]:
        raise HTTPException(status_code=403, detail="You can only download your own certificate.")

    if reg.get("attendanceStatus") != "Present":
        raise HTTPException(
            status_code=400,
            detail="E-Certificates are only available to participants marked Present at the venue.",
        )

    ev_snap = db.collection("subEvents").document(reg["subEventId"]).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()

    if not ev.get("certificatesPublished"):
        raise HTTPException(status_code=400, detail="Certificates have not been published for this event yet.")

    result_status = reg.get("resultStatus", "Participated")
    is_merit = result_status not in ("Participated", "", None)

    template_key = "merit" if is_merit else "participation"
    tpl_snap = db.collection("certificateTemplates").document(f"{reg['subEventId']}_{template_key}").get()
    if not tpl_snap.exists:
        tpl_snap = db.collection("certificateTemplates").document(f"{reg['subEventId']}_participation").get()
    if not tpl_snap.exists:
        raise HTTPException(status_code=404, detail="Certificate template not configured by Admin yet.")

    tpl = tpl_snap.to_dict()

    public_url = os.getenv("PUBLIC_APP_URL", "https://dept-event-hub.vercel.app").rstrip("/")
    cert_id = reg.get("certificateId", registration_id)
    verify_url = f"{public_url}/verify/{cert_id}"

    award_text = f"Secured {result_status}" if is_merit else "Participated"

    values = {
        "studentName": reg.get("studentName", ""),
        "collegeName": reg.get("collegeName", ""),
        "eventName": ev.get("name", ""),
        "award": award_text,
        "date": ev.get("eventDate", ""),
        "certificateId": cert_id,
    }

    html_content = generate_certificate_html(
        template_url=tpl["templateUrl"],
        fields=tpl.get("fields", {}),
        values=values,
        verify_url=verify_url,
    )

    # Record certificate download status & timestamp
    now_iso = datetime.now(timezone.utc).isoformat()
    prev_count = int(reg.get("certificateDownloadCount", 0) or 0)
    reg_ref.update({
        "certificateDownloaded": True,
        "certificateDownloadedAt": now_iso,
        "certificateDownloadCount": prev_count + 1,
        "updatedAt": now_iso,
    })

    return Response(content=html_content, media_type="text/html; charset=utf-8")


@router.get("/verify/{cert_id}")
async def verify_certificate(cert_id: str):
    """Public verification endpoint opened when anyone scans a certificate's QR code."""
    db = get_db()
    matches = list(
        db.collection("registrations")
        .where("certificateId", "==", cert_id.strip().upper())
        .limit(1)
        .stream()
    )
    if not matches:
        raise HTTPException(status_code=404, detail="Certificate not found or invalid.")

    reg = matches[0].to_dict()
    if reg.get("attendanceStatus") != "Present":
        raise HTTPException(status_code=404, detail="Certificate is not valid.")

    return {
        "verified": True,
        "certificateId": reg.get("certificateId"),
        "studentName": reg.get("studentName"),
        "collegeName": reg.get("collegeName"),
        "eventName": reg.get("subEventName"),
        "teamName": reg.get("teamName", "Solo"),
        "award": reg.get("resultStatus", "Participated"),
        "checkedInAt": reg.get("checkedInAt", ""),
    }
