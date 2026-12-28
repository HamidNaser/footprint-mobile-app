/**
 * 086 T002: the windows the New Home walks back through, and the time text on a card.
 *
 * Port of `planWindows` / `indexDaysDescending` in the website's `useHomeFeed.js`
 * (origin/release/1.0). Everything here is string work: a memory's date is a calendar day, so
 * nothing is parsed with `new Date(dateOnly)` and nothing moves with the time zone.
 */
import { formatRelativeTime } from '../../components/journal/JournalEntryCard';
import { monthNameShort } from '../../utils/periodDate';

/** A window closes at about this many memories... */
export const WINDOW_ENTRY_TARGET = 500;
/** ...or this many days, whichever comes first. A day is never split. */
export const WINDOW_MAX_DAYS = 365;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** "YYYY-MM-DD" from a date string (any time part dropped), or '' when it has no usable day. */
function civilDateKey(value) {
  const match = typeof value === 'string' ? DAY_RE.exec(value) : null;
  return match ? match[0] : '';
}

/** Days from `from` to `to` inclusive (both "YYYY-MM-DD"). */
function spanDays(from, to) {
  const dayNumber = (key) => {
    const [year, month, day] = key.split('-').map(Number);
    return Date.UTC(year, month - 1, day) / 86400000;
  };
  return dayNumber(to) - dayNumber(from) + 1;
}

/** Calendar rows ({ date, count }) summed per day, newest first. Unusable rows are ignored. */
function daysDescending(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const counts = new Map();
  list.forEach((row) => {
    const day = civilDateKey(row?.date);
    if (!day) return;
    const count = typeof row.count === 'number' && row.count > 0 ? row.count : 1;
    counts.set(day, (counts.get(day) || 0) + count);
  });
  return [...counts.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, count]) => ({ date, count }));
}

/**
 * The `{ from, to }` windows to walk back through, newest first, from the calendar's `days`.
 * Each takes in older days while both bounds hold; a day always goes in a window, even alone.
 */
export function planTimelineWindows(rows) {
  const days = daysDescending(rows);
  const windows = [];
  let at = 0;
  while (at < days.length) {
    const to = days[at].date;
    let entries = days[at].count;
    let last = at;
    while (last + 1 < days.length) {
      const next = days[last + 1];
      if (entries + next.count > WINDOW_ENTRY_TARGET) break;
      if (spanDays(next.date, to) > WINDOW_MAX_DAYS) break;
      entries += next.count;
      last += 1;
    }
    windows.push({ from: days[last].date, to });
    at = last + 1;
  }
  return windows;
}

/**
 * The time text on a card (FR-009). `date` is the memory's civil date (YYYY-MM-DD, YYYY-MM or
 * YYYY), `createdAt` when it was saved, `today` the phone's "YYYY-MM-DD" today (injected so tests
 * need no clock). Today's memory shows the time since saving; otherwise its own date:
 * "Dec 25", "Dec 25, 2025", "Aug 2025", "2025". '' when the date is unreadable.
 */
export function memoryTimeText(date, createdAt, today) {
  if (typeof date !== 'string') return '';
  const text = date.trim();
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (day) {
    if (day[0] === today) return formatRelativeTime(createdAt);
    const name = monthNameShort(Number(day[2]));
    if (!name) return '';
    const label = `${name} ${Number(day[3])}`;
    return day[1] === String(today).slice(0, 4) ? label : `${label}, ${day[1]}`;
  }
  const month = /^(\d{4})-(\d{2})$/.exec(text);
  if (month) {
    const name = monthNameShort(Number(month[2]));
    return name ? `${name} ${month[1]}` : '';
  }
  return /^\d{4}$/.test(text) ? text : '';
}
