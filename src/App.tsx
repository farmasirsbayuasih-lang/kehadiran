import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eraser,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  PenLine,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AttendanceEntry,
  ExportScope,
  JABATAN_OPTIONS,
  MasterStaff,
  MeetingInfo,
  UNIT_DEPO_OPTIONS,
} from './types/attendance';
import { createNewMeeting, MASTER_STAFF_LIST } from './data/staffData';
import {
  loadActiveMeetingId,
  loadCustomUnits,
  loadMasterStaff,
  loadMeetings,
  saveActiveMeetingId,
  saveCustomUnits,
  saveMasterStaff,
  saveMeetings,
} from './utils/storage';
import { formatTimeStampShort, triggerDownload } from './utils/dateUtils';
import { exportMeetingToPdf } from './utils/exportPdf';
import { exportMeetingToExcel } from './utils/exportExcel';
import { exportMeetingToWord } from './utils/exportWord';
import { AttendanceFormView } from './components/AttendanceFormView';
import { MasterDataPanel } from './components/MasterDataPanel';
import { SignaturePadModal } from './components/SignaturePadModal';
import { DocumentPreview } from './components/DocumentPreview';
import { MeetingSettingsPanel } from './components/MeetingSettingsPanel';
import { AddGuestModal } from './components/AddGuestModal';

type AppTab = 'form' | 'responses' | 'master' | 'preview' | 'settings';

function mergeMeetingWithMaster(
  meeting: MeetingInfo,
  masterStaff: MasterStaff[],
  scope: ExportScope
): MeetingInfo {
  const signedResponses = meeting.entries.filter((e) =>
    Boolean(e.signatureDataUrl)
  );

  if (scope === 'signed') {
    return {
      ...meeting,
      entries: signedResponses.map((e, idx) => ({ ...e, order: idx + 1 })),
    };
  }

  if (scope === 'blank') {
    const blankRows: AttendanceEntry[] = masterStaff.map((s, idx) => ({
      id: `blank-${s.id}`,
      staffId: s.id,
      order: idx + 1,
      nama: s.nama,
      jabatan: s.defaultJabatan,
      unit: s.defaultUnit,
      signatureDataUrl: null,
      signedAt: null,
      isGuest: false,
    }));
    return { ...meeting, entries: blankRows };
  }

  // scope === 'all': all master staff + matching signatures + any guest submissions
  const responseByStaffId = new Map<string, AttendanceEntry>();
  const responseByName = new Map<string, AttendanceEntry>();
  const guestEntries: AttendanceEntry[] = [];

  for (const r of signedResponses) {
    if (r.staffId) {
      responseByStaffId.set(r.staffId, r);
    } else {
      responseByName.set(r.nama.trim().toLowerCase(), r);
    }
  }

  const matchedIds = new Set<string>();
  const mergedMaster: AttendanceEntry[] = masterStaff.map((s, idx) => {
    const found =
      responseByStaffId.get(s.id) ||
      responseByName.get(s.nama.trim().toLowerCase());
    if (found) {
      matchedIds.add(found.id);
      return {
        ...found,
        staffId: s.id,
        order: idx + 1,
      };
    }
    return {
      id: `master-${s.id}`,
      staffId: s.id,
      order: idx + 1,
      nama: s.nama,
      jabatan: s.defaultJabatan,
      unit: s.defaultUnit,
      signatureDataUrl: null,
      signedAt: null,
      isGuest: false,
    };
  });

  for (const r of signedResponses) {
    if (!matchedIds.has(r.id)) {
      guestEntries.push(r);
    }
  }

  const combined = [...mergedMaster, ...guestEntries].map((e, idx) => ({
    ...e,
    order: idx + 1,
  }));

  return { ...meeting, entries: combined };
}

