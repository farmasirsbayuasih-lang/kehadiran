import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { JABATAN_OPTIONS, UNIT_DEPO_OPTIONS } from '../types/attendance';

interface AddGuestModalProps {
  open: boolean;
  customUnits: string[];
  onClose: () => void;
  onAdd: (payload: {
    nama: string;
    unit: string;
    jabatan: string;
    openSignatureAfter: boolean;
  }) => void;
}

export const AddGuestModal: React.FC<AddGuestModalProps> = ({
  open,
  customUnits,
  onClose,
  onAdd,
}) => {
  const [nama, setNama] = useState('');
  const [unit, setUnit] = useState('');
  const [jabatan, setJabatan] = useState<string>(JABATAN_OPTIONS[1]);
  const [error, setError] = useState('');

  if (!open) return null;

  const allUnits = Array.from(new Set([...UNIT_DEPO_OPTIONS, ...customUnits]));

  const handleSubmit = (openSignatureAfter: boolean) => {
    const cleanName = nama.trim();
    if (!cleanName) {
      setError('Nama peserta wajib diisi.');
      return;
    }
    setError('');
    onAdd({
      nama: cleanName,
      unit,
      jabatan,
      openSignatureAfter,
    });
    setNama('');
    setUnit('');
    setJabatan(JABATAN_OPTIONS[1]);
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
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Tambah Peserta Rapat
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Tambahkan pegawai tambahan atau tamu di luar daftar awal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Nama Lengkap & Gelar
            </label>
            <input
              type="text"
              value={nama}
              onChange={(e) => {
                setNama(e.target.value);
                if (error) setError('');
              }}
              placeholder="Contoh: apt. Budi Santoso, S.Farm."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              autoFocus
            />
            {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Unit / Depo
            </label>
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
              {JABATAN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/60 px-6 py-4 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
          >
            Tambah Saja
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-sm font-medium text-white hover:bg-navy-900 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Tambah & TTD
          </button>
        </div>
      </div>
    </div>
  );
};
