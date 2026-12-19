import React, { useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Save, Upload } from 'lucide-react';
import { db } from '../firebase';
import { uploadToCloudinary } from '../lib/cloudinary';

const DEFAULT_FIELDS = {
  studentName: { label: 'Student Name', sample: 'Shaik Raheem', xPct: 50, yPct: 45, fontSize: 44, color: '#111827', align: 'center', enabled: true },
  collegeName: { label: 'College Name', sample: 'PSCMR College of Engineering', xPct: 50, yPct: 54, fontSize: 28, color: '#374151', align: 'center', enabled: true },
  eventName: { label: 'Event Name', sample: 'Coding & Decoding — Neural Tornado', xPct: 50, yPct: 63, fontSize: 30, color: '#1E3A8A', align: 'center', enabled: true },
  award: { label: 'Award / Position', sample: 'Secured 1st Place (Winner)', xPct: 50, yPct: 71, fontSize: 28, color: '#B45309', align: 'center', enabled: true },
  date: { label: 'Event Date', sample: 'December 2026', xPct: 24, yPct: 84, fontSize: 22, color: '#374151', align: 'center', enabled: true },
  qrCode: { label: 'Verification QR', sample: 'QR', xPct: 86, yPct: 82, sizePct: 11, enabled: true },
};

export default function CertificateDesigner({ subEventId, eventName }) {
  const [templateType, setTemplateType] = useState('participation'); // participation | merit
  const [templateUrl, setTemplateUrl] = useState('');
  const [fields, setFields] = useState(DEFAULT_FIELDS);
  const [activeKey, setActiveKey] = useState('studentName');
  const [status, setStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!subEventId) return;
    getDoc(doc(db, 'certificateTemplates', `${subEventId}_${templateType}`)).then((snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setTemplateUrl(d.templateUrl || '');
        setFields({ ...DEFAULT_FIELDS, ...(d.fields || {}) });
      } else {
        setTemplateUrl('');
        setFields(DEFAULT_FIELDS);
      }
    });
  }, [subEventId, templateType]);

  async function handleUploadTemplate(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatus('');
    try {
      const url = await uploadToCloudinary(file);
      setTemplateUrl(url);
      setStatus('Template PNG uploaded. Click on the preview to position the selected field.');
    } catch (err) {
      setStatus(err.message);
    } finally {
      setUploading(false);
    }
  }

  function handleCanvasClick(e) {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setFields((prev) => ({
      ...prev,
      [activeKey]: { ...prev[activeKey], xPct, yPct },
    }));
  }

  async function handleSaveTemplate() {
    if (!templateUrl) {
      setStatus('Upload a blank Canva PNG template first.');
      return;
    }
    await setDoc(doc(db, 'certificateTemplates', `${subEventId}_${templateType}`), {
      subEventId,
      templateType,
      templateUrl,
      fields,
      updatedAt: new Date().toISOString(),
    });
    setStatus(`Saved ${templateType} template for ${eventName}.`);
  }

  const activeField = fields[activeKey];

  return (
    <div className="card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-semibold text-white">Visual Certificate Designer</h3>
          <p className="text-xs text-zinc-400">
            Upload your blank Canva PNG, select a field, and click on the certificate to position it.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={templateType}
            onChange={(e) => setTemplateType(e.target.value)}
            className="input-dark !w-auto text-xs"
          >
            <option value="participation">Participation Template</option>
            <option value="merit">Merit / Winner Template</option>
          </select>

          <label className="btn-secondary cursor-pointer text-xs">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload Canva PNG'}</span>
            <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleUploadTemplate} />
          </label>

          <button onClick={handleSaveTemplate} className="btn-primary text-xs">
            <Save className="w-3.5 h-3.5" />
            <span>Save Template</span>
          </button>
        </div>
      </div>

      {status && <p className="text-xs text-indigo-300">{status}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Field Selector & Styling */}
        <div className="space-y-3">
          <p className="text-xs font-medium text-zinc-400 uppercase tracking-wider">Fields</p>
          <div className="space-y-1.5">
            {Object.entries(fields).map(([key, cfg]) => (
              <button
                key={key}
                onClick={() => setActiveKey(key)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs border transition-colors ${
                  activeKey === key
                    ? 'bg-indigo-600/20 border-indigo-500 text-white'
                    : 'bg-elevated border-hairline text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{cfg.label}</span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {cfg.xPct}%, {cfg.yPct}%
                  </span>
                </div>
              </button>
            ))}
          </div>

          {activeField && (
            <div className="p-3 rounded-lg bg-elevated border border-hairline space-y-2.5 text-xs">
              <label className="flex items-center gap-2 text-zinc-300">
                <input
                  type="checkbox"
                  checked={activeField.enabled}
                  onChange={(e) =>
                    setFields((p) => ({ ...p, [activeKey]: { ...p[activeKey], enabled: e.target.checked } }))
                  }
                />
                Show on certificate
              </label>

              {activeKey !== 'qrCode' ? (
                <>
                  <div>
                    <label className="text-zinc-400">Font Size</label>
                    <input
                      type="number"
                      value={activeField.fontSize}
                      onChange={(e) =>
                        setFields((p) => ({
                          ...p,
                          [activeKey]: { ...p[activeKey], fontSize: Number(e.target.value) },
                        }))
                      }
                      className="input-dark mt-1 !py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-400">Text Color</label>
                    <input
                      type="color"
                      value={activeField.color}
                      onChange={(e) =>
                        setFields((p) => ({ ...p, [activeKey]: { ...p[activeKey], color: e.target.value } }))
                      }
                      className="w-full h-8 rounded bg-transparent cursor-pointer mt-1"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="text-zinc-400">QR Width (%)</label>
                  <input
                    type="number"
                    value={activeField.sizePct || 11}
                    onChange={(e) =>
                      setFields((p) => ({
                        ...p,
                        qrCode: { ...p.qrCode, sizePct: Number(e.target.value) },
                      }))
                    }
                    className="input-dark mt-1 !py-1.5 text-xs"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Preview Canvas */}
        <div className="lg:col-span-3">
          {templateUrl ? (
            <div
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="relative w-full rounded-xl overflow-hidden border border-hairline cursor-crosshair select-none bg-black"
            >
              <img src={templateUrl} alt="Certificate Template" className="w-full h-auto block" />
              {Object.entries(fields).map(([key, cfg]) => {
                if (!cfg.enabled) return null;
                const isSelected = key === activeKey;
                return (
                  <div
                    key={key}
                    style={{
                      left: `${cfg.xPct}%`,
                      top: `${cfg.yPct}%`,
                      transform: 'translate(-50%, -50%)',
                      color: cfg.color || '#111827',
                    }}
                    className={`absolute px-2 py-0.5 rounded whitespace-nowrap pointer-events-none ${
                      isSelected ? 'ring-2 ring-indigo-500 bg-indigo-500/15' : 'bg-white/40'
                    }`}
                  >
                    {key === 'qrCode' ? (
                      <div className="w-12 h-12 bg-white border-2 border-black flex items-center justify-center text-[10px] font-mono text-black">
                        QR
                      </div>
                    ) : (
                      <span className="font-semibold text-xs sm:text-sm">{cfg.sample}</span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-72 rounded-xl border border-dashed border-hairline flex items-center justify-center text-sm text-zinc-500">
              Upload your blank Canva PNG template to place dynamic certificate fields.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
