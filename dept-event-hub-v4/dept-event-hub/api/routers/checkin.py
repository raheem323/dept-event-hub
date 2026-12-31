import re
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from api.auth import assert_event_access, require_roles
from api.firebase_client import get_db

router = APIRouter(prefix="/api/checkin", tags=["checkin"])
UTR_12_REGEX = re.compile(r"^\d{12}$")


class ScanPassRequest(BaseModel):
    subEventId: str
    passToken: str
    autoCheckIn: bool = False


class MarkAttendanceRequest(BaseModel):
    registrationId: str
    attendanceStatus: str = "Present"  # Present | Registered


class UpdateProgressionRequest(BaseModel):
    registrationId: str
    roundStatus: Optional[str] = None
    resultStatus: Optional[str] = None


class SaveJudgeScoresRequest(BaseModel):
    registrationId: str
    scores: Dict[str, float]
    maxPossibleScore: float = 100.0


class ApplyTopWinnersRequest(BaseModel):
    subEventId: str


class OnSpotRegisterRequest(BaseModel):
    subEventId: str
    studentName: str
    studentEmail: str
    studentPhone: str
    collegeName: str
    rollNumber: str
    department: str
    year: str
    isInternal: bool = False
    teamName: Optional[str] = "Solo"
    projectTitle: Optional[str] = ""
    paymentMethod: str = "CASH"  # CASH | UPI | FREE
    transactionId: Optional[str] = ""
    markPresentNow: bool = True


