import re
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from api.auth import assert_event_access, get_current_user, require_roles
from api.firebase_client import get_db

router = APIRouter(prefix="/api/hackathon", tags=["hackathon"])

UTR_12_REGEX = re.compile(r"^\d{12}$")


def _generate_pass_token() -> str:
    return f"HACK-{secrets.token_hex(3).upper()}"


def _generate_team_code() -> str:
    return f"TM-{secrets.token_hex(2).upper()}"


def _generate_cert_id() -> str:
    return f"CERT-{secrets.token_hex(4).upper()}"


def _generate_pin() -> str:
    return f"{secrets.randbelow(9000) + 1000}"


def _next_team_number(db, event_id: str) -> str:
    existing = list(db.collection("teams").where("subEventId", "==", event_id).stream())
    max_num = 0
    for d in existing:
        tnum = str((d.to_dict() or {}).get("teamNumber", ""))
        m = re.match(r"^T-(\d+)$", tnum)
        if m:
            max_num = max(max_num, int(m.group(1)))
    if max_num == 0:
        max_num = len(existing)
    return f"T-{max_num + 1:02d}"


def _recompute_team_average(judge_scores: Dict[str, Any]) -> tuple[float, int]:
    if not judge_scores:
        return 0.0, 0
    totals = []
    for entry in judge_scores.values():
        if isinstance(entry, dict) and entry.get("total") is not None:
            totals.append(float(entry["total"]))
    if not totals:
        return 0.0, 0
    return round(sum(totals) / len(totals), 2), len(totals)


class TeammateInput(BaseModel):
    fullName: str
    rollNumber: str = ""
    email: str = ""
    phone: str = ""
    collegeName: str = ""
    department: str = ""
    year: str = ""


class RegisterHackathonTeamRequest(BaseModel):
    subEventId: str
    teamName: str
    problemStatement: Optional[str] = None
    transactionId: Optional[str] = None
    teammates: List[TeammateInput] = []
    customResponses: Optional[Dict[str, Any]] = None


class SelectProblemRequest(BaseModel):
    subEventId: str
    teamId: str
    problemCode: str


class ProjectSubmissionRequest(BaseModel):
    subEventId: str
    teamId: str
    projectTitle: str
    projectAbstract: str = ""
    githubUrl: str = ""
    deckUrl: str = ""
    demoUrl: str = ""
    techStack: str = ""


class HackathonConfigRequest(BaseModel):
    subEventId: str
    hackathonPhase: Optional[str] = None
    submissionDeadline: Optional[str] = None
    submissionsLocked: Optional[bool] = None
    judgePin: Optional[str] = None
    regeneratePin: bool = False
    hackathonSchedule: Optional[str] = None
    labInfo: Optional[str] = None
    problemStatements: Optional[List[Dict[str, Any]]] = None
    judgeRubric: Optional[List[Dict[str, Any]]] = None


class JudgeVerifyRequest(BaseModel):
    subEventId: str
    pin: str
    judgeName: str


class JudgeScoreRequest(BaseModel):
    subEventId: str
    pin: str
    judgeName: str
    teamId: str
    scores: Dict[str, float]
    remarks: str = ""


class ShortlistRequest(BaseModel):
    subEventId: str
    topN: Optional[int] = None
    teamIds: Optional[List[str]] = None


class FinalizeWinnersRequest(BaseModel):
    subEventId: str
    winnerTeamIds: Optional[List[str]] = None  # [1st, 2nd, 3rd] or auto top 3


