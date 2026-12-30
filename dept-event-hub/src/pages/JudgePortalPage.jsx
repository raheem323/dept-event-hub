import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Award, CheckCircle2, ExternalLink, Gavel, Lock, Save, ShieldCheck } from 'lucide-react';

const DEFAULT_COLLEGE =
  import.meta.env.VITE_HOME_COLLEGE_NAME ||
  'Parvathaneni Brahmayya Siddhartha College of Arts & Science';
const DEFAULT_DEPT =
  import.meta.env.VITE_DEPARTMENT_NAME ||
  'Department of Data Science and Artificial Intelligence';

export default function JudgePortalPage() {
  const { eventId } = useParams();
  const [pin, setPin] = useState('');
  const [judgeName, setJudgeName] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [eventInfo, setEventInfo] = useState(null);
  const [teams, setTeams] = useState([]);
  const [activeTeamId, setActiveTeamId] = useState(null);
  const [scoresMap, setScoresMap] = useState({});
  const [remarksMap, setRemarksMap] = useState({});
  const [savedIds, setSavedIds] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const judgeKey = judgeName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  async function handleUnlock(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/hackathon/judge/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subEventId: eventId, pin: pin.trim(), judgeName: judgeName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not verify Judge PIN.');

      setEventInfo(data.event);
      setTeams(data.teams || []);

      const initScores = {};
      const initRemarks = {};
      const initSaved = {};
      const jKey = data.judgeName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

      for (const t of data.teams || []) {
        const existing = (t.judgeScores || {})[jKey];
        if (existing) {
          initScores[t.id] = existing.scores || {};
          initRemarks[t.id] = existing.remarks || '';
          initSaved[t.id] = true;
        } else {
          initScores[t.id] = {};
          initRemarks[t.id] = '';
        }
      }
      setScoresMap(initScores);
      setRemarksMap(initRemarks);
      setSavedIds(initSaved);
      setUnlocked(true);
      if ((data.teams || []).length > 0) setActiveTeamId(data.teams[0].id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveScore(team) {
    setError('');
    setMsg('');
    setBusy(true);
    try {
      const rubric = eventInfo?.judgeRubric || [];
      const teamScores = scoresMap[team.id] || {};
      const payloadScores = {};
      for (const r of rubric) {
        const raw = Number(teamScores[r.label] ?? 0);
        const clamped = Math.max(0, Math.min(Number(r.maxMarks || 100), isNaN(raw) ? 0 : raw));
        payloadScores[r.label] = clamped;
      }

      const res = await fetch('/api/hackathon/judge/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subEventId: eventId,
          pin: pin.trim(),
          judgeName: judgeName.trim(),
          teamId: team.id,
          scores: payloadScores,
          remarks: remarksMap[team.id] || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to save score.');

      setSavedIds((p) => ({ ...p, [team.id]: true }));
      setTeams((prev) =>
        prev.map((t) =>
          t.id === team.id
            ? { ...t, averageScore: data.averageScore, judgeCount: data.judgeCount }
            : t
        )
      );
      setMsg(`Saved score (${data.judgeTotal}) for ${team.teamNumber || ''} ${team.teamName}!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-obsidian text-zinc-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md card p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
              <Gavel className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-lg text-white">Hackathon Judge Portal</h1>
              <p className="text-[11px] text-indigo-300 truncate">{DEFAULT_DEPT}</p>
              <p className="text-[10px] text-zinc-400 truncate">{DEFAULT_COLLEGE}</p>
            </div>
          </div>

          <p className="text-xs text-zinc-400 bg-obsidian/80 border border-hairline rounded-lg p-3 mb-4">
            Enter your name and the 4-digit Judge PIN shared by the Hackathon Coordinator to score teams directly from your phone.
          </p>

          <form onSubmit={handleUnlock} className="space-y-3.5">
            <div>
              <label className="text-xs text-zinc-400">Your Name (Judge / Jury)</label>
              <input
                required
                value={judgeName}
                onChange={(e) => setJudgeName(e.target.value)}
                placeholder="e.g. Dr. Ramesh Kumar"
                className="input-dark mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400">Judge PIN</label>
              <input
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="4-digit PIN"
                className="input-dark mt-1 font-mono tracking-widest text-center text-base"
              />
            </div>
            {error && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full">
              <Lock className="w-4 h-4" />
              <span>{busy ? 'Verifying...' : 'Open Judging Sheet'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const rubric = eventInfo?.judgeRubric || [];
  const totalMax = rubric.reduce((acc, r) => acc + Number(r.maxMarks || 0), 0);
  const scoredCount = Object.keys(savedIds).filter((k) => savedIds[k]).length;

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100 pb-12">
      <header className="sticky top-0 z-30 bg-obsidian/95 backdrop-blur border-b border-hairline">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h1 className="font-display font-bold text-sm sm:text-base text-white">
                {eventInfo?.name || 'Hackathon'} — Judge Sheet
              </h1>
              <p className="text-[11px] text-zinc-400">
                Judge: <span className="text-zinc-200 font-medium">{judgeName}</span> · Scored {scoredCount}/{teams.length} teams
              </p>
            </div>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
            Max Score: {totalMax}
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}
        {msg && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
            {msg}
          </div>
        )}

        {teams.length === 0 ? (
          <div className="card p-8 text-center text-sm text-zinc-400">
            No teams registered for this hackathon yet.
          </div>
        ) : (
          <div className="space-y-3">
            {teams.map((t) => {
              const isOpen = activeTeamId === t.id;
              const sub = t.submission || {};
              const myScores = scoresMap[t.id] || {};
              const myTotal = rubric.reduce((s, r) => s + Number(myScores[r.label] || 0), 0);
              const isScored = Boolean(savedIds[t.id]);

              return (
                <div
                  key={t.id}
                  className={`card overflow-hidden transition-colors ${
                    isScored ? 'border-emerald-500/40' : 'border-hairline'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTeamId(isOpen ? null : t.id)}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-elevated/40"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                          {t.teamNumber || 'TEAM'}
                        </span>
                        <span className="font-display font-bold text-white truncate">{t.teamName}</span>
                        {t.problemStatement && (
                          <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            {t.problemStatement}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 mt-1 truncate">
                        {sub.projectTitle || t.projectTitle || 'No project submitted yet'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isScored ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {myTotal}/{totalMax}
                        </span>
                      ) : (
                        <span className="text-xs px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-400">
                          Pending
                        </span>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-4 pt-0 border-t border-hairline space-y-4">
                      {/* Submission Links */}
                      <div className="pt-3 flex flex-wrap gap-2">
                        {sub.githubUrl && (
                          <a
                            href={sub.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-secondary text-xs py-1.5 px-3"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> GitHub Repo
                          </a>
                        )}
                        {sub.deckUrl && (
                          <a
                            href={sub.deckUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-secondary text-xs py-1.5 px-3"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> PPT / Deck
                          </a>
                        )}
                        {sub.demoUrl && (
                          <a
                            href={sub.demoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-secondary text-xs py-1.5 px-3"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> Live Demo / Video
                          </a>
                        )}
                        {!sub.githubUrl && !sub.deckUrl && !sub.demoUrl && (
                          <span className="text-xs text-zinc-500 italic">No submission links uploaded yet.</span>
                        )}
                      </div>

                      {sub.projectAbstract && (
                        <p className="text-xs text-zinc-300 bg-obsidian/70 border border-hairline rounded-lg p-3">
                          {sub.projectAbstract}
                        </p>
                      )}

                      {/* Rubric Sliders */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {rubric.map((r) => {
                          const val = myScores[r.label] ?? '';
                          return (
                            <div key={r.label} className="bg-obsidian/80 border border-hairline rounded-lg p-3">
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="text-zinc-200 font-medium">{r.label}</span>
                                <span className="text-zinc-400">Max {r.maxMarks}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="range"
                                  min="0"
                                  max={r.maxMarks}
                                  step="0.5"
                                  value={val === '' ? 0 : val}
                                  onChange={(e) =>
                                    setScoresMap((prev) => ({
                                      ...prev,
                                      [t.id]: { ...(prev[t.id] || {}), [r.label]: Number(e.target.value) },
                                    }))
                                  }
                                  className="flex-1 accent-indigo-500"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  max={r.maxMarks}
                                  step="0.5"
                                  value={val}
                                  onChange={(e) =>
                                    setScoresMap((prev) => ({
                                      ...prev,
                                      [t.id]: { ...(prev[t.id] || {}), [r.label]: e.target.value },
                                    }))
                                  }
                                  className="input-dark w-16 text-center text-xs py-1 font-mono"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <label className="text-xs text-zinc-400">Judge Remarks (Optional)</label>
                        <input
                          value={remarksMap[t.id] || ''}
                          onChange={(e) => setRemarksMap((p) => ({ ...p, [t.id]: e.target.value }))}
                          placeholder="Short feedback on prototype, code quality, or presentation..."
                          className="input-dark mt-1 text-xs"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <div className="text-xs text-zinc-300 flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-amber-400" />
                          <span>
                            Your Total: <strong className="text-white">{myTotal} / {totalMax}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveScore(t)}
                          className="btn-primary text-xs"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isScored ? 'Update Score' : 'Save Score'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
