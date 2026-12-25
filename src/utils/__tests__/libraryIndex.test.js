/**
 * The library index of "Choose photos to import" (feature 080, T014): year, month and album
 * counts without loading every photograph (FR-002, FR-008), photograph-only (FR-007), the video
 * total, a group's ids collected 500 at a time and cancelled when the group is unselected, and
 * year/month boundaries at the phone's local midnight (spec edge case "Time zones and dates").
 *
 * The media library is injected: a fake that behaves as the installed expo-media-library 57.0.4
 * does (research R1) -- createdAfter and createdBefore are both EXCLUSIVE, totalCount is the full
 * count of matches whatever `first` is, the default sort is newest first.
 */
jest.mock('expo-media-library', () => { throw new Error('libraryIndex must not load expo-media-library'); });
jest.mock('expo-media-library/legacy', () => { throw new Error('libraryIndex must not load expo-media-library'); });

import {
  createLibraryIndex, selectAll, groupId, periodBounds, PAGE_SIZE,
} from '../libraryIndex';
import * as store from '../importSelectionStore';
import { removeGroup, chosenCount } from '../importSelection';

const at = (y, m, d, h = 12, min = 0) => new Date(y, m, d, h, min).getTime();

let seq = 0;
function photo(time, albumId) { seq += 1; return { id: `p${seq}`, mediaType: 'photo', creationTime: time, albumId }; }
function video(time, albumId) { seq += 1; return { id: `v${seq}`, mediaType: 'video', creationTime: time, albumId }; }

function fakeLibrary(assets, albums = []) {
  const calls = [];
  const asNumber = (v) => (v instanceof Date ? v.getTime() : v);
  const lib = {
    MediaType: { photo: 'photo', video: 'video', audio: 'audio', unknown: 'unknown' },
    SortBy: { creationTime: 'creationTime', default: 'default' },
    calls,
    getAlbumsAsync: jest.fn(async (options) => {
      calls.push({ fn: 'getAlbumsAsync', options });
      return albums;
    }),
    getAssetsAsync: jest.fn(async (options = {}) => {
      calls.push({ fn: 'getAssetsAsync', options });
      const types = [].concat(options.mediaType ?? 'photo');
      const after = asNumber(options.createdAfter);
      const before = asNumber(options.createdBefore);
      const albumId = typeof options.album === 'object' ? options.album?.id : options.album;
      let ascending = false;
      const sort = options.sortBy == null ? [] : [].concat(Array.isArray(options.sortBy[0]) ? options.sortBy : [options.sortBy]);
      if (sort.length && Array.isArray(sort[0]) && sort[0][0] === 'creationTime') ascending = sort[0][1] === true;
      const matches = assets
        .filter((a) => types.includes(a.mediaType))
        .filter((a) => after == null || a.creationTime > after)
        .filter((a) => before == null || a.creationTime < before)
        .filter((a) => albumId == null || a.albumId === albumId)
        .sort((x, y) => (ascending ? x.creationTime - y.creationTime : y.creationTime - x.creationTime));
      const start = options.after ? matches.findIndex((a) => a.id === options.after) + 1 : 0;
      const first = options.first ?? 20;
      const page = matches.slice(start, start + first);
      return {
        assets: page,
        endCursor: page.length ? page[page.length - 1].id : options.after,
        hasNextPage: start + first < matches.length,
        totalCount: matches.length,
      };
    }),
  };
  return lib;
}

const assetCalls = (lib) => lib.calls.filter((c) => c.fn === 'getAssetsAsync').map((c) => c.options);

beforeEach(() => { seq = 0; store.clear(); });