export function App() {
  const [masterStaff, setMasterStaff] = useState<MasterStaff[]>(() =>
    loadMasterStaff()
  );
  const [meetings, setMeetings] = useState<MeetingInfo[]>(() => loadMeetings());
  const [activeMeetingId, setActiveMeetingId] = useState<string>(() => {
    const initial = loadMeetings();
    return loadActiveMeetingId(initial[0]?.id ?? '');
  });
  const [customUnits, setCustomUnits] = useState<string[]>(() =>
    loadCustomUnits()
  );

  // Default to Google-Form-style check-in tab
  const [activeTab, setActiveTab] = useState<AppTab>('form');
  const [exportScope, setExportScope] = useState<ExportScope>('signed');
  const [isExporting, setIsExporting] = useState<'pdf' | 'excel' | 'word' | null>(
    null
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [jabatanFilter, setJabatanFilter] = useState('');

  const [signingEntry, setSigningEntry] = useState<AttendanceEntry | null>(null);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [deleteMeetingTarget, setDeleteMeetingTarget] =
    useState<MeetingInfo | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: 'ok' | 'err';
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const activeMeeting = useMemo(() => {
    return meetings.find((m) => m.id === activeMeetingId) ?? meetings[0];
  }, [meetings, activeMeetingId]);

  useEffect(() => {
    saveMasterStaff(masterStaff);
  }, [masterStaff]);

  useEffect(() => {
    saveMeetings(meetings);
  }, [meetings]);

  useEffect(() => {
    if (activeMeetingId) {
      saveActiveMeetingId(activeMeetingId);
    }
  }, [activeMeetingId]);

  useEffect(() => {
    saveCustomUnits(customUnits);
  }, [customUnits]);

  const showToast = (message: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  };

  const updateActiveMeeting = (updater: (prev: MeetingInfo) => MeetingInfo) => {
    setMeetings((prev) =>
      prev.map((m) =>
        m.id === activeMeeting.id
          ? { ...updater(m), updatedAt: new Date().toISOString() }
          : m
      )
    );
  };

  const handlePatchMeeting = (patch: Partial<MeetingInfo>) => {
    updateActiveMeeting((prev) => ({ ...prev, ...patch }));
  };

  const handleAddCustomUnit = (unitName: string) => {
    if (
      !UNIT_DEPO_OPTIONS.includes(
        unitName as (typeof UNIT_DEPO_OPTIONS)[number]
      ) &&
      !customUnits.includes(unitName)
    ) {
      setCustomUnits((prev) => [...prev, unitName]);
    }
  };

  // Submitted responses on the active meeting
  const signedResponses = useMemo(
    () => activeMeeting.entries.filter((e) => Boolean(e.signatureDataUrl)),
    [activeMeeting.entries]
  );

  // Google Form submission handler
  const handleFormSubmit = (payload: {
    staffId?: string;
    nama: string;
    jabatan: string;
    unit: string;
    signatureDataUrl: string;
    isGuest: boolean;
  }) => {
    updateActiveMeeting((prev) => {
      const existingIdx = prev.entries.findIndex((e) => {
        if (payload.staffId && e.staffId === payload.staffId) return true;
        return (
          e.nama.trim().toLowerCase() === payload.nama.trim().toLowerCase() &&
          Boolean(e.signatureDataUrl)
        );
      });

      const nowIso = new Date().toISOString();

      if (existingIdx >= 0) {
        const updatedEntries = [...prev.entries];
        updatedEntries[existingIdx] = {
          ...updatedEntries[existingIdx],
          staffId: payload.staffId ?? updatedEntries[existingIdx].staffId,
          nama: payload.nama,
          jabatan: payload.jabatan,
          unit: payload.unit,
          signatureDataUrl: payload.signatureDataUrl,
          signedAt: nowIso,
          isGuest: payload.isGuest,
        };
        return { ...prev, entries: updatedEntries };
      }

      const newEntry: AttendanceEntry = {
        id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        staffId: payload.staffId,
        order: prev.entries.length + 1,
        nama: payload.nama,
        jabatan: payload.jabatan,
        unit: payload.unit,
        signatureDataUrl: payload.signatureDataUrl,
        signedAt: nowIso,
        isGuest: payload.isGuest,
      };
      return { ...prev, entries: [...prev.entries, newEntry] };
    });

    showToast(`Kehadiran ${payload.nama} berhasil dicatat.`);
  };

  // Edit response from Rekap modal
  const handleSaveSignatureModal = (payload: {
    entryId: string;
    nama: string;
    unit: string;
    jabatan: string;
    signatureDataUrl: string | null;
  }) => {
    updateActiveMeeting((prev) => {
      const exists = prev.entries.some((e) => e.id === payload.entryId);
      if (exists) {
        return {
          ...prev,
          entries: prev.entries.map((entry) =>
            entry.id === payload.entryId
              ? {
                  ...entry,
                  nama: payload.nama,
                  unit: payload.unit,
                  jabatan: payload.jabatan,
                  signatureDataUrl: payload.signatureDataUrl,
                  signedAt: payload.signatureDataUrl
                    ? entry.signedAt || new Date().toISOString()
                    : null,
                }
              : entry
          ),
        };
      }

      // Came from clicking an unsigned row in full master preview
      const newEntry: AttendanceEntry = {
        id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        order: prev.entries.length + 1,
        nama: payload.nama,
        unit: payload.unit,
        jabatan: payload.jabatan,
        signatureDataUrl: payload.signatureDataUrl,
        signedAt: payload.signatureDataUrl ? new Date().toISOString() : null,
      };
      return { ...prev, entries: [...prev.entries, newEntry] };
    });
    showToast(`Data kehadiran ${payload.nama} diperbarui.`);
  };

  const handleDeleteResponse = (entry: AttendanceEntry) => {
    updateActiveMeeting((prev) => ({
      ...prev,
      entries: prev.entries.filter((e) => e.id !== entry.id),
    }));
    showToast(`Tanggapan ${entry.nama} dihapus.`);
  };

  const handleAddGuest = (payload: {
    nama: string;
    unit: string;
    jabatan: string;
    openSignatureAfter: boolean;
  }) => {
    const newEntry: AttendanceEntry = {
      id: `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      order: activeMeeting.entries.length + 1,
      nama: payload.nama,
      unit: payload.unit,
      jabatan: payload.jabatan,
      signatureDataUrl: null,
      signedAt: null,
      isGuest: true,
    };
    updateActiveMeeting((prev) => ({
      ...prev,
      entries: [...prev.entries, newEntry],
    }));
    if (payload.openSignatureAfter) {
      setSigningEntry(newEntry);
    } else {
      showToast(`${payload.nama} ditambahkan.`);
    }
  };

  const handleResetResponses = () => {
    updateActiveMeeting((prev) => ({ ...prev, entries: [] }));
    setConfirmResetOpen(false);
    showToast('Seluruh tanggapan kehadiran rapat ini telah dikosongkan.');
  };

  // Master Data handlers
  const handleUpdateMasterStaff = (
    id: string,
    patch: Partial<MasterStaff>
  ) => {
    setMasterStaff((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleAddMasterStaff = (staff: Omit<MasterStaff, 'id' | 'order'>) => {
    setMasterStaff((prev) => [
      ...prev,
      {
        ...staff,
        id: `staff-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        order: prev.length + 1,
      },
    ]);
    showToast(`${staff.nama} ditambahkan ke Master Data.`);
  };

  const handleDeleteMasterStaff = (id: string) => {
    setMasterStaff((prev) =>
      prev
        .filter((s) => s.id !== id)
        .map((s, idx) => ({ ...s, order: idx + 1 }))
    );
    showToast('Pegawai dihapus dari Master Data.');
  };

  const handleRestoreMasterDefaults = () => {
    setMasterStaff(MASTER_STAFF_LIST);
    showToast('56 data master pegawai berhasil dipulihkan.');
  };

  // Archive / Meeting management
  const handleCreateNewMeeting = () => {
    const fresh = createNewMeeting({
      acara: `Rapat Instalasi Farmasi #${meetings.length + 1}`,
      entries: [],
    });
    setMeetings((prev) => [fresh, ...prev]);
    setActiveMeetingId(fresh.id);
    setActiveTab('settings');
    showToast('Formulir rapat baru berhasil dibuat.');
  };

  const handleDuplicateMeeting = (source: MeetingInfo) => {
    const copy = createNewMeeting({
      judulDokumen: source.judulDokumen,
      acara: `${source.acara} (Salinan)`,
      tempat: source.tempat,
      waktu: source.waktu,
      paperSize: source.paperSize,
      showNomorColumn: source.showNomorColumn,
      showApprovalBlock: source.showApprovalBlock,
      approvalTitle: source.approvalTitle,
      approvalName: source.approvalName,
      approvalNip: source.approvalNip,
      customKopDataUrl: source.customKopDataUrl,
      entries: [],
    });
    setMeetings((prev) => [copy, ...prev]);
    setActiveMeetingId(copy.id);
    showToast('Salinan rapat baru dibuat tanpa tanggapan lama.');
  };

  const handleDeleteMeeting = () => {
    if (!deleteMeetingTarget || meetings.length <= 1) {
      setDeleteMeetingTarget(null);
      return;
    }
    const remaining = meetings.filter((m) => m.id !== deleteMeetingTarget.id);
    setMeetings(remaining);
    if (activeMeetingId === deleteMeetingTarget.id) {
      setActiveMeetingId(remaining[0].id);
    }
    setDeleteMeetingTarget(null);
    showToast('Arsip rapat berhasil dihapus.');
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      { meetings, masterStaff, customUnits },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    triggerDownload(
      blob,
      `cadangan_daftar_hadir_rsba_${new Date().toISOString().slice(0, 10)}.json`
    );
    showToast('Cadangan JSON berhasil diunduh.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && Array.isArray(parsed.meetings) && parsed.meetings.length > 0) {
          setMeetings(parsed.meetings);
          setActiveMeetingId(parsed.meetings[0].id);
          if (Array.isArray(parsed.masterStaff) && parsed.masterStaff.length > 0) {
            setMasterStaff(parsed.masterStaff);
          }
          if (Array.isArray(parsed.customUnits)) {
            setCustomUnits(parsed.customUnits);
          }
          showToast(`Berhasil memulihkan ${parsed.meetings.length} arsip rapat.`);
        } else {
          showToast('Format berkas cadangan tidak valid.', 'err');
        }
      } catch {
        showToast('Gagal membaca berkas cadangan JSON.', 'err');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const exportMeetingData = useMemo(
    () => mergeMeetingWithMaster(activeMeeting, masterStaff, exportScope),
    [activeMeeting, masterStaff, exportScope]
  );

  const handleExport = async (format: 'pdf' | 'excel' | 'word') => {
    setIsExporting(format);
    try {
      const targetMeeting = mergeMeetingWithMaster(
        activeMeeting,
        masterStaff,
        exportScope
      );
      if (format === 'pdf') {
        await exportMeetingToPdf(targetMeeting, { scope: exportScope });
        showToast('Berkas PDF ber-KOP resmi berhasil diunduh.');
      } else if (format === 'excel') {
        await exportMeetingToExcel(targetMeeting, { scope: exportScope });
        showToast('Berkas Excel (.xlsx) ber-KOP resmi berhasil diunduh.');
      } else {
        await exportMeetingToWord(targetMeeting, { scope: exportScope });
        showToast('Berkas Word (.docx) ber-KOP resmi berhasil diunduh.');
      }
    } catch (err) {
      showToast(
        `Gagal mengekspor ${format.toUpperCase()}: ${
          err instanceof Error ? err.message : 'kesalahan tidak diketahui'
        }`,
        'err'
      );
    } finally {
      setIsExporting(null);
    }
  };

  const allUnits = useMemo(
    () => Array.from(new Set([...UNIT_DEPO_OPTIONS, ...customUnits])),
    [customUnits]
  );

  const filteredResponses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return signedResponses.filter((entry) => {
      if (unitFilter && entry.unit !== unitFilter) return false;
      if (jabatanFilter && entry.jabatan !== jabatanFilter) return false;
      if (
        q &&
        !entry.nama.toLowerCase().includes(q) &&
        !entry.unit.toLowerCase().includes(q) &&
        !entry.jabatan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [signedResponses, searchQuery, unitFilter, jabatanFilter]);

  const navItems: { id: AppTab; label: string }[] = [
    { id: 'form', label: 'Isi Form' },
    { id: 'responses', label: `Rekap (${signedResponses.length})` },
    { id: 'master', label: 'Master Data' },
    { id: 'preview', label: 'Pratinjau' },
    { id: 'settings', label: 'Pengaturan' },
  ];

  return (
    <div className="min-h-screen bg-[#eef2f6] text-slate-900">
      {/* Clean 3-zone top bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('form');
            }}
            className="font-display text-lg font-bold tracking-tight text-navy-900 whitespace-nowrap shrink-0"
          >
            Daftar Hadir Farmasi
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-5 transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    isActive
                      ? 'text-navy-900'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute right-0 bottom-0 left-0 h-[2px] bg-navy-800" />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => handleExport('pdf')}
            disabled={isExporting !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-900 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting === 'pdf' ? 'Menyiapkan...' : 'Unduh PDF'}
          </button>
        </div>

        {/* Mobile navigation strip */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-1.5">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 tabular-nums ${
                  isActive
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
        {/* TAB 1: Google-Form-style Attendance Input */}
        {activeTab === 'form' && (
          <div className="no-print">
            <AttendanceFormView
              meeting={activeMeeting}
              masterStaff={masterStaff}
              customUnits={customUnits}
              existingResponses={signedResponses}
              onSubmit={handleFormSubmit}
              onAddCustomUnit={handleAddCustomUnit}
              onGoToResponses={() => setActiveTab('responses')}
            />
          </div>
        )}

        {/* TAB 2: Rekap Tanggapan & Export PDF/Excel/Word */}
        {activeTab === 'responses' && (
          <section className="no-print space-y-5">
            {/* Export & Summary Header Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>RSUD “Bayu Asih” Purwakarta</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {activeMeeting.hari}, {activeMeeting.tanggalDisplay}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeMeeting.waktu}</span>
                  </div>
                  <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 truncate">
                    {activeMeeting.acara}
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-600 tabular-nums">
                    {signedResponses.length} tanggapan masuk dari{' '}
                    {masterStaff.length} pegawai di Master Data
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:items-end shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      Cakupan unduhan:
                    </label>
                    <select
                      value={exportScope}
                      onChange={(e) =>
                        setExportScope(e.target.value as ExportScope)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                    >
                      <option value="signed">
                        Hanya Sudah Mengisi ({signedResponses.length})
                      </option>
                      <option value="all">
                        Seluruh Master Data + TTD ({masterStaff.length}+)
                      </option>
                      <option value="blank">
                        Format Kosong Master Data ({masterStaff.length})
                      </option>
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExport('pdf')}
                      disabled={isExporting !== null}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-navy-800 hover:bg-navy-50 hover:text-navy-900 disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5 text-red-700" />
                      {isExporting === 'pdf' ? 'Memproses...' : 'Unduh PDF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport('excel')}
                      disabled={isExporting !== null}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-900 disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                      {isExporting === 'excel'
                        ? 'Memproses...'
                        : 'Unduh Excel (.xlsx)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport('word')}
                      disabled={isExporting !== null}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-700 hover:bg-blue-50 hover:text-blue-900 disabled:opacity-50 whitespace-nowrap"
                    >
                      <FileText className="h-3.5 w-3.5 text-blue-700" />
                      {isExporting === 'word'
                        ? 'Memproses...'
                        : 'Unduh Word (.docx)'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Filter & Action Toolbar */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari tanggapan..."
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

                <select
                  value={unitFilter}
                  onChange={(e) => setUnitFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                >
                  <option value="">Semua Unit / Depo</option>
                  {allUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setGuestModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-900 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Input Manual
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  disabled={signedResponses.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Kosongkan Rekap
                </button>
              </div>
            </div>

            {/* Responses Table */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="bg-[#2B4C7E] text-white text-xs font-semibold">
                      <th className="w-12 px-3 py-3 text-center">NO</th>
                      <th className="w-[28%] px-4 py-3">NAMA</th>
                      <th className="w-[22%] px-3 py-3">JABATAN</th>
                      <th className="w-[23%] px-3 py-3">UNIT / DEPO</th>
                      <th className="w-[18%] px-4 py-3 text-center">
                        TANDA TANGAN
                      </th>
                      <th
                        className="w-16 px-2 py-3 text-center"
                        aria-label="Aksi"
                      />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredResponses.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-6 py-12 text-center text-sm text-slate-500"
                        >
                          {signedResponses.length === 0 ? (
                            <div className="space-y-3">
                              <p>
                                Belum ada peserta yang mengisi formulir kehadiran rapat ini.
                              </p>
                              <button
                                type="button"
                                onClick={() => setActiveTab('form')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-900"
                              >
                                <PenLine className="h-3.5 w-3.5" />
                                Buka Formulir Kehadiran
                              </button>
                            </div>
                          ) : (
                            'Tidak ada tanggapan yang cocok dengan pencarian atau filter.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredResponses.map((entry, idx) => (
                        <tr
                          key={entry.id}
                          className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}
                        >
                          <td className="px-3 py-2.5 text-center text-xs text-slate-500 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-slate-900">
                              {entry.nama}
                            </div>
                            {entry.signedAt && (
                              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                Mengisi pukul {formatTimeStampShort(entry.signedAt)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-700">
                            {entry.jabatan}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-700">
                            {entry.unit}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {entry.signatureDataUrl && (
                              <button
                                type="button"
                                onClick={() => setSigningEntry(entry)}
                                className="mx-auto flex h-11 w-full max-w-[140px] items-center justify-center rounded-md border border-slate-200 bg-white px-2 hover:border-navy-800"
                                title="Klik untuk edit data atau tanda tangan"
                              >
                                <img
                                  src={entry.signatureDataUrl}
                                  alt={`TTD ${entry.nama}`}
                                  className="max-h-9 max-w-full object-contain"
                                />
                              </button>
                            )}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteResponse(entry)}
                              title="Hapus tanggapan"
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
        )}

        {/* TAB 3: Master Data Pegawai (56 names + editable) */}
        {activeTab === 'master' && (
          <div className="no-print">
            <MasterDataPanel
              masterStaff={masterStaff}
              customUnits={customUnits}
              onUpdateStaff={handleUpdateMasterStaff}
              onAddStaff={handleAddMasterStaff}
              onDeleteStaff={handleDeleteMasterStaff}
              onRestoreDefaults={handleRestoreMasterDefaults}
            />
          </div>
        )}

        {/* TAB 4: Live A4/F4 Document Preview (Also Print Target) */}
        {activeTab === 'preview' && (
          <section className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Pratinjau Dokumen ({activeMeeting.paperSize.toUpperCase()})
                </h2>
                <select
                  value={exportScope}
                  onChange={(e) =>
                    setExportScope(e.target.value as ExportScope)
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="signed">
                    Hanya Sudah Mengisi ({signedResponses.length})
                  </option>
                  <option value="all">
                    Seluruh Master Data + TTD ({masterStaff.length}+)
                  </option>
                  <option value="blank">
                    Format Kosong ({masterStaff.length})
                  </option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('pdf')}
                  disabled={isExporting !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-900 disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto pb-8">
              <DocumentPreview
                meeting={exportMeetingData}
                scope={exportScope}
                onClickSign={(entry) => setSigningEntry(entry)}
              />
            </div>
          </section>
        )}

        {/* TAB 5: Meeting Settings, KOP, and Archive / Backup */}
        {activeTab === 'settings' && (
          <div className="no-print space-y-10">
            <MeetingSettingsPanel
              meeting={activeMeeting}
              onUpdate={handlePatchMeeting}
            />

            {/* Arsip Rapat & Backup Section */}
            <section className="space-y-5 border-t border-slate-200 pt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-slate-900">
                    Arsip Rapat & Cadangan Data
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Buat formulir untuk jadwal rapat lain, duplikasi format rapat, atau simpan cadangan JSON.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={handleImportJson}
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Impor JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh Cadangan
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateNewMeeting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-navy-800 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-900 whitespace-nowrap"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Rapat Baru
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {meetings.map((mtg) => {
                  const isSelected = mtg.id === activeMeeting.id;
                  const mtgSigned = mtg.entries.filter((e) =>
                    Boolean(e.signatureDataUrl)
                  ).length;
                  return (
                    <div
                      key={mtg.id}
                      className={`flex flex-col justify-between rounded-xl border p-5 ${
                        isSelected
                          ? 'border-navy-800 bg-white'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="tabular-nums">
                            {mtg.hari}, {mtg.tanggalDisplay}
                          </span>
                          <span className="font-medium text-navy-800 tabular-nums">
                            {isSelected
                              ? 'Aktif'
                              : `${mtgSigned} tanggapan`}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900">
                          {mtg.acara}
                        </h3>
                        <p className="mt-0.5 text-sm text-slate-600">
                          {mtg.tempat}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMeetingId(mtg.id);
                            setActiveTab('form');
                          }}
                          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                            isSelected
                              ? 'bg-navy-50 text-navy-900'
                              : 'bg-navy-800 text-white hover:bg-navy-900'
                          }`}
                        >
                          {isSelected ? 'Buka Formulir' : 'Pilih Rapat'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDuplicateMeeting(mtg)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Duplikasi
                          </button>
                          {meetings.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setDeleteMeetingTarget(mtg)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              title="Hapus rapat"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Modals */}
      <SignaturePadModal
        entry={signingEntry}
        customUnits={customUnits}
        onClose={() => setSigningEntry(null)}
        onSave={handleSaveSignatureModal}
        onAddCustomUnit={handleAddCustomUnit}
      />

      <AddGuestModal
        open={guestModalOpen}
        customUnits={customUnits}
        onClose={() => setGuestModalOpen(false)}
        onAdd={handleAddGuest}
      />

      {/* Confirm Reset Responses */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmResetOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Kosongkan Semua Tanggapan?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Tindakan ini akan menghapus {signedResponses.length} tanggapan kehadiran pada rapat “{activeMeeting.acara}”. Master Data 56 pegawai tetap aman.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetResponses}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Ya, Kosongkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Meeting */}
      {deleteMeetingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteMeetingTarget(null);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Hapus Arsip Rapat?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Arsip “{deleteMeetingTarget.acara}” akan dihapus dari penyimpanan peramban ini.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteMeetingTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteMeeting}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed right-5 bottom-5 z-50 rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg ${
            toast.type === 'err'
              ? 'bg-red-700 text-white'
              : 'bg-slate-900 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default App;
