import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Plus,
  Clock,
  MapPin,
  User,
  X,
  Eye,
  Pencil,
  Trash2,
  Search,
  ExternalLink,
  Scale,
  HeartPulse,
  Store,
  Shield,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';
import { isMobileClientDevice } from '../../lib/localDb.ts';
import { CalendarEvent } from '../../types/bpms.ts';

interface UnifiedCalendarEntry {
  id: string;
  rawId: string;
  source: 'manual' | 'lupon_hearing' | 'lupon_deadline' | 'lupon_repudiation' | 'health' | 'business' | 'tanod';
  sourceLabel: string;
  title: string;
  category: CalendarEvent['category'];
  dateTime: string;
  sortKey: number;
  venue: string;
  responsiblePerson: string;
  linkedModule?: string;
  targetModuleId?: string;
  notes?: string;
  statusBadge?: string;
}

const MODULE_LABELS: Record<string, string> = {
  lupon: 'Lupon & KP Cases',
  blotter: 'Blotter & Incidents',
  health: 'Health & Community',
  businesses: 'Business Permits',
  tanod: 'Peace & Order / Tanod',
  drrm: 'Disaster DRRM',
  frontline: 'Frontline Services',
  ayuda: 'Ayuda & Social Assistance',
  calendar: 'Calendar & Scheduling',
};

const parseSortTimestamp = (raw: string): number => {
  if (!raw) return Number.MAX_SAFE_INTEGER;
  const isoMatch = raw.match(/(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/);
  if (isoMatch) {
    const parsed = Date.parse(`${isoMatch[1]}T${isoMatch[2] || '09:00'}:00`);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const direct = Date.parse(raw);
  if (!Number.isNaN(direct)) return direct;
  return Number.MAX_SAFE_INTEGER - 1;
};

const toLocalIsoDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_NAME_MAP: Record<string, number> = {
  sun: 0,
  sunday: 0,
  sundays: 0,
  mon: 1,
  monday: 1,
  mondays: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  tuesdays: 2,
  wed: 3,
  weds: 3,
  wednesday: 3,
  wednesdays: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  thursdays: 4,
  fri: 5,
  friday: 5,
  fridays: 5,
  sat: 6,
  saturday: 6,
  saturdays: 6,
};

const ORDINAL_MAP: Record<string, number | 'last'> = {
  '1st': 1,
  first: 1,
  '2nd': 2,
  second: 2,
  '3rd': 3,
  third: 3,
  '4th': 4,
  fourth: 4,
  '5th': 5,
  fifth: 5,
  last: 'last',
};

const extractWeekdaySet = (text: string): Set<number> => {
  const days = new Set<number>();
  const lower = text.toLowerCase();

  if (/\b(?:daily|every\s*day|everyday)\b/.test(lower)) {
    [0, 1, 2, 3, 4, 5, 6].forEach((d) => days.add(d));
  }
  if (/\b(?:weekdays?|every\s+weekday)\b/.test(lower)) {
    [1, 2, 3, 4, 5].forEach((d) => days.add(d));
  }
  if (/\b(?:weekends?|every\s+weekend)\b/.test(lower)) {
    [0, 6].forEach((d) => days.add(d));
  }

  // Weekday ranges such as "Mon-Fri", "Monday to Friday", "Tue thru Thu"
  const rangeRegex =
    /\b(sun(?:days?)?|mon(?:days?)?|tue(?:s(?:days?)?)?|wed(?:s|nesdays?)?|thu(?:r(?:s(?:days?)?)?)?|fri(?:days?)?|sat(?:urdays?)?)\s*(?:-|–|to|thru|through)\s*(sun(?:days?)?|mon(?:days?)?|tue(?:s(?:days?)?)?|wed(?:s|nesdays?)?|thu(?:r(?:s(?:days?)?)?)?|fri(?:days?)?|sat(?:urdays?)?)\b/gi;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangeRegex.exec(lower)) !== null) {
    const startDay = WEEKDAY_NAME_MAP[rangeMatch[1].toLowerCase()];
    const endDay = WEEKDAY_NAME_MAP[rangeMatch[2].toLowerCase()];
    if (startDay !== undefined && endDay !== undefined) {
      let curr = startDay;
      for (let step = 0; step < 7; step++) {
        days.add(curr);
        if (curr === endDay) break;
        curr = (curr + 1) % 7;
      }
    }
  }

  // Standalone weekday tokens such as "Every Wednesday", "Mon, Wed, Fri", "Tue/Thu"
  const tokenRegex =
    /\b(sun(?:days?)?|mon(?:days?)?|tue(?:s(?:days?)?)?|wed(?:s|nesdays?)?|thu(?:r(?:s(?:days?)?)?)?|fri(?:days?)?|sat(?:urdays?)?)\b/gi;
  let tokenMatch: RegExpExecArray | null;
  while ((tokenMatch = tokenRegex.exec(lower)) !== null) {
    const dayNum = WEEKDAY_NAME_MAP[tokenMatch[1].toLowerCase()];
    if (dayNum !== undefined) days.add(dayNum);
  }

  return days;
};

const extractMonthRestriction = (text: string): number | null => {
  const match = text
    .toLowerCase()
    .match(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/
    );
  if (!match) return null;
  return MONTH_NAME_MAP[match[1]] ?? null;
};

