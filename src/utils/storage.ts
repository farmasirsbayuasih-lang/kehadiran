import { MasterStaff, MeetingInfo } from '../types/attendance';
import { createNewMeeting, MASTER_STAFF_LIST } from '../data/staffData';

const STORAGE_KEY_MEETINGS = 'rsba_farmasi_meetings_v1';
const STORAGE_KEY_ACTIVE = 'rsba_farmasi_active_meeting_v1';
const STORAGE_KEY_CUSTOM_UNITS = 'rsba_farmasi_custom_units_v1';
const STORAGE_KEY_MASTER_STAFF = 'rsba_farmasi_master_staff_v1';

export function loadMasterStaff(): MasterStaff[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MASTER_STAFF);
    if (!raw) {
      saveMasterStaff(MASTER_STAFF_LIST);
      return MASTER_STAFF_LIST;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      saveMasterStaff(MASTER_STAFF_LIST);
      return MASTER_STAFF_LIST;
    }
    return parsed as MasterStaff[];
  } catch {
    return MASTER_STAFF_LIST;
  }
}

export function saveMasterStaff(staff: MasterStaff[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_MASTER_STAFF, JSON.stringify(staff));
  } catch {
    // ignore storage quota errors
  }
}

export function loadMeetings(): MeetingInfo[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MEETINGS);
    if (!raw) {
      const seed = createNewMeeting({ entries: [] });
      saveMeetings([seed]);
      saveActiveMeetingId(seed.id);
      return [seed];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seed = createNewMeeting({ entries: [] });
      saveMeetings([seed]);
      saveActiveMeetingId(seed.id);
      return [seed];
    }
    return parsed as MeetingInfo[];
  } catch {
    const seed = createNewMeeting({ entries: [] });
    return [seed];
  }
}

export function saveMeetings(meetings: MeetingInfo[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY_MEETINGS, JSON.stringify(meetings));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveMeetingId(fallbackId: string): string {
  try {
    return localStorage.getItem(STORAGE_KEY_ACTIVE) || fallbackId;
  } catch {
    return fallbackId;
  }
}

export function saveActiveMeetingId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE, id);
  } catch {
    // ignore storage quota errors
  }
}

export function loadCustomUnits(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_UNITS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCustomUnits(units: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_CUSTOM_UNITS, JSON.stringify(units));
  } catch {
    // ignore
  }
}
