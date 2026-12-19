// A job can be started from 00:00 of the day of the visit, Tunisia time, not before
// (docs/bookings.md).

// en-CA writes a date as "2026-12-22", so two days can be compared as text.
const tunisDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Tunis',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function canStartOn(scheduledAt: Date, now: Date): boolean {
  return tunisDay.format(now) >= tunisDay.format(scheduledAt);
}
