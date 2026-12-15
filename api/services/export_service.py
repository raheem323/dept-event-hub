import csv
import io
from collections import defaultdict
from typing import Any, Dict, List


def build_registrations_xlsx(
    title: str,
    registrations: List[Dict[str, Any]],
) -> bytes:
    """Export registrations (including custom Admin fields) as an Excel-ready UTF-8 CSV."""
    custom_keys: List[str] = []
    for reg in registrations:
        for k in (reg.get("customResponses") or {}).keys():
            if k not in custom_keys:
                custom_keys.append(k)

    headers = [
        "Pass ID", "Student Name", "Email", "Phone", "College", "Roll Number",
        "Department", "Year", "Event", "Team Name", "Project Title",
        "Payment Method", "UTR / Ref", "Payment Status", "Attendance",
        "Round Status", "Result / Award", "Collected By", *custom_keys,
    ]
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for reg in registrations:
        cm = reg.get("customResponses") or {}
        writer.writerow([
            reg.get("passToken", ""), reg.get("studentName", ""), reg.get("studentEmail", ""),
            reg.get("studentPhone", ""), reg.get("collegeName", ""), reg.get("rollNumber", ""),
            reg.get("department", ""), reg.get("year", ""), reg.get("subEventName", title),
            reg.get("teamName", "Solo"), reg.get("projectTitle", ""), reg.get("paymentMethod", "FREE"),
            reg.get("transactionId", ""), reg.get("paymentStatus", ""), reg.get("attendanceStatus", "Registered"),
            reg.get("roundStatus", ""), reg.get("resultStatus", "Participated"), reg.get("collectedByName", ""),
            *[str(cm.get(k, "")) for k in custom_keys],
        ])
    return buf.getvalue().encode("utf-8-sig")


def build_od_attendance_xlsx(
    event_name: str,
    home_college: str,
    registrations: List[Dict[str, Any]],
) -> bytes:
    """Export Intra-College Checked-In OD Attendance grouped by Branch & Year as Excel-ready CSV."""
    present_internal = [
        r for r in registrations
        if r.get("attendanceStatus") == "Present"
        and (not home_college or r.get("collegeName", "").strip().lower() == home_college.strip().lower() or r.get("isInternal") is True)
    ]
    grouped: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for r in present_internal:
        key = f"{r.get('department', 'General')} - Year {r.get('year', 'N/A')}"
        grouped[key].append(r)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([f"ON-DUTY (OD) ATTENDANCE SHEET — {event_name}"])
    writer.writerow([f"Total Checked-In Intra-College Students: {len(present_internal)}"])
    writer.writerow([])
    for group_name in sorted(grouped.keys()):
        writer.writerow([group_name])
        writer.writerow(["S.No", "Roll Number", "Student Name", "Branch", "Year", "Checked-In At", "Pass ID"])
        for s_no, reg in enumerate(sorted(grouped[group_name], key=lambda x: str(x.get("rollNumber", ""))), start=1):
            writer.writerow([
                s_no, reg.get("rollNumber", ""), reg.get("studentName", ""),
                reg.get("department", ""), reg.get("year", ""), reg.get("checkedInAt", ""), reg.get("passToken", ""),
            ])
        writer.writerow([])
    return buf.getvalue().encode("utf-8-sig")
