import { Lesson, ScheduleProposal } from '../types';

export interface TimeZoneOption {
  value: string;
  label: string;
  region: string;
}

export const COMMON_TIMEZONES: TimeZoneOption[] = [
  { value: 'Asia/Manila', label: 'Asia/Manila (Philippines Time - PHT)', region: 'Asia & Pacific' },
  { value: 'Europe/London', label: 'Europe/London (UK - GMT / BST)', region: 'Europe' },
  { value: 'America/New_York', label: 'America/New_York (US Eastern - EST / EDT)', region: 'North America' },
  { value: 'America/Chicago', label: 'America/Chicago (US Central - CST / CDT)', region: 'North America' },
  { value: 'America/Denver', label: 'America/Denver (US Mountain - MST / MDT)', region: 'North America' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (US Pacific - PST / PDT)', region: 'North America' },
  { value: 'America/Toronto', label: 'America/Toronto (Canada Eastern)', region: 'North America' },
  { value: 'America/Vancouver', label: 'America/Vancouver (Canada Pacific)', region: 'North America' },
  { value: 'Europe/Paris', label: 'Europe/Paris (Central European Time - CET / CEST)', region: 'Europe' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (Germany - CET / CEST)', region: 'Europe' },
  { value: 'Europe/Madrid', label: 'Europe/Madrid (Spain - CET / CEST)', region: 'Europe' },
  { value: 'Europe/Rome', label: 'Europe/Rome (Italy - CET / CEST)', region: 'Europe' },
  { value: 'Europe/Dublin', label: 'Europe/Dublin (Ireland - IST / GMT)', region: 'Europe' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT)', region: 'Asia & Pacific' },
  { value: 'Asia/Hong_Kong', label: 'Asia/Hong_Kong (HKT)', region: 'Asia & Pacific' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (Japan - JST)', region: 'Asia & Pacific' },
  { value: 'Asia/Seoul', label: 'Asia/Seoul (Korea - KST)', region: 'Asia & Pacific' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (Gulf Standard Time - GST)', region: 'Middle East' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (India Standard Time - IST)', region: 'Asia & Pacific' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST / AEDT)', region: 'Australia' },
  { value: 'Australia/Melbourne', label: 'Australia/Melbourne (AEST / AEDT)', region: 'Australia' },
  { value: 'Australia/Perth', label: 'Australia/Perth (AWST)', region: 'Australia' },
  { value: 'Pacific/Auckland', label: 'Pacific/Auckland (New Zealand - NZST / NZDT)', region: 'Australia' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)', region: 'Universal' },
];

/**
 * Automatically detects the client's current browser time zone.
 */
export function getUserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.length > 0) return tz;
  } catch {
    // Fallback
  }
  return 'Asia/Manila';
}

/**
 * Returns a friendly label for a timezone, e.g. "UK - GMT / BST" or "Asia/Manila (PHT)".
 */
export function getTimeZoneLabel(timeZone: string): string {
  const found = COMMON_TIMEZONES.find((t) => t.value === timeZone);
  if (found) return found.label;
  const abbr = getTimeZoneFriendlyName(timeZone);
  return `${timeZone} (${abbr})`;
}

/**
 * Formats a UTC ISO string in a specific timezone with duration.
 */
export function formatUtcInTimeZone(
  utcIsoStr: string,
  durationHours: number = 1.0,
  timeZone: string
): { dateStr: string; timeStr: string; endTimeStr: string; fullFormatted: string; dayOfWeek: string } {
  const startZoned = utcToZoned(utcIsoStr, timeZone);
  const startMs = new Date(utcIsoStr).getTime();
  const endMs = startMs + Math.round(durationHours * 3600 * 1000);
  const endZoned = utcToZoned(new Date(endMs).toISOString(), timeZone);

  return {
    dateStr: startZoned.displayDate,
    timeStr: startZoned.time12,
    endTimeStr: endZoned.time12,
    fullFormatted: `${startZoned.displayDate} at ${startZoned.time12} – ${endZoned.time12} (${startZoned.timeZoneAbbr})`,
    dayOfWeek: startZoned.dayOfWeek,
  };
}

/**
 * Returns a friendly, short timezone name or abbreviation (e.g., "PHT", "BST", "EDT", "UK time").
 */
export function getTimeZoneFriendlyName(timeZone: string, date: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    });
    const parts = formatter.formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName');
    if (tzPart && tzPart.value) {
      return tzPart.value;
    }
  } catch {
    // Fallback to simple split
  }
  const simple = timeZone.split('/').pop()?.replace(/_/g, ' ') || timeZone;
  return simple;
}

/**
 * Converts a local date string ("YYYY-MM-DD") and 24h time ("HH:mm") in a specific timezone
 * into an accurate ISO 8601 UTC string using native browser Intl formatting.
 */
