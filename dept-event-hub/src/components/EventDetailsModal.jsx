import React from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function EventDetailsModal({
  event,
  onClose,
  onRegister,
  isRegistered = false,
  isLoggedIn = true,
}) {
  if (!event) return null;

  const rulesList = (event.rules || '')
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);

  const rounds = Array.isArray(event.rounds) ? event.rounds : [];
  const awards = Array.isArray(event.winnerAwards) ? event.winnerAwards : [];
  const cleanPhone = (phone) => (phone || '').replace(/\D/g, '').slice(-10);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="card w-full max-w-2xl p-6 my-8 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-indigo-400">
                {event.category || 'Event'}
              </span>
              <StatusBadge status={event.liveStatus || 'Scheduled'} />
              {event.registrationClosed && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                  Registrations Closed
                </span>
              )}
            </div>
            <h2 className="font-display font-bold text-xl text-white">{event.name}</h2>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-elevated"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Key Logistics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-lg bg-obsidian border border-hairline">
            <p className="text-zinc-500 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Date</p>
            <p className="text-zinc-100 font-medium mt-1">{event.eventDate || 'TBA'}</p>
          </div>
          <div className="p-3 rounded-lg bg-obsidian border border-hairline">
            <p className="text-zinc-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Time</p>
            <p className="text-zinc-100 font-medium mt-1">{event.startTime || 'TBA'}</p>
          </div>
          <div className="p-3 rounded-lg bg-obsidian border border-hairline">
            <p className="text-zinc-500 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> Venue</p>
            <p className="text-zinc-100 font-medium mt-1">{event.venue || 'TBA'}</p>
          </div>
          <div className="p-3 rounded-lg bg-obsidian border border-hairline">
            <p className="text-zinc-500 flex items-center gap-1"><IndianRupee className="w-3.5 h-3.5" /> Entry Fee</p>
            <p className="text-emerald-300 font-semibold mt-1">
              {event.feeType === 'Paid' ? `₹${event.feeAmount}` : 'Free'}
            </p>
          </div>
        </div>

        {/* Format Badges */}
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-elevated border border-hairline text-zinc-200 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-indigo-400" />
            {event.participationType === 'Team'
              ? `Team (${event.minTeamSize || 2}–${event.maxTeamSize || 4} Members)`
              : 'Solo Participation'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-elevated border border-hairline text-zinc-200">
            {event.scope === 'Intra-College' ? 'Intra-College Only' : 'Open to All Colleges (Inter-College)'}
          </span>
          {event.maxSeats > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-elevated border border-hairline text-zinc-300">
              Max Seats: {event.maxSeats}
            </span>
          )}
          {event.isHackathonMode && (
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
              Hackathon / Project Submission Enabled
            </span>
          )}
        </div>

        {/* About / Overview */}
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-indigo-400" /> About This Event
          </h3>
          <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-line bg-obsidian/70 border border-hairline rounded-lg p-3.5">
            {event.description || 'Details will be updated by the event coordinator shortly.'}
          </p>
        </div>

        {/* Rules & Regulations */}
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Rules & Regulations
          </h3>
          {rulesList.length > 0 ? (
            <ul className="space-y-2 bg-obsidian/70 border border-hairline rounded-lg p-3.5">
              {rulesList.map((rule, idx) => (
                <li key={idx} className="text-sm text-zinc-200 flex items-start gap-2.5">
                  <span className="text-xs font-mono text-indigo-400 mt-0.5">{idx + 1}.</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-zinc-500 bg-obsidian/70 border border-hairline rounded-lg p-3.5">
              Standard department event rules apply. Bring your college ID card and digital event pass.
            </p>
          )}
        </div>

        {/* Eligibility / Requirements (Optional) */}
        {event.eligibility && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Eligibility & What to Bring
            </h3>
            <p className="text-sm text-zinc-200 whitespace-pre-line bg-obsidian/70 border border-hairline rounded-lg p-3.5">
              {event.eligibility}
            </p>
          </div>
        )}

        {/* Rounds & Prizes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-lg bg-obsidian/70 border border-hairline">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 mb-2">
              <Award className="w-3.5 h-3.5 text-indigo-400" /> Format & Rounds
            </h3>
            {event.hasRounds && rounds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {rounds.map((r, i) => (
                  <span key={i} className="text-xs px-2 py-0.5 rounded bg-elevated border border-hairline text-zinc-200">
                    {i + 1}. {r}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-300">Single-stage event — Direct Winners declared.</p>
            )}
          </div>

          <div className="p-3.5 rounded-lg bg-obsidian/70 border border-hairline">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 mb-2">
              <Trophy className="w-3.5 h-3.5 text-amber-400" /> Prizes & Awards
            </h3>
            {event.prizesInfo ? (
              <p className="text-xs text-zinc-200 whitespace-pre-line">{event.prizesInfo}</p>
            ) : awards.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {awards.map((a, i) => (
                  <span key={i} className="text-xs px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                    {a}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-300">Merit & Participation E-Certificates with QR verification.</p>
            )}
          </div>
        </div>

        {/* Coordinator Contact Info */}
        {(event.facultyContactName || event.facultyContactPhone || event.facultyContactEmail || event.studentContactName) && (
          <div className="p-3.5 rounded-lg bg-obsidian/70 border border-hairline space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Event Coordinators & Contacts
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {(event.facultyContactName || event.facultyContactPhone || event.facultyContactEmail) && (
                <div className="space-y-1">
                  <p className="text-zinc-500">Faculty Coordinator</p>
                  <p className="text-zinc-100 font-medium">{event.facultyContactName || 'Department Faculty'}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {event.facultyContactPhone && (
                      <>
                        <a
                          href={`tel:${event.facultyContactPhone}`}
                          className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                        >
                          <Phone className="w-3 h-3" /> {event.facultyContactPhone}
                        </a>
                        {cleanPhone(event.facultyContactPhone).length === 10 && (
                          <a
                            href={`https://wa.me/91${cleanPhone(event.facultyContactPhone)}?text=${encodeURIComponent(`Hello, I have a query about ${event.name}.`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                          >
                            <MessageCircle className="w-3 h-3" /> WhatsApp
                          </a>
                        )}
                      </>
                    )}
                    {event.facultyContactEmail && (
                      <a
                        href={`mailto:${event.facultyContactEmail}`}
                        className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
                      >
                        <Mail className="w-3 h-3" /> {event.facultyContactEmail}
                      </a>
                    )}
                  </div>
                </div>
              )}

              {(event.studentContactName || event.studentContactPhone) && (
                <div className="space-y-1">
                  <p className="text-zinc-500">Student Coordinator</p>
                  <p className="text-zinc-100 font-medium">{event.studentContactName || 'Student Lead'}</p>
                  {event.studentContactPhone && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={`tel:${event.studentContactPhone}`}
                        className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300"
                      >
                        <Phone className="w-3 h-3" /> {event.studentContactPhone}
                      </a>
                      {cleanPhone(event.studentContactPhone).length === 10 && (
                        <a
                          href={`https://wa.me/91${cleanPhone(event.studentContactPhone)}?text=${encodeURIComponent(`Hello, I have a query about ${event.name}.`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                        >
                          <MessageCircle className="w-3 h-3" /> WhatsApp
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer CTA */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-hairline">
          <button onClick={onClose} className="btn-secondary text-xs">
            Close
          </button>
          {isRegistered ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 rounded-lg">
              <CheckCircle2 className="w-4 h-4" /> Already Registered
            </span>
          ) : event.registrationClosed ? (
            <button disabled className="btn-secondary text-xs opacity-60 cursor-not-allowed">
              Registrations Closed
            </button>
          ) : (
            <button onClick={() => onRegister(event)} className="btn-primary text-xs">
              {isLoggedIn ? 'Proceed to Register' : 'Sign In / Create Account to Register'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
