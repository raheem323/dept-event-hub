import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Clock,
  Cpu,
  GraduationCap,
  HeartPulse,
  IndianRupee,
  Landmark,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sprout,
  Users,
} from 'lucide-react';

const COLLEGE_NAME = 'Parvathaneni Brahmayya Siddhartha College of Arts & Science';
const DEPT_NAME = 'Department of Data Science and Artificial Intelligence';
const HOD_NAME = 'Dr. K. Udaya Sri';

const REG_OPEN_TARGET = new Date('2027-01-05T00:00:00+05:30').getTime();

const THEMES = [
  {
    name: 'Education',
    icon: GraduationCap,
    accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
    desc: 'Smart learning tools, accessibility, assessment, and campus innovation.',
  },
  {
    name: 'Healthcare',
    icon: HeartPulse,
    accent: 'text-rose-400 bg-rose-500/10 border-rose-500/30',
    desc: 'Diagnostics, patient care, wellness tracking, and medical data solutions.',
  },
  {
    name: 'Agriculture & Food',
    icon: Sprout,
    accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    desc: 'Precision farming, crop health, supply chain, and food sustainability.',
  },
  {
    name: 'Banking & FinTech',
    icon: Landmark,
    accent: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    desc: 'Fraud detection, financial inclusion, digital payments, and personal finance.',
  },
  {
    name: 'Retail & E-Commerce',
    icon: ShoppingBag,
    accent: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
    desc: 'Personalization, inventory intelligence, customer experience, and logistics.',
  },
  {
    name: 'Smart City & Transport',
    icon: Building2,
    accent: 'text-violet-400 bg-violet-500/10 border-violet-500/30',
    desc: 'Traffic optimization, urban safety, energy efficiency, and public mobility.',
  },
];

function getTimeLeft(targetMs) {
  const diff = targetMs - Date.now();
  if (diff <= 0) return null;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds };
}

export default function PublicHomePage() {
  const [countdown, setCountdown] = useState(() => getTimeLeft(REG_OPEN_TARGET));

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(getTimeLeft(REG_OPEN_TARGET));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100 flex flex-col">
      {/* Top Institutional Header */}
      <header className="sticky top-0 z-30 bg-obsidian/90 backdrop-blur border-b border-hairline">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5 text-indigo-400" />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-xs sm:text-sm text-white leading-tight truncate">
                {COLLEGE_NAME}
              </p>
              <p className="text-[11px] text-indigo-300 truncate">{DEPT_NAME}</p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 shrink-0">
            <Clock className="w-3.5 h-3.5" /> Registrations Open Jan 5, 2027
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-8 flex-1">
        {/* Hero Banner */}
        <section className="relative overflow-hidden card p-6 sm:p-10 border-indigo-500/35 bg-gradient-to-br from-indigo-950/50 via-surface to-obsidian">
          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-indigo-600/25 border border-indigo-400/40 text-indigo-200">
                <Sparkles className="w-3.5 h-3.5" /> {DEPT_NAME} Presents
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="font-display font-extrabold text-4xl sm:text-6xl tracking-tight text-white">
                AIGNITE <span className="text-indigo-400">- 3.0</span>
              </h1>
              <p className="font-display text-lg sm:text-2xl font-semibold text-zinc-200">
                A 24-Hour Hackathon
              </p>
              <p className="text-xs sm:text-sm text-zinc-400 pt-1">
                Organized by the <span className="text-zinc-200 font-medium">{DEPT_NAME}</span>,{' '}
                {COLLEGE_NAME}.
              </p>
            </div>

            {/* Registrations Not Open Yet Banner */}
            <div className="pt-2">
              <div className="inline-flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/40">
                <div className="flex items-center gap-2.5 text-amber-300">
                  <Lock className="w-5 h-5 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-amber-200">
                      Registrations Are Not Open Yet
                    </p>
                    <p className="text-xs text-amber-200/80">
                      Online registrations start from <strong>January 5, 2027</strong>. Bookmark this page or scan the poster QR again on Jan 5.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Countdown to Jan 5, 2027 */}
            {countdown && (
              <div className="pt-2">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold mb-2">
                  Registrations Open In
                </p>
                <div className="grid grid-cols-4 gap-2 sm:gap-3 max-w-sm">
                  {[
                    ['Days', countdown.days],
                    ['Hours', countdown.hours],
                    ['Mins', countdown.minutes],
                    ['Secs', countdown.seconds],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-xl bg-obsidian/90 border border-hairline px-3 py-2.5 text-center"
                    >
                      <p className="font-mono font-bold text-xl sm:text-2xl text-white">
                        {String(value).padStart(2, '0')}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-zinc-400 mt-0.5">
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Key Hackathon Snapshot Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="card p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center gap-2 text-indigo-400">
              <Calendar className="w-4 h-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">Hackathon Dates</span>
            </div>
            <p className="font-display font-bold text-base sm:text-lg text-white">Jan 22 – 23, 2027</p>
            <p className="text-xs text-zinc-400">24-Hour Non-Stop Sprint</p>
          </div>

          <div className="card p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-400">
              <Users className="w-4 h-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">Team Size</span>
            </div>
            <p className="font-display font-bold text-base sm:text-lg text-white">Max 3 Members</p>
            <p className="text-xs text-zinc-400">Build &amp; pitch as a team</p>
          </div>

          <div className="card p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-400">
              <IndianRupee className="w-4 h-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">Registration Fee</span>
            </div>
            <p className="font-display font-bold text-base sm:text-lg text-white">₹200 / Person</p>
            <p className="text-xs text-zinc-400">Payable once registrations open</p>
          </div>

          <div className="card p-4 sm:p-5 space-y-1.5">
            <div className="flex items-center gap-2 text-sky-400">
              <Clock className="w-4 h-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">Registrations</span>
            </div>
            <p className="font-display font-bold text-base sm:text-lg text-white">Opens Jan 5, 2027</p>
            <p className="text-xs text-zinc-400">Coming soon on this portal</p>
          </div>
        </section>

        {/* Official Hackathon Themes */}
        <section className="space-y-4">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-white">
              Hackathon Themes
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Explore the six official innovation tracks for AIGNITE - 3.0 and start forming your ideas.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {THEMES.map((theme) => {
              const Icon = theme.icon;
              return (
                <div
                  key={theme.name}
                  className="card p-5 space-y-3 hover:border-indigo-500/40 transition-colors"
                >
                  <div className={`h-10 w-10 rounded-xl border flex items-center justify-center ${theme.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-white">{theme.name}</h3>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{theme.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Department & Leadership Info */}
        <section className="card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
              Organized By
            </p>
            <h3 className="font-display font-bold text-base sm:text-lg text-white">
              {DEPT_NAME}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-400">{COLLEGE_NAME}</p>
          </div>

          <div className="sm:text-right bg-obsidian/80 border border-hairline rounded-xl px-4 py-3 shrink-0">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">Head of Department</p>
            <p className="font-display font-bold text-sm sm:text-base text-white mt-0.5">
              {HOD_NAME}
            </p>
          </div>
        </section>
      </main>

      {/* Clean Footer with Discreet Staff/Admin Login */}
      <footer className="border-t border-hairline bg-obsidian/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <p>AIGNITE - 3.0 · {COLLEGE_NAME}</p>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-indigo-400 transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Staff / Admin Portal
          </Link>
        </div>
      </footer>
    </div>
  );
}