@router.post("/scan")
async def scan_qr_pass(
    payload: ScanPassRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty", "volunteer"])),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    assert_event_access(user, ev_snap.to_dict(), allow_volunteer=True)

    token = payload.passToken.strip().upper()
    matches = list(
        db.collection("registrations").where("passToken", "==", token).limit(1).stream()
    )
    if not matches:
        return {
            "cardColor": "red",
            "title": "Invalid Pass",
            "message": f"No registration found for token {token}.",
            "registration": None,
        }

    doc = matches[0]
    reg = doc.to_dict()

    if reg.get("subEventId") != payload.subEventId:
        return {
            "cardColor": "amber",
            "title": "Wrong Event",
            "message": f"Registered for '{reg.get('subEventName')}', not this event.",
            "registration": reg,
        }

    if reg.get("paymentStatus") != "Confirmed":
        return {
            "cardColor": "red",
            "title": "Payment Not Confirmed",
            "message": f"Current payment status: {reg.get('paymentStatus')}. Verify UTR or collect cash before entry.",
            "registration": reg,
        }

    if reg.get("attendanceStatus") == "Present":
        return {
            "cardColor": "blue",
            "title": "Already Checked In",
            "message": f"Checked in at {reg.get('checkedInAt', '')} by {reg.get('checkedInByName', 'Staff')}.",
            "registration": reg,
        }

    if payload.autoCheckIn:
        now_iso = datetime.now(timezone.utc).isoformat()
        doc.reference.update({
            "attendanceStatus": "Present",
            "checkedInAt": now_iso,
            "checkedInByUid": user["uid"],
            "checkedInByName": user["name"],
            "updatedAt": now_iso,
        })
        reg["attendanceStatus"] = "Present"
        reg["checkedInAt"] = now_iso
        return {
            "cardColor": "green",
            "title": "Checked In Automatically",
            "message": f"{reg.get('studentName')} marked Present.",
            "registration": reg,
        }

    return {
        "cardColor": "green",
        "title": "Valid Pass — Ready to Check In",
        "message": "Tap Confirm Check-In to mark student Present.",
        "registration": reg,
    }


@router.post("/mark-attendance")
async def mark_attendance(
    payload: MarkAttendanceRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty", "volunteer"])),
):
    db = get_db()
    ref = db.collection("registrations").document(payload.registrationId)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Registration not found.")
    reg = snap.to_dict()

    ev_snap = db.collection("subEvents").document(reg["subEventId"]).get()
    if ev_snap.exists:
        assert_event_access(user, ev_snap.to_dict(), allow_volunteer=True)

    now_iso = datetime.now(timezone.utc).isoformat()
    ref.update({
        "attendanceStatus": payload.attendanceStatus,
        "checkedInAt": now_iso if payload.attendanceStatus == "Present" else "",
        "checkedInByUid": user["uid"],
        "checkedInByName": user["name"],
        "updatedAt": now_iso,
    })
    return {"status": "ok", "attendanceStatus": payload.attendanceStatus}


@router.post("/progression")
async def update_progression(
    payload: UpdateProgressionRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    ref = db.collection("registrations").document(payload.registrationId)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Registration not found.")
    reg = snap.to_dict()

    ev_snap = db.collection("subEvents").document(reg["subEventId"]).get()
    if ev_snap.exists:
        assert_event_access(user, ev_snap.to_dict())

    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    if payload.roundStatus is not None:
        updates["roundStatus"] = payload.roundStatus
    if payload.resultStatus is not None:
        updates["resultStatus"] = payload.resultStatus
    ref.update(updates)
    return {"status": "ok", **updates}


@router.post("/scores")
async def save_judge_scores(
    payload: SaveJudgeScoresRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """Save rubric-based judge scores and compute total score automatically."""
    db = get_db()
    ref = db.collection("registrations").document(payload.registrationId)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Registration not found.")
    reg = snap.to_dict()

    ev_snap = db.collection("subEvents").document(reg["subEventId"]).get()
    if ev_snap.exists:
        assert_event_access(user, ev_snap.to_dict())

    clean_scores = {k: round(float(v or 0), 2) for k, v in payload.scores.items()}
    total = round(sum(clean_scores.values()), 2)
    now_iso = datetime.now(timezone.utc).isoformat()

    updates = {
        "judgeScores": clean_scores,
        "totalScore": total,
        "maxPossibleScore": round(float(payload.maxPossibleScore or 100), 2),
        "scoredByName": user["name"],
        "scoredAt": now_iso,
        "updatedAt": now_iso,
    }
    ref.update(updates)
    return {"status": "ok", **updates}


@router.post("/apply-top-winners")
async def apply_top_winners(
    payload: ApplyTopWinnersRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """Auto-assign Top 3 awards based on highest judge totalScore."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    awards = ev.get("winnerAwards") or ["1st Place", "2nd Place", "3rd Place"]
    top_awards = awards[:3]

    docs = list(db.collection("registrations").where("subEventId", "==", payload.subEventId).stream())
    scored = [d for d in docs if float(d.to_dict().get("totalScore", 0) or 0) > 0]
    scored.sort(key=lambda d: float(d.to_dict().get("totalScore", 0) or 0), reverse=True)

    if not scored:
        raise HTTPException(status_code=400, detail="Enter judge scores for at least one participant first.")

    now_iso = datetime.now(timezone.utc).isoformat()
    assigned = []
    for idx, doc in enumerate(scored[: len(top_awards)]):
        award = top_awards[idx]
        doc.reference.update({"resultStatus": award, "updatedAt": now_iso})
        d = doc.to_dict()
        assigned.append({
            "studentName": d.get("studentName"),
            "totalScore": d.get("totalScore"),
            "award": award,
        })

    return {"status": "ok", "assigned": assigned}


@router.post("/on-spot")
async def on_spot_register(
    payload: OnSpotRegisterRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty", "volunteer"])),
):
    """
    On-spot desk registration supporting CASH (no UTR required) or UPI (with strict Duplicate UTR blocker).
    Auto-links to existing student account by email.
    """
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev, allow_volunteer=True)

    email = payload.studentEmail.strip().lower()
    existing_users = list(db.collection("users").where("email", "==", email).limit(1).stream())
    linked_uid = existing_users[0].id if existing_users else ""

    now_iso = datetime.now(timezone.utc).isoformat()
    fee_amount = float(ev.get("feeAmount", 0) or 0) if ev.get("feeType") == "Paid" else 0.0
    method = "FREE" if fee_amount == 0 else payload.paymentMethod.upper()
    utr_clean = ""

    if method == "UPI":
        utr_clean = (payload.transactionId or "").strip()
        if not UTR_12_REGEX.match(utr_clean):
            raise HTTPException(status_code=400, detail="Enter a valid 12-digit numeric UPI Bank UTR.")
        if db.collection("usedUtrs").document(utr_clean).get().exists:
            raise HTTPException(status_code=409, detail="This Transaction ID (UTR) has already been used.")

    reg_ref = db.collection("registrations").document()
    reg_doc = {
        "registrationId": reg_ref.id,
        "festId": ev.get("festId", ""),
        "subEventId": payload.subEventId,
        "subEventName": ev.get("name", ""),
        "eventStartTime": ev.get("startTime", ""),
        "studentUid": linked_uid,
        "studentName": payload.studentName.strip(),
        "studentEmail": email,
        "studentPhone": payload.studentPhone.strip(),
        "collegeName": payload.collegeName.strip(),
        "rollNumber": payload.rollNumber.strip().upper(),
        "department": payload.department.strip(),
        "year": payload.year.strip(),
        "isInternal": payload.isInternal,
        "teamId": None,
        "teamCode": None,
        "teamName": (payload.teamName or "Solo").strip(),
        "projectTitle": (payload.projectTitle or "").strip(),
        "submissionUrl": "",
        "feeAmount": fee_amount,
        "paymentMethod": method,
        "transactionId": utr_clean,
        "paymentStatus": "Confirmed",
        "rejectionReason": "",
        "collectedByUid": user["uid"],
        "collectedByName": user["name"],
        "collectedAt": now_iso,
        "passToken": f"PASS-{secrets.token_hex(3).upper()}",
        "certificateId": f"CERT-{secrets.token_hex(4).upper()}",
        "certificateDownloaded": False,
        "certificateDownloadCount": 0,
        "attendanceStatus": "Present" if payload.markPresentNow else "Registered",
        "checkedInAt": now_iso if payload.markPresentNow else "",
        "checkedInByUid": user["uid"] if payload.markPresentNow else "",
        "checkedInByName": user["name"] if payload.markPresentNow else "",
        "roundStatus": (ev.get("rounds") or [""])[0] if ev.get("hasRounds") else "",
        "resultStatus": "Participated",
        "registrationSource": "ON_SPOT",
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    reg_ref.set(reg_doc)
    if method == "UPI" and utr_clean:
        db.collection("usedUtrs").document(utr_clean).set({
            "registrationId": reg_ref.id,
            "subEventId": payload.subEventId,
            "studentUid": linked_uid,
            "createdAt": now_iso,
        })
    return {"status": "ok", "registration": reg_doc}
