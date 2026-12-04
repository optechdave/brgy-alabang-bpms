import type { LuponCase } from '../types/bpms.ts';

export const MAX_CASES_PER_HEARING_DATE = 3;

/**
 * Extracts a normalized YYYY-MM-DD calendar date string from a hearingDate value.
 */
export function normalizeHearingDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function parseLocalDate(isoDate: string): Date | null {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isWeekendDate(isoDate: string): boolean {
  const parsed = parseLocalDate(isoDate);
  if (!parsed) return false;
  const day = parsed.getDay();
  return day === 0 || day === 6;
}

export function countCasesOnHearingDate(
  cases: LuponCase[],
  dateStr?: string | null,
  excludeCaseId?: string
): number {
  const normalized = normalizeHearingDate(dateStr);
  if (!normalized) return 0;
  return cases.filter((c) => {
    if (excludeCaseId && c.id === excludeCaseId) return false;
    return normalizeHearingDate(c.hearingDate) === normalized;
  }).length;
}

/**
 * Finds the next valid hearing date (Monday–Friday, strictly fewer than MAX_CASES_PER_HEARING_DATE cases).
 * When `startOnNextDay` is true, begins searching on the day after `fromDateStr`.
 */
export function findNextValidHearingDate(
  cases: LuponCase[],
  fromDateStr: string,
  excludeCaseId?: string,
  startOnNextDay = false
): string {
  const normalized = normalizeHearingDate(fromDateStr);
  const startDate = parseLocalDate(normalized) || new Date();
  const cursor = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    startDate.getDate() + (startOnNextDay ? 1 : 0)
  );

  for (let i = 0; i < 365; i += 1) {
    const candidate = formatLocalIsoDate(cursor);
    const dayOfWeek = cursor.getDay();
    const isWeekday = dayOfWeek !== 0 && dayOfWeek !== 6;
    if (
      isWeekday &&
      countCasesOnHearingDate(cases, candidate, excludeCaseId) < MAX_CASES_PER_HEARING_DATE
    ) {
      return candidate;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return formatLocalIsoDate(cursor);
}

export interface HearingDateResolution {
  requestedDate: string;
  resolvedDate: string;
  wasMoved: boolean;
  existingCount: number;
}

/**
 * Enforces the maximum 3 cases per hearing date rule.
 * If the requested hearing date already has 3 or more cases, moves it to the next valid weekday hearing date.
 */
export function resolveLuponHearingDate(
  cases: LuponCase[],
  requestedDateStr?: string | null,
  excludeCaseId?: string
): HearingDateResolution {
  const requestedDate = normalizeHearingDate(requestedDateStr);
  if (!requestedDate) {
    return {
      requestedDate: '',
      resolvedDate: '',
      wasMoved: false,
      existingCount: 0,
    };
  }

  const existingCount = countCasesOnHearingDate(cases, requestedDate, excludeCaseId);
  if (existingCount < MAX_CASES_PER_HEARING_DATE) {
    return {
      requestedDate,
      resolvedDate: requestedDate,
      wasMoved: false,
      existingCount,
    };
  }

  const resolvedDate = findNextValidHearingDate(cases, requestedDate, excludeCaseId, true);
  return {
    requestedDate,
    resolvedDate,
    wasMoved: resolvedDate !== requestedDate,
    existingCount,
  };
}
