import html
import os
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Response

from api.auth import assert_event_access, require_roles
from api.firebase_client import get_db
from api.services.export_service import build_hackathon_master_xlsx, build_od_attendance_xlsx, build_registrations_xlsx

router = APIRouter(prefix="/api/exports", tags=["exports"])

DEFAULT_COLLEGE = "Parvathaneni Brahmayya Siddhartha College of Arts & Science"
DEFAULT_DEPT = "Department of Data Science and Artificial Intelligence"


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
    home_college = os.getenv("VITE_HOME_COLLEGE_NAME", DEFAULT_COLLEGE)
    xlsx_bytes = build_od_attendance_xlsx(ev.get("name", "Event"), home_college, regs)
    filename = f"{ev.get('name', 'Event').replace(' ', '_')}_OD_Attendance.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/print-desk-sheet")
async def print_desk_sheet(
    subEventId: str,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """Print-ready Judge & Desk Sign-In Sheet for a sub-event."""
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
    regs.sort(key=lambda r: (r.get("teamName") or "", r.get("studentName") or ""))

    college = html.escape(os.getenv("VITE_HOME_COLLEGE_NAME", DEFAULT_COLLEGE))
    dept = html.escape(os.getenv("VITE_DEPARTMENT_NAME", DEFAULT_DEPT))
    ev_name = html.escape(ev.get("name", "Event"))
    ev_meta = html.escape(f"{ev.get('eventDate', '')}  |  {ev.get('startTime', 'TBA')}  |  Venue: {ev.get('venue', 'TBA')}")

    rows_html = ""
    for idx, r in enumerate(regs, 1):
        rows_html += (
            f"<tr>"
            f"<td style='text-align:center'>{idx}</td>"
            f"<td><strong>{html.escape(r.get('studentName', ''))}</strong><br/><span style='font-size:11px;color:#555'>{html.escape(r.get('passToken', ''))}</span></td>"
            f"<td>{html.escape(r.get('rollNumber', ''))}</td>"
            f"<td>{html.escape(r.get('collegeName', ''))}</td>"
            f"<td>{html.escape(r.get('teamName', 'Solo'))}</td>"
            f"<td style='text-align:center'>{html.escape(r.get('paymentStatus', ''))}</td>"
            f"<td style='width:90px'></td>"
            f"<td style='width:110px'></td>"
            f"</tr>"
        )
    if not rows_html:
        rows_html = "<tr><td colspan='8' style='text-align:center;padding:24px;color:#666'>No participants registered yet.</td></tr>"

    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>{ev_name} — Desk & Judge Sheet</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; color: #111; margin: 24px; }}
    .no-print {{ display: flex; justify-content: flex-end; margin-bottom: 14px; }}
    .btn {{ background: #4f46e5; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer; }}
    .header {{ text-align: center; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 16px; }}
    .college {{ font-size: 15px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; }}
    .dept {{ font-size: 13px; font-weight: 600; color: #333; margin-top: 2px; }}
    .title {{ font-size: 16px; font-weight: 700; margin-top: 8px; }}
    .meta {{ font-size: 12px; color: #444; margin-top: 3px; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 12px; }}
    th, td {{ border: 1px solid #333; padding: 6px 8px; text-align: left; }}
    th {{ background: #f3f4f6; font-weight: 700; }}
    .footer {{ margin-top: 36px; display: flex; justify-content: space-between; font-size: 12px; font-weight: 600; }}
    @media print {{ .no-print {{ display: none; }} body {{ margin: 12px; }} }}
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">Print / Save as PDF</button></div>
  <div class="header">
    <div class="college">{college}</div>
    <div class="dept">{dept}</div>
    <div class="title">{ev_name} — Desk Sign-In &amp; Judge Evaluation Sheet</div>
    <div class="meta">{ev_meta} &nbsp;|&nbsp; Total Registered: {len(regs)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:40px;text-align:center">S.No</th>
        <th>Participant Name &amp; Pass</th>
        <th>Roll No</th>
        <th>College</th>
        <th>Team</th>
        <th style="text-align:center">Payment</th>
        <th>Score</th>
        <th>Signature</th>
      </tr>
    </thead>
    <tbody>{rows_html}</tbody>
  </table>
  <div class="footer">
    <span>Faculty Coordinator Signature</span>
    <span>Judge / Jury Signature</span>
    <span>Head of Department</span>
  </div>
</body>
</html>"""
    return Response(content=page, media_type="text/html; charset=utf-8")


@router.get("/print-winners-sheet")
async def print_winners_sheet(
    festId: Optional[str] = None,
    user: Dict[str, Any] = Depends(require_roles(["admin"])),
):
    """Print-ready Valedictory / Stage Winner Announcement Sheet across all events."""
    db = get_db()
    ev_query = db.collection("subEvents")
    if festId:
        ev_query = ev_query.where("festId", "==", festId)
    events = [{"id": d.id, **d.to_dict()} for d in ev_query.stream()]

    reg_query = db.collection("registrations")
    if festId:
        reg_query = reg_query.where("festId", "==", festId)
    all_regs = [d.to_dict() for d in reg_query.stream()]

    college = html.escape(os.getenv("VITE_HOME_COLLEGE_NAME", DEFAULT_COLLEGE))
    dept = html.escape(os.getenv("VITE_DEPARTMENT_NAME", DEFAULT_DEPT))

    sections_html = ""
    for ev in events:
        winners = [
            r for r in all_regs
            if r.get("subEventId") == ev["id"] and r.get("resultStatus") not in (None, "", "Participated")
        ]
        if not winners:
            continue
        winners.sort(key=lambda r: (r.get("resultStatus") or "", -(float(r.get("totalScore", 0) or 0))))
        rows = ""
        for w in winners:
            score_str = f"{w.get('totalScore')} / {w.get('maxPossibleScore', 100)}" if w.get("totalScore") else "—"
            rows += (
                f"<tr>"
                f"<td><strong>{html.escape(w.get('resultStatus', ''))}</strong></td>"
                f"<td>{html.escape(w.get('studentName', ''))}</td>"
                f"<td>{html.escape(w.get('rollNumber', ''))}</td>"
                f"<td>{html.escape(w.get('teamName', 'Solo'))}</td>"
                f"<td>{html.escape(w.get('collegeName', ''))}</td>"
                f"<td style='text-align:center'>{score_str}</td>"
                f"</tr>"
            )
        sections_html += (
            f"<h3>{html.escape(ev.get('name', 'Event'))}</h3>"
            f"<table><thead><tr><th>Award</th><th>Winner Name</th><th>Roll No</th><th>Team</th><th>College</th><th>Score</th></tr></thead>"
            f"<tbody>{rows}</tbody></table>"
        )

    if not sections_html:
        sections_html = "<p style='text-align:center;color:#555;padding:30px'>No winners have been assigned yet.</p>"

    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Valedictory Stage Winner Announcement Sheet</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; color: #111; margin: 24px; }}
    .no-print {{ display: flex; justify-content: flex-end; margin-bottom: 14px; }}
    .btn {{ background: #4f46e5; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer; }}
    .header {{ text-align: center; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 18px; }}
    .college {{ font-size: 15px; font-weight: 800; text-transform: uppercase; }}
    .dept {{ font-size: 13px; font-weight: 600; color: #333; margin-top: 2px; }}
    .title {{ font-size: 17px; font-weight: 700; margin-top: 8px; }}
    h3 {{ font-size: 14px; margin: 18px 0 6px; color: #111; border-left: 4px solid #4f46e5; padding-left: 8px; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 10px; }}
    th, td {{ border: 1px solid #333; padding: 6px 8px; text-align: left; }}
    th {{ background: #f3f4f6; font-weight: 700; }}
    @media print {{ .no-print {{ display: none; }} body {{ margin: 12px; }} }}
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">Print / Save as PDF</button></div>
  <div class="header">
    <div class="college">{college}</div>
    <div class="dept">{dept}</div>
    <div class="title">Valedictory / Stage Winner Announcement Pack</div>
  </div>
  {sections_html}
</body>
</html>"""
    return Response(content=page, media_type="text/html; charset=utf-8")


@router.get("/hackathon-master")
async def export_hackathon_master(
    subEventId: str,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    """Export one-click Master Hackathon Excel sheet (Teams, Members, Links, Judge Averages, Ranks, Certs)."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    teams = [
        {"id": d.id, **d.to_dict()}
        for d in db.collection("teams").where("subEventId", "==", subEventId).stream()
    ]
    regs = [
        d.to_dict()
        for d in db.collection("registrations").where("subEventId", "==", subEventId).stream()
    ]
    xlsx_bytes = build_hackathon_master_xlsx(ev.get("name", "Hackathon"), teams, regs)
    filename = f"{ev.get('name', 'Hackathon').replace(' ', '_')}_Master_Sheet.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
