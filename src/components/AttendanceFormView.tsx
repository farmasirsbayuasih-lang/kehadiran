import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Eraser,
  RotateCcw,
  Search,
  Send,
  Upload,
} from 'lucide-react';
import {
  AttendanceEntry,
  DEFAULT_KOP_URL,
  JABATAN_OPTIONS,
  MasterStaff,
  MeetingInfo,
  UNIT_DEPO_OPTIONS,
} from '../types/attendance';

interface AttendanceFormViewProps {
  meeting: MeetingInfo;
  masterStaff: MasterStaff[];
  customUnits: string[];
  existingResponses: AttendanceEntry[];
  onSubmit: (payload: {
    staffId?: string;
    nama: string;
    jabatan: string;
    unit: string;
    signatureDataUrl: string;
    isGuest: boolean;
  }) => void;
  onAddCustomUnit: (unitName: string) => void;
  onGoToResponses: () => void;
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

export const AttendanceFormView: React.FC<AttendanceFormViewProps> = ({
  meeting,
  masterStaff,
  customUnits,
  existingResponses,
  onSubmit,
  onAddCustomUnit,
  onGoToResponses,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  // Form fields in exact order requested: NAMA -> JABATAN -> UNIT / DEPO -> TANDA TANGAN
  const [selectedStaffId, setSelectedStaffId] = useState<string | undefined>(undefined);
  const [nameInput, setNameInput] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [jabatan, setJabatan] = useState('');
  const [unit, setUnit] = useState('');
  const [useCustomUnit, setUseCustomUnit] = useState(false);
  const [customUnitInput, setCustomUnitInput] = useState('');

  // Signature state
  const [penColor, setPenColor] = useState<'#0f172a' | '#1e3a8a'>('#0f172a');
  const [hasInk, setHasInk] = useState(false);
  const [uploadedSig, setUploadedSig] = useState<string | null>(null);

  // Validation & confirmation state
  const [errors, setErrors] = useState<{
    nama?: string;
    jabatan?: string;
    unit?: string;
    ttd?: string;
  }>({});
  const [submittedRecord, setSubmittedRecord] = useState<{
    nama: string;
    jabatan: string;
    unit: string;
    isUpdate: boolean;
  } | null>(null);

  const allUnits = useMemo(
    () => Array.from(new Set([...UNIT_DEPO_OPTIONS, ...customUnits])),
    [customUnits]
  );

  const filteredStaff = useMemo(() => {
    const q = nameInput.trim().toLowerCase();
    if (!q) return masterStaff;
    return masterStaff.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        s.defaultJabatan.toLowerCase().includes(q) ||
        s.defaultUnit.toLowerCase().includes(q)
    );
  }, [masterStaff, nameInput]);

  const signedStaffIds = useMemo(() => {
    return new Set(
      existingResponses
        .filter((e) => Boolean(e.signatureDataUrl) && e.staffId)
        .map((e) => e.staffId as string)
    );
  }, [existingResponses]);

  const alreadySignedMatch = useMemo(() => {
    if (selectedStaffId) {
      return existingResponses.find(
        (e) => e.staffId === selectedStaffId && Boolean(e.signatureDataUrl)
      );
    }
    const clean = nameInput.trim().toLowerCase();
    if (!clean) return undefined;
    return existingResponses.find(
      (e) => e.nama.trim().toLowerCase() === clean && Boolean(e.signatureDataUrl)
    );
  }, [existingResponses, selectedStaffId, nameInput]);

  // Close autocomplete on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

    for (const s of strokesRef.current) drawStroke(s);
    if (activeStrokeRef.current) drawStroke(activeStrokeRef.current);
  };

  useEffect(() => {
    if (submittedRecord || uploadedSig) return;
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
  }, [submittedRecord, uploadedSig]);

  const handleSelectMasterStaff = (staff: MasterStaff) => {
    setSelectedStaffId(staff.id);
    setNameInput(staff.nama);
    setDropdownOpen(false);
    if (staff.defaultJabatan) setJabatan(staff.defaultJabatan);
    if (staff.defaultUnit) {
      setUseCustomUnit(false);
      setCustomUnitInput('');
      setUnit(staff.defaultUnit);
    } else {
      setUnit('');
    }
    setErrors((prev) => ({
      ...prev,
      nama: undefined,
      jabatan: staff.defaultJabatan ? undefined : prev.jabatan,
      unit: staff.defaultUnit ? undefined : prev.unit,
    }));
  };