describe('years and months', () => {
  test('years that have photographs, newest first, with photograph-only counts', async () => {
    const lib = fakeLibrary([
      photo(at(2021, 5, 1)), photo(at(2021, 6, 1)),
      video(at(2022, 1, 1)), // a year with only a video is not listed
      photo(at(2023, 0, 1)), photo(at(2023, 3, 1)), photo(at(2023, 11, 1)), video(at(2023, 4, 4)),
    ]);
    const years = await createLibraryIndex(lib).years();
    expect(years).toEqual([{ year: 2023, count: 3 }, { year: 2021, count: 2 }]);
    // Only photographs are ever asked for.
    for (const o of assetCalls(lib)) expect(o.mediaType).toBe('photo');
  });

  test('the number of library calls is bounded: about two per populated year', async () => {
    const lib = fakeLibrary(Array.from({ length: 2000 }, (_, i) => photo(at(2019 + (i % 5), i % 12, 3))));
    expect(await createLibraryIndex(lib).years()).toHaveLength(5);
    const calls = assetCalls(lib);
    // Per year: its count, then the newest photograph before it (the last finds none).
    expect(calls).toHaveLength(1 + 2 * 5);
    // Nothing pages through the photographs to count them (FR-008).
    for (const o of calls) expect(o.first).toBe(1);
  });

  test('a photograph with creationTime 0 does not cost a call per calendar year', async () => {
    const lib = fakeLibrary([
      photo(0), photo(at(2024, 2, 1)), photo(at(2025, 4, 1)), photo(at(2026, 1, 1)),
    ]);
    const years = await createLibraryIndex(lib).years();
    expect(years.map((r) => r.count)).toEqual([1, 1, 1, 1]);
    expect(years.map((r) => r.year).slice(0, 3)).toEqual([2026, 2025, 2024]);
    expect(assetCalls(lib)).toHaveLength(1 + 2 * 4);
  });

  test('a wider gap between years does not add calls', async () => {
    const near = fakeLibrary([photo(at(2024, 2, 1)), photo(at(2025, 4, 1))]);
    const far = fakeLibrary([photo(at(1850, 2, 1)), photo(at(2025, 4, 1))]);
    await createLibraryIndex(near).years();
    const result = await createLibraryIndex(far).years();
    expect(result.map((r) => r.year)).toEqual([2025, 1850]);
    expect(assetCalls(far)).toHaveLength(assetCalls(near).length);
  });

  test('an empty library has no years', async () => {
    const lib = fakeLibrary([video(at(2024, 1, 1))]);
    expect(await createLibraryIndex(lib).years()).toEqual([]);
  });

  test("a year's months, newest first, with counts; empty months left out", async () => {
    const lib = fakeLibrary([
      photo(at(2024, 0, 5)), photo(at(2024, 0, 20)),
      photo(at(2024, 6, 4)), video(at(2024, 6, 5)),
      video(at(2024, 8, 1)),
      photo(at(2025, 0, 1)),
    ]);
    const months = await createLibraryIndex(lib).months(2024);
    expect(months).toEqual([{ year: 2024, month: 6, count: 1 }, { year: 2024, month: 0, count: 2 }]);
    expect(assetCalls(lib)).toHaveLength(12);
  });
});

describe('albums', () => {
  test('album counts run at most 4 at a time', async () => {
    const albums = Array.from({ length: 11 }, (_, i) => ({ id: `a${i}`, title: `Album ${i}` }));
    const lib = fakeLibrary(albums.map((a) => photo(at(2024, 1, 1), a.id)), albums);
    const inner = lib.getAssetsAsync.getMockImplementation();
    let running = 0;
    let peak = 0;
    lib.getAssetsAsync.mockImplementation(async (o) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      try { return await inner(o); } finally { running -= 1; }
    });
    const result = await createLibraryIndex(lib).albums();
    expect(result).toHaveLength(11);
    expect(result.map((a) => a.id)).toEqual(albums.map((a) => a.id));
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(4);
  });
});

describe("boundaries are the phone's local midnight, from calendar parts", () => {
  test('the zone under test changes its clocks, so the daylight-saving cases mean something', () => {
    expect(new Date(2025, 0, 15).getTimezoneOffset()).not.toBe(new Date(2025, 6, 15).getTimezoneOffset());
  });

  test('bounds passed: start of the period minus 1 ms (exclusive) and the next period\'s own midnight', () => {
    expect(periodBounds({ kind: 'year', year: 2024 })).toEqual({
      createdAfter: new Date(2024, 0, 1).getTime() - 1,
      createdBefore: new Date(2025, 0, 1).getTime(),
    });
    expect(periodBounds({ kind: 'month', year: 2024, month: 11 })).toEqual({
      createdAfter: new Date(2024, 11, 1).getTime() - 1,
      createdBefore: new Date(2025, 0, 1).getTime(),
    });
    // Across the spring clock change (March), not 24-hour blocks.
    expect(periodBounds({ kind: 'month', year: 2025, month: 3 })).toEqual({
      createdAfter: new Date(2025, 3, 1).getTime() - 1,
      createdBefore: new Date(2025, 4, 1).getTime(),
    });
  });

  test('a photograph at 23:30 on 31 December is in December and in that year', async () => {
    const lib = fakeLibrary([photo(at(2024, 11, 31, 23, 30)), photo(at(2025, 0, 1, 0, 30))]);
    const index = createLibraryIndex(lib);
    expect(await index.years()).toEqual([{ year: 2025, count: 1 }, { year: 2024, count: 1 }]);
    expect(await index.months(2024)).toEqual([{ year: 2024, month: 11, count: 1 }]);
    expect(await index.months(2025)).toEqual([{ year: 2025, month: 0, count: 1 }]);
  });

  test('a photograph taken exactly at local midnight on the 1st belongs to that month', async () => {
    const lib = fakeLibrary([photo(new Date(2025, 3, 1, 0, 0, 0, 0).getTime())]);
    expect(await createLibraryIndex(lib).months(2025)).toEqual([{ year: 2025, month: 3, count: 1 }]);
  });

  test('a daylight-saving change never moves a photograph into another month', async () => {
    const lib = fakeLibrary([
      photo(at(2025, 2, 31, 23, 30)), // late on 31 March, after the spring change
      photo(at(2025, 3, 1, 0, 30)), //   just after midnight on 1 April
      photo(at(2025, 10, 30, 23, 30)), // late on 30 November, after the autumn change
      photo(at(2025, 11, 1, 0, 30)),
    ]);
    expect(await createLibraryIndex(lib).months(2025)).toEqual([
      { year: 2025, month: 11, count: 1 },
      { year: 2025, month: 10, count: 1 },
      { year: 2025, month: 3, count: 1 },
      { year: 2025, month: 2, count: 1 },
    ]);
  });
});

