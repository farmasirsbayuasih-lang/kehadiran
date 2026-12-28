import React from 'react';
import {
  AttendanceEntry,
  DEFAULT_KOP_URL,
  ExportScope,
  MeetingInfo,
} from '../types/attendance';

interface DocumentPreviewProps {
  meeting: MeetingInfo;
  scope: ExportScope;
  onClickSign?: (entry: AttendanceEntry) => void;
}

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({
  meeting,
  scope,
  onClickSign,
}) => {
  const kopSrc = meeting.customKopDataUrl || DEFAULT_KOP_URL;

  const visibleEntries =
    scope === 'signed'
      ? meeting.entries.filter((e) => Boolean(e.signatureDataUrl))
      : meeting.entries;

  const isF4 = meeting.paperSize === 'f4';

  return (
    <div
      className={`print-only-area mx-auto w-full bg-white text-slate-900 shadow-sm border border-slate-200 ${
        isF4 ? 'max-w-[215mm]' : 'max-w-[210mm]'
      }`}
      style={{ padding: '12mm 14mm' }}
    >
      {/* Official KOP RSUD Bayu Asih */}
      <div className="mb-4 w-full">
        <img
          src={kopSrc}
          alt="KOP Resmi RSUD Bayu Asih Purwakarta"
          className="block h-auto w-full object-contain"
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Document Title */}
      <h1 className="mb-5 text-center font-sans text-[13pt] font-bold tracking-wide text-slate-900 uppercase">
        {meeting.judulDokumen || 'DAFTAR HADIR'}
      </h1>

      {/* Meeting Metadata Table matching PDF */}
      <table className="mb-5 w-full border-collapse text-[10.5pt] leading-[1.45] text-slate-900">
        <tbody>
          <tr>
            <td className="w-[90px] py-0.5 align-top">Hari</td>
            <td className="w-[14px] py-0.5 align-top">:</td>
            <td className="py-0.5 align-top">{meeting.hari || '-'}</td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Tanggal</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 align-top">{meeting.tanggalDisplay || '-'}</td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Waktu</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 align-top">{meeting.waktu || '-'}</td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Acara</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 align-top font-medium">{meeting.acara || '-'}</td>
          </tr>
          <tr>
            <td className="py-0.5 align-top">Tempat</td>
            <td className="py-0.5 align-top">:</td>
            <td className="py-0.5 align-top italic">{meeting.tempat || '-'}</td>
          </tr>
        </tbody>
      </table>

      {/* Attendance Table matching PDF color scheme (#2B4C7E navy header + zebra rows) */}
      <table className="w-full border-collapse text-[9.5pt] text-slate-900">
        <thead className="print-table-header">
          <tr className="bg-[#2B4C7E] text-white">
            {meeting.showNomorColumn && (
              <th className="w-[38px] border border-[#2B4C7E] px-2 py-2 text-center font-semibold">
                NO
              </th>
            )}
            <th className="w-[29%] border border-[#2B4C7E] px-2.5 py-2 text-center font-semibold">
              NAMA
            </th>
            <th className="w-[22%] border border-[#2B4C7E] px-2.5 py-2 text-center font-semibold">
              JABATAN
            </th>
            <th className="w-[23%] border border-[#2B4C7E] px-2.5 py-2 text-center font-semibold">
              UNIT / DEPO
            </th>
            <th className="w-[20%] border border-[#2B4C7E] px-2.5 py-2 text-center font-semibold">
              TANDA TANGAN
            </th>
          </tr>
        </thead>
        <tbody>
          {visibleEntries.length === 0 ? (
            <tr>
              <td
                colSpan={meeting.showNomorColumn ? 5 : 4}
                className="border border-slate-300 px-4 py-8 text-center text-sm text-slate-500"
              >
                Belum ada pegawai yang mengisi formulir kehadiran ini.
              </td>
            </tr>
          ) : (
            visibleEntries.map((entry, idx) => {
              const isZebra = idx % 2 === 1;
              const rowSig = scope === 'blank' ? null : entry.signatureDataUrl;
              return (
                <tr
                  key={entry.id}
                  className={`print-row ${isZebra ? 'bg-[#F2F5F9]' : 'bg-white'}`}
                >
                  {meeting.showNomorColumn && (
                    <td className="border border-slate-400/70 px-1.5 py-1.5 text-center align-middle tabular-nums text-[9pt]">
                      {idx + 1}
                    </td>
                  )}
                  <td className="border border-slate-400/70 px-2.5 py-1.5 align-middle text-[9pt]">
                    {entry.nama}
                  </td>
                  <td className="border border-slate-400/70 px-2 py-1.5 align-middle text-[8.5pt]">
                    {entry.jabatan}
                  </td>
                  <td className="border border-slate-400/70 px-2 py-1.5 align-middle text-[8.5pt]">
                    {entry.unit}
                  </td>
                  <td
                    onClick={() => onClickSign?.(entry)}
                    className={`border border-slate-400/70 px-2 py-1 align-middle text-center h-[38px] ${
                      onClickSign ? 'cursor-pointer hover:bg-blue-50/60 no-print-hover' : ''
                    }`}
                    title={onClickSign ? 'Klik untuk tanda tangan' : undefined}
                  >
                    {rowSig ? (
                      <img
                        src={rowSig}
                        alt={`TTD ${entry.nama}`}
                        className="mx-auto max-h-[30px] max-w-[110px] object-contain"
                      />
                    ) : (
                      <div className="flex items-end justify-start pl-1 pt-3 text-[7.5pt] text-slate-400 tabular-nums">
                        {scope === 'blank' ? `${idx + 1}.` : ''}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      {/* Optional Approval Block */}
      {meeting.showApprovalBlock && (
        <div className="print-row mt-8 flex justify-end text-[10pt] text-slate-900">
          <div className="w-[260px] text-center">
            <p className="mb-0.5">Purwakarta, {meeting.tanggalDisplay || '____________'}</p>
            <p className="mb-16 font-medium">
              {meeting.approvalTitle || 'Kepala Instalasi Farmasi'}
            </p>
            <p className="font-semibold underline underline-offset-2">
              {meeting.approvalName || '_________________________'}
            </p>
            {meeting.approvalNip && (
              <p className="mt-0.5 text-[9pt] text-slate-700">
                NIP. {meeting.approvalNip}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
