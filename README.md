# Wird prayer mathematics — isolated verification workspace

This repository currently contains only a pure TypeScript solar calculation module and automated tests. It intentionally contains no UI, notification scheduler, persistence layer, or application shell.

## Commands

- `npm install`
- `npm run typecheck`
- `npm test`

## Scope

- Julian day and approximate solar coordinates
- Solar transit and hour-angle calculations
- Fajr, sunrise, Dhuhr, Asr, Maghrib, and Isha
- Standard and Hanafi Asr factors
- Middle-of-night, one-seventh, and angle-based high-latitude fractions
- Seasonal invariant tests for Cairo, Makkah, London, New York, and Tromsø

## Important verification status

The city tests are mathematical invariants, not yet an independent numerical conformance suite. Before declaring the engine accurate, add independently sourced reference prayer-time fixtures for each city, date, calculation method, timezone, and rounding convention. Do not generate expected fixtures from this implementation.

The current module returns UTC minutes relative to the supplied date convention; correct local civil-date/timezone conversion (including DST and date-boundary handling) is a separate required boundary layer and is not claimed as implemented here.

The Egyptian method's angles are configurable defaults (Fajr 19.5°, Isha 17.5°); verify them against the exact official EGAS publication and selected year before treating them as authoritative.
