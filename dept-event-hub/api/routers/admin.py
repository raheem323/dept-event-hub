from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from firebase_admin import firestore as fb_firestore
from pydantic import BaseModel

from api.auth import require_roles
from api.firebase_client import get_auth, get_db

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AssignRoleRequest(BaseModel):
    email: str
    role: str  # admin | faculty | volunteer | student


class AssignEventStaffRequest(BaseModel):
    subEventId: str
    email: str
    staffType: str = "faculty"  # faculty | volunteer
    action: str = "add"  # add | remove


class CreateStaffAccountRequest(BaseModel):
    fullName: str
    email: str
    password: str
    role: str = "faculty"  # admin | faculty | volunteer
    department: str = ""
    phone: str = ""
    subEventId: Optional[str] = None


class ResetUserPasswordRequest(BaseModel):
    uid: str
    newPassword: str


class UpdateUserRequest(BaseModel):
    fullName: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None
    rollNumber: Optional[str] = None
    collegeName: Optional[str] = None
    year: Optional[str] = None
    role: Optional[str] = None  # admin | faculty | volunteer | student


@router.post("/create-staff")
async def create_staff_account(
    payload: CreateStaffAccountRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    if payload.role not in ("admin", "faculty", "volunteer"):
        raise HTTPException(status_code=400, detail="Role must be admin, faculty, or volunteer.")
    if len(payload.password or "") < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    email_clean = payload.email.strip().lower()
    if not email_clean or not payload.fullName.strip():
        raise HTTPException(status_code=400, detail="Full name and email are required.")

    db = get_db()
    fb_auth = get_auth()
    now_iso = datetime.now(timezone.utc).isoformat()

    try:
        created = fb_auth.create_user(
            email=email_clean,
            password=payload.password,
            display_name=payload.fullName.strip(),
        )
    except Exception as exc:
        raise HTTPException(status_code=409, detail=f"Could not create account: {exc}") from exc

    fb_auth.set_custom_user_claims(created.uid, {"role": payload.role})
    db.collection("users").document(created.uid).set(
        {
            "uid": created.uid,
            "fullName": payload.fullName.strip(),
            "email": email_clean,
            "role": payload.role,
            "department": payload.department.strip(),
            "phone": payload.phone.strip(),
            "collegeName": "",
            "rollNumber": "",
            "year": "",
            "isInternal": True,
            "createdAt": now_iso,
            "createdBy": user["uid"],
        }
    )

    if payload.subEventId and payload.role in ("faculty", "volunteer"):
        ev_ref = db.collection("subEvents").document(payload.subEventId)
        if ev_ref.get().exists:
            array_field = "coordinatorIds" if payload.role == "faculty" else "volunteerIds"
            ev_ref.update({
                array_field: fb_firestore.ArrayUnion([created.uid]),
                "updatedAt": now_iso,
            })

    return {
        "status": "ok",
        "uid": created.uid,
        "email": email_clean,
        "fullName": payload.fullName.strip(),
        "role": payload.role,
    }


@router.get("/users")
async def list_users(
    role: Optional[str] = None,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    db = get_db()
    query = db.collection("users")
    if role and role in ("admin", "faculty", "volunteer", "student"):
        query = query.where("role", "==", role)

    users = []
    for doc in query.stream():
        d = doc.to_dict()
        users.append({
            "uid": doc.id,
            "fullName": d.get("fullName", ""),
            "email": d.get("email", ""),
            "role": d.get("role", "student"),
            "rollNumber": d.get("rollNumber", ""),
            "collegeName": d.get("collegeName", ""),
            "department": d.get("department", ""),
            "year": d.get("year", ""),
            "phone": d.get("phone", ""),
            "createdAt": d.get("createdAt", ""),
        })

    users.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
    return {"users": users}


@router.put("/users/{uid}")
async def update_user_info(
    uid: str,
    payload: UpdateUserRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    db = get_db()
    fb_auth = get_auth()
    user_ref = db.collection("users").document(uid)
    snap = user_ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="User account not found.")

    updates: Dict[str, Any] = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "updatedBy": user["uid"],
    }
    if payload.fullName is not None:
        updates["fullName"] = payload.fullName.strip()
        try:
            fb_auth.update_user(uid, display_name=payload.fullName.strip())
        except Exception:
            pass
    if payload.phone is not None:
        updates["phone"] = payload.phone.strip()
    if payload.department is not None:
        updates["department"] = payload.department.strip()
    if payload.rollNumber is not None:
        updates["rollNumber"] = payload.rollNumber.strip().upper()
    if payload.collegeName is not None:
        updates["collegeName"] = payload.collegeName.strip()
    if payload.year is not None:
        updates["year"] = payload.year.strip()
    if payload.role is not None:
        if payload.role not in ("admin", "faculty", "volunteer", "student"):
            raise HTTPException(status_code=400, detail="Invalid role.")
        if uid == user["uid"] and payload.role != "admin":
            raise HTTPException(status_code=400, detail="You cannot remove your own Admin role.")
        updates["role"] = payload.role
        try:
            fb_auth.set_custom_user_claims(uid, {"role": payload.role})
        except Exception:
            pass

    user_ref.set(updates, merge=True)
    return {"status": "ok", "uid": uid, **updates}


@router.delete("/users/{uid}")
async def delete_user_account(
    uid: str,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    if uid == user["uid"]:
        raise HTTPException(status_code=400, detail="You cannot delete your own Admin account.")

    db = get_db()
    fb_auth = get_auth()

    try:
        fb_auth.delete_user(uid)
    except Exception:
        pass

    db.collection("users").document(uid).delete()

    now_iso = datetime.now(timezone.utc).isoformat()
    for ev_doc in db.collection("subEvents").stream():
        ev = ev_doc.to_dict()
        ev_updates: Dict[str, Any] = {}
        if uid in (ev.get("coordinatorIds") or []):
            ev_updates["coordinatorIds"] = fb_firestore.ArrayRemove([uid])
        if uid in (ev.get("volunteerIds") or []):
            ev_updates["volunteerIds"] = fb_firestore.ArrayRemove([uid])
        if ev_updates:
            ev_updates["updatedAt"] = now_iso
            ev_doc.reference.update(ev_updates)

    return {"status": "ok", "deletedUid": uid}


@router.delete("/sub-events/{event_id}")
async def delete_sub_event(
    event_id: str,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    db = get_db()
    ref = db.collection("subEvents").document(event_id)
    if not ref.get().exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ref.delete()
    return {"status": "ok", "deletedEventId": event_id}


@router.delete("/sub-events/{event_id}/clear-data")
async def clear_sub_event_user_data(
    event_id: str,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    """
    Delete all student registrations, teams, and UTR records for a sub-event,
    while keeping the sub-event settings and Canva certificate templates intact.
    """
    db = get_db()
    ev_ref = db.collection("subEvents").document(event_id)
    if not ev_ref.get().exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")

    deleted_regs = 0
    for doc in db.collection("registrations").where("subEventId", "==", event_id).stream():
        doc.reference.delete()
        deleted_regs += 1

    deleted_teams = 0
    for doc in db.collection("teams").where("subEventId", "==", event_id).stream():
        doc.reference.delete()
        deleted_teams += 1

    deleted_utrs = 0
    for doc in db.collection("usedUtrs").where("subEventId", "==", event_id).stream():
        doc.reference.delete()
        deleted_utrs += 1

    return {
        "status": "ok",
        "eventId": event_id,
        "deletedRegistrations": deleted_regs,
        "deletedTeams": deleted_teams,
        "deletedUtrs": deleted_utrs,
    }


@router.delete("/fests/{fest_id}")
async def delete_fest(
    fest_id: str,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    db = get_db()
    ref = db.collection("fests").document(fest_id)
    if not ref.get().exists:
        raise HTTPException(status_code=404, detail="Fest not found.")
    for ev_doc in db.collection("subEvents").where("festId", "==", fest_id).stream():
        ev_doc.reference.delete()
    ref.delete()
    return {"status": "ok", "deletedFestId": fest_id}


@router.delete("/fests/{fest_id}/clear-data")
async def clear_fest_user_data(
    fest_id: str,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    """
    Delete all student registrations, teams, and UTRs across a fest,
    while keeping the Fest, all Sub-Events, and all Certificate Templates intact for reuse.
    """
    db = get_db()
    if not db.collection("fests").document(fest_id).get().exists:
        raise HTTPException(status_code=404, detail="Fest not found.")

    ev_ids = [d.id for d in db.collection("subEvents").where("festId", "==", fest_id).stream()]
    deleted_regs = 0
    deleted_teams = 0
    deleted_utrs = 0

    for doc in db.collection("registrations").where("festId", "==", fest_id).stream():
        doc.reference.delete()
        deleted_regs += 1

    for ev_id in ev_ids:
        for doc in db.collection("teams").where("subEventId", "==", ev_id).stream():
            doc.reference.delete()
            deleted_teams += 1
        for doc in db.collection("usedUtrs").where("subEventId", "==", ev_id).stream():
            doc.reference.delete()
            deleted_utrs += 1

    return {
        "status": "ok",
        "festId": fest_id,
        "deletedRegistrations": deleted_regs,
        "deletedTeams": deleted_teams,
        "deletedUtrs": deleted_utrs,
    }


@router.get("/event-details/{event_id}")
async def get_admin_event_details(
    event_id: str,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    """Return full event details, live metrics, certificate download stats, and participants."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(event_id).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = {"id": ev_snap.id, **ev_snap.to_dict()}

    regs = [
        {"id": d.id, **d.to_dict()}
        for d in db.collection("registrations").where("subEventId", "==", event_id).stream()
    ]
    regs.sort(key=lambda r: r.get("createdAt", ""), reverse=True)

    confirmed = sum(1 for r in regs if r.get("paymentStatus") == "Confirmed")
    pending = sum(1 for r in regs if r.get("paymentStatus") == "Pending")
    present = sum(1 for r in regs if r.get("attendanceStatus") == "Present")
    winners = sum(1 for r in regs if r.get("resultStatus") not in (None, "", "Participated"))
    cert_downloaded = sum(1 for r in regs if r.get("certificateDownloaded"))
    verified_upi = sum(
        float(r.get("feeAmount", 0) or 0)
        for r in regs
        if r.get("paymentMethod") == "UPI" and r.get("paymentStatus") == "Confirmed"
    )
    cash_total = sum(
        float(r.get("feeAmount", 0) or 0)
        for r in regs
        if r.get("paymentMethod") == "CASH" and r.get("paymentStatus") == "Confirmed"
    )

    return {
        "event": ev,
        "stats": {
            "total": len(regs),
            "confirmed": confirmed,
            "pending": pending,
            "present": present,
            "winners": winners,
            "certDownloaded": cert_downloaded,
            "certNotDownloaded": max(0, present - cert_downloaded),
            "verifiedUpi": verified_upi,
            "onSpotCash": cash_total,
            "totalRevenue": verified_upi + cash_total,
        },
        "participants": regs,
    }


@router.post("/reset-password")
async def reset_user_password(
    payload: ResetUserPasswordRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    if len(payload.newPassword or "") < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters.")

    fb_auth = get_auth()
    try:
        updated = fb_auth.update_user(payload.uid, password=payload.newPassword)
    except Exception as exc:
        raise HTTPException(status_code=404, detail=f"Failed to update password: {exc}") from exc

    return {"status": "ok", "uid": updated.uid, "email": updated.email}


@router.post("/assign-role")
async def assign_role(
    payload: AssignRoleRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    if payload.role not in ("admin", "faculty", "volunteer", "student"):
        raise HTTPException(status_code=400, detail="Invalid role.")

    db = get_db()
    fb_auth = get_auth()
    try:
        target = fb_auth.get_user_by_email(payload.email.strip().lower())
    except Exception as exc:
        raise HTTPException(status_code=404, detail="No user account found with that email.") from exc

    fb_auth.set_custom_user_claims(target.uid, {"role": payload.role})
    db.collection("users").document(target.uid).set(
        {
            "role": payload.role,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "updatedBy": user["uid"],
        },
        merge=True,
    )
    return {"status": "ok", "uid": target.uid, "email": target.email, "role": payload.role}


@router.post("/assign-event-staff")
async def assign_event_staff(
    payload: AssignEventStaffRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    if payload.staffType not in ("faculty", "volunteer"):
        raise HTTPException(status_code=400, detail="staffType must be 'faculty' or 'volunteer'.")
    if payload.action not in ("add", "remove"):
        raise HTTPException(status_code=400, detail="action must be 'add' or 'remove'.")

    db = get_db()
    fb_auth = get_auth()
    ev_ref = db.collection("subEvents").document(payload.subEventId)
    if not ev_ref.get().exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")

    try:
        target = fb_auth.get_user_by_email(payload.email.strip().lower())
    except Exception as exc:
        raise HTTPException(status_code=404, detail="No user account found with that email.") from exc

    array_field = "coordinatorIds" if payload.staffType == "faculty" else "volunteerIds"
    now_iso = datetime.now(timezone.utc).isoformat()

    if payload.action == "add":
        fb_auth.set_custom_user_claims(target.uid, {"role": payload.staffType})
        db.collection("users").document(target.uid).set(
            {"role": payload.staffType, "updatedAt": now_iso, "updatedBy": user["uid"]},
            merge=True,
        )
        ev_ref.update({
            array_field: fb_firestore.ArrayUnion([target.uid]),
            "updatedAt": now_iso,
        })
    else:
        ev_ref.update({
            array_field: fb_firestore.ArrayRemove([target.uid]),
            "updatedAt": now_iso,
        })

    return {
        "status": "ok",
        "subEventId": payload.subEventId,
        "uid": target.uid,
        "email": target.email,
        "staffType": payload.staffType,
        "action": payload.action,
    }


@router.get("/analytics")
async def get_admin_analytics(
    festId: str | None = None,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    db = get_db()
    query = db.collection("registrations")
    if festId:
        query = query.where("festId", "==", festId)

    docs = [d.to_dict() for d in query.stream()]
    total = len(docs)
    internal_count = sum(1 for r in docs if r.get("isInternal"))
    external_count = total - internal_count
    checked_in = sum(1 for r in docs if r.get("attendanceStatus") == "Present")
    certs_downloaded = sum(1 for r in docs if r.get("certificateDownloaded"))

    verified_upi = 0.0
    pending_upi = 0.0
    cash_total = 0.0
    cash_by_coordinator: Dict[str, Dict[str, Any]] = defaultdict(
        lambda: {"coordinatorName": "Unknown", "count": 0, "amount": 0.0}
    )
    college_counts: Dict[str, int] = defaultdict(int)

    for r in docs:
        fee = float(r.get("feeAmount", 0) or 0)
        method = r.get("paymentMethod", "FREE")
        status = r.get("paymentStatus", "Confirmed")
        college = r.get("collegeName", "Unknown").strip() or "Unknown"
        college_counts[college] += 1

        if method == "UPI":
            if status == "Confirmed":
                verified_upi += fee
            elif status == "Pending":
                pending_upi += fee
        elif method == "CASH" and status == "Confirmed":
            cash_total += fee
            cid = r.get("collectedByUid") or "unknown"
            entry = cash_by_coordinator[cid]
            entry["coordinatorName"] = r.get("collectedByName") or "Coordinator"
            entry["count"] += 1
            entry["amount"] += fee

    top_colleges: List[Dict[str, Any]] = [
        {"college": k, "count": v}
        for k, v in sorted(college_counts.items(), key=lambda x: x[1], reverse=True)[:10]
    ]

    return {
        "totalRegistrations": total,
        "internalCount": internal_count,
        "externalCount": external_count,
        "checkedInCount": checked_in,
        "certsDownloadedCount": certs_downloaded,
        "checkInRate": round((checked_in / total) * 100, 1) if total else 0.0,
        "revenue": {
            "verifiedUpi": verified_upi,
            "pendingUpi": pending_upi,
            "onSpotCash": cash_total,
            "totalConfirmed": verified_upi + cash_total,
        },
        "cashByCoordinator": list(cash_by_coordinator.values()),
        "topColleges": top_colleges,
    }
