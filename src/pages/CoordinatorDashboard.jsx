import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Camera,
  Check,
  Clock,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { apiDownload, apiRequest } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import ConfirmModal from '../components/ConfirmModal';
import QRScannerModal from '../components/QRScannerModal';

export default function CoordinatorDashboard() {
  const { user, role } = useAuth();
  const isVolunteer = role === 'volunteer';

  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [activeTab, setActiveTab] = useState(isVolunteer ? 'onspot' : 'schedule');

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
    collegeName: import.meta.env.VITE_HOME_COLLEGE_NAME || '',
    rollNumber: '',
    department: 'CSE',
    year: '3rd Year',
    isInternal: true,
    teamName: 'Solo',
    paymentMethod: 'CASH',
    transactionId: '',
    markPresentNow: true,
  });

  const [scannerOpen, setScannerOpen] = useState(false);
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
      (snap) => setRegistrations(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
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
            Checked-In: <strong className="text-emerald-400">{presentCount}</strong> / {registrations.length}
            {!isVolunteer && <> • Pending UTR: <strong className="text-amber-400">{pendingCount}</strong></>}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={() => setScannerOpen(true)} className="btn-primary text-xs">
            <Camera className="w-4 h-4" /> Scan QR Check-In
          </button>
          {!isVolunteer && (
            <>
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
        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-indigo-200">
          {statusMsg}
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
            <button onClick={() => setActiveTab('participants')} className={activeTab === 'participants' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
              Participants, Rounds & Winners ({registrations.length})
            </button>
          </>
        )}
        <button onClick={() => setActiveTab('onspot')} className={activeTab === 'onspot' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <UserPlus className="w-3.5 h-3.5" /> On-Spot Registration (Cash / UPI)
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

          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? 'Publishing...' : 'Publish Live Update'}
          </button>
        </form>
      )}

      {/* TAB: UTR SEARCH + PHONEPE PDF STATEMENT AUTO-MATCH */}
      {!isVolunteer && activeTab === 'payments' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Fast Manual UTR Search */}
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
                          <button
                            onClick={() => setDecisionModal({ open: true, reg: r, decision: 'accept' })}
                            className="btn-success !px-2.5 !py-1.5 text-xs"
                          >
                            <Check className="w-3.5 h-3.5" /> Accept
                          </button>
                          <button
                            onClick={() => setDecisionModal({ open: true, reg: r, decision: 'reject' })}
                            className="btn-danger !px-2.5 !py-1.5 text-xs"
                          >
                            <X className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* PhonePe PDF / Bank Statement Bulk Upload */}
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
                  <input
                    type="file"
                    accept=".pdf,.csv,.xlsx"
                    className="hidden"
                    onChange={handleUploadStatement}
                  />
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

          {/* Pending Verification Queue */}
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
                          <button
                            onClick={() => setDecisionModal({ open: true, reg: r, decision: 'accept' })}
                            className="btn-success !px-2.5 !py-1 text-xs"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => setDecisionModal({ open: true, reg: r, decision: 'reject' })}
                            className="btn-danger !px-2.5 !py-1 text-xs"
                          >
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

      {/* TAB: PARTICIPANTS, ROUNDS & WINNERS */}
      {!isVolunteer && activeTab === 'participants' && (
        <div className="card p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-zinc-400 border-b border-hairline">
              <tr>
                <th className="py-2 pr-3">Student / Team</th>
                <th className="py-2 pr-3">College & Roll</th>
                <th className="py-2 pr-3">Payment</th>
                <th className="py-2 pr-3">Attendance</th>
                {currentEvent?.hasRounds && currentEvent?.rounds?.length > 0 && (
                  <th className="py-2 pr-3">Round Shortlist</th>
                )}
                <th className="py-2">Award / Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {registrations.map((r) => (
                <tr key={r.registrationId}>
                  <td className="py-2.5 pr-3">
                    <p className="font-medium text-white">{r.studentName}</p>
                    <p className="text-[11px] text-zinc-400">{r.teamName} • {r.passToken}</p>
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
                  <td className="py-2.5 pr-3"><StatusBadge status={r.attendanceStatus} /></td>
                  {currentEvent?.hasRounds && currentEvent?.rounds?.length > 0 && (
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
                  <td className="py-2.5">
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
                </tr>
              ))}
            </tbody>
          </table>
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
            <input required placeholder="Department (e.g. CSE)" value={spotForm.department} onChange={(e) => setSpotForm((p) => ({ ...p, department: e.target.value }))} className="input-dark" />
            <select value={spotForm.year} onChange={(e) => setSpotForm((p) => ({ ...p, year: e.target.value }))} className="input-dark">
              <option>1st Year</option><option>2nd Year</option><option>3rd Year</option><option>4th Year</option>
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
    </div>
  );
}
