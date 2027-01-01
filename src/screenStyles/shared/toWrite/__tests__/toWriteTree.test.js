/**
 * 086 T016: the To write tree, shared by the New Home and the New phone Journal (FR-024, FR-025,
 * FR-030; 085 data-model.md *To write tree*; 085 contracts/server-api.md S2). Pure: the story
 * backlog (as `getStoryBacklog` resolves it) and today's civil date in, the tree out. Nothing in
 * it knows about Home. Dates are strings throughout: `today` is injected, and the whole file is
 * run under several time zones by scripts/test-tz.mjs-style runs (see the task report).
 */
import {
  buildToWriteTree,
  formatToWriteDate,
  memoryMetaText,
  normalizeBacklogMemory,
  todayCivil,
  NO_PLACE_TEXT,
  SKIPPED_LABEL,
  UNKNOWN_LOCATION_LABEL,
} from '../toWriteTree';

const TODAY = '2026-12-28';

let seq = 0;
const mem = (over = {}) => {
  seq += 1;
  return {
    entryId: over.entryId ?? `e${String(seq).padStart(3, '0')}`,
    journalId: 'j1',
    placeName: null,
    date: '2026-01-01',
    datePrecision: 'day',
    photoCount: 3,
    thumbnailUrl: null,
    countryCode: null,
    country: null,
    region: null,
    city: null,
    thumbnailUrls: [],
    ...over,
  };
};

const backlogOf = (memories, extra = {}) => ({
  count: memories.length,
  skippedCount: (extra.skipped ?? []).length,
  latestImportId: 'imp1',
  next: null,
  places: [{ placeId: 'p1', placeName: 'Somewhere', memories }],
  skipped: [],
  pictures: [],
  ...extra,
});

const keys = (nodes) => nodes.map((n) => n.key);

describe('formatToWriteDate (FR-025: no time, string work only)', () => {
  it.each([
    ['2026-11-28', 'day', 'Sat, Nov 28'],
    ['2025-11-28', 'day', 'Fri, Nov 28, 2025'],
    ['2026-11-28', null, 'Sat, Nov 28'],
    ['2026-11-28', undefined, 'Sat, Nov 28'],
    ['2025-08-01', 'month', 'Aug 2025'],
    ['2026-08-01', 'month', 'Aug 2026'],
    ['2025-01-01', 'year', '2025'],
    ['2024-02-29', 'day', 'Thu, Feb 29, 2024'],
    ['2000-01-01', 'day', 'Sat, Jan 1, 2000'],
    ['1900-03-01', 'day', 'Thu, Mar 1, 1900'],
  ])('%s (%s) reads "%s"', (date, precision, expected) => {
    expect(formatToWriteDate({ date, datePrecision: precision }, TODAY)).toBe(expected);
  });

  it('uses only the date part of an instant, never its time, and never shows a time', () => {
    expect(formatToWriteDate({ date: '2026-03-01T23:30:00Z', datePrecision: 'day' }, TODAY)).toBe('Sun, Mar 1');
    expect(formatToWriteDate({ date: '2026-03-01T00:30:00+13:00', timeOfDay: '13:05' }, TODAY)).toBe('Sun, Mar 1');
  });

  it('a date in this year but read on the first of January still drops the year', () => {
    expect(formatToWriteDate({ date: '2027-01-01' }, '2027-01-01')).toBe('Fri, Jan 1');
    expect(formatToWriteDate({ date: '2026-12-31' }, '2027-01-01')).toBe('Thu, Dec 31, 2026');
  });

  it('is empty for no usable date, never a guess', () => {
    expect(formatToWriteDate({ date: null }, TODAY)).toBe('');
    expect(formatToWriteDate({ date: 'yesterday' }, TODAY)).toBe('');
    expect(formatToWriteDate({ date: '2026-02-30' }, TODAY)).toBe('');
    expect(formatToWriteDate({ date: '2026-13-01' }, TODAY)).toBe('');
    expect(formatToWriteDate({}, TODAY)).toBe('');
  });

  it('with no today given, shows the year (never guesses that it is this year)', () => {
    expect(formatToWriteDate({ date: '2026-11-28' })).toBe('Sat, Nov 28, 2026');
  });
});

