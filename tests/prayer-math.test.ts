import { describe, expect, it } from "vitest";
import { calculatePrayerMinutes, hourAngle, julianDay, solarCoordinates, type PrayerConfig } from "../src/prayer-math";

const config: PrayerConfig = {
  method: { fajrAngle: 19.5, ishaAngle: 17.5 },
  asrSchool: "standard",
  highLatitudeRule: "middle-of-night",
  dhuhrOffsetMinutes: 1
};
const cities = [
  { name: "Cairo", latitude: 30.0444, longitude: 31.2357 },
  { name: "Makkah", latitude: 21.3891, longitude: 39.8579 },
  { name: "London", latitude: 51.5072, longitude: -0.1276 },
  { name: "New York", latitude: 40.7128, longitude: -74.0060 },
  { name: "Tromso", latitude: 69.6492, longitude: 18.9553 }
];
const dates = [[2026, 3, 20], [2026, 6, 21], [2026, 12, 21]] as const;

describe("astronomical primitives", () => {
  it("uses the known J2000 noon Julian day", () => {
    expect(julianDay(2000, 1, 1)).toBe(2451544.5);
  });
  it("returns finite solar coordinates near J2000", () => {
    const result = solarCoordinates(2451545);
    expect(Number.isFinite(result.declination)).toBe(true);
    expect(Number.isFinite(result.equationOfTime)).toBe(true);
    expect(Math.abs(result.declination)).toBeLessThan(24);
    expect(Math.abs(result.equationOfTime)).toBeLessThan(20);
  });
  it("rejects geometrically impossible hour angles", () => {
    expect(hourAngle(90, 23, -18)).toBeNull();
  });
});

describe.each(cities)("$name prayer-time seasonal invariants", (city) => {
  it.each(dates)("calculates ordered finite solar events for %i-%i-%i", (y, m, d) => {
    const p = calculatePrayerMinutes(y, m, d, city, config);
    for (const value of Object.values(p).filter(v => typeof v === "number")) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1440);
    }
    const order = [p.fajr, p.sunrise, p.dhuhr, p.asr, p.maghrib, p.isha];
    for (let i = 1; i < order.length; i++) {
      expect(order[i]).toBeGreaterThan(order[i - 1]);
    }
  });
});

describe("configuration and edge cases", () => {
  it("changes Asr when the Hanafi shadow factor is selected", () => {
    const standard = calculatePrayerMinutes(2026, 12, 21, cities[0], config);
    const hanafi = calculatePrayerMinutes(2026, 12, 21, cities[0], { ...config, asrSchool: "hanafi" });
    expect(hanafi.asr).toBeGreaterThan(standard.asr);
  });
  it("rejects invalid coordinates", () => {
    expect(() => calculatePrayerMinutes(2026, 1, 1, { latitude: 91, longitude: 0 }, config)).toThrow(RangeError);
  });
  it("uses the configured high-latitude fallback when twilight is unavailable", () => {
    const p = calculatePrayerMinutes(2026, 6, 21, cities[4], config);
    expect(p.usedHighLatitudeAdjustment).toBe(true);
  });
});
