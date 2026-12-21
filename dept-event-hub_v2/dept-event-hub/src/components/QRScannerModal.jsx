import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CheckCircle2, Search, X } from 'lucide-react';
import { apiRequest } from '../lib/api';

const CARD_COLORS = {
  green: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200',
  amber: 'border-amber-500/60 bg-amber-500/10 text-amber-200',
  blue: 'border-sky-500/60 bg-sky-500/10 text-sky-200',
  red: 'border-rose-500/60 bg-rose-500/10 text-rose-200',
};

export default function QRScannerModal({ open, subEventId, eventName, onClose }) {
  const scannerRef = useRef(null);
  const [autoCheckIn, setAutoCheckIn] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const [cameraError, setCameraError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    const qr = new Html5Qrcode('qr-reader-region');
    scannerRef.current = qr;
    setCameraError('');

    qr.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      async (decodedText) => {
        if (busy) return;
        await handleVerifyToken(decodedText);
      },
      () => {}
    ).catch(() => {
      setCameraError('Camera unavailable. Use the Manual Pass ID lookup below.');
    });

    return () => {
      qr.stop().catch(() => {});
    };
  }, [open, subEventId]);

  async function handleVerifyToken(token) {
    if (!token.trim()) return;
    setBusy(true);
    try {
      const res = await apiRequest('/api/checkin/scan', {
        method: 'POST',
        body: { subEventId, passToken: token.trim(), autoCheckIn },
      });
      setScanResult(res);
    } catch (err) {
      setScanResult({ cardColor: 'red', title: 'Error', message: err.message, registration: null });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmPresent() {
    if (!scanResult?.registration?.registrationId) return;
    setBusy(true);
    try {
      await apiRequest('/api/checkin/mark-attendance', {
        method: 'POST',
        body: { registrationId: scanResult.registration.registrationId, attendanceStatus: 'Present' },
      });
      setScanResult((prev) => ({
        ...prev,
        cardColor: 'green',
        title: 'Checked In Successfully',
        message: `${prev.registration.studentName} is now marked Present.`,
        registration: { ...prev.registration, attendanceStatus: 'Present' },
      }));
    } catch (err) {
      setScanResult((prev) => ({ ...prev, cardColor: 'red', message: err.message }));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="card w-full max-w-md p-5">
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="font-display font-semibold text-white text-sm">QR Check-In Scanner</h3>
              <p className="text-xs text-zinc-400">{eventName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="mt-3 flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={autoCheckIn}
            onChange={(e) => setAutoCheckIn(e.target.checked)}
            className="rounded border-hairline bg-obsidian"
          />
          Instant Auto Check-In on valid green scan (for fast queues)
        </label>

        <div id="qr-reader-region" className="mt-3 rounded-lg overflow-hidden bg-black min-h-[220px]" />
        {cameraError && <p className="mt-2 text-xs text-amber-400">{cameraError}</p>}

        {/* Manual Pass ID fallback */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleVerifyToken(manualToken);
          }}
          className="mt-3 flex gap-2"
        >
          <input
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="Manual Pass ID (e.g. PASS-8F3A9C)"
            className="input-dark text-xs"
          />
          <button type="submit" className="btn-secondary !px-3" disabled={busy}>
            <Search className="w-4 h-4" />
          </button>
        </form>

        {/* Color-Coded Validation Result */}
        {scanResult && (
          <div className={`mt-4 rounded-xl border p-4 ${CARD_COLORS[scanResult.cardColor] || CARD_COLORS.red}`}>
            <p className="font-display font-semibold text-sm">{scanResult.title}</p>
            <p className="text-xs mt-1 opacity-90">{scanResult.message}</p>

            {scanResult.registration && (
              <div className="mt-3 pt-3 border-t border-white/10 text-xs space-y-1">
                <p><strong>Name:</strong> {scanResult.registration.studentName}</p>
                <p><strong>Roll No:</strong> {scanResult.registration.rollNumber} ({scanResult.registration.department})</p>
                <p><strong>College:</strong> {scanResult.registration.collegeName}</p>
                <p><strong>Team:</strong> {scanResult.registration.teamName || 'Solo'}</p>
              </div>
            )}

            {scanResult.cardColor === 'green' &&
              scanResult.registration?.attendanceStatus !== 'Present' && (
                <button
                  onClick={handleConfirmPresent}
                  disabled={busy}
                  className="btn-success w-full mt-3"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Check-In (Mark Present)</span>
                </button>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
