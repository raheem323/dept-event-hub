import re
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from api.auth import assert_event_access, get_current_user, require_roles
from api.firebase_client import get_db
from api.services.email_service import send_batch_email
from api.services.statement_parser import parse_statement_file

router = APIRouter(prefix="/api/payments", tags=["payments"])

UTR_12_REGEX = re.compile(r"^\d{12}$")


def _generate_pass_token(prefix: str = "PASS") -> str:
    return f"{prefix}-{secrets.token_hex(3).upper()}"


def _generate_team_code() -> str:
    return f"TM-{secrets.token_hex(2).upper()}"


def _generate_cert_id() -> str:
    return f"CERT-{secrets.token_hex(4).upper()}"


class RegisterEventRequest(BaseModel):
    subEventId: str
    mode: str = "solo"  # solo | create_team | join_team
    teamName: Optional[str] = None
    teamCode: Optional[str] = None
    projectTitle: Optional[str] = None
    projectAbstract: Optional[str] = None
    submissionUrl: Optional[str] = None
    transactionId: Optional[str] = None
    customResponses: Optional[Dict[str, Any]] = None


class ResubmitUtrRequest(BaseModel):
    registrationId: str
    transactionId: str


class VerifyDecisionRequest(BaseModel):
    registrationId: str
    decision: str  # accept | reject
    reasonType: Optional[str] = None  # wrong_utr | custom
    customMessage: Optional[str] = None


class BulkApproveRequest(BaseModel):
    subEventId: str
    registrationIds: List[str]


