import { filterBacklogByPeriod } from '../filterBacklogByPeriod';

const m = (entryId, date, datePrecision) => ({ entryId, date, datePrecision });

const data = () => ({
  count: 9,
  skippedCount: 3,
  latestImportId: 'imp-1',
  places: [
    { placeId: 'p1', placeName: 'Paris', memories: [
      m('a', '2025-08-14', 'day'),
      m('b', '2025-08-01', 'month'),
      m('c', '2025-01-01', 'year'),
      m('d', '2025-09-02', 'day'),
    ] },
    { placeId: 'p2', placeName: 'Rome', memories: [
      m('e', '2024-08-14', 'day'),
      m('f', 'garbage', 'day'),
    ] },
  ],
  skipped: [m('s1', '2025-08-14', 'day'), m('s2', '2025-08-01', 'month'), m('s3', '2023-05-05', 'day')],
});

const ids = (out) => out.places.flatMap((p) => p.memories.map((x) => x.entryId));

describe('filterBacklogByPeriod', () => {
  it('all keeps everything, including an unreadable date', () => {
    const out = filterBacklogByPeriod(data(), { kind: 'all' });
    expect(ids(out)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(out.skipped.map((x) => x.entryId)).toEqual(['s1', 's2', 's3']);
    expect(out.count).toBe(6);
    expect(out.totalCount).toBe(6);
    expect(out.skippedCount).toBe(3);
  });

  it('day matches every precision stored on that day', () => {
    const out = filterBacklogByPeriod(data(), { kind: 'day', date: '2025-08-01' });
    expect(ids(out)).toEqual(['b']);
    const out2 = filterBacklogByPeriod(data(), { kind: 'day', date: '2025-01-01' });
    expect(ids(out2)).toEqual(['c']);
    expect(ids(filterBacklogByPeriod(data(), { kind: 'day', date: '2025-08-14' }))).toEqual(['a']);
  });

  it('month matches day and month precision in that month, not year precision', () => {
    const out = filterBacklogByPeriod(data(), { kind: 'month', year: 2025, month: 8 });
    expect(ids(out)).toEqual(['a', 'b']);
    expect(ids(filterBacklogByPeriod(data(), { kind: 'month', year: 2025, month: 1 }))).toEqual([]);
  });

  it('year matches every precision in that year', () => {
    const out = filterBacklogByPeriod(data(), { kind: 'year', year: 2025 });
    expect(ids(out)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('an unreadable date matches only all', () => {
    for (const period of [
      { kind: 'day', date: '2025-08-14' }, { kind: 'month', year: 2025, month: 8 }, { kind: 'year', year: 2025 },
    ]) {
      expect(ids(filterBacklogByPeriod(data(), period))).not.toContain('f');
    }
    expect(ids(filterBacklogByPeriod(data(), { kind: 'all' }))).toContain('f');
  });

  it('skipped is filtered the same way and never counted in count or totalCount', () => {
    const out = filterBacklogByPeriod(data(), { kind: 'month', year: 2025, month: 8 });
    expect(out.skipped.map((x) => x.entryId)).toEqual(['s1', 's2']);
    expect(out.skippedCount).toBe(2);
    expect(out.count).toBe(2);
    expect(out.totalCount).toBe(6);
  });

  it('drops places left empty', () => {
    const out = filterBacklogByPeriod(data(), { kind: 'year', year: 2024 });
    expect(out.places.map((p) => p.placeId)).toEqual(['p2']);
    expect(out.places[0].memories.map((x) => x.entryId)).toEqual(['e']);
    const none = filterBacklogByPeriod(data(), { kind: 'year', year: 1999 });
    expect(none.places).toEqual([]);
  });

  it('totalCount recounts the input, not the server count', () => {
    const input = data();
    input.count = 99;
    const out = filterBacklogByPeriod(input, { kind: 'day', date: '2025-08-14' });
    expect(out.totalCount).toBe(6);
    expect(out.count).toBe(1);
  });

  it('keeps latestImportId and other fields', () => {
    const out = filterBacklogByPeriod({ ...data(), pictures: ['x'] }, { kind: 'year', year: 1999 });
    expect(out.latestImportId).toBe('imp-1');
    expect(out.pictures).toEqual(['x']);
  });

  describe('nothingImported is worked out on the unfiltered input', () => {
    it('false for a period with no matches when photos were imported', () => {
      expect(filterBacklogByPeriod(data(), { kind: 'year', year: 1999 }).nothingImported).toBe(false);
    });
    it('true only when nothing was imported and nothing is listed or skipped', () => {
      const empty = { count: 0, skippedCount: 0, latestImportId: null, places: [], skipped: [] };
      expect(filterBacklogByPeriod(empty, { kind: 'all' }).nothingImported).toBe(true);
      expect(filterBacklogByPeriod(empty, { kind: 'year', year: 2025 }).nothingImported).toBe(true);
    });
    it('false when no import id but memories are listed, or only skipped remain', () => {
      expect(filterBacklogByPeriod({ ...data(), latestImportId: null }, { kind: 'year', year: 1999 }).nothingImported).toBe(false);
      const onlySkipped = { count: 0, latestImportId: null, places: [], skipped: [m('s', '2025-01-01', 'day')] };
      expect(filterBacklogByPeriod(onlySkipped, { kind: 'year', year: 1999 }).nothingImported).toBe(false);
    });
  });

  it('an old server without datePrecision reads as day', () => {
    const old = { count: 2, latestImportId: 'i', places: [{ placeId: 'p', memories: [
      { entryId: 'x', date: '2025-08-14' }, { entryId: 'y', date: '2025-08-15' },
    ] }], skipped: [] };
    expect(ids(filterBacklogByPeriod(old, { kind: 'day', date: '2025-08-14' }))).toEqual(['x']);
    expect(ids(filterBacklogByPeriod(old, { kind: 'month', year: 2025, month: 8 }))).toEqual(['x', 'y']);
  });

  it('a date carrying a time part is still its civil day', () => {
    const d = { latestImportId: 'i', places: [{ placeId: 'p', memories: [{ entryId: 'x', date: '2025-08-14T23:30:00Z', datePrecision: 'day' }] }], skipped: [] };
    expect(ids(filterBacklogByPeriod(d, { kind: 'day', date: '2025-08-14' }))).toEqual(['x']);
  });

  it('tolerates empty or missing input and no period', () => {
    expect(filterBacklogByPeriod(null, { kind: 'all' })).toEqual(expect.objectContaining({ count: 0, totalCount: 0, places: [], skipped: [] }));
    expect(filterBacklogByPeriod(data(), null).count).toBe(6);
  });

  it('does not mutate the input', () => {
    const input = data();
    const copy = JSON.stringify(input);
    filterBacklogByPeriod(input, { kind: 'year', year: 2025 });
    expect(JSON.stringify(input)).toBe(copy);
  });
});
