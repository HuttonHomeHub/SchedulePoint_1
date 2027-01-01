import type { CanonicalCalendar, CanonicalWorkWeek } from './canonical.js';

/** `Date.getUTCDay()` (0 = Sunday) to the canonical work-week key. */
const WEEKDAY: ReadonlyArray<keyof CanonicalWorkWeek> = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/**
 * The time of day another tool should read a whole-day date at.
 *
 * SchedulePoint stores an activity's dates as days; P6 and Project store instants. A finish written at
 * midnight is the START of that day to them, so a bar would end a day early. So a start is written at
 * the first working minute of its day and a finish at the last, on the calendar the activity uses. A
 * day that calendar does not work falls back to its first working day's hours, then to 08:00 to 17:00.
 */
export function workingClock(
  calendar: CanonicalCalendar | undefined,
  isoDate: string,
  edge: 'start' | 'finish',
): string {
  const day = WEEKDAY[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
  const exception = calendar?.exceptions.find((e) => e.date === isoDate && e.shifts.length > 0);
  const own = exception?.shifts ?? (day === undefined ? undefined : calendar?.workWeek[day]);
  const shifts =
    own !== undefined && own.length > 0
      ? own
      : WEEKDAY.map((key) => calendar?.workWeek[key] ?? []).find((list) => list.length > 0);
  if (shifts === undefined) return edge === 'start' ? '08:00' : '17:00';
  const clocks = shifts.map((shift) => (edge === 'start' ? shift.start : shift.end)).sort();
  const clock = (edge === 'start' ? clocks[0] : clocks[clocks.length - 1]) ?? '08:00';
  // 24:00 is a valid end of day here and is not one in either format.
  return clock === '24:00' ? '23:59' : clock;
}
