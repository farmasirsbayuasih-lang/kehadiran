export const UNIT_DEPO_OPTIONS = [
  'DEPO IGD',
  'DEPO FARMASI EDELLWEIS',
  'DEPO FARMASI RAWAT JALAN',
  'DEPO FARMASI OK',
  'DEPO FARMASI DAHLIA',
  'DEPO FARMASI IRK',
  'ASEPTIK DISPENSING',
  'GUDANG FARMASI',
] as const;

export const JABATAN_OPTIONS = [
  'KEPALA INSTALASI FARMASI',
  'KOORDINATOR PELAYANAN FARMASI',
  'KOORDINATOR MUTU DAN PENGEMBANGAN INTERNAL',
  'KOORDINATOR ADMINISTRASI DAN PELAPORAN',
  'APOTEKER PENANGGUNG JAWAB',
  'APOTEKER',
  'TENAGA VOKASI FARMASI',
  'ADMINISTRASI',
] as const;

export type UnitDepo = (typeof UNIT_DEPO_OPTIONS)[number] | string;
export type Jabatan = (typeof JABATAN_OPTIONS)[number] | string;

export type StaffGroup = 'apoteker' | 'ttk' | 'administrasi' | 'lainnya';

export interface MasterStaff {
  id: string;
  order: number;
  nama: string;
  defaultUnit: string;
  defaultJabatan: string;
  group: StaffGroup;
}

export interface AttendanceEntry {
  id: string;
  staffId?: string;
  order: number;
  nama: string;
  unit: string;
  jabatan: string;
  signatureDataUrl: string | null;
  signedAt: string | null;
  isGuest?: boolean;
}

export interface MeetingInfo {
  id: string;
  judulDokumen: string;
  hari: string;
  tanggalIso: string; // YYYY-MM-DD
  tanggalDisplay: string; // e.g., 27 Oktober 2026
  waktu: string;
  acara: string;
  tempat: string;
  showNomorColumn: boolean;
  showApprovalBlock: boolean;
  approvalTitle: string;
  approvalName: string;
  approvalNip: string;
  paperSize: 'a4' | 'f4';
  customKopDataUrl: string | null;
  entries: AttendanceEntry[];
  createdAt: string;
  updatedAt: string;
}

export type ExportScope = 'all' | 'signed' | 'blank';

export interface ExportOptions {
  scope: ExportScope;
  includeSignatureBlock: boolean;
  includeNomorColumn: boolean;
  paperSize: 'a4' | 'f4';
  rowHeightMm: number; // auto or manual compact/standard/spacious
  density: 'auto' | 'compact' | 'standard' | 'spacious';
}

export const DEFAULT_KOP_URL = '/assets/aistudio/Screenshot_2026-12-22_092847_fe3513cc.png';
