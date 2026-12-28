import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  JABATAN_OPTIONS,
  MasterStaff,
  StaffGroup,
  UNIT_DEPO_OPTIONS,
} from '../types/attendance';

interface MasterDataPanelProps {
  masterStaff: MasterStaff[];
  customUnits: string[];
  onUpdateStaff: (id: string, patch: Partial<MasterStaff>) => void;
  onAddStaff: (staff: Omit<MasterStaff, 'id' | 'order'>) => void;
  onDeleteStaff: (id: string) => void;
  onRestoreDefaults: () => void;
}

export const MasterDataPanel: React.FC<MasterDataPanelProps> = ({
  masterStaff,
  customUnits,
  onUpdateStaff,
  onAddStaff,
  onDeleteStaff,
  onRestoreDefaults,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [jabatanFilter, setJabatanFilter] = useState('');
  const [newName, setNewName] = useState('');
  const [newJabatan, setNewJabatan] = useState<string>(JABATAN_OPTIONS[1]);
  const [newUnit, setNewUnit] = useState('');
  const [showAddRow, setShowAddRow] = useState(false);

  const allUnits = useMemo(
    () => Array.from(new Set([...UNIT_DEPO_OPTIONS, ...customUnits])),
    [customUnits]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return masterStaff.filter((s) => {
      if (jabatanFilter && s.defaultJabatan !== jabatanFilter) return false;
      if (
        q &&
        !s.nama.toLowerCase().includes(q) &&
        !s.defaultUnit.toLowerCase().includes(q) &&
        !s.defaultJabatan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [masterStaff, searchQuery, jabatanFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const group: StaffGroup =
      newJabatan === 'APOTEKER PENANGGUNG JAWAB' ||
      newJabatan === 'KEPALA INSTALASI FARMASI'
        ? 'apoteker'
        : newJabatan === 'TENAGA VOKASI FARMASI'
        ? 'ttk'
        : 'administrasi';

    onAddStaff({
      nama: clean,
      defaultJabatan: newJabatan,
      defaultUnit: newUnit,
      group,
    });
    setNewName('');
    setNewUnit('');
    setNewJabatan(JABATAN_OPTIONS[1]);
    setShowAddRow(false);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Master Data Pegawai Instalasi Farmasi
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Daftar {masterStaff.length} pegawai ini menjadi sumber pilihan otomatis pada formulir kehadiran. Perubahan langsung tersimpan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRestoreDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Pulihkan 56 Nama Awal
          </button>
          <button
            type="button"
            onClick={() => setShowAddRow((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-900 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Pegawai
          </button>
        </div>
      </div>

      {showAddRow && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nama Lengkap & Gelar
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: apt. Nama Pegawai, S.Farm."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
              required
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Jabatan Bawaan
            </label>
            <select
              value={newJabatan}
              onChange={(e) => setNewJabatan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
            >
              {JABATAN_OPTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Unit / Depo Bawaan
            </label>
            <select
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
            >
              <option value="">(Kosong / pilih saat isi form)</option>
              {allUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-navy-800 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-900"
            >
              Simpan
            </button>
          </div>
        </form>
      )}

      {/* Search & filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama pegawai master..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
          />
        </div>

        <select
          value={jabatanFilter}
          onChange={(e) => setJabatanFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
        >
          <option value="">Semua Jabatan</option>
          {JABATAN_OPTIONS.map((j) => (
            <option key={j} value={j}>
              {j}
            </option>
          ))}
        </select>

        <span className="ml-auto text-xs text-slate-500 tabular-nums">
          {filtered.length} dari {masterStaff.length} pegawai
        </span>
      </div>

      {/* Master Data Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="bg-[#2B4C7E] text-white text-xs font-semibold">
                <th className="w-12 px-3 py-3 text-center">NO</th>
                <th className="w-[34%] px-4 py-3">NAMA PEGAWAI</th>
                <th className="w-[28%] px-3 py-3">JABATAN BAWAAN</th>
                <th className="w-[28%] px-3 py-3">UNIT / DEPO BAWAAN</th>
                <th className="w-12 px-2 py-3 text-center" aria-label="Hapus" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    Tidak ada pegawai master yang cocok dengan pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((staff, idx) => (
                  <tr
                    key={staff.id}
                    className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}
                  >
                    <td className="px-3 py-2 text-center text-xs text-slate-500 tabular-nums">
                      {staff.order}
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="text"
                        value={staff.nama}
                        onChange={(e) =>
                          onUpdateStaff(staff.id, { nama: e.target.value })
                        }
                        className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-sm font-medium text-slate-900 hover:border-slate-200 focus:border-navy-800 focus:bg-white focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={staff.defaultJabatan}
                        onChange={(e) =>
                          onUpdateStaff(staff.id, {
                            defaultJabatan: e.target.value,
                          })
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                      >
                        {JABATAN_OPTIONS.map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={staff.defaultUnit}
                        onChange={(e) =>
                          onUpdateStaff(staff.id, { defaultUnit: e.target.value })
                        }
                        className={`w-full rounded-md border px-2.5 py-1.5 text-xs focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15 ${
                          staff.defaultUnit
                            ? 'border-slate-200 bg-white text-slate-800'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                        }`}
                      >
                        <option value="">(Pilih saat isi form)</option>
                        {allUnits.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteStaff(staff.id)}
                        title="Hapus dari master data"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
