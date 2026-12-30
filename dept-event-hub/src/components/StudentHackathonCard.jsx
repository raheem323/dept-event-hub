import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Cpu, ExternalLink, Lock, MessageCircle, Save, Send } from 'lucide-react';
import { apiRequest } from '../lib/api';

function formatCountdown(isoTarget) {
  if (!isoTarget) return null;
  const diff = new Date(isoTarget).getTime() - Date.now();
  if (isNaN(diff)) return null;
  if (diff <= 0) return 'Submission window closed';
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s left`;
}

export default function StudentHackathonCard({ event, registration }) {
  const [countdown, setCountdown] = useState(() => formatCountdown(event?.submissionDeadline));
  const [problemCode, setProblemCode] = useState(registration?.problemStatement || '');
  const [subForm, setSubForm] = useState({
    projectTitle: registration?.hackathonSubmission?.projectTitle || registration?.projectTitle || '',
    projectAbstract: registration?.hackathonSubmission?.projectAbstract || '',
    githubUrl: registration?.hackathonSubmission?.githubUrl || '',
    deckUrl: registration?.hackathonSubmission?.deckUrl || '',
    demoUrl: registration?.hackathonSubmission?.demoUrl || '',
    techStack: registration?.hackathonSubmission?.techStack || '',
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!event?.submissionDeadline) return;
    const t = setInterval(() => setCountdown(formatCountdown(event.submissionDeadline)), 1000);
    return () => clearInterval(t);
  }, [event?.submissionDeadline]);

  if (!event || !registration) return null;

  const problems = event.problemStatements || [];
  const isLocked = Boolean(event.submissionsLocked);
  const hasSubmitted = Boolean(registration?.hackathonSubmission?.projectTitle);

  async function handleSelectProblem(e) {
    e.preventDefault();
    if (!problemCode || !registration.teamId) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/hackathon/select-problem', {
        method: 'POST',
        body: {
          subEventId: event.id,
          teamId: registration.teamId,
          problemCode,
        },
      });
      setMsg(`Problem Statement ${problemCode} locked for your team!`);
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitProject(e) {
    e.preventDefault();
    if (!registration.teamId) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiRequest('/api/hackathon/submit-project', {
        method: 'POST',
        body: {
          subEventId: event.id,
          teamId: registration.teamId,
          ...subForm,
        },
      });
      setMsg('Project submission saved successfully!');
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  }

  const helpPhone = (event.facultyPhone || event.studentCoordPhone || '').replace(/\D/g, '');
  const waLink = helpPhone
    ? `https://wa.me/${helpPhone.length === 10 ? '91' + helpPhone : helpPhone}?text=${encodeURIComponent(
        `Hi, I am from Team ${registration.teamNumber || ''} (${registration.teamName}) in ${event.name}. Need quick help!`
      )}`
    : null;

  return (
    <div className="card p-5 border-indigo-500/40 bg-indigo-500/5 space-y-4">
      {/* Pinned Header + Countdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-600 text-white">
              <Cpu className="w-3 h-3" /> Hackathon Hub
            </span>
            {registration.teamNumber && (
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                {registration.teamNumber}
              </span>
            )}
            <span className="text-xs px-2 py-0.5 rounded bg-surface border border-hairline text-zinc-200">
              {event.hackathonPhase || 'Hacking Live'}
            </span>
          </div>
          <h3 className="font-display font-bold text-lg text-white mt-1">
            {event.name} — {registration.teamName}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {countdown && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-obsidian border border-amber-500/40 text-amber-300">
              <Clock className="w-3.5 h-3.5" /> {countdown}
            </span>
          )}
          {waLink && (
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary text-xs py-1.5 px-3 text-emerald-300 border-emerald-500/30"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Coordinator Help
            </a>
          )}
        </div>
      </div>

      {/* Pinned Schedule & Lab/Wi-Fi Info */}
      {(event.hackathonSchedule || event.labInfo) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {event.hackathonSchedule && (
            <div className="bg-obsidian/70 border border-hairline rounded-lg p-3">
              <p className="font-semibold text-indigo-300 mb-1">Hackathon Schedule</p>
              <p className="text-zinc-300 whitespace-pre-line">{event.hackathonSchedule}</p>
            </div>
          )}
          {event.labInfo && (
            <div className="bg-obsidian/70 border border-hairline rounded-lg p-3">
              <p className="font-semibold text-indigo-300 mb-1">Lab / Wi-Fi / Venue Info</p>
              <p className="text-zinc-300">{event.labInfo}</p>
            </div>
          )}
        </div>
      )}

      {err && <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">{err}</div>}
      {msg && <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">{msg}</div>}

      {/* Problem Statement Picker */}
      {problems.length > 0 && registration.teamId && (
        <form onSubmit={handleSelectProblem} className="bg-obsidian/70 border border-hairline rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-end gap-2.5">
          <div className="flex-1">
            <label className="text-xs font-medium text-zinc-300">
              Select Your Team's Problem Statement
            </label>
            <select
              value={problemCode}
              onChange={(e) => setProblemCode(e.target.value)}
              className="input-dark mt-1 text-xs"
            >
              <option value="">-- Choose a Problem Statement --</option>
              {problems.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code}: {p.title}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={busy || !problemCode} className="btn-secondary text-xs">
            <Save className="w-3.5 h-3.5" /> Lock Problem
          </button>
        </form>
      )}

      {/* One-Box Project Submission */}
      {registration.teamId && (
        <form onSubmit={handleSubmitProject} className="bg-obsidian/70 border border-hairline rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
              {hasSubmitted ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Send className="w-3.5 h-3.5 text-indigo-400" />}
              Project Submission {hasSubmitted && '(Submitted ✓)'}
            </h4>
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-rose-500/20 text-rose-300">
                <Lock className="w-3 h-3" /> Submissions Locked
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400">Project Title *</label>
              <input
                required
                disabled={isLocked}
                value={subForm.projectTitle}
                onChange={(e) => setSubForm((p) => ({ ...p, projectTitle: e.target.value }))}
                placeholder="e.g. CampusAI Smart Assistant"
                className="input-dark mt-1 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">Tech Stack</label>
              <input
                disabled={isLocked}
                value={subForm.techStack}
                onChange={(e) => setSubForm((p) => ({ ...p, techStack: e.target.value }))}
                placeholder="React, Python, Firebase..."
                className="input-dark mt-1 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">GitHub Repository URL</label>
              <input
                type="url"
                disabled={isLocked}
                value={subForm.githubUrl}
                onChange={(e) => setSubForm((p) => ({ ...p, githubUrl: e.target.value }))}
                placeholder="https://github.com/..."
                className="input-dark mt-1 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">PPT / Pitch Deck Link (Canva / Google Slides / Drive)</label>
              <input
                type="url"
                disabled={isLocked}
                value={subForm.deckUrl}
                onChange={(e) => setSubForm((p) => ({ ...p, deckUrl: e.target.value }))}
                placeholder="https://..."
                className="input-dark mt-1 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">Live Demo / Video Link (Optional)</label>
              <input
                type="url"
                disabled={isLocked}
                value={subForm.demoUrl}
                onChange={(e) => setSubForm((p) => ({ ...p, demoUrl: e.target.value }))}
                placeholder="https://..."
                className="input-dark mt-1 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400">Short Summary</label>
              <input
                disabled={isLocked}
                value={subForm.projectAbstract}
                onChange={(e) => setSubForm((p) => ({ ...p, projectAbstract: e.target.value }))}
                placeholder="1-2 lines explaining what your project solves"
                className="input-dark mt-1 text-xs"
              />
            </div>
          </div>

          {!isLocked && (
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="btn-primary text-xs">
                <Send className="w-3.5 h-3.5" /> {busy ? 'Saving...' : hasSubmitted ? 'Update Submission' : 'Submit Project'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