const resolveScheduleDatesForGrid = (
  raw: string,
  gridDates: Array<{ dateKey: string; dateObj: Date }>
): { dateKeys: string[]; matchedRule: boolean; isRecurring: boolean } => {
  if (!raw || !raw.trim()) {
    return { dateKeys: [], matchedRule: false, isRecurring: false };
  }

  const trimmed = raw.trim();
  const gridKeySet = new Set(gridDates.map((d) => d.dateKey));

  // 1. ISO date range: "2026-12-10 to 2026-12-12" or "2026-12-10 - 2026-12-12"
  const isoRangeMatch = trimmed.match(/(\d{4}-\d{2}-\d{2})\s*(?:to|thru|through|–|-)\s*(\d{4}-\d{2}-\d{2})/i);
  if (isoRangeMatch) {
    const startKey = isoRangeMatch[1] <= isoRangeMatch[2] ? isoRangeMatch[1] : isoRangeMatch[2];
    const endKey = isoRangeMatch[1] <= isoRangeMatch[2] ? isoRangeMatch[2] : isoRangeMatch[1];
    const dateKeys = gridDates
      .filter((d) => d.dateKey >= startKey && d.dateKey <= endKey)
      .map((d) => d.dateKey);
    return { dateKeys, matchedRule: true, isRecurring: false };
  }

  // 2. Single ISO date: "2026-12-01" or "2026-12-01 09:00"
  const isoMatch = trimmed.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    const key = isoMatch[1];
    return {
      dateKeys: gridKeySet.has(key) ? [key] : [],
      matchedRule: true,
      isRecurring: false,
    };
  }

  // Strip time tokens (e.g. "8:00AM", "12:00NN", "09:30 PM", "14:00") so numbers aren't mistaken for days
  const withoutTimes = trimmed
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?|nn|noon|mn|midnight)\b/gi, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');

  // 3. Numeric slash date: "12/15/2026" or "12/15/26"
  const slashMatch = withoutTimes.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (slashMatch) {
    const monthNum = Number(slashMatch[1]);
    const dayNum = Number(slashMatch[2]);
    const rawYear = Number(slashMatch[3]);
    const fullYear = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      const key = `${fullYear}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      return {
        dateKeys: gridKeySet.has(key) ? [key] : [],
        matchedRule: true,
        isRecurring: false,
      };
    }
  }

  const hasEveryKeyword = /\b(?:every|weekly|monthly|daily|everyday)\b/i.test(withoutTimes);

  // 4. Explicit human-readable month + day (or day range), e.g. "December 15, 2026", "Dec 10-12, 2026", "15 Dec 2026"
  if (!hasEveryKeyword) {
    const monthFirstMatch = withoutTimes.match(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?:st|nd|rd|th)?)?(?:,?\s+(\d{4}))?\b/i
    );
    if (monthFirstMatch) {
      const targetMonth = MONTH_NAME_MAP[monthFirstMatch[1].toLowerCase()];
      const startDay = Number(monthFirstMatch[2]);
      const endDay = monthFirstMatch[3] ? Number(monthFirstMatch[3]) : startDay;
      const targetYear = monthFirstMatch[4] ? Number(monthFirstMatch[4]) : null;
      if (targetMonth !== undefined && startDay >= 1 && startDay <= 31) {
        const minDay = Math.min(startDay, endDay);
        const maxDay = Math.max(startDay, endDay);
        const dateKeys = gridDates
          .filter(
            (d) =>
              d.dateObj.getMonth() === targetMonth &&
              d.dateObj.getDate() >= minDay &&
              d.dateObj.getDate() <= maxDay &&
              (targetYear === null || d.dateObj.getFullYear() === targetYear)
          )
          .map((d) => d.dateKey);
        return { dateKeys, matchedRule: true, isRecurring: targetYear === null };
      }
    }

    const dayFirstMatch = withoutTimes.match(
      /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:,?\s+(\d{4}))?\b/i
    );
    if (dayFirstMatch) {
      const dayNum = Number(dayFirstMatch[1]);
      const targetMonth = MONTH_NAME_MAP[dayFirstMatch[2].toLowerCase()];
      const targetYear = dayFirstMatch[3] ? Number(dayFirstMatch[3]) : null;
      if (targetMonth !== undefined && dayNum >= 1 && dayNum <= 31) {
        const dateKeys = gridDates
          .filter(
            (d) =>
              d.dateObj.getMonth() === targetMonth &&
              d.dateObj.getDate() === dayNum &&
              (targetYear === null || d.dateObj.getFullYear() === targetYear)
          )
          .map((d) => d.dateKey);
        return { dateKeys, matchedRule: true, isRecurring: targetYear === null };
      }
    }
  }

  // 5. Ordinal weekday of month: e.g. "Every 1st Friday", "Every 1st & 3rd Saturday", "Last Friday of the month"
  const weekdays = extractWeekdaySet(withoutTimes);
  const ordinalRegex = /\b(1st|first|2nd|second|3rd|third|4th|fourth|5th|fifth|last)\b/gi;
  const ordinals: Array<number | 'last'> = [];
  let ordMatch: RegExpExecArray | null;
  while ((ordMatch = ordinalRegex.exec(withoutTimes.toLowerCase())) !== null) {
    const mapped = ORDINAL_MAP[ordMatch[1].toLowerCase()];
    if (mapped !== undefined && !ordinals.includes(mapped)) {
      ordinals.push(mapped);
    }
  }

  const monthRestriction = extractMonthRestriction(withoutTimes);

  if (weekdays.size > 0 && ordinals.length > 0) {
    const dateKeys = gridDates
      .filter(({ dateObj }) => {
        if (!weekdays.has(dateObj.getDay())) return false;
        if (monthRestriction !== null && dateObj.getMonth() !== monthRestriction) return false;
        const weekOfMonth = Math.floor((dateObj.getDate() - 1) / 7) + 1;
        const nextWeek = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + 7);
        const isLastWeekday = nextWeek.getMonth() !== dateObj.getMonth();
        return ordinals.includes(weekOfMonth) || (ordinals.includes('last') && isLastWeekday);
      })
      .map((d) => d.dateKey);
    return { dateKeys, matchedRule: true, isRecurring: true };
  }

  // 6. Recurring weekdays / ranges / daily / weekdays / weekends (e.g. "Every Wednesday 8:00AM - 12:00NN")
  if (weekdays.size > 0) {
    const dateKeys = gridDates
      .filter(({ dateObj }) => {
        if (!weekdays.has(dateObj.getDay())) return false;
        if (monthRestriction !== null && dateObj.getMonth() !== monthRestriction) return false;
        return true;
      })
      .map((d) => d.dateKey);
    return { dateKeys, matchedRule: true, isRecurring: true };
  }

  // 7. Monthly day-of-month recurrence: e.g. "Every 15th", "Every 15th & 30th", "Last day of the month"
  if (/(?:every|monthly|of\s+(?:every|each|the)\s+month|end\s+of\s+(?:the\s+)?month)/i.test(withoutTimes)) {
    const targetDays = new Set<number>();
    const includeLastDay = /\b(?:last\s+day|end\s+of\s+(?:the\s+)?month)\b/i.test(withoutTimes);

    const ordDayRegex = /\b(\d{1,2})(?:st|nd|rd|th)\b/gi;
    let ordDayMatch: RegExpExecArray | null;
    while ((ordDayMatch = ordDayRegex.exec(withoutTimes)) !== null) {
      const n = Number(ordDayMatch[1]);
      if (n >= 1 && n <= 31) targetDays.add(n);
    }

    if (targetDays.size === 0 && /of\s+(?:every|each|the)\s+month/i.test(withoutTimes)) {
      const plainDayRegex = /\b(\d{1,2})\b/g;
      let plainMatch: RegExpExecArray | null;
      while ((plainMatch = plainDayRegex.exec(withoutTimes)) !== null) {
        const n = Number(plainMatch[1]);
        if (n >= 1 && n <= 31) targetDays.add(n);
      }
    }

    if (targetDays.size > 0 || includeLastDay) {
      const dateKeys = gridDates
        .filter(({ dateObj }) => {
          if (monthRestriction !== null && dateObj.getMonth() !== monthRestriction) return false;
          const lastDayOfMonth = new Date(dateObj.getFullYear(), dateObj.getMonth() + 1, 0).getDate();
          if (includeLastDay && dateObj.getDate() === lastDayOfMonth) return true;
          return targetDays.has(dateObj.getDate());
        })
        .map((d) => d.dateKey);
      return { dateKeys, matchedRule: true, isRecurring: true };
    }
  }

  // 8. Native Date.parse fallback for other standard date strings containing digits
  if (/\d/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      const key = toLocalIsoDate(new Date(parsed));
      return {
        dateKeys: gridKeySet.has(key) ? [key] : [],
        matchedRule: true,
        isRecurring: false,
      };
    }
  }

  return { dateKeys: [], matchedRule: false, isRecurring: false };
};

const formatReadableDate = (isoDate: string): string => {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
  return dateObj.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const getCategoryBadgeStyle = (category: CalendarEvent['category']): string => {
  switch (category) {
    case 'Hearing':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'Deadline':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Disaster Drill':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    case 'Community':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Inspection':
      return 'bg-teal-50 text-teal-800 border-teal-200';
    default:
      return 'bg-[#E5EFFB] text-blue-900 border-[#C7DCF8]';
  }
};

const getCategoryDotStyle = (category: CalendarEvent['category']): string => {
  switch (category) {
    case 'Hearing':
      return 'bg-purple-500';
    case 'Deadline':
      return 'bg-amber-500';
    case 'Disaster Drill':
      return 'bg-rose-500';
    case 'Community':
      return 'bg-emerald-500';
    case 'Inspection':
      return 'bg-teal-500';
    default:
      return 'bg-[#233B63]';
  }
};

export const CentralCalendar: React.FC = () => {
  const {
    calendarEvents,
    luponCases,
    healthPrograms,
    businesses,
    dispatches,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    canAccessModule,
    setActiveModule,
    currentTenant,
    currentUser,
    canAddRecords,
    canDeleteRecords,
  } = useBPMS();

  const hiddenStorageKey = `bpms_calendar_hidden_${currentTenant.id}`;
  const [hiddenSyncedIds, setHiddenSyncedIds] = useState<string[]>(() => {
    if (isMobileClientDevice()) return [];
    try {
      const saved = localStorage.getItem(hiddenStorageKey);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const persistHiddenIds = (next: string[]) => {
    setHiddenSyncedIds(next);
    if (isMobileClientDevice()) return;
    try {
      localStorage.setItem(hiddenStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CalendarEvent['category']>('All');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [viewingEntryId, setViewingEntryId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit Event Form State
  const todayStr = toLocalIsoDate(new Date());
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CalendarEvent['category']>('Session');
  const [eventDate, setEventDate] = useState(todayStr);
  const [eventTime, setEventTime] = useState('09:00');
  const [venue, setVenue] = useState('Barangay Hall Session Room');
  const [responsiblePerson, setResponsiblePerson] = useState(currentUser.name);
  const [notes, setNotes] = useState('');

  // Build unified schedule list combining manual events + live module schedules
  const allEntries = useMemo<UnifiedCalendarEntry[]>(() => {
    const items: UnifiedCalendarEntry[] = [];

    // 1. Manual calendar events
    for (const evt of calendarEvents) {
      items.push({
        id: evt.id,
        rawId: evt.id,
        source: 'manual',
        sourceLabel: 'Scheduled Event',
        title: evt.title,
        category: evt.category,
        dateTime: evt.dateTime,
        sortKey: parseSortTimestamp(evt.dateTime),
        venue: evt.venue,
        responsiblePerson: evt.responsiblePerson,
        linkedModule: evt.linkedModule,
        targetModuleId: evt.linkedModule?.toLowerCase().includes('lupon')
          ? 'lupon'
          : evt.linkedModule?.toLowerCase().includes('health')
          ? 'health'
          : evt.linkedModule?.toLowerCase().includes('business')
          ? 'businesses'
          : undefined,
        notes: evt.notes,
      });
    }

    // 2. Live Lupon cases (hearings, 15-day mediation deadlines, 10-day repudiation windows)
    if (canAccessModule('lupon')) {
      for (const kp of luponCases) {
        if (kp.stage === 'dismissed') continue;

        if (kp.hearingDate) {
          items.push({
            id: `sync-lupon-hearing-${kp.id}`,
            rawId: kp.id,
            source: 'lupon_hearing',
            sourceLabel: 'Lupon Hearing',
            title: `${kp.docketNumber}: ${kp.complainantName} vs ${kp.respondentName} — Conciliation Hearing`,
            category: 'Hearing',
            dateTime: kp.hearingDate,
            sortKey: parseSortTimestamp(kp.hearingDate),
            venue: kp.hearingVenue || 'Barangay Lupon Mediation Hall',
            responsiblePerson: kp.mediatorName || currentTenant.captainName,
            linkedModule: 'Lupon & KP Cases',
            targetModuleId: 'lupon',
            statusBadge: kp.stage.replace(/_/g, ' '),
            notes: `Dispute Subject: ${kp.disputeSubject}${kp.notes ? `\n${kp.notes}` : ''}`,
          });
        }

        if (kp.stage === 'mediation' || kp.stage === 'pangkat_conciliation') {
          items.push({
            id: `sync-lupon-deadline-${kp.id}`,
            rawId: kp.id,
            source: 'lupon_deadline',
            sourceLabel: 'Lupon Statutory Clock',
            title: `${kp.docketNumber}: 15-Day Mediation Deadline (${kp.complainantName} vs ${kp.respondentName})`,
            category: 'Deadline',
            dateTime: kp.mediationDeadline,
            sortKey: parseSortTimestamp(kp.mediationDeadline),
            venue: kp.hearingVenue || 'Barangay Lupon Mediation Hall',
            responsiblePerson: kp.mediatorName || currentTenant.captainName,
            linkedModule: 'Lupon & KP Cases',
            targetModuleId: 'lupon',
            statusBadge: kp.stage.replace(/_/g, ' '),
            notes: `Subject: ${kp.disputeSubject}. Filed: ${kp.dateFiled}. Statutory mediation window under RA 7160 Sec. 410.`,
          });
        }

        if (kp.stage === 'settled' && kp.repudiationDeadline) {
          items.push({
            id: `sync-lupon-repud-${kp.id}`,
            rawId: kp.id,
            source: 'lupon_repudiation',
            sourceLabel: 'Lupon Settlement Window',
            title: `${kp.docketNumber}: 10-Day Settlement Repudiation Expiry (${kp.complainantName} vs ${kp.respondentName})`,
            category: 'Deadline',
            dateTime: kp.repudiationDeadline,
            sortKey: parseSortTimestamp(kp.repudiationDeadline),
            venue: kp.hearingVenue || 'Barangay Lupon Office',
            responsiblePerson: kp.mediatorName || currentTenant.captainName,
            linkedModule: 'Lupon & KP Cases',
            targetModuleId: 'lupon',
            statusBadge: 'Settled',
            notes: kp.settlementTerms
              ? `Settlement Terms: ${kp.settlementTerms}`
              : `Settled on ${kp.settlementDate || kp.dateFiled}. Final execution after 10-day repudiation window.`,
          });
        }
      }
    }

    // 3. Live Health Programs & Outreach Schedules
    if (canAccessModule('health')) {
      for (const hp of healthPrograms) {
        items.push({
          id: `sync-health-${hp.id}`,
          rawId: hp.id,
          source: 'health',
          sourceLabel: 'Health Program',
          title: `Health Program: ${hp.title}`,
          category: 'Community',
          dateTime: hp.schedule,
          sortKey: parseSortTimestamp(hp.schedule),
          venue: hp.venue,
          responsiblePerson: hp.coordinator,
          linkedModule: 'Health & Community',
          targetModuleId: 'health',
          statusBadge: `Target: ${hp.targetCount}`,
          notes: `Beneficiaries: ${hp.beneficiaries}. Target Reach: ${hp.targetCount} residents.`,
        });
      }
    }

    // 4. Live Business Permit Renewal / Expiry Deadlines
    if (canAccessModule('businesses')) {
      for (const biz of businesses) {
        if (!biz.expiryDate) continue;
        items.push({
          id: `sync-biz-${biz.id}`,
          rawId: biz.id,
          source: 'business',
          sourceLabel: 'Business Permit Expiry',
          title: `Permit Renewal Deadline: ${biz.businessName} (${biz.businessId})`,
          category: 'Deadline',
          dateTime: biz.expiryDate,
          sortKey: parseSortTimestamp(biz.expiryDate),
          venue: `${biz.businessAddress} (${biz.purok})`,
          responsiblePerson: biz.ownerName,
          linkedModule: 'Business Permits',
          targetModuleId: 'businesses',
          statusBadge: biz.permitStatus,
          notes: `Proprietor: ${biz.ownerName} · Line of Business: ${biz.lineOfBusiness} · Last Renewal: ${biz.lastRenewalDate}`,
        });
      }
    }

    // 5. Ongoing Tanod Patrols / Operations
    if (canAccessModule('tanod')) {
      for (const dsp of dispatches) {
        if (dsp.status !== 'Ongoing') continue;
        items.push({
          id: `sync-tanod-${dsp.id}`,
          rawId: dsp.id,
          source: 'tanod',
          sourceLabel: 'Active Tanod Dispatch',
          title: `${dsp.dispatchNumber}: ${dsp.purpose} (${dsp.purok})`,
          category: 'Community',
          dateTime: dsp.dateTime,
          sortKey: parseSortTimestamp(dsp.dateTime),
          venue: dsp.purok,
          responsiblePerson: dsp.teamLeader,
          linkedModule: 'Peace & Order / Tanod',
          targetModuleId: 'tanod',
          statusBadge: dsp.status,
          notes: `Team Members: ${dsp.members.join(', ')}${dsp.remarks ? `\nRemarks: ${dsp.remarks}` : ''}`,
        });
      }
    }

    return items
      .filter((item) => !hiddenSyncedIds.includes(item.id))
      .sort((a, b) => a.sortKey - b.sortKey);
  }, [
    calendarEvents,
    luponCases,
    healthPrograms,
    businesses,
    dispatches,
    hiddenSyncedIds,
    canAccessModule,
    currentTenant.captainName,
  ]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((entry) => {
      const matchCat = categoryFilter === 'All' || entry.category === categoryFilter;
      const matchQ =
        !q ||
        (entry.title || '').toLowerCase().includes(q) ||
        (entry.venue || '').toLowerCase().includes(q) ||
        (entry.responsiblePerson || '').toLowerCase().includes(q) ||
        (entry.sourceLabel || '').toLowerCase().includes(q) ||
        Boolean(entry.notes && entry.notes.toLowerCase().includes(q));
      return matchCat && matchQ;
    });
  }, [allEntries, search, categoryFilter]);

  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstOfMonth = new Date(year, month, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    const cells: Array<{
      dateKey: string;
      dateObj: Date;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
    }> = [];

    for (let idx = 0; idx < totalCells; idx++) {
      const dayOffset = idx - startWeekday + 1;
      const cellDate = new Date(year, month, dayOffset);
      const dateKey = toLocalIsoDate(cellDate);
      cells.push({
        dateKey,
        dateObj: cellDate,
        dayNumber: cellDate.getDate(),
        isCurrentMonth: cellDate.getMonth() === month && cellDate.getFullYear() === year,
        isToday: dateKey === todayStr,
      });
    }

    return cells;
  }, [calendarMonth, todayStr]);

  const { entriesByDate, recurringEntryIds, undatedEntries } = useMemo(() => {
    const byDate = new Map<string, UnifiedCalendarEntry[]>();
    const recurringIds = new Set<string>();
    const undated: UnifiedCalendarEntry[] = [];

    for (const entry of filteredEntries) {
      const resolved = resolveScheduleDatesForGrid(entry.dateTime, calendarDays);
      if (resolved.matchedRule) {
        if (resolved.isRecurring) {
          recurringIds.add(entry.id);
        }
        for (const dateKey of resolved.dateKeys) {
          const list = byDate.get(dateKey) || [];
          list.push(entry);
          byDate.set(dateKey, list);
        }
      } else {
        undated.push(entry);
      }
    }

    return { entriesByDate: byDate, recurringEntryIds: recurringIds, undatedEntries: undated };
  }, [filteredEntries, calendarDays]);

  const currentMonthLabel = useMemo(() => {
    return new Date(calendarMonth.year, calendarMonth.month, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [calendarMonth]);

  const currentMonthEventCount = useMemo(() => {
    const prefix = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(2, '0')}-`;
    let count = 0;
    entriesByDate.forEach((list, dateKey) => {
      if (dateKey.startsWith(prefix)) count += list.length;
    });
    return count;
  }, [entriesByDate, calendarMonth]);

  const selectedDateEntries = selectedDateKey ? entriesByDate.get(selectedDateKey) || [] : [];

  const goToPreviousMonth = () => {
    setCalendarMonth((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const goToNextMonth = () => {
    setCalendarMonth((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const goToTodayMonth = () => {
    const now = new Date();
    setCalendarMonth({ year: now.getFullYear(), month: now.getMonth() });
  };

  const viewingEntry = viewingEntryId
    ? allEntries.find((item) => item.id === viewingEntryId) || null
    : null;

  const openNewEventModal = (prefillDate?: string) => {
    setEditingEventId(null);
    setTitle('');
    setCategory('Session');
    setEventDate(prefillDate && /^\d{4}-\d{2}-\d{2}$/.test(prefillDate) ? prefillDate : todayStr);
    setEventTime('09:00');
    setVenue('Barangay Hall Session Room');
    setResponsiblePerson(currentUser.name);
    setNotes('');
    setShowEventModal(true);
  };

  const openEditEventModal = (entry: UnifiedCalendarEntry) => {
    if (entry.source !== 'manual') return;
    setEditingEventId(entry.rawId);
    setTitle(entry.title);
    setCategory(entry.category);
    const parts = entry.dateTime.split(/[ T]/);
    setEventDate(parts[0] && /^\d{4}-\d{2}-\d{2}$/.test(parts[0]) ? parts[0] : todayStr);
    setEventTime(parts[1] && /^\d{2}:\d{2}/.test(parts[1]) ? parts[1].slice(0, 5) : '09:00');
    setVenue(entry.venue);
    setResponsiblePerson(entry.responsiblePerson);
    setNotes(entry.notes || '');
    setViewingEntryId(null);
    setShowEventModal(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !eventDate) return;

    const formattedDateTime = eventTime ? `${eventDate} ${eventTime}` : eventDate;
    const payload = {
      title: title.trim(),
      category,
      dateTime: formattedDateTime,
      venue: venue.trim() || 'Barangay Hall',
      responsiblePerson: responsiblePerson.trim() || currentUser.name,
      notes: notes.trim() || undefined,
    };

    if (editingEventId) {
      updateCalendarEvent(editingEventId, payload);
    } else {
      addCalendarEvent(payload);
    }

    setShowEventModal(false);
    setEditingEventId(null);
    setTitle('');
    setNotes('');
  };

  const handleDeleteEntry = (entry: UnifiedCalendarEntry) => {
    if (entry.source === 'manual') {
      deleteCalendarEvent(entry.rawId);
    } else {
      persistHiddenIds(Array.from(new Set([...hiddenSyncedIds, entry.id])));
    }
    setConfirmDeleteId(null);
    if (viewingEntryId === entry.id) {
      setViewingEntryId(null);
    }
  };

  const renderSourceIcon = (source: UnifiedCalendarEntry['source']) => {
    if (source.startsWith('lupon')) return <Scale className="w-3.5 h-3.5 text-purple-700" />;
    if (source === 'health') return <HeartPulse className="w-3.5 h-3.5 text-emerald-700" />;
    if (source === 'business') return <Store className="w-3.5 h-3.5 text-amber-700" />;
    if (source === 'tanod') return <Shield className="w-3.5 h-3.5 text-blue-700" />;
    return <CalendarIcon className="w-3.5 h-3.5 text-[#233B63]" />;
  };

  const categories: Array<'All' | CalendarEvent['category']> = [
    'All',
    'Hearing',
    'Deadline',
    'Session',
    'Community',
    'Inspection',
    'Disaster Drill',
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Universal LGU Schedule Engine</span>
          </div>
          <h2 className="text-lg lg:text-xl font-extrabold text-[#233B63] mt-0.5">
            Central Calendar, Hearings &amp; Deadlines
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live sync of scheduled barangay events, Lupon hearings &amp; statutory deadlines, health programs, and permit renewals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hiddenSyncedIds.length > 0 && (
            <button
              type="button"
              onClick={() => persistHiddenIds([])}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore {hiddenSyncedIds.length} Hidden
            </button>
          )}
          {canAddRecords && (
            <button
              type="button"
              onClick={() => openNewEventModal()}
              className="px-3.5 py-2 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Schedule New Event
            </button>
          )}
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hearings, Lupon docket #, deadlines, venues, officials..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>

          {/* Mobile Category & View Mode Dropdowns */}
          <div className="md:hidden grid grid-cols-2 gap-2">
            <select
              aria-label="Filter calendar category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All' | CalendarEvent['category'])}
              className="w-full px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl font-medium text-slate-700 focus:bg-white focus:outline-blue-500"
            >
              {categories.map((cat) => {
                const count =
                  cat === 'All'
                    ? allEntries.length
                    : allEntries.filter((e) => e.category === cat).length;
                return (
                  <option key={cat} value={cat}>
                    {cat} ({count})
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Select schedule view mode"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as 'list' | 'calendar')}
              className="w-full px-3 py-2 text-xs bg-[#F4F7FB] border border-slate-200 rounded-xl font-semibold text-[#233B63] focus:bg-white focus:outline-blue-500 cursor-pointer"
            >
              <option value="list">List View</option>
              <option value="calendar">Calendar View</option>
            </select>
          </div>
        </div>

        {/* Desktop Category Filter Buttons + Far-Right View Mode Dropdown */}
        <div className="hidden md:flex items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const count =
                cat === 'All'
                  ? allEntries.length
                  : allEntries.filter((e) => e.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#233B63] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="shrink-0">
            <select
              aria-label="Select schedule view mode"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as 'list' | 'calendar')}
              className="px-3 py-1.5 text-xs bg-[#F4F7FB] hover:bg-slate-100 border border-slate-200 rounded-lg font-semibold text-[#233B63] focus:bg-white focus:outline-blue-500 transition-colors cursor-pointer"
            >
              <option value="list">List View</option>
              <option value="calendar">Calendar View</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content: List View vs Calendar View */}
      {viewMode === 'list' ? (
        <div className="space-y-3">
          {filteredEntries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
              No scheduled events, hearings, or deadlines match the selected filters.
            </div>
          ) : (
            filteredEntries.map((evt) => (
              <div
                key={evt.id}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-blue-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${getCategoryBadgeStyle(
                        evt.category
                      )}`}
                    >
                      {evt.category}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                      {renderSourceIcon(evt.source)}
                      {evt.sourceLabel}
                    </span>
                    {evt.statusBadge && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100 capitalize">
                        {evt.statusBadge}
                      </span>
                    )}
                  </div>

                  <div className="font-bold text-[#233B63] text-sm break-words leading-snug">
                    {evt.title}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {evt.dateTime}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {evt.venue}
                    </span>
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {evt.responsiblePerson}
                    </span>
                  </div>
                </div>

                {/* Actions: View, Edit (manual), Delete */}
                <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  {canDeleteRecords && confirmDeleteId === evt.id ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-rose-700">
                        {evt.source === 'manual' ? 'Delete event?' : 'Remove from calendar?'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(evt)}
                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setViewingEntryId(evt.id);
                        }}
                        className="px-2.5 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      {evt.source === 'manual' && (
                        <button
                          type="button"
                          onClick={() => openEditEventModal(evt)}
                          title="Edit Event"
                          aria-label={`Edit ${evt.title}`}
                          className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(evt.id)}
                          title={evt.source === 'manual' ? 'Delete Event' : 'Remove from Calendar'}
                          aria-label={`Delete ${evt.title}`}
                          className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            {/* Calendar Month Toolbar */}
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#233B63] leading-tight">
                  {currentMonthLabel}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {currentMonthEventCount === 0
                    ? 'No scheduled items in this month · Click any date to inspect or schedule.'
                    : `${currentMonthEventCount} scheduled ${
                        currentMonthEventCount === 1 ? 'item' : 'items'
                      } in ${currentMonthLabel} · Click any date to view details.`}
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={goToPreviousMonth}
                  aria-label="Previous month"
                  className="p-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={goToTodayMonth}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-[#233B63] transition-colors cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={goToNextMonth}
                  aria-label="Next month"
                  className="p-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
              {WEEKDAY_LABELS.map((dayName) => (
                <div
                  key={dayName}
                  className="py-2 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500"
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* Month Grid */}
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 border-b border-slate-100">
              {calendarDays.map((cell) => {
                const dayEntries = entriesByDate.get(cell.dateKey) || [];
                const hasEvents = dayEntries.length > 0;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      setSelectedDateKey(cell.dateKey);
                    }}
                    className={`min-h-[84px] sm:min-h-[110px] p-1.5 sm:p-2 text-left flex flex-col justify-start gap-1 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-400 ${
                      !cell.isCurrentMonth
                        ? 'bg-slate-50/70 text-slate-400 hover:bg-slate-100/80'
                        : hasEvents
                        ? 'bg-blue-50/25 hover:bg-[#E5EFFB]/60'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                          cell.isToday
                            ? 'bg-[#233B63] text-white shadow-xs'
                            : cell.isCurrentMonth
                            ? 'text-slate-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>
                      {hasEvents && (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#E5EFFB] text-[#233B63] text-[10px] font-bold leading-none">
                          {dayEntries.length}
                        </span>
                      )}
                    </div>

                    {/* Desktop/Tablet Event Pills */}
                    {hasEvents && (
                      <div className="hidden sm:flex flex-col gap-1 w-full mt-0.5">
                        {dayEntries.slice(0, 2).map((evt) => (
                          <div
                            key={evt.id}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold truncate leading-tight ${getCategoryBadgeStyle(
                              evt.category
                            )}`}
                            title={`${evt.category}: ${evt.title}`}
                          >
                            {evt.title}
                          </div>
                        ))}
                        {dayEntries.length > 2 && (
                          <span className="text-[10px] font-bold text-[#233B63] pl-1">
                            +{dayEntries.length - 2} more
                          </span>
                        )}
                      </div>
                    )}

                    {/* Compact Mobile Dot Indicators */}
                    {hasEvents && (
                      <div className="flex sm:hidden flex-wrap items-center gap-1 mt-auto pt-1">
                        {dayEntries.slice(0, 4).map((evt) => (
                          <span
                            key={evt.id}
                            className={`w-2 h-2 rounded-full ${getCategoryDotStyle(evt.category)}`}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Category Color Legend */}
            <div className="px-4 py-2.5 bg-slate-50/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
              {(['Hearing', 'Deadline', 'Session', 'Community', 'Inspection', 'Disaster Drill'] as const).map(
                (cat) => (
                  <span key={cat} className="inline-flex items-center gap-1.5 font-medium">
                    <span className={`w-2.5 h-2.5 rounded-full ${getCategoryDotStyle(cat)}`} />
                    {cat}
                  </span>
                )
              )}
            </div>
          </div>

          {/* Flexible / TBA Schedules without a specific or recurring calendar pattern */}
          {undatedEntries.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#233B63] uppercase tracking-wide">
                  Flexible / Unscheduled Items ({undatedEntries.length})
                </h4>
                <span className="text-[11px] text-slate-400">No fixed date or weekday pattern set</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {undatedEntries.map((evt) => (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      setViewingEntryId(evt.id);
                    }}
                    className="p-3 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-[#F4F7FB]/70 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border uppercase ${getCategoryBadgeStyle(
                          evt.category
                        )}`}
                      >
                        {evt.category}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500">{evt.sourceLabel}</span>
                    </div>
                    <div className="text-xs font-bold text-[#233B63] truncate">{evt.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{evt.dateTime}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CLICKABLE CALENDAR DATE DETAILS SMALL WINDOW */}
      {selectedDateKey && (
        <div
          onClick={() => {
            setConfirmDeleteId(null);
            setSelectedDateKey(null);
          }}
          className="fixed inset-0 z-[75] bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[85dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <CalendarIcon className="w-3.5 h-3.5 text-[#233B63]" />
                  <span>Scheduled Details</span>
                </div>
                <h3 className="text-sm font-extrabold text-[#233B63] mt-0.5 truncate">
                  {formatReadableDate(selectedDateKey)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setSelectedDateKey(null);
                }}
                aria-label="Close date schedule window"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {selectedDateEntries.length === 0 ? (
                <div className="py-8 px-4 text-center space-y-1.5">
                  <div className="text-xs font-semibold text-slate-600">
                    No scheduled events on this date.
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {canAddRecords
                      ? 'Use the button below to add an official hearing, session, or deadline for this day.'
                      : 'Select another highlighted date on the calendar to review scheduled activities.'}
                  </p>
                </div>
              ) : (
                selectedDateEntries.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-3 rounded-xl border border-slate-200/90 hover:border-blue-200 bg-slate-50/40 space-y-2 transition-colors"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${getCategoryBadgeStyle(
                          evt.category
                        )}`}
                      >
                        {evt.category}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-white text-slate-600 border border-slate-200">
                        {renderSourceIcon(evt.source)}
                        {evt.sourceLabel}
                      </span>
                      {recurringEntryIds.has(evt.id) && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Recurring
                        </span>
                      )}
                      {evt.statusBadge && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100 capitalize">
                          {evt.statusBadge}
                        </span>
                      )}
                    </div>

                    <div className="font-bold text-[#233B63] text-xs sm:text-sm leading-snug break-words">
                      {evt.title}
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1.5 font-medium text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{evt.dateTime}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{evt.venue}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{evt.responsiblePerson}</span>
                      </div>
                    </div>

                    {evt.notes && (
                      <p className="text-[11px] text-slate-500 bg-white border border-slate-100 rounded-lg p-2 line-clamp-2 whitespace-pre-line">
                        {evt.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t border-slate-200/70">
                      {canDeleteRecords && confirmDeleteId === evt.id ? (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-rose-700">
                            {evt.source === 'manual' ? 'Delete?' : 'Remove?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(evt)}
                            className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            Confirm
                          </button>
                        </div>
                      ) : (
                        <>
                          {evt.targetModuleId && canAccessModule(evt.targetModuleId) && (
                            <button
                              type="button"
                              onClick={() => {
                                const mod = evt.targetModuleId!;
                                setSelectedDateKey(null);
                                setActiveModule(mod);
                              }}
                              className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" /> Module
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setViewingEntryId(evt.id);
                            }}
                            className="px-2.5 py-1 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> Details
                          </button>
                          {evt.source === 'manual' && (
                            <button
                              type="button"
                              onClick={() => openEditEventModal(evt)}
                              title="Edit Event"
                              aria-label={`Edit ${evt.title}`}
                              className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDeleteRecords && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(evt.id)}
                              title={evt.source === 'manual' ? 'Delete Event' : 'Remove from Calendar'}
                              aria-label={`Delete ${evt.title}`}
                              className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-xs shrink-0">
              {canAddRecords ? (
                <button
                  type="button"
                  onClick={() => openNewEventModal(selectedDateKey)}
                  className="px-3 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Schedule on This Date
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setSelectedDateKey(null);
                }}
                className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW SCHEDULE DETAILS MODAL */}
      {viewingEntry && (
        <div
          onClick={() => {
            setConfirmDeleteId(null);
            setViewingEntryId(null);
          }}
          className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${getCategoryBadgeStyle(
                      viewingEntry.category
                    )}`}
                  >
                    {viewingEntry.category}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {viewingEntry.sourceLabel}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#233B63] break-words leading-snug">
                  {viewingEntry.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setViewingEntryId(null);
                }}
                aria-label="Close schedule details"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3.5 text-xs text-slate-700 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <span className="text-[11px] text-slate-400 block">Date &amp; Time / Schedule:</span>
                  <strong className="text-[#233B63]">{viewingEntry.dateTime}</strong>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block">Responsible Official / Lead:</span>
                  <strong className="text-slate-800">{viewingEntry.responsiblePerson}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[11px] text-slate-400 block">Venue / Location:</span>
                  <strong className="text-slate-800">{viewingEntry.venue}</strong>
                </div>
                {viewingEntry.linkedModule && (
                  <div className="sm:col-span-2">
                    <span className="text-[11px] text-slate-400 block">Source Module:</span>
                    <strong className="text-blue-800">
                      {MODULE_LABELS[viewingEntry.targetModuleId || ''] || viewingEntry.linkedModule}
                    </strong>
                  </div>
                )}
              </div>

              {viewingEntry.notes && (
                <div className="p-3 bg-blue-50/40 border border-blue-100 rounded-xl space-y-1">
                  <span className="text-[11px] font-bold text-slate-600 block">Details &amp; Notes</span>
                  <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                    {viewingEntry.notes}
                  </p>
                </div>
              )}

              {viewingEntry.targetModuleId && canAccessModule(viewingEntry.targetModuleId) && (
                <div className="flex items-center justify-between gap-2 p-3 bg-[#F4F7FB] rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-600 font-medium">
                    Synced live from {MODULE_LABELS[viewingEntry.targetModuleId] || viewingEntry.linkedModule}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const mod = viewingEntry.targetModuleId!;
                      setViewingEntryId(null);
                      setActiveModule(mod);
                    }}
                    className="px-3 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Module
                  </button>
                </div>
              )}
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs shrink-0">
              <div className="flex items-center gap-2">
                {viewingEntry.source === 'manual' && (
                  <button
                    type="button"
                    onClick={() => openEditEventModal(viewingEntry)}
                    className="px-3 py-1.5 bg-[#E5EFFB] hover:bg-blue-100 text-[#233B63] border border-[#C7DCF8] rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                )}
                {canDeleteRecords &&
                  (confirmDeleteId === viewingEntry.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(viewingEntry)}
                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(viewingEntry.id)}
                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {viewingEntry.source === 'manual' ? 'Delete' : 'Remove'}
                    </button>
                  ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setViewingEntryId(null);
                }}
                className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white rounded-lg font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCHEDULE / EDIT EVENT MODAL */}
      {showEventModal && (
        <div className="fixed inset-0 z-[90] bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 md:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-[#F4F7FB] flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-[#233B63]">
                {editingEventId ? 'Edit Official Calendar Entry' : 'Schedule Official Calendar Entry'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingEventId(null);
                  setShowEventModal(false);
                }}
                aria-label="Close calendar form"
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="p-4 md:p-5 overflow-y-auto space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Regular Session, Lupon Hearing, Medical Mission..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CalendarEvent['category'])}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  >
                    <option value="Session">Council Session</option>
                    <option value="Hearing">Lupon Hearing</option>
                    <option value="Inspection">Project Inspection</option>
                    <option value="Deadline">Statutory Deadline</option>
                    <option value="Community">Community Activity</option>
                    <option value="Disaster Drill">Disaster Drill</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Time</label>
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Venue / Location *</label>
                  <input
                    type="text"
                    required
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Responsible Official</label>
                  <input
                    type="text"
                    value={responsiblePerson}
                    onChange={(e) => setResponsiblePerson(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Notes / Agenda (Optional)</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details, case references, or required documents..."
                  className="w-full p-2 border border-slate-300 rounded-lg focus:outline-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEventId(null);
                    setShowEventModal(false);
                  }}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#233B63] hover:bg-[#1a2d4c] text-white font-semibold rounded-lg cursor-pointer"
                >
                  {editingEventId ? 'Save Changes' : 'Add to Calendar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
