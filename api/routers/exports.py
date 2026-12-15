import os
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Response

from api.auth import assert_event_access, require_roles
from api.firebase_client import get_db
from api.services.export_service import build_od_attendance_xlsx, build_registrations_xlsx

router = APIRouter(prefix="/api/exports", tags=["exports"])


@router.get("/registrations")
async def export_registrations(
    subEventId: Optional[str] = None,
    festId: Optional[str] = None,
    attendanceOnly: bool = False,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    query = db.collection("registrations")
    title = "All_Events"

    if subEventId:
        ev_snap = db.collection("subEvents").document(subEventId).get()
        if not ev_snap.exists:
            raise HTTPException(status_code=404, detail="Sub-event not found.")
        ev = ev_snap.to_dict()
        assert_event_access(user, ev)
        title = ev.get("name", "Event")
        query = query.where("subEventId", "==", subEventId)
    elif user["role"] == "faculty":
        raise HTTPException(status_code=400, detail="Faculty must select a sub-event to export.")
    elif festId:
        query = query.where("festId", "==", festId)

    regs = [d.to_dict() for d in query.stream()]
    if attendanceOnly:
        regs = [r for r in regs if r.get("attendanceStatus") == "Present"]

    xlsx_bytes = build_registrations_xlsx(title, regs)
    filename = f"{title.replace(' ', '_')}_Registrations.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/od-attendance")
async def export_od_attendance(
    subEventId: str,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """Export Intra-College Checked-In OD Attendance sheet grouped by Branch & Year."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Sub-event not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    regs = [
        d.to_dict()
        for d in db.collection("registrations").where("subEventId", "==", subEventId).stream()
    ]
    home_college = os.getenv("VITE_HOME_COLLEGE_NAME", "")
    xlsx_bytes = build_od_attendance_xlsx(ev.get("name", "Event"), home_college, regs)
    filename = f"{ev.get('name', 'Event').replace(' ', '_')}_OD_Attendance.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
