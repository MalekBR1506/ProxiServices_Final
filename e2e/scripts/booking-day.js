// Picks the day of the booking for client-book.yaml: the first Monday to Friday that is at least
// 3 days ahead, in Tunisia time (UTC+1). The demo provider works Monday to Friday 9:00-12:00 and
// 14:00-18:00, and the form accepts days up to 28 days ahead. The result is `output.day`, "YYYY-MM-DD",
// the same as the day part of the testID `day-YYYY-MM-DD` of the calendar.
var DAY_MS = 24 * 60 * 60 * 1000;
var TUNIS_OFFSET_MS = 60 * 60 * 1000;

var moment = Date.now() + TUNIS_OFFSET_MS + 3 * DAY_MS;
while (new Date(moment).getUTCDay() === 0 || new Date(moment).getUTCDay() === 6) {
  moment += DAY_MS;
}

output.day = new Date(moment).toISOString().slice(0, 10);