describe('todayCivil', () => {
  it('is the device-local calendar day as YYYY-MM-DD', () => {
    const now = new Date(2026, 0, 5, 23, 59);
    expect(todayCivil(now)).toBe('2026-01-05');
  });
});

describe('memoryMetaText (FR-024, FR-025)', () => {
  it('"City · N photos"', () => {
    expect(memoryMetaText({ city: 'Wichita', placeName: 'Old Town', photoCount: 4 })).toBe('Wichita · 4 photos');
  });
  it('"1 photo" for one', () => {
    expect(memoryMetaText({ city: 'Wichita', photoCount: 1 })).toBe('Wichita · 1 photo');
  });
  it('the place name when there is no city', () => {
    expect(memoryMetaText({ city: '  ', placeName: 'Old Town', photoCount: 2 })).toBe('Old Town · 2 photos');
  });
  it('"No place saved" with neither', () => {
    expect(NO_PLACE_TEXT).toBe('No place saved');
    expect(memoryMetaText({ photoCount: 0 })).toBe('No place saved · 0 photos');
  });
});

describe('normalizeBacklogMemory (older server, S2)', () => {
  it('derives thumbnailUrls from thumbnailUrl when the field is missing', () => {
    const m = normalizeBacklogMemory({ entryId: 'a', thumbnailUrl: 'https://t/1.jpg' });
    expect(m.thumbnailUrls).toEqual(['https://t/1.jpg']);
    expect(m.countryCode).toBeNull();
    expect(m.country).toBeNull();
    expect(m.region).toBeNull();
    expect(m.city).toBeNull();
  });
  it('no thumbnail at all is an empty list', () => {
    expect(normalizeBacklogMemory({ entryId: 'a' }).thumbnailUrls).toEqual([]);
  });
  it('keeps at most three thumbnails and upper-cases the country code', () => {
    const m = normalizeBacklogMemory({ entryId: 'a', countryCode: 'us', thumbnailUrls: ['1', '2', '3', '4'] });
    expect(m.thumbnailUrls).toEqual(['1', '2', '3']);
    expect(m.countryCode).toBe('US');
  });
});

