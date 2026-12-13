/**
 * When a typed or spoken piece was written, as a civil day (046 FR-012), and whether that day is
 * more than 2 calendar days after the memory's own day (data-model, "Added later").
 *
 * Both are DAYS, not instants (root CLAUDE.md: "A civil date is a day, not an instant"):
 * `writtenOn` is the phone's LOCAL calendar day at the moment of capture, and the comparison is
 * done on calendar parts alone, so neither can slide across midnight with the time zone.
 *
 * The server computes the "Added later" mark itself; this is the phone's copy of the rule, used
 * to decide whether to stamp the phone's current location on a piece (a piece written long after
 * the memory was not written where the memory happened). Kept small on purpose.
 */

import { toDateKey } from './journalDate';

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The local calendar day of an instant, as `YYYY-MM-DD` -- today, for none.
 *
 * @param {string|number|Date} [instant]
 * @returns {string|null}
 */
export function writtenOnAt(instant = new Date()) {
  return toDateKey(instant ?? new Date());
}

/** Days since the epoch for a `YYYY-MM-DD` key, by calendar parts only (UTC arithmetic). */
function dayNumber(year, month, day) {
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/**
 * The memory's last possible day: the day itself, the last day of its month, or 31 December,
 * by its date precision.
 */
function lastDayNumber(memoryDate, precision) {
  const match = typeof memoryDate === 'string' ? memoryDate.match(DATE_KEY) : null;
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (precision === 'year') return dayNumber(year, 12, 31);
  // Day 0 of the next month is the last day of this one.
  if (precision === 'month') return dayNumber(year, month + 1, 0);
  return dayNumber(year, month, day);
}

/**
 * Whether a piece written on `writtenOn` was written more than 2 calendar days after the memory's
 * day. False whenever either day is unknown -- "not known to be later" is not "later".
 *
 * @param {string|null} writtenOn - `YYYY-MM-DD`
 * @param {string|null} memoryDate - `YYYY-MM-DD`
 * @param {'day'|'month'|'year'} [precision='day']
 * @returns {boolean}
 */
export function isWrittenLater(writtenOn, memoryDate, precision = 'day') {
  const written = typeof writtenOn === 'string' ? writtenOn.match(DATE_KEY) : null;
  const lastDay = lastDayNumber(memoryDate, precision);
  if (!written || lastDay === null) return false;
  const [year, month, day] = written.slice(1).map(Number);
  return dayNumber(year, month, day) - lastDay > 2;
}
