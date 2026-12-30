import io
from collections import defaultdict
from typing import Any, Dict, List

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill


def _style_header(ws, row_idx: int, col_count: int):
    fill = PatternFill(start_color="111318", end_color="111318", fill_type="solid")
    font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    for col in range(1, col_count + 1):
        cell = ws.cell(row=row_idx, column=col)
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(horizontal="left", vertical="center")


def _autofit_columns(ws):
    for col in ws.columns:
        max_len = 0
        col_letter = col[0].column_letter
        for cell in col:
            val = str(cell.value or "")
            if len(val) > max_len:
                max_len = len(val)
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 12), 42)


def build_registrations_xlsx(
    title: str,
    registrations: List[Dict[str, Any]],
) -> bytes:
    """Export filtered student & team registrations (including Admin-defined custom fields) to Excel."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Registrations"

    custom_keys: List[str] = []
    for reg in registrations:
        for k in (reg.get("customResponses") or {}).keys():
            if k not in custom_keys:
                custom_keys.append(k)

    headers = [
        "Pass ID",
        "Student Name",
        "Email",
        "Phone",
        "College",
        "Roll Number",
        "Department",
        "Year",
        "Event",
        "Team Name",
        "Project Title",
        "Payment Method",
        "UTR / Ref",
        "Payment Status",
        "Attendance",
        "Round Status",
        "Result / Award",
        "Collected By",
        *custom_keys,
    ]
    ws.append(headers)
    _style_header(ws, 1, len(headers))

    for reg in registrations:
        custom_map = reg.get("customResponses") or {}
        ws.append([
            reg.get("passToken", ""),
            reg.get("studentName", ""),
            reg.get("studentEmail", ""),
            reg.get("studentPhone", ""),
            reg.get("collegeName", ""),
            reg.get("rollNumber", ""),
            reg.get("department", ""),
            reg.get("year", ""),
            reg.get("subEventName", title),
            reg.get("teamName", "Solo"),
            reg.get("projectTitle", ""),
            reg.get("paymentMethod", "FREE"),
            reg.get("transactionId", ""),
            reg.get("paymentStatus", ""),
            reg.get("attendanceStatus", "Registered"),
            reg.get("roundStatus", ""),
            reg.get("resultStatus", "Participated"),
            reg.get("collectedByName", ""),
            *[str(custom_map.get(k, "")) for k in custom_keys],
        ])

    _autofit_columns(ws)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()


def build_od_attendance_xlsx(
    event_name: str,
    home_college: str,
    registrations: List[Dict[str, Any]],
) -> bytes:
    """
    Build a Department On-Duty (OD) Attendance Excel workbook for Intra-College
    students who were marked Present via QR check-in, grouped by Branch & Year.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "OD Attendance"

    present_internal = [
        r
        for r in registrations
        if r.get("attendanceStatus") == "Present"
        and (
            not home_college
            or r.get("collegeName", "").strip().lower() == home_college.strip().lower()
            or r.get("isInternal") is True
        )
    ]

    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for r in present_internal:
        key = f"{r.get('department', 'General')} - Year {r.get('year', 'N/A')}"
        grouped[key].append(r)

    ws.append([f"ON-DUTY (OD) ATTENDANCE SHEET — {event_name}"])
    ws["A1"].font = Font(name="Calibri", size=14, bold=True)
    ws.append([f"Total Checked-In Intra-College Students: {len(present_internal)}"])
    ws.append([])

    row_cursor = 4
    headers = ["S.No", "Roll Number", "Student Name", "Branch", "Year", "Checked-In At", "Pass ID"]

    for group_name in sorted(grouped.keys()):
        ws.cell(row=row_cursor, column=1, value=group_name).font = Font(bold=True, size=11)
        row_cursor += 1

        for idx, h in enumerate(headers, start=1):
            ws.cell(row=row_cursor, column=idx, value=h)
        _style_header(ws, row_cursor, len(headers))
        row_cursor += 1

        students = sorted(grouped[group_name], key=lambda x: str(x.get("rollNumber", "")))
        for s_no, reg in enumerate(students, start=1):
            ws.append([
                s_no,
                reg.get("rollNumber", ""),
                reg.get("studentName", ""),
                reg.get("department", ""),
                reg.get("year", ""),
                reg.get("checkedInAt", ""),
                reg.get("passToken", ""),
            ])
            row_cursor += 1

        row_cursor += 1

    _autofit_columns(ws)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()


def build_hackathon_master_xlsx(
    event_name: str,
    teams: List[Dict[str, Any]],
    registrations: List[Dict[str, Any]],
) -> bytes:
    """One-click Master Hackathon Excel sheet with Team ID, members, links, judge scores, rank, and cert status."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Master Hackathon Sheet"

    regs_by_team: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for r in registrations:
        tid = r.get("teamId")
        if tid:
            regs_by_team[tid].append(r)

    headers = [
        "Rank",
        "Team ID",
        "Team Name",
        "Members (Name - Roll No)",
        "College",
        "Problem Statement",
        "Payment Status",
        "Checked-In",
        "Project Title",
        "GitHub URL",
        "PPT / Deck URL",
        "Demo URL",
        "Judges Scored",
        "Average Score",
        "Shortlisted",
        "Award / Result",
        "Certs Downloaded",
    ]
    ws.append(headers)
    _style_header(ws, 1, len(headers))

    sorted_teams = sorted(
        teams,
        key=lambda t: (-float(t.get("averageScore") or 0), t.get("teamNumber") or "T-99"),
    )

    for rank, t in enumerate(sorted_teams, 1):
        tid = t.get("id") or t.get("teamId") or ""
        t_regs = regs_by_team.get(tid, [])
        members_str = "; ".join(
            f"{r.get('studentName', '')} ({r.get('rollNumber', '') or 'N/A'})"
            for r in t_regs
        ) or t.get("leaderName", "")
        college = (t_regs[0].get("collegeName", "") if t_regs else "")
        pay_status = (t_regs[0].get("paymentStatus", "Confirmed") if t_regs else "Confirmed")
        present_cnt = sum(1 for r in t_regs if r.get("attendanceStatus") == "Present")
        certs_cnt = sum(1 for r in t_regs if r.get("certificateDownloaded"))
        sub = t.get("submission") or {}

        ws.append([
            rank,
            t.get("teamNumber", ""),
            t.get("teamName", ""),
            members_str,
            college,
            t.get("problemStatement", ""),
            pay_status,
            f"{present_cnt}/{len(t_regs)}" if t_regs else "0/0",
            sub.get("projectTitle", "") or t.get("projectTitle", ""),
            sub.get("githubUrl", ""),
            sub.get("deckUrl", ""),
            sub.get("demoUrl", ""),
            int(t.get("judgeCount") or 0),
            float(t.get("averageScore") or 0),
            "Yes" if t.get("shortlisted") else "No",
            t.get("resultStatus", "Participated"),
            f"{certs_cnt}/{len(t_regs)}" if t_regs else "0/0",
        ])

    _autofit_columns(ws)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.read()