export function zonedTimeToUtc(dateStr: string, time24Str: string, timeZone: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hours, minutes] = time24Str.split(':').map(Number);

  // Initial estimate in UTC
  let utcMillis = Date.UTC(y, m - 1, d, hours || 0, minutes || 0, 0, 0);

  // Iteratively refine using Intl.DateTimeFormat to find exact UTC timestamp
  for (let i = 0; i < 3; i++) {
    const testDate = new Date(utcMillis);
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
    });

    const parts = dtf.formatToParts(testDate);
    const partMap: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') {
        partMap[p.type] = parseInt(p.value, 10);
      }
    }

    // Adjust hour 24 if returned as 24:00
    const testHour = partMap.hour === 24 ? 0 : partMap.hour;
    const testZonedMillis = Date.UTC(
      partMap.year,
      partMap.month - 1,
      partMap.day,
      testHour || 0,
      partMap.minute || 0,
      partMap.second || 0
    );

    const targetLocalMillis = Date.UTC(y, m - 1, d, hours || 0, minutes || 0, 0);
    const diff = targetLocalMillis - testZonedMillis;

    if (diff === 0) break;
    utcMillis += diff;
  }

  return new Date(utcMillis).toISOString();
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  dateStr: string; // YYYY-MM-DD
  time24: string; // HH:mm
  time12: string; // e.g. "3:00 PM"
  timeZoneAbbr: string; // e.g. "BST", "PHT"
  displayDate: string; // e.g. "August 30, 2026"
  dayOfWeek: string; // e.g. "Sunday"
  fullFormatted: string; // e.g. "August 30, 2026 at 3:00 PM"
}

/**
 * Converts a UTC ISO string into the target time zone components.
 */
export function utcToZoned(utcIsoStr: string, timeZone: string): ZonedParts {
  const date = new Date(utcIsoStr);
  
  const dtfDate = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  });

  const dtfTime = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  });

  const dtfTime24 = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const dtfMonthLong = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  // Extract date components
  const partsDate = dtfDate.formatToParts(date);
  const y = parseInt(partsDate.find((p) => p.type === 'year')?.value || '2026', 10);
  const m = parseInt(partsDate.find((p) => p.type === 'month')?.value || '1', 10);
  const d = parseInt(partsDate.find((p) => p.type === 'day')?.value || '1', 10);
  const dayOfWeek = partsDate.find((p) => p.type === 'weekday')?.value || '';

  const dateStr = `${y}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;

  const time12WithTz = dtfTime.format(date);
  const time24Parts = dtfTime24.formatToParts(date);
  const h24 = time24Parts.find((p) => p.type === 'hour')?.value || '00';
  const m24 = time24Parts.find((p) => p.type === 'minute')?.value || '00';
  const time24 = `${h24}:${m24}`;

  // Time 12 without tz
  const time12Formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const time12 = time12Formatter.format(date);

  const tzAbbr = getTimeZoneFriendlyName(timeZone, date);
  const displayDate = dtfMonthLong.format(date);

  return {
    year: y,
    month: m,
    day: d,
    dateStr,
    time24,
    time12,
    timeZoneAbbr: tzAbbr,
    displayDate,
    dayOfWeek,
    fullFormatted: `${displayDate} at ${time12}`,
  };
}

/**
 * Ensures a lesson has valid startUtc and endUtc timestamps.
 */
export function ensureLessonUtc(lesson: Lesson, defaultTutorTz: string = 'Asia/Manila'): { startUtc: string; endUtc: string } {
  if (lesson.startUtc && lesson.endUtc) {
    return { startUtc: lesson.startUtc, endUtc: lesson.endUtc };
  }

  const tutorTz = lesson.tutorTimeZone || defaultTutorTz;
  const startUtc = zonedTimeToUtc(lesson.date, lesson.startTime, tutorTz);
  const startMs = new Date(startUtc).getTime();
  const endMs = startMs + Math.round((Number(lesson.duration) || 1.0) * 3600 * 1000);
  const endUtc = new Date(endMs).toISOString();

  return { startUtc, endUtc };
}

/**
 * Formats a lesson for display in the viewer's active time zone.
 */
export function formatLessonForViewer(
  lesson: Lesson,
  viewerTimeZone: string,
  tutorTimeZone: string = 'Asia/Manila'
) {
  const { startUtc, endUtc } = ensureLessonUtc(lesson, tutorTimeZone);
  const startZoned = utcToZoned(startUtc, viewerTimeZone);
  const endZoned = utcToZoned(endUtc, viewerTimeZone);

  const isViewerTutor = viewerTimeZone === tutorTimeZone;

  return {
    dateDisplay: startZoned.displayDate,
    dayOfWeek: startZoned.dayOfWeek,
    timeRange: `${startZoned.time12} – ${endZoned.time12}`,
    localTimeDisplay: `${startZoned.time12} – ${endZoned.time12} (Your local time)`,
    viewerTimeZoneAbbr: startZoned.timeZoneAbbr,
    startZoned,
    endZoned,
    isViewerTutor,
  };
}

/**
 * Checks whether a proposed time interval in UTC overlaps with any active (non-cancelled) lesson.
 */
export function checkScheduleConflict(
  startUtc: string,
  endUtc: string,
  existingLessons: Lesson[],
  tutorTimeZone: string = 'Asia/Manila',
  excludeLessonId?: string
): { hasConflict: boolean; conflictingLesson?: Lesson } {
  const propStart = new Date(startUtc).getTime();
  const propEnd = new Date(endUtc).getTime();

  for (const lesson of existingLessons) {
    if (lesson.id === excludeLessonId) continue;
    if (lesson.status === 'Cancelled') continue;

    const { startUtc: lStart, endUtc: lEnd } = ensureLessonUtc(lesson, tutorTimeZone);
    const existingStart = new Date(lStart).getTime();
    const existingEnd = new Date(lEnd).getTime();

    // Overlap condition: existingStart < propEnd && existingEnd > propStart
    if (existingStart < propEnd && existingEnd > propStart) {
      return {
        hasConflict: true,
        conflictingLesson: lesson,
      };
    }
  }

  return { hasConflict: false };
}