  const getPointerPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (uploadedSig) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    activeStrokeRef.current = {
      color: penColor,
      width: 2.5,
      points: [getPointerPoint(e)],
    };
    setHasInk(true);
    setErrors((prev) => ({ ...prev, ttd: undefined }));
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(getPointerPoint(e));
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

  const clearSignature = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setUploadedSig(null);
    setHasInk(false);
    setTimeout(redrawCanvas, 0);
  };

  const undoSignature = () => {
    if (uploadedSig) {
      clearSignature();
      return;
    }
    strokesRef.current.pop();
    setHasInk(strokesRef.current.length > 0);
    redrawCanvas();
  };

  const handleUploadSig = (e: React.ChangeEvent<HTMLInputElement>) => {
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
          const c = document.createElement('canvas');
          c.width = Math.max(120, Math.round(img.width * ratio));
          c.height = Math.max(48, Math.round(img.height * ratio));
          const ctx = c.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, c.width, c.height);
          setUploadedSig(c.toDataURL('image/png'));
          setHasInk(true);
          setErrors((prev) => ({ ...prev, ttd: undefined }));
        };
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const resetForm = () => {
    setSelectedStaffId(undefined);
    setNameInput('');
    setDropdownOpen(false);
    setJabatan('');
    setUnit('');
    setUseCustomUnit(false);
    setCustomUnitInput('');
    clearSignature();
    setErrors({});
    setSubmittedRecord(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const finalUnit = useCustomUnit ? customUnitInput.trim().toUpperCase() : unit.trim();
    const nextErrors: typeof errors = {};

    if (!cleanName) {
      nextErrors.nama = 'Silakan pilih atau ketik nama Anda.';
    }
    if (!jabatan) {
      nextErrors.jabatan = 'Silakan pilih jabatan Anda.';
    }
    if (!finalUnit) {
      nextErrors.unit = 'Silakan pilih atau isi Unit / Depo.';
    }
    if (!uploadedSig && strokesRef.current.length === 0) {
      nextErrors.ttd = 'Silakan bubuhkan tanda tangan Anda.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (useCustomUnit && finalUnit) {
      onAddCustomUnit(finalUnit);
    }

    let finalSig = '';
    if (uploadedSig) {
      finalSig = uploadedSig;
    } else if (canvasRef.current) {
      finalSig = trimSignatureCanvas(canvasRef.current);
    }

    const isUpdate = Boolean(alreadySignedMatch);

    onSubmit({
      staffId: selectedStaffId,
      nama: cleanName,
      jabatan,
      unit: finalUnit,
      signatureDataUrl: finalSig,
      isGuest: !selectedStaffId,
    });

    setSubmittedRecord({
      nama: cleanName,
      jabatan,
      unit: finalUnit,
      isUpdate,
    });
  };

  const kopSrc = meeting.customKopDataUrl || DEFAULT_KOP_URL;

  if (submittedRecord) {
    return (
      <div className="mx-auto max-w-[680px] space-y-4">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="h-2.5 w-full bg-[#2B4C7E]" />
          <div className="p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {submittedRecord.isUpdate
                ? 'Kehadiran Berhasil Diperbarui'
                : 'Terima Kasih, Kehadiran Tercatat'}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Tanggapan Anda untuk <span className="font-medium text-slate-800">{meeting.acara}</span> telah tersimpan.
            </p>

            <div className="mx-auto mt-6 max-w-md rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-left text-sm">
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Nama</dt>
                  <dd className="text-right font-medium text-slate-900">
                    {submittedRecord.nama}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Jabatan</dt>
                  <dd className="text-right text-slate-800">
                    {submittedRecord.jabatan}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Unit / Depo</dt>
                  <dd className="text-right text-slate-800">
                    {submittedRecord.unit}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg bg-navy-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 whitespace-nowrap"
              >
                Isi Tanggapan Lain
              </button>
              <button
                type="button"
                onClick={onGoToResponses}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                Lihat Rekap & Unduh
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-[680px] space-y-4 pb-10">
      {/* Header Card with Official KOP (Google Form Top Banner) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="h-2.5 w-full bg-[#2B4C7E]" />
        <div className="border-b border-slate-100 bg-white px-6 pt-5 pb-4">
          <img
            src={kopSrc}
            alt="KOP Resmi RSUD Bayu Asih Purwakarta"
            className="block h-auto w-full object-contain"
            referrerPolicy="no-referrer"
          />
        </div>
        <div className="px-6 py-5 sm:px-7">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {meeting.judulDokumen || 'DAFTAR HADIR'} — {meeting.acara}
          </h1>
          <div className="mt-3 space-y-1 text-sm text-slate-600">
            <p>
              <span className="inline-block w-20 text-slate-500">Hari / Tgl</span>
              <span>
                : {meeting.hari}, {meeting.tanggalDisplay}
              </span>
            </p>
            <p>
              <span className="inline-block w-20 text-slate-500">Waktu</span>
              <span>: {meeting.waktu}</span>
            </p>
            <p>
              <span className="inline-block w-20 text-slate-500">Tempat</span>
              <span className="italic">: {meeting.tempat}</span>
            </p>
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-red-600">
            * Menunjukkan pertanyaan wajib diisi
          </p>
        </div>
      </div>

      {/* Question 1: NAMA (Searchable dropdown from 56 Master Data Pegawai) */}
      <div
        className={`rounded-xl border bg-white px-6 py-5 sm:px-7 ${
          errors.nama ? 'border-red-400' : 'border-slate-200'
        }`}
      >
        <label
          htmlFor="form-nama-input"
          className="block text-[15px] font-medium text-slate-900"
        >
          1. NAMA <span className="text-red-600">*</span>
        </label>
        <p className="mt-1 text-xs text-slate-500">
          Pilih dari {masterStaff.length} data master pegawai farmasi. Jabatan dan Unit / Depo akan terisi otomatis bila tersedia.
        </p>

        <div ref={dropdownRef} className="relative mt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="form-nama-input"
              type="text"
              value={nameInput}
              autoComplete="off"
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setNameInput(e.target.value);
                setSelectedStaffId(undefined);
                setDropdownOpen(true);
                if (errors.nama) setErrors((prev) => ({ ...prev, nama: undefined }));
              }}
              placeholder="Ketik atau pilih nama pegawai..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
            />
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              aria-label="Tampilkan daftar nama pegawai"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {dropdownOpen && (
            <div className="absolute z-20 mt-1.5 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
              {filteredStaff.length === 0 ? (
                <div className="px-4 py-3 text-xs text-slate-500">
                  Tidak ditemukan di master data. Anda tetap bisa mengirim sebagai peserta tambahan dengan nama “
                  <span className="font-medium text-slate-800">{nameInput}</span>”.
                </div>
              ) : (
                filteredStaff.map((staff) => {
                  const hasSigned = signedStaffIds.has(staff.id);
                  const isPicked = selectedStaffId === staff.id;
                  return (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() => handleSelectMasterStaff(staff)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-navy-50 ${
                        isPicked ? 'bg-navy-50 font-medium text-navy-900' : 'text-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{staff.nama}</div>
                        <div className="mt-0.5 truncate text-xs text-slate-500">
                          {staff.defaultJabatan}
                          {staff.defaultUnit ? ` · ${staff.defaultUnit}` : ''}
                        </div>
                      </div>
                      {hasSigned && (
                        <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap shrink-0">
                          Sudah mengisi
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {alreadySignedMatch && (
          <p className="mt-2.5 text-xs text-amber-700">
            Catatan: {alreadySignedMatch.nama} sudah mengisi daftar hadir rapat ini. Mengirim ulang akan memperbarui data & tanda tangan tersebut.
          </p>
        )}
        {errors.nama && (
          <p className="mt-2 text-xs text-red-600">{errors.nama}</p>
        )}
      </div>

      {/* Question 2: JABATAN (Google Form Dropdown) */}
      <div
        className={`rounded-xl border bg-white px-6 py-5 sm:px-7 ${
          errors.jabatan ? 'border-red-400' : 'border-slate-200'
        }`}
      >
        <label
          htmlFor="form-jabatan-select"
          className="block text-[15px] font-medium text-slate-900"
        >
          2. JABATAN <span className="text-red-600">*</span>
        </label>
        <div className="relative mt-3.5">
          <select
            id="form-jabatan-select"
            value={jabatan}
            onChange={(e) => {
              setJabatan(e.target.value);
              if (errors.jabatan) {
                setErrors((prev) => ({ ...prev, jabatan: undefined }));
              }
            }}
            className={`w-full appearance-none rounded-lg border bg-white py-2.5 pr-10 pl-3.5 text-sm transition-colors focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15 ${
              jabatan ? 'border-slate-300 text-slate-900' : 'border-slate-300 text-slate-400'
            }`}
          >
            <option value="" className="text-slate-400">
              Pilih jabatan
            </option>
            {JABATAN_OPTIONS.map((opt) => (
              <option key={opt} value={opt} className="text-slate-900">
                {opt}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>
        {errors.jabatan && (
          <p className="mt-2 text-xs text-red-600">{errors.jabatan}</p>
        )}
      </div>

      {/* Question 3: UNIT / DEPO (Google Form Dropdown + conditional custom input) */}
      <div
        className={`rounded-xl border bg-white px-6 py-5 sm:px-7 ${
          errors.unit ? 'border-red-400' : 'border-slate-200'
        }`}
      >
        <label
          htmlFor="form-unit-select"
          className="block text-[15px] font-medium text-slate-900"
        >
          3. UNIT / DEPO <span className="text-red-600">*</span>
        </label>
        <div className="relative mt-3.5">
          <select
            id="form-unit-select"
            value={useCustomUnit ? '__other__' : unit}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__other__') {
                setUseCustomUnit(true);
                setUnit('');
              } else {
                setUseCustomUnit(false);
                setCustomUnitInput('');
                setUnit(val);
              }
              if (errors.unit) {
                setErrors((prev) => ({ ...prev, unit: undefined }));
              }
            }}
            className={`w-full appearance-none rounded-lg border bg-white py-2.5 pr-10 pl-3.5 text-sm transition-colors focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15 ${
              unit || useCustomUnit
                ? 'border-slate-300 text-slate-900'
                : 'border-slate-300 text-slate-400'
            }`}
          >
            <option value="" className="text-slate-400">
              Pilih Unit / Depo
            </option>
            {allUnits.map((opt) => (
              <option key={opt} value={opt} className="text-slate-900">
                {opt}
              </option>
            ))}
            <option value="__other__" className="text-slate-900">
              Yang lain...
            </option>
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>

        {useCustomUnit && (
          <input
            type="text"
            value={customUnitInput}
            onChange={(e) => {
              setCustomUnitInput(e.target.value);
              if (errors.unit) {
                setErrors((prev) => ({ ...prev, unit: undefined }));
              }
            }}
            placeholder="Ketik nama Unit / Depo (contoh: GUDANG FARMASI)"
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
            autoFocus
          />
        )}

        {errors.unit && (
          <p className="mt-2 text-xs text-red-600">{errors.unit}</p>
        )}
      </div>

      {/* Question 4: TANDA TANGAN (Inline Canvas) */}
      <div
        className={`rounded-xl border bg-white px-6 py-5 sm:px-7 ${
          errors.ttd ? 'border-red-400' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="block text-[15px] font-medium text-slate-900">
              4. TANDA TANGAN <span className="text-red-600">*</span>
            </span>
            <p className="mt-1 text-xs text-slate-500">
              Goreskan tanda tangan di kotak bawah atau unggah gambar tanda tangan.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setPenColor('#0f172a')}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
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
                className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                  penColor === '#1e3a8a'
                    ? 'bg-white text-blue-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Biru
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleUploadSig}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Unggah
            </button>
          </div>
        </div>

        <div className="relative mt-4 h-44 w-full overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white">
          {uploadedSig ? (
            <div className="flex h-full w-full flex-col items-center justify-center p-4">
              <img
                src={uploadedSig}
                alt="Tanda tangan yang diunggah"
                className="max-h-28 max-w-full object-contain"
              />
              <button
                type="button"
                onClick={clearSignature}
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
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                  Bubuhkan tanda tangan di sini
                </div>
              )}
              <div className="pointer-events-none absolute right-8 bottom-6 left-8 border-b border-slate-200" />
            </>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={undoSignature}
              disabled={!hasInk}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Urungkan
            </button>
            <button
              type="button"
              onClick={clearSignature}
              disabled={!hasInk}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <Eraser className="h-3.5 w-3.5" />
              Hapus TTD
            </button>
          </div>
          {errors.ttd && <p className="text-xs text-red-600">{errors.ttd}</p>}
        </div>
      </div>

      {/* Form Submit Footer Row (Google Form style) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 whitespace-nowrap"
        >
          <Send className="h-4 w-4" />
          Kirim Kehadiran
        </button>

        <button
          type="button"
          onClick={resetForm}
          className="rounded-lg px-3 py-2 text-sm font-medium text-navy-800 transition-colors hover:bg-navy-50 whitespace-nowrap"
        >
          Kosongkan formulir
        </button>
      </div>
    </form>
  );
};