@router.post("/register-team")
async def register_hackathon_team(
    payload: RegisterHackathonTeamRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """Single-form team registration: Leader registers the entire team at once."""
    db = get_db()
    ev_ref = db.collection("subEvents").document(payload.subEventId)
    ev_snap = ev_ref.get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()

    if ev.get("registrationClosed"):
        raise HTTPException(status_code=400, detail="Registrations are closed for this hackathon.")

    team_name = payload.teamName.strip()
    if not team_name:
        raise HTTPException(status_code=400, detail="Team Name is required.")

    clean_mates = [m for m in payload.teammates if m.fullName and m.fullName.strip()]
    total_members = 1 + len(clean_mates)
    min_size = int(ev.get("minTeamSize", 1) or 1)
    max_size = int(ev.get("maxTeamSize", 4) or 4)
    if total_members > max_size:
        raise HTTPException(status_code=400, detail=f"Maximum team size is {max_size} members (including leader).")
    if total_members < min_size:
        raise HTTPException(status_code=400, detail=f"Minimum team size is {min_size} members (including leader).")

    existing_regs = list(
        db.collection("registrations").where("subEventId", "==", payload.subEventId).stream()
    )
    for d in existing_regs:
        r = d.to_dict()
        if r.get("studentUid") == user["uid"] or r.get("studentEmail") == user["email"]:
            raise HTTPException(status_code=409, detail="You are already registered for this hackathon.")

    max_cap = int(ev.get("maxParticipants", 0) or 0)
    if max_cap > 0 and len(existing_regs) + total_members > max_cap:
        raise HTTPException(status_code=400, detail="Hackathon has reached maximum participant capacity.")

    profile = user.get("profile", {})
    is_internal = bool(profile.get("isInternal", False))
    if ev.get("scope") == "Intra-College" and not is_internal:
        raise HTTPException(status_code=403, detail="This hackathon is restricted to Intra-College students.")

    is_paid = ev.get("feeType") == "Paid" and float(ev.get("feeAmount", 0) or 0) > 0
    fee_amount = float(ev.get("feeAmount", 0) or 0) if is_paid else 0.0
    payment_method = "FREE"
    payment_status = "Confirmed"
    utr_clean = ""

    if is_paid:
        utr_clean = (payload.transactionId or "").strip()
        if not UTR_12_REGEX.match(utr_clean):
            raise HTTPException(
                status_code=400,
                detail="Please enter a valid 12-digit numeric UPI Bank UTR / Transaction ID.",
            )
        if db.collection("usedUtrs").document(utr_clean).get().exists:
            raise HTTPException(status_code=409, detail="This Transaction ID (UTR) has already been used.")
        payment_method = "UPI"
        payment_status = "Pending"

    problem_code = (payload.problemStatement or "").strip()
    if problem_code:
        ps_list = ev.get("problemStatements") or []
        matched = next((p for p in ps_list if p.get("code") == problem_code), None)
        if matched and int(matched.get("maxTeams", 0) or 0) > 0:
            used_count = sum(
                1
                for t in db.collection("teams").where("subEventId", "==", payload.subEventId).stream()
                if (t.to_dict() or {}).get("problemStatement") == problem_code
            )
            if used_count >= int(matched["maxTeams"]):
                raise HTTPException(
                    status_code=400,
                    detail=f"Problem Statement {problem_code} has reached its max team limit ({matched['maxTeams']}). Please choose another.",
                )

    now_iso = datetime.now(timezone.utc).isoformat()
    team_number = _next_team_number(db, payload.subEventId)
    team_code = _generate_team_code()
    team_ref = db.collection("teams").document()
    team_id = team_ref.id

    leader_entry = {
        "uid": user["uid"],
        "fullName": profile.get("fullName", user["name"]),
        "rollNumber": profile.get("rollNumber", ""),
        "email": user["email"],
        "phone": profile.get("phone", ""),
        "collegeName": profile.get("collegeName", ""),
        "department": profile.get("department", ""),
        "year": profile.get("year", ""),
        "isLeader": True,
    }
    roster_members = [leader_entry]
    for m in clean_mates:
        roster_members.append({
            "uid": "",
            "fullName": m.fullName.strip(),
            "rollNumber": m.rollNumber.strip().upper(),
            "email": m.email.strip().lower(),
            "phone": m.phone.strip(),
            "collegeName": m.collegeName.strip() or profile.get("collegeName", ""),
            "department": m.department.strip() or profile.get("department", ""),
            "year": m.year.strip() or profile.get("year", ""),
            "isLeader": False,
        })

    team_doc = {
        "teamId": team_id,
        "teamNumber": team_number,
        "teamCode": team_code,
        "teamName": team_name,
        "subEventId": payload.subEventId,
        "festId": ev.get("festId", ""),
        "leaderUid": user["uid"],
        "leaderName": leader_entry["fullName"],
        "leaderEmail": user["email"],
        "memberUids": [user["uid"]],
        "rosterMembers": roster_members,
        "problemStatement": problem_code,
        "submission": {},
        "judgeScores": {},
        "averageScore": 0.0,
        "judgeCount": 0,
        "shortlisted": False,
        "resultStatus": "Participated",
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    team_ref.set(team_doc)

    created_reg_ids = []
    leader_reg_doc = None
    for idx, mem in enumerate(roster_members):
        reg_ref = db.collection("registrations").document()
        reg_doc = {
            "registrationId": reg_ref.id,
            "festId": ev.get("festId", ""),
            "subEventId": payload.subEventId,
            "subEventName": ev.get("name", ""),
            "eventStartTime": ev.get("startTime", ""),
            "studentUid": mem["uid"] if mem["isLeader"] else f"member_{team_id}_{idx}",
            "studentName": mem["fullName"],
            "studentEmail": mem["email"] or user["email"],
            "studentPhone": mem["phone"],
            "collegeName": mem["collegeName"],
            "rollNumber": mem["rollNumber"],
            "department": mem["department"],
            "year": mem["year"],
            "isInternal": is_internal,
            "teamId": team_id,
            "teamNumber": team_number,
            "teamCode": team_code,
            "teamName": team_name,
            "isTeamLeader": mem["isLeader"],
            "problemStatement": problem_code,
            "projectTitle": "",
            "submissionUrl": "",
            "customResponses": {
                str(k).strip(): str(v).strip()
                for k, v in (payload.customResponses or {}).items()
                if str(k).strip()
            },
            "feeAmount": fee_amount if mem["isLeader"] else 0.0,
            "paymentMethod": payment_method,
            "transactionId": utr_clean,
            "paymentStatus": payment_status,
            "rejectionReason": "",
            "utrAttempts": 1 if (utr_clean and mem["isLeader"]) else 0,
            "passToken": _generate_pass_token(),
            "certificateId": _generate_cert_id(),
            "attendanceStatus": "Registered",
            "roundStatus": "",
            "resultStatus": "Participated",
            "registrationSource": "ONLINE",
            "createdAt": now_iso,
            "updatedAt": now_iso,
        }
        reg_ref.set(reg_doc)
        created_reg_ids.append(reg_ref.id)
        if mem["isLeader"]:
            leader_reg_doc = reg_doc

    if is_paid and utr_clean and created_reg_ids:
        db.collection("usedUtrs").document(utr_clean).set({
            "registrationId": created_reg_ids[0],
            "subEventId": payload.subEventId,
            "teamId": team_id,
            "studentUid": user["uid"],
            "createdAt": now_iso,
        })

    return {
        "status": "ok",
        "team": team_doc,
        "registration": leader_reg_doc,
        "memberCount": len(roster_members),
    }


@router.post("/select-problem")
async def select_problem_statement(
    payload: SelectProblemRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()

    team_ref = db.collection("teams").document(payload.teamId)
    team_snap = team_ref.get()
    if not team_snap.exists:
        raise HTTPException(status_code=404, detail="Team not found.")
    team = team_snap.to_dict()

    if user["role"] not in ("admin", "faculty") and team.get("leaderUid") != user["uid"]:
        raise HTTPException(status_code=403, detail="Only the Team Leader or Admin can select the problem statement.")

    code = payload.problemCode.strip()
    ps_list = ev.get("problemStatements") or []
    matched = next((p for p in ps_list if p.get("code") == code), None)
    if not matched:
        raise HTTPException(status_code=404, detail="Problem statement not found.")

    if int(matched.get("maxTeams", 0) or 0) > 0 and team.get("problemStatement") != code:
        used = sum(
            1
            for t in db.collection("teams").where("subEventId", "==", payload.subEventId).stream()
            if (t.to_dict() or {}).get("problemStatement") == code
        )
        if used >= int(matched["maxTeams"]):
            raise HTTPException(status_code=400, detail=f"{code} has reached its maximum team limit ({matched['maxTeams']}).")

    now_iso = datetime.now(timezone.utc).isoformat()
    team_ref.update({"problemStatement": code, "updatedAt": now_iso})
    for r in db.collection("registrations").where("teamId", "==", payload.teamId).stream():
        r.reference.update({"problemStatement": code, "updatedAt": now_iso})

    return {"status": "ok", "teamId": payload.teamId, "problemStatement": code}


@router.post("/submit-project")
async def submit_hackathon_project(
    payload: ProjectSubmissionRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()

    if ev.get("submissionsLocked") and user["role"] not in ("admin", "faculty"):
        raise HTTPException(status_code=403, detail="Submissions are locked by the Hackathon Admin.")

    team_ref = db.collection("teams").document(payload.teamId)
    team_snap = team_ref.get()
    if not team_snap.exists:
        raise HTTPException(status_code=404, detail="Team not found.")
    team = team_snap.to_dict()

    if user["role"] not in ("admin", "faculty") and user["uid"] not in (team.get("memberUids") or []) and team.get("leaderUid") != user["uid"]:
        raise HTTPException(status_code=403, detail="Only team members can submit for this team.")

    title = payload.projectTitle.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Project Title is required.")

    now_iso = datetime.now(timezone.utc).isoformat()
    submission = {
        "projectTitle": title,
        "projectAbstract": payload.projectAbstract.strip(),
        "githubUrl": payload.githubUrl.strip(),
        "deckUrl": payload.deckUrl.strip(),
        "demoUrl": payload.demoUrl.strip(),
        "techStack": payload.techStack.strip(),
        "submittedAt": now_iso,
        "submittedBy": user["name"],
    }

    team_ref.update({
        "projectTitle": title,
        "submission": submission,
        "updatedAt": now_iso,
    })

    primary_url = submission["githubUrl"] or submission["deckUrl"] or submission["demoUrl"]
    for r in db.collection("registrations").where("teamId", "==", payload.teamId).stream():
        r.reference.update({
            "projectTitle": title,
            "submissionUrl": primary_url,
            "hackathonSubmission": submission,
            "updatedAt": now_iso,
        })

    return {"status": "ok", "teamId": payload.teamId, "submission": submission}


@router.post("/config")
async def update_hackathon_config(
    payload: HackathonConfigRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    ev_ref = db.collection("subEvents").document(payload.subEventId)
    ev_snap = ev_ref.get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    updates: Dict[str, Any] = {
        "eventMode": "hackathon",
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    if payload.hackathonPhase is not None:
        updates["hackathonPhase"] = payload.hackathonPhase.strip()
    if payload.submissionDeadline is not None:
        updates["submissionDeadline"] = payload.submissionDeadline.strip()
    if payload.submissionsLocked is not None:
        updates["submissionsLocked"] = bool(payload.submissionsLocked)
    if payload.regeneratePin:
        updates["judgePin"] = _generate_pin()
    elif payload.judgePin is not None and payload.judgePin.strip():
        updates["judgePin"] = payload.judgePin.strip()
    elif not ev.get("judgePin"):
        updates["judgePin"] = _generate_pin()
    if payload.hackathonSchedule is not None:
        updates["hackathonSchedule"] = payload.hackathonSchedule
    if payload.labInfo is not None:
        updates["labInfo"] = payload.labInfo
    if payload.problemStatements is not None:
        updates["problemStatements"] = payload.problemStatements
    if payload.judgeRubric is not None:
        updates["judgeRubric"] = payload.judgeRubric

    ev_ref.update(updates)
    merged = {**ev, **updates}
    return {"status": "ok", "event": {"id": payload.subEventId, **merged}}


@router.post("/judge/verify")
async def verify_judge_pin(payload: JudgeVerifyRequest):
    """PIN-protected guest Judge portal login — zero Firebase accounts needed."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()

    expected_pin = str(ev.get("judgePin") or "").strip()
    if not expected_pin:
        raise HTTPException(status_code=403, detail="Judge scoring PIN has not been activated by the Admin yet.")
    if payload.pin.strip() != expected_pin:
        raise HTTPException(status_code=401, detail="Invalid Judge PIN. Please check with the Hackathon Coordinator.")

    judge_name = payload.judgeName.strip()
    if not judge_name:
        raise HTTPException(status_code=400, detail="Please enter your name.")

    teams = []
    for t_doc in db.collection("teams").where("subEventId", "==", payload.subEventId).stream():
        td = {"id": t_doc.id, **t_doc.to_dict()}
        teams.append(td)
    teams.sort(key=lambda x: (x.get("teamNumber") or "T-99", x.get("teamName") or ""))

    rubric = ev.get("judgeRubric") or [
        {"label": "Innovation & Idea", "maxMarks": 25},
        {"label": "Technical Execution", "maxMarks": 25},
        {"label": "Real-World Impact", "maxMarks": 20},
        {"label": "UI/UX & Demo", "maxMarks": 15},
        {"label": "Pitch & Q&A", "maxMarks": 15},
    ]

    return {
        "status": "ok",
        "event": {
            "id": payload.subEventId,
            "name": ev.get("name", "Hackathon"),
            "venue": ev.get("venue", ""),
            "hackathonPhase": ev.get("hackathonPhase", "Judging in Progress"),
            "problemStatements": ev.get("problemStatements") or [],
            "judgeRubric": rubric,
        },
        "judgeName": judge_name,
        "teams": teams,
    }


@router.post("/judge/score")
async def submit_judge_score(payload: JudgeScoreRequest):
    """Save an independent judge's rubric score for a team and auto-average across judges."""
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()

    expected_pin = str(ev.get("judgePin") or "").strip()
    if not expected_pin or payload.pin.strip() != expected_pin:
        raise HTTPException(status_code=401, detail="Invalid Judge PIN.")

    team_ref = db.collection("teams").document(payload.teamId)
    team_snap = team_ref.get()
    if not team_snap.exists:
        raise HTTPException(status_code=404, detail="Team not found.")
    team = team_snap.to_dict()

    judge_name = payload.judgeName.strip()
    judge_key = re.sub(r"[^a-z0-9]+", "_", judge_name.lower()).strip("_") or "judge"
    clean_scores = {str(k).strip(): float(v) for k, v in payload.scores.items() if str(k).strip()}
    total = round(sum(clean_scores.values()), 2)
    now_iso = datetime.now(timezone.utc).isoformat()

    judge_scores = dict(team.get("judgeScores") or {})
    judge_scores[judge_key] = {
        "judgeName": judge_name,
        "scores": clean_scores,
        "total": total,
        "remarks": payload.remarks.strip(),
        "scoredAt": now_iso,
    }
    avg_score, judge_count = _recompute_team_average(judge_scores)

    team_ref.update({
        "judgeScores": judge_scores,
        "averageScore": avg_score,
        "judgeCount": judge_count,
        "updatedAt": now_iso,
    })

    for r in db.collection("registrations").where("teamId", "==", payload.teamId).stream():
        r.reference.update({
            "totalScore": avg_score,
            "judgeCount": judge_count,
            "updatedAt": now_iso,
        })

    return {
        "status": "ok",
        "teamId": payload.teamId,
        "judgeTotal": total,
        "averageScore": avg_score,
        "judgeCount": judge_count,
    }


@router.get("/leaderboard/{event_id}")
async def get_hackathon_leaderboard(
    event_id: str,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty", "volunteer"])),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(event_id).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    ev = ev_snap.to_dict()
    assert_event_access(user, ev)

    teams_raw = [
        {"id": d.id, **d.to_dict()}
        for d in db.collection("teams").where("subEventId", "==", event_id).stream()
    ]
    regs = [
        {"id": d.id, **d.to_dict()}
        for d in db.collection("registrations").where("subEventId", "==", event_id).stream()
    ]
    regs_by_team: Dict[str, List[Dict[str, Any]]] = {}
    for r in regs:
        tid = r.get("teamId")
        if tid:
            regs_by_team.setdefault(tid, []).append(r)

    enriched = []
    for t in teams_raw:
        t_regs = regs_by_team.get(t["id"], [])
        payment_status = t_regs[0].get("paymentStatus", "Confirmed") if t_regs else "Confirmed"
        present_count = sum(1 for r in t_regs if r.get("attendanceStatus") == "Present")
        certs_downloaded = sum(1 for r in t_regs if r.get("certificateDownloaded"))
        enriched.append({
            **t,
            "members": t_regs,
            "memberCount": len(t_regs) or len(t.get("rosterMembers") or []),
            "paymentStatus": payment_status,
            "presentCount": present_count,
            "certsDownloaded": certs_downloaded,
        })

    enriched.sort(key=lambda x: (-float(x.get("averageScore") or 0), x.get("teamNumber") or "T-99"))
    for idx, t in enumerate(enriched, 1):
        t["rank"] = idx

    return {
        "event": {"id": event_id, **ev},
        "teams": enriched,
        "summary": {
            "totalTeams": len(enriched),
            "submittedTeams": sum(1 for t in enriched if (t.get("submission") or {}).get("projectTitle")),
            "scoredTeams": sum(1 for t in enriched if int(t.get("judgeCount") or 0) > 0),
            "shortlistedTeams": sum(1 for t in enriched if t.get("shortlisted")),
        },
    }


@router.post("/shortlist")
async def shortlist_teams(
    payload: ShortlistRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    assert_event_access(user, ev_snap.to_dict())

    teams = [
        {"id": d.id, **d.to_dict()}
        for d in db.collection("teams").where("subEventId", "==", payload.subEventId).stream()
    ]
    teams.sort(key=lambda x: (-float(x.get("averageScore") or 0), x.get("teamNumber") or "T-99"))

    if payload.teamIds is not None:
        selected_ids = set(payload.teamIds)
    elif payload.topN and payload.topN > 0:
        selected_ids = {t["id"] for t in teams[: payload.topN]}
    else:
        raise HTTPException(status_code=400, detail="Provide topN or teamIds to shortlist.")

    now_iso = datetime.now(timezone.utc).isoformat()
    for t in teams:
        is_sel = t["id"] in selected_ids
        db.collection("teams").document(t["id"]).update({"shortlisted": is_sel, "updatedAt": now_iso})
        for r in db.collection("registrations").where("teamId", "==", t["id"]).stream():
            r.reference.update({"roundStatus": "Finalist" if is_sel else "", "updatedAt": now_iso})

    return {"status": "ok", "shortlistedCount": len(selected_ids)}


@router.post("/finalize-winners")
async def finalize_hackathon_winners(
    payload: FinalizeWinnersRequest,
    user: Dict[str, Any] = Depends(require_roles(["admin", "faculty"])),
):
    db = get_db()
    ev_snap = db.collection("subEvents").document(payload.subEventId).get()
    if not ev_snap.exists:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    assert_event_access(user, ev_snap.to_dict())

    teams = [
        {"id": d.id, **d.to_dict()}
        for d in db.collection("teams").where("subEventId", "==", payload.subEventId).stream()
    ]
    teams.sort(key=lambda x: (-float(x.get("averageScore") or 0), x.get("teamNumber") or "T-99"))

    awards = ["1st Prize", "2nd Prize", "3rd Prize"]
    if payload.winnerTeamIds:
        chosen = payload.winnerTeamIds[:3]
    else:
        scored = [t for t in teams if float(t.get("averageScore") or 0) > 0]
        if not scored:
            raise HTTPException(status_code=400, detail="No teams have been scored by judges yet.")
        chosen = [t["id"] for t in scored[:3]]

    now_iso = datetime.now(timezone.utc).isoformat()
    assigned = []
    for idx, tid in enumerate(chosen):
        award = awards[idx]
        db.collection("teams").document(tid).update({"resultStatus": award, "updatedAt": now_iso})
        for r in db.collection("registrations").where("teamId", "==", tid).stream():
            r.reference.update({"resultStatus": award, "updatedAt": now_iso})
        t_match = next((t for t in teams if t["id"] == tid), None)
        assigned.append({
            "teamId": tid,
            "teamNumber": t_match.get("teamNumber", "") if t_match else "",
            "teamName": t_match.get("teamName", "") if t_match else "",
            "award": award,
            "averageScore": t_match.get("averageScore", 0) if t_match else 0,
        })

    return {"status": "ok", "winners": assigned}
