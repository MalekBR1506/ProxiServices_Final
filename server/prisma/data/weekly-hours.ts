// Weekly hours of the demo and sample providers (model WeeklyAvailability). `weekday` is 0 for Sunday,
// 1 for Monday... and the minutes count from midnight in the time zone of Tunis (540 is 9:00).

export type HoursRow = { weekday: number; startMinute: number; endMinute: number };

const MORNING = { startMinute: 540, endMinute: 720 }; // 9:00 to 12:00
const AFTERNOON = { startMinute: 840, endMinute: 1080 }; // 14:00 to 18:00

function days(weekdays: readonly number[], intervals: readonly Omit<HoursRow, 'weekday'>[]) {
  return weekdays.flatMap((weekday) => intervals.map((interval) => ({ weekday, ...interval })));
}

// The demo provider: Monday to Friday 9:00-12:00 and 14:00-18:00, Saturday 9:00-13:00.
export function demoProviderHours(): HoursRow[] {
  return [
    ...days([1, 2, 3, 4, 5], [MORNING, AFTERNOON]),
    ...days([6], [{ startMinute: 540, endMinute: 780 }]),
  ];
}

// The sample providers (numbered from 1), three patterns in turn so the days are not all the same:
//  - 1: Monday to Saturday 8:00-17:00
//  - 2: Monday to Friday 9:00-18:00
//  - 0: Tuesday to Saturday 10:00-19:00
export function sampleProviderHours(number: number): HoursRow[] {
  switch (number % 3) {
    case 1:
      return days([1, 2, 3, 4, 5, 6], [{ startMinute: 480, endMinute: 1020 }]);
    case 2:
      return days([1, 2, 3, 4, 5], [{ startMinute: 540, endMinute: 1080 }]);
    default:
      return days([2, 3, 4, 5, 6], [{ startMinute: 600, endMinute: 1140 }]);
  }
}
