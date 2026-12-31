import { dayKeyOf } from '../../../utils/calendarModel';

/**
 * 102 data-model "Filtered backlog": narrows a story backlog (already through `withoutWritten`)
 * to the chosen period.
 *
 * Match rule (same as My Journal): a day matches every precision stored on that day; a month
 * matches day- and month-precision memories in it; a year matches every precision in it; `all`
 * matches everything. A date that cannot be read matches only `all`. A missing precision is a day.
 *
 * `count` / `totalCount` count waiting memories only -- skipped items are never counted.
 * `totalCount` is a recount of the input's places (not the server's `count`, which still includes
 * memories written on this phone), so it equals the All time badge. `nothingImported` is judged on
 * the unfiltered input, so a period with no matches never reads as "nothing imported".
 */
export function filterBacklogByPeriod(data, period) {
  const input = data || {};
  const places = Array.isArray(input.places) ? input.places : [];
  const skipped = Array.isArray(input.skipped) ? input.skipped : [];

  const matches = matcher(period);
  const keep = (memory) => !!memory && matches(memory);

  const totalCount = places.reduce(
    (n, place) => n + (Array.isArray(place?.memories) ? place.memories.filter(Boolean).length : 0),
    0,
  );

  const keptPlaces = [];
  let count = 0;
  for (const place of places) {
    if (!place) continue;
    const memories = (Array.isArray(place.memories) ? place.memories : []).filter(keep);
    if (memories.length === 0) continue;
    count += memories.length;
    keptPlaces.push({ ...place, memories });
  }
  const keptSkipped = skipped.filter(keep);

  return {
    ...input,
    places: keptPlaces,
    skipped: keptSkipped,
    count,
    skippedCount: keptSkipped.length,
    totalCount,
    latestImportId: input.latestImportId,
    nothingImported: !input.latestImportId && totalCount === 0 && skipped.length === 0,
  };
}

function matcher(period) {
  const kind = period && period.kind;
  if (!kind || kind === 'all') return () => true;

  if (kind === 'day') {
    const want = dayKeyOf(period.date);
    return (m) => !!want && dayKeyOf(m.date) === want;
  }

  if (kind === 'month') {
    const want = `${String(period.year).padStart(4, '0')}-${String(period.month).padStart(2, '0')}`;
    return (m) => {
      const key = dayKeyOf(m.date);
      if (!key) return false;
      const precision = m.datePrecision || 'day';
      return (precision === 'day' || precision === 'month') && key.slice(0, 7) === want;
    };
  }

  if (kind === 'year') {
    const want = String(period.year).padStart(4, '0');
    return (m) => {
      const key = dayKeyOf(m.date);
      return !!key && key.slice(0, 4) === want;
    };
  }

  return () => false;
}
