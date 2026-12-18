import { describe, expect, it } from "vitest";
import {
  formatRemaining,
  getUpcomingPrayer,
  type LocalPrayerScheduleReader,
  type PrayerOccurrence
} from "../src/prayer-countdown-engine";

function reader(data: Record<string, PrayerOccurrence[]>): LocalPrayerScheduleReader {
  return {
    async getSchedule(dateKey) {
      return data[dateKey] ?? [];
    }
  };
}

describe("offline prayer countdown engine", () => {
  it("selects the next event from today's locally stored schedule", async () => {
    const result = await getUpcomingPrayer({
      timeZone: "Africa/Cairo",
      now: new Date("2026-12-19T03:00:00.000Z"),
      reader: reader({
        "2026-12-19": [
          { prayer: "fajr", at: "2026-12-19T03:20:00.000Z" },
          { prayer: "sunrise", at: "2026-12-19T04:50:00.000Z" }
        ]
      })
    });
    expect(result.prayer).toBe("fajr");
    expect(result.remainingMs).toBe(20 * 60 * 1000);
    expect(result.scheduleDate).toBe("2026-12-19");
  });

  it("rolls over to the next local date after the final prayer", async () => {
    const result = await getUpcomingPrayer({
      timeZone: "Africa/Cairo",
      now: new Date("2026-12-19T21:00:00.000Z"),
      reader: reader({
        "2026-12-19": [
          { prayer: "isha", at: "2026-12-19T18:00:00.000Z" }
        ],
        "2026-12-20": [
          { prayer: "fajr", at: "2026-12-20T03:15:00.000Z" }
        ]
      })
    });
    expect(result.prayer).toBe("fajr");
    expect(result.scheduleDate).toBe("2026-12-20");
    expect(result.remainingMs).toBeGreaterThan(0);
  });

  it("uses the requested IANA timezone to choose the civil date", async () => {
    const dates: string[] = [];
    const localReader: LocalPrayerScheduleReader = {
      async getSchedule(dateKey) {
        dates.push(dateKey);
        return [{ prayer: "fajr", at: "2026-03-29T04:00:00.000Z" }];
      }
    };
    await getUpcomingPrayer({
      timeZone: "Europe/London",
      now: new Date("2026-03-29T00:30:00.000Z"),
      reader: localReader
    });
    expect(dates[0]).toBe("2026-03-29");
  });

  it("rejects timestamps without an explicit timezone", async () => {
    await expect(getUpcomingPrayer({
      timeZone: "Asia/Riyadh",
      now: new Date("2026-12-19T00:00:00.000Z"),
      reader: reader({
        "2026-12-19": [{ prayer: "fajr", at: "2026-12-19T04:00:00" }]
      })
    })).rejects.toThrow("ISO instant with timezone");
  });

  it("rejects stale schedules instead of returning an old prayer time", async () => {
    await expect(getUpcomingPrayer({
      timeZone: "Africa/Cairo",
      now: new Date("2026-12-19T20:00:00.000Z"),
      reader: reader({
        "2026-12-19": [{ prayer: "isha", at: "2026-12-19T18:00:00.000Z" }],
        "2026-12-20": []
      })
    })).rejects.toThrow("No upcoming prayer found");
  });

  it("formats a remaining duration as HH:MM:SS", () => {
    expect(formatRemaining(3_661_000)).toBe("01:01:01");
  });
});