describe('buildToWriteTree (085 data model, FR-024, FR-025)', () => {
  it('is empty for no backlog or an empty one', () => {
    expect(buildToWriteTree(null, { today: TODAY })).toEqual([]);
    expect(buildToWriteTree(backlogOf([]), { today: TODAY })).toEqual([]);
  });

  it('groups by geography across places[] groups: country, then region, then memory', () => {
    const a = mem({ countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Wichita', date: '2026-05-01' });
    const b = mem({ countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Topeka', date: '2026-04-01' });
    const backlog = backlogOf([], {
      places: [
        { placeId: 'p1', placeName: 'A', memories: [a] },
        { placeId: 'p2', placeName: null, memories: [b] },
      ],
    });
    const tree = buildToWriteTree(backlog, { today: TODAY });
    expect(tree).toHaveLength(1);
    const [us] = tree;
    expect(us.kind).toBe('country');
    expect(us.countryCode).toBe('US');
    expect(us.label).toBe('United States');
    expect(us.children).toHaveLength(1);
    const [kansas] = us.children;
    expect(kansas.kind).toBe('region');
    expect(kansas.label).toBe('Kansas');
    expect(kansas.children.map((n) => n.entryId)).toEqual([a.entryId, b.entryId]);
  });

  it('"N memories • M states" for the United States, "• M regions" elsewhere, region "N memories"', () => {
    const tree = buildToWriteTree(backlogOf([
      mem({ countryCode: 'US', country: 'United States', region: 'Kansas', date: '2026-05-03' }),
      mem({ countryCode: 'US', country: 'United States', region: 'Kansas', date: '2026-05-02' }),
      mem({ countryCode: 'US', country: 'United States', region: 'Texas', date: '2026-05-01' }),
      mem({ countryCode: 'JO', country: 'Jordan', region: 'Amman', date: '2026-04-01' }),
      mem({ countryCode: 'IT', country: 'Italy', region: null, date: '2026-03-01' }),
    ]), { today: TODAY });
    expect(tree.map((n) => n.countText)).toEqual([
      '3 memories • 2 states',
      '1 memory • 1 region',
      '1 memory',
    ]);
    expect(tree[0].regionCount).toBe(2);
    expect(tree[0].children.map((n) => n.countText)).toEqual(['2 memories', '1 memory']);
  });

  it('a memory with a country but no state sits directly under the country, among its regions by date', () => {
    const regionOld = mem({ countryCode: 'JO', country: 'Jordan', region: 'Amman', date: '2026-01-01' });
    const direct = mem({ countryCode: 'JO', country: 'Jordan', region: null, city: 'Petra', date: '2026-02-01' });
    const regionNew = mem({ countryCode: 'JO', country: 'Jordan', region: 'Aqaba', date: '2026-03-01' });
    const [jordan] = buildToWriteTree(backlogOf([regionOld, direct, regionNew]), { today: TODAY });
    expect(jordan.children.map((n) => n.kind)).toEqual(['region', 'memory', 'region']);
    expect(jordan.children[1].entryId).toBe(direct.entryId);
    expect(jordan.count).toBe(3);
    expect(jordan.countText).toBe('3 memories • 2 regions');
  });

  it('newest first at every level by (date, entryId); a group takes its newest memory\'s place', () => {
    const it1 = mem({ entryId: 'a1', countryCode: 'IT', country: 'Italy', region: 'Lazio', date: '2026-01-01' });
    const it2 = mem({ entryId: 'a2', countryCode: 'IT', country: 'Italy', region: 'Tuscany', date: '2026-09-01' });
    const jo1 = mem({ entryId: 'b1', countryCode: 'JO', country: 'Jordan', region: 'Amman', date: '2026-06-01' });
    const jo2 = mem({ entryId: 'b2', countryCode: 'JO', country: 'Jordan', region: 'Amman', date: '2026-06-01' });
    const tree = buildToWriteTree(backlogOf([it1, jo1, jo2, it2]), { today: TODAY });
    expect(keys(tree)).toEqual(['country:IT', 'country:JO']);
    expect(tree[0].children.map((n) => n.label)).toEqual(['Tuscany', 'Lazio']);
    // Same date: the higher entry id first.
    expect(tree[1].children[0].children.map((n) => n.entryId)).toEqual(['b2', 'b1']);
  });

  it('a country known only by name or only by code still groups; code wins as the key', () => {
    const byName = mem({ countryCode: null, country: 'Jordan', date: '2026-01-01' });
    const byCode = mem({ countryCode: 'fr', country: null, date: '2026-02-01' });
    const tree = buildToWriteTree(backlogOf([byName, byCode]), { today: TODAY });
    expect(tree.map((n) => [n.label, n.countryCode])).toEqual([['FR', 'FR'], ['Jordan', null]]);
  });

  it('"states" for the United States known by name only', () => {
    const [us] = buildToWriteTree(backlogOf([
      mem({ countryCode: null, country: 'United States', region: 'Ohio' }),
    ]), { today: TODAY });
    expect(us.countText).toBe('1 memory • 1 state');
  });

  it('then Unknown location (no country), then Skipped, whatever the skipped memory\'s country', () => {
    const known = mem({ countryCode: 'IT', country: 'Italy', date: '2020-01-01' });
    const unknown = mem({ date: '2026-12-01' });
    const skipped = mem({ countryCode: 'IT', country: 'Italy', date: '2026-12-02' });
    const tree = buildToWriteTree(backlogOf([unknown, known], { skipped: [skipped] }), { today: TODAY });
    expect(keys(tree)).toEqual(['country:IT', 'unknown', 'skipped']);
    expect(UNKNOWN_LOCATION_LABEL).toBe('Unknown location');
    expect(SKIPPED_LABEL).toBe('Skipped');
    expect(tree[1].label).toBe('Unknown location');
    expect(tree[1].children.map((n) => n.entryId)).toEqual([unknown.entryId]);
    expect(tree[1].countText).toBe('1 memory');
    expect(tree[2].label).toBe('Skipped');
    expect(tree[2].children.map((n) => n.entryId)).toEqual([skipped.entryId]);
  });

  it('neither Unknown location nor Skipped appears when empty', () => {
    const tree = buildToWriteTree(backlogOf([mem({ countryCode: 'IT', country: 'Italy' })]), { today: TODAY });
    expect(keys(tree)).toEqual(['country:IT']);
  });

  it('skipped memories are newest first too', () => {
    const s1 = mem({ entryId: 's1', date: '2026-01-01' });
    const s2 = mem({ entryId: 's2', date: '2026-02-01' });
    const tree = buildToWriteTree(backlogOf([], { skipped: [s1, s2] }), { today: TODAY });
    expect(tree[0].children.map((n) => n.entryId)).toEqual(['s2', 's1']);
  });

  it('memory nodes carry ready words and thumbnails: date (no time), "City · N photos"', () => {
    const m = mem({
      countryCode: 'US', country: 'United States', region: 'Kansas', city: 'Wichita',
      date: '2026-11-28', photoCount: 5, thumbnailUrls: ['t1', 't2'], thumbnailUrl: 't1', timeOfDay: '13:05',
    });
    const other = mem({ countryCode: 'JO', country: 'Jordan', placeName: 'Petra', date: '2025-11-28', photoCount: 1 });
    const none = mem({ date: '2025-08-01', datePrecision: 'month', photoCount: 2 });
    const tree = buildToWriteTree(backlogOf([m, other, none]), { today: TODAY });
    const node = tree[0].children[0].children[0];
    expect(node).toMatchObject({
      kind: 'memory', key: m.entryId, entryId: m.entryId,
      dateText: 'Sat, Nov 28', metaText: 'Wichita · 5 photos', thumbnailUrls: ['t1', 't2'],
    });
    expect(node.memory.entryId).toBe(m.entryId);
    expect(tree[1].children[0]).toMatchObject({ dateText: 'Fri, Nov 28, 2025', metaText: 'Petra · 1 photo' });
    expect(tree[2].children[0]).toMatchObject({ dateText: 'Aug 2025', metaText: 'No place saved · 2 photos' });
  });

  it('region: the seal matched lower-case on {countryCode}/{region}, with the Places state drawing behind it', () => {
    const seal = { kind: 'state', key: 'US/Kansas', role: 'seal', imageUrl: 'https://i/ks.png', thumbnailUrl: 'https://i/ks-t.png' };
    const tree = buildToWriteTree(backlogOf([
      mem({ countryCode: 'us', country: 'United States', region: 'kansas', date: '2026-02-01' }),
      mem({ countryCode: 'US', country: 'United States', region: 'Ohio', date: '2026-01-01' }),
    ], { pictures: [seal, { kind: 'state', key: 'US/Ohio', role: 'banner', imageUrl: 'x' }] }), { today: TODAY });
    const [kansas, ohio] = tree[0].children;
    expect(kansas.seal).toBe(seal);
    expect(kansas.sealKey).toBe('us/kansas');
    expect(kansas.drawing).toBe('state');
    expect(ohio.seal).toBeNull();
    expect(ohio.drawing).toBe('state');
  });

  describe('104 T005: region pictures indexed by role (flag, seal, initials)', () => {
    const pic = (role, key, over = {}) => ({
      kind: 'state', key, role, imageUrl: `https://i/${role}.png`, thumbnailUrl: `https://i/${role}-t.png`, ...over,
    });
    const regionsOf = (pictures) => buildToWriteTree(backlogOf([
      mem({ countryCode: 'US', country: 'United States', region: 'Kansas', date: '2026-03-01' }),
      mem({ countryCode: 'US', country: 'United States', region: 'Missouri', date: '2026-02-01' }),
      mem({ countryCode: 'JO', country: 'Jordan', region: 'Amman', date: '2026-01-01' }),
    ], { pictures }), { today: TODAY });
    const kansasOf = (pictures) => regionsOf(pictures)[0].children[0];

    it('keeps the flag and the seal for the same key', () => {
      const flag = pic('flag', 'US/Kansas');
      const seal = pic('seal', 'US/Kansas');
      const kansas = kansasOf([flag, seal]);
      expect(kansas.flag).toBe(flag);
      expect(kansas.seal).toBe(seal);
    });

    it('keeps both whichever order they arrive in', () => {
      const flag = pic('flag', 'US/Kansas');
      const seal = pic('seal', 'US/Kansas');
      const kansas = kansasOf([seal, flag]);
      expect(kansas.flag).toBe(flag);
      expect(kansas.seal).toBe(seal);
    });

    it('flag only: seal is null', () => {
      const flag = pic('flag', 'US/Kansas');
      const kansas = kansasOf([flag]);
      expect(kansas.flag).toBe(flag);
      expect(kansas.seal).toBeNull();
    });

    it('seal only: flag is null', () => {
      const seal = pic('seal', 'US/Kansas');
      const kansas = kansasOf([seal]);
      expect(kansas.seal).toBe(seal);
      expect(kansas.flag).toBeNull();
    });

    it('neither: both null', () => {
      const kansas = kansasOf([]);
      expect(kansas.flag).toBeNull();
      expect(kansas.seal).toBeNull();
    });

    it('an unknown role is ignored, and so is a non-state kind', () => {
      const kansas = kansasOf([pic('banner', 'US/Kansas'), pic('crest', 'US/Kansas'), { ...pic('flag', 'US/Kansas'), kind: 'country' }]);
      expect(kansas.flag).toBeNull();
      expect(kansas.seal).toBeNull();
    });

    it('a flag with no image is not used', () => {
      const kansas = kansasOf([pic('flag', 'US/Kansas', { imageUrl: null, thumbnailUrl: null })]);
      expect(kansas.flag).toBeNull();
    });

    it('matches the flag key lower-case, like seals', () => {
      const flag = pic('flag', 'US/KANSAS');
      const kansas = buildToWriteTree(backlogOf([
        mem({ countryCode: 'us', country: 'United States', region: 'kansas' }),
      ], { pictures: [flag] }), { today: TODAY })[0].children[0];
      expect(kansas.flag).toBe(flag);
    });

    it('a flag for one region is not given to another', () => {
      const [us] = regionsOf([pic('flag', 'US/Kansas')]);
      const missouri = us.children[1];
      expect(missouri.label).toBe('Missouri');
      expect(missouri.flag).toBeNull();
    });

    it('fills initials from regionInitials (Kansas KS, Missouri MO, Amman AM)', () => {
      const tree = regionsOf([]);
      const us = tree.find((n) => n.countryCode === 'US');
      const jo = tree.find((n) => n.countryCode === 'JO');
      expect(us.children.map((r) => r.initials).sort()).toEqual(['KS', 'MO']);
      expect(jo.children[0].initials).toBe('AM');
    });

    it('keeps drawing and sealKey as before', () => {
      const kansas = kansasOf([pic('flag', 'US/Kansas')]);
      expect(kansas.drawing).toBe('state');
      expect(kansas.sealKey).toBe('us/kansas');
    });
  });

  it('older server (no S2 fields, no pictures): everything under Unknown location, thumbnails from thumbnailUrl', () => {
    const old1 = { entryId: 'o1', journalId: 'j', placeName: 'Old Town', date: '2026-03-01', datePrecision: 'day', photoCount: 2, thumbnailUrl: 'https://t/o1.jpg' };
    const old2 = { entryId: 'o2', journalId: 'j', placeName: null, date: '2026-04-01', datePrecision: 'day', photoCount: 1, thumbnailUrl: null };
    const backlog = {
      count: 2, skippedCount: 0, latestImportId: 'i', next: null,
      places: [{ placeId: 'p', placeName: 'Old Town', memories: [old1] }, { placeId: null, placeName: null, memories: [old2] }],
      skipped: [],
    };
    const tree = buildToWriteTree(backlog, { today: TODAY });
    expect(keys(tree)).toEqual(['unknown']);
    expect(tree[0].children.map((n) => n.entryId)).toEqual(['o2', 'o1']);
    expect(tree[0].children[1].thumbnailUrls).toEqual(['https://t/o1.jpg']);
    expect(tree[0].children[0].thumbnailUrls).toEqual([]);
    expect(tree[0].children[1].metaText).toBe('Old Town · 2 photos');
  });

  it('does not change the backlog it was given', () => {
    const backlog = backlogOf([mem({ countryCode: 'it', country: 'Italy', thumbnailUrl: 'x', thumbnailUrls: undefined })]);
    const before = JSON.stringify(backlog);
    buildToWriteTree(backlog, { today: TODAY });
    expect(JSON.stringify(backlog)).toBe(before);
  });

  it('is neutral: nothing in the module names Home or the Journal', () => {
    // eslint-disable-next-line global-require
    const fs = require('fs');
    // eslint-disable-next-line global-require
    const path = require('path');
    const source = fs.readFileSync(path.join(__dirname, '..', 'toWriteTree.js'), 'utf8');
    expect(source).not.toMatch(/\bhome\b|journalscreen|newhome/i);
    expect(source).not.toMatch(/new Date\(\s*[a-z]/i);
  });
});