describe('albums and the video total', () => {
  test('albums with photograph-only counts (videos excluded), no automatic albums asked for', async () => {
    const lib = fakeLibrary(
      [
        photo(at(2024, 1, 1), 'a1'), photo(at(2024, 1, 2), 'a1'), video(at(2024, 1, 3), 'a1'),
        photo(at(2024, 1, 4), 'a2'),
        video(at(2024, 1, 5), 'a3'),
      ],
      [
        { id: 'a1', title: 'Camera', assetCount: 3 },
        { id: 'a2', title: 'WhatsApp', assetCount: 1 },
        { id: 'a3', title: 'Clips', assetCount: 1 },
      ],
    );
    const albums = await createLibraryIndex(lib).albums();
    expect(albums).toEqual([
      { id: 'a1', title: 'Camera', count: 2 },
      { id: 'a2', title: 'WhatsApp', count: 1 },
    ]);
    expect(lib.getAlbumsAsync).toHaveBeenCalledWith({ includeSmartAlbums: false });
    for (const o of assetCalls(lib)) {
      expect(o.mediaType).toBe('photo');
      expect(o.first).toBe(1);
    }
  });

  test('the video total, for the "N videos will not be imported" line', async () => {
    const lib = fakeLibrary([video(at(2024, 1, 1)), video(at(2023, 1, 1)), photo(at(2024, 2, 2))]);
    expect(await createLibraryIndex(lib).videoCount()).toBe(2);
    expect(assetCalls(lib)).toEqual([expect.objectContaining({ mediaType: 'video', first: 1 })]);
  });

  test('no videos gives 0', async () => {
    expect(await createLibraryIndex(fakeLibrary([photo(at(2024, 1, 1))])).videoCount()).toBe(0);
  });
});

describe("a month's photographs appear as the person scrolls", () => {
  test('photos() returns one page of a month, newest first, photographs only', async () => {
    const lib = fakeLibrary([
      photo(at(2024, 4, 1)), photo(at(2024, 4, 9)), video(at(2024, 4, 5)), photo(at(2024, 5, 1)),
    ]);
    const index = createLibraryIndex(lib);
    const first = await index.photos({ kind: 'month', year: 2024, month: 4 }, { first: 1 });
    expect(first.assets.map((a) => a.id)).toEqual(['p2']);
    expect(first.hasNextPage).toBe(true);
    const next = await index.photos({ kind: 'month', year: 2024, month: 4 }, { first: 1, after: first.endCursor });
    expect(next.assets.map((a) => a.id)).toEqual(['p1']);
    expect(next.hasNextPage).toBe(false);
  });
});

