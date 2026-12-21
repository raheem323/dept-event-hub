import React, { useState } from 'react';
import { Bell, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_LABELS = {
  admin: 'Admin',
  faculty: 'Faculty Coordinator',
  volunteer: 'Volunteer',
  student: 'Student',
};

const DEFAULT_COLLEGE = 'Parvathaneni Brahmayya Siddhartha College of Arts & Science';
const DEFAULT_DEPT = 'Department of Data Science and Artificial Intelligence';

export default function Navbar() {
  const { profile, role, logout, enablePushAlerts } = useAuth();
  const [pushMsg, setPushMsg] = useState('');

  async function handleEnablePush() {
    const ok = await enablePushAlerts();
    setPushMsg(ok ? 'Push alerts enabled' : 'Allow notifications in browser settings');
    setTimeout(() => setPushMsg(''), 3500);
  }

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-obsidian/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-bold text-sm sm:text-base tracking-tight text-white truncate">
              {import.meta.env.VITE_DEPARTMENT_NAME || DEFAULT_DEPT}
            </p>
            <p className="text-[11px] text-zinc-400 hidden sm:block truncate">
              {import.meta.env.VITE_HOME_COLLEGE_NAME || DEFAULT_COLLEGE}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {role === 'student' && (
            <button
              onClick={handleEnablePush}
              className="btn-secondary !px-3 !py-1.5 text-xs"
              title="Enable browser push alerts for live schedule updates"
            >
              <Bell className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">{pushMsg || 'Enable Alerts'}</span>
            </button>
          )}

          <div className="text-right hidden md:block">
            <p className="text-xs font-medium text-zinc-100">{profile?.fullName || profile?.email}</p>
            <span className="inline-block text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-elevated border border-hairline text-indigo-300">
              {ROLE_LABELS[role] || role}
            </span>
          </div>

          <button onClick={logout} className="btn-secondary !px-3 !py-1.5 text-xs">
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
