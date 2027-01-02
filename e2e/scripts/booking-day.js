// Picks the day and the hour of the booking for client-book.yaml. Results: `output.day` ("YYYY-MM-DD",
// the day part of the testID `day-YYYY-MM-DD`) and `output.time` ("HH:MM", the testID `slot-HH:MM`).
//
// The demo provider works Monday to Friday 9:00-12:00 and 14:00-18:00, the form asks 2 hours of notice,
// and a job can only be started on the day of the visit. So, to let the provider start and complete
// the job in the same run, the booking is TODAY at the first half hour that fits (Tunisia time, UTC+1).
// When nothing fits today (weekend, evening), it is the first weekday 3 days ahead at 10:00: the
// provider can accept it, but not start it yet (provider-accept.yaml skips the start then).
var DAY_MS = 24 * 60 * 60 * 1000;
var TUNIS_OFFSET_MS = 60 * 60 * 1000;
var STEP = 30;

function pad(number) {
  return number < 10 ? '0' + number : '' + number;
}

function isWeekday(date) {
  return date.getUTCDay() >= 1 && date.getUTCDay() <= 5;
}

var now = new Date(Date.now() + TUNIS_OFFSET_MS);
var earliest = now.getUTCHours() * 60 + now.getUTCMinutes() + 2 * 60 + 5;
earliest = Math.ceil(earliest / STEP) * STEP;

// The starts that fit inside the hours of the provider, for a visit of 30 minutes.
var starts = [];
for (var morning = 9 * 60; morning <= 11 * 60 + 30; morning += STEP) starts.push(morning);
for (var afternoon = 14 * 60; afternoon <= 17 * 60 + 30; afternoon += STEP) starts.push(afternoon);

var start = null;
if (isWeekday(now)) {
  for (var i = 0; i < starts.length && start === null; i++) {
    if (starts[i] >= earliest) start = starts[i];
  }
}

if (start !== null) {
  output.day = now.toISOString().slice(0, 10);
  output.time = pad(Math.floor(start / 60)) + ':' + pad(start % 60);
} else {
  var moment = now.getTime() + 3 * DAY_MS;
  while (!isWeekday(new Date(moment))) moment += DAY_MS;
  output.day = new Date(moment).toISOString().slice(0, 10);
  output.time = '10:00';
}
