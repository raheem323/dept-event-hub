import React, { useEffect, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import {
  Archive,
  Award,
  BarChart3,
  Copy,
  Cpu,
  Edit3,
  Eraser,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  Megaphone,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Shield,
  Ticket,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { apiDownload, apiOpenHtml, apiRequest } from '../lib/api';
import { uploadToCloudinary } from '../lib/cloudinary';
import CertificateDesigner from '../components/CertificateDesigner';
import ConfirmModal from '../components/ConfirmModal';
import HackathonWorkspaceModal from '../components/HackathonWorkspaceModal';
import StatusBadge from '../components/StatusBadge';
import CoordinatorDashboard from './CoordinatorDashboard';

const DEFAULT_AWARDS = '1st Place, 2nd Place, 3rd Place, Winner, Runner-Up';
const DEFAULT_RUBRIC_TEXT = 'Creativity / Innovation:30, Technical / Execution:40, Presentation:30';

const EMPTY_FEST_FORM = {
  name: '',
  description: '',
  dateRange: '',
  comboPassEnabled: false,
  comboPassName: 'All-in-One Fest Combo Pass',
  comboPassFee: 200,
  comboPassMaxEvents: 3,
  comboPassUpiId: '',
  comboPassQrUrl: '',
};

const EMPTY_EVENT_FORM = {
  festId: '',
  name: '',
  eventMode: 'hackathon',
  category: 'Technical',
  description: '',
  rules: '',
  eligibility: '',
  prizesInfo: '',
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
  facultyContactName: '',
  facultyContactPhone: '',
  facultyContactEmail: '',
  studentContactName: '',
  studentContactPhone: '',
  hasRounds: false,
  roundsText: 'Round 1, Finalist',
  winnerAwardsText: DEFAULT_AWARDS,
  rubricText: DEFAULT_RUBRIC_TEXT,
};

function parseRubricText(text) {
  return (text || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, maxRaw] = part.split(':');
      return { name: (name || '').trim(), maxScore: Number(maxRaw || 25) || 25 };
    })
    .filter((item) => item.name);
}

function formatRubricText(criteria) {
  if (!Array.isArray(criteria) || criteria.length === 0) return DEFAULT_RUBRIC_TEXT;
  return criteria.map((c) => `${c.name}:${c.maxScore}`).join(', ');
}

