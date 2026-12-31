import React, { useRef } from 'react';
import { Download, X } from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { toPng } from 'html-to-image';
import StatusBadge from './StatusBadge';

export default function EventPassModal({ open, registration, event, onClose }) {
  const passRef = useRef(null);
  if (!open || !registration) return null;

  async function handleDownloadPass() {
    if (!passRef.current) return;
    const dataUrl = await toPng(passRef.current, { backgroundColor: '#09090B', pixelRatio: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${registration.passToken}_EventPass.png`;
    a.click();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-end mb-2">
          <button onClick={onClose} className="btn-secondary !p-2">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          ref={passRef}
          className="rounded-2xl border border-indigo-500/40 bg-gradient-to-b from-[#131620] to-[#09090B] p-6 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-indigo-400 font-semibold">
                Official Event Pass
              </p>
              <h3 className="font-display font-bold text-lg text-white mt-0.5">
                {registration.subEventName}
              </h3>
            </div>
            <StatusBadge status={event?.liveStatus || 'Not Started'} />
          </div>

          <div className="mt-5 flex justify-center">
            <div className="bg-white p-3 rounded-xl">
              <QRCodeCanvas value={registration.passToken} size={172} level="H" />
            </div>
          </div>

          <p className="text-center font-mono text-sm tracking-widest text-indigo-300 mt-3">
            {registration.passToken}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 text-xs border-t border-hairline pt-4">
            <div>
              <p className="text-zinc-500">Participant</p>
              <p className="text-zinc-100 font-medium mt-0.5">{registration.studentName}</p>
            </div>
            <div>
              <p className="text-zinc-500">Roll Number</p>
              <p className="text-zinc-100 font-mono mt-0.5">{registration.rollNumber}</p>
            </div>
            <div className="col-span-2">
              <p className="text-zinc-500">College</p>
              <p className="text-zinc-100 mt-0.5">{registration.collegeName}</p>
            </div>
            <div>
              <p className="text-zinc-500">Start Time</p>
              <p className="text-zinc-100 font-medium mt-0.5">{event?.startTime || registration.eventStartTime || 'TBA'}</p>
            </div>
            <div>
              <p className="text-zinc-500">Venue</p>
              <p className="text-zinc-100 font-medium mt-0.5">{event?.venue || 'TBA'}</p>
            </div>
            {registration.teamName && registration.teamName !== 'Solo' && (
              <div className="col-span-2">
                <p className="text-zinc-500">Team</p>
                <p className="text-indigo-300 font-medium mt-0.5">
                  {registration.teamName} {registration.teamCode ? `(${registration.teamCode})` : ''}
                </p>
              </div>
            )}
          </div>
        </div>

        <button onClick={handleDownloadPass} className="btn-primary w-full mt-3">
          <Download className="w-4 h-4" />
          <span>Download Offline Pass (PNG)</span>
        </button>
      </div>
    </div>
  );
}
