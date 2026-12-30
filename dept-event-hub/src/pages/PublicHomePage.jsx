import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Calendar, Clock, Cpu, Eye, LogIn, MapPin, Megaphone, ShieldCheck, Sparkles, Ticket, Users } from 'lucide-react';
import { db } from '../firebase';
import StatusBadge from '../components/StatusBadge';
import EventDetailsModal from '../components/EventDetailsModal';

const DEFAULT_COLLEGE = 'Parvathaneni Brahmayya Siddhartha College of Arts & Science';
const DEFAULT_DEPT = 'Department of Data Science and Artificial Intelligence';

export default function PublicHomePage() {
  const navigate = useNavigate();
  const [fests, setFests] = useState([]);
  const [events, setEvents] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [modeTab, setModeTab] = useState('hackathon'); // hackathon | normal
  const [search, setSearch] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'fests'), where('status', '==', 'Active')), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((f) => f.isVisible !== false);
      setFests(list);
    });
    const u2 = onSnapshot(collection(db, 'subEvents'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((ev) => ev.isVisible !== false);
      setEvents(list);
    });
    const u3 = onSnapshot(collection(db, 'broadcasts'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setBroadcasts(list.slice(0, 2));
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const visibleFestIds = new Set(fests.map((f) => f.id));
  const activeFest = fests[0];

  const allVisible = events.filter((ev) => !ev.festId || visibleFestIds.has(ev.festId));
  const hackathons = allVisible.filter((ev) => ev.eventMode === 'hackathon');
  const normalEvents = allVisible.filter((ev) => ev.eventMode !== 'hackathon');

  const activeList = (modeTab === 'hackathon' ? hackathons : normalEvents).filter((ev) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (ev.name || '').toLowerCase().includes(q) ||
      (ev.category || '').toLowerCase().includes(q) ||
      (ev.description || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100">
      <header className="sticky top-0 z-30 bg-obsidian/90 backdrop-blur border-b border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-indigo-400" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-sm sm:text-base text-white leading-tight truncate">
                {import.meta.env.VITE_DEPARTMENT_NAME || DEFAULT_DEPT}
              </h1>
              <p className="text-[11px] text-zinc-400 truncate">
                {import.meta.env.VITE_HOME_COLLEGE_NAME || DEFAULT_COLLEGE}
              </p>
            </div>
          </div>

          <button onClick={() => navigate('/login')} className="btn-primary text-xs shrink-0">
            <LogIn className="w-4 h-4" />
            <span>Sign In / Register</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
              {import.meta.env.VITE_HOME_COLLEGE_NAME || DEFAULT_COLLEGE}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
              {activeFest ? activeFest.name : 'Department Hackathons & Events'}
            </h2>
            <p className="text-sm text-zinc-400">
              {activeFest?.description ||
                'Explore active Hackathons and Department Events, view problem statements & rules, and register online with instant digital passes.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {activeFest?.dateRange && (
                <p className="text-xs text-indigo-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> {activeFest.dateRange}
                </p>
              )}
              {activeFest?.comboPassEnabled && (
                <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  <Ticket className="w-3.5 h-3.5" />
                  {activeFest.comboPassName || 'Combo Pass'}: Up to {activeFest.comboPassMaxEvents || 3} Events for ₹{activeFest.comboPassFee}
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => navigate('/login')} className="btn-primary text-sm">
              Sign In / Student Sign Up
            </button>
          </div>
        </div>

        {broadcasts.length > 0 && (
          <div className="space-y-2">
            {broadcasts.map((b) => (
              <div key={b.id} className="card p-3.5 border-indigo-500/30 bg-indigo-500/5 flex items-start gap-3">
                <Megaphone className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" />
                <div className="text-xs">
                  {b.title && <p className="font-semibold text-white">{b.title}</p>}
                  <p className="text-zinc-200 mt-0.5">{b.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 2-Mode Toggle: Hackathons | Normal Events */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-surface border border-hairline w-fit">
            <button
              type="button"
              onClick={() => setModeTab('hackathon')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                modeTab === 'hackathon'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" /> Hackathons ({hackathons.length})
            </button>
            <button
              type="button"
              onClick={() => setModeTab('normal')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                modeTab === 'normal'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Normal Events ({normalEvents.length})
            </button>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${modeTab === 'hackathon' ? 'hackathons' : 'events'}...`}
            className="input-dark sm:w-72 text-xs"
          />
        </div>

        {activeList.length === 0 ? (
          <div className="card p-10 text-center text-sm text-zinc-400">
            No active {modeTab === 'hackathon' ? 'hackathons' : 'normal events'} are visible right now.
            {modeTab === 'hackathon' && normalEvents.length > 0 && (
              <button
                type="button"
                onClick={() => setModeTab('normal')}
                className="block mx-auto mt-3 text-xs text-indigo-400 hover:underline"
              >
                View {normalEvents.length} Normal Events →
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeList.map((ev) => (
              <div
                key={ev.id}
                onClick={() => setSelectedEvent(ev)}
                className="card p-5 flex flex-col justify-between gap-4 hover:border-indigo-500/40 transition-colors cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                      {ev.eventMode === 'hackathon' ? 'Hackathon' : ev.category || 'Event'}
                    </span>
                    <StatusBadge status={ev.hackathonPhase || ev.liveStatus || 'Scheduled'} />
                  </div>
                  <h4 className="font-display font-bold text-lg text-white">{ev.name}</h4>
                  <p className="text-xs text-zinc-400 line-clamp-3">
                    {ev.description || 'Click "View Rules & Details" for complete guidelines, timings, and prizes.'}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-300 pt-1">
                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-zinc-500" /> {ev.startTime || 'TBA'}</span>
                    <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-zinc-500" /> {ev.venue || 'TBA'}</span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-zinc-500" />
                      {ev.participationType === 'Team' ? `Team (${ev.minTeamSize || 2}-${ev.maxTeamSize || 4})` : 'Solo'}
                    </span>
                  </div>
                  {ev.eventMode === 'hackathon' && (ev.problemStatements || []).length > 0 && (
                    <p className="text-[11px] text-emerald-300">
                      {(ev.problemStatements || []).length} Problem Statements available
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-hairline">
                  <span className="text-sm font-semibold text-emerald-300">
                    {ev.feeType === 'Paid' ? `₹${ev.feeAmount}` : 'Free'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedEvent(ev);
                    }}
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Rules & Details</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <EventDetailsModal
        event={selectedEvent}
        isLoggedIn={false}
        onClose={() => setSelectedEvent(null)}
        onRegister={() => navigate('/login')}
      />
    </div>
  );
}
