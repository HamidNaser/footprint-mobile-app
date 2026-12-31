import { dayKeyOf } from '../../utils/calendarModel';
import { monthName, monthNameShort } from '../../utils/periodDate';

/**
 * The date line of a premium journal card header (102 FR-013):
 *   day + time  "Mar 14, 2026 · 7:42 PM"      day  "Mar 14, 2026"
 *   month       "March 2026"                  year "2026"
 *
 * Built from the civil date's own digits -- no `Date`, no time-zone conversion -- so the day
 * never moves with where the reader stands. The time is the stored `{ hour, minute }` (or an
 * `HH:mm` string, as the picker preview passes it), shown in the
 * phone's 12- or 24-hour setting (`hour12`, default 12-hour). `locale` is accepted for the
 * caller's convenience; the wording is English (en-US) like the rest of the screen.
 *
 * @param {{date?: string, datePrecision?: string, time?: string|{hour: number, minute: number}}} entry
 * @param {{locale?: string, hour12?: boolean}} [options]
 * @returns {string|null} null when the date cannot be read -- never a guess.
 */
export function formatMemoryDate(entry, { hour12 = true } = {}) {
  if (!entry || typeof entry !== 'object' || typeof entry.date !== 'string') return null;

  const key = dayKeyOf(entry.date);
  if (!key) return null;

  const [year, month, day] = key.split('-');
  const name = monthName(month);
  if (!name || Number(day) < 1 || Number(day) > 31) return null;

  if (entry.datePrecision === 'year') return year;
  if (entry.datePrecision === 'month') return `${name} ${year}`;

  const dayText = `${monthNameShort(month)} ${Number(day)}, ${year}`;
  const time = timeText(entry.time, hour12);
  return time ? `${dayText} · ${time}` : dayText;
}

function timeText(time, hour12) {
  const parts = timeParts(time);
  if (!parts) return null;
  const { hours, minutes } = parts;
  const mm = String(minutes).padStart(2, '0');

  if (!hour12) return `${String(hours).padStart(2, '0')}:${mm}`;
  return `${hours % 12 || 12}:${mm} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Real entries carry the time as `{ hour, minute }` (mapped by `timeOfDayFromWire`); the picker
 * preview passes the `HH:mm` string. Anything else, or out of range, is no time.
 */
function timeParts(time) {
  if (time && typeof time === 'object') {
    const { hour, minute } = time;
    if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return { hours: hour, minutes: minute };
  }
  if (typeof time !== 'string') return null;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}
