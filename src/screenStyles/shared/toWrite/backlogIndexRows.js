import { dayKeyOf } from '../../../utils/calendarModel';

/**
 * 102 data-model "Untold calendar index": rows `{ day, precision, count }`, one per waiting
 * backlog memory, in the shape `calendarModel.buildIndex` takes (the same as
 * `DatabaseService.getCalendarIndexRows`). They give the dark days, months and years and the arrow
 * steps on the Untold tab. Skipped items are left out; an unreadable date is left out too
 * (`buildIndex` would ignore it). A missing precision is a day.
 */
export function backlogIndexRows(data) {
  const rows = [];
  for (const place of (data && Array.isArray(data.places)) ? data.places : []) {
    for (const memory of (place && Array.isArray(place.memories)) ? place.memories : []) {
      if (!memory) continue;
      const day = dayKeyOf(memory.date);
      if (!day) continue;
      rows.push({ day, precision: memory.datePrecision || 'day', count: 1 });
    }
  }
  return rows;
}
