import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  Check,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  Megaphone,
  Phone,
  QrCode,
  RefreshCw,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { apiOpenHtml, apiRequest } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import EventPassModal from '../components/EventPassModal';
import EventDetailsModal from '../components/EventDetailsModal';
import StudentHackathonCard from '../components/StudentHackathonCard';

export default function StudentDashboard() {
  const { user, profile, updateUserProfile } = useAuth();
  const [tab, setTab] = useState('my-events'); // my-events | browse
  const [fests, setFests] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);

  const [detailsEvent, setDetailsEvent] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedTeamCode, setCopiedTeamCode] = useState('');

  // Team Roster Management modal
  const [teamModal, setTeamModal] = useState({ open: false, loading: false, data: null });

  // Combo Pass modal
  const [comboFest, setComboFest] = useState(null);
  const [comboSelectedIds, setComboSelectedIds] = useState([]);
  const [comboUtr, setComboUtr] = useState('');

  // Profile Edit modal
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    rollNumber: '',
    department: '',
    year: '',
    phone: '',
    collegeName: '',
  });

  const [regForm, setRegForm] = useState({
    mode: 'solo',
    teammates: [],
    problemStatement: '',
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
      setFests(
        s.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((f) => f.isVisible !== false)
      )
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

  function openProfileEditor() {
    setProfileForm({
      fullName: profile?.fullName || '',
      rollNumber: profile?.rollNumber || '',
      department: profile?.department || '',
      year: profile?.year || '3rd Year',
      phone: profile?.phone || '',
      collegeName: profile?.collegeName || '',
    });
    setProfileModalOpen(true);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateUserProfile(profileForm);
      setProfileModalOpen(false);
      setFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function openRegister(ev) {
    setDetailsEvent(null);
    setSelectedEvent(ev);
    setCopiedUpi(false);
    setRegForm({
      mode: ev.participationType === 'Team' ? 'create_team' : 'solo',
      teammates: [],
      problemStatement: '',
      teamName: '',
      teamCode: '',
      projectTitle: '',
      submissionUrl: '',
      transactionId: '',
      customResponses: {},
    });
    setFeedback({ type: '', text: '' });
  }

  async function copyText(val, isTeam = false) {
    try {
      await navigator.clipboard.writeText(val);
      if (isTeam) {
        setCopiedTeamCode(val);
        setTimeout(() => setCopiedTeamCode(''), 2000);
      } else {
        setCopiedUpi(true);
        setTimeout(() => setCopiedUpi(false), 2000);
      }
    } catch {
      alert(`Copy manually: ${val}`);
    }
  }

  async function openTeamRoster(teamCode) {
    setTeamModal({ open: true, loading: true, data: null });
    try {
      const res = await apiRequest(`/api/payments/team/${encodeURIComponent(teamCode)}`);
      setTeamModal({ open: true, loading: false, data: res });
    } catch (err) {
      setTeamModal({ open: false, loading: false, data: null });
      setFeedback({ type: 'error', text: err.message });
    }
  }

  async function handleRemoveTeamMember(teamCode, registrationId) {
    setBusy(true);
    try {
      await apiRequest('/api/payments/team/remove-member', {
        method: 'POST',
        body: { teamCode, registrationId },
      });
      await openTeamRoster(teamCode);
      setFeedback({ type: 'success', text: 'Team member removed.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleComboSubmit(e) {
    e.preventDefault();
    if (!comboFest) return;
    setBusy(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiRequest('/api/payments/register-combo', {
        method: 'POST',
        body: {
          festId: comboFest.id,
          subEventIds: comboSelectedIds,
          transactionId: comboUtr,
        },
      });
      setFeedback({
        type: 'success',
        text: `Combo Pass submitted for ${res.count} events! Your passes will unlock once the UTR is verified.`,
      });
      setComboFest(null);
      setComboSelectedIds([]);
      setComboUtr('');
      setTab('my-events');
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    if (!selectedEvent) return;
    setBusy(true);
    setFeedback({ type: '', text: '' });
    try {
      const isHackTeam = selectedEvent.eventMode === 'hackathon' && regForm.mode === 'create_team';
      const endpoint = isHackTeam ? '/api/hackathon/register-team' : '/api/payments/register';
      const res = await apiRequest(endpoint, {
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
      await apiOpenHtml(`/api/certificates/download/${reg.registrationId}`);
    } catch (err) {
      alert(err.message);
    }
  }

  const upiTarget = (selectedEvent?.phonePeNumber || '').trim();
  const isUpiVpa = upiTarget.includes('@');
  const upiDeepLink = isUpiVpa
    ? `upi://pay?pa=${encodeURIComponent(upiTarget)}&pn=${encodeURIComponent(
        selectedEvent?.name || 'DeptEventHub'
      )}&am=${encodeURIComponent(selectedEvent?.feeAmount || '')}&cu=INR&tn=${encodeURIComponent(
        `${selectedEvent?.name || 'Event'} Registration`
      )}`
    : '';

  const comboEventsPool = comboFest
    ? subEvents.filter(
        (e) =>
          e.festId === comboFest.id &&
          e.isVisible !== false &&
          !e.registrationClosed &&
          !registeredEventIds.has(e.id) &&
          !(e.scope === 'Intra-College' && !profile?.isInternal)
      )
    : [];

  return (
    <div className="space-y-6">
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

        <div className="flex items-center gap-3 text-xs text-zinc-400">
          <span>
            {profile?.collegeName} • <span className="font-mono text-zinc-200">{profile?.rollNumber}</span>
          </span>
          <button onClick={openProfileEditor} className="btn-secondary !py-1 !px-2.5 text-[11px]">
            <Edit3 className="w-3 h-3" /> Edit Profile
          </button>
        </div>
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

      {/* TAB 1: MY REGISTERED EVENTS */}
      {tab === 'my-events' && (
        <div className="space-y-5">
          {registrations
            .filter((reg) => eventMap[reg.subEventId]?.eventMode === 'hackathon')
            .map((reg) => (
              <StudentHackathonCard
                key={`hack-${reg.id}`}
                event={eventMap[reg.subEventId]}
                registration={reg}
              />
            ))}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {registrations.length === 0 ? (
            <div className="card p-8 col-span-full text-center text-sm text-zinc-400">
              You have not registered for any events yet. Switch to <strong>Browse Open Events</strong> to view rules and register.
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
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5">
                          <span>Pass: <span className="font-mono text-indigo-300">{reg.passToken}</span></span>
                          {reg.teamName && reg.teamName !== 'Solo' && (
                            <>
                              <span>• Team: <strong className="text-zinc-200">{reg.teamName}</strong></span>
                              {reg.teamCode && (
                                <button
                                  type="button"
                                  onClick={() => copyText(reg.teamCode, true)}
                                  className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded bg-elevated border border-hairline text-indigo-300 hover:text-white"
                                >
                                  {reg.teamCode}
                                  {copiedTeamCode === reg.teamCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      <StatusBadge status={ev?.liveStatus || 'Not Started'} />
                    </div>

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
                      {reg.certificateDownloaded && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px]">
                          Cert Downloaded ✓
                        </span>
                      )}
                    </div>

                    {(ev?.facultyContactPhone || ev?.coordinatorPhone) && (
                      <a
                        href={`tel:${ev.facultyContactPhone || ev.coordinatorPhone}`}
                        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-indigo-300"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Coordinator: {ev.facultyContactName || ev.coordinatorName} ({ev.facultyContactPhone || ev.coordinatorPhone})
                      </a>
                    )}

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

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-hairline">
                    {ev && (
                      <button onClick={() => setDetailsEvent(ev)} className="btn-secondary text-xs">
                        <Eye className="w-3.5 h-3.5" /> Event Rules
                      </button>
                    )}

                    {reg.teamCode && (
                      <button onClick={() => openTeamRoster(reg.teamCode)} className="btn-secondary text-xs">
                        <Users className="w-3.5 h-3.5" /> Manage Team
                      </button>
                    )}

                    {reg.paymentStatus === 'Confirmed' && (
                      <button onClick={() => setPassModal({ open: true, reg, ev })} className="btn-primary text-xs">
                        <QrCode className="w-3.5 h-3.5" /> Digital Pass
                      </button>
                    )}

                    {reg.attendanceStatus === 'Present' && ev?.certificatesPublished && (
                      <button onClick={() => handleDownloadCert(reg)} className="btn-success text-xs">
                        <Award className="w-3.5 h-3.5" /> Open / Save E-Certificate
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
        </div>
      )}

      {/* TAB 2: BROWSE OPEN EVENTS (VISIBLE FESTS & VISIBLE EVENTS ONLY) */}
      {tab === 'browse' && (
        <div className="space-y-6">
          {fests.length === 0 ? (
            <div className="card p-10 text-center text-sm text-zinc-400">
              No active events are open right now. Check back soon!
            </div>
          ) : (
            fests.map((fest) => {
              const events = subEvents.filter((e) => e.festId === fest.id && e.isVisible !== false);
              return (
                <div key={fest.id} className="space-y-3">
                  <div className="border-b border-hairline pb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display font-bold text-lg text-white">{fest.name}</h2>
                      <p className="text-xs text-zinc-400">{fest.description}</p>
                    </div>
                    {fest.comboPassEnabled && (
                      <button
                        onClick={() => {
                          setComboFest(fest);
                          setComboSelectedIds([]);
                          setComboUtr('');
                        }}
                        className="btn-success text-xs"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        {fest.comboPassName || 'Combo Pass'} — ₹{fest.comboPassFee} (Up to {fest.comboPassMaxEvents || 3} Events)
                      </button>
                    )}
                  </div>

                  {events.length === 0 ? (
                    <p className="text-xs text-zinc-500">No visible sub-events under this fest yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {events.map((ev) => {
                        const already = registeredEventIds.has(ev.id);
                        const lockedInternal = ev.scope === 'Intra-College' && !profile?.isInternal;
                        return (
                          <div
                            key={ev.id}
                            onClick={() => setDetailsEvent(ev)}
                            className="card p-5 flex flex-col justify-between gap-4 hover:border-indigo-500/40 transition-colors cursor-pointer"
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold">
                                    {ev.category || 'Event'}
                                  </p>
                                  <h3 className="font-display font-semibold text-white">{ev.name}</h3>
                                </div>
                                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-elevated border border-hairline text-zinc-300">
                                  {ev.scope}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-400 line-clamp-3">
                                {ev.description || 'Click "Rules & Info" to view full rules, timings, and prizes.'}
                              </p>
                              <div className="text-xs text-zinc-300 space-y-1 pt-1">
                                <p><strong>Time:</strong> {ev.startTime || 'TBA'} • <strong>Venue:</strong> {ev.venue || 'TBA'}</p>
                                <p className="flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-indigo-400" />
                                  {ev.participationType === 'Team'
                                    ? `Team (${ev.minTeamSize || 2}–${ev.maxTeamSize || 4} members)`
                                    : 'Solo Participation'}
                                  {' • '}
                                  <span className="text-emerald-300 font-medium">
                                    {ev.feeType === 'Paid' ? `₹${ev.feeAmount}` : 'Free'}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-hairline">
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setDetailsEvent(ev); }}
                                className="btn-secondary text-xs py-2"
                              >
                                <Eye className="w-3.5 h-3.5" /> Rules & Info
                              </button>
                              <button
                                type="button"
                                disabled={already || lockedInternal || ev.registrationClosed}
                                onClick={(e) => { e.stopPropagation(); openRegister(ev); }}
                                className="btn-primary text-xs py-2"
                              >
                                {already
                                  ? 'Registered'
                                  : ev.registrationClosed
                                  ? 'Closed'
                                  : lockedInternal
                                  ? 'Intra Only'
                                  : 'Register'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* EVENT DETAILS & RULES MODAL */}
      <EventDetailsModal
        event={detailsEvent}
        isLoggedIn={true}
        isRegistered={detailsEvent ? registeredEventIds.has(detailsEvent.id) : false}
        onClose={() => setDetailsEvent(null)}
        onRegister={(ev) => {
          if (ev.scope === 'Intra-College' && !profile?.isInternal) {
            alert('This event is restricted to Intra-College students only.');
            return;
          }
          openRegister(ev);
        }}
      />

      {/* COMBO PASS MODAL */}
      {comboFest && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleComboSubmit} className="card w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h3 className="font-display font-semibold text-white">
                  {comboFest.comboPassName || 'Fest Combo Pass'} — ₹{comboFest.comboPassFee}
                </h3>
                <p className="text-xs text-zinc-400">
                  Select up to {comboFest.comboPassMaxEvents || 3} events and pay with a single 12-digit UTR.
                </p>
              </div>
              <button type="button" onClick={() => setComboFest(null)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-200">
                Choose Events ({comboSelectedIds.length} / {comboFest.comboPassMaxEvents || 3})
              </p>
              {comboEventsPool.length === 0 ? (
                <p className="text-xs text-zinc-500">No eligible events remaining to add.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {comboEventsPool.map((ev) => {
                    const checked = comboSelectedIds.includes(ev.id);
                    const max = comboFest.comboPassMaxEvents || 3;
                    return (
                      <label key={ev.id} className="flex items-center justify-between p-2.5 rounded-lg bg-obsidian border border-hairline text-xs cursor-pointer">
                        <span className="flex items-center gap-2 text-zinc-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!checked && comboSelectedIds.length >= max}
                            onChange={() =>
                              setComboSelectedIds((prev) =>
                                prev.includes(ev.id) ? prev.filter((x) => x !== ev.id) : [...prev, ev.id]
                              )
                            }
                          />
                          <span>{ev.name}</span>
                        </span>
                        <span className="text-zinc-500">{ev.startTime || 'TBA'}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-obsidian border border-indigo-500/40 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white">Pay ₹{comboFest.comboPassFee} via UPI</p>
                {comboFest.comboPassUpiId && (
                  <button
                    type="button"
                    onClick={() => copyText(comboFest.comboPassUpiId, false)}
                    className="inline-flex items-center gap-1 text-xs font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 px-2 py-0.5 rounded"
                  >
                    {comboFest.comboPassUpiId}
                    {copiedUpi ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
              </div>
              {comboFest.comboPassQrUrl && (
                <div className="flex justify-center">
                  <img src={comboFest.comboPassQrUrl} alt="Combo UPI QR" className="w-40 h-40 object-contain rounded-lg bg-white p-1.5" />
                </div>
              )}
              <input
                required
                pattern="\d{12}"
                maxLength={12}
                value={comboUtr}
                onChange={(e) => setComboUtr(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 12-Digit Bank UTR"
                className="input-dark font-mono text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy || comboSelectedIds.length === 0}
              className="btn-primary w-full text-xs"
            >
              {busy ? 'Submitting...' : `Confirm Combo Pass (${comboSelectedIds.length} Events)`}
            </button>
          </form>
        </div>
      )}

      {/* TEAM ROSTER MANAGEMENT MODAL */}
      {teamModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h3 className="font-display font-semibold text-white">
                  {teamModal.data?.teamName || 'Team Roster'}
                </h3>
                {teamModal.data?.teamCode && (
                  <button
                    type="button"
                    onClick={() => copyText(teamModal.data.teamCode, true)}
                    className="text-xs font-mono text-indigo-300 inline-flex items-center gap-1 mt-0.5"
                  >
                    Code: {teamModal.data.teamCode} <Copy className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button onClick={() => setTeamModal({ open: false, loading: false, data: null })} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {teamModal.loading ? (
              <p className="text-xs text-zinc-400">Loading team members...</p>
            ) : (
              <div className="space-y-2">
                {(teamModal.data?.members || []).map((m) => (
                  <div key={m.registrationId} className="p-3 rounded-lg bg-obsidian border border-hairline flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-white">
                        {m.studentName}{' '}
                        {m.isLeader && <span className="text-[10px] text-indigo-300 ml-1">(Leader)</span>}
                      </p>
                      <p className="text-[11px] text-zinc-400 font-mono">{m.rollNumber} • {m.studentEmail}</p>
                    </div>
                    {teamModal.data?.isCurrentUserLeader && !m.isLeader && (
                      <button
                        disabled={busy}
                        onClick={() => handleRemoveTeamMember(teamModal.data.teamCode, m.registrationId)}
                        className="btn-danger !py-1 !px-2 text-[11px]"
                        title="Remove member from team"
                      >
                        <Trash2 className="w-3 h-3" /> Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REGISTRATION MODAL */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleRegisterSubmit} className="card w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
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
                <p className="font-semibold text-zinc-200 mb-1">Key Event Rules</p>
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
                  <div className="space-y-2.5">
                    <input
                      required
                      value={regForm.teamName}
                      onChange={(e) => setRegForm((p) => ({ ...p, teamName: e.target.value }))}
                      placeholder="Enter Team Name"
                      className="input-dark"
                    />
                    {selectedEvent.eventMode === 'hackathon' && (
                      <div className="p-3 rounded-xl bg-obsidian border border-indigo-500/30 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-semibold text-indigo-300">
                            Add Teammates Now (Optional — Auto-Creates Their Passes &amp; E-Certs)
                          </p>
                          {(regForm.teammates || []).length < Math.max(0, (Number(selectedEvent.maxTeamSize) || 4) - 1) && (
                            <button
                              type="button"
                              onClick={() =>
                                setRegForm((p) => ({
                                  ...p,
                                  teammates: [...(p.teammates || []), { fullName: '', rollNumber: '', email: '' }],
                                }))
                              }
                              className="btn-secondary !py-1 !px-2 text-[11px]"
                            >
                              + Add Member
                            </button>
                          )}
                        </div>
                        {(regForm.teammates || []).map((m, idx) => (
                          <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                            <input
                              value={m.fullName}
                              onChange={(e) =>
                                setRegForm((p) => {
                                  const next = [...(p.teammates || [])];
                                  next[idx] = { ...next[idx], fullName: e.target.value };
                                  return { ...p, teammates: next };
                                })
                              }
                              placeholder={`Member ${idx + 2} Name`}
                              className="input-dark text-xs py-1.5"
                            />
                            <input
                              value={m.rollNumber}
                              onChange={(e) =>
                                setRegForm((p) => {
                                  const next = [...(p.teammates || [])];
                                  next[idx] = { ...next[idx], rollNumber: e.target.value };
                                  return { ...p, teammates: next };
                                })
                              }
                              placeholder="Roll No"
                              className="input-dark text-xs py-1.5 font-mono"
                            />
                            <input
                              type="email"
                              value={m.email}
                              onChange={(e) =>
                                setRegForm((p) => {
                                  const next = [...(p.teammates || [])];
                                  next[idx] = { ...next[idx], email: e.target.value };
                                  return { ...p, teammates: next };
                                })
                              }
                              placeholder="Email (optional)"
                              className="input-dark text-xs py-1.5"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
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

            {(selectedEvent.hackathonMode || selectedEvent.isHackathonMode) && regForm.mode !== 'join_team' && (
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

            {selectedEvent.feeType === 'Paid' && regForm.mode !== 'join_team' && (
              <div className="p-4 rounded-xl bg-obsidian border border-indigo-500/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">Pay ₹{selectedEvent.feeAmount} via PhonePe / UPI</p>
                  {upiTarget && (
                    <button
                      type="button"
                      onClick={() => copyText(upiTarget, false)}
                      className="inline-flex items-center gap-1.5 text-xs font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/30 px-2.5 py-1 rounded-md hover:bg-indigo-500/20"
                    >
                      <span>{upiTarget}</span>
                      {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                {upiDeepLink && (
                  <a
                    href={upiDeepLink}
                    className="btn-secondary w-full text-xs justify-center border-indigo-500/40 text-indigo-200"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in PhonePe / GPay / UPI App (₹{selectedEvent.feeAmount})</span>
                  </a>
                )}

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
                    In PhonePe history, tap the payment and copy the 12-digit <strong>UTR</strong> number.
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

      {/* STUDENT PROFILE EDIT MODAL */}
      {profileModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveProfile} className="card w-full max-w-md p-6 space-y-3.5">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h3 className="font-display font-semibold text-white">Edit My Profile</h3>
                <p className="text-[11px] text-zinc-400">Used on Digital Passes, OD Attendance & E-Certificates</p>
              </div>
              <button type="button" onClick={() => setProfileModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs text-zinc-400">Full Name</label>
              <input
                required
                value={profileForm.fullName}
                onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                className="input-dark mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400">Roll Number</label>
                <input
                  required
                  value={profileForm.rollNumber}
                  onChange={(e) => setProfileForm((p) => ({ ...p, rollNumber: e.target.value }))}
                  className="input-dark mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Phone</label>
                <input
                  required
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  className="input-dark mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400">Department</label>
                <input
                  required
                  value={profileForm.department}
                  onChange={(e) => setProfileForm((p) => ({ ...p, department: e.target.value }))}
                  className="input-dark mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Year</label>
                <select
                  value={profileForm.year}
                  onChange={(e) => setProfileForm((p) => ({ ...p, year: e.target.value }))}
                  className="input-dark mt-1"
                >
                  <option>1st Year</option>
                  <option>2nd Year</option>
                  <option>3rd Year</option>
                  <option>4th Year</option>
                  <option>PG / M.Tech</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setProfileModalOpen(false)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="btn-primary text-xs">
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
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