export default function AdminDashboard() {
  const [tab, setTab] = useState('command');
  const [fests, setFests] = useState([]);
  const [subEvents, setSubEvents] = useState([]);
  const [changeLogs, setChangeLogs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [userAccounts, setUserAccounts] = useState([]);
  const [userFilterRole, setUserFilterRole] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [resetTargetUid, setResetTargetUid] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');

  // Admin Full Event Inspector Modal
  const [inspectorModal, setInspectorModal] = useState({ open: false, loading: false, data: null });
  const [hackathonWorkspaceEvent, setHackathonWorkspaceEvent] = useState(null);
  const [eventModeFilter, setEventModeFilter] = useState('all'); // all | hackathon | normal
  const [credModal, setCredModal] = useState(null); // { title, fullName, email, password, role }

  // Edit User Modal state
  const [editingUser, setEditingUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({
    fullName: '',
    phone: '',
    department: '',
    rollNumber: '',
    role: 'faculty',
  });

  // Delete / Clear-Data confirmation modal
  const [confirmAction, setConfirmAction] = useState({
    open: false,
    type: '', // 'delete_event' | 'delete_fest' | 'delete_user' | 'clear_event_data' | 'clear_fest_data'
    id: '',
    label: '',
  });
  const [busy, setBusy] = useState(false);

  // Parent Fest form (Create & Edit)
  const [editingFestId, setEditingFestId] = useState('');
  const [festForm, setFestForm] = useState(EMPTY_FEST_FORM);

  // Sub-Event form (Create & Edit)
  const [editingEventId, setEditingEventId] = useState('');
  const [eventForm, setEventForm] = useState(EMPTY_EVENT_FORM);

  // Dynamic Custom Registration Fields Builder
  const [customFields, setCustomFields] = useState([]);
  const [draftField, setDraftField] = useState({
    label: '',
    type: 'text',
    optionsText: '',
    placeholder: '',
    required: true,
  });

  // Staff Account Creation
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
      if (list.length > 0) {
        setEventForm((p) => (p.festId ? p : { ...p, festId: list[0].id }));
      }
    });
    const u2 = onSnapshot(collection(db, 'subEvents'), (s) => {
      const list = s.docs.map((d) => ({ id: d.id, ...d.data() }));
      setSubEvents(list);
      if (list.length > 0) {
        setCertEventId((prev) => prev || list[0].id);
        setStaffForm((p) => (p.subEventId ? p : { ...p, subEventId: list[0].id }));
      }
    });
    const u3 = onSnapshot(collection(db, 'changeLogs'), (s) =>
      setChangeLogs(
        s.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      )
    );
    refreshAnalytics();
    loadUsers();
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  function refreshAnalytics() {
    apiRequest('/api/admin/analytics').then(setAnalytics).catch(() => {});
  }

  async function loadUsers() {
    try {
      const res = await apiRequest('/api/admin/users');
      setUserAccounts(res.users || []);
    } catch {
      // ignore if backend not running yet
    }
  }

  async function openEventInspector(eventId) {
    setInspectorModal({ open: true, loading: true, data: null });
    try {
      const res = await apiRequest(`/api/admin/event-details/${eventId}`);
      setInspectorModal({ open: true, loading: false, data: res });
    } catch (err) {
      setInspectorModal({ open: false, loading: false, data: null });
      setNotice(err.message);
    }
  }

  function addCustomField() {
    const label = draftField.label.trim();
    if (!label) return;
    const options =
      draftField.type === 'select'
        ? draftField.optionsText.split(',').map((s) => s.trim()).filter(Boolean)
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

  // FEST CREATE / EDIT / HIDE / ARCHIVE
  async function handleSaveFest(e) {
    e.preventDefault();
    const festPayload = {
      name: festForm.name.trim(),
      description: festForm.description.trim(),
      dateRange: festForm.dateRange.trim(),
      comboPassEnabled: Boolean(festForm.comboPassEnabled),
      comboPassName: festForm.comboPassName.trim() || 'Fest Combo Pass',
      comboPassFee: Number(festForm.comboPassFee || 0),
      comboPassMaxEvents: Number(festForm.comboPassMaxEvents || 3),
      comboPassUpiId: festForm.comboPassUpiId.trim(),
      comboPassQrUrl: festForm.comboPassQrUrl,
      updatedAt: new Date().toISOString(),
    };
    if (editingFestId) {
      await updateDoc(doc(db, 'fests', editingFestId), festPayload);
      setNotice(`Updated fest "${festPayload.name}".`);
      setEditingFestId('');
    } else {
      await addDoc(collection(db, 'fests'), {
        ...festPayload,
        status: 'Active',
        isVisible: true,
        createdAt: new Date().toISOString(),
      });
      setNotice('Parent Fest created.');
    }
    setFestForm(EMPTY_FEST_FORM);
  }

  function startEditFest(f) {
    setEditingFestId(f.id);
    setFestForm({
      name: f.name || '',
      description: f.description || '',
      dateRange: f.dateRange || '',
      comboPassEnabled: Boolean(f.comboPassEnabled),
      comboPassName: f.comboPassName || 'All-in-One Fest Combo Pass',
      comboPassFee: f.comboPassFee ?? 200,
      comboPassMaxEvents: f.comboPassMaxEvents ?? 3,
      comboPassUpiId: f.comboPassUpiId || '',
      comboPassQrUrl: f.comboPassQrUrl || '',
    });
  }

  async function toggleFestVisibility(f) {
    const nextVis = f.isVisible === false;
    await updateDoc(doc(db, 'fests', f.id), {
      isVisible: nextVis,
      updatedAt: new Date().toISOString(),
    });
    setNotice(
      nextVis
        ? `Fest "${f.name}" is now VISIBLE to students.`
        : `Fest "${f.name}" is now HIDDEN from students (templates & data preserved).`
    );
  }

  async function toggleFestArchive(f) {
    const nextStatus = f.status === 'Active' ? 'Archived' : 'Active';
    await updateDoc(doc(db, 'fests', f.id), {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    setNotice(`Fest "${f.name}" is now ${nextStatus}.`);
  }

  // SUB-EVENT CREATE / EDIT / HIDE / CLOSE REG
  function startEditEvent(ev) {
    setEditingEventId(ev.id);
    setEventForm({
      festId: ev.festId || fests[0]?.id || '',
      name: ev.name || '',
      eventMode: ev.eventMode || 'normal',
      category: ev.category || 'Technical',
      description: ev.description || '',
      rules: ev.rules || '',
      eligibility: ev.eligibility || '',
      prizesInfo: ev.prizesInfo || '',
      scope: ev.scope || 'Inter-College',
      participationType: ev.participationType || 'Solo',
      minTeamSize: ev.minTeamSize || 2,
      maxTeamSize: ev.maxTeamSize || 4,
      hackathonMode: Boolean(ev.hackathonMode || ev.isHackathonMode),
      feeType: ev.feeType || 'Free',
      feeAmount: ev.feeAmount || 0,
      phonePeNumber: ev.phonePeNumber || '',
      phonePeQrUrl: ev.phonePeQrUrl || '',
      maxParticipants: ev.maxParticipants ?? ev.maxSeats ?? 100,
      startTime: ev.startTime || '',
      eventDate: ev.eventDate || '',
      venue: ev.venue || '',
      facultyContactName: ev.facultyContactName || ev.coordinatorName || '',
      facultyContactPhone: ev.facultyContactPhone || ev.coordinatorPhone || '',
      facultyContactEmail: ev.facultyContactEmail || '',
      studentContactName: ev.studentContactName || '',
      studentContactPhone: ev.studentContactPhone || '',
      hasRounds: Boolean(ev.hasRounds),
      roundsText: Array.isArray(ev.rounds) && ev.rounds.length ? ev.rounds.join(', ') : 'Round 1, Finalist',
      winnerAwardsText:
        Array.isArray(ev.winnerAwards) && ev.winnerAwards.length ? ev.winnerAwards.join(', ') : DEFAULT_AWARDS,
      rubricText: formatRubricText(ev.rubricCriteria),
    });
    setCustomFields(Array.isArray(ev.customFields) ? ev.customFields : []);
    setTab('events');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEditEvent() {
    setEditingEventId('');
    setEventForm({ ...EMPTY_EVENT_FORM, festId: fests[0]?.id || '' });
    setCustomFields([]);
  }

  async function handleSaveSubEvent(e) {
    e.preventDefault();
    const rounds = eventForm.hasRounds
      ? eventForm.roundsText.split(',').map((r) => r.trim()).filter(Boolean)
      : [];
    const winnerAwards = eventForm.winnerAwardsText.split(',').map((a) => a.trim()).filter(Boolean);
    const rubricCriteria = parseRubricText(eventForm.rubricText);

    const payload = {
      festId: eventForm.festId,
      name: eventForm.name.trim(),
      eventMode: eventForm.eventMode || 'normal',
      category: eventForm.category.trim() || (eventForm.eventMode === 'hackathon' ? 'Hackathon' : 'Technical'),
      description: eventForm.description.trim(),
      rules: eventForm.rules.trim(),
      eligibility: eventForm.eligibility.trim(),
      prizesInfo: eventForm.prizesInfo.trim(),
      scope: eventForm.scope,
      participationType: eventForm.participationType,
      minTeamSize: Number(eventForm.minTeamSize || 2),
      maxTeamSize: Number(eventForm.maxTeamSize || 4),
      hackathonMode: Boolean(eventForm.hackathonMode),
      isHackathonMode: Boolean(eventForm.hackathonMode),
      feeType: eventForm.feeType,
      feeAmount: Number(eventForm.feeAmount || 0),
      phonePeNumber: eventForm.phonePeNumber.trim(),
      phonePeQrUrl: eventForm.phonePeQrUrl,
      maxParticipants: Number(eventForm.maxParticipants || 0),
      maxSeats: Number(eventForm.maxParticipants || 0),
      startTime: eventForm.startTime.trim(),
      eventDate: eventForm.eventDate.trim(),
      venue: eventForm.venue.trim(),
      coordinatorName: eventForm.facultyContactName.trim(),
      coordinatorPhone: eventForm.facultyContactPhone.trim(),
      facultyContactName: eventForm.facultyContactName.trim(),
      facultyContactPhone: eventForm.facultyContactPhone.trim(),
      facultyContactEmail: eventForm.facultyContactEmail.trim(),
      studentContactName: eventForm.studentContactName.trim(),
      studentContactPhone: eventForm.studentContactPhone.trim(),
      hasRounds: eventForm.hasRounds && rounds.length > 0,
      rounds,
      winnerAwards: winnerAwards.length > 0 ? winnerAwards : ['1st Place', '2nd Place', '3rd Place'],
      rubricCriteria,
      customFields,
      updatedAt: new Date().toISOString(),
    };

    if (editingEventId) {
      await updateDoc(doc(db, 'subEvents', editingEventId), payload);
      setNotice(`Saved changes to "${payload.name}".`);
      cancelEditEvent();
    } else {
      await addDoc(collection(db, 'subEvents'), {
        ...payload,
        isVisible: true,
        coordinatorIds: [],
        volunteerIds: [],
        liveStatus: 'Not Started',
        liveNotice: '',
        registrationClosed: false,
        certificatesPublished: false,
        createdAt: new Date().toISOString(),
      });
      setNotice(`Sub-event "${payload.name}" created with full rules & details.`);
      setEventForm({ ...EMPTY_EVENT_FORM, festId: eventForm.festId });
      setCustomFields([]);
    }
  }

  async function toggleEventVisibility(ev) {
    const nextVis = ev.isVisible === false;
    await updateDoc(doc(db, 'subEvents', ev.id), {
      isVisible: nextVis,
      updatedAt: new Date().toISOString(),
    });
    setNotice(
      nextVis
        ? `"${ev.name}" is now VISIBLE to students.`
        : `"${ev.name}" is now HIDDEN from students (templates & settings preserved).`
    );
  }

  async function toggleRegistrationClosed(ev) {
    await updateDoc(doc(db, 'subEvents', ev.id), {
      registrationClosed: !ev.registrationClosed,
      updatedAt: new Date().toISOString(),
    });
    setNotice(
      !ev.registrationClosed
        ? `Registrations closed for "${ev.name}".`
        : `Registrations reopened for "${ev.name}".`
    );
  }

  async function handleConfirmAction() {
    setBusy(true);
    try {
      if (confirmAction.type === 'delete_event') {
        await apiRequest(`/api/admin/sub-events/${confirmAction.id}`, { method: 'DELETE' });
        setNotice(`Deleted sub-event "${confirmAction.label}".`);
        if (editingEventId === confirmAction.id) cancelEditEvent();
      } else if (confirmAction.type === 'delete_fest') {
        await apiRequest(`/api/admin/fests/${confirmAction.id}`, { method: 'DELETE' });
        setNotice(`Deleted fest "${confirmAction.label}" and its sub-events.`);
      } else if (confirmAction.type === 'clear_event_data') {
        const res = await apiRequest(`/api/admin/sub-events/${confirmAction.id}/clear-data`, { method: 'DELETE' });
        setNotice(
          `Cleared ${res.deletedRegistrations} registrations, ${res.deletedTeams} teams & ${res.deletedUtrs} UTRs for "${confirmAction.label}". Event settings & certificate templates were kept intact.`
        );
        refreshAnalytics();
      } else if (confirmAction.type === 'clear_fest_data') {
        const res = await apiRequest(`/api/admin/fests/${confirmAction.id}/clear-data`, { method: 'DELETE' });
        setNotice(
          `Cleared ${res.deletedRegistrations} registrations across "${confirmAction.label}". Fest, sub-events & certificate templates were kept intact.`
        );
        refreshAnalytics();
      } else if (confirmAction.type === 'delete_user') {
        await apiRequest(`/api/admin/users/${confirmAction.id}`, { method: 'DELETE' });
        setNotice(`Deleted account "${confirmAction.label}".`);
        loadUsers();
      }
      setConfirmAction({ open: false, type: '', id: '', label: '' });
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadQr(e, target = 'event') {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadToCloudinary(file);
      if (target === 'combo') {
        setFestForm((p) => ({ ...p, comboPassQrUrl: url }));
        setNotice('Combo Pass QR uploaded.');
      } else {
        setEventForm((p) => ({ ...p, phonePeQrUrl: url }));
        setNotice('Department PhonePe QR uploaded.');
      }
    } catch (err) {
      setNotice(err.message);
    }
  }

  // STAFF / USER ACCOUNT CONTROLS
  async function handleCreateStaffAccount(e) {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/admin/create-staff', {
        method: 'POST',
        body: staffAccountForm,
      });
      setNotice(`Created ${res.role} account for ${res.fullName} (${res.email}).`);
      setCredModal({ title: 'Coordinator Account Created', fullName: res.fullName, email: res.email, password: staffAccountForm.password, role: res.role });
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

  function openEditUser(u) {
    setEditingUser(u);
    setEditUserForm({
      fullName: u.fullName || '',
      phone: u.phone || '',
      department: u.department || '',
      rollNumber: u.rollNumber || '',
      role: u.role || 'student',
    });
  }

  async function handleSaveUserEdit(e) {
    e.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/users/${editingUser.uid}`, {
        method: 'PUT',
        body: editUserForm,
      });
      setNotice(`Updated profile info for ${editUserForm.fullName || editingUser.email}.`);
      setEditingUser(null);
      loadUsers();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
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
      setCredModal({ title: 'New Password Set', fullName: '', email: res.email, password: resetNewPwd, role: 'staff' });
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
    setNotice('Fest-wide broadcast published.');
    setBroadcastMsg('');
  }

  async function togglePublishCertificates(ev) {
    await updateDoc(doc(db, 'subEvents', ev.id), {
      certificatesPublished: !ev.certificatesPublished,
    });
    setNotice(
      !ev.certificatesPublished
        ? `Certificates published for ${ev.name}!`
        : `Certificates unpublished for ${ev.name}.`
    );
  }

  const filteredUsers = userAccounts.filter((u) => {
    if (userFilterRole !== 'all' && u.role !== userFilterRole) return false;
    if (!userSearch.trim()) return true;
    const q = userSearch.toLowerCase();
    return (
      (u.fullName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.phone || '').toLowerCase().includes(q) ||
      (u.rollNumber || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q)
    );
  });

  const confirmModalCopy = {
    delete_event: {
      title: `Delete Sub-Event "${confirmAction.label}"?`,
      desc: 'This permanently deletes the sub-event setup. Use "Clear User Data" instead if you want to keep the event & certificate templates.',
      btn: 'Yes, Delete Event',
    },
    delete_fest: {
      title: `Delete Fest "${confirmAction.label}"?`,
      desc: 'This permanently deletes the fest and all its sub-events.',
      btn: 'Yes, Delete Fest',
    },
    clear_event_data: {
      title: `Clear Participant Data for "${confirmAction.label}"?`,
      desc: 'Deletes all student registrations, teams, and UTR records for this event. Your event rules, custom fields, and Canva certificate templates stay 100% intact for reuse.',
      btn: 'Yes, Clear User Data Only',
    },
    clear_fest_data: {
      title: `Clear All Participant Data for "${confirmAction.label}"?`,
      desc: 'Deletes all student registrations, teams, and UTR records across this fest. Your Fest, Sub-Events, and Certificate Templates stay 100% intact for reuse.',
      btn: 'Yes, Clear Fest User Data',
    },
    delete_user: {
      title: `Delete Account "${confirmAction.label}"?`,
      desc: 'This removes the account from Firebase Auth and Firestore permanently.',
      btn: 'Yes, Delete Account',
    },
  }[confirmAction.type] || { title: 'Confirm Action', desc: '', btn: 'Confirm' };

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
          Event Desk (UTR / Check-In / Scoring)
        </button>
        <button onClick={() => setTab('certificates')} className={tab === 'certificates' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <Award className="w-3.5 h-3.5" /> Certificate Designer
        </button>
        <button onClick={() => setTab('roles')} className={tab === 'roles' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <Shield className="w-3.5 h-3.5" /> Accounts, Faculty & Broadcasts
        </button>
        <button onClick={() => setTab('logs')} className={tab === 'logs' ? 'btn-primary text-xs' : 'btn-secondary text-xs'}>
          <History className="w-3.5 h-3.5" /> Change Log
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-indigo-200 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-zinc-400 hover:text-white"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* TAB: COMMAND DASHBOARD */}
      {tab === 'command' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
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
              <p className="text-xs text-zinc-400">E-Certs Downloaded</p>
              <p className="font-display font-bold text-2xl text-indigo-300 mt-1">
                {analytics?.certsDownloadedCount ?? 0}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                out of {analytics?.checkedInCount ?? 0} Present
              </p>
            </div>
            <div className="card p-5">
              <p className="text-xs text-zinc-400">Verified Revenue</p>
              <p className="font-display font-bold text-2xl text-emerald-300 mt-1">
                ₹{analytics?.revenue?.totalConfirmed ?? 0}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                UPI: ₹{analytics?.revenue?.verifiedUpi ?? 0} • Cash: ₹{analytics?.revenue?.onSpotCash ?? 0}
              </p>
            </div>
            <div className="card p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs text-zinc-400">Pending UPI</p>
                <p className="font-display font-bold text-2xl text-amber-400 mt-1">
                  ₹{analytics?.revenue?.pendingUpi ?? 0}
                </p>
              </div>
              <div className="flex flex-col gap-1 mt-2">
                <button
                  onClick={() => apiDownload('/api/exports/registrations', 'All_Fest_Registrations.xlsx')}
                  className="text-[11px] text-left text-indigo-400 hover:underline"
                >
                  Master Excel Export →
                </button>
                <button
                  onClick={() => apiOpenHtml('/api/exports/print-winners-sheet')}
                  className="text-[11px] text-left text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                  <Printer className="w-3 h-3" /> Print Stage Winners Pack
                </button>
              </div>
            </div>
          </div>

          {/* All Events Inspector Table in Command Dashboard */}
          <div className="card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-semibold text-sm text-white">
                All Events Overview ({subEvents.length})
              </h3>
              <button
                onClick={() => apiOpenHtml('/api/exports/print-winners-sheet')}
                className="btn-secondary !py-1.5 !px-3 text-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Print Valedictory Winner Sheet
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-zinc-400 border-b border-hairline">
                  <tr>
                    <th className="py-2 pr-3">Event Name</th>
                    <th className="py-2 pr-3">Schedule & Venue</th>
                    <th className="py-2 pr-3">Fee & Type</th>
                    <th className="py-2 pr-3">Visibility</th>
                    <th className="py-2 pr-3">Live Status</th>
                    <th className="py-2 text-right">Inspect & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {subEvents.filter((ev) => eventModeFilter === 'all' || (eventModeFilter === 'hackathon' ? ev.eventMode === 'hackathon' : ev.eventMode !== 'hackathon')).map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-white">{ev.name}</p>
                        <p className="text-[11px] text-zinc-500">{ev.category || 'Event'} • {ev.facultyContactName || ev.coordinatorName || 'No faculty set'}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-300">
                        {ev.eventDate || 'TBA'} • {ev.startTime || 'TBA'}
                        <p className="text-[11px] text-zinc-500">{ev.venue || 'TBA'}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-300">
                        {ev.feeType === 'Paid' ? `₹${ev.feeAmount}` : 'Free'} • {ev.participationType}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] border ${
                          ev.isVisible === false
                            ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                            : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {ev.isVisible === false ? 'Hidden' : 'Visible'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3"><StatusBadge status={ev.liveStatus || 'Not Started'} /></td>
                      <td className="py-2.5 text-right space-x-1.5">
                        <button onClick={() => openEventInspector(ev.id)} className="btn-primary !py-1 !px-2.5 text-[11px]">
                          <Eye className="w-3 h-3" /> Full Details
                        </button>
                        <button onClick={() => toggleEventVisibility(ev)} className="btn-secondary !py-1 !px-2 text-[11px]">
                          {ev.isVisible === false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {ev.isVisible === false ? 'Show' : 'Hide'}
                        </button>
                        <button onClick={() => startEditEvent(ev)} className="btn-secondary !py-1 !px-2 text-[11px]">
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                  {subEvents.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-500">
                        No events created yet. Switch to Fests & Sub-Events to create one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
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

      {/* TAB: FESTS & SUB-EVENTS */}
      {tab === 'events' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: Parent Fest + Combo Pass + Manage Fests */}
            <div className="space-y-4">
              <form onSubmit={handleSaveFest} className="card p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-semibold text-white text-sm">
                    {editingFestId ? 'Edit Parent Fest' : '1. Create Parent Fest / Hackathon'}
                  </h3>
                  {editingFestId && (
                    <button type="button" onClick={() => { setEditingFestId(''); setFestForm(EMPTY_FEST_FORM); }} className="text-xs text-zinc-400 hover:text-white">
                      Cancel
                    </button>
                  )}
                </div>
                <input required value={festForm.name} onChange={(e) => setFestForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Neural Tornado 2026" className="input-dark text-xs" />
                <input value={festForm.dateRange} onChange={(e) => setFestForm((p) => ({ ...p, dateRange: e.target.value }))} placeholder="Dates (e.g. 20–21 Jan 2027)" className="input-dark text-xs" />
                <textarea rows={2} value={festForm.description} onChange={(e) => setFestForm((p) => ({ ...p, description: e.target.value }))} placeholder="Short description of the fest" className="input-dark text-xs" />

                {/* Optional Combo Pass */}
                <div className="p-3 rounded-lg bg-obsidian border border-hairline space-y-2.5">
                  <label className="flex items-center gap-2 text-xs text-zinc-200 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={festForm.comboPassEnabled}
                      onChange={(e) => setFestForm((p) => ({ ...p, comboPassEnabled: e.target.checked }))}
                    />
                    <Ticket className="w-3.5 h-3.5 text-emerald-400" /> Enable Multi-Event Combo Pass
                  </label>
                  {festForm.comboPassEnabled && (
                    <div className="space-y-2 pt-1">
                      <input value={festForm.comboPassName} onChange={(e) => setFestForm((p) => ({ ...p, comboPassName: e.target.value }))} placeholder="Combo Pass Name" className="input-dark text-xs" />
                      <div className="grid grid-cols-2 gap-2">
                        <input type="number" value={festForm.comboPassFee} onChange={(e) => setFestForm((p) => ({ ...p, comboPassFee: e.target.value }))} placeholder="Combo Fee (₹)" className="input-dark text-xs" />
                        <input type="number" value={festForm.comboPassMaxEvents} onChange={(e) => setFestForm((p) => ({ ...p, comboPassMaxEvents: e.target.value }))} placeholder="Max Events" className="input-dark text-xs" />
                      </div>
                      <input value={festForm.comboPassUpiId} onChange={(e) => setFestForm((p) => ({ ...p, comboPassUpiId: e.target.value }))} placeholder="Combo UPI ID / PhonePe No" className="input-dark text-xs" />
                      <label className="btn-secondary cursor-pointer text-[11px] w-full justify-center">
                        <Upload className="w-3 h-3" /> {festForm.comboPassQrUrl ? 'Combo QR Uploaded ✓' : 'Upload Combo QR'}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadQr(e, 'combo')} />
                      </label>
                    </div>
                  )}
                </div>

                <button type="submit" className="btn-primary w-full text-xs">
                  {editingFestId ? 'Save Fest Changes' : 'Create Active Fest'}
                </button>
              </form>

              {/* Manage Existing Fests (Hide/Show, Clear Data, Archive, Delete) */}
              <div className="card p-5 space-y-3">
                <h3 className="font-display font-semibold text-white text-sm">Manage Fests ({fests.length})</h3>
                {fests.length === 0 ? (
                  <p className="text-xs text-zinc-500">No fests created yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {fests.map((f) => (
                      <div key={f.id} className="p-3 rounded-lg bg-obsidian border border-hairline space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-white">{f.name}</p>
                            <div className="flex gap-1.5 mt-0.5 text-[10px]">
                              <span className={f.status === 'Active' ? 'text-emerald-400' : 'text-zinc-500'}>
                                {f.status || 'Active'}
                              </span>
                              <span>•</span>
                              <span className={f.isVisible === false ? 'text-amber-400' : 'text-indigo-300'}>
                                {f.isVisible === false ? 'Hidden from Students' : 'Visible to Students'}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1 border-t border-hairline">
                          <button type="button" onClick={() => startEditFest(f)} className="btn-secondary !py-1 !px-2 text-[11px]">
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button type="button" onClick={() => toggleFestVisibility(f)} className="btn-secondary !py-1 !px-2 text-[11px]">
                            {f.isVisible === false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            {f.isVisible === false ? 'Show' : 'Hide'}
                          </button>
                          <button type="button" onClick={() => setConfirmAction({ open: true, type: 'clear_fest_data', id: f.id, label: f.name })} className="btn-secondary !py-1 !px-2 text-[11px] text-amber-300">
                            <Eraser className="w-3 h-3" /> Clear Data
                          </button>
                          <button type="button" onClick={() => toggleFestArchive(f)} className="btn-secondary !py-1 !px-2 text-[11px]">
                            {f.status === 'Active' ? <Archive className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                          </button>
                          <button type="button" onClick={() => setConfirmAction({ open: true, type: 'delete_fest', id: f.id, label: f.name })} className="btn-danger !py-1 !px-2 text-[11px] ml-auto">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Column 2-3: Create / Edit Sub-Event Form */}
            <form onSubmit={handleSaveSubEvent} className="card p-5 lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-white text-sm">
                  {editingEventId ? `Editing Sub-Event: ${eventForm.name}` : '2. Create Sub-Event (Rules, Contacts, Rubric, Forms & Rounds)'}
                </h3>
                {editingEventId && (
                  <button type="button" onClick={cancelEditEvent} className="btn-secondary !py-1 !px-2.5 text-xs">
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={eventForm.eventMode || 'hackathon'}
                  onChange={(e) => {
                    const m = e.target.value;
                    setEventForm((p) => ({
                      ...p,
                      eventMode: m,
                      participationType: m === 'hackathon' ? 'Team' : p.participationType,
                      category: m === 'hackathon' ? 'Hackathon' : p.category,
                    }));
                  }}
                  className="input-dark text-xs border-indigo-500/50"
                >
                  <option value="hackathon">Mode: Hackathon (4-Step Hub, Problems, Submissions &amp; Judge PIN)</option>
                  <option value="normal">Mode: Normal Event (Fest / Competition)</option>
                </select>
                <select required value={eventForm.festId} onChange={(e) => setEventForm((p) => ({ ...p, festId: e.target.value }))} className="input-dark text-xs">
                  <option value="">Select Parent Fest</option>
                  {fests.map((f) => (<option key={f.id} value={f.id}>{f.name}</option>))}
                </select>
                <input required value={eventForm.name} onChange={(e) => setEventForm((p) => ({ ...p, name: e.target.value }))} placeholder="Sub-Event Name (e.g. Photography, Hackathon)" className="input-dark text-xs" />
                <input value={eventForm.category} onChange={(e) => setEventForm((p) => ({ ...p, category: e.target.value }))} placeholder="Category (e.g. Technical, Photography)" className="input-dark text-xs" />
                <select value={eventForm.scope} onChange={(e) => setEventForm((p) => ({ ...p, scope: e.target.value }))} className="input-dark text-xs">
                  <option value="Inter-College">Inter-College (Open to External Colleges)</option>
                  <option value="Intra-College">Intra-College (Our College Only)</option>
                </select>
                <select value={eventForm.participationType} onChange={(e) => setEventForm((p) => ({ ...p, participationType: e.target.value }))} className="input-dark text-xs">
                  <option value="Solo">Solo Event</option>
                  <option value="Team">Team Event (Team Code Flow)</option>
                </select>
                <select value={eventForm.feeType} onChange={(e) => setEventForm((p) => ({ ...p, feeType: e.target.value }))} className="input-dark text-xs">
                  <option value="Free">Free Event</option>
                  <option value="Paid">Paid Event (Manual UPI UTR)</option>
                </select>

                {eventForm.participationType === 'Team' && (
                  <>
                    <input type="number" min={1} value={eventForm.minTeamSize} onChange={(e) => setEventForm((p) => ({ ...p, minTeamSize: e.target.value }))} placeholder="Min Team Size" className="input-dark text-xs" />
                    <input type="number" min={2} value={eventForm.maxTeamSize} onChange={(e) => setEventForm((p) => ({ ...p, maxTeamSize: e.target.value }))} placeholder="Max Team Size" className="input-dark text-xs" />
                  </>
                )}

                {eventForm.feeType === 'Paid' && (
                  <input type="number" value={eventForm.feeAmount} onChange={(e) => setEventForm((p) => ({ ...p, feeAmount: e.target.value }))} placeholder="Fee Amount (₹)" className="input-dark text-xs" />
                )}
                <input value={eventForm.startTime} onChange={(e) => setEventForm((p) => ({ ...p, startTime: e.target.value }))} placeholder="Start Time (e.g. 2:00 PM)" className="input-dark text-xs" />
                <input value={eventForm.venue} onChange={(e) => setEventForm((p) => ({ ...p, venue: e.target.value }))} placeholder="Venue / Lab / Hall" className="input-dark text-xs" />
                <input value={eventForm.eventDate} onChange={(e) => setEventForm((p) => ({ ...p, eventDate: e.target.value }))} placeholder="Date (e.g. 20 Jan 2027)" className="input-dark text-xs" />
                <input type="number" value={eventForm.maxParticipants} onChange={(e) => setEventForm((p) => ({ ...p, maxParticipants: e.target.value }))} placeholder="Max Capacity (0 = unlimited)" className="input-dark text-xs" />
              </div>

              {/* Complete Event Info & Rules */}
              <div className="p-4 rounded-xl bg-obsidian border border-indigo-500/30 space-y-3">
                <p className="text-xs font-semibold text-indigo-300">
                  Complete Event Information & Rules (Shown to Students Before Registration)
                </p>
                <textarea rows={3} required value={eventForm.description} onChange={(e) => setEventForm((p) => ({ ...p, description: e.target.value }))} placeholder="Full Event Overview..." className="input-dark text-xs" />
                <textarea rows={4} value={eventForm.rules} onChange={(e) => setEventForm((p) => ({ ...p, rules: e.target.value }))} placeholder={"Rules & Regulations (one per line):\n- Bring your own DSLR or smartphone\n- No AI-generated edits"} className="input-dark text-xs" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea rows={2} value={eventForm.eligibility} onChange={(e) => setEventForm((p) => ({ ...p, eligibility: e.target.value }))} placeholder="Eligibility & What to Bring" className="input-dark text-xs" />
                  <textarea rows={2} value={eventForm.prizesInfo} onChange={(e) => setEventForm((p) => ({ ...p, prizesInfo: e.target.value }))} placeholder="Prizes & Awards Details" className="input-dark text-xs" />
                </div>
              </div>

              {/* Coordinator Contacts */}
              <div className="p-4 rounded-xl bg-obsidian border border-hairline space-y-2.5">
                <p className="text-xs font-semibold text-white">Event Coordinator Contact Details</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input value={eventForm.facultyContactName} onChange={(e) => setEventForm((p) => ({ ...p, facultyContactName: e.target.value }))} placeholder="Faculty Coordinator Name" className="input-dark text-xs" />
                  <input value={eventForm.facultyContactPhone} onChange={(e) => setEventForm((p) => ({ ...p, facultyContactPhone: e.target.value }))} placeholder="Faculty Phone" className="input-dark text-xs" />
                  <input value={eventForm.facultyContactEmail} onChange={(e) => setEventForm((p) => ({ ...p, facultyContactEmail: e.target.value }))} placeholder="Faculty Email (optional)" className="input-dark text-xs" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input value={eventForm.studentContactName} onChange={(e) => setEventForm((p) => ({ ...p, studentContactName: e.target.value }))} placeholder="Student Coordinator Name (optional)" className="input-dark text-xs" />
                  <input value={eventForm.studentContactPhone} onChange={(e) => setEventForm((p) => ({ ...p, studentContactPhone: e.target.value }))} placeholder="Student Coordinator Phone (optional)" className="input-dark text-xs" />
                </div>
              </div>

              {eventForm.feeType === 'Paid' && (
                <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-obsidian border border-hairline">
                  <input value={eventForm.phonePeNumber} onChange={(e) => setEventForm((p) => ({ ...p, phonePeNumber: e.target.value }))} placeholder="UPI ID (name@ybl) or PhonePe Number" className="input-dark !w-64 text-xs" />
                  <label className="btn-secondary cursor-pointer text-xs">
                    <Upload className="w-3.5 h-3.5" /> Upload PhonePe QR
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadQr(e, 'event')} />
                  </label>
                  {eventForm.phonePeQrUrl && <span className="text-xs text-emerald-400">QR Uploaded</span>}
                </div>
              )}

              {/* Rounds, Awards & Judge Scoring Rubric */}
              <div className="p-4 rounded-xl bg-obsidian border border-hairline space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">Rounds, Awards & Judge Scoring Rubric</p>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setEventForm((p) => ({ ...p, hasRounds: false }))} className={!eventForm.hasRounds ? 'btn-primary !py-1 !px-2.5 text-[11px]' : 'btn-secondary !py-1 !px-2.5 text-[11px]'}>
                      Direct Winners
                    </button>
                    <button type="button" onClick={() => setEventForm((p) => ({ ...p, hasRounds: true }))} className={eventForm.hasRounds ? 'btn-primary !py-1 !px-2.5 text-[11px]' : 'btn-secondary !py-1 !px-2.5 text-[11px]'}>
                      Multi-Round
                    </button>
                  </div>
                </div>

                {eventForm.hasRounds && (
                  <input value={eventForm.roundsText} onChange={(e) => setEventForm((p) => ({ ...p, roundsText: e.target.value }))} placeholder="Round stages (comma-separated)" className="input-dark text-xs" />
                )}

                <div>
                  <label className="text-[11px] text-zinc-400">Winner Award Options (comma-separated)</label>
                  <input value={eventForm.winnerAwardsText} onChange={(e) => setEventForm((p) => ({ ...p, winnerAwardsText: e.target.value }))} className="input-dark mt-1 text-xs" />
                </div>

                <div>
                  <label className="text-[11px] text-zinc-400">Judge Scoring Rubric (Criterion:MaxMarks, comma-separated)</label>
                  <input value={eventForm.rubricText} onChange={(e) => setEventForm((p) => ({ ...p, rubricText: e.target.value }))} placeholder="e.g. Creativity:30, Technical:40, Presentation:30" className="input-dark mt-1 text-xs" />
                </div>
              </div>

              {/* Custom Student Registration Fields */}
              <div className="p-4 rounded-xl bg-obsidian border border-hairline space-y-3">
                <p className="text-xs font-semibold text-white">Custom Student Registration Fields (Optional)</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={draftField.label} onChange={(e) => setDraftField((p) => ({ ...p, label: e.target.value }))} placeholder="Field Label" className="input-dark text-xs" />
                  <select value={draftField.type} onChange={(e) => setDraftField((p) => ({ ...p, type: e.target.value }))} className="input-dark text-xs">
                    <option value="text">Short Text</option>
                    <option value="textarea">Long Text / Abstract</option>
                    <option value="url">URL / Link</option>
                    <option value="number">Number</option>
                    <option value="select">Dropdown Select</option>
                  </select>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 shrink-0">
                      <input type="checkbox" checked={draftField.required} onChange={(e) => setDraftField((p) => ({ ...p, required: e.target.checked }))} />
                      Required
                    </label>
                    <button type="button" onClick={addCustomField} className="btn-secondary !py-1.5 !px-3 text-xs w-full">+ Add</button>
                  </div>
                </div>
                {draftField.type === 'select' && (
                  <input value={draftField.optionsText} onChange={(e) => setDraftField((p) => ({ ...p, optionsText: e.target.value }))} placeholder="Dropdown options (comma-separated)" className="input-dark text-xs" />
                )}
                {customFields.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {customFields.map((cf) => (
                      <div key={cf.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-elevated border border-hairline text-xs">
                        <span className="text-zinc-200">
                          <strong>{cf.label}</strong> <span className="text-zinc-400">({cf.type}{cf.required ? ', required' : ', optional'})</span>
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
                <input type="checkbox" checked={eventForm.hackathonMode} onChange={(e) => setEventForm((p) => ({ ...p, hackathonMode: e.target.checked }))} />
                Enable Hackathon Mode (adds Project Title & GitHub/PPT Submission Link)
              </label>

              <div className="flex gap-2">
                <button type="submit" className="btn-primary text-xs">
                  {editingEventId ? 'Save Event Changes' : 'Create Sub-Event'}
                </button>
                {editingEventId && (
                  <button type="button" onClick={cancelEditEvent} className="btn-secondary text-xs">Cancel</button>
                )}
              </div>
            </form>
          </div>

          {/* MANAGE EXISTING SUB-EVENTS (FULL DETAILS, HIDE/SHOW, CLEAR USER DATA, EDIT, DELETE) */}
          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-semibold text-white text-sm">
                Manage Hackathons &amp; Events ({subEvents.length})
              </h3>
              <div className="flex gap-1">
                {[['all', 'All'], ['hackathon', 'Hackathons'], ['normal', 'Normal Events']].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setEventModeFilter(val)}
                    className={eventModeFilter === val ? 'btn-primary !py-1 !px-2.5 text-[11px]' : 'btn-secondary !py-1 !px-2.5 text-[11px]'}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            {subEvents.length === 0 ? (
              <p className="text-xs text-zinc-500">No sub-events created yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subEvents.map((ev) => (
                  <div key={ev.id} className="p-4 rounded-xl bg-obsidian border border-hairline flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-indigo-400">{ev.category || 'Event'}</p>
                          <h4 className="font-display font-semibold text-white text-sm">{ev.name}</h4>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                            ev.isVisible === false
                              ? 'bg-zinc-800 text-amber-300 border-amber-500/30'
                              : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                          }`}>
                            {ev.isVisible === false ? 'Hidden' : 'Visible'}
                          </span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                            ev.registrationClosed
                              ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          }`}>
                            {ev.registrationClosed ? 'Reg Closed' : 'Reg Open'}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-400">
                        {ev.feeType === 'Paid' ? `₹${ev.feeAmount}` : 'Free'} • {ev.participationType} • {ev.venue || 'TBA'}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Faculty: {ev.facultyContactName || ev.coordinatorName || 'Not set'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-hairline">
                      {ev.eventMode === 'hackathon' && (
                        <button type="button" onClick={() => setHackathonWorkspaceEvent(ev)} className="btn-primary !py-1 !px-2.5 text-[11px] bg-amber-600 hover:bg-amber-500">
                          <Cpu className="w-3 h-3" /> Manage Hackathon
                        </button>
                      )}
                      <button type="button" onClick={() => openEventInspector(ev.id)} className="btn-primary !py-1 !px-2 text-[11px]">
                        <Eye className="w-3 h-3" /> Details
                      </button>
                      <button type="button" onClick={() => startEditEvent(ev)} className="btn-secondary !py-1 !px-2 text-[11px]">
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button type="button" onClick={() => toggleEventVisibility(ev)} className="btn-secondary !py-1 !px-2 text-[11px]">
                        {ev.isVisible === false ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {ev.isVisible === false ? 'Show' : 'Hide'}
                      </button>
                      <button type="button" onClick={() => toggleRegistrationClosed(ev)} className="btn-secondary !py-1 !px-2 text-[11px]">
                        {ev.registrationClosed ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ open: true, type: 'clear_event_data', id: ev.id, label: ev.name })}
                        className="btn-secondary !py-1 !px-2 text-[11px] text-amber-300"
                        title="Delete all student registrations & UTRs while keeping this event and its certificate templates"
                      >
                        <Eraser className="w-3 h-3" /> Clear Data
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ open: true, type: 'delete_event', id: ev.id, label: ev.name })}
                        className="btn-danger !py-1 !px-2 text-[11px] ml-auto"
                        title="Delete Sub-Event"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'operations' && <CoordinatorDashboard />}

      {tab === 'certificates' && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
            <select value={certEventId} onChange={(e) => setCertEventId(e.target.value)} className="input-dark !w-auto text-sm">
              {subEvents.length === 0 && <option value="">Create a sub-event first</option>}
              {subEvents.map((ev) => (<option key={ev.id} value={ev.id}>{ev.name}</option>))}
            </select>

            {subEvents.find((e) => e.id === certEventId) && (
              <button
                onClick={() => togglePublishCertificates(subEvents.find((e) => e.id === certEventId))}
                className={subEvents.find((e) => e.id === certEventId).certificatesPublished ? 'btn-danger text-xs' : 'btn-success text-xs'}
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

      {/* TAB: ACCOUNTS, FACULTY INFO & BROADCASTS */}
      {tab === 'roles' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleCreateStaffAccount} className="card p-5 space-y-3">
              <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-400" /> Create Faculty / Volunteer Login
              </h3>
              <input required value={staffAccountForm.fullName} onChange={(e) => setStaffAccountForm((p) => ({ ...p, fullName: e.target.value }))} placeholder="Full Name" className="input-dark text-xs" />
              <input required type="email" value={staffAccountForm.email} onChange={(e) => setStaffAccountForm((p) => ({ ...p, email: e.target.value }))} placeholder="Login Email ID" className="input-dark text-xs" />
              <input required type="text" minLength={6} value={staffAccountForm.password} onChange={(e) => setStaffAccountForm((p) => ({ ...p, password: e.target.value }))} placeholder="Set Password (min 6 chars)" className="input-dark text-xs font-mono" />
              <div className="grid grid-cols-2 gap-2">
                <select value={staffAccountForm.role} onChange={(e) => setStaffAccountForm((p) => ({ ...p, role: e.target.value }))} className="input-dark text-xs">
                  <option value="faculty">Faculty Coordinator</option>
                  <option value="volunteer">Student Volunteer</option>
                  <option value="admin">Admin</option>
                </select>
                <input value={staffAccountForm.department} onChange={(e) => setStaffAccountForm((p) => ({ ...p, department: e.target.value }))} placeholder="Department" className="input-dark text-xs" />
              </div>
              <input value={staffAccountForm.phone} onChange={(e) => setStaffAccountForm((p) => ({ ...p, phone: e.target.value }))} placeholder="Phone Number" className="input-dark text-xs" />
              {staffAccountForm.role !== 'admin' && (
                <select value={staffAccountForm.subEventId} onChange={(e) => setStaffAccountForm((p) => ({ ...p, subEventId: e.target.value }))} className="input-dark text-xs">
                  <option value="">Optional: Assign to Sub-Event now</option>
                  {subEvents.map((ev) => (<option key={ev.id} value={ev.id}>{ev.name}</option>))}
                </select>
              )}
              <button type="submit" className="btn-primary w-full text-xs">Create Login Account</button>
            </form>

            <form onSubmit={handleAssignEventStaff} className="card p-5 space-y-3">
              <h3 className="font-display font-semibold text-white text-sm">Assign Existing Staff to Sub-Event</h3>
              <select required value={staffForm.subEventId} onChange={(e) => setStaffForm((p) => ({ ...p, subEventId: e.target.value }))} className="input-dark text-xs">
                <option value="">Select Sub-Event</option>
                {subEvents.map((ev) => (<option key={ev.id} value={ev.id}>{ev.name}</option>))}
              </select>
              <input required type="email" value={staffForm.email} onChange={(e) => setStaffForm((p) => ({ ...p, email: e.target.value }))} placeholder="Faculty or Volunteer email" className="input-dark text-xs" />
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

            <form onSubmit={handleBroadcast} className="card p-5 space-y-3">
              <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-indigo-400" /> Fest-Wide Broadcast Banner
              </h3>
              <textarea rows={4} required value={broadcastMsg} onChange={(e) => setBroadcastMsg(e.target.value)} placeholder="e.g. Inauguration starts at 10:00 AM in the Main Auditorium." className="input-dark text-xs" />
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary flex-1 text-xs">Publish Banner</button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`*Department of Data Science & AI — Announcement*\n${broadcastMsg || 'Check DeptEventHub for live updates!'}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary text-xs border-emerald-500/40 text-emerald-300"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                </a>
              </div>
            </form>
          </div>

          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-400" /> Accounts, Faculty Info & Password Control ({filteredUsers.length})
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Edit Faculty, Volunteer, or Student details, change roles, reset passwords, or delete accounts.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name, email, phone..." className="input-dark !py-1.5 !w-52 text-xs" />
                <div className="flex gap-1">
                  {['all', 'faculty', 'volunteer', 'student', 'admin'].map((r) => (
                    <button key={r} onClick={() => setUserFilterRole(r)} className={userFilterRole === r ? 'btn-primary !py-1 !px-2.5 text-[11px] capitalize' : 'btn-secondary !py-1 !px-2.5 text-[11px] capitalize'}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-zinc-400 border-b border-hairline">
                  <tr>
                    <th className="py-2 pr-3">Name & Phone</th>
                    <th className="py-2 pr-3">Login Email</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Dept / Roll</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-white">{u.fullName || '—'}</p>
                        {u.phone && <p className="text-[11px] text-zinc-400 font-mono">{u.phone}</p>}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-zinc-300">{u.email}</td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded-full bg-elevated border border-hairline capitalize text-[11px]">{u.role}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-zinc-400">{u.department || '—'}{u.rollNumber ? ` • ${u.rollNumber}` : ''}</td>
                      <td className="py-2.5 text-right">
                        {resetTargetUid === u.uid ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input type="text" value={resetNewPwd} onChange={(e) => setResetNewPwd(e.target.value)} placeholder="New password (6+)" className="input-dark !py-1 !px-2 !w-32 text-xs font-mono" />
                            <button type="button" onClick={() => setResetNewPwd('PBSC' + Math.floor(1000 + Math.random() * 9000))} className="btn-secondary !py-1 !px-2 text-[11px]" title="Generate random password">Gen</button>
                            <button onClick={() => handleResetPassword(u.uid)} className="btn-success !py-1 !px-2 text-[11px]">Save</button>
                            <button onClick={() => { setResetTargetUid(''); setResetNewPwd(''); }} className="btn-secondary !py-1 !px-2 text-[11px]">Cancel</button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button onClick={() => openEditUser(u)} className="btn-secondary !py-1 !px-2 text-[11px]"><Edit3 className="w-3 h-3" /> Edit</button>
                            <button onClick={() => { setResetTargetUid(u.uid); setResetNewPwd(''); }} className="btn-secondary !py-1 !px-2 text-[11px]"><KeyRound className="w-3 h-3" /> Password</button>
                            <button onClick={() => setConfirmAction({ open: true, type: 'delete_user', id: u.uid, label: u.fullName || u.email })} className="btn-danger !py-1 !px-2 text-[11px]"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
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
                      <p key={field}><span className="text-indigo-300">{field}:</span> {diff.from || '(empty)'} → <strong>{diff.to}</strong></p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADMIN FULL EVENT DETAILS INSPECTOR MODAL */}
      {inspectorModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="card w-full max-w-4xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3">
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  {inspectorModal.data?.event?.name || 'Loading Event Details...'}
                </h3>
                {inspectorModal.data?.event && (
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {inspectorModal.data.event.eventDate || 'TBA'} • {inspectorModal.data.event.startTime || 'TBA'} • {inspectorModal.data.event.venue || 'TBA'}
                  </p>
                )}
              </div>
              <button onClick={() => setInspectorModal({ open: false, loading: false, data: null })} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectorModal.loading || !inspectorModal.data ? (
              <p className="text-xs text-zinc-400">Loading event metrics and participants...</p>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-obsidian border border-hairline">
                    <p className="text-zinc-500">Registered / Confirmed</p>
                    <p className="text-base font-bold text-white mt-0.5">
                      {inspectorModal.data.stats.total} / <span className="text-emerald-400">{inspectorModal.data.stats.confirmed}</span>
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-obsidian border border-hairline">
                    <p className="text-zinc-500">Checked-In (Present)</p>
                    <p className="text-base font-bold text-emerald-400 mt-0.5">{inspectorModal.data.stats.present}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-obsidian border border-hairline">
                    <p className="text-zinc-500">E-Certs Downloaded</p>
                    <p className="text-base font-bold text-indigo-300 mt-0.5">
                      {inspectorModal.data.stats.certDownloaded} / {inspectorModal.data.stats.present}
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-obsidian border border-hairline">
                    <p className="text-zinc-500">Revenue Collected</p>
                    <p className="text-base font-bold text-amber-300 mt-0.5">₹{inspectorModal.data.stats.totalRevenue}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-lg bg-obsidian border border-hairline space-y-1">
                    <p className="font-semibold text-zinc-200">Overview & Rules</p>
                    <p className="text-zinc-400 whitespace-pre-line">{inspectorModal.data.event.description || '—'}</p>
                    {inspectorModal.data.event.rules && (
                      <p className="text-zinc-300 whitespace-pre-line pt-1.5 border-t border-hairline">{inspectorModal.data.event.rules}</p>
                    )}
                  </div>
                  <div className="p-3.5 rounded-lg bg-obsidian border border-hairline space-y-1.5">
                    <p className="font-semibold text-zinc-200">Coordinators & Prizes</p>
                    <p className="text-zinc-300">
                      <strong>Faculty:</strong> {inspectorModal.data.event.facultyContactName || inspectorModal.data.event.coordinatorName || 'Not set'} ({inspectorModal.data.event.facultyContactPhone || inspectorModal.data.event.coordinatorPhone || '—'})
                    </p>
                    {inspectorModal.data.event.studentContactName && (
                      <p className="text-zinc-300">
                        <strong>Student Lead:</strong> {inspectorModal.data.event.studentContactName} ({inspectorModal.data.event.studentContactPhone || '—'})
                      </p>
                    )}
                    <p className="text-zinc-400 pt-1"><strong>Prizes:</strong> {inspectorModal.data.event.prizesInfo || 'Standard awards'}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-white text-xs">
                      Participants & Certificate Download Status ({inspectorModal.data.participants.length})
                    </h4>
                    <button
                      onClick={() => apiOpenHtml(`/api/exports/print-desk-sheet?subEventId=${inspectorModal.data.event.id}`)}
                      className="btn-secondary !py-1 !px-2.5 text-[11px]"
                    >
                      <Printer className="w-3 h-3" /> Print Desk Sheet
                    </button>
                  </div>
                  <div className="overflow-x-auto border border-hairline rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-obsidian text-zinc-400 border-b border-hairline">
                        <tr>
                          <th className="p-2.5">Student & Roll</th>
                          <th className="p-2.5">Payment</th>
                          <th className="p-2.5">Attendance</th>
                          <th className="p-2.5">Score / Award</th>
                          <th className="p-2.5">E-Certificate Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {inspectorModal.data.participants.map((p) => (
                          <tr key={p.id}>
                            <td className="p-2.5">
                              <p className="font-medium text-white">{p.studentName}</p>
                              <p className="text-[11px] font-mono text-zinc-400">{p.rollNumber} • {p.collegeName}</p>
                            </td>
                            <td className="p-2.5"><StatusBadge status={p.paymentStatus} /></td>
                            <td className="p-2.5"><StatusBadge status={p.attendanceStatus} /></td>
                            <td className="p-2.5 text-zinc-300">
                              {p.totalScore ? `${p.totalScore}/${p.maxPossibleScore || 100} • ` : ''}
                              <span className="text-amber-300">{p.resultStatus || 'Participated'}</span>
                            </td>
                            <td className="p-2.5">
                              {p.certificateDownloaded ? (
                                <span className="text-emerald-300 text-[11px]">
                                  Downloaded ({p.certificateDownloadCount || 1}x)
                                </span>
                              ) : (
                                <span className="text-zinc-500 text-[11px]">Not Downloaded</span>
                              )}
                            </td>
                          </tr>
                        ))}
                        {inspectorModal.data.participants.length === 0 && (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-zinc-500">No participants registered yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* EDIT FACULTY / USER INFO MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveUserEdit} className="card w-full max-w-md p-6 space-y-3.5">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div>
                <h3 className="font-display font-semibold text-white">Edit Account Info</h3>
                <p className="text-[11px] text-zinc-400 font-mono">{editingUser.email}</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="text-xs text-zinc-400">Full Name</label>
              <input required value={editUserForm.fullName} onChange={(e) => setEditUserForm((p) => ({ ...p, fullName: e.target.value }))} className="input-dark mt-1 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400">Phone Number</label>
                <input value={editUserForm.phone} onChange={(e) => setEditUserForm((p) => ({ ...p, phone: e.target.value }))} className="input-dark mt-1 text-xs" />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Role</label>
                <select value={editUserForm.role} onChange={(e) => setEditUserForm((p) => ({ ...p, role: e.target.value }))} className="input-dark mt-1 text-xs">
                  <option value="student">Student</option>
                  <option value="faculty">Faculty Coordinator</option>
                  <option value="volunteer">Student Volunteer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400">Department</label>
                <input value={editUserForm.department} onChange={(e) => setEditUserForm((p) => ({ ...p, department: e.target.value }))} className="input-dark mt-1 text-xs" />
              </div>
              <div>
                <label className="text-xs text-zinc-400">Roll Number (Students)</label>
                <input value={editUserForm.rollNumber} onChange={(e) => setEditUserForm((p) => ({ ...p, rollNumber: e.target.value }))} className="input-dark mt-1 text-xs font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingUser(null)} className="btn-secondary text-xs">Cancel</button>
              <button type="submit" disabled={busy} className="btn-primary text-xs">{busy ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      )}

      {/* CONFIRM DELETE / CLEAR DATA MODAL */}
      <ConfirmModal
        open={confirmAction.open}
        title={confirmModalCopy.title}
        description={confirmModalCopy.desc}
        confirmLabel={confirmModalCopy.btn}
        variant="danger"
        loading={busy}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction({ open: false, type: '', id: '', label: '' })}
      />

      {hackathonWorkspaceEvent && (
        <HackathonWorkspaceModal
          event={hackathonWorkspaceEvent}
          onClose={() => setHackathonWorkspaceEvent(null)}
        />
      )}

      {credModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card w-full max-w-md p-6 space-y-4 shadow-2xl border-emerald-500/40">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-white">{credModal.title}</h3>
              <button onClick={() => setCredModal(null)} className="text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-zinc-400">
              Copy or share these login details now (passwords are not stored in plaintext for security; you can always set a new one anytime).
            </p>
            <div className="p-3.5 rounded-xl bg-obsidian border border-hairline space-y-1.5 text-xs font-mono">
              {credModal.fullName && <p className="text-zinc-300">Name: <span className="text-white">{credModal.fullName}</span></p>}
              <p className="text-zinc-300">Login URL: <span className="text-indigo-300">{window.location.origin}/login</span></p>
              <p className="text-zinc-300">Email: <span className="text-white">{credModal.email}</span></p>
              <p className="text-zinc-300">Password: <span className="text-emerald-300 font-bold">{credModal.password}</span></p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const txt = `DeptEventHub Login\nURL: ${window.location.origin}/login\nEmail: ${credModal.email}\nPassword: ${credModal.password}`;
                  navigator.clipboard.writeText(txt);
                  setNotice('Credentials copied to clipboard!');
                }}
                className="btn-secondary flex-1 text-xs"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Details
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`*DeptEventHub Coordinator Login*\nURL: ${window.location.origin}/login\nEmail: ${credModal.email}\nPassword: ${credModal.password}`)}`}
                target="_blank"
                rel="noreferrer"
                className="btn-primary flex-1 text-xs text-center"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Share WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
