/**
 * Pure, offline solar prayer-time calculations.
 * All public times are minutes after UTC midnight for the requested civil date.
 * Convert to local wall time only at the boundary using an IANA timezone-aware
 * runtime; never apply a fixed UTC offset across DST transitions.
 */
export type AsrSchool = "standard" | "hanafi";
export type HighLatitudeRule = "middle-of-night" | "one-seventh" | "angle-based";
export interface Method {
  fajrAngle: number;
  ishaAngle: number;
  ishaIntervalMinutes?: number;
}
export interface PrayerConfig {
  method: Method;
  asrSchool: AsrSchool;
  highLatitudeRule: HighLatitudeRule;
  dhuhrOffsetMinutes?: number;
}
export interface Coordinates { latitude: number; longitude: number; }
export interface PrayerMinutes {
  fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number;
  usedHighLatitudeAdjustment: boolean;
}
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const sin = (x: number) => Math.sin(x * RAD);
const cos = (x: number) => Math.cos(x * RAD);
const tan = (x: number) => Math.tan(x * RAD);
const asin = (x: number) => Math.asin(clamp(x, -1, 1)) * DEG;
const acos = (x: number) => Math.acos(clamp(x, -1, 1)) * DEG;
const atan = (x: number) => Math.atan(x) * DEG;

export function julianDay(year: number, month: number, day: number): number {
  let y = year, m = month;
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}
export interface SolarCoordinates { declination: number; equationOfTime: number; }
export function solarCoordinates(jd: number): SolarCoordinates {
  const d = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * d) % 360;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) % 360;
  const e = 23.439 - 0.00000036 * d;
  const ra = (atan(cos(e) * tan(L)) + (Math.floor(L / 90) * 90));
  const rightAscension = ((ra % 360) + 360) % 360;
  const equationOfTime = (q / 15 - rightAscension / 15);
  return { declination: asin(sin(e) * sin(L)), equationOfTime: equationOfTime * 60 };
}
export function solarNoonUtcMinutes(longitude: number, equationOfTime: number): number {
  return 720 - 4 * longitude - equationOfTime;
}
export function hourAngle(latitude: number, declination: number, altitude: number): number | null {
  const numerator = sin(altitude) - sin(latitude) * sin(declination);
  const denominator = cos(latitude) * cos(declination);
  if (Math.abs(denominator) < 1e-12) return null;
  const v = numerator / denominator;
  if (v < -1 || v > 1) return null;
  return acos(v);
}
function asrAltitude(latitude: number, declination: number, factor: number): number {
  const angle = atan(1 / (factor + tan(Math.abs(latitude - declination))));
  return angle;
}
function fractionOfNight(angle: number, rule: HighLatitudeRule): number {
  if (rule === "middle-of-night") return 0.5;
  if (rule === "one-seventh") return 1 / 7;
  return angle / 60;
}
function wrapMinutes(x: number): number { return ((x % 1440) + 1440) % 1440; }

/**
 * Calculate solar events for a UTC calendar date. The caller supplies the
 * date components in the target location's calendar, then converts the
 * resulting UTC instants to local time with an IANA timezone implementation.
 */
export function calculatePrayerMinutes(
  year: number, month: number, day: number, point: Coordinates, config: PrayerConfig
): PrayerMinutes {
  if (!Number.isFinite(point.latitude) || Math.abs(point.latitude) > 90) throw new RangeError("Invalid latitude");
  if (!Number.isFinite(point.longitude) || Math.abs(point.longitude) > 180) throw new RangeError("Invalid longitude");
  if (config.method.fajrAngle <= 0 || config.method.fajrAngle >= 30 ||
      config.method.ishaAngle <= 0 || config.method.ishaAngle >= 30) throw new RangeError("Invalid twilight angle");
  const jd = julianDay(year, month, day);
  const solar = solarCoordinates(jd);
  const noon = solarNoonUtcMinutes(point.longitude, solar.equationOfTime);
  const sunriseAngle = hourAngle(point.latitude, solar.declination, -0.833);
  const fajrAngle = hourAngle(point.latitude, solar.declination, -config.method.fajrAngle);
  const ishaAngle = hourAngle(point.latitude, solar.declination, -config.method.ishaAngle);
  const sunsetAngle = sunriseAngle;
  const asrH = hourAngle(point.latitude, solar.declination,
    asrAltitude(point.latitude, solar.declination, config.asrSchool === "hanafi" ? 2 : 1));
  if (sunriseAngle === null || sunsetAngle === null) throw new RangeError("Sunrise/sunset does not occur on this date");
  const sunrise = noon - sunriseAngle * 4;
  const sunset = noon + sunsetAngle * 4;
  const night = 1440 - (sunset - sunrise);
  const fajrFallback = sunrise - night * fractionOfNight(config.method.fajrAngle, config.highLatitudeRule);
  const ishaFallback = sunset + night * fractionOfNight(config.method.ishaAngle, config.highLatitudeRule);
  const fajr = fajrAngle === null ? fajrFallback : noon - fajrAngle * 4;
  const isha = config.method.ishaIntervalMinutes !== undefined
    ? sunset + config.method.ishaIntervalMinutes
    : ishaAngle === null ? ishaFallback : noon + ishaAngle * 4;
  if (asrH === null) throw new RangeError("Asr hour angle is undefined");
  const asr = noon + asrH * 4;
  const dhuhr = noon + (config.dhuhrOffsetMinutes ?? 1);
  return {
    fajr: wrapMinutes(fajr), sunrise: wrapMinutes(sunrise), dhuhr: wrapMinutes(dhuhr),
    asr: wrapMinutes(asr), maghrib: wrapMinutes(sunset), isha: wrapMinutes(isha),
    usedHighLatitudeAdjustment: fajrAngle === null || (ishaAngle === null && config.method.ishaIntervalMinutes === undefined)
  };
}
