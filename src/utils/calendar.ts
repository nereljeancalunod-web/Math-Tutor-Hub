export function formatDateDisplay(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function getDayOfWeekName(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', { weekday: 'long' });
}

export function formatTime12h(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  h = h ? h : 12; // 0 becomes 12
  return `${h}:${m} ${ampm}`;
}

export function formatEndTime(startTime24: string, durationHours: number): string {
  if (!startTime24) return '';
  const [hStr, mStr] = startTime24.split(':').map(Number);
  const totalMinutes = hStr * 60 + mStr + Math.round(durationHours * 60);
  const endH = Math.floor(totalMinutes / 60) % 24;
  const endM = totalMinutes % 60;
  const formattedEndH = endH.toString().padStart(2, '0');
  const formattedEndM = endM.toString().padStart(2, '0');
  return formatTime12h(`${formattedEndH}:${formattedEndM}`);
}

export function getDaysInMonth(year: number, monthZeroIndexed: number): number {
  return new Date(year, monthZeroIndexed + 1, 0).getDate();
}

export function getFirstDayOfMonth(year: number, monthZeroIndexed: number): number {
  // 0 = Sunday, 1 = Monday, etc.
  return new Date(year, monthZeroIndexed, 1).getDay();
}

export function getWeekDays(referenceDate: Date): Date[] {
  const current = new Date(referenceDate);
  const day = current.getDay();
  // Start on Sunday
  const start = new Date(current);
  start.setDate(current.getDate() - day);
  
  const week: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    week.push(d);
  }
  return week;
}

export function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateGoogleMeetUrl(): string {
  const part1 = Math.random().toString(36).substring(2, 5);
  const part2 = Math.random().toString(36).substring(2, 6);
  const part3 = Math.random().toString(36).substring(2, 5);
  return `https://meet.google.com/${part1}-${part2}-${part3}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return toDateInputValue(d);
}

export function generateRecurringDates(
  startDateStr: string,
  daysOfWeek: number[],
  maxSessions: number = 8,
  intervalWeeks: number = 1,
  endDateStr?: string
): string[] {
  if (!startDateStr || daysOfWeek.length === 0 || maxSessions <= 0) return [];
  const results: string[] = [];
  const start = parseLocalDate(startDateStr);
  const end = endDateStr ? parseLocalDate(endDateStr) : null;
  const curr = new Date(start);

  const oneDayMs = 24 * 60 * 60 * 1000;
  for (let i = 0; i < 365 && results.length < maxSessions; i++) {
    if (end && curr > end) break;

    const dayOfWeek = curr.getDay(); // 0 = Sun, 1 = Mon...
    const diffDays = Math.round((curr.getTime() - start.getTime()) / oneDayMs);
    const weekIndex = Math.floor(diffDays / 7);

    if (daysOfWeek.includes(dayOfWeek) && (weekIndex % intervalWeeks === 0)) {
      results.push(toDateInputValue(curr));
    }
    curr.setDate(curr.getDate() + 1);
  }

  return results;
}

