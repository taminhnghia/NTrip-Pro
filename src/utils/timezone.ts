/**
 * Canonical timezone, overnight operating hours, and collision-resistant ID helpers.
 * Stores canonical UTC ISO timestamps and converts reliably to/from venue IANA time zones.
 */

let idCounter = 0;

/**
 * Generates a collision-resistant identifier safe for rapid consecutive calls in the same millisecond.
 */
export function createStableId(prefix: string): string {
  idCounter = (idCounter + 1) % 1_000_000;
  const randomPart =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}-${randomPart}`;
}

/**
 * Generates a dynamic year-based booking number (never hardcoded to a single year).
 */
export function generateDynamicBookingNumber(sequence: number, dateIso?: string): string {
  const year = dateIso ? new Date(dateIso).getUTCFullYear() : new Date().getUTCFullYear();
  const safeYear = Number.isFinite(year) ? year : new Date().getUTCFullYear();
  const suffix = String(sequence).padStart(4, '0');
  const tag = createStableId('x').slice(-4).toUpperCase();
  return `MSB-${safeYear}-${suffix}-${tag}`;
}

/**
 * Validates an IANA time zone string using Intl.DateTimeFormat.
 */
export function isValidIanaTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns local wall-clock parts for a UTC Date inside a target IANA time zone.
 */
export function getLocalPartsInTimeZone(
  utcDate: Date,
  timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number; weekday: number } {
  const safeTz = isValidIanaTimeZone(timeZone) ? timeZone : 'Asia/Ho_Chi_Minh';
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(utcDate);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  const wk = get('weekday');
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const rawHour = Number(get('hour'));
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(get('minute')),
    weekday: weekdayMap[wk] ?? 0,
  };
}

/**
 * Computes the UTC offset in minutes for an instant in a given IANA timezone.
 * Positive means ahead of UTC (e.g., Asia/Ho_Chi_Minh = +420).
 */
export function getTimeZoneOffsetMinutes(utcDate: Date, timeZone: string): number {
  const parts = getLocalPartsInTimeZone(utcDate, timeZone);
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
  const roundedUtc = Math.floor(utcDate.getTime() / 60_000) * 60_000;
  return Math.round((asUtc - roundedUtc) / 60_000);
}

/**
 * Converts a local venue date ("YYYY-MM-DD") and time ("HH:mm") in an IANA timezone to canonical UTC ISO string.
 */
export function localTimeToUtcIso(dateIso: string, hhmm: string, timeZone: string): string {
  const [y, m, d] = dateIso.split('-').map((n) => Number(n || 0));
  const [hh, mm] = hhmm.split(':').map((n) => Number(n || 0));
  const naiveUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const offsetFirst = getTimeZoneOffsetMinutes(new Date(naiveUtcMs), timeZone);
  const candidate = naiveUtcMs - offsetFirst * 60_000;
  // Refine once for DST boundary correctness
  const offsetSecond = getTimeZoneOffsetMinutes(new Date(candidate), timeZone);
  return new Date(naiveUtcMs - offsetSecond * 60_000).toISOString();
}

/**
 * Formats a canonical UTC ISO timestamp as "HH:mm" inside a venue's IANA time zone.
 */
export function formatTimeInTimeZone(iso: string, timeZone: string): string {
  const parts = getLocalPartsInTimeZone(new Date(iso), timeZone);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

/**
 * Formats a canonical UTC ISO timestamp as "YYYY-MM-DD" inside a venue's IANA time zone.
 */
export function formatDateInTimeZone(iso: string, timeZone: string): string {
  const parts = getLocalPartsInTimeZone(new Date(iso), timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

/**
 * Converts "HH:mm" to minutes since midnight.
 */
export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n || 0));
  return h * 60 + m;
}

/**
 * Resolves a venue's operating window on a local date into canonical UTC start/end timestamps.
 * Properly handles overnight hours (e.g., openTime "18:00", closeTime "02:00").
 */
export function resolveOperatingWindowUtc(
  dateIso: string,
  openTime: string,
  closeTime: string,
  timeZone: string
): { openIso: string; closeIso: string; isOvernight: boolean } {
  const openIso = localTimeToUtcIso(dateIso, openTime, timeZone);
  const openMins = hhmmToMinutes(openTime);
  const closeMins = hhmmToMinutes(closeTime);
  const isOvernight = closeMins <= openMins;
  let closeDateIso = dateIso;
  if (isOvernight) {
    const [y, m, d] = dateIso.split('-').map((n) => Number(n || 0));
    const nextDay = new Date(Date.UTC(y, m - 1, d + 1));
    closeDateIso = `${nextDay.getUTCFullYear()}-${String(nextDay.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDay.getUTCDate()).padStart(2, '0')}`;
  }
  const closeIso = localTimeToUtcIso(closeDateIso, closeTime, timeZone);
  return { openIso, closeIso, isOvernight };
}
