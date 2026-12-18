/**
 * 067 T025: the hour/minute stepping arithmetic behind the editing calendar's time control --
 * extracted from `DateTimeField.js`'s own time stepper (`Stepper`'s `changeHour`, `changeMinute`
 * and `toggleAmPm`) so `CalendarSheetBody.js` can reuse the same behaviour beneath the calendar
 * without reusing a `Date`.
 *
 * Every function here takes and returns plain `{hour, minute}` numbers (24-hour `hour`, 0-23;
 * `minute`, 0-59) -- a civil time of day, the same kind of thing a `'YYYY-MM-DD'` string is a
 * civil day, and never an instant. That is deliberate and mirrors `CalendarSheetBody.js`'s own
 * rule for dates (see that file's "Civil dates" section): stepping a time of day by wrapping it
 * in a `Date` and reading its *local* parts back would still be timezone-safe on its own, but
 * building one from scratch here would invite exactly the trap `civilDay` exists to avoid
 * elsewhere in this feature, for no benefit -- a time of day has no timezone to begin with.
 *
 * `DateTimeField.js` keeps its own `Date`-shaped value for its own caller (`EventFormScreen`,
 * which does deal in instants): it reads `getHours()`/`getMinutes()` in and writes them back out
 * with `setHours()` around a call to these, which take and return numbers only.
 */

const MINUTES_PER_DAY = 24 * 60;

/** The 12-hour number a 24-hour `hour` reads as -- both 0 (midnight) and 12 (noon) read "12". */
export function hour12Of(hour) {
  return ((hour + 11) % 12) + 1;
}

/** Whether a 24-hour `hour` falls in the afternoon half -- noon counts as PM, midnight does not. */
export function isPmHour(hour) {
  return hour >= 12;
}

/** `hour` moved by `delta` hours, wrapping at both ends of the day (23 + 1 -> 0, 0 - 1 -> 23). */
export function stepHour(hour, delta) {
  return (((hour + delta) % 24) + 24) % 24;
}

/**
 * `{hour, minute}` moved by `delta` steps of `stepMinutes` minutes (five, to match the approved
 * stepper), wrapping the whole day rather than the hour alone -- minute 58 stepping forward by
 * one five-minute step carries into the next hour, and 23:58 forward carries into 00:03.
 */
export function stepMinute(hour, minute, delta, stepMinutes = 5) {
  const total = (((hour * 60 + minute + delta * stepMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY)
    % MINUTES_PER_DAY;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

/** `hour` with its AM/PM half swapped -- the minute is never this function's to change. */
export function toggleAmPmHour(hour) {
  return (hour + 12) % 24;
}

/** "3:40 PM" -- the one place this feature words a civil time of day, so the stepper and anything
 * that reads its value back (a save confirmation, a test) say exactly the same thing. */
export function formatTimeOfDay(hour, minute) {
  const suffix = isPmHour(hour) ? 'PM' : 'AM';
  return `${hour12Of(hour)}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/**
 * 067: `{hour, minute}` as "HH:mm", zero-padded and 24-hour -- the exact wire and local-storage
 * format the backend validates (`TimeOfDayFormat.IsValid`, `UpdateJournalEntryRequest.TimeOfDay`).
 * Falsy for anything that is not a real time (`null`, `undefined`), never a guessed "00:00" --
 * a memory with no time picked must send and store none, not midnight.
 */
export function timeOfDayToWire(time) {
  if (!time || time.hour == null || time.minute == null) return null;
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

/**
 * The reverse of `timeOfDayToWire` -- "HH:mm" back to `{hour, minute}`. Anything that is not
 * exactly that shape (absent, malformed, already an object) reads back as `null`, "not set",
 * rather than throwing: both the wire and the local column are allowed to carry nothing.
 */
export function timeOfDayFromWire(value) {
  if (typeof value !== 'string') return null;
  const match = /^([0-9]{2}):([0-9]{2})$/.exec(value);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}
