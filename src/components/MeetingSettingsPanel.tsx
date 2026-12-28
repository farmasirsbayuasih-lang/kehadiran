import React, { useRef } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import { DEFAULT_KOP_URL, MeetingInfo } from '../types/attendance';
import { formatIndonesianDate, getIndonesianDayName } from '../utils/dateUtils';

interface MeetingSettingsPanelProps {
  meeting: MeetingInfo;
  onUpdate: (patch: Partial<MeetingInfo>) => void;
}

export const MeetingSettingsPanel: React.FC<MeetingSettingsPanelProps> = ({
  meeting,
  onUpdate,
}) => {
  const kopInputRef = useRef<HTMLInputElement | null>(null);

  const handleDateChange = (isoDate: string) => {
    onUpdate({
      tanggalIso: isoDate,
      hari: getIndonesianDayName(isoDate) || meeting.hari,
      tanggalDisplay: formatIndonesianDate(isoDate) || meeting.tanggalDisplay,
    });
  };

  const handleKopUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdate({ customKopDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const kopSrc = meeting.customKopDataUrl || DEFAULT_KOP_URL;

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-display text-xl font-semibold text-slate-900">
          Pengaturan Informasi Rapat & Format Dokumen
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Seluruh perubahan langsung menyesuaikan pratinjau serta hasil ekspor PDF, Excel, dan Word secara otomatis.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Meeting Info Form */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Identitas Rapat
            </h3>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Judul Dokumen
              </label>
              <input
                type="text"
                value={meeting.judulDokumen}
                onChange={(e) => onUpdate({ judulDokumen: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                placeholder="DAFTAR HADIR"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Pilih Tanggal Rapat
                </label>
                <input
                  type="date"
                  value={meeting.tanggalIso}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Hari (otomatis, bisa diubah)
                </label>
                <input
                  type="text"
                  value={meeting.hari}
                  onChange={(e) => onUpdate({ hari: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  placeholder="Selasa"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Teks Tanggal di Dokumen
                </label>
                <input
                  type="text"
                  value={meeting.tanggalDisplay}
                  onChange={(e) => onUpdate({ tanggalDisplay: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  placeholder="27 Oktober 2026"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Waktu
                </label>
                <input
                  type="text"
                  value={meeting.waktu}
                  onChange={(e) => onUpdate({ waktu: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  placeholder="08.00 s.d. Selesai"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Acara / Agenda Rapat
              </label>
              <input
                type="text"
                value={meeting.acara}
                onChange={(e) => onUpdate({ acara: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                placeholder="Rapat Persiapan Akreditasi (Sosialisasi SPO)"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Tempat / Media Rapat
              </label>
              <input
                type="text"
                value={meeting.tempat}
                onChange={(e) => onUpdate({ tempat: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                placeholder="Via Zoom Meet / Ruang Rapat Instalasi Farmasi"
              />
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Tata Letak Tabel & Pengesahan
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Ukuran Kertas
                </label>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    onClick={() => onUpdate({ paperSize: 'a4' })}
                    className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      meeting.paperSize === 'a4'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    A4 (210 × 297 mm)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ paperSize: 'f4' })}
                    className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      meeting.paperSize === 'f4'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    F4 (215 × 330 mm)
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meeting.showNomorColumn}
                  onChange={(e) => onUpdate({ showNomorColumn: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-800"
                />
                <span className="text-sm text-slate-800">
                  Tampilkan kolom nomor urut (NO) di sebelah kiri tabel
                </span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meeting.showApprovalBlock}
                  onChange={(e) => onUpdate({ showApprovalBlock: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-navy-800 focus:ring-navy-800"
                />
                <span className="text-sm text-slate-800">
                  Tambahkan blok tanda tangan pengesahan di bagian bawah dokumen
                </span>
              </label>
            </div>

            {meeting.showApprovalBlock && (
              <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Jabatan Penandatangan
                  </label>
                  <input
                    type="text"
                    value={meeting.approvalTitle}
                    onChange={(e) => onUpdate({ approvalTitle: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Nama Penandatangan
                  </label>
                  <input
                    type="text"
                    value={meeting.approvalName}
                    onChange={(e) => onUpdate({ approvalName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    NIP (opsional)
                  </label>
                  <input
                    type="text"
                    value={meeting.approvalNip}
                    onChange={(e) => onUpdate({ approvalNip: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums focus:border-navy-800 focus:outline-none focus:ring-2 focus:ring-navy-800/15"
                    placeholder="Kosongkan jika tidak perlu"
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right: Official KOP Configuration */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              KOP Surat Resmi
            </h3>
            <p className="text-sm text-slate-600">
              Menggunakan KOP resmi RSUD “Bayu Asih” Purwakarta yang Anda kirimkan. Proporsi gambar dijaga otomatis pada PDF, Excel, dan Word.
            </p>

            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white p-3">
              <img
                src={kopSrc}
                alt="Pratinjau KOP RSUD Bayu Asih"
                className="block h-auto w-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={kopInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleKopUpload}
              />
              <button
                type="button"
                onClick={() => kopInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Ganti Gambar KOP
              </button>

              {meeting.customKopDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdate({ customKopDataUrl: null })}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Kembalikan KOP Asli
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
