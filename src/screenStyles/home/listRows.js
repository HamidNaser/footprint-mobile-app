/**
 * 086 T008: the rows of the New Home's For You list (FR-010, FR-011, research R3). Pure.
 *
 * Rows, each with a stable unique `key`:
 *   { type: 'comingUp', key: 'coming-up', events }   at most 3 upcoming events, soonest first
 *   { type: 'memory',   key: 'memory-<localId|id>', memory }
 *   { type: 'event',    key: 'event-<id>', event }   a past event
 *
 * Upcoming = the event's civil day >= `today`. Past events go after their own day's memories,
 * but only once the loaded range reaches that day (the oldest loaded memory's date <= the
 * event's day); the rest come at the end once history is exhausted. Every date is compared as
 * a string ("YYYY-MM-DD"; a memory's day is `timelineSortKey`, the day the list sorts it on) -- never
 * `new Date(dateOnly)`.
 */

import { timelineSortKey } from './useHomeTimeline';

export const COMING_UP_MAX = 3;

const DAY_RE = /^\d{4}-\d{2}-\d{2}/;

/** The event's civil day as "YYYY-MM-DD", or '' when it has none. */
const eventDay = (event) => {
  const match = typeof event?.date === 'string' ? DAY_RE.exec(event.date) : null;
  return match ? match[0] : '';
};

/** Events with a readable day, each once (first wins), with that day. */
function datedEvents(events) {
  const seen = new Set();
  const out = [];
  (Array.isArray(events) ? events : []).forEach((event) => {
    const day = eventDay(event);
    // An event with no id cannot be keyed or de-duplicated, so it is skipped.
    if (!day || event.id == null || seen.has(event.id)) return;
    seen.add(event.id);
    out.push({ day, event });
  });
  return out;
}

/** Stable sort by day, ascending or descending; input order kept within a day. */
const byDay = (list, descending) =>
  list
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      if (a.item.day === b.item.day) return a.index - b.index;
      return (a.item.day < b.item.day) === descending ? 1 : -1;
    })
    .map(({ item }) => item);

/** The events dated `today` or later, soonest first, at most three. */
export function upcomingEvents(events, today) {
  const upcoming = datedEvents(events).filter(({ day }) => day >= today);
  return byDay(upcoming, false).slice(0, COMING_UP_MAX).map(({ event }) => event);
}

/** The day a memory sorts on (month-only on the 1st, year-only on 1 January), or ''. */
const memoryDate = (memory) => timelineSortKey(memory);

/**
 * `memories` newest first (as loaded), `events` the Home events, `today` "YYYY-MM-DD",
 * `exhausted` true once no older history is left to load.
 */
export function buildListRows({ memories = [], events = [], today, exhausted = false } = {}) {
  const rows = [];
  const upcoming = upcomingEvents(events, today);
  if (upcoming.length > 0) rows.push({ type: 'comingUp', key: 'coming-up', events: upcoming });

  const past = byDay(datedEvents(events).filter(({ day }) => day < today), true);
  let next = 0;
  const pushEventsNewerThan = (date) => {
    while (next < past.length && past[next].day > date) {
      const { event } = past[next];
      rows.push({ type: 'event', key: `event-${event.id}`, event });
      next += 1;
    }
  };

  const list = Array.isArray(memories) ? memories : [];
  list.forEach((memory, index) => {
    const date = memoryDate(memory);
    // A memory with no readable date says nothing about how far back the list reaches.
    if (date) pushEventsNewerThan(date);
    const id = memory?.localId ?? memory?.id;
    rows.push({ type: 'memory', key: id != null ? `memory-${id}` : `memory-at-${index}`, memory });
  });

  if (exhausted) {
    pushEventsNewerThan('');
  } else if (list.length > 0) {
    // The oldest loaded day is reached (a day is never split across loads): its own events
    // follow its memories. Anything older waits for the next load.
    const oldest = memoryDate(list[list.length - 1]);
    while (next < past.length && past[next].day === oldest) {
      const { event } = past[next];
      rows.push({ type: 'event', key: `event-${event.id}`, event });
      next += 1;
    }
  }
  return rows;
}

export default buildListRows;
