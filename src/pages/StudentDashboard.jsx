import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Award, Clock, Download, Megaphone, Phone, QrCode, RefreshCw, Users } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { apiDownload, apiRequest } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import EventPassModal from '../components/EventPassModal';

export default function StudentDashboard() {
  const { user, profile } = useAuth();
  const [tab, setTab] = useState('my-events'); // my-events | browse
  const [fests, setFests] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [regForm, setRegForm] = useState({
    mode: 'solo',
    teamName: '',
    teamCode: '',
    projectTitle: '',
    submissionUrl: '',
    transactionId: '',
    customResponses: {},
  });
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const [passModal, setPassModal] = useState({ open: false, reg: null, ev: null });
  const [resubmitMap, setResubmitMap] = useState({});

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'fests'), where('status', '==', 'Active')), (s) =>
      setFests(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u2 = onSnapshot(collection(db, 'subEvents'), (s) =>
      setSubEvents(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const u3 = onSnapshot(collection(db, 'broadcasts'), (s) =>
      setBroadcasts(
        s.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      )
    );
    const u4 = onSnapshot(
      query(collection(db, 'registrations'), where('studentEmail', '==', (profile?.email || user?.email || '').toLowerCase())),
      (s) => setRegistrations(s.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [user, profile]);

  const eventMap = Object.fromEntries(subEvents.map((e) => [e.id, e]));
  const registeredEventIds = new Set(registrations.map((r) => r.subEventId));

  function openRegister(ev) {
    setSelectedEvent(ev);
    setRegForm({
      mode: ev.participationType === 'Team' ? 'create_team' : 'solo',
      teamName: '',
      teamCode: '',
      projectTitle: '',
      submissionUrl: '',
      transactionId: '',
      customResponses: {},
    });
    setFeedback({ type: '', text: '' });
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    if (!selectedEvent) return;
    setBusy(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiRequest('/api/payments/register', {
        method: 'POST',
        body: { subEventId: selectedEvent.id, ...regForm },
      });
      const warn = res.clashWarnings?.length ? ` Note: ${res.clashWarnings.join(' ')}` : '';
      setFeedback({ type: 'success', text: `Registered successfully!${warn}` });
      setSelectedEvent(null);
      setTab('my-events');
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleResubmitUtr(regId) {
    const newUtr = (resubmitMap[regId] || '').trim();
    if (!newUtr) return;
    setBusy(true);
    try {
      await apiRequest('/api/payments/resubmit-utr', {
        method: 'POST',
        body: { registrationId: regId, transactionId: newUtr },
      });
      setResubmitMap((p) => ({ ...p, [regId]: '' }));
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadCert(reg) {
    try {
      await apiDownload(
        `/api/certificates/download/${reg.registrationId}`,
        `${reg.studentName.replace(/\s+/g, '_')}_Certificate.pdf`
      );
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Fest-Wide Broadcast Banner */}
      {broadcasts.length > 0 && (
        <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-4 flex items-start gap-3">
          <Megaphone className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Live Department Announcement
            </p>
            <p className="text-sm text-zinc-100 mt-0.5">{broadcasts[0].message}</p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('my-events')}
            className={tab === 'my-events' ? 'btn-primary' : 'btn-secondary'}
          >
            My Registered Events ({registrations.length})
          </button>
          <button
            onClick={() => setTab('browse')}
            className={tab === 'browse' ? 'btn-primary' : 'btn-secondary'}
          >
            Browse Open Events
          </button>
        </div>

        <p className="text-xs text-zinc-400">
          {profile?.collegeName} • <span className="font-mono">{profile?.rollNumber}</span>
        </p>
      </div>

      {feedback.text && (
        <div
          className={`p-3.5 rounded-xl border text-xs ${
            feedback.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: MY REGISTERED EVENTS (REAL-TIME SCHEDULE & STATUS) */}
      {tab === 'my-events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {registrations.length === 0 ? (
            <div className="card p-8 col-span-full text-center text-sm text-zinc-400">
              You have not registered for any events yet. Switch to <strong>Browse Open Events</strong> to register.
            </div>
          ) : (
            registrations.map((reg) => {
              const ev = eventMap[reg.subEventId];
              return (
                <div key={reg.id} className="card p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display font-semibold text-base text-white">
                          {reg.subEventName}
                        </h3>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Pass ID: <span className="font-mono text-indigo-300">{reg.passToken}</span>
                          {reg.teamName && reg.teamName !== 'Solo' && (
                            <> • Team: <strong className="text-zinc-200">{reg.teamName}</strong> ({reg.teamCode})</>
                          )}
                        </p>
                      </div>
                      <StatusBadge status={ev?.liveStatus || 'Not Started'} />
                    </div>

                    {/* Live Time & Venue */}
                    <div className="grid grid-cols-2 gap-2.5 p-3 rounded-lg bg-obsidian border border-hairline text-xs">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-indigo-400" />
                        <div>
                          <p className="text-[10px] text-zinc-500">Live Start Time</p>
                          <p className="text-zinc-100 font-medium">{ev?.startTime || reg.eventStartTime || 'TBA'}</p>
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500">Venue / Room</p>
                        <p className="text-zinc-100 font-medium">{ev?.venue || 'TBA'}</p>
                      </div>
                    </div>

                    {ev?.liveNotice && (
                      <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                        Coordinator Update: {ev.liveNotice}
                      </p>
                    )}

                    {/* Status Row: Payment, Attendance, Round & Award */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <StatusBadge status={reg.paymentStatus} />
                      <StatusBadge status={reg.attendanceStatus} />
                      {ev?.hasRounds && ev?.rounds?.length > 0 && reg.roundStatus && (
                        <span className="px-2.5 py-0.5 rounded-full bg-elevated border border-hairline text-zinc-300 text-[11px]">
                          {reg.roundStatus}
                        </span>
                      )}
                      {reg.resultStatus && reg.resultStatus !== 'Participated' && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-medium">
                          {reg.resultStatus}
                        </span>
                      )}
                    </div>

                    {/* Coordinator Contact */}
                    {ev?.coordinatorPhone && (
                      <a
                        href={`tel:${ev.coordinatorPhone}`}
                        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-indigo-300"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Coordinator: {ev.coordinatorName} ({ev.coordinatorPhone})
                      </a>
                    )}

                    {/* Rejected UTR Re-Submit Box */}
                    {reg.paymentStatus === 'Rejected' && (
                      <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 space-y-2">
                        <p className="text-xs text-rose-200">
                          <strong>Payment Rejected:</strong> {reg.rejectionReason}
                        </p>
                        <div className="flex gap-2">
                          <input
                            value={resubmitMap[reg.registrationId] || ''}
                            onChange={(e) =>
                              setResubmitMap((p) => ({ ...p, [reg.registrationId]: e.target.value }))
                            }
                            placeholder="Re-enter 12-digit Bank UTR"
                            className="input-dark !py-1.5 text-xs font-mono"
                          />
                          <button
                            onClick={() => handleResubmitUtr(reg.registrationId)}
                            disabled={busy}
                            className="btn-primary !py-1.5 !px-3 text-xs shrink-0"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Resubmit
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
                    {reg.paymentStatus === 'Confirmed' && (
                      <button
                        onClick={() => setPassModal({ open: true, reg, ev })}
                        className="btn-primary text-xs"
                      >
                        <QrCode className="w-3.5 h-3.5" /> View Digital Pass
                      </button>
                    )}

                    {reg.attendanceStatus === 'Present' && ev?.certificatesPublished && (
                      <button
                        onClick={() => handleDownloadCert(reg)}
                        className="btn-success text-xs"
                      >
                        <Award className="w-3.5 h-3.5" /> Download E-Certificate (PDF)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: BROWSE OPEN EVENTS */}
      {tab === 'browse' && (
        <div className="space-y-6">
          {fests.map((fest) => {
            const events = subEvents.filter((e) => e.festId === fest.id);
            return (
              <div key={fest.id} className="space-y-3">
                <div className="border-b border-hairline pb-2">
                  <h2 className="font-display font-bold text-lg text-white">{fest.name}</h2>
                  <p className="text-xs text-zinc-400">{fest.description}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {events.map((ev) => {
                    const already = registeredEventIds.has(ev.id);
                    const lockedInternal = ev.scope === 'Intra-College' && !profile?.isInternal;
                    return (
                      <div key={ev.id} className="card p-5 flex flex-col justify-between gap-4">
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display font-semibold text-white">{ev.name}</h3>
                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-elevated border border-hairline text-zinc-300">
                              {ev.scope}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 line-clamp-3">{ev.description}</p>
                          <div className="text-xs text-zinc-300 space-y-1 pt-1">
                            <p><strong>Time:</strong> {ev.startTime || 'TBA'} • <strong>Venue:</strong> {ev.venue || 'TBA'}</p>
                            <p className="flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-indigo-400" />
                              {ev.participationType === 'Team'
                                ? `Team (${ev.minTeamSize || 2}–${ev.maxTeamSize || 4} members)`
                                : 'Solo Participation'}
                              {' • '}
                              {ev.feeType === 'Paid' ? `₹${ev.feeAmount}` : 'Free'}
                            </p>
                          </div>
                        </div>

                        <button
                          disabled={already || lockedInternal || ev.registrationClosed}
                          onClick={() => openRegister(ev)}
                          className="btn-primary w-full text-xs"
                        >
                          {already
                            ? 'Already Registered'
                            : ev.registrationClosed
                            ? 'Registration Closed'
                            : lockedInternal
                            ? 'Intra-College Only'
                            : 'Register Now'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* REGISTRATION MODAL */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleRegisterSubmit} className="card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h3 className="font-display font-semibold text-white">{selectedEvent.name}</h3>
                <p className="text-xs text-zinc-400">
                  {selectedEvent.participationType} • {selectedEvent.feeType === 'Paid' ? `Fee: ₹${selectedEvent.feeAmount}` : 'Free Entry'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedEvent(null)} className="text-zinc-400 hover:text-white text-xs">
                Close
              </button>
            </div>

            {selectedEvent.rules && (
              <div className="p-3 rounded-lg bg-obsidian border border-hairline text-xs text-zinc-300 whitespace-pre-line">
                <p className="font-semibold text-zinc-200 mb-1">Event Rules</p>
                {selectedEvent.rules}
              </div>
            )}

            {selectedEvent.participationType === 'Team' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegForm((p) => ({ ...p, mode: 'create_team' }))}
                    className={regForm.mode === 'create_team' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
                  >
                    Create New Team
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegForm((p) => ({ ...p, mode: 'join_team' }))}
                    className={regForm.mode === 'join_team' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}
                  >
                    Join via Team Code
                  </button>
                </div>

                {regForm.mode === 'create_team' ? (
                  <input
                    required
                    value={regForm.teamName}
                    onChange={(e) => setRegForm((p) => ({ ...p, teamName: e.target.value }))}
                    placeholder="Enter Team Name"
                    className="input-dark"
                  />
                ) : (
                  <input
                    required
                    value={regForm.teamCode}
                    onChange={(e) => setRegForm((p) => ({ ...p, teamCode: e.target.value }))}
                    placeholder="Enter 6-character Team Code (e.g. TM-4821)"
                    className="input-dark font-mono uppercase"
                  />
                )}
              </div>
            )}

            {selectedEvent.hackathonMode && regForm.mode !== 'join_team' && (
              <div className="space-y-2.5">
                <input
                  required
                  value={regForm.projectTitle}
                  onChange={(e) => setRegForm((p) => ({ ...p, projectTitle: e.target.value }))}
                  placeholder="Project / Problem Statement Title"
                  className="input-dark"
                />
                <input
                  value={regForm.submissionUrl}
                  onChange={(e) => setRegForm((p) => ({ ...p, submissionUrl: e.target.value }))}
                  placeholder="GitHub / PPT Drive Link (optional now)"
                  className="input-dark"
                />
              </div>
            )}

            {/* Admin-Defined Custom Registration Fields */}
            {selectedEvent.customFields?.length > 0 && regForm.mode !== 'join_team' && (
              <div className="space-y-3 p-3.5 rounded-xl bg-obsidian border border-hairline">
                <p className="text-xs font-semibold text-zinc-200">Additional Event Details</p>
                {selectedEvent.customFields.map((cf) => {
                  const val = regForm.customResponses?.[cf.label] || '';
                  const setVal = (v) =>
                    setRegForm((p) => ({
                      ...p,
                      customResponses: { ...(p.customResponses || {}), [cf.label]: v },
                    }));
                  return (
                    <div key={cf.id || cf.label}>
                      <label className="text-xs text-zinc-400">
                        {cf.label} {cf.required && <span className="text-rose-400">*</span>}
                      </label>
                      {cf.type === 'textarea' ? (
                        <textarea
                          rows={2}
                          required={cf.required}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          placeholder={cf.placeholder || `Enter ${cf.label}`}
                          className="input-dark mt-1 text-xs"
                        />
                      ) : cf.type === 'select' ? (
                        <select
                          required={cf.required}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          className="input-dark mt-1 text-xs"
                        >
                          <option value="">Select {cf.label}</option>
                          {(cf.options || []).map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={cf.type === 'number' ? 'number' : cf.type === 'url' ? 'url' : 'text'}
                          required={cf.required}
                          value={val}
                          onChange={(e) => setVal(e.target.value)}
                          placeholder={cf.placeholder || `Enter ${cf.label}`}
                          className="input-dark mt-1 text-xs"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Manual UPI PhonePe Payment Box (No Screenshot Upload — 12-Digit UTR Only) */}
            {selectedEvent.feeType === 'Paid' && regForm.mode !== 'join_team' && (
              <div className="p-4 rounded-xl bg-obsidian border border-indigo-500/40 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">Pay ₹{selectedEvent.feeAmount} via PhonePe / UPI</p>
                  {selectedEvent.phonePeNumber && (
                    <span className="font-mono text-xs text-indigo-300">{selectedEvent.phonePeNumber}</span>
                  )}
                </div>

                {selectedEvent.phonePeQrUrl && (
                  <div className="flex justify-center">
                    <img
                      src={selectedEvent.phonePeQrUrl}
                      alt="Department PhonePe QR"
                      className="w-44 h-44 object-contain rounded-lg bg-white p-1.5"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs text-zinc-300">Enter 12-Digit Bank UTR / Transaction ID</label>
                  <input
                    required
                    pattern="\d{12}"
                    maxLength={12}
                    value={regForm.transactionId}
                    onChange={(e) => setRegForm((p) => ({ ...p, transactionId: e.target.value.replace(/\D/g, '') }))}
                    placeholder="e.g. 434789123456 (12 digits)"
                    className="input-dark mt-1 font-mono"
                  />
                  <p className="text-[11px] text-zinc-500 mt-1">
                    In PhonePe history, tap the payment and copy the 12-digit <strong>UTR</strong> number (not the T24... ID).
                  </p>
                </div>
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Submitting...' : 'Confirm Registration'}
            </button>
          </form>
        </div>
      )}

      <EventPassModal
        open={passModal.open}
        registration={passModal.reg}
        event={passModal.ev}
        onClose={() => setPassModal({ open: false, reg: null, ev: null })}
      />
    </div>
  );
}
