import { dayKeyOf } from '../../utils/calendarModel';
import { monthName, monthNameShort } from '../../utils/periodDate';

/**
 * The date line of a premium journal card header (102 FR-013):
 *   day + time  "Mar 14, 2026 · 7:42 PM"      day  "Mar 14, 2026"
 *   month       "March 2026"                  year "2026"
 *
 * Built from the civil date's own digits -- no `Date`, no time-zone conversion -- so the day
 * never moves with where the reader stands. The time is the stored `HH:mm`, shown in the
 * phone's 12- or 24-hour setting (`hour12`, default 12-hour). `locale` is accepted for the
 * caller's convenience; the wording is English (en-US) like the rest of the screen.
 *
 * @param {{date?: string, datePrecision?: string, time?: string}} entry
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
  if (typeof time !== 'string') return null;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = match[2];
  if (hours > 23 || Number(minutes) > 59) return null;

  if (!hour12) return `${String(hours).padStart(2, '0')}:${minutes}`;
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`;
}
