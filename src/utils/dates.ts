export const KARACHI_TZ = 'Asia/Karachi';

export interface HijriParts {
  day: number;
  month: number;
  monthName: string;
  year: number;
  formatted: string;
}

const HIJRI_MONTHS = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Thani',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhu al-Qi'dah",
  'Dhu al-Hijjah',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Returns current date as YYYY-MM-DD in Asia/Karachi */
export function getKarachiToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KARACHI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

/** Returns current time as HH:mm (24h) in Asia/Karachi */
export function getKarachiTime24(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: KARACHI_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  let h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  if (h === '24') h = '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

/** Formats live clock in 12-hour Asia/Karachi time */
export function formatKarachiClock(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: KARACHI_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(now);
}

/** Formats HH:mm (24h) to 12-hour e.g. "02:15 PM" */
export function formatTime12(time24: string): string {
  const [hStr, mStr] = (time24 || '00:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

/** Converts YYYY-MM-DD + HH:mm in Asia/Karachi (UTC+5, no DST) into epoch ms */
export function karachiDateTimeToTimestamp(dateStr: string, time24: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = (time24 || '12:00').split(':').map(Number);
  // Pakistan Standard Time is consistently UTC+05:00 with no DST
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1, (hh || 0) - 5, mm || 0, 0);
}

/** Formats YYYY-MM-DD nicely in English e.g. "Tue, 22 Dec 2026" */
export function formatEnglishDate(dateStr: string, long = false): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatMonthYear(year: number, monthIndex0: number): string {
  const dt = new Date(Date.UTC(year, monthIndex0, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

/** Shifts YYYY-MM-DD by deltaDays safely in UTC */
export function addDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** Returns YYYY-MM-DD for start/end of week (Mon-Sun) containing dateStr */
export function getWeekRange(dateStr: string): {start: string; end: string} {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = addDays(dateStr, diffToMon);
  const end = addDays(start, 6);
  return {start, end};
}

/** Returns YYYY-MM-DD for first and last day of the month containing dateStr */
export function getMonthRange(dateStr: string): {start: string; end: string} {
  const [y, m] = dateStr.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0, 12, 0, 0)).getUTCDate();
  return {
    start: `${y}-${pad2(m)}-01`,
    end: `${y}-${pad2(m)}-${pad2(lastDay)}`,
  };
}

/** Kuwayti tabular Islamic fallback in case browser lacks islamic-umalqura */
function gregorianToTabularHijri(gYear: number, gMonth1: number, gDay: number): {
  day: number;
  month: number;
  year: number;
} {
  const jd =
    Math.floor((1461 * (gYear + 4800 + Math.floor((gMonth1 - 14) / 12))) / 4) +
    Math.floor((367 * (gMonth1 - 2 - 12 * Math.floor((gMonth1 - 14) / 12))) / 12) -
    Math.floor((3 * Math.floor((gYear + 4900 + Math.floor((gMonth1 - 14) / 12)) / 100)) / 4) +
    gDay -
    32075;
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return {day, month, year};
}

let cachedUmAlQuraFmt: Intl.DateTimeFormat | null | undefined;
function getUmAlQuraFormatter(): Intl.DateTimeFormat | null {
  if (cachedUmAlQuraFmt !== undefined) return cachedUmAlQuraFmt;
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const resolved = fmt.resolvedOptions().calendar;
    if (resolved && resolved.includes('islamic')) {
      cachedUmAlQuraFmt = fmt;
      return fmt;
    }
    cachedUmAlQuraFmt = null;
    return null;
  } catch {
    cachedUmAlQuraFmt = null;
    return null;
  }
}

/**
 * Calculates Hijri date using Umm al-Qura calendar with -2..+2 day adjustment
 * for Pakistan moon sighting.
 */
export function getHijriDate(dateStr: string, offsetDays: number = 0): HijriParts {
  const [y, m, d] = dateStr.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + offsetDays, 12, 0, 0));

  const fmt = getUmAlQuraFormatter();
  if (fmt) {
    try {
      const parts = fmt.formatToParts(shifted);
      const day = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
      const month = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
      const yearStr = parts.find((p) => p.type === 'year')?.value ?? '1448';
      const year = Number(yearStr.replace(/\D/g, '')) || 1448;
      const monthName = HIJRI_MONTHS[(month - 1 + 12) % 12] ?? 'Muharram';
      return {
        day,
        month,
        monthName,
        year,
        formatted: `${day} ${monthName} ${year} AH`,
      };
    } catch {
      // fall through to tabular calculation
    }
  }

  const fb = gregorianToTabularHijri(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
  const monthName = HIJRI_MONTHS[(fb.month - 1 + 12) % 12] ?? 'Muharram';
  return {
    day: fb.day,
    month: fb.month,
    monthName,
    year: fb.year,
    formatted: `${fb.day} ${monthName} ${fb.year} AH`,
  };
}

/** Returns Hijri month span label for a Gregorian month, e.g. "Rajab – Sha'ban 1448 AH" */
export function getHijriMonthSpan(
  year: number,
  monthIndex0: number,
  offsetDays: number
): string {
  const firstStr = `${year}-${pad2(monthIndex0 + 1)}-01`;
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0, 12, 0, 0)).getUTCDate();
  const lastStr = `${year}-${pad2(monthIndex0 + 1)}-${pad2(lastDay)}`;
  const startH = getHijriDate(firstStr, offsetDays);
  const endH = getHijriDate(lastStr, offsetDays);
  if (startH.month === endH.month && startH.year === endH.year) {
    return `${startH.monthName} ${startH.year} AH`;
  }
  if (startH.year === endH.year) {
    return `${startH.monthName} – ${endH.monthName} ${endH.year} AH`;
  }
  return `${startH.monthName} ${startH.year} – ${endH.monthName} ${endH.year} AH`;
}
