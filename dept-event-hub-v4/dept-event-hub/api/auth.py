from typing import Any, Dict, List

from fastapi import Depends, Header, HTTPException, status

from api.firebase_client import get_auth, get_db


async def get_current_user(authorization: str = Header(default="")) -> Dict[str, Any]:
    """Verify Firebase ID token and hydrate role from Firestore/custom claims."""
    if not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header.",
        )

    id_token = authorization.split("Bearer ", 1)[1].strip()
    try:
        decoded = get_auth().verify_id_token(id_token)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication token: {exc}",
        ) from exc

    uid = decoded["uid"]
    db = get_db()
    user_doc = db.collection("users").document(uid).get()
    user_data = user_doc.to_dict() if user_doc.exists else {}

    role = decoded.get("role") or user_data.get("role") or "student"
    return {
        "uid": uid,
        "email": (decoded.get("email") or user_data.get("email") or "").lower(),
        "name": user_data.get("fullName") or decoded.get("name") or "User",
        "role": role,
        "profile": user_data,
    }


def require_roles(allowed_roles: List[str]):
    async def _guard(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role: {', '.join(allowed_roles)}.",
            )
        return user

    return _guard


def assert_event_access(user: Dict[str, Any], event_data: Dict[str, Any], allow_volunteer: bool = False):
    """Ensure faculty or volunteer is assigned to the target sub-event."""
    if user["role"] == "admin":
        return
    uid = user["uid"]
    coordinators = event_data.get("coordinatorIds", [])
    volunteers = event_data.get("volunteerIds", [])

    if user["role"] == "faculty" and uid in coordinators:
        return
    if allow_volunteer and user["role"] == "volunteer" and uid in volunteers:
        return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You are not assigned to this sub-event.",
    )