@router.post("/register")
async def register_for_event(
    payload: RegisterEventRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    db = get_db()
    event_ref = db.collection("subEvents").document(payload.subEventId)
    event_snap = event_ref.get()
    if not event_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = event_snap.to_dict()

    if ev.get("registrationClosed"):
        raise HTTPException(status_code=400, detail="Registrations are closed for this event.")

    max_cap = int(ev.get("maxParticipants", 0) or 0)
    existing_regs = list(
        db.collection("registrations").where("subEventId", "==", payload.subEventId).stream()
    )
    if max_cap > 0 and len(existing_regs) >= max_cap:
        raise HTTPException(status_code=400, detail="Event has reached maximum participant capacity.")

    for doc in existing_regs:
        d = doc.to_dict()
        if d.get("studentUid") == user["uid"] or d.get("studentEmail") == user["email"]:
            raise HTTPException(status_code=409, detail="You are already registered for this event.")

    profile = user.get("profile", {})
    is_internal = bool(profile.get("isInternal", False))
    if ev.get("scope") == "Intra-College" and not is_internal:
        raise HTTPException(
            status_code=403,
            detail="This event is restricted to Intra-College students only.",
        )

    clash_warnings: List[str] = []
    student_regs = db.collection("registrations").where("studentEmail", "==", user["email"]).stream()
    for r_doc in student_regs:
        r_data = r_doc.to_dict()
        if r_data.get("eventStartTime") and r_data.get("eventStartTime") == ev.get("startTime"):
            clash_warnings.append(
                f"Schedule clash detected with '{r_data.get('subEventName', 'another event')}' at {ev.get('startTime')}."
            )

    team_id = None
    team_code = None
    team_number = ""
    team_name = "Solo"
    is_paid = ev.get("feeType") == "Paid" and float(ev.get("feeAmount", 0) or 0) > 0
    fee_amount = float(ev.get("feeAmount", 0) or 0) if is_paid else 0.0
    payment_method = "FREE"
    payment_status = "Confirmed"
    utr_clean = ""

    if ev.get("participationType") == "Team":
        if payload.mode == "create_team":
            if not payload.teamName or not payload.teamName.strip():
                raise HTTPException(status_code=400, detail="Team Name is required.")
            team_code = _generate_team_code()
            existing_teams = list(db.collection("teams").where("subEventId", "==", payload.subEventId).stream())
            team_number = f"T-{len(existing_teams) + 1:02d}"
            team_name = payload.teamName.strip()
            team_ref = db.collection("teams").document()
            team_id = team_ref.id
            team_ref.set({
                "teamId": team_id,
                "teamNumber": team_number,
                "teamCode": team_code,
                "teamName": team_name,
                "subEventId": payload.subEventId,
                "leaderUid": user["uid"],
                "leaderName": profile.get("fullName", user["name"]),
                "memberUids": [user["uid"]],
                "projectTitle": (payload.projectTitle or "").strip(),
                "projectAbstract": (payload.projectAbstract or "").strip(),
                "submissionUrl": (payload.submissionUrl or "").strip(),
                "createdAt": datetime.now(timezone.utc).isoformat(),
            })
        elif payload.mode == "join_team":
            if not payload.teamCode:
                raise HTTPException(status_code=400, detail="Team Code is required to join a team.")
            code = payload.teamCode.strip().upper()
            team_matches = list(
                db.collection("teams")
                .where("subEventId", "==", payload.subEventId)
                .where("teamCode", "==", code)
                .limit(1)
                .stream()
            )
            if not team_matches:
                raise HTTPException(status_code=404, detail="Invalid Team Code for this event.")
            team_doc = team_matches[0]
            team_data = team_doc.to_dict()
            members = team_data.get("memberUids", [])
            max_size = int(ev.get("maxTeamSize", 4) or 4)
            if len(members) >= max_size:
                raise HTTPException(status_code=400, detail="This team is already full.")
            team_id = team_doc.id
            team_number = team_data.get("teamNumber", "")
            team_code = team_data["teamCode"]
            team_name = team_data["teamName"]
            members.append(user["uid"])
            db.collection("teams").document(team_id).update({"memberUids": members})
            if is_paid and ev.get("feeScope", "per_team") == "per_team":
                leader_regs = list(
                    db.collection("registrations")
                    .where("subEventId", "==", payload.subEventId)
                    .where("studentUid", "==", team_data["leaderUid"])
                    .limit(1)
                    .stream()
                )
                if leader_regs:
                    leader_reg = leader_regs[0].to_dict()
                    payment_method = leader_reg.get("paymentMethod", "UPI")
                    payment_status = leader_reg.get("paymentStatus", "Pending")
                    utr_clean = leader_reg.get("transactionId", "")
                    is_paid = False
        else:
            raise HTTPException(status_code=400, detail="Please create a team or join with a Team Code.")

    if is_paid:
        utr_clean = (payload.transactionId or "").strip()
        if not UTR_12_REGEX.match(utr_clean):
            raise HTTPException(
                status_code=400,
                detail="Please enter a valid 12-digit numeric UPI Bank UTR / Transaction ID.",
            )
        utr_ref = db.collection("usedUtrs").document(utr_clean)
        if utr_ref.get().exists:
            raise HTTPException(
                status_code=409,
                detail="This Transaction ID (UTR) has already been used for another registration.",
            )
        payment_method = "UPI"
        payment_status = "Pending"

    # Validate Admin-configured custom registration fields
    custom_responses = payload.customResponses or {}
    if payload.mode != "join_team":
        for cf in (ev.get("customFields") or []):
            label = str(cf.get("label", "")).strip()
            if cf.get("required") and label and not str(custom_responses.get(label, "")).strip():
                raise HTTPException(status_code=400, detail=f"Required field '{label}' must be filled.")

    reg_ref = db.collection("registrations").document()
    now_iso = datetime.now(timezone.utc).isoformat()
    reg_doc = {
        "registrationId": reg_ref.id,
        "festId": ev.get("festId", ""),
        "subEventId": payload.subEventId,
        "subEventName": ev.get("name", ""),
        "eventStartTime": ev.get("startTime", ""),
        "studentUid": user["uid"],
        "studentName": profile.get("fullName", user["name"]),
        "studentEmail": user["email"],
        "studentPhone": profile.get("phone", ""),
        "collegeName": profile.get("collegeName", ""),
        "rollNumber": profile.get("rollNumber", ""),
        "department": profile.get("department", ""),
        "year": profile.get("year", ""),
        "isInternal": is_internal,
        "teamId": team_id,
        "teamNumber": team_number,
        "teamCode": team_code,
        "teamName": team_name,
        "projectTitle": (payload.projectTitle or "").strip(),
        "submissionUrl": (payload.submissionUrl or "").strip(),
        "customResponses": {
            str(k).strip(): str(v).strip()
            for k, v in (payload.customResponses or {}).items()
            if str(k).strip()
        },
        "feeAmount": fee_amount,
        "paymentMethod": payment_method,
        "transactionId": utr_clean,
        "paymentStatus": payment_status,
        "rejectionReason": "",
        "utrAttempts": 1 if utr_clean else 0,
        "passToken": _generate_pass_token(),
        "certificateId": _generate_cert_id(),
        "attendanceStatus": "Registered",
        "roundStatus": (ev.get("rounds") or [""])[0] if ev.get("hasRounds", False) and ev.get("rounds") else "",
        "resultStatus": "Participated",
        "registrationSource": "ONLINE",
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }

    reg_ref.set(reg_doc)
    if is_paid and utr_clean:
        db.collection("usedUtrs").document(utr_clean).set({
            "registrationId": reg_ref.id,
            "subEventId": payload.subEventId,
            "studentUid": user["uid"],
            "createdAt": now_iso,
        })

    return {
        "status": "ok",
        "registration": reg_doc,
        "clashWarnings": clash_warnings,
    }


@router.post("/resubmit-utr")
async def resubmit_utr(
    payload: ResubmitUtrRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Allow a student (including auto-linked on-spot accounts) to resubmit a rejected 12-digit UTR."""
    db = get_db()
    reg_ref = db.collection("registrations").document(payload.registrationId)
    snap = reg_ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Registration not found.")
    reg = snap.to_dict()

    owns_reg = (
        reg.get("studentUid") == user["uid"]
        or (reg.get("studentEmail", "").lower() == user["email"].lower())
    )
    if not owns_reg:
        raise HTTPException(status_code=403, detail="Not your registration.")
    if reg.get("paymentStatus") != "Rejected":
        raise HTTPException(status_code=400, detail="Only rejected payments can be resubmitted.")

    utr_clean = payload.transactionId.strip()
    if not UTR_12_REGEX.match(utr_clean):
        raise HTTPException(status_code=400, detail="Enter a valid 12-digit numeric UPI Bank UTR.")

    utr_ref = db.collection("usedUtrs").document(utr_clean)
    if utr_ref.get().exists:
        raise HTTPException(status_code=409, detail="This Transaction ID has already been used.")

    now_iso = datetime.now(timezone.utc).isoformat()
    utr_ref.set({
        "registrationId": payload.registrationId,
        "subEventId": reg.get("subEventId"),
        "studentUid": user["uid"],
        "createdAt": now_iso,
    })
    reg_ref.update({
        "studentUid": user["uid"],
        "transactionId": utr_clean,
        "paymentStatus": "Pending",
        "rejectionReason": "",
        "utrAttempts": int(reg.get("utrAttempts", 1)) + 1,
        "updatedAt": now_iso,
    })
    return {"status": "ok", "transactionId": utr_clean, "paymentStatus": "Pending"}


@router.get("/search-utr")
async def search_by_utr(
    q: str,
    subEventId: Optional[str] = None,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    term = re.sub(r"\s+", "", q or "")
    if len(term) < 4:
        raise HTTPException(status_code=400, detail="Enter at least 4 digits of the Transaction ID.")

    db = get_db()
    query = db.collection("registrations")
    if subEventId:
        ev_snap = db.collection("subEvents").document(subEventId).get()
        if not ev_snap.exists:
            raise HTTPException(status_code=404, detail="Sub-event not found.")
        assert_event_access(user, ev_snap.to_dict())
        query = query.where("subEventId", "==", subEventId)
    elif user["role"] == "faculty":
        raise HTTPException(status_code=400, detail="Faculty must specify subEventId.")

    matches = []
    for doc in query.stream():
        d = doc.to_dict()
        utr = str(d.get("transactionId", ""))
        if utr and (term in utr or utr.endswith(term)):
            matches.append(d)

    return {"query": term, "matches": matches}


@router.post("/verify")
async def verify_payment(
    payload: VerifyDecisionRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    reg_ref = db.collection("registrations").document(payload.registrationId)
    snap = reg_ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Registration not found.")
    reg = snap.to_dict()

    ev_snap = db.collection("subEvents").document(reg["subEventId"]).get()
    if ev_snap.exists:
        assert_event_access(user, ev_snap.to_dict())

    now_iso = datetime.now(timezone.utc).isoformat()
    if payload.decision == "accept":
        new_status = "Confirmed"
        reason = ""
    elif payload.decision == "reject":
        new_status = "Rejected"
        if payload.reasonType == "custom" and payload.customMessage:
            reason = payload.customMessage.strip()
        else:
            reason = "Invalid or unmatched Transaction ID (UTR). Please verify your 12-digit Bank UTR and resubmit."
        old_utr = reg.get("transactionId")
        if old_utr:
            db.collection("usedUtrs").document(old_utr).delete()
    else:
        raise HTTPException(status_code=400, detail="Decision must be 'accept' or 'reject'.")

    reg_ref.update({
        "paymentStatus": new_status,
        "rejectionReason": reason,
        "verifiedByUid": user["uid"],
        "verifiedByName": user["name"],
        "verifiedAt": now_iso,
        "updatedAt": now_iso,
    })

    if reg.get("teamId"):
        teammates = db.collection("registrations").where("teamId", "==", reg["teamId"]).stream()
        for t_doc in teammates:
            if t_doc.id != reg_ref.id:
                t_doc.reference.update({
                    "paymentStatus": new_status,
                    "rejectionReason": reason,
                    "updatedAt": now_iso,
                })

    if reg.get("comboGroupId"):
        combo_regs = db.collection("registrations").where("comboGroupId", "==", reg["comboGroupId"]).stream()
        for c_doc in combo_regs:
            if c_doc.id != reg_ref.id:
                c_doc.reference.update({
                    "paymentStatus": new_status,
                    "rejectionReason": reason,
                    "verifiedByUid": user["uid"],
                    "verifiedByName": user["name"],
                    "verifiedAt": now_iso,
                    "updatedAt": now_iso,
                })

    subject = (
        f"Payment Confirmed — {reg.get('subEventName')}"
        if new_status == "Confirmed"
        else f"Action Required: Payment Verification Update — {reg.get('subEventName')}"
    )
    html = (
        f"<p>Hello {reg.get('studentName')},</p>"
        f"<p>Your payment for <strong>{reg.get('subEventName')}</strong> is now <strong>{new_status}</strong>.</p>"
        + (f"<p><strong>Reason:</strong> {reason}</p><p>Log in to resubmit your 12-digit Bank UTR.</p>" if reason else "<p>Your Digital Event Pass & QR Code are now unlocked in your dashboard.</p>")
    )
    await send_batch_email(
        [{"email": reg.get("studentEmail", ""), "name": reg.get("studentName", "")}],
        subject,
        html,
    )

    return {"status": "ok", "registrationId": payload.registrationId, "paymentStatus": new_status, "reason": reason}


@router.post("/parse-statement")
async def parse_statement_preview(
    subEventId: str = Form(...),
    password: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    file_bytes = await file.read()
    try:
        parsed_txns = parse_statement_file(file.filename or "statement.pdf", file_bytes, password=password)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse statement: {exc}") from exc

    txn_map = {t["utr"]: t for t in parsed_txns}
    pending_docs = list(
        db.collection("registrations")
        .where("subEventId", "==", subEventId)
        .where("paymentStatus", "==", "Pending")
        .stream()
    )

    matched = []
    amount_mismatches = []
    unmatched = []

    for doc in pending_docs:
        reg = doc.to_dict()
        utr = str(reg.get("transactionId", "")).strip()
        expected_fee = float(reg.get("feeAmount", ev.get("feeAmount", 0)) or 0)
        txn = txn_map.get(utr)

        if not txn:
            unmatched.append(reg)
            continue

        paid_amt = txn.get("amount")
        if paid_amt is not None and abs(float(paid_amt) - expected_fee) > 0.5:
            amount_mismatches.append({
                **reg,
                "statementAmount": paid_amt,
                "expectedAmount": expected_fee,
            })
        else:
            matched.append({
                **reg,
                "statementAmount": paid_amt if paid_amt is not None else expected_fee,
            })

    return {
        "parsedTransactionsCount": len(parsed_txns),
        "matched": matched,
        "amountMismatches": amount_mismatches,
        "unmatched": unmatched,
    }


@router.post("/bulk-approve")
async def bulk_approve_payments(
    payload: BulkApproveRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """Confirm and approve all matched registration IDs and sync all teammates sharing the same teamId."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    now_iso = datetime.now(timezone.utc).isoformat()
    recipients = []
    seen_emails = set()
    approved_count = 0

    for reg_id in payload.registrationIds:
        ref = db.collection("registrations").document(reg_id)
        snap = ref.get()
        if not snap.exists:
            continue
        reg = snap.to_dict()
        if reg.get("subEventId") != payload.subEventId:
            continue

        update_body = {
            "paymentStatus": "Confirmed",
            "rejectionReason": "",
            "verifiedByUid": user["uid"],
            "verifiedByName": f"{user['name']} (Statement Match)",
            "verifiedAt": now_iso,
            "updatedAt": now_iso,
        }
        ref.update(update_body)
        approved_count += 1

        if reg.get("studentEmail") and reg["studentEmail"] not in seen_emails:
            seen_emails.add(reg["studentEmail"])
            recipients.append({"email": reg["studentEmail"], "name": reg.get("studentName", "")})

        # Sync teammates sharing the same teamId
        if reg.get("teamId"):
            teammates = db.collection("registrations").where("teamId", "==", reg["teamId"]).stream()
            for t_doc in teammates:
                if t_doc.id != ref.id:
                    t_doc.reference.update(update_body)
                    t_data = t_doc.to_dict()
                    t_email = t_data.get("studentEmail")
                    if t_email and t_email not in seen_emails:
                        seen_emails.add(t_email)
                        recipients.append({"email": t_email, "name": t_data.get("studentName", "")})

    await send_batch_email(
        recipients,
        f"Payment Confirmed — {ev.get('name')}",
        f"<p>Your registration payment for <strong>{ev.get('name')}</strong> has been verified. Your Digital Event Pass & QR Code are now active in your dashboard.</p>",
    )

    return {"status": "ok", "approvedCount": approved_count}


class ComboRegisterRequest(BaseModel):
    festId: str
    subEventIds: List[str]
    transactionId: str


class RemoveTeamMemberRequest(BaseModel):
    teamCode: str
    registrationId: str


@router.post("/register-combo")
async def register_combo_pass(
    payload: ComboRegisterRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Register a student for multiple sub-events under a Fest Combo Pass with a single 12-digit UPI UTR."""
    db = get_db()
    fest_snap = db.collection("fests").document(payload.festId).get()
    if not fest_snap.exists:
        raise HTTPException(status_code=404, detail="Fest not found.")
    fest = fest_snap.to_dict()
    if not fest.get("comboPassEnabled"):
        raise HTTPException(status_code=400, detail="Combo Pass is not enabled for this fest.")

    selected_ids = list(dict.fromkeys([eid.strip() for eid in payload.subEventIds if eid.strip()]))
    max_events = int(fest.get("comboPassMaxEvents", 3) or 3)
    if not selected_ids:
        raise HTTPException(status_code=400, detail="Select at least one event for your Combo Pass.")
    if len(selected_ids) > max_events:
        raise HTTPException(status_code=400, detail=f"You can select up to {max_events} events with this Combo Pass.")

    utr_clean = payload.transactionId.strip()
    if not UTR_12_REGEX.match(utr_clean):
        raise HTTPException(status_code=400, detail="Enter a valid 12-digit numeric Bank UTR.")
    if db.collection("usedUtrs").document(utr_clean).get().exists:
        raise HTTPException(status_code=409, detail="This Transaction ID (UTR) has already been used.")

    student_snap = db.collection("users").document(user["uid"]).get()
    profile = student_snap.to_dict() if student_snap.exists else {}
    now_iso = datetime.now(timezone.utc).isoformat()
    combo_group_id = f"COMBO-{secrets.token_hex(4).upper()}"
    combo_fee = float(fest.get("comboPassFee", 0) or 0)

    created_regs = []
    for idx, ev_id in enumerate(selected_ids):
        ev_snap = db.collection("subEvents").document(ev_id).get()
        if not ev_snap.exists:
            raise HTTPException(status_code=404, detail="One of the selected events was not found.")
        ev = ev_snap.to_dict()
        if ev.get("registrationClosed"):
            raise HTTPException(status_code=400, detail=f"Registrations are closed for {ev.get('name')}.")
        if ev.get("scope") == "Intra-College" and not profile.get("isInternal"):
            raise HTTPException(status_code=403, detail=f"{ev.get('name')} is Intra-College only.")

        existing = list(
            db.collection("registrations")
            .where("subEventId", "==", ev_id)
            .where("studentUid", "==", user["uid"])
            .limit(1)
            .stream()
        )
        if existing:
            raise HTTPException(status_code=409, detail=f"You are already registered for {ev.get('name')}.")

        reg_ref = db.collection("registrations").document()
        reg_doc = {
            "registrationId": reg_ref.id,
            "festId": payload.festId,
            "subEventId": ev_id,
            "subEventName": ev.get("name", ""),
            "eventStartTime": ev.get("startTime", ""),
            "studentUid": user["uid"],
            "studentName": profile.get("fullName", user["name"]),
            "studentEmail": profile.get("email", user["email"]),
            "studentPhone": profile.get("phone", ""),
            "collegeName": profile.get("collegeName", ""),
            "rollNumber": profile.get("rollNumber", ""),
            "department": profile.get("department", ""),
            "year": profile.get("year", ""),
            "isInternal": bool(profile.get("isInternal", False)),
            "teamId": None,
            "teamCode": None,
            "teamName": f"Combo Pass ({fest.get('comboPassName', 'Fest Combo')})",
            "projectTitle": "",
            "submissionUrl": "",
            "customResponses": {},
            "comboGroupId": combo_group_id,
            "feeAmount": combo_fee if idx == 0 else 0.0,
            "paymentMethod": "UPI",
            "transactionId": utr_clean,
            "paymentStatus": "Pending",
            "rejectionReason": "",
            "passToken": f"PASS-{secrets.token_hex(3).upper()}",
            "certificateId": f"CERT-{secrets.token_hex(4).upper()}",
            "certificateDownloaded": False,
            "certificateDownloadCount": 0,
            "attendanceStatus": "Registered",
            "roundStatus": (ev.get("rounds") or [""])[0] if ev.get("hasRounds") else "",
            "resultStatus": "Participated",
            "registrationSource": "COMBO_PASS",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        }
        reg_ref.set(reg_doc)
        created_regs.append(reg_doc)

    db.collection("usedUtrs").document(utr_clean).set({
        "registrationId": created_regs[0]["registrationId"],
        "comboGroupId": combo_group_id,
        "subEventId": selected_ids[0],
        "studentUid": user["uid"],
        "createdAt": now_iso,
    })

    return {"status": "ok", "comboGroupId": combo_group_id, "count": len(created_regs)}


@router.get("/team/{team_code}")
async def get_team_roster(
    team_code: str,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Fetch team metadata and member list by teamCode for Team Leader, Members, Faculty, or Admin."""
    db = get_db()
    code_clean = team_code.strip().upper()
    teams = list(db.collection("teams").where("teamCode", "==", code_clean).limit(1).stream())
    if not teams:
        raise HTTPException(status_code=404, detail="Team not found.")
    team = {"id": teams[0].id, **teams[0].to_dict()}

    members = [
        {
            "registrationId": d.id,
            "studentUid": d.to_dict().get("studentUid", ""),
            "studentName": d.to_dict().get("studentName", ""),
            "rollNumber": d.to_dict().get("rollNumber", ""),
            "studentEmail": d.to_dict().get("studentEmail", ""),
            "collegeName": d.to_dict().get("collegeName", ""),
            "isLeader": d.to_dict().get("studentUid") == team.get("leaderUid"),
        }
        for d in db.collection("registrations").where("teamCode", "==", code_clean).stream()
    ]

    return {
        "teamCode": code_clean,
        "teamName": team.get("teamName", ""),
        "leaderUid": team.get("leaderUid", ""),
        "isCurrentUserLeader": team.get("leaderUid") == user["uid"] or user["role"] in ("admin", "faculty"),
        "members": members,
    }


@router.post("/team/remove-member")
async def remove_team_member(
    payload: RemoveTeamMemberRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Allow Team Leader, Faculty, or Admin to remove a non-leader member from a team."""
    db = get_db()
    code_clean = payload.teamCode.strip().upper()
    teams = list(db.collection("teams").where("teamCode", "==", code_clean).limit(1).stream())
    if not teams:
        raise HTTPException(status_code=404, detail="Team not found.")
    team_doc = teams[0]
    team = team_doc.to_dict()

    if team.get("leaderUid") != user["uid"] and user["role"] not in ("admin", "faculty"):
        raise HTTPException(status_code=403, detail="Only the Team Leader, Faculty, or Admin can remove members.")

    reg_ref = db.collection("registrations").document(payload.registrationId)
    reg_snap = reg_ref.get()
    if not reg_snap.exists:
        raise HTTPException(status_code=404, detail="Member registration not found.")
    reg = reg_snap.to_dict()

    if reg.get("teamCode") != code_clean:
        raise HTTPException(status_code=400, detail="Registration does not belong to this team.")
    if reg.get("studentUid") == team.get("leaderUid"):
        raise HTTPException(status_code=400, detail="The Team Leader cannot be removed from the team.")

    reg_ref.delete()
    member_uids = [u for u in (team.get("memberUids") or []) if u != reg.get("studentUid")]
    team_doc.reference.update({"memberUids": member_uids})
    return {"status": "ok", "removedRegistrationId": payload.registrationId}
