import React from 'react';

const STYLES = {
  'Not Started': 'bg-zinc-800/80 text-zinc-300 border-zinc-700',
  'Reporting Open': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  Delayed: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  'Live Now': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Completed: 'bg-zinc-800/60 text-zinc-400 border-zinc-700/60',
  Confirmed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  Rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  Present: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  Registered: 'bg-zinc-800/80 text-zinc-300 border-zinc-700',
};

export default function StatusBadge({ status }) {
  const cls = STYLES[status] || 'bg-zinc-800 text-zinc-300 border-zinc-700';
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${cls}`}>
      {status === 'Live Now' && (
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
      )}
      {status || 'Not Started'}
    </span>
  );
}
