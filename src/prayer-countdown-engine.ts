/**
 * Offline countdown orchestration.
 *
 * The engine knows nothing about Dexie table names or application UI.
 * Supply a local-only schedule reader backed by the app's existing Dexie
 * database. Each occurrence must be an absolute ISO-8601 instant (with Z
 * or an explicit UTC offset), so DST is handled by the schedule producer.
 */
export type PrayerName = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export interface PrayerOccurrence {
  prayer: PrayerName;
  /** Absolute ISO-8601 instant, e.g. 2026-12-19T03:18:00.000Z */
  at: string;
}

export interface LocalPrayerScheduleReader {
  /** Return locally persisted events for this location's civil date (YYYY-MM-DD). */
  getSchedule(dateKey: string): Promise<readonly PrayerOccurrence[]>;
}

export interface UpcomingPrayer {
  prayer: PrayerName;
  at: string;
  atEpochMs: number;
  remainingMs: number;
  scheduleDate: string;
}

export interface CountdownOptions {
  reader: LocalPrayerScheduleReader;
  timeZone: string;
  now?: Date;
}

const PRAYER_ORDER: readonly PrayerName[] = [
  "fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"
];

function localDateKey(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const get = (type: string) => parts.find(p => p.type === type)?.value;
  const year = get("year"), month = get("month"), day = get("day");
  if (!year || !month || !day) throw new RangeError("Unable to resolve local date for timezone");
  return `${year}-${month}-${day}`;
}

function nextDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return [
    next.getUTCFullYear(),
    String(next.getUTCMonth() + 1).padStart(2, "0"),
    String(next.getUTCDate()).padStart(2, "0")
  ].join("-");
}

function validateSchedule(events: readonly PrayerOccurrence[], dateKey: string): number[] {
  const seen = new Set<PrayerName>();
  const times = events.map(event => {
    if (!PRAYER_ORDER.includes(event.prayer)) {
      throw new TypeError(`Unknown prayer name: ${String(event.prayer)}`);
    }
    if (seen.has(event.prayer)) {
      throw new Error(`Duplicate prayer occurrence: ${event.prayer} on ${dateKey}`);
    }
    seen.add(event.prayer);
    const epoch = Date.parse(event.at);
    if (!Number.isFinite(epoch) || !/(Z|[+-]\d{2}:?\d{2})$/i.test(event.at)) {
      throw new TypeError(`Prayer time must be an ISO instant with timezone: ${event.at}`);
    }
    return epoch;
  });
  for (let i = 1; i < times.length; i++) {
    if (times[i] <= times[i - 1]) {
      throw new Error(`Prayer schedule is not strictly chronological for ${dateKey}`);
    }
  }
  return times;
}

/**
 * Reads today and, only when necessary, the next local day from local storage.
 * It never fetches from the network and never silently reuses yesterday's times.
 */
export async function getUpcomingPrayer(options: CountdownOptions): Promise<UpcomingPrayer> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) throw new RangeError("Invalid current time");

  // Validate the IANA timezone before reading storage.
  try {
    new Intl.DateTimeFormat("en", { timeZone: options.timeZone }).format(now);
  } catch {
    throw new RangeError(`Invalid IANA timezone: ${options.timeZone}`);
  }

  const todayKey = localDateKey(now, options.timeZone);
  const today = await options.reader.getSchedule(todayKey);
  const todayTimes = validateSchedule(today, todayKey);
  const todayCandidate = today.find((_, index) => todayTimes[index] > nowMs);

  if (todayCandidate) {
    const atEpochMs = Date.parse(todayCandidate.at);
    return {
      prayer: todayCandidate.prayer,
      at: todayCandidate.at,
      atEpochMs,
      remainingMs: atEpochMs - nowMs,
      scheduleDate: todayKey
    };
  }

  const tomorrowKey = nextDateKey(todayKey);
  const tomorrow = await options.reader.getSchedule(tomorrowKey);
  const tomorrowTimes = validateSchedule(tomorrow, tomorrowKey);
  const first = tomorrow.find((_, index) => tomorrowTimes[index] > nowMs);
  if (!first) {
    throw new Error(`No upcoming prayer found in local schedules for ${todayKey} or ${tomorrowKey}`);
  }

  const atEpochMs = Date.parse(first.at);
  return {
    prayer: first.prayer,
    at: first.at,
    atEpochMs,
    remainingMs: atEpochMs - nowMs,
    scheduleDate: tomorrowKey
  };
}

/** Format remaining duration without depending on a UI framework. */
export function formatRemaining(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs < 0) {
    throw new RangeError("remainingMs must be a finite non-negative number");
  }
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map(v => String(v).padStart(2, "0")).join(":");
}
