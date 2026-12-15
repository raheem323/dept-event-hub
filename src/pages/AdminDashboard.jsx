import React, { useEffect, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import {
  Award,
  BarChart3,
  History,
  KeyRound,
  Megaphone,
  Plus,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { db } from '../firebase';
import { apiDownload, apiRequest } from '../lib/api';
import { uploadToCloudinary } from '../lib/cloudinary';
import CertificateDesigner from '../components/CertificateDesigner';
import CoordinatorDashboard from './CoordinatorDashboard';

const DEFAULT_AWARDS = '1st Place, 2nd Place, 3rd Place, Winner, Runner-Up';

export default function AdminDashboard() {
  const [tab, setTab] = useState('command');
  const [fests, setFests] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [changeLogs, setChangeLogs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [userAccounts, setUserAccounts] = useState([]);
  const [userFilterRole, setUserFilterRole] = useState('all');
  const [resetTargetUid, setResetTargetUid] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');

  const [festForm, setFestForm] = useState({ name: '', description: '' });
  const [eventForm, setEventForm] = useState({
    festId: '',
    name: '',
    description: '',
    rules: '',
    scope: 'Inter-College',
    participationType: 'Solo',
    minTeamSize: 2,
    maxTeamSize: 4,
    hackathonMode: false,
    feeType: 'Free',
    feeAmount: 0,
    phonePeNumber: '',
    phonePeQrUrl: '',
    maxParticipants: 100,
    startTime: '',
    eventDate: '',
    venue: '',
    coordinatorName: '',
    coordinatorPhone: '',
    hasRounds: false,
    roundsText: 'Round 1, Finalist',
    winnerAwardsText: DEFAULT_AWARDS,
  });

  // Dynamic Custom Registration Fields Builder (per Sub-Event)
  const [customFields, setCustomFields] = useState([]);
  const [draftField, setDraftField] = useState({
    label: '',
    type: 'text', // text | textarea | url | number | select
    optionsText: '',
    placeholder: '',
    required: true,
  });

  // Staff Account Creation (Admin sets credentials directly)
  const [staffAccountForm, setStaffAccountForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'faculty',
    department: '',
    phone: '',
    subEventId: '',
  });

  const [staffForm, setStaffForm] = useState({ subEventId: '', email: '', staffType: 'faculty', action: 'add' });
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [certEventId, setCertEventId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'fests'), (s) => {
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      setFests(list);
      if (list.length > 0 && !eventForm.festId) {
        setEventForm((p) => ({ ...p, festId: list[0].id }));
      }
    });
    const u2 = onSnapshot(collection(db, 'subEvents'), (s) => {
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      setSubEvents(list);
      if (list.length > 0) {
        if (!certEventId) setCertEventId(list[0].id);
        if (!staffForm.subEventId) setStaffForm((p) => ({ ...p, subEventId: list[0].id }));
      }
    });
    const u3 = onSnapshot(collection(db, 'changeLogs'), (s) =>
      setChangeLogs(
        s.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      )
    );
    apiRequest('/api/admin/analytics').then(setAnalytics).catch(() => {});
    loadUsers();
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  async function loadUsers() {
    try {
      const res = await apiRequest('/api/admin/users');
      setUserAccounts(res.users || []);
    } catch {
      // ignore if backend not running yet
    }
  }

  function addCustomField() {
    const label = draftField.label.trim();
    if (!label) return;
    const options =
      draftField.type === 'select'
        ? draftField.optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    setCustomFields((prev) => [
      ...prev,
      {
        id: `cf_${Date.now()}_${prev.length}`,
        label,
        type: draftField.type,
        options,
        placeholder: draftField.placeholder.trim(),
        required: draftField.required,
      },
    ]);
    setDraftField({ label: '', type: 'text', optionsText: '', placeholder: '', required: true });
  }

  function removeCustomField(id) {
    setCustomFields((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleCreateFest(e) {
    e.preventDefault();
    await addDoc(collection(db, 'fests'), {
      ...festForm,
      status: 'Active',
      createdAt: new Date().toISOString(),
    });
    setFestForm({ name: '', description: '' });
    setNotice('Parent Fest created.');
  }

  async function handleCreateSubEvent(e) {
    e.preventDefault();
    const rounds = eventForm.hasRounds
      ? eventForm.roundsText
          .split(',')
          .map((r) => r.trim())
          .filter(Boolean)
      : [];
    const winnerAwards = eventForm.winnerAwardsText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    await addDoc(collection(db, 'subEvents'), {
      festId: eventForm.festId,
      name: eventForm.name,
      description: eventForm.description,
      rules: eventForm.rules,
      scope: eventForm.scope,
      participationType: eventForm.participationType,
      minTeamSize: Number(eventForm.minTeamSize || 2),
      maxTeamSize: Number(eventForm.maxTeamSize || 4),
      hackathonMode: eventForm.hackathonMode,
      feeType: eventForm.feeType,
      feeAmount: Number(eventForm.feeAmount || 0),
      phonePeNumber: eventForm.phonePeNumber,
      phonePeQrUrl: eventForm.phonePeQrUrl,
      maxParticipants: Number(eventForm.maxParticipants || 0),
      startTime: eventForm.startTime,
      eventDate: eventForm.eventDate,
      venue: eventForm.venue,
      coordinatorName: eventForm.coordinatorName,
      coordinatorPhone: eventForm.coordinatorPhone,
      hasRounds: eventForm.hasRounds && rounds.length > 0,
      rounds,
      winnerAwards: winnerAwards.length > 0 ? winnerAwards : ['1st Place', '2nd Place', '3rd Place'],
      customFields,
      coordinatorIds: [],
      volunteerIds: [],
      liveStatus: 'Not Started',
      liveNotice: '',
      registrationClosed: false,
      certificatesPublished: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setNotice(
      `Sub-event "${eventForm.name}" created (${
        eventForm.hasRounds && rounds.length ? `${rounds.length} custom rounds` : 'Direct Winners'
      }, ${customFields.length} custom student fields).`
    );
    setEventForm((p) => ({ ...p, name: '', description: '', rules: '' }));
    setCustomFields([]);
  }

  async function handleUploadQr(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadToCloudinary(file);
      setEventForm((p) => ({ ...p, phonePeQrUrl: url }));
      setNotice('Department PhonePe QR uploaded.');
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function handleCreateStaffAccount(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/admin/create-staff', {
        method: 'POST',
        body: staffAccountForm,
      });
      setNotice(`Created ${res.role} account for ${res.fullName} (${res.email}) with your chosen password.`);
      setStaffAccountForm({
        fullName: '',
        email: '',
        password: '',
        role: 'faculty',
        department: '',
        phone: '',
        subEventId: '',
      });
      loadUsers();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function handleResetPassword(uid) {
    if (resetNewPwd.length < 6) {
      setNotice('New password must be at least 6 characters.');
      return;
    }
    try {
      const res = await apiRequest('/api/admin/reset-password', {
        method: 'POST',
        body: { uid, newPassword: resetNewPwd },
      });
      setNotice(`Password updated for ${res.email}.`);
      setResetTargetUid('');
      setResetNewPwd('');
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function handleAssignEventStaff(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/admin/assign-event-staff', {
        method: 'POST',
        body: staffForm,
      });
      setNotice(`${res.action === 'add' ? 'Assigned' : 'Removed'} ${res.email} (${res.staffType}) on selected sub-event.`);
      setStaffForm((p) => ({ ...p, email: '' }));
      loadUsers();
    } catch (err) {
      setNotice(err.message);
    }
  }

  async function handleBroadcast(e) {
    e.preventDefault();
    if (!broadcastMsg.trim()) return;
    await addDoc(collection(db, 'broadcasts'), {
      message: broadcastMsg.trim(),
      createdAt: new Date().toISOString(),
    });
    setBroadcastMsg('');
    setNotice('Fest-wide broadcast published.');
  }

  async function togglePublishCertificates(ev) {
    await updateDoc(doc(db, 'subEvents', ev.id), {
      certificatesPublished: !ev.certificatesPublished,
    });
    setNotice(
      !ev.certificatesPublished
        ? `Certificates published for ${ev.name}! Checked-in students can now download PDFs.`
        : `Certificates unpublished for ${ev.name}.`
    );
  }

  const filteredUsers =
    userFilterRole === 'all'
      ? userAccounts
      : userAccounts.filter((u) => u.role === userFilterRole);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('command')} className={tab === 'command' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <BarChart3 className="w-3.5 h-3.5" /> Command Dashboard
        </button>
        <button onClick={() => setTab('events')} className={tab === 'events' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <Plus className="w-3.5 h-3.5" /> Fests & Sub-Events
        </button>
        <button onClick={() => setTab('operations')} className={tab === 'operations' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          Event Desk (UTR / Check-In / On-Spot)
        </button>
        <button onClick={() => setTab('certificates')} className={tab === 'certificates' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <Award className="w-3.5 h-3.5" /> Certificate Designer
        </button>
        <button onClick={() => setTab('roles')} className={tab === 'roles' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <Shield className="w-3.5 h-3.5" /> Accounts, Staff & Broadcasts
        </button>
        <button onClick={() => setTab('logs')} className={tab === 'logs' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <History className="w-3.5 h-3.5" /> Change Log
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-indigo-200">
          {notice}
        </div>
      )}

      {tab === 'command' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-5">
              <p className="text-xs text-zinc-400">Total Registrations</p>
              <p className="font-display font-bold text-2xl text-white mt-1">
                {analytics?.totalRegistrations ?? 0}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Intra: {analytics?.internalCount ?? 0} • Inter: {analytics?.externalCount ?? 0}
              </p>
            </div>
            <div className="card p-5">
              <p className="text-xs text-zinc-400">Live Check-In Rate</p>
              <p className="font-display font-bold text-2xl text-emerald-400 mt-1">
                {analytics ? `${analytics.checkInRate}%` : '0%'}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                {analytics?.checkedInCount ?? 0} marked Present
              </p>
            </div>
            <div className="card p-5">
              <p className="text-xs text-zinc-400">Verified Revenue (UPI + Cash)</p>
              <p className="font-display font-bold text-2xl text-indigo-300 mt-1">
                ₹{analytics?.revenue?.totalConfirmed ?? 0}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                UPI: ₹{analytics?.revenue?.verifiedUpi ?? 0} • Cash: ₹{analytics?.revenue?.onSpotCash ?? 0}
              </p>
            </div>
            <div className="card p-5">
              <p className="text-xs text-zinc-400">Pending UPI Verification</p>
              <p className="font-display font-bold text-2xl text-amber-400 mt-1">
                ₹{analytics?.revenue?.pendingUpi ?? 0}
              </p>
              <button
                onClick={() => apiDownload('/api/exports/registrations', 'All_Fest_Registrations.xlsx')}
                className="text-[11px] text-indigo-400 hover:underline mt-1"
              >
                Download Master Excel →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card p-5">
              <h3 className="font-display font-semibold text-sm text-white mb-3">
                On-Spot Cash Collection by Coordinator
              </h3>
              {analytics?.cashByCoordinator?.length ? (
                <div className="space-y-2 text-xs">
                  {analytics.cashByCoordinator.map((c, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2.5 rounded-lg bg-obsidian border border-hairline">
                      <span className="text-zinc-200">{c.coordinatorName} ({c.count} students)</span>
                      <span className="font-mono font-semibold text-emerald-400">₹{c.amount}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">No on-spot cash collections recorded yet.</p>
              )}
            </div>

            <div className="card p-5">
              <h3 className="font-display font-semibold text-sm text-white mb-3">
                Top Participating Colleges
              </h3>
              {analytics?.topColleges?.length ? (
                <div className="space-y-2 text-xs">
                  {analytics.topColleges.map((c, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2.5 rounded-lg bg-obsidian border border-hairline">
                      <span className="text-zinc-200">{c.college}</span>
                      <span className="font-mono text-indigo-300">{c.count}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">College participation data will appear here once students register.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateFest} className="card p-5 space-y-3.5 h-fit">
            <h3 className="font-display font-semibold text-white text-sm">1. Create Parent Fest / Event</h3>
            <input
              required
              value={festForm.name}
              onChange={(e) => setFestForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Neural Tornado 2026"
              className="input-dark"
            />
            <textarea
              rows={2}
              value={festForm.description}
              onChange={(e) => setFestForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short description of the fest or hackathon"
              className="input-dark"
            />
            <button type="submit" className="btn-primary w-full text-xs">Create Active Fest</button>
          </form>

          <form onSubmit={handleCreateSubEvent} className="card p-5 lg:col-span-2 space-y-4">
            <h3 className="font-display font-semibold text-white text-sm">2. Create Sub-Event (Custom Forms & Rounds)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={eventForm.festId}
                onChange={(e) => setEventForm((p) => ({ ...p, festId: e.target.value }))}
                className="input-dark"
              >
                <option value="">Select Parent Fest</option>
                {fests.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <input
                required
                value={eventForm.name}
                onChange={(e) => setEventForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Sub-Event Name (e.g. Treasure Hunt)"
                className="input-dark"
              />
              <select value={eventForm.scope} onChange={(e) => setEventForm((p) => ({ ...p, scope: e.target.value }))} className="input-dark">
                <option value="Inter-College">Inter-College (Open to External Colleges)</option>
                <option value="Intra-College">Intra-College (Our College Only)</option>
              </select>
              <select value={eventForm.participationType} onChange={(e) => setEventForm((p) => ({ ...p, participationType: e.target.value }))} className="input-dark">
                <option value="Solo">Solo Event</option>
                <option value="Team">Team Event (Team Code Flow)</option>
              </select>
              <select value={eventForm.feeType} onChange={(e) => setEventForm((p) => ({ ...p, feeType: e.target.value }))} className="input-dark">
                <option value="Free">Free Event</option>
                <option value="Paid">Paid Event (Manual UPI UTR)</option>
              </select>
              {eventForm.feeType === 'Paid' && (
                <input
                  type="number"
                  value={eventForm.feeAmount}
                  onChange={(e) => setEventForm((p) => ({ ...p, feeAmount: e.target.value }))}
                  placeholder="Fee Amount (₹)"
                  className="input-dark"
                />
              )}
              <input value={eventForm.startTime} onChange={(e) => setEventForm((p) => ({ ...p, startTime: e.target.value }))} placeholder="Start Time (e.g. 2:00 PM)" className="input-dark" />
              <input value={eventForm.venue} onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))} placeholder="Venue / Lab / Hall" className="input-dark" />
              <input value={eventForm.coordinatorName} onChange={(e) => setEventForm((p) => ({ ...p, coordinatorName: e.target.value }))} placeholder="Faculty Coordinator Name" className="input-dark" />
              <input value={eventForm.coordinatorPhone} onChange={(e) => setEventForm((p) => ({ ...p, coordinatorPhone: e.target.value }))} placeholder="Coordinator Phone" className="input-dark" />
              <input value={eventForm.eventDate} onChange={(e) => setEventForm((p) => ({ ...p, eventDate: e.target.value }))} placeholder="Date (for Certificates, e.g. 15 Dec 2026)" className="input-dark" />
              <input type="number" value={eventForm.maxParticipants} onChange={(e) => setEventForm((p) => ({ ...p, maxParticipants: e.target.value }))} placeholder="Max Capacity (0 = unlimited)" className="input-dark" />
            </div>

            {eventForm.feeType === 'Paid' && (
              <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-obsidian border border-hairline">
                <input
                  value={eventForm.phonePeNumber}
                  onChange={(e) => setEventForm((p) => ({ ...p, phonePeNumber: e.target.value }))}
                  placeholder="Department PhonePe Number"
                  className="input-dark !w-56 text-xs"
                />
                <label className="btn-secondary cursor-pointer text-xs">
                  <Upload className="w-3.5 h-3.5" /> Upload PhonePe QR
                  <input type="file" accept="image/*" className="hidden" onChange={handleUploadQr} />
                </label>
                {eventForm.phonePeQrUrl && <span className="text-xs text-emerald-400">QR Uploaded</span>}
              </div>
            )}

            {/* Admin-Configurable Rounds & Winner Awards */}
            <div className="p-4 rounded-xl bg-obsidian border border-hairline space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">Rounds & Winner Configuration</p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEventForm((p) => ({ ...p, hasRounds: false }))}
                    className={!eventForm.hasRounds ? 'btn-primary !py-1 !px-2.5 text-[11px]' : 'btn-secondary !py-1 !px-2.5 text-[11px]'}
                  >
                    Direct Winners (No Rounds)
                  </button>
                  <button
                    type="button"
                    onClick={() => setEventForm((p) => ({ ...p, hasRounds: true }))}
                    className={eventForm.hasRounds ? 'btn-primary !py-1 !px-2.5 text-[11px]' : 'btn-secondary !py-1 !px-2.5 text-[11px]'}
                  >
                    Multi-Round Shortlisting
                  </button>
                </div>
              </div>

              {eventForm.hasRounds && (
                <div>
                  <label className="text-[11px] text-zinc-400">Custom Round Stages (comma-separated)</label>
                  <input
                    value={eventForm.roundsText}
                    onChange={(e) => setEventForm((p) => ({ ...p, roundsText: e.target.value }))}
                    placeholder="e.g. Round 1, Round 2, Finalist"
                    className="input-dark mt-1 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] text-zinc-400">Winner Award Options (comma-separated)</label>
                <input
                  value={eventForm.winnerAwardsText}
                  onChange={(e) => setEventForm((p) => ({ ...p, winnerAwardsText: e.target.value }))}
                  placeholder="e.g. 1st Place, 2nd Place, 3rd Place, Winner, Runner-Up"
                  className="input-dark mt-1 text-xs"
                />
              </div>
            </div>

            {/* Admin Custom Student Details Form Builder */}
            <div className="p-4 rounded-xl bg-obsidian border border-hairline space-y-3">
              <div>
                <p className="text-xs font-semibold text-white">Custom Student Registration Fields (Optional)</p>
                <p className="text-[11px] text-zinc-400">
                  Add event-specific fields students must fill while registering (e.g. GitHub URL, Paper Topic, T-Shirt Size). Leave empty if only standard profile details are needed.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={draftField.label}
                  onChange={(e) => setDraftField((p) => ({ ...p, label: e.target.value }))}
                  placeholder="Field Label (e.g. GitHub Link)"
                  className="input-dark text-xs"
                />
                <select
                  value={draftField.type}
                  onChange={(e) => setDraftField((p) => ({ ...p, type: e.target.value }))}
                  className="input-dark text-xs"
                >
                  <option value="text">Short Text</option>
                  <option value="textarea">Long Text / Abstract</option>
                  <option value="url">URL / Link</option>
                  <option value="number">Number</option>
                  <option value="select">Dropdown Select</option>
                </select>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 shrink-0">
                    <input
                      type="checkbox"
                      checked={draftField.required}
                      onChange={(e) => setDraftField((p) => ({ ...p, required: e.target.checked }))}
                    />
                    Required
                  </label>
                  <button type="button" onClick={addCustomField} className="btn-secondary !py-1.5 !px-3 text-xs w-full">
                    + Add Field
                  </button>
                </div>
              </div>

              {draftField.type === 'select' && (
                <input
                  value={draftField.optionsText}
                  onChange={(e) => setDraftField((p) => ({ ...p, optionsText: e.target.value }))}
                  placeholder="Dropdown options (comma-separated, e.g. S, M, L, XL)"
                  className="input-dark text-xs"
                />
              )}

              {customFields.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {customFields.map((cf) => (
                    <div key={cf.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-elevated border border-hairline text-xs">
                      <span className="text-zinc-200">
                        <strong>{cf.label}</strong>{' '}
                        <span className="text-zinc-400">({cf.type}{cf.required ? ', required' : ', optional'})</span>
                        {cf.options?.length > 0 && <span className="text-indigo-300"> [{cf.options.join(', ')}]</span>}
                      </span>
                      <button type="button" onClick={() => removeCustomField(cf.id)} className="text-rose-400 hover:text-rose-300">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={eventForm.hackathonMode}
                onChange={(e) => setEventForm((p) => ({ ...p, hackathonMode: e.target.checked }))}
              />
              Enable Hackathon Mode (adds built-in Project Title & GitHub/PPT Submission Link)
            </label>

            <textarea rows={2} value={eventForm.description} onChange={(e) => setEventForm((p) => ({ ...p, description: e.target.value }))} placeholder="Event overview..." className="input-dark" />
            <textarea rows={2} value={eventForm.rules} onChange={(e) => setEventForm((p) => ({ ...p, rules: e.target.value }))} placeholder="Competition rules..." className="input-dark" />

            <button type="submit" className="btn-primary text-xs">Create Sub-Event</button>
          </form>
        </div>
      )}

      {tab === 'operations' && <CoordinatorDashboard />}

      {tab === 'certificates' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <select
              value={certEventId}
              onChange={(e) => setCertEventId(e.target.value)}
              className="input-dark !w-auto text-sm"
            >
              {subEvents.length === 0 && <option value="">Create a sub-event first</option>}
              {subEvents.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.name}</option>
              ))}
            </select>

            {subEvents.find((e) => e.id === certEventId) && (
              <button
                onClick={() => togglePublishCertificates(subEvents.find((e) => e.id === certEventId))}
                className={
                  subEvents.find((e) => e.id === certEventId).certificatesPublished
                    ? 'btn-danger text-xs'
                    : 'btn-success text-xs'
                }
              >
                {subEvents.find((e) => e.id === certEventId).certificatesPublished
                  ? 'Unpublish Certificates'
                  : 'Publish Certificates to Present Students'}
              </button>
            )}
          </div>

          {certEventId && (
            <CertificateDesigner
              subEventId={certEventId}
              eventName={subEvents.find((e) => e.id === certEventId)?.name || ''}
            />
          )}
        </div>
      )}

      {tab === 'roles' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Faculty / Volunteer / Admin Credentials */}
            <form onSubmit={handleCreateStaffAccount} className="card p-5 space-y-3">
              <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-400" /> Create Faculty / Volunteer Login
              </h3>
              <input
                required
                value={staffAccountForm.fullName}
                onChange={(e) => setStaffAccountForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="Full Name (e.g. Prof. S. Rao)"
                className="input-dark text-xs"
              />
              <input
                required
                type="email"
                value={staffAccountForm.email}
                onChange={(e) => setStaffAccountForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="Login Email ID"
                className="input-dark text-xs"
              />
              <input
                required
                type="text"
                minLength={6}
                value={staffAccountForm.password}
                onChange={(e) => setStaffAccountForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Set Password (min 6 chars)"
                className="input-dark text-xs font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={staffAccountForm.role}
                  onChange={(e) => setStaffAccountForm((p) => ({ ...p, role: e.target.value }))}
                  className="input-dark text-xs"
                >
                  <option value="faculty">Faculty Coordinator</option>
                  <option value="volunteer">Student Volunteer</option>
                  <option value="admin">Admin</option>
                </select>
                <input
                  value={staffAccountForm.department}
                  onChange={(e) => setStaffAccountForm((p) => ({ ...p, department: e.target.value }))}
                  placeholder="Department"
                  className="input-dark text-xs"
                />
              </div>
              {staffAccountForm.role !== 'admin' && (
                <select
                  value={staffAccountForm.subEventId}
                  onChange={(e) => setStaffAccountForm((p) => ({ ...p, subEventId: e.target.value }))}
                  className="input-dark text-xs"
                >
                  <option value="">Optional: Assign to Sub-Event now</option>
                  {subEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.name}</option>
                  ))}
                </select>
              )}
              <button type="submit" className="btn-primary w-full text-xs">Create Login Account</button>
            </form>

            {/* Assign Existing Staff to Event */}
            <form onSubmit={handleAssignEventStaff} className="card p-5 space-y-3">
              <h3 className="font-display font-semibold text-white text-sm">Assign Existing Staff to Sub-Event</h3>
              <select
                required
                value={staffForm.subEventId}
                onChange={(e) => setStaffForm((p) => ({ ...p, subEventId: e.target.value }))}
                className="input-dark text-xs"
              >
                <option value="">Select Sub-Event</option>
                {subEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.name}</option>
                ))}
              </select>
              <input
                required
                type="email"
                value={staffForm.email}
                onChange={(e) => setStaffForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="Faculty or Volunteer email"
                className="input-dark text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select value={staffForm.staffType} onChange={(e) => setStaffForm((p) => ({ ...p, staffType: e.target.value }))} className="input-dark text-xs">
                  <option value="faculty">Faculty Coordinator</option>
                  <option value="volunteer">Volunteer (Check-In)</option>
                </select>
                <select value={staffForm.action} onChange={(e) => setStaffForm((p) => ({ ...p, action: e.target.value }))} className="input-dark text-xs">
                  <option value="add">Assign</option>
                  <option value="remove">Remove</option>
                </select>
              </div>
              <button type="submit" className="btn-primary w-full text-xs">Save Event Staff</button>
            </form>

            {/* Broadcast */}
            <form onSubmit={handleBroadcast} className="card p-5 space-y-3">
              <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-indigo-400" /> Fest-Wide Broadcast Banner
              </h3>
              <textarea
                rows={4}
                required
                value={broadcastMsg}
                onChange={(e) => setBroadcastMsg(e.target.value)}
                placeholder="e.g. Inauguration starts at 10:00 AM in the Main Auditorium."
                className="input-dark text-xs"
              />
              <button type="submit" className="btn-primary w-full text-xs">Publish Announcement</button>
            </form>
          </div>

          {/* User Accounts Directory & Admin Password Reset */}
          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-400" /> User Accounts & Password Reset ({filteredUsers.length})
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Firebase Auth securely hashes passwords so existing passwords are never readable—use <strong>Set Password</strong> to reset any student or staff password instantly.
                </p>
              </div>
              <div className="flex gap-1.5">
                {['all', 'student', 'faculty', 'volunteer', 'admin'].map((r) => (
                  <button
                    key={r}
                    onClick={() => setUserFilterRole(r)}
                    className={userFilterRole === r ? 'btn-primary !py-1 !px-2.5 text-[11px] capitalize' : 'btn-secondary !py-1 !px-2.5 text-[11px] capitalize'}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-zinc-400 border-b border-hairline">
                  <tr>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Login Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Roll / Dept</th>
                    <th className="py-2 text-right">Password Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-zinc-500">
                        No accounts found for this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-2.5 pr-3 font-medium text-white">{u.fullName || '—'}</td>
                        <td className="py-2.5 pr-3 font-mono text-zinc-300">{u.email}</td>
                        <td className="py-2.5 pr-3">
                          <span className="px-2 py-0.5 rounded-full bg-elevated border border-hairline capitalize text-[11px]">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-zinc-400">
                          {u.rollNumber || u.department || '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          {resetTargetUid === u.uid ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="text"
                                value={resetNewPwd}
                                onChange={(e) => setResetNewPwd(e.target.value)}
                                placeholder="New password (6+)"
                                className="input-dark !py-1 !px-2 !w-36 text-xs font-mono"
                              />
                              <button onClick={() => handleResetPassword(u.uid)} className="btn-success !py-1 !px-2 text-[11px]">
                                Save
                              </button>
                              <button onClick={() => { setResetTargetUid(''); setResetNewPwd(''); }} className="btn-secondary !py-1 !px-2 text-[11px]">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => { setResetTargetUid(u.uid); setResetNewPwd(''); }}
                              className="btn-secondary !py-1 !px-2.5 text-[11px]"
                            >
                              <KeyRound className="w-3 h-3" /> Set Password
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="card p-5 space-y-3">
          <h3 className="font-display font-semibold text-white text-sm">Coordinator Schedule & Status Audit Log</h3>
          {changeLogs.length === 0 ? (
            <p className="text-xs text-zinc-500">No schedule or venue edits logged yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {changeLogs.map((log) => (
                <div key={log.id} className="p-3 rounded-lg bg-obsidian border border-hairline">
                  <div className="flex justify-between text-zinc-400">
                    <span><strong className="text-white">{log.subEventName}</strong> — edited by {log.changedByName}</span>
                    <span className="font-mono text-[11px]">{new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                  <div className="mt-1.5 text-zinc-300 space-y-0.5">
                    {Object.entries(log.changes || {}).map(([field, diff]) => (
                      <p key={field}>
                        <span className="text-indigo-300">{field}:</span> {diff.from || '(empty)'} → <strong>{diff.to}</strong>
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
