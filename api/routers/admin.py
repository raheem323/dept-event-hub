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


@router.post("/create-staff")
async def create_staff_account(
    payload: CreateStaffAccountRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    """Create a Faculty Coordinator, Volunteer, or Admin account with Admin-set credentials."""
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
    """List all registered accounts (Admin, Faculty, Volunteer, Student) without exposing password hashes."""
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


@router.post("/reset-password")
async def reset_user_password(
    payload: ResetUserPasswordRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    """Allow Admin to set or reset any Student, Faculty, or Volunteer password directly via Firebase Auth."""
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
    """Assign or remove a Faculty Coordinator or Student Volunteer on a sub-event by email."""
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
    """Live Command Dashboard metrics: counts, Intra/Inter split, Revenue, Cash by Coordinator."""
    db = get_db()
    query = db.collection("registrations")
    if festId:
        query = query.where("festId", "==", festId)

    docs = [d.to_dict() for d in query.stream()]
    total = len(docs)
    internal_count = sum(1 for r in docs if r.get("isInternal"))
    external_count = total - internal_count
    checked_in = sum(1 for r in docs if r.get("attendanceStatus") == "Present")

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
