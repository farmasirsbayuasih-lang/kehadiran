import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, RotateCcw, Upload, X } from 'lucide-react';
import {
  AttendanceEntry,
  JABATAN_OPTIONS,
  UNIT_DEPO_OPTIONS,
} from '../types/attendance';

interface SignaturePadModalProps {
  entry: AttendanceEntry | null;
  customUnits: string[];
  onClose: () => void;
  onSave: (updated: {
    entryId: string;
    nama: string;
    unit: string;
    jabatan: string;
    signatureDataUrl: string | null;
  }) => void;
  onAddCustomUnit: (unitName: string) => void;
}

interface Stroke {
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

function trimSignatureCanvas(source: HTMLCanvasElement): string {
  const ctx = source.getContext('2d');
  if (!ctx) return source.toDataURL('image/png');
  const { width, height } = source;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX === -1 || maxY === -1) {
    return source.toDataURL('image/png');
  }

  const pad = 14;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + pad * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(120, sw);
  out.height = Math.max(48, sh);
  const outCtx = out.getContext('2d');
  if (!outCtx) return source.toDataURL('image/png');

  const offsetX = Math.max(0, (out.width - sw) / 2);
  const offsetY = Math.max(0, (out.height - sh) / 2);
  outCtx.drawImage(source, sx, sy, sw, sh, offsetX, offsetY, sw, sh);
  return out.toDataURL('image/png');
}

