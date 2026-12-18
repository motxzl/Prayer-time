# Prayer countdown engine — preview

This branch adds a UI-free countdown engine. It reads schedules through a small local-only reader interface, chooses the next event, handles local-date rollover using an IANA timezone, rejects stale/malformed schedule data, and formats remaining time.

## Dexie integration boundary

The actual Dexie database schema is not present in this repository. Therefore this change deliberately does not guess table names or mutate the database. The app must provide a `LocalPrayerScheduleReader` adapter that reads existing Dexie records and maps them to:

- `prayer`: one of `fajr | sunrise | dhuhr | asr | maghrib | isha`
- `at`: an ISO-8601 absolute instant with `Z` or an explicit UTC offset

The adapter must be local-only. The countdown engine itself performs no network requests.

## Verification

Run `npm install`, `npm run typecheck`, and `npm test`.

This preview is code-only. It does not include UI, alarms, adhan playback, notification scheduling, or a Dexie schema migration. It does not claim the astronomical calculation engine has passed independent reference validation.
