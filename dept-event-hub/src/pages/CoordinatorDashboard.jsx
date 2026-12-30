import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  Camera,
  Cpu,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Printer,
  Search,
  Trophy,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { apiDownload, apiOpenHtml, apiRequest } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import ConfirmModal from '../components/ConfirmModal';
import HackathonWorkspaceModal from '../components/HackathonWorkspaceModal';
import QRScannerModal from '../components/QRScannerModal';

const DEFAULT_COLLEGE = 'Parvathaneni Brahmayya Siddhartha College of Arts & Science';
const DEFAULT_RUBRIC = [
  { name: 'Creativity / Innovation', maxScore: 30 },
  { name: 'Technical / Execution', maxScore: 40 },
  { name: 'Presentation', maxScore: 30 },
];

export default function CoordinatorDashboard() {
  const { user, role } = useAuth();
  const isVolunteer = role === 'volunteer';

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [activeTab, setActiveTab] = useState(isVolunteer ? 'participants' : 'schedule');

  // Participant Search & Status Filter
  const [participantSearch, setParticipantSearch] = useState('');
  const [participantFilter, setParticipantFilter] = useState('all'); // all | pending | confirmed | present | winners | cert_done | cert_pending

  // Judge Scoring Drafts { [regId]: { [criterionName]: val } }
  const [scoreDrafts, setScoreDrafts] = useState({});

  // Schedule & Live Status Form
  const [schedForm, setSchedForm] = useState({
    startTime: '',
    venue: '',
    liveStatus: 'Not Started',
    liveNotice: '',
    notifyStudents: true,
  });

  // Transaction Search + Confirm Accept/Reject
  const [utrQuery, setUtrQuery] = useState('');
  const [utrResults, setUtrResults] = useState(null);
  const [decisionModal, setDecisionModal] = useState({ open: false, reg: null, decision: 'accept' });
  const [rejectReasonType, setRejectReasonType] = useState('wrong_utr');
  const [rejectCustomMsg, setRejectCustomMsg] = useState('');

  // PhonePe PDF / CSV Bulk Statement Upload
  const [statementPassword, setStatementPassword] = useState('');
  const [statementPreview, setStatementPreview] = useState(null);

  // On-Spot Registration Form
  const [spotForm, setSpotForm] = useState({
    studentName: '',
    studentEmail: '',
    studentPhone: '',
    collegeName: import.meta.env.VITE_HOME_COLLEGE_NAME || DEFAULT_COLLEGE,
    rollNumber: '',
    department: 'DS & AI',
    year: '3rd Year',
    isInternal: true,
    teamName: 'Solo',
    paymentMethod: 'CASH',
    transactionId: '',
    markPresentNow: true,
  });

  const [scannerOpen, setScannerOpen] = useState(false);
  const [hackModalOpen, setHackModalOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const field = isVolunteer ? 'volunteerIds' : 'coordinatorIds';
    const q =
      role === 'admin'
        ? collection(db, 'subEvents')
        : query(collection(db, 'subEvents'), where(field, 'array-contains', user.uid));

    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setEvents(list);
      if (list.length > 0 && !selectedEventId) {
        setSelectedEventId(list[0].id);
      }
    });
  }, [user, role, isVolunteer]);

  const currentEvent = events.find((e) => e.id === selectedEventId);
  const rubricCriteria =
    Array.isArray(currentEvent?.rubricCriteria) && currentEvent.rubricCriteria.length > 0
      ? currentEvent.rubricCriteria
      : DEFAULT_RUBRIC;
  const maxRubricTotal = rubricCriteria.reduce((acc, c) => acc + Number(c.maxScore || 0), 0);

  useEffect(() => {
    if (!selectedEventId) return undefined;
    if (currentEvent) {
      setSchedForm({
        startTime: currentEvent.startTime || '',
        venue: currentEvent.venue || '',
        liveStatus: currentEvent.liveStatus || 'Not Started',
        liveNotice: currentEvent.liveNotice || '',
        notifyStudents: true,
      });
    }
    return onSnapshot(
      query(collection(db, 'registrations'), where('subEventId', '==', selectedEventId)),
      (snap) => {
        const regs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setRegistrations(regs);
        setScoreDrafts((prev) => {
          const next = { ...prev };
          regs.forEach((r) => {
            if (!next[r.registrationId] && r.judgeScores) {
              next[r.registrationId] = { ...r.judgeScores };
            }
          });
          return next;
        });
      }
    );
  }, [selectedEventId, currentEvent?.updatedAt]);

  async function handleUpdateSchedule(e) {
    e.preventDefault();
    setBusy(true);
    setStatusMsg('');
    try {
      const res = await apiRequest('/api/notifications/event-update', {
        method: 'POST',
        body: { subEventId: selectedEventId, ...schedForm },
      });
      setStatusMsg(
        `Updated live schedule! Push sent: ${res.push?.success || 0}, Emails sent: ${res.email?.sent || 0}.`
      );
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  function buildWhatsAppScheduleUrl() {
    const lines = [
      `*${currentEvent?.name || 'Event'} — Live Update*`,
      `Status: ${schedForm.liveStatus}`,
      `Time: ${schedForm.startTime || 'TBA'}`,
      `Venue: ${schedForm.venue || 'TBA'}`,
      schedForm.liveNotice ? `Note: ${schedForm.liveNotice}` : '',
      `Check your Digital Pass on DeptEventHub.`,
    ].filter(Boolean);
    return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function buildStudentWhatsAppUrl(r) {
    const digits = (r.studentPhone || '').replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) return '';
    const msg = `Hi ${r.studentName}, update regarding ${currentEvent?.name || 'your event'} (Pass: ${r.passToken}).`;
    return `https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`;
  }

  async function handleManualAttendance(regId, nextStatus) {
    setBusy(true);
    try {
      await apiRequest('/api/checkin/mark-attendance', {
        method: 'POST',
        body: { registrationId: regId, attendanceStatus: nextStatus },
      });
      setStatusMsg(`Attendance updated to ${nextStatus}.`);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveScore(regId) {
    const scores = scoreDrafts[regId] || {};
    setBusy(true);
    try {
      const res = await apiRequest('/api/checkin/scores', {
        method: 'POST',
        body: { registrationId: regId, scores, maxPossibleScore: maxRubricTotal },
      });
      setStatusMsg(`Saved score: ${res.totalScore} / ${res.maxPossibleScore}.`);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyTopWinners() {
    setBusy(true);
    try {
      const res = await apiRequest('/api/checkin/apply-top-winners', {
        method: 'POST',
        body: { subEventId: selectedEventId },
      });
      const summary = (res.assigned || []).map((a) => `${a.award}: ${a.studentName} (${a.totalScore})`).join(' | ');
      setStatusMsg(`Auto-assigned Top Winners → ${summary}`);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSearchUtr(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest(
        `/api/payments/search-utr?q=${encodeURIComponent(utrQuery)}&subEventId=${selectedEventId}`
      );
      setUtrResults(res.matches || []);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDecision() {
    if (!decisionModal.reg) return;
    setBusy(true);
    try {
      await apiRequest('/api/payments/verify', {
        method: 'POST',
        body: {
          registrationId: decisionModal.reg.registrationId,
          decision: decisionModal.decision,
          reasonType: rejectReasonType,
          customMessage: rejectCustomMsg,
        },
      });
      setDecisionModal({ open: false, reg: null, decision: 'accept' });
      setRejectCustomMsg('');
      setUtrResults(null);
      setStatusMsg(`Payment ${decisionModal.decision === 'accept' ? 'Accepted' : 'Rejected'} successfully.`);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadStatement(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const fd = new FormData();
      fd.append('subEventId', selectedEventId);
      if (statementPassword) fd.append('password', statementPassword);
      fd.append('file', file);
      const res = await apiRequest('/api/payments/parse-statement', {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      setStatementPreview(res);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkApprove() {
    if (!statementPreview?.matched?.length) return;
    setBusy(true);
    try {
      const ids = statementPreview.matched.map((r) => r.registrationId);
      const res = await apiRequest('/api/payments/bulk-approve', {
        method: 'POST',
        body: { subEventId: selectedEventId, registrationIds: ids },
      });
      setStatusMsg(`Approved ${res.approvedCount} matching payments in bulk.`);
      setStatementPreview(null);
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleOnSpotSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/checkin/on-spot', {
        method: 'POST',
        body: { subEventId: selectedEventId, ...spotForm },
      });
      setStatusMsg(`On-spot registration saved for ${spotForm.studentName}.`);
      setSpotForm((p) => ({ ...p, studentName: '', studentEmail: '', studentPhone: '', rollNumber: '', transactionId: '' }));
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleProgressionChange(regId, field, value) {
    await apiRequest('/api/checkin/progression', {
      method: 'POST',
      body: { registrationId: regId, [field]: value },
    });
  }

  if (events.length === 0) {
    return (
      <div className="card p-8 text-center text-sm text-zinc-400">
        No sub-events are currently assigned to your account. Contact the Department Admin.
      </div>
    );
  }

  const presentCount = registrations.filter((r) => r.attendanceStatus === 'Present').length;
  const pendingCount = registrations.filter((r) => r.paymentStatus === 'Pending').length;
  const certsDownloadedCount = registrations.filter((r) => r.certificateDownloaded).length;

  const filteredRegistrations = registrations.filter((r) => {
    if (participantFilter === 'pending' && r.paymentStatus !== 'Pending') return false;
    if (participantFilter === 'confirmed' && r.paymentStatus !== 'Confirmed') return false;
    if (participantFilter === 'present' && r.attendanceStatus !== 'Present') return false;
    if (participantFilter === 'winners' && (!r.resultStatus || r.resultStatus === 'Participated')) return false;
    if (participantFilter === 'cert_done' && !r.certificateDownloaded) return false;
    if (participantFilter === 'cert_pending' && (r.attendanceStatus !== 'Present' || r.certificateDownloaded)) return false;

    if (!participantSearch.trim()) return true;
    const q = participantSearch.toLowerCase();
    return (
      (r.studentName || '').toLowerCase().includes(q) ||
      (r.rollNumber || '').toLowerCase().includes(q) ||
      (r.collegeName || '').toLowerCase().includes(q) ||
      (r.passToken || '').toLowerCase().includes(q) ||
      (r.teamName || '').toLowerCase().includes(q)
    );
  });

  const rankedForScoring = [...registrations].sort(
    (a, b) => Number(b.totalScore || 0) - Number(a.totalScore || 0)
  );

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="input-dark !w-auto font-display font-semibold"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
          <StatusBadge status={currentEvent?.liveStatus} />
          <span className="text-xs text-zinc-400">
            Present: <strong className="text-emerald-400">{presentCount}</strong>/{registrations.length}
            {!isVolunteer && (
              <>
                {' '}• Pending UTR: <strong className="text-amber-400">{pendingCount}</strong>
                {' '}• Certs Downloaded: <strong className="text-indigo-300">{certsDownloadedCount}</strong>/{presentCount}
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {currentEvent?.eventMode === 'hackathon' && (
            <button onClick={() => setHackModalOpen(true)} className="btn-primary text-xs bg-amber-600 hover:bg-amber-500">
              <Cpu className="w-4 h-4" /> Hackathon Workspace
            </button>
          )}
          <button onClick={() => setScannerOpen(true)} className="btn-primary text-xs">
            <Camera className="w-4 h-4" /> Scan QR Check-In
          </button>
          {!isVolunteer && (
            <>
              <button
                onClick={() => apiOpenHtml(`/api/exports/print-desk-sheet?subEventId=${selectedEventId}`)}
                className="btn-secondary text-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Print Desk Sheet
              </button>
              <button
                onClick={() =>
                  apiDownload(`/api/exports/registrations?subEventId=${selectedEventId}`, `${currentEvent?.name}_List.xlsx`)
                }
                className="btn-secondary text-xs"
              >
                <Download className="w-3.5 h-3.5" /> Excel Export
              </button>
              <button
                onClick={() =>
                  apiDownload(`/api/exports/od-attendance?subEventId=${selectedEventId}`, `${currentEvent?.name}_OD_Sheet.xlsx`)
                }
                className="btn-secondary text-xs"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> OD Attendance
              </button>
            </>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-indigo-200 flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg('')} className="text-zinc-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {!isVolunteer && (
          <>
            <button onClick={() => setActiveTab('schedule')} className={activeTab === 'schedule' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
              <Clock className="w-3.5 h-3.5" /> Live Schedule & Status
            </button>
            <button onClick={() => setActiveTab('payments')} className={activeTab === 'payments' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
              <Search className="w-3.5 h-3.5" /> UTR Search & PDF Verify ({pendingCount})
            </button>
          </>
        )}
        <button onClick={() => setActiveTab('participants')} className={activeTab === 'participants' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          {isVolunteer ? `Check-In List (${registrations.length})` : `Participants, Certs & Winners (${registrations.length})`}
        </button>
        {!isVolunteer && (
          <button onClick={() => setActiveTab('scoring')} className={activeTab === 'scoring' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
            <ClipboardList className="w-3.5 h-3.5" /> Judge Scoring & Auto-Rank
          </button>
        )}
        <button onClick={() => setActiveTab('onspot')} className={activeTab === 'onspot' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <UserPlus className="w-3.5 h-3.5" /> On-Spot Desk (Cash / UPI)
        </button>
      </div>

      {/* TAB: LIVE SCHEDULE & STATUS */}
      {!isVolunteer && activeTab === 'schedule' && (
        <form onSubmit={handleUpdateSchedule} className="card p-6 max-w-2xl space-y-4">
          <h3 className="font-display font-semibold text-white">Update Live Event Time, Venue & Status</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-zinc-400">Start Time (e.g. 2:30 PM)</label>
              <input
                value={schedForm.startTime}
                onChange={(e) => setSchedForm((p) => ({ ...p, startTime: e.target.value }))}
                className="input-dark mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400">Venue / Room</label>
              <input
                value={schedForm.venue}
                onChange={(e) => setSchedForm((p) => ({ ...p, venue: e.target.value }))}
                className="input-dark mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-zinc-400">Live Status</label>
            <select
              value={schedForm.liveStatus}
              onChange={(e) => setSchedForm((p) => ({ ...p, liveStatus: e.target.value }))}
              className="input-dark mt-1"
            >
              <option>Not Started</option>
              <option>Reporting Open</option>
              <option>Delayed</option>
              <option>Live Now</option>
              <option>Completed</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-zinc-400">Live Coordinator Notice (Optional)</label>
            <input
              value={schedForm.liveNotice}
              onChange={(e) => setSchedForm((p) => ({ ...p, liveNotice: e.target.value }))}
              placeholder="e.g. Shifted to Seminar Hall 2, reporting starts at 2:15 PM"
              className="input-dark mt-1"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={schedForm.notifyStudents}
              onChange={(e) => setSchedForm((p) => ({ ...p, notifyStudents: e.target.checked }))}
            />
            Send instant Browser Push + Email Alert to all registered students
          </label>

          <div className="flex flex-wrap gap-2.5">
            <button type="submit" disabled={busy} className="btn-primary text-xs">
              {busy ? 'Publishing...' : 'Publish Live Update'}
            </button>
            <a
              href={buildWhatsAppScheduleUrl()}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary text-xs border-emerald-500/40 text-emerald-300"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Share Update on WhatsApp
            </a>
          </div>
        </form>
      )}

      {/* TAB: UTR SEARCH + PHONEPE PDF STATEMENT AUTO-MATCH */}
      {!isVolunteer && activeTab === 'payments' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card p-5 space-y-4">
              <h3 className="font-display font-semibold text-white text-sm">
                Transaction ID Search (Full or Last 4–6 Digits)
              </h3>
              <form onSubmit={handleSearchUtr} className="flex gap-2">
                <input
                  value={utrQuery}
                  onChange={(e) => setUtrQuery(e.target.value)}
                  placeholder="Enter last 4–6 digits or full 12-digit UTR"
                  className="input-dark font-mono text-xs"
                />
                <button type="submit" disabled={busy} className="btn-primary text-xs shrink-0">
                  <Search className="w-3.5 h-3.5" /> Find
                </button>
              </form>

              {utrResults && (
                <div className="space-y-2">
                  {utrResults.length === 0 ? (
                    <p className="text-xs text-zinc-400">No student registration matched that Transaction ID.</p>
                  ) : (
                    utrResults.map((r) => (
                      <div key={r.registrationId} className="p-3 rounded-lg bg-obsidian border border-hairline flex items-center justify-between gap-3">
                        <div className="text-xs">
                          <p className="font-semibold text-white">{r.studentName} ({r.rollNumber})</p>
                          <p className="text-zinc-400 font-mono">UTR: {r.transactionId} • ₹{r.feeAmount}</p>
                        </div>
                        <div className="flex gap-1.5">
                          <button onClick={() => setDecisionModal({ open: true, reg: r, decision: 'accept' })} className="btn-success !px-2.5 !py-1.5 text-xs">
                            <Check className="w-3.5 h-3.5" /> Accept
                          </button>
                          <button onClick={() => setDecisionModal({ open: true, reg: r, decision: 'reject' })} className="btn-danger !px-2.5 !py-1.5 text-xs">
                            <X className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="card p-5 space-y-4">
              <h3 className="font-display font-semibold text-white text-sm">
                Bulk Verify via PhonePe PDF / Bank Statement
              </h3>
              <p className="text-xs text-zinc-400">
                Upload a PhonePe PDF or Bank CSV/Excel statement. Python matches credited 12-digit UTRs & amounts and previews them before approving.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="password"
                  value={statementPassword}
                  onChange={(e) => setStatementPassword(e.target.value)}
                  placeholder="PDF Password (if protected)"
                  className="input-dark !w-48 text-xs"
                />
                <label className="btn-primary cursor-pointer text-xs">
                  <Upload className="w-3.5 h-3.5" /> Upload PDF / CSV / XLSX
                  <input type="file" accept=".pdf,.csv,.xlsx" className="hidden" onChange={handleUploadStatement} />
                </label>
              </div>

              {statementPreview && (
                <div className="p-3 rounded-lg bg-obsidian border border-emerald-500/30 space-y-2 text-xs">
                  <p className="text-emerald-300 font-medium">
                    Parsed {statementPreview.parsedTransactionsCount} credits →{' '}
                    <strong>{statementPreview.matched.length} exact matches</strong>,{' '}
                    {statementPreview.amountMismatches.length} amount mismatches,{' '}
                    {statementPreview.unmatched.length} unmatched.
                  </p>
                  {statementPreview.matched.length > 0 && (
                    <button onClick={handleBulkApprove} disabled={busy} className="btn-success text-xs">
                      Confirm & Approve All {statementPreview.matched.length} Matched
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="font-display font-semibold text-white text-sm">Pending UTR Verifications</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-zinc-400 border-b border-hairline">
                  <tr>
                    <th className="py-2 pr-3">Student</th>
                    <th className="py-2 pr-3">College</th>
                    <th className="py-2 pr-3">12-Digit UTR</th>
                    <th className="py-2 pr-3">Fee</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {registrations
                    .filter((r) => r.paymentStatus === 'Pending')
                    .map((r) => (
                      <tr key={r.registrationId}>
                        <td className="py-2.5 pr-3 font-medium text-white">{r.studentName}</td>
                        <td className="py-2.5 pr-3 text-zinc-400">{r.collegeName}</td>
                        <td className="py-2.5 pr-3 font-mono text-indigo-300">{r.transactionId}</td>
                        <td className="py-2.5 pr-3">₹{r.feeAmount}</td>
                        <td className="py-2.5 text-right space-x-1.5">
                          <button onClick={() => setDecisionModal({ open: true, reg: r, decision: 'accept' })} className="btn-success !px-2.5 !py-1 text-xs">
                            Accept
                          </button>
                          <button onClick={() => setDecisionModal({ open: true, reg: r, decision: 'reject' })} className="btn-danger !px-2.5 !py-1 text-xs">
                            Reject
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: PARTICIPANTS, MANUAL CHECK-IN, CERT TRACKING & WINNERS */}
      {activeTab === 'participants' && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={participantSearch}
                onChange={(e) => setParticipantSearch(e.target.value)}
                placeholder="Search by Name, Roll No, College, Pass ID, or Team..."
                className="input-dark !pl-8 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'confirmed', label: 'Confirmed' },
                { id: 'present', label: 'Present' },
                { id: 'winners', label: 'Winners' },
                { id: 'cert_done', label: 'Cert Downloaded' },
                { id: 'cert_pending', label: 'Cert Not Downloaded' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setParticipantFilter(f.id)}
                  className={
                    participantFilter === f.id
                      ? 'btn-primary !py-1.5 !px-2.5 text-[11px]'
                      : 'btn-secondary !py-1.5 !px-2.5 text-[11px]'
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-400 border-b border-hairline">
                <tr>
                  <th className="py-2 pr-3">Student / Team</th>
                  <th className="py-2 pr-3">College & Roll</th>
                  <th className="py-2 pr-3">Payment</th>
                  <th className="py-2 pr-3">Check-In</th>
                  {!isVolunteer && <th className="py-2 pr-3">E-Certificate</th>}
                  {!isVolunteer && currentEvent?.hasRounds && currentEvent?.rounds?.length > 0 && (
                    <th className="py-2 pr-3">Round</th>
                  )}
                  {!isVolunteer && <th className="py-2 pr-3">Award / Result</th>}
                  <th className="py-2 text-right">Contact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {filteredRegistrations.map((r) => {
                  const waUrl = buildStudentWhatsAppUrl(r);
                  return (
                    <tr key={r.registrationId}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-white">{r.studentName}</p>
                        <p className="text-[11px] text-zinc-400">{r.teamName} • <span className="font-mono">{r.passToken}</span></p>
                        {r.customResponses && Object.keys(r.customResponses).length > 0 && (
                          <div className="mt-1 space-y-0.5 text-[11px] text-indigo-300">
                            {Object.entries(r.customResponses).map(([k, v]) => (
                              <p key={k}><span className="text-zinc-500">{k}:</span> {v}</p>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-300">
                        {r.collegeName}
                        <p className="text-[11px] font-mono text-zinc-500">{r.rollNumber}</p>
                      </td>
                      <td className="py-2.5 pr-3"><StatusBadge status={r.paymentStatus} /></td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={r.attendanceStatus} />
                          {r.paymentStatus === 'Confirmed' && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                handleManualAttendance(
                                  r.registrationId,
                                  r.attendanceStatus === 'Present' ? 'Registered' : 'Present'
                                )
                              }
                              className={
                                r.attendanceStatus === 'Present'
                                  ? 'btn-secondary !py-1 !px-2 text-[11px]'
                                  : 'btn-success !py-1 !px-2 text-[11px]'
                              }
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {r.attendanceStatus === 'Present' ? 'Undo' : 'Mark Present'}
                            </button>
                          )}
                        </div>
                      </td>
                      {!isVolunteer && (
                        <td className="py-2.5 pr-3">
                          {r.certificateDownloaded ? (
                            <div className="text-[11px]">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                                <Award className="w-3 h-3" /> Downloaded ({r.certificateDownloadCount || 1}x)
                              </span>
                              {r.certificateDownloadedAt && (
                                <p className="text-[10px] text-zinc-500 mt-0.5">
                                  {new Date(r.certificateDownloadedAt).toLocaleString()}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-zinc-500">Not Downloaded</span>
                          )}
                        </td>
                      )}
                      {!isVolunteer && currentEvent?.hasRounds && currentEvent?.rounds?.length > 0 && (
                        <td className="py-2.5 pr-3">
                          <select
                            value={r.roundStatus || currentEvent.rounds[0]}
                            onChange={(e) => handleProgressionChange(r.registrationId, 'roundStatus', e.target.value)}
                            className="input-dark !py-1 !px-2 text-xs"
                          >
                            {currentEvent.rounds.map((rd) => (
                              <option key={rd} value={rd}>{rd}</option>
                            ))}
                          </select>
                        </td>
                      )}
                      {!isVolunteer && (
                        <td className="py-2.5 pr-3">
                          <select
                            value={r.resultStatus || 'Participated'}
                            onChange={(e) => handleProgressionChange(r.registrationId, 'resultStatus', e.target.value)}
                            className="input-dark !py-1 !px-2 text-xs"
                          >
                            <option value="Participated">Participated</option>
                            {(currentEvent?.winnerAwards?.length
                              ? currentEvent.winnerAwards
                              : ['1st Place', '2nd Place', '3rd Place', 'Winner', 'Runner-Up']
                            ).map((award) => (
                              <option key={award} value={award}>{award}</option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td className="py-2.5 text-right">
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 rounded"
                          >
                            <MessageCircle className="w-3 h-3" /> WhatsApp
                          </a>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredRegistrations.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-zinc-500">
                      No participants match this search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: JUDGE / RUBRIC SCORING & AUTO-RANKING */}
      {!isVolunteer && activeTab === 'scoring' && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-semibold text-white text-sm">
                Judge Rubric Scoring & Auto-Ranking (Max Total: {maxRubricTotal})
              </h3>
              <p className="text-[11px] text-zinc-400">
                Enter scores per criterion, save each participant, and click <strong>Auto-Assign Top 3 Winners</strong> when judging finishes.
              </p>
            </div>
            <button onClick={handleApplyTopWinners} disabled={busy} className="btn-success text-xs">
              <Trophy className="w-3.5 h-3.5" /> Auto-Assign Top 3 Winners
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-400 border-b border-hairline">
                <tr>
                  <th className="py-2 pr-2">Rank</th>
                  <th className="py-2 pr-3">Participant / Team</th>
                  {rubricCriteria.map((c) => (
                    <th key={c.name} className="py-2 pr-2">
                      {c.name} <span className="text-zinc-500">(/{c.maxScore})</span>
                    </th>
                  ))}
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {rankedForScoring.map((r, idx) => {
                  const draft = scoreDrafts[r.registrationId] || r.judgeScores || {};
                  const liveTotal = rubricCriteria.reduce((acc, c) => acc + Number(draft[c.name] || 0), 0);
                  return (
                    <tr key={r.registrationId}>
                      <td className="py-2.5 pr-2 font-mono font-bold text-indigo-300">
                        {Number(r.totalScore || 0) > 0 ? `#${idx + 1}` : '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-white">{r.studentName}</p>
                        <p className="text-[11px] text-zinc-400">{r.teamName} • {r.rollNumber}</p>
                      </td>
                      {rubricCriteria.map((c) => (
                        <td key={c.name} className="py-2.5 pr-2">
                          <input
                            type="number"
                            min={0}
                            max={c.maxScore}
                            step="0.5"
                            value={draft[c.name] ?? ''}
                            onChange={(e) =>
                              setScoreDrafts((prev) => ({
                                ...prev,
                                [r.registrationId]: {
                                  ...(prev[r.registrationId] || r.judgeScores || {}),
                                  [c.name]: e.target.value,
                                },
                              }))
                            }
                            placeholder={`0-${c.maxScore}`}
                            className="input-dark !py-1 !px-2 !w-20 font-mono text-xs"
                          />
                        </td>
                      ))}
                      <td className="py-2.5 pr-3 font-mono font-semibold text-emerald-300">
                        {liveTotal} / {maxRubricTotal}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          disabled={busy}
                          onClick={() => handleSaveScore(r.registrationId)}
                          className="btn-primary !py-1 !px-2.5 text-[11px]"
                        >
                          Save Score
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {rankedForScoring.length === 0 && (
                  <tr>
                    <td colSpan={rubricCriteria.length + 4} className="py-8 text-center text-zinc-500">
                      No participants registered for this event yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: ON-SPOT REGISTRATION (CASH OR UPI) */}
      {activeTab === 'onspot' && (
        <form onSubmit={handleOnSpotSubmit} className="card p-6 max-w-2xl space-y-4">
          <h3 className="font-display font-semibold text-white">
            On-Spot Desk Registration — {currentEvent?.name}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <input required placeholder="Full Name (Certificate Name)" value={spotForm.studentName} onChange={(e) => setSpotForm((p) => ({ ...p, studentName: e.target.value }))} className="input-dark" />
            <input required type="email" placeholder="Student Email (auto-links to account)" value={spotForm.studentEmail} onChange={(e) => setSpotForm((p) => ({ ...p, studentEmail: e.target.value }))} className="input-dark" />
            <input required placeholder="Phone Number" value={spotForm.studentPhone} onChange={(e) => setSpotForm((p) => ({ ...p, studentPhone: e.target.value }))} className="input-dark" />
            <input required placeholder="Roll Number" value={spotForm.rollNumber} onChange={(e) => setSpotForm((p) => ({ ...p, rollNumber: e.target.value }))} className="input-dark font-mono" />
            <input required placeholder="College Name" value={spotForm.collegeName} onChange={(e) => setSpotForm((p) => ({ ...p, collegeName: e.target.value }))} className="input-dark" />
            <input required placeholder="Department (e.g. DS & AI)" value={spotForm.department} onChange={(e) => setSpotForm((p) => ({ ...p, department: e.target.value }))} className="input-dark" />
            <select value={spotForm.year} onChange={(e) => setSpotForm((p) => ({ ...p, year: e.target.value }))} className="input-dark">
              <option>1st Year</option><option>2nd Year</option><option>3rd Year</option><option>4th Year</option><option>PG / M.Tech</option>
            </select>
            <input placeholder="Team Name (or Solo)" value={spotForm.teamName} onChange={(e) => setSpotForm((p) => ({ ...p, teamName: e.target.value }))} className="input-dark" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <select
              value={spotForm.paymentMethod}
              onChange={(e) => setSpotForm((p) => ({ ...p, paymentMethod: e.target.value }))}
              className="input-dark"
            >
              <option value="CASH">Cash (No UTR Required)</option>
              <option value="UPI">UPI (Enter UTR)</option>
              <option value="FREE">Free</option>
            </select>

            {spotForm.paymentMethod === 'UPI' && (
              <input
                placeholder="12-Digit Bank UTR"
                value={spotForm.transactionId}
                onChange={(e) => setSpotForm((p) => ({ ...p, transactionId: e.target.value }))}
                className="input-dark font-mono"
              />
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={spotForm.markPresentNow}
              onChange={(e) => setSpotForm((p) => ({ ...p, markPresentNow: e.target.checked }))}
            />
            Mark student Present immediately upon on-spot registration
          </label>

          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? 'Registering...' : 'Complete On-Spot Registration'}
          </button>
        </form>
      )}

      {/* CONFIRM ACCEPT / REJECT MODAL */}
      <ConfirmModal
        open={decisionModal.open}
        title={
          decisionModal.decision === 'accept'
            ? 'Confirm Payment Approval'
            : 'Confirm Payment Rejection'
        }
        description={
          decisionModal.reg
            ? `${decisionModal.reg.studentName} • UTR: ${decisionModal.reg.transactionId} • ₹${decisionModal.reg.feeAmount}`
            : ''
        }
        confirmLabel={decisionModal.decision === 'accept' ? 'Yes, Accept Payment' : 'Yes, Reject Payment'}
        variant={decisionModal.decision === 'accept' ? 'success' : 'danger'}
        loading={busy}
        onConfirm={handleConfirmDecision}
        onCancel={() => setDecisionModal({ open: false, reg: null, decision: 'accept' })}
      >
        {decisionModal.decision === 'reject' && (
          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="radio"
                name="reasonType"
                checked={rejectReasonType === 'wrong_utr'}
                onChange={() => setRejectReasonType('wrong_utr')}
              />
              Invalid / Wrong Transaction ID (Preset message)
            </label>
            <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="radio"
                name="reasonType"
                checked={rejectReasonType === 'custom'}
                onChange={() => setRejectReasonType('custom')}
              />
              Custom Message (shown in student login)
            </label>
            {rejectReasonType === 'custom' && (
              <textarea
                rows={3}
                value={rejectCustomMsg}
                onChange={(e) => setRejectCustomMsg(e.target.value)}
                placeholder="Write a clear message for the student..."
                className="input-dark text-xs"
              />
            )}
          </div>
        )}
      </ConfirmModal>

      <QRScannerModal
        open={scannerOpen}
        subEventId={selectedEventId}
        eventName={currentEvent?.name}
        onClose={() => setScannerOpen(false)}
      />

      {hackModalOpen && currentEvent && (
        <HackathonWorkspaceModal
          event={currentEvent}
          onClose={() => setHackModalOpen(false)}
        />
      )}
    </div>
  );
}