export const SignaturePadModal: React.FC<SignaturePadModalProps> = ({
  entry,
  customUnits,
  onClose,
  onSave,
  onAddCustomUnit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  const [nama, setNama] = useState('');
  const [unit, setUnit] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [penColor, setPenColor] = useState<'#0f172a' | '#1e3a8a'>('#0f172a');
  const [penWidth, setPenWidth] = useState<number>(2.6);
  const [hasInk, setHasInk] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [showCustomUnitInput, setShowCustomUnitInput] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');

  const allUnits = Array.from(new Set([...UNIT_DEPO_OPTIONS, ...customUnits]));

  useEffect(() => {
    if (!entry) return;
    setNama(entry.nama);
    setUnit(entry.unit);
    setJabatan(entry.jabatan);
    setShowCustomUnitInput(false);
    setNewUnitName('');
    strokesRef.current = [];
    activeStrokeRef.current = null;
    if (entry.signatureDataUrl) {
      setUploadedPreview(entry.signatureDataUrl);
      setHasInk(true);
    } else {
      setUploadedPreview(null);
      setHasInk(false);
    }
  }, [entry]);

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawStroke = (stroke: Stroke) => {
      if (stroke.points.length === 0) return;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;

      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length - 1; i += 1) {
        const curr = stroke.points[i];
        const next = stroke.points[i + 1];
        const midX = (curr.x + next.x) / 2;
        const midY = (curr.y + next.y) / 2;
        ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    };

    for (const s of strokesRef.current) {
      drawStroke(s);
    }
    if (activeStrokeRef.current) {
      drawStroke(activeStrokeRef.current);
    }
  };

  useEffect(() => {
    if (!entry || uploadedPreview) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const setup = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.max(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      redrawCanvas();
    };

    setup();
    window.addEventListener('resize', setup);
    return () => window.removeEventListener('resize', setup);
  }, [entry, uploadedPreview]);

  useEffect(() => {
    if (!entry) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [entry, onClose]);

  if (!entry) return null;

  const getPointerPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (uploadedPreview) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getPointerPoint(e);
    activeStrokeRef.current = {
      color: penColor,
      width: penWidth,
      points: [pt],
    };
    setHasInk(true);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getPointerPoint(e);
    activeStrokeRef.current.points.push(pt);
    redrawCanvas();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeStrokeRef.current) {
      strokesRef.current.push(activeStrokeRef.current);
      activeStrokeRef.current = null;
    }
    redrawCanvas();
  };

  const handleClear = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setUploadedPreview(null);
    setHasInk(false);
    setTimeout(redrawCanvas, 0);
  };

  const handleUndo = () => {
    if (uploadedPreview) {
      handleClear();
      return;
    }
    strokesRef.current.pop();
    setHasInk(strokesRef.current.length > 0);
    redrawCanvas();
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const img = new Image();
        img.onload = () => {
          const maxW = 600;
          const maxH = 260;
          const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(120, Math.round(img.width * ratio));
          canvas.height = Math.max(48, Math.round(img.height * ratio));
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setUploadedPreview(canvas.toDataURL('image/png'));
          setHasInk(true);
        };
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddUnit = () => {
    const trimmed = newUnitName.trim().toUpperCase();
    if (!trimmed) return;
    onAddCustomUnit(trimmed);
    setUnit(trimmed);
    setNewUnitName('');
    setShowCustomUnitInput(false);
  };

  const handleSave = () => {
    let finalSig: string | null = null;
    if (uploadedPreview) {
      finalSig = uploadedPreview;
    } else if (strokesRef.current.length > 0 && canvasRef.current) {
      finalSig = trimSignatureCanvas(canvasRef.current);
    }

    onSave({
      entryId: entry.id,
      nama: nama.trim() || entry.nama,
      unit,
      jabatan,
      signatureDataUrl: finalSig,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sig-modal-title"
        className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="sig-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Tanda Tangan Kehadiran
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Lengkapi data Unit / Depo, Jabatan, lalu bubuhkan tanda tangan di kolom bawah.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Nama Pegawai
              </label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                placeholder="Nama lengkap beserta gelar"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Unit / Depo
                </label>
                <button
                  type="button"
                  onClick={() => setShowCustomUnitInput((prev) => !prev)}
                  className="text-xs font-medium text-navy-800 hover:underline whitespace-nowrap"
                >
                  {showCustomUnitInput ? 'Pilih daftar' : '+ Unit lain'}
                </button>
              </div>
              {showCustomUnitInput ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newUnitName}
                    onChange={(e) => setNewUnitName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddUnit();
                      }
                    }}
                    placeholder="Contoh: GUDANG FARMASI"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm uppercase text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  />
                  <button
                    type="button"
                    onClick={handleAddUnit}
                    className="rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-navy-900 whitespace-nowrap shrink-0"
                  >
                    Pakai
                  </button>
                </div>
              ) : (
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                >
                  <option value="">-- Pilih Unit / Depo --</option>
                  {allUnits.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Jabatan
              </label>
              <select
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              >
                <option value="">-- Pilih Jabatan --</option>
                {JABATAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">
                Area Tanda Tangan
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => setPenColor('#0f172a')}
                    title="Tinta hitam"
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      penColor === '#0f172a'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Hitam
                  </button>
                  <button
                    type="button"
                    onClick={() => setPenColor('#1e3a8a')}
                    title="Tinta biru"
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      penColor === '#1e3a8a'
                        ? 'bg-white text-blue-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Biru
                  </button>
                </div>

                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {[
                    { label: 'Tipis', val: 1.8 },
                    { label: 'Sedang', val: 2.6 },
                    { label: 'Tebal', val: 3.6 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setPenWidth(opt.val)}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        penWidth === opt.val
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleUploadImage}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Unggah TTD
                </button>
              </div>
            </div>

            <div className="relative h-48 w-full overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50/70">
              {uploadedPreview ? (
                <div className="flex h-full w-full flex-col items-center justify-center bg-white p-4">
                  <img
                    src={uploadedPreview}
                    alt="Pratinjau tanda tangan"
                    className="max-h-36 max-w-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={handleClear}
                    className="mt-2 text-xs font-medium text-navy-800 hover:underline"
                  >
                    Ganti dengan gambar ulang di kanvas
                  </button>
                </div>
              ) : (
                <>
                  <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    className="h-full w-full cursor-crosshair touch-none bg-white"
                  />
                  {!hasInk && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                      <span className="text-sm">
                        Goreskan tanda tangan dengan mouse, stylus, atau jari
                      </span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute right-8 bottom-7 left-8 border-b border-slate-200" />
                </>
              )}
            </div>

            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!hasInk}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Urungkan
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={!hasInk}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Hapus TTD
                </button>
              </div>
              <span className="text-xs text-slate-500">
                Kosongkan area bila hanya ingin memperbarui Unit/Jabatan
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/60 px-6 py-4 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-navy-900 whitespace-nowrap"
          >
            <Check className="h-4 w-4" />
            Simpan Kehadiran
          </button>
        </div>
      </div>
    </div>
  );
};
