// The library index of "Choose photos to import" (feature 080, T024; research R1-R3).
//
// Counts years, months and albums without loading every photograph (FR-002, FR-008), offers
// photographs only and reports the video total separately (FR-007), pages a month's photographs
// for the grid, and collects a Select-all group's ids 500 at a time, cancellable (R3).
//
// The media library is injected: pass `expo-media-library/legacy` (or a fake). This file never
// imports it, so it stays loadable in tests and in the browser build of the app (076).
//
// Installed expo-media-library 57.0.4 (verified, research R1): `createdAfter` and `createdBefore`
// are both EXCLUSIVE on Android and iOS, so a period is passed as (its local midnight - 1 ms,
// the next period's local midnight). `totalCount` is the full count of matches whatever `first`
// is, so a count is one call with `first: 1`.
//
// Library calls, bounded:
//   years()      1 (newest photograph) + 2 per populated year (its count, then the newest photograph
//                before it), however wide the gaps; a photograph dated 1970 costs 2 calls, not 56
//   months(y)    12
//   albums()     1 (the album list) + one photograph count per album, at most 4 running at once
//   videoCount() 1
//   collecting   ceil(photographs in the group / 500)
import { selectGroup, addGroupIds, finishGroup, removeGroup } from './importSelection';

export const PAGE_SIZE = 500;
const ALBUM_COUNT_CONCURRENCY = 4;

// Like Promise.all(items.map(fn)) but with at most `limit` calls running at once; order kept.
async function mapLimited(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Local midnight on the 1st of a month, built from calendar parts (never by adding 24-hour
// blocks), so a daylight-saving change cannot move a boundary. setFullYear keeps years < 100.
function localMonthStart(year, month) {
  const d = new Date(2000, 0, 1, 0, 0, 0, 0);
  d.setFullYear(year, month, 1);
  return d.getTime();
}

// { createdAfter, createdBefore } for a year or month group, exclusive on both ends.
export function periodBounds(group) {
  const start = group.kind === 'year' ? localMonthStart(group.year, 0) : localMonthStart(group.year, group.month);
  const end = group.kind === 'year' ? localMonthStart(group.year + 1, 0) : localMonthStart(group.year, group.month + 1);
  return { createdAfter: start - 1, createdBefore: end };
}

export function groupId(group) {
  if (group.kind === 'year') return `year:${group.year}`;
  if (group.kind === 'month') return `month:${group.year}-${String(group.month + 1).padStart(2, '0')}`;
  return `album:${group.albumId}`;
}

export function createLibraryIndex(lib) {
  const photo = lib.MediaType.photo;
  const byCreation = (ascending) => [[lib.SortBy.creationTime, ascending]];

  const where = (group) => (group.kind === 'album' ? { album: group.albumId } : periodBounds(group));

  const countPhotos = async (filter) => {
    const page = await lib.getAssetsAsync({ ...filter, mediaType: photo, first: 1 });
    return page.totalCount ?? 0;
  };

  // The newest photograph, optionally only those created before `createdBefore` (exclusive).
  const newestPhoto = async (createdBefore) => {
    const page = await lib.getAssetsAsync({
      mediaType: photo, first: 1, sortBy: byCreation(false), ...(createdBefore == null ? {} : { createdBefore }),
    });
    return page.assets?.[0] ?? null;
  };

  // One page of a group's photographs, newest first: the month grid as the person scrolls,
  // and the id collection below.
  const photos = (group, { first = PAGE_SIZE, after } = {}) => lib.getAssetsAsync({
    ...where(group),
    mediaType: photo,
    first,
    ...(after ? { after } : {}),
    sortBy: byCreation(false),
  });

  return {
    photos,

    // [{ year, count }], newest first; years with no photographs are left out.
    async years() {
      const years = [];
      let edge = await newestPhoto();
      while (edge) {
        const year = new Date(edge.creationTime).getFullYear();
        const bounds = periodBounds({ kind: 'year', year });
        years.push({ year, count: await countPhotos(bounds) });
        const next = await newestPhoto(bounds.createdAfter + 1);
        // Guard against a library that ignores createdBefore: never revisit a year.
        if (next && new Date(next.creationTime).getFullYear() >= year) break;
        edge = next;
      }
      return years.filter((r) => r.count > 0);
    },

    // [{ year, month (0-11), count }], newest first; empty months are left out.
    async months(year) {
      const months = Array.from({ length: 12 }, (_, i) => 11 - i);
      const counts = await Promise.all(months.map((month) => countPhotos(periodBounds({ kind: 'month', year, month }))));
      return months.map((month, i) => ({ year, month, count: counts[i] })).filter((r) => r.count > 0);
    },

    // The person's own albums and device folders (no automatic albums, research R2), each with
    // its photograph count; `assetCount` is not used because it also counts videos. Albums with
    // no photographs offer nothing to choose and are left out.
    async albums() {
      const list = await lib.getAlbumsAsync({ includeSmartAlbums: false });
      const counts = await mapLimited(list, ALBUM_COUNT_CONCURRENCY, (album) => countPhotos({ album: album.id }));
      return list
        .map((album, i) => ({ id: album.id, title: album.title, count: counts[i] }))
        .filter((a) => a.count > 0);
    },

    // For "N videos will not be imported" (FR-007).
    async videoCount() {
      const page = await lib.getAssetsAsync({ mediaType: lib.MediaType.video, first: 1 });
      return page.totalCount ?? 0;
    },

    // Reads the group's photograph ids page by page, handing each page to onPage.
    // Returns { cancel, done }: after cancel() no further page is read or handed over;
    // done resolves to { cancelled, collected } and rejects if a page fails.
    collectIds(group, { onPage }) {
      let cancelled = false;
      const run = async () => {
        let after;
        let collected = 0;
        for (;;) {
          let page;
          try {
            page = await photos(group, { first: PAGE_SIZE, after });
          } catch (failure) {
            // A failure after cancel() is nobody's concern: the group is already gone (and may
            // have been selected again, with a collection of its own).
            if (cancelled) return { cancelled: true, collected };
            throw failure;
          }
          if (cancelled) return { cancelled: true, collected };
          const ids = (page.assets ?? []).map((a) => a.id);
          collected += ids.length;
          if (ids.length) onPage(ids);
          if (cancelled) return { cancelled: true, collected };
          if (!page.hasNextPage || !page.endCursor || ids.length === 0) return { cancelled: false, collected };
          after = page.endCursor;
        }
      };
      return { cancel: () => { cancelled = true; }, done: run() };
    },
  };
}

// Select all on a year, month or album: the group is chosen at once (still loading), its ids
// arrive page by page so the count rises, and unselecting it or store.clear() cancels the
// collection (the store runs the registered cancel). `store` is importSelectionStore (or any
// object with getSelection, update, setGroupCancel).
// If a page fails the group is dropped and the error rethrown: a partly collected group would
// silently import fewer photographs than its Select all promised.
export async function selectAll(index, store, { group, label, total }) {
  const id = groupId(group);
  if (store.getSelection().groups.has(id)) return { cancelled: false, collected: 0, alreadySelected: true };
  store.update((s) => selectGroup(s, id, { kind: group.kind, label, total }));
  const run = index.collectIds(group, { onPage: (ids) => store.update((s) => addGroupIds(s, id, ids)) });
  store.setGroupCancel(id, run.cancel);
  try {
    const result = await run.done;
    if (!result.cancelled) store.update((s) => finishGroup(s, id));
    return result;
  } catch (failure) {
    store.update((s) => removeGroup(s, id));
    throw failure;
  }
}
