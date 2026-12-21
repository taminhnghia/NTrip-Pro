import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';

export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function addDaysIso(dateIso: string, days: number): string {
  return format(addDays(parseISO(dateIso), days), 'yyyy-MM-dd');
}

export function diffNights(arrivalDate: string, departureDate: string): number {
  return differenceInCalendarDays(parseISO(departureDate), parseISO(arrivalDate));
}

export const daysBetween = diffNights;

export function isWeekendDate(dateIso: string): boolean {
  const day = parseISO(dateIso).getDay();
  return day === 5 || day === 6; // Friday / Saturday nights
}

export function listStayNights(arrivalDate: string, departureDate: string): string[] {
  const nights = diffNights(arrivalDate, departureDate);
  if (nights <= 0) return [];
  const list: string[] = [];
  for (let i = 0; i < nights; i++) {
    list.push(addDaysIso(arrivalDate, i));
  }
  return list;
}

/**
 * Date overlap check using check-in inclusive, checkout exclusive intervals: [start, end)
 * Adjacent stays (A departs 2026-12-20, B arrives 2026-12-20) do NOT overlap.
 */
export function dateRangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function formatShortDate(dateIso: string, locale: string = 'vi'): string {
  if (!dateIso) return '—';
  try {
    const d = parseISO(dateIso.slice(0, 10));
    const intl = locale === 'vi' ? 'vi-VN' : locale === 'zh' ? 'zh-CN' : locale === 'ja' ? 'ja-JP' : 'en-US';
    return new Intl.DateTimeFormat(intl, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  } catch {
    return dateIso;
  }
}

export function formatDayMonth(dateIso: string): string {
  if (!dateIso) return '';
  try {
    return format(parseISO(dateIso.slice(0, 10)), 'dd/MM');
  } catch {
    return dateIso;
  }
}

export function formatWeekdayShort(dateIso: string, locale: string = 'vi'): string {
  try {
    const d = parseISO(dateIso.slice(0, 10));
    const intl = locale === 'vi' ? 'vi-VN' : locale === 'zh' ? 'zh-CN' : locale === 'ja' ? 'ja-JP' : 'en-US';
    return new Intl.DateTimeFormat(intl, { weekday: 'short' }).format(d);
  } catch {
    return '';
  }
}