describe('Select all: ids collected page by page', () => {
  test('the page size is 500', () => {
    expect(PAGE_SIZE).toBe(500);
  });

  test('a year of 1,200 photographs arrives in pages of 500, the count rising, then the group finishes', async () => {
    const lib = fakeLibrary([
      ...Array.from({ length: 1200 }, (_, i) => photo(at(2024, i % 12, 1 + (i % 28), i % 24))),
      ...Array.from({ length: 30 }, () => video(at(2024, 3, 3))),
      photo(at(2023, 5, 5)),
    ]);
    const counts = [];
    const unsubscribe = store.subscribe(() => counts.push(chosenCount(store.getSelection())));
    const result = await selectAll(createLibraryIndex(lib), store, {
      group: { kind: 'year', year: 2024 }, label: '2024', total: 1200,
    });
    unsubscribe();

    expect(result).toEqual({ cancelled: false, collected: 1200 });
    const pages = assetCalls(lib);
    expect(pages).toHaveLength(3);
    for (const o of pages) {
      expect(o.first).toBe(500);
      expect(o.mediaType).toBe('photo');
      expect(o).toEqual(expect.objectContaining(periodBounds({ kind: 'year', year: 2024 })));
    }
    expect(pages[1].after).toBeDefined();
    expect(counts).toEqual([0, 500, 1000, 1200, 1200]);
    const group = store.getSelection().groups.get(groupId({ kind: 'year', year: 2024 }));
    expect(group).toEqual(expect.objectContaining({ kind: 'year', label: '2024', total: 1200, loading: false }));
    expect(group.ids.size).toBe(1200);
    for (const id of group.ids) expect(id.startsWith('p')).toBe(true);
  });

  test('an album is collected by its id', async () => {
    const lib = fakeLibrary([photo(at(2024, 1, 1), 'a1'), photo(at(2024, 1, 2), 'a2'), video(at(2024, 1, 3), 'a1')]);
    await selectAll(createLibraryIndex(lib), store, { group: { kind: 'album', albumId: 'a1' }, label: 'Camera', total: 1 });
    expect([...store.getSelection().groups.get(groupId({ kind: 'album', albumId: 'a1' })).ids]).toEqual(['p1']);
    expect(assetCalls(lib)[0]).toEqual(expect.objectContaining({ album: 'a1', mediaType: 'photo', first: 500 }));
  });

  test('unselecting the group while it is collecting cancels the collection: no more pages are read', async () => {
    const lib = fakeLibrary(Array.from({ length: 1500 }, (_, i) => photo(at(2024, 2, 1 + (i % 28)))));
    const id = groupId({ kind: 'month', year: 2024, month: 2 });
    const unsubscribe = store.subscribe(() => {
      const g = store.getSelection().groups.get(id);
      if (g && g.ids.size === 500) store.update((s) => removeGroup(s, id));
    });
    const result = await selectAll(createLibraryIndex(lib), store, {
      group: { kind: 'month', year: 2024, month: 2 }, label: 'March 2024', total: 1500,
    });
    unsubscribe();

    expect(result.cancelled).toBe(true);
    expect(assetCalls(lib)).toHaveLength(1);
    expect(store.getSelection().groups.has(id)).toBe(false);
    expect(chosenCount(store.getSelection())).toBe(0);
  });

  test('clear() cancels a collection still running', async () => {
    let release;
    const lib = fakeLibrary(Array.from({ length: 800 }, (_, i) => photo(at(2024, 2, 1 + (i % 28)))));
    const real = lib.getAssetsAsync.getMockImplementation();
    lib.getAssetsAsync.mockImplementation((o) => new Promise((resolve) => { release = () => resolve(real(o)); }));
    const running = selectAll(createLibraryIndex(lib), store, {
      group: { kind: 'year', year: 2024 }, label: '2024', total: 800,
    });
    await Promise.resolve();
    store.clear();
    release();
    expect((await running).cancelled).toBe(true);
    expect(store.getSelection().groups.size).toBe(0);
    expect(assetCalls(lib)).toHaveLength(1);
  });

  test('a group already selected is not collected a second time', async () => {
    const lib = fakeLibrary([photo(at(2024, 1, 1))]);
    const index = createLibraryIndex(lib);
    const group = { kind: 'year', year: 2024 };
    await selectAll(index, store, { group, label: '2024', total: 1 });
    const before = assetCalls(lib).length;
    const again = await selectAll(index, store, { group, label: '2024', total: 1 });
    expect(again).toEqual({ cancelled: false, collected: 0, alreadySelected: true });
    expect(assetCalls(lib).length).toBe(before);
  });

  test('a page that fails drops the group rather than leave a partial year chosen', async () => {
    const lib = fakeLibrary(Array.from({ length: 700 }, () => photo(at(2024, 4, 4))));
    const real = lib.getAssetsAsync.getMockImplementation();
    let n = 0;
    lib.getAssetsAsync.mockImplementation((o) => { n += 1; return n === 2 ? Promise.reject(new Error('library gone')) : real(o); });
    await expect(selectAll(createLibraryIndex(lib), store, {
      group: { kind: 'year', year: 2024 }, label: '2024', total: 700,
    })).rejects.toThrow('library gone');
    expect(store.getSelection().groups.size).toBe(0);
  });

  test('group ids are stable and distinct per kind', () => {
    expect(groupId({ kind: 'year', year: 2024 })).toBe('year:2024');
    expect(groupId({ kind: 'month', year: 2024, month: 0 })).toBe('month:2024-01');
    expect(groupId({ kind: 'album', albumId: 'x9' })).toBe('album:x9');
  });
});
