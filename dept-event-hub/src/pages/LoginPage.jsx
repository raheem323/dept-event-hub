import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, GraduationCap, KeyRound, Lock, ShieldCheck, UserCheck, UserCog, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const HOME_COLLEGE = import.meta.env.VITE_HOME_COLLEGE_NAME || 'Parvathaneni Brahmayya Siddhartha College of Arts & Science';

const PORTALS = [
  { id: 'student', label: 'Student', icon: GraduationCap, hint: 'Students can sign in or create their own account with a custom password.' },
  { id: 'faculty', label: 'Faculty', icon: UserCog, hint: 'Sign in using the Faculty Coordinator Login ID & Password set by the Admin.' },
  { id: 'volunteer', label: 'Volunteer', icon: UserCheck, hint: 'Sign in using the Student Volunteer Login ID & Password set by the Admin.' },
  { id: 'admin', label: 'Admin', icon: ShieldCheck, hint: 'Department Admin Command Portal — full control over events, forms, rounds & accounts.' },
];

export default function LoginPage() {
  const { user, login, resetPassword, registerStudent } = useAuth();
  const [portal, setPortal] = useState('student'); // student | faculty | volunteer | admin
  const [mode, setMode] = useState('login'); // login | signup (student only)
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    email: '',
    password: '',
    fullName: '',
    collegeType: 'internal',
    customCollege: '',
    rollNumber: '',
    department: 'DS',
    year: '3rd Year',
    phone: '',
  });

  if (user) return <Navigate to="/" replace />;

  const update = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  const activePortal = PORTALS.find((p) => p.id === portal) || PORTALS[0];

  function selectPortal(id) {
    setPortal(id);
    if (id !== 'student') setMode('login');
    setError('');
    setInfo('');
  }

  async function handleForgotPassword() {
    setError('');
    setInfo('');
    if (!form.email.trim()) {
      setError('Enter your email address in the Email box first, then click Forgot Password.');
      return;
    }
    setBusy(true);
    try {
      await resetPassword(form.email);
      setInfo(`Password reset link sent to ${form.email.trim().toLowerCase()}. Check your inbox (and Spam folder).`);
    } catch (err) {
      setError(err.message.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login' || portal !== 'student') {
        await login(form.email, form.password, portal);
      } else {
        const isInternal = form.collegeType === 'internal';
        const collegeName = isInternal ? HOME_COLLEGE : form.customCollege.trim();
        if (!collegeName) throw new Error('Please enter your college name.');
        await registerStudent({
          email: form.email,
          password: form.password,
          fullName: form.fullName,
          collegeName,
          rollNumber: form.rollNumber,
          department: form.department,
          year: form.year,
          phone: form.phone,
          isInternal,
        });
      }
    } catch (err) {
      setError(err.message.replace('Firebase: ', ''));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
      <div className="w-full max-w-md card p-6 sm:p-8 shadow-2xl">
        <div className="mb-4">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-indigo-400 transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Browse Events & Rules
          </Link>
        </div>

        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h1 className="font-display font-bold text-lg text-white">DeptEventHub</h1>
            <p className="text-xs text-zinc-400">
              {import.meta.env.VITE_DEPARTMENT_NAME || 'Department of Data Science and Artificial Intelligence'}
            </p>
          </div>
        </div>

        {/* Distinct Role Login Selector */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-obsidian border border-hairline mb-4">
          {PORTALS.map((p) => {
            const Icon = p.icon;
            const active = portal === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPortal(p.id)}
                className={`py-2 px-1 rounded-lg text-[11px] font-medium flex flex-col items-center gap-1 transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-zinc-400 bg-obsidian/80 border border-hairline rounded-lg px-3 py-2 mb-4">
          {activePortal.hint}
        </p>

        {/* Student-only Sign In / Create Account Toggle */}
        {portal === 'student' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-obsidian border border-hairline mb-5">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className={`py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'login' ? 'bg-elevated text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Student Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); setInfo(''); }}
              className={`py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'signup' ? 'bg-elevated text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {portal === 'student' && mode === 'signup' && (
            <>
              <div>
                <label className="text-xs text-zinc-400">Full Name (Printed on E-Certificates)</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => update('fullName', e.target.value)}
                  placeholder="Enter your official full name"
                  className="input-dark mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400">College Type</label>
                  <select
                    value={form.collegeType}
                    onChange={(e) => update('collegeType', e.target.value)}
                    className="input-dark mt-1"
                  >
                    <option value="internal">{HOME_COLLEGE} (Intra)</option>
                    <option value="external">Other College (Inter)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Roll No / College ID</label>
                  <input
                    required
                    value={form.rollNumber}
                    onChange={(e) => update('rollNumber', e.target.value)}
                    placeholder="e.g. 22KT1A0501"
                    className="input-dark mt-1 font-mono"
                  />
                </div>
              </div>

              {form.collegeType === 'external' && (
                <div>
                  <label className="text-xs text-zinc-400">College Name</label>
                  <input
                    required
                    value={form.customCollege}
                    onChange={(e) => update('customCollege', e.target.value)}
                    placeholder="Full name of your college"
                    className="input-dark mt-1"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400">Department / Branch</label>
                  <input
                    required
                    value={form.department}
                    onChange={(e) => update('department', e.target.value)}
                    placeholder="DS / AI / CSE"
                    className="input-dark mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Year</label>
                  <select
                    value={form.year}
                    onChange={(e) => update('year', e.target.value)}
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

              <div>
                <label className="text-xs text-zinc-400">Phone Number</label>
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  placeholder="10-digit mobile number"
                  className="input-dark mt-1"
                />
              </div>
            </>
          )}

          <div>
            <label className="text-xs text-zinc-400">
              {portal === 'student' ? 'Student Email / Login ID' : `${activePortal.label} Login Email`}
            </label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder={`${portal}@college.edu`}
              className="input-dark mt-1"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs text-zinc-400">Password</label>
              {(mode === 'login' || portal !== 'student') && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={busy}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" /> Forgot Password?
                </button>
              )}
            </div>
            <input
              required
              type="password"
              minLength={6}
              value={form.password}
              onChange={(e) => update('password', e.target.value)}
              placeholder="Minimum 6 characters"
              className="input-dark mt-1"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          {info && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {info}
            </div>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full mt-2">
            {portal === 'student' && mode === 'signup' ? (
              <UserPlus className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            <span>
              {busy
                ? 'Please wait...'
                : portal === 'student' && mode === 'signup'
                ? 'Create Student Account'
                : `Sign In as ${activePortal.label}`}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
