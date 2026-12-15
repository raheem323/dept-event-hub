import os
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, Response

from api.auth import get_current_user
from api.firebase_client import get_db
from api.services.certificate_service import fetch_template_bytes, generate_certificate_pdf

router = APIRouter(prefix="/api/certificates", tags=["certificates"])


@router.get("/download/{registration_id}")
async def download_certificate(
    registration_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Generate and stream a personalized PDF E-Certificate on-the-fly (~1s)
    using the Admin's uploaded Canva PNG template + saved field coordinates.
    """
    db = get_db()
    reg_snap = db.collection("registrations").document(registration_id).get()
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
        # Fallback to participation template if separate merit template wasn't uploaded
        tpl_snap = db.collection("certificateTemplates").document(f"{reg['subEventId']}_participation").get()
    if not tpl_snap.exists:
        raise HTTPException(status_code=404, detail="Certificate template not configured by Admin yet.")

    tpl = tpl_snap.to_dict()
    template_bytes = await fetch_template_bytes(tpl["templateUrl"])

    public_url = os.getenv("PUBLIC_APP_URL", "https://dept-event-hub.vercel.app").rstrip("/")
    cert_id = reg.get("certificateId", registration_id)
    verify_url = f"{public_url}/verify/{cert_id}"

    award_text = (
        f"Secured {result_status}" if is_merit else "Participated"
    )

    values = {
        "studentName": reg.get("studentName", ""),
        "collegeName": reg.get("collegeName", ""),
        "eventName": ev.get("name", ""),
        "award": award_text,
        "date": ev.get("eventDate", ""),
        "certificateId": cert_id,
    }

    pdf_bytes = generate_certificate_pdf(
        template_bytes=template_bytes,
        fields=tpl.get("fields", {}),
        values=values,
        verify_url=verify_url,
    )

    safe_name = reg.get("studentName", "certificate").replace(" ", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}_Certificate.pdf"'},
    )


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
