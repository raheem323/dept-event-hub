import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Gavel,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Trophy,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { apiDownload, apiRequest, apiOpenHtml } from '../lib/api';

const PHASES = [
  'Registration Open',
  'Hacking Live',
  'Submissions Open',
  'Judging in Progress',
  'Results Announced',
];

export default function HackathonWorkspaceModal({ event, onClose, onRefresh }) {
  const [step, setStep] = useState(1); // 1 Setup & Problems | 2 Teams | 3 Submissions | 4 Judging & Winners
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [evData, setEvData] = useState(event);
  const [teams, setTeams] = useState([]);
  const [summary, setSummary] = useState({ totalTeams: 0, submittedTeams: 0, scoredTeams: 0, shortlistedTeams: 0 });

  // Step 1 form state
  const [phase, setPhase] = useState(event?.hackathonPhase || 'Registration Open');
  const [deadline, setDeadline] = useState(event?.submissionDeadline || '');
  const [schedule, setSchedule] = useState(event?.hackathonSchedule || '');
  const [labInfo, setLabInfo] = useState(event?.labInfo || '');
  const [problems, setProblems] = useState(event?.problemStatements || []);
  const [newPs, setNewPs] = useState({ code: '', title: '', description: '', maxTeams: '' });
  const [topN, setTopN] = useState('5');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  async function loadLeaderboard() {
    if (!event?.id) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/hackathon/leaderboard/${event.id}`);
      const ev = data.event || event;
      setEvData(ev);
      setTeams(data.teams || []);
      setSummary(data.summary || {});
      setPhase(ev.hackathonPhase || 'Registration Open');
      setDeadline(ev.submissionDeadline || '');
      setSchedule(ev.hackathonSchedule || '');
      setLabInfo(ev.labInfo || '');
      setProblems(ev.problemStatements || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLeaderboard();
  }, [event?.id]);

  if (!event) return null;

  const judgeUrl = `${window.location.origin}/judge/${event.id}`;
  const judgePin = evData?.judgePin || '';

  async function saveConfig(extra = {}) {
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest('/api/hackathon/config', {
        method: 'POST',
        body: {
          subEventId: event.id,
          hackathonPhase: phase,
          submissionDeadline: deadline,
          hackathonSchedule: schedule,
          labInfo,
          problemStatements: problems,
          ...extra,
        },
      });
      if (res.event) setEvData(res.event);
      notify('Hackathon settings saved!');
      if (onRefresh) onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function addProblem() {
    if (!newPs.title.trim()) return;
    const code = (newPs.code.trim() || `PS-${String(problems.length + 1).padStart(2, '0')}`).toUpperCase();
    setProblems((p) => [
      ...p,
      {
        code,
        title: newPs.title.trim(),
        description: newPs.description.trim(),
        maxTeams: newPs.maxTeams ? Number(newPs.maxTeams) : 0,
      },
    ]);
    setNewPs({ code: '', title: '', description: '', maxTeams: '' });
  }

  async function copyJudgeInvite() {
    let pinToUse = judgePin;
    if (!pinToUse) {
      await saveConfig({ regeneratePin: true });
      const fresh = await apiRequest(`/api/hackathon/leaderboard/${event.id}`);
      pinToUse = fresh.event?.judgePin || '';
      setEvData(fresh.event || evData);
    }
    const text = `Hackathon Judging Link — ${evData?.name}\nLink: ${judgeUrl}\nJudge PIN: ${pinToUse}`;
    await navigator.clipboard.writeText(text);
    notify('Judge link & PIN copied to clipboard!');
  }

  function shareJudgeWhatsApp() {
    const text = `Hello Judge! Here is your scoring link for *${evData?.name}*:\n\nLink: ${judgeUrl}\nJudge PIN: *${judgePin || '(Generate PIN first)'}*\n\nEnter your name and PIN to score teams directly from your phone.`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  async function toggleSubmissionsLock() {
    await saveConfig({ submissionsLocked: !evData?.submissionsLocked });
  }

  async function handleShortlistTopN() {
    setBusy(true);
    setError('');
    try {
      const n = Math.max(1, Number(topN) || 5);
      const res = await apiRequest('/api/hackathon/shortlist', {
        method: 'POST',
        body: { subEventId: event.id, topN: n },
      });
      notify(`Shortlisted Top ${res.shortlistedCount} teams as Finalists!`);
      await loadLeaderboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalizeWinners() {
    setBusy(true);
    setError('');
    try {
      const res = await apiRequest('/api/hackathon/finalize-winners', {
        method: 'POST',
        body: { subEventId: event.id },
      });
      notify(`Top ${res.winners?.length || 0} Winners finalized & E-Certificates updated!`);
      await loadLeaderboard();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const STEPS = [
    { id: 1, label: '1. Setup & Problems' },
    { id: 2, label: `2. Teams (${summary.totalTeams || 0})` },
    { id: 3, label: `3. Submissions (${summary.submittedTeams || 0})` },
    { id: 4, label: `4. Judging & Winners (${summary.scoredTeams || 0})` },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-5xl max-h-[92vh] card flex flex-col overflow-hidden shadow-2xl">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-hairline flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                Hackathon Workspace
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                {evData?.hackathonPhase || 'Registration Open'}
              </span>
            </div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-white truncate mt-1">
              {evData?.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadLeaderboard}
              className="btn-secondary text-xs py-1.5 px-2.5"
              title="Refresh live data"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" onClick={onClose} className="btn-secondary text-xs py-1.5 px-2.5">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Guided 4-Step Progress Bar */}
        <div className="px-4 sm:px-5 py-3 bg-obsidian/70 border-b border-hairline flex flex-wrap gap-1.5">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                step === s.id
                  ? 'bg-indigo-600 text-white shadow'
                  : 'bg-surface text-zinc-400 hover:text-zinc-200 border border-hairline'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Alerts */}
        {(error || toast) && (
          <div className="px-5 pt-3">
            {error && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}
            {toast && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                {toast}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
          {/* STEP 1: SETUP & PROBLEMS */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-obsidian/60 border border-hairline rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Live Phase & Deadline</h3>
                  <div>
                    <label className="text-xs text-zinc-400">Current Hackathon Phase</label>
                    <select
                      value={phase}
                      onChange={(e) => setPhase(e.target.value)}
                      className="input-dark mt-1 text-xs"
                    >
                      {PHASES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Submission Deadline (for Live Student Countdown)</label>
                    <input
                      type="datetime-local"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="input-dark mt-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Hackathon Schedule (shown on Student Guide Card)</label>
                    <textarea
                      rows={3}
                      value={schedule}
                      onChange={(e) => setSchedule(e.target.value)}
                      placeholder={"09:00 AM — Check-in & Problem Lock\n01:00 PM — Lunch Break\n04:30 PM — Final Submissions Close\n05:00 PM — Judging & Valedictory"}
                      className="input-dark mt-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Lab / Wi-Fi / Help Desk Info</label>
                    <input
                      value={labInfo}
                      onChange={(e) => setLabInfo(e.target.value)}
                      placeholder="e.g. AI & DS Lab 1 & 2 | Wi-Fi: PBSC-HACK | Help Desk at Entry"
                      className="input-dark mt-1 text-xs"
                    />
                  </div>
                </div>

                {/* Judge PIN Share Box */}
                <div className="bg-obsidian/60 border border-amber-500/30 rounded-xl p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-amber-300">
                      <Gavel className="w-4 h-4" />
                      <h3 className="text-sm font-semibold">Guest Judge Link (Zero Accounts Needed)</h3>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Share this link and 4-digit PIN on WhatsApp with external or faculty judges. They open it on their phone and tap scores—multiple judges' scores auto-average.
                    </p>
                    <div className="bg-surface border border-hairline rounded-lg p-3 space-y-1.5">
                      <p className="text-[11px] text-zinc-400">Judge Portal URL</p>
                      <p className="text-xs font-mono text-indigo-300 break-all">{judgeUrl}</p>
                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs text-zinc-400">
                          Active PIN:{' '}
                          <strong className="font-mono text-base text-amber-300 tracking-widest">
                            {judgePin || 'Not set'}
                          </strong>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => saveConfig({ regeneratePin: true })}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          {judgePin ? 'Regenerate PIN' : 'Generate PIN'}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button type="button" onClick={copyJudgeInvite} className="btn-secondary text-xs flex-1">
                      <ClipboardCopy className="w-3.5 h-3.5" /> Copy Link & PIN
                    </button>
                    <button type="button" onClick={shareJudgeWhatsApp} className="btn-primary text-xs flex-1">
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp to Judge
                    </button>
                  </div>
                </div>
              </div>

              {/* Problem Statements Builder */}
              <div className="bg-obsidian/60 border border-hairline rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Problem Statements ({problems.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    value={newPs.code}
                    onChange={(e) => setNewPs((p) => ({ ...p, code: e.target.value }))}
                    placeholder="PS-01"
                    className="input-dark text-xs sm:col-span-2 font-mono"
                  />
                  <input
                    value={newPs.title}
                    onChange={(e) => setNewPs((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Problem Statement Title (e.g. Smart Campus Attendance AI)"
                    className="input-dark text-xs sm:col-span-5"
                  />
                  <input
                    value={newPs.maxTeams}
                    onChange={(e) => setNewPs((p) => ({ ...p, maxTeams: e.target.value }))}
                    type="number"
                    min="0"
                    placeholder="Max Teams (0=any)"
                    className="input-dark text-xs sm:col-span-3"
                  />
                  <button
                    type="button"
                    onClick={addProblem}
                    className="btn-secondary text-xs sm:col-span-2"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>

                {problems.length > 0 && (
                  <div className="space-y-1.5">
                    {problems.map((ps, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 bg-surface border border-hairline rounded-lg px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-indigo-300 mr-2">{ps.code}</span>
                          <span className="text-zinc-100">{ps.title}</span>
                          {Number(ps.maxTeams) > 0 && (
                            <span className="ml-2 text-[11px] text-amber-300">(Max {ps.maxTeams} teams)</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setProblems((p) => p.filter((_, i) => i !== idx))}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button type="button" disabled={busy} onClick={() => saveConfig()} className="btn-primary text-xs">
                    <Save className="w-3.5 h-3.5" /> {busy ? 'Saving...' : 'Save Hackathon Settings'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: TEAMS & UPI */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-zinc-400">
                  Every team gets an automatic sequential Team ID (<span className="font-mono text-indigo-300">T-01, T-02...</span>).
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => apiDownload(`/api/exports/hackathon-master?subEventId=${event.id}`, `${evData?.name}_Master_Sheet.xlsx`)}
                    className="btn-primary text-xs"
                  >
                    <Download className="w-3.5 h-3.5" /> Master Hackathon Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => apiOpenHtml(`/api/exports/print-desk-sheet?subEventId=${event.id}`)}
                    className="btn-secondary text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Desk Sheet
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-hairline rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-obsidian/80 text-zinc-400 border-b border-hairline">
                    <tr>
                      <th className="p-3">Team ID</th>
                      <th className="p-3">Team Name &amp; Members</th>
                      <th className="p-3">Problem</th>
                      <th className="p-3">Payment</th>
                      <th className="p-3">Check-In</th>
                      <th className="p-3">Certs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {teams.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-zinc-500">
                          No teams registered yet.
                        </td>
                      </tr>
                    ) : (
                      teams.map((t) => (
                        <tr key={t.id} className="hover:bg-elevated/30">
                          <td className="p-3 font-mono font-bold text-indigo-300">{t.teamNumber || '—'}</td>
                          <td className="p-3">
                            <p className="font-semibold text-white">{t.teamName}</p>
                            <p className="text-[11px] text-zinc-400">
                              {(t.members || []).map((m) => m.studentName).join(', ') || t.leaderName}
                            </p>
                          </td>
                          <td className="p-3 font-mono text-zinc-300">{t.problemStatement || 'Not picked'}</td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                t.paymentStatus === 'Confirmed'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {t.paymentStatus}
                            </span>
                          </td>
                          <td className="p-3 text-zinc-300">
                            {t.presentCount}/{t.memberCount}
                          </td>
                          <td className="p-3 text-zinc-300">
                            {t.certsDownloaded}/{t.memberCount}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STEP 3: SUBMISSIONS */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-obsidian/70 border border-hairline rounded-xl p-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Submissions: {summary.submittedTeams || 0} / {summary.totalTeams || 0} Teams Submitted
                  </p>
                  <p className="text-xs text-zinc-400">
                    {evData?.submissionsLocked
                      ? 'Submissions are currently LOCKED — teams cannot edit links.'
                      : 'Submissions are OPEN — teams can submit or update their links.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={toggleSubmissionsLock}
                  className={`text-xs px-4 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                    evData?.submissionsLocked
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                  }`}
                >
                  {evData?.submissionsLocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" /> Re-Open Submissions
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" /> Lock Submissions Now
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-2.5">
                {teams.map((t) => {
                  const sub = t.submission || {};
                  const hasSub = Boolean(sub.projectTitle);
                  return (
                    <div
                      key={t.id}
                      className="bg-obsidian/60 border border-hairline rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-indigo-300">{t.teamNumber || '—'}</span>
                          <span className="font-semibold text-sm text-white">{t.teamName}</span>
                          {t.problemStatement && (
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                              {t.problemStatement}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-300 mt-1">
                          {hasSub ? sub.projectTitle : <span className="text-zinc-500 italic">Pending submission...</span>}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {sub.githubUrl && (
                          <a href={sub.githubUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2.5">
                            <ExternalLink className="w-3 h-3" /> GitHub
                          </a>
                        )}
                        {sub.deckUrl && (
                          <a href={sub.deckUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2.5">
                            <ExternalLink className="w-3 h-3" /> PPT
                          </a>
                        )}
                        {sub.demoUrl && (
                          <a href={sub.demoUrl} target="_blank" rel="noreferrer" className="btn-secondary text-[11px] py-1 px-2.5">
                            <ExternalLink className="w-3 h-3" /> Demo
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: JUDGING & WINNERS */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-obsidian/70 border border-hairline rounded-xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    value={topN}
                    onChange={(e) => setTopN(e.target.value)}
                    className="input-dark w-16 text-xs text-center font-mono"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleShortlistTopN}
                    className="btn-secondary text-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" /> Shortlist Top {topN} Finalists
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleFinalizeWinners}
                    className="btn-primary text-xs"
                  >
                    <Trophy className="w-3.5 h-3.5" /> Assign Top 3 Winners
                  </button>
                  <button
                    type="button"
                    onClick={() => apiOpenHtml(`/api/exports/print-winners-sheet?festId=${evData?.festId || ''}`)}
                    className="btn-secondary text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" /> Stage Winners Sheet
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-hairline rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-obsidian/80 text-zinc-400 border-b border-hairline">
                    <tr>
                      <th className="p-3">Rank</th>
                      <th className="p-3">Team</th>
                      <th className="p-3">Project</th>
                      <th className="p-3">Judges</th>
                      <th className="p-3">Avg Score</th>
                      <th className="p-3">Status / Award</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {teams.map((t) => (
                      <tr key={t.id} className="hover:bg-elevated/30">
                        <td className="p-3 font-mono font-bold text-amber-300">#{t.rank}</td>
                        <td className="p-3">
                          <span className="font-mono text-indigo-300 mr-1.5">{t.teamNumber}</span>
                          <span className="font-semibold text-white">{t.teamName}</span>
                        </td>
                        <td className="p-3 text-zinc-300">{t.submission?.projectTitle || '—'}</td>
                        <td className="p-3 text-zinc-400">{t.judgeCount || 0} judge(s)</td>
                        <td className="p-3 font-mono font-bold text-emerald-300 text-sm">
                          {Number(t.averageScore || 0).toFixed(2)}
                        </td>
                        <td className="p-3 space-x-1.5">
                          {t.shortlisted && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px]">
                              Finalist
                            </span>
                          )}
                          {t.resultStatus && t.resultStatus !== 'Participated' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold text-[11px] inline-flex items-center gap-1">
                              <Award className="w-3 h-3" /> {t.resultStatus}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
