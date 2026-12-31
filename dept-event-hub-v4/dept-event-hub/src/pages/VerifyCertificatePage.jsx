import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, ShieldAlert } from 'lucide-react';

export default function VerifyCertificatePage() {
  const { certId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/certificates/verify/${encodeURIComponent(certId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Certificate not found or invalid.');
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [certId]);

  return (
    <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
      <div className="card w-full max-w-md p-6 text-center space-y-4">
        {data ? (
          <>
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <div>
              <p className="text-xs uppercase tracking-widest text-emerald-400 font-semibold">
                Verified Official Certificate
              </p>
              <h1 className="font-display font-bold text-xl text-white mt-1">
                {data.studentName}
              </h1>
              <p className="text-xs text-zinc-400 mt-0.5">{data.collegeName}</p>
            </div>
            <div className="p-4 rounded-xl bg-obsidian border border-hairline text-left text-xs space-y-2">
              <p><span className="text-zinc-500">Event:</span> <strong className="text-white">{data.eventName}</strong></p>
              <p><span className="text-zinc-500">Award / Status:</span> <strong className="text-amber-300">{data.award}</strong></p>
              <p><span className="text-zinc-500">Team:</span> <span className="text-zinc-200">{data.teamName}</span></p>
              <p><span className="text-zinc-500">Certificate ID:</span> <span className="font-mono text-indigo-300">{data.certificateId}</span></p>
            </div>
          </>
        ) : error ? (
          <>
            <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
            <h1 className="font-display font-bold text-lg text-white">Verification Failed</h1>
            <p className="text-xs text-zinc-400">{error}</p>
          </>
        ) : (
          <p className="text-sm text-zinc-400">Verifying certificate...</p>
        )}
      </div>
    </div>
  );
}
