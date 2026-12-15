/**
 * 036 T004: Same year's own rules for the open year -- one person's photos and videos for the
 * shown period (FR-009), the selection that moves within them and survives a month change
 * (FR-010), the first large person, the month groups of `data-model.md`'s placement table with
 * their count lines (FR-013 to FR-015), the per-person "and N more" full list (FR-016) and what
 * tapping a row does (FR-018).
 *
 * <p>
 * The people are T003's own family: Nadia the reader (born 2010), her father Sami (born 1980) and
 * her grandmother Hana (born 1940, died 2019). The open year is 2019 throughout.
 * </p>
 *
 * <p>
 * <b>Civil dates.</b> The last two describe blocks hold this to the rule that a stored date is a
 * calendar day: the first installs a `Date` fixed west of Greenwich
 * (`fixtures/westOfGreenwichDate.js`) and runs the real code path under it, the second removes
 * `Date` entirely, which is the stronger property.
 * </p>
 *
 * <p>
 * ⚠ This file used to ask for the zone with `process.env.TZ = 'America/Los_Angeles'` at module
 * top. <b>That does nothing</b> -- jest's sandboxed `process.env` never reaches the environment
 * store whose setter drops V8's cached zone, so the guard passed only because this laptop sits
 * west of Greenwich anyway, and failed on CI's UTC runner. `jest.config.js` now pins the suite's
 * zone for real, in the environment; the block below no longer depends on it either way.
 * </p>
 */

const RealDate = global.Date;

import {
  EMPTY_SELECTION,
  captionDateText,
  sameYearMediaKey,
  personMedia,
  mediaByColumn,
  firstLargeColumn,
  reconcileSelection,
  selectedMedia,
  stepSelection,
  selectMedia,
  focusPerson,
  listGroups,
  andMoreOffers,
  personFullList,
  tapRow,
} from '../sameYearModel';

import {
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  timelineMemoriesCountLineText,
  timelineSameYearAndMoreText,
  timelineSometimeInYearText,
} from '../../timelineWording';
// 036 T030: `captionDateText` is defined as "what a person's own year page says, minus the open
// year", so its tests state the page's own answer first and show what was taken off it.
import { formatMomentDate } from '../../timelineModel';
import { WestOfGreenwichDate } from './fixtures/westOfGreenwichDate';

const YEAR = 2019;

const NADIA = { personId: 'p-nadia', name: 'Nadia', birthYear: 2010, isSelf: true };
const SAMI = { personId: 'p-sami', name: 'Sami', birthYear: 1980 };
const HANA = { personId: 'p-hana', name: 'Hana', birthYear: 1940, deathYear: 2019 };
/** `shownColumns`' own answer for all three chosen -- every function below this point takes that,
 * never the raw columns, so the choice of people is applied in exactly one place (FR-007). */
const ALL_SHOWN = [
  { column: 0, person: NADIA },
  { column: 1, person: SAMI },
  { column: 2, person: HANA },
];

// ---------------------------------------------------------------------------------------------
// Fixtures. `media` entries are `LifelineMediaResponse`-shaped; `photos` is the older,
// stills-only field `galleryItemsFromMoments` still bridges.
// ---------------------------------------------------------------------------------------------

const photo = (id) => ({ id, url: `https://e/${id}.jpg`, kind: 'photo' });
const video = (id) => ({ id, url: `https://e/${id}.mp4`, kind: 'video', durationSeconds: 12 });
const voiceNote = (id) => ({ id, url: `https://e/${id}.m4a`, kind: 'audio' });

const memory = (entryId, date, media, extra) => ({
  entryId,
  date,
  datePrecision: 'day',
  title: entryId,
  media,
  ...extra,
});

const momentHighlight = (moment, reason) => ({
  kind: 'moment',
  moment,
  reason: reason || { kind: 'starred' },
});

const tripHighlight = (title, date, tripMembers, precision) => ({
  kind: 'event',
  event: { type: 'trip', title, date, precision: precision || 'day' },
  tripKey: `trip-${title}`,
  tripMembers,
  reason: { kind: 'trip', dismissKey: `trip-${title}`, tripTitle: title },
});

const lifeEventHighlight = (type, date, precision) => ({
  kind: 'event',
  event: { type, title: type, date, precision: precision || 'day' },
  reason: { kind: 'life_event', lifeEventType: type },
});

// ---------------------------------------------------------------------------------------------
// FR-009: a person's photos and videos for the shown period -- January to December, year-only
// memories last, stored order within a memory, no voice notes.
// ---------------------------------------------------------------------------------------------

describe('personMedia (FR-009)', () => {
  it('orders memories from January to December however they arrived', () => {
    const moments = [
      memory('nov', '2019-11-02', [photo('n1')]),
      memory('feb', '2019-02-20', [photo('f1')]),
      memory('jun', '2019-06-09', [photo('j1')]),
    ];
    expect(personMedia({ moments }).map((item) => item.id))
      .toEqual(['f1', 'j1', 'n1']);
  });

  it('puts a memory dated only to the year last, after December', () => {
    const moments = [
      memory('sometime', '2019-01-01', [photo('s1')], { datePrecision: 'year' }),
      memory('dec', '2019-12-31', [photo('d1')]),
    ];
    expect(personMedia({ moments }).map((item) => item.id)).toEqual(['d1', 's1']);
  });

  it('keeps the items of one memory in their stored order, video before photo included', () => {
    const moments = [memory('one', '2019-03-03', [video('v1'), photo('p1'), video('v2')])];
    expect(personMedia({ moments }).map((item) => item.id))
      .toEqual(['v1', 'p1', 'v2']);
  });

  it('leaves out a voice note: photos and videos only (no audio in the photo row)', () => {
    const moments = [memory('one', '2019-03-03', [photo('p1'), voiceNote('a1'), video('v1')])];
    const items = personMedia({ moments });
    expect(items.map((item) => item.id)).toEqual(['p1', 'v1']);
    expect(items.some((item) => item.kind === 'audio')).toBe(false);
  });

  it('shows only the picked month, and no year-only memory, when a month is picked', () => {
    const moments = [
      memory('feb', '2019-02-20', [photo('f1')]),
      memory('jun', '2019-06-09', [photo('j1'), photo('j2')]),
      memory('sometime', '2019-01-01', [photo('s1')], { datePrecision: 'year' }),
    ];
    expect(personMedia({ moments, month: 6 }).map((item) => item.id))
      .toEqual(['j1', 'j2']);
  });

  it('shows a month-precision memory under its own month', () => {
    const moments = [memory('jun', '2019-06-01', [photo('j1')], { datePrecision: 'month' })];
    expect(personMedia({ moments, month: 6 }).map((item) => item.id)).toEqual(['j1']);
    expect(personMedia({ moments, month: 7 })).toEqual([]);
  });

  it('puts a memory whose date cannot be read last, and in no month', () => {
    const moments = [
      memory('broken', 'not-a-date', [photo('b1')]),
      memory('feb', '2019-02-20', [photo('f1')]),
    ];
    expect(personMedia({ moments }).map((item) => item.id)).toEqual(['f1', 'b1']);
    expect(personMedia({ moments, month: 2 }).map((item) => item.id)).toEqual(['f1']);
  });

  it('falls back to the older stills-only `photos` field, bare strings included', () => {
    const moments = [
      { entryId: 'legacy', date: '2019-04-04', photos: ['https://e/old.jpg', { id: 'o2', url: 'https://e/o2.jpg' }] },
    ];
    const items = personMedia({ moments });
    expect(items).toHaveLength(2);
    expect(items[0].url).toBe('https://e/old.jpg');
    expect(items[0].kind).toBe('photo');
    expect(items[1].id).toBe('o2');
  });

  it('carries each item\'s memory, place and author the gallery shape already carries', () => {
    const place = { name: 'Lisbon', lat: 38.71, lng: -9.14 };
    const moments = [memory('jun', '2019-06-09', [photo('j1')], { location: place })];
    const [item] = personMedia({ moments, authorOf: () => SAMI });
    expect(item.entryId).toBe('jun');
    expect(item.date).toBe('2019-06-09');
    expect(item.datePrecision).toBe('day');
    expect(item.location).toEqual(place);
    expect(item.author).toBe(SAMI);
    expect(item.caption).toBe('jun');
  });

  it('gives every item a key that is stable, unique and readable back off the item', () => {
    const moments = [
      memory('a', '2019-02-01', [photo('p1'), photo('p2')]),
      memory('b', '2019-03-01', [{ url: 'https://e/no-id.jpg', kind: 'photo' }]),
    ];
    const items = personMedia({ moments });
    const keys = items.map((item) => item.key);
    expect(new Set(keys).size).toBe(3);
    items.forEach((item) => expect(sameYearMediaKey(item)).toBe(item.key));
    expect(personMedia({ moments }).map((item) => item.key)).toEqual(keys);
  });

  it('tolerates no moments at all', () => {
    expect(personMedia({ moments: undefined })).toEqual([]);
    expect(personMedia({})).toEqual([]);
    expect(personMedia()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// mediaByColumn: the shown people's items, one list per column.
// ---------------------------------------------------------------------------------------------

describe('mediaByColumn', () => {
  it('builds one list per shown column and nothing for a column that is not shown', () => {
    const byColumn = {
      0: { moments: [memory('n', '2019-02-01', [photo('n1')])] },
      1: { moments: [memory('s', '2019-05-01', [photo('s1')])] },
      2: { moments: [memory('h', '2019-07-01', [photo('h1')])] },
    };
    const media = mediaByColumn({
      shown: [ALL_SHOWN[0], ALL_SHOWN[2]], byColumn,
    });
    expect(Object.keys(media).sort()).toEqual(['0', '2']);
    expect(media[0].map((item) => item.id)).toEqual(['n1']);
    expect(media[2].map((item) => item.id)).toEqual(['h1']);
  });

  it('narrows every column to the picked month', () => {
    const byColumn = {
      0: { moments: [memory('n', '2019-02-01', [photo('n1')])] },
      1: { moments: [memory('s', '2019-05-01', [photo('s1')])] },
    };
    const media = mediaByColumn({ shown: ALL_SHOWN, byColumn, month: 5 });
    expect(media[0]).toEqual([]);
    expect(media[1].map((item) => item.id)).toEqual(['s1']);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-010: the first large person -- the reader if chosen and holding a photo, else the first
// chosen person, in column order, who has one.
// ---------------------------------------------------------------------------------------------

describe('firstLargeColumn (FR-010)', () => {
  const withPhoto = (id) => [{ key: id, id }];

  it('is the reader\'s column when the reader is chosen and has a photo', () => {
    // The reader deliberately sits in column 1 here, so this cannot pass by picking column 0.
    const shown = [
      { column: 0, person: SAMI },
      { column: 1, person: NADIA },
      { column: 2, person: HANA },
    ];
    expect(firstLargeColumn(shown, { 0: withPhoto('s1'), 1: withPhoto('n1'), 2: withPhoto('h1') }))
      .toBe(1);
  });

  it('is the first shown column with a photo when the reader has none', () => {
    const shown = [
      { column: 0, person: SAMI },
      { column: 1, person: NADIA },
      { column: 2, person: HANA },
    ];
    expect(firstLargeColumn(shown, { 0: [], 1: [], 2: withPhoto('h1') })).toBe(2);
  });

  it('is the first shown column with a photo when the reader is not among the shown people', () => {
    const shown = [{ column: 1, person: SAMI }, { column: 2, person: HANA }];
    expect(firstLargeColumn(shown, { 1: [], 2: withPhoto('h1') })).toBe(2);
  });

  it('is the first shown column when nobody shown has a photo at all, so somebody owns the note', () => {
    expect(firstLargeColumn([ALL_SHOWN[1], ALL_SHOWN[2]], { 1: [], 2: [] })).toBe(1);
  });

  it('is null when nobody is shown', () => {
    expect(firstLargeColumn([], {})).toBeNull();
    expect(firstLargeColumn()).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// FR-010: the per-person selection -- ‹ › wrapping within one person, each row keeping its own,
// and a month change keeping the selected item when it is still there.
// ---------------------------------------------------------------------------------------------

describe('reconcileSelection (FR-010)', () => {
  const june = [
    { key: 'a::1', id: '1' },
    { key: 'a::2', id: '2' },
  ];
  const wholeYear = [{ key: 'z::0', id: '0' }, ...june, { key: 'b::3', id: '3' }];

  it('keeps the selected item when the new period still holds it', () => {
    const before = { keys: { 1: 'a::2' }, largeColumn: 1 };
    const after = reconcileSelection(before, [ALL_SHOWN[1]], { 1: june });
    expect(after.keys[1]).toBe('a::2');
    expect(after.largeColumn).toBe(1);
  });

  it('falls back to that person\'s first item when the selected one is gone', () => {
    const before = { keys: { 1: 'b::3' }, largeColumn: 1 };
    expect(reconcileSelection(before, [ALL_SHOWN[1]], { 1: june }).keys[1]).toBe('a::1');
  });

  it('falls back to nothing selected when the person has no items in the new period', () => {
    const before = { keys: { 1: 'a::2' }, largeColumn: 1 };
    expect(reconcileSelection(before, [ALL_SHOWN[1]], { 1: [] }).keys[1]).toBeNull();
  });

  it('gives a person with no selection yet their first item', () => {
    const after = reconcileSelection(EMPTY_SELECTION, [ALL_SHOWN[1]], { 1: wholeYear });
    expect(after.keys[1]).toBe('z::0');
  });

  it('leaves a column it was given no items for exactly as it was', () => {
    const before = { keys: { 1: 'a::2', 2: 'kept::9' }, largeColumn: 1 };
    expect(reconcileSelection(before, [ALL_SHOWN[1]], { 1: june }).keys[2]).toBe('kept::9');
  });

  it('keeps the large person when they are still shown, even with no photos this period', () => {
    const before = { keys: { 1: 'a::2' }, largeColumn: 1 };
    const after = reconcileSelection(before, [ALL_SHOWN[1], ALL_SHOWN[2]], { 1: [], 2: june });
    expect(after.largeColumn).toBe(1);
  });

  it('hands the large photo to the first large person when the large one is no longer shown', () => {
    const before = { keys: { 1: 'a::2' }, largeColumn: 1 };
    const after = reconcileSelection(before, [ALL_SHOWN[2]], { 2: june });
    expect(after.largeColumn).toBe(2);
  });

  it('returns the selection it was given, unchanged, when nothing needed changing', () => {
    const before = { keys: { 1: 'a::2' }, largeColumn: 1 };
    expect(reconcileSelection(before, [ALL_SHOWN[1]], { 1: june })).toBe(before);
  });

  it('survives being called with nothing at all', () => {
    expect(reconcileSelection(null, [], {})).toEqual({ keys: {}, largeColumn: null });
  });
});

describe('stepSelection (FR-010: ‹ › move within one person and wrap at the ends)', () => {
  const items = [{ key: 'k1' }, { key: 'k2' }, { key: 'k3' }];

  it('moves forward one item at a time', () => {
    const after = stepSelection({ keys: { 1: 'k1' }, largeColumn: 1 }, 1, items, 1);
    expect(after.keys[1]).toBe('k2');
  });

  it('wraps from the last item round to the first', () => {
    const after = stepSelection({ keys: { 1: 'k3' }, largeColumn: 1 }, 1, items, 1);
    expect(after.keys[1]).toBe('k1');
  });

  it('wraps from the first item round to the last', () => {
    const after = stepSelection({ keys: { 1: 'k1' }, largeColumn: 1 }, 1, items, -1);
    expect(after.keys[1]).toBe('k3');
  });

  it('never touches anybody else\'s selection or who is large', () => {
    const before = { keys: { 0: 'other', 1: 'k1' }, largeColumn: 0 };
    const after = stepSelection(before, 1, items, 1);
    expect(after.keys[0]).toBe('other');
    expect(after.largeColumn).toBe(0);
  });

  it('stays where it is with a single item', () => {
    const after = stepSelection({ keys: { 1: 'only' }, largeColumn: 1 }, 1, [{ key: 'only' }], 1);
    expect(after.keys[1]).toBe('only');
  });

  it('changes nothing when there is nothing to move through', () => {
    const before = { keys: { 1: null }, largeColumn: 1 };
    expect(stepSelection(before, 1, [], 1)).toBe(before);
  });

  // Fix round 1 (final review, Important): this used to land *on* the first item, which is the
  // very item `selectedMedia` is already drawing for the same stale key -- so the first press
  // after a year or month change moved nothing on screen. It now steps *from* there.
  it('steps from the item on screen when the selected one is not in the list', () => {
    const after = stepSelection({ keys: { 1: 'gone' }, largeColumn: 1 }, 1, items, 1);
    expect(after.keys[1]).toBe('k2');
    const back = stepSelection({ keys: { 1: 'gone' }, largeColumn: 1 }, 1, items, -1);
    expect(back.keys[1]).toBe('k3');
  });

  it('agrees with `selectedMedia` about where a stale key is being drawn', () => {
    // The two fallbacks are the pair that produced the dead first press: `selectedMedia` shows
    // index 0 for a key that matches nothing, so a step of 1 from it must be index 1 -- which is
    // what a step from an *honest* key at index 0 gives. Pinned together so they cannot drift.
    const stale = { keys: { 1: 'gone' }, largeColumn: 1 };
    expect(selectedMedia(stale, 1, items).index).toBe(0);
    expect(stepSelection(stale, 1, items, 1).keys[1])
      .toBe(stepSelection({ keys: { 1: 'k1' }, largeColumn: 1 }, 1, items, 1).keys[1]);
  });

  it('corrects a stale key on a single-item period rather than leaving it stale', () => {
    const after = stepSelection({ keys: { 1: 'gone' }, largeColumn: 1 }, 1, [{ key: 'only' }], 1);
    expect(after.keys[1]).toBe('only');
  });
});

describe('selectedMedia', () => {
  const items = [{ key: 'k1' }, { key: 'k2' }, { key: 'k3' }];

  it('gives the selected item, its position and how many there are', () => {
    expect(selectedMedia({ keys: { 1: 'k2' }, largeColumn: 1 }, 1, items))
      .toEqual({ index: 1, item: items[1], key: 'k2', count: 3 });
  });

  it('falls back to the first item for a selection that no longer matches', () => {
    expect(selectedMedia({ keys: { 1: 'gone' }, largeColumn: 1 }, 1, items))
      .toEqual({ index: 0, item: items[0], key: 'k1', count: 3 });
  });

  it('has nothing to show for a person with no items', () => {
    expect(selectedMedia({ keys: {}, largeColumn: 1 }, 1, []))
      .toEqual({ index: -1, item: null, key: null, count: 0 });
  });
});

// ---------------------------------------------------------------------------------------------

/**
 * 036 T030 (FR-011, prototype `year` and `photo`): the large photo's and the full-screen
 * viewer's own caption dates, without the year the page is already shouting.
 */
describe('captionDateText', () => {
  it('drops the open year from a day-precision date -- "8 Jan", not "8 Jan 2019"', () => {
    expect(formatMomentDate('2019-01-08', 'day')).toBe('8 Jan 2019');
    expect(captionDateText('2019-01-08', 'day', YEAR)).toBe('8 Jan');
  });

  it('drops it from a month-precision date too', () => {
    expect(captionDateText('2019-06-01', 'month', YEAR)).toBe('June');
  });

  it('leaves a year-precision date alone -- the year *is* the date there', () => {
    // The approved `sometime` state reads "Yusuf · 2019 · Salt": removing the year would leave
    // the caption with no date at all.
    expect(captionDateText('2019-01-01', 'year', YEAR)).toBe('2019');
  });

  it('keeps the year of a date that is not the open year', () => {
    // Unreachable from the shown period today, and deliberately safe anyway: a caption that
    // silently claimed to be in the open year would be worse than a redundant one.
    expect(captionDateText('2018-01-08', 'day', YEAR)).toBe('8 Jan 2018');
  });

  it('words nothing it cannot word, and needs no year to be given', () => {
    expect(captionDateText(null, 'day', YEAR)).toBe('');
    expect(captionDateText('2019-01-08', 'day', null)).toBe('8 Jan 2019');
  });
});

describe('selectMedia and focusPerson (FR-010: tapping a face or name)', () => {
  const items = [{ key: 'k1' }, { key: 'k2' }];

  it('makes the tapped person\'s photo the large one', () => {
    const result = focusPerson({ keys: { 2: 'k2' }, largeColumn: 0 }, 2, items);
    expect(result.selection.largeColumn).toBe(2);
    expect(result.selection.keys[2]).toBe('k2');
    expect(result.hasPhotos).toBe(true);
    expect(result.noPhotosNote).toBe('');
  });

  it('gives a person with no selection yet their first photo', () => {
    const result = focusPerson(EMPTY_SELECTION, 2, items);
    expect(result.selection.keys[2]).toBe('k1');
  });

  it('says why a person with no photos has none, and still makes them the large one', () => {
    const result = focusPerson(EMPTY_SELECTION, 2, []);
    expect(result.selection.largeColumn).toBe(2);
    expect(result.selection.keys[2]).toBeNull();
    expect(result.hasPhotos).toBe(false);
    expect(result.noPhotosNote).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
  });

  it('selects one named item for its owner and makes them large', () => {
    const after = selectMedia({ keys: { 1: 'k1' }, largeColumn: 0 }, 1, 'k2');
    expect(after.keys[1]).toBe('k2');
    expect(after.largeColumn).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-013 to FR-015: the month groups of `data-model.md`'s "Where a listed item sits".
// ---------------------------------------------------------------------------------------------

describe('listGroups (FR-013, FR-014, FR-015)', () => {
  const nadiaFeb = memory('n-feb', '2019-02-10', [photo('nf')]);
  const samiJun = memory('s-jun', '2019-06-10', [photo('sj')]);
  const hanaJun = memory('h-jun', '2019-06-10', [photo('hj')]);

  it('shows highlights under month headings, January to December, with "Sometime in" last', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        0: {
          highlights: [
            momentHighlight(memory('n-nov', '2019-11-01', [photo('nn')])),
            momentHighlight(nadiaFeb),
            momentHighlight(memory('n-some', '2019-01-01', [photo('ns')], { datePrecision: 'year' })),
          ],
          moments: [],
        },
      },
    });
    expect(groups.map((group) => group.key)).toEqual([2, 11, 'sometime']);
    expect(groups.map((group) => group.label))
      .toEqual(['February', 'November', timelineSometimeInYearText(YEAR)]);
  });

  it('orders a month\'s items by date, and by column where the date is the same', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        1: { highlights: [momentHighlight(samiJun)], moments: [samiJun] },
        2: {
          highlights: [
            momentHighlight(hanaJun),
            momentHighlight(memory('h-jun-1', '2019-06-01', [photo('h1')])),
          ],
          moments: [],
        },
      },
    });
    const june = groups.find((group) => group.key === 6);
    expect(june.items.map((item) => item.highlight.moment.entryId))
      .toEqual(['h-jun-1', 's-jun', 'h-jun']);
    expect(june.items.map((item) => item.column)).toEqual([2, 1, 2]);
  });

  it('puts a memory dated only to the year under "Sometime in <year>" and in no month', () => {
    const yearOnly = memory('y', '2019-03-09', [photo('y1')], { datePrecision: 'year' });
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: { 1: { highlights: [momentHighlight(yearOnly)], moments: [yearOnly] } },
    });
    expect(groups.map((group) => group.key)).toEqual(['sometime']);
    expect(groups[0].items[0].highlight.moment.entryId).toBe('y');
  });

  it('places a trip under the month it starts, even when its memories are in the next one', () => {
    const tripMember = memory('t-apr', '2019-04-02', [photo('t1')]);
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        1: {
          highlights: [tripHighlight('Lisbon', '2019-03-30', [tripMember])],
          moments: [tripMember],
        },
      },
    });
    expect(groups.map((group) => group.key)).toEqual([3, 4]);
    expect(groups[0].items).toHaveLength(1);
    expect(groups[0].items[0].type).toBe('highlight');
    expect(groups[0].items[0].highlight.event.title).toBe('Lisbon');
    // April holds the trip's own memory but no highlight of Sami's, so it gets his count line.
    expect(groups[1].items.map((item) => item.type)).toEqual(['count']);
    expect(groups[1].items[0].text).toBe(timelineMemoriesCountLineText('Sami', 1));
  });

  it('places a life event in its month, or in "Sometime in <year>" at year precision', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        2: {
          highlights: [
            lifeEventHighlight('married', '2019-05-20'),
            lifeEventHighlight('died', '2019-01-01', 'year'),
          ],
          moments: [],
        },
      },
    });
    expect(groups.map((group) => group.key)).toEqual([5, 'sometime']);
    expect(groups[0].items[0].highlight.event.type).toBe('married');
    expect(groups[1].items[0].highlight.event.type).toBe('died');
  });

  it('gives a count line to a month where a person has memories and no highlight', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        0: { highlights: [momentHighlight(nadiaFeb)], moments: [nadiaFeb] },
        1: {
          highlights: [],
          moments: [
            memory('s-feb-1', '2019-02-01', [photo('s1')]),
            memory('s-feb-2', '2019-02-02', [photo('s2')]),
          ],
        },
      },
    });
    const february = groups.find((group) => group.key === 2);
    expect(february.items.map((item) => item.type)).toEqual(['highlight', 'count']);
    const count = february.items[1];
    expect(count.column).toBe(1);
    expect(count.person).toBe(SAMI);
    expect(count.count).toBe(2);
    expect(count.text).toBe(timelineMemoriesCountLineText('Sami', 2));
    expect(count.monthKey).toBe(2);
  });

  // 036 T030: the approved `quiet-month` state draws "You: 2 memories →" beside "Sami: 2
  // memories →" and "Yusuf: 1 memory →" -- the reader by their label, and the singular said
  // singly.
  it('names the reader "You" on a count line, and says "1 memory" for one', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        0: { highlights: [], moments: [memory('n-aug', '2019-08-03', [photo('na')])] },
      },
    });
    const august = groups.find((group) => group.key === 8);
    expect(august.items[0].text).toBe('You: 1 memory →');
    expect(august.items[0].text).not.toContain('Nadia');
  });

  it('gives no count line to a person who does have a highlight in that group', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        0: {
          highlights: [momentHighlight(nadiaFeb)],
          moments: [nadiaFeb, memory('n-feb-2', '2019-02-11', [photo('n2')])],
        },
      },
    });
    const february = groups.find((group) => group.key === 2);
    expect(february.items.map((item) => item.type)).toEqual(['highlight']);
  });

  it('opens a group that exists only because somebody has memories in it', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        2: {
          highlights: [],
          moments: [memory('h-some', '2019-01-01', [photo('h1')], { datePrecision: 'year' })],
        },
      },
    });
    expect(groups.map((group) => group.key)).toEqual(['sometime']);
    expect(groups[0].items[0].type).toBe('count');
    expect(groups[0].items[0].monthKey).toBe('sometime');
  });

  it('orders several count lines in the same group by column', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        1: { highlights: [], moments: [memory('s', '2019-08-01', [photo('s1')])] },
        2: { highlights: [], moments: [memory('h', '2019-08-02', [photo('h1')])] },
      },
    });
    expect(groups[0].items.map((item) => item.column)).toEqual([1, 2]);
  });

  // 036 docsync 036-Q1.3: a month with the reader's own highlight and a count line for a middle
  // column, beside a later column's highlight too -- the picture puts the count line in its own
  // column's place, between the two highlights, never after both regardless of column.
  it('interleaves a count line between two other columns\' highlights, in column order', () => {
    const nadiaAug = memory('n-aug', '2019-08-10', [photo('na')]);
    const hanaAug = memory('h-aug', '2019-08-20', [photo('ha')]);
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        0: { highlights: [momentHighlight(nadiaAug)], moments: [nadiaAug] },
        1: {
          highlights: [],
          moments: [
            memory('s-aug-1', '2019-08-01', [photo('s1')]),
            memory('s-aug-2', '2019-08-02', [photo('s2')]),
          ],
        },
        2: { highlights: [momentHighlight(hanaAug)], moments: [hanaAug] },
      },
    });
    const august = groups.find((group) => group.key === 8);
    expect(august.items.map((item) => item.type)).toEqual(['highlight', 'count', 'highlight']);
    expect(august.items.map((item) => item.column)).toEqual([0, 1, 2]);
  });

  // Code review C2: two columns' highlights, their dates running counter to column order (the
  // later column dated earlier), plus a middle column's count line -- a single sort comparator
  // that falls back to column whenever either side is a count line is not a strict order here
  // (it disagrees with itself about where the count line goes relative to each highlight), so
  // this pins the two-pass construction's own, well-defined answer: the highlights still
  // interleave strictly by date (never reordered for a count line's sake), and the count line is
  // spliced in at the first highlight whose column exceeds its own.
  it('still orders two columns\' highlights strictly by date when their dates run counter to column order, with a count line between', () => {
    const nadiaJun = memory('n-jun', '2019-06-20', [photo('nj')]);
    const hanaJun = memory('h-jun', '2019-06-01', [photo('hj')]);
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        0: { highlights: [momentHighlight(nadiaJun)], moments: [nadiaJun] },
        1: {
          highlights: [],
          moments: [memory('s-jun-1', '2019-06-05', [photo('s1')])],
        },
        2: { highlights: [momentHighlight(hanaJun)], moments: [hanaJun] },
      },
    });
    const june = groups.find((group) => group.key === 6);
    // The two highlights keep date order (Hana's 1 June before Nadia's 20 June) however their
    // columns compare -- the same rule the existing "orders a month's items by date" test pins.
    expect(june.items.filter((item) => item.type === 'highlight').map((item) => item.column))
      .toEqual([2, 0]);
    // The count line (column 1) is spliced in at the first highlight whose column exceeds its
    // own -- Hana's (column 2), which is also where the date order happens to put it first.
    expect(june.items.map((item) => item.type)).toEqual(['count', 'highlight', 'highlight']);
    expect(june.items.map((item) => item.column)).toEqual([1, 2, 0]);
  });

  it('keeps a highlight whose date cannot be read, under "Sometime in <year>"', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: { 1: { highlights: [momentHighlight(memory('broken', '', [photo('b')]))], moments: [] } },
    });
    expect(groups.map((group) => group.key)).toEqual(['sometime']);
    expect(groups[0].items[0].highlight.moment.entryId).toBe('broken');
  });

  it('shows nothing at all for a person who is not shown', () => {
    const groups = listGroups({
      shown: [ALL_SHOWN[0]],
      year: YEAR,
      byColumn: {
        0: { highlights: [], moments: [] },
        1: { highlights: [momentHighlight(samiJun)], moments: [samiJun] },
      },
    });
    expect(groups).toEqual([]);
  });

  it('carries each row\'s owner, its stored date and a key of its own', () => {
    const groups = listGroups({
      shown: ALL_SHOWN,
      year: YEAR,
      byColumn: {
        1: { highlights: [momentHighlight(samiJun), tripHighlight('Lisbon', '2019-06-11', [])], moments: [] },
      },
    });
    const [first, second] = groups[0].items;
    expect(first.column).toBe(1);
    expect(first.person).toBe(SAMI);
    expect(first.date).toBe('2019-06-10');
    expect(first.datePrecision).toBe('day');
    expect(new Set([first.key, second.key]).size).toBe(2);
  });

  it('tolerates being called with nothing', () => {
    expect(listGroups()).toEqual([]);
    expect(listGroups({ shown: ALL_SHOWN, year: YEAR })).toEqual([]);
  });

  // 041 T001: `input.year` ("the open year") now reads through `yearFor(person)` -- Same year
  // gives everybody the same year (every case above, untouched by this), and Same age will give
  // `birthYear + N` per person. These prove each shown person's own year is asked for.
  describe('yearFor: each shown person\'s own year, not one shared by all (041 T001)', () => {
    it('asks yearFor for each shown person, never assuming one year for everybody', () => {
      const yearMap = { [NADIA.personId]: 2019, [SAMI.personId]: 2005, [HANA.personId]: 1960 };
      const yearFor = jest.fn((person) => yearMap[person?.personId] ?? null);

      listGroups({
        shown: ALL_SHOWN,
        year: yearFor,
        byColumn: {
          0: { highlights: [momentHighlight(nadiaFeb)], moments: [] },
          1: { highlights: [momentHighlight(samiJun)], moments: [] },
          2: { highlights: [momentHighlight(hanaJun)], moments: [] },
        },
      });

      expect(yearFor).toHaveBeenCalledWith(NADIA);
      expect(yearFor).toHaveBeenCalledWith(SAMI);
      expect(yearFor).toHaveBeenCalledWith(HANA);
    });

    it('groups three people at three different years by month the same way, since a month comes from the date, never from the year', () => {
      const yearMap = { [NADIA.personId]: 2019, [SAMI.personId]: 2005, [HANA.personId]: 1960 };
      const yearFor = (person) => yearMap[person?.personId] ?? null;
      const samiSometime = memory('s-some', '1990-01-01', [photo('ss')], { datePrecision: 'year' });
      const hanaSometime = memory('h-some', '1920-01-01', [photo('hs')], { datePrecision: 'year' });

      const groups = listGroups({
        shown: ALL_SHOWN,
        year: yearFor,
        byColumn: {
          0: { highlights: [momentHighlight(nadiaFeb)], moments: [] },
          1: { highlights: [momentHighlight(samiSometime)], moments: [] },
          2: { highlights: [momentHighlight(hanaSometime)], moments: [] },
        },
      });

      expect(groups.map((group) => group.key)).toEqual([2, 'sometime']);
      // Nadia's February highlight lands in February whatever Sami's and Hana's own years are;
      // both year-only memories land under "Sometime", at their own precision, not at some month
      // their own differing year would otherwise imply.
      expect(groups[1].items.map((item) => item.column).sort()).toEqual([1, 2]);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// FR-016: "<name>: and N more", and the full list it opens.
// ---------------------------------------------------------------------------------------------

describe('andMoreOffers (FR-016)', () => {
  it('offers one line per shown person with memories beyond those shown, in column order', () => {
    const offers = andMoreOffers({
      shown: ALL_SHOWN,
      byColumn: {
        0: { moreCount: 0 },
        1: { moreCount: 2 },
        2: { moreCount: 17 },
      },
    });
    expect(offers.map((offer) => offer.column)).toEqual([1, 2]);
    expect(offers[0].text).toBe(timelineSameYearAndMoreText('Sami', 2));
    expect(offers[1].text).toBe(timelineSameYearAndMoreText('Hana', 17));
    expect(offers[0].person).toBe(SAMI);
    expect(offers[0].count).toBe(2);
  });

  it('offers nothing when every memory is already shown', () => {
    expect(andMoreOffers({ shown: ALL_SHOWN, byColumn: { 0: { moreCount: 0 } } })).toEqual([]);
  });

  // 036 T030: the approved `sometime` state reads "You: and 2 more →" above "Sami: and 2 more →".
  it('names the reader "You", never their own recorded name', () => {
    const offers = andMoreOffers({ shown: ALL_SHOWN, byColumn: { 0: { moreCount: 2 } } });
    expect(offers[0].text).toBe(timelineSameYearAndMoreText('You', 2));
    expect(offers[0].text).not.toContain('Nadia');
  });

  it('derives the count from the same highlight boundary when the server sent none', () => {
    const shownMoment = memory('a', '2019-02-01', [photo('a1')]);
    const offers = andMoreOffers({
      shown: ALL_SHOWN,
      byColumn: {
        1: {
          highlights: [momentHighlight(shownMoment)],
          moments: [
            shownMoment,
            memory('b', '2019-03-01', [photo('b1')]),
            memory('c', '2019-04-01', [photo('c1')]),
          ],
        },
      },
    });
    expect(offers).toHaveLength(1);
    expect(offers[0].count).toBe(2);
  });

  it('counts a trip\'s own memories as already shown when it derives the count', () => {
    const one = memory('t1', '2019-02-01', [photo('t1')]);
    const two = memory('t2', '2019-02-02', [photo('t2')]);
    const offers = andMoreOffers({
      shown: ALL_SHOWN,
      byColumn: {
        1: {
          highlights: [tripHighlight('Lisbon', '2019-02-01', [one, two])],
          moments: [one, two, memory('t3', '2019-03-01', [photo('t3')])],
        },
      },
    });
    expect(offers[0].count).toBe(1);
  });

  it('offers nothing for a person who is not shown', () => {
    const offers = andMoreOffers({ shown: [ALL_SHOWN[0]], byColumn: { 1: { moreCount: 9 } } });
    expect(offers).toEqual([]);
  });
});

describe('personFullList (FR-016)', () => {
  const moments = [
    memory('b', '2019-05-02', [photo('b1')]),
    memory('a', '2019-03-01', [photo('a1')]),
    memory('c', '2019-01-01', [photo('c1')], { datePrecision: 'year' }),
  ];
  const byColumn = { 1: { moments, highlights: [momentHighlight(moments[1])], moreCount: 2 } };

  it('is nothing at all when no full list is open', () => {
    expect(personFullList({ shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: null })).toBeNull();
    expect(personFullList({ shown: ALL_SHOWN, byColumn, year: YEAR })).toBeNull();
  });

  it('is nothing at all when the person whose list it is is no longer shown', () => {
    expect(personFullList({
      shown: [ALL_SHOWN[0]], byColumn, year: YEAR, showAllFor: { column: 1 },
    })).toBeNull();
  });

  it('lists all of that person\'s memories of the year, by month, January first', () => {
    const list = personFullList({
      shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: { column: 1 },
    });
    expect(list.column).toBe(1);
    expect(list.person).toBe(SAMI);
    expect(list.year).toBe(YEAR);
    expect(list.groups.map((group) => group.key)).toEqual([3, 5, 'sometime']);
    expect(list.groups[2].label).toBe(timelineSometimeInYearText(YEAR));
    expect(list.backText).toBe(TIMELINE_BACK_TO_HIGHLIGHTS_TEXT);
  });

  /**
   * FR-016: "That list MUST be as on a person's own year page: no reason labels and no 'Not for
   * me' there." On the own year page that list is `ShowAllList.js`, which takes `view=all`'s own
   * plain `moments` and renders each through `MomentRow` with `reason={null}` -- never the
   * `kind`/`event`/`reason` highlight wrapper, and never `TripRow`, which is the only row that
   * carries "Not for me". So the property to hold here is that this list hands on those same
   * plain moments, with no reason attached to any of them and no trip or life-event row among them.
   */
  it('hands on the plain memories the own year page\'s own full list takes, with no reasons', () => {
    const list = personFullList({
      shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: { column: 1 },
    });
    expect(list.moments).toEqual(moments);
    expect(list.moments.every((one) => one.reason === undefined)).toBe(true);
    expect(list.moments.every((one) => one.kind === undefined && one.event === undefined)).toBe(true);
  });

  it('opens at the month a count line names', () => {
    const list = personFullList({
      shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: { column: 1, month: 5 },
    });
    expect(list.startKey).toBe(5);
    expect(list.startIndex).toBe(1);
  });

  it('opens at "Sometime in <year>" when that is where the count line was', () => {
    const list = personFullList({
      shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: { column: 1, month: 'sometime' },
    });
    expect(list.startKey).toBe('sometime');
    expect(list.startIndex).toBe(2);
  });

  it('opens at the top when no month was named, or one that has nothing', () => {
    const top = personFullList({
      shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: { column: 1 },
    });
    expect(top.startKey).toBeNull();
    expect(top.startIndex).toBeNull();
    const missing = personFullList({
      shown: ALL_SHOWN, byColumn, year: YEAR, showAllFor: { column: 1, month: 9 },
    });
    expect(missing.startIndex).toBeNull();
  });

  // 041 T001: `input.year` now reads through `yearFor(person)` for this one person
  // (`showAllFor`'s own column) -- Same year's own plain-number case is every test above,
  // unchanged; these are the generalised case.
  describe('yearFor: this one person\'s own year, not one shared by all (041 T001)', () => {
    it('gives three different shown people three different years from the same yearFor', () => {
      const yearMap = { [NADIA.personId]: 2019, [SAMI.personId]: 2005, [HANA.personId]: 1960 };
      const yearFor = (person) => yearMap[person?.personId] ?? null;
      const threeColumns = { 0: byColumn[1], 1: byColumn[1], 2: byColumn[1] };

      const years = [0, 1, 2].map((column) => personFullList({
        shown: ALL_SHOWN, byColumn: threeColumns, year: yearFor, showAllFor: { column },
      }).year);

      expect(years).toEqual([2019, 2005, 1960]);
    });

    it('labels "Sometime" with that one person\'s own year, not a year shared by everybody', () => {
      const yearMap = { [SAMI.personId]: 2005 };
      const list = personFullList({
        shown: ALL_SHOWN,
        byColumn,
        year: (person) => yearMap[person?.personId] ?? null,
        showAllFor: { column: 1 },
      });
      expect(list.year).toBe(2005);
      expect(list.groups[2].label).toBe(timelineSometimeInYearText(2005));
    });

    it('is null for a person yearFor says is not known yet, exactly as the open year being absent today', () => {
      const list = personFullList({
        shown: ALL_SHOWN, byColumn, year: () => null, showAllFor: { column: 1 },
      });
      expect(list.year).toBeNull();
      expect(list.groups[2].label).toBe('');
    });
  });
});

// ---------------------------------------------------------------------------------------------
// FR-018: tapping a memory's or trip's row.
// ---------------------------------------------------------------------------------------------

describe('tapRow (FR-018)', () => {
  const marchOne = memory('mar', '2019-03-10', [photo('m1'), photo('m2')]);
  const juneOne = memory('jun', '2019-06-10', [photo('j1')]);
  const yearOnly = memory('some', '2019-01-01', [photo('s1')], { datePrecision: 'year' });
  const noPhotos = memory('quiet', '2019-04-04', []);
  const SAMI_YEAR = {
    1: { moments: [marchOne, juneOne, yearOnly, noPhotos], highlights: [] },
  };

  const rowFor = (highlight, column = 1) => ({ type: 'highlight', column, highlight });

  it('makes the row\'s first photo its owner\'s shown photo, and its owner the large one', () => {
    const result = tapRow({
      selection: { keys: { 1: null }, largeColumn: 0 },
      row: rowFor(momentHighlight(juneOne)),
      byColumn: SAMI_YEAR,
      month: null,
    });
    expect(result.selection.largeColumn).toBe(1);
    expect(result.key).toBe(result.items.find((item) => item.id === 'j1').key);
    expect(result.selection.keys[1]).toBe(result.key);
    expect(result.rowHasPhotos).toBe(true);
    expect(result.noPhotosNote).toBe('');
  });

  it('keeps all of the period\'s photos, not just the tapped row\'s', () => {
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(momentHighlight(juneOne)),
      byColumn: SAMI_YEAR,
      month: null,
    });
    expect(result.items.map((item) => item.id)).toEqual(['m1', 'm2', 'j1', 's1']);
    expect(result.month).toBeNull();
  });

  it('changes the shown month when a month is picked and the row is in another one', () => {
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(momentHighlight(juneOne)),
      byColumn: SAMI_YEAR,
      month: 3,
    });
    expect(result.month).toBe(6);
    expect(result.items.map((item) => item.id)).toEqual(['j1']);
  });

  it('leaves the picked month alone when the row is already in it', () => {
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(momentHighlight(marchOne)),
      byColumn: SAMI_YEAR,
      month: 3,
    });
    expect(result.month).toBe(3);
    expect(result.items.map((item) => item.id)).toEqual(['m1', 'm2']);
  });

  it('returns a year-only row to the whole year', () => {
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(momentHighlight(yearOnly)),
      byColumn: SAMI_YEAR,
      month: 3,
    });
    expect(result.month).toBeNull();
    expect(result.items.map((item) => item.id)).toEqual(['m1', 'm2', 'j1', 's1']);
    expect(result.key).toBe(result.items.find((item) => item.id === 's1').key);
  });

  it('makes a row with no photos its owner\'s anyway, and says there are none', () => {
    const result = tapRow({
      selection: { keys: { 1: null }, largeColumn: 0 },
      row: rowFor(momentHighlight(noPhotos)),
      byColumn: SAMI_YEAR,
      month: 4,
    });
    expect(result.selection.largeColumn).toBe(1);
    expect(result.rowHasPhotos).toBe(false);
    expect(result.noPhotosNote).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    expect(result.items).toEqual([]);
    expect(result.key).toBeNull();
  });

  it('keeps the owner\'s own earlier selection when the tapped row has no photos of its own', () => {
    const first = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(momentHighlight(marchOne)),
      byColumn: SAMI_YEAR,
      month: null,
    });
    const second = tapRow({
      selection: first.selection,
      row: rowFor(momentHighlight(noPhotos)),
      byColumn: SAMI_YEAR,
      month: null,
    });
    expect(second.rowHasPhotos).toBe(false);
    expect(second.selection.keys[1]).toBe(first.key);
    expect(second.selection.largeColumn).toBe(1);
  });

  it('takes a trip row\'s first photo from its own memories, in their stored order', () => {
    const early = memory('t-early', '2019-07-01', [video('tv'), photo('tp')]);
    const late = memory('t-late', '2019-07-05', [photo('tl')]);
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(tripHighlight('Lisbon', '2019-07-01', [early, late])),
      byColumn: { 1: { moments: [early, late], highlights: [] } },
      month: null,
    });
    expect(result.rowHasPhotos).toBe(true);
    expect(result.items[result.items.findIndex((item) => item.key === result.key)].id).toBe('tv');
  });

  it('changes the month to the one a trip starts in', () => {
    const member = memory('t-apr', '2019-04-02', [photo('t1')]);
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(tripHighlight('Lisbon', '2019-03-30', [member])),
      byColumn: { 1: { moments: [member], highlights: [] } },
      month: 6,
    });
    expect(result.month).toBe(3);
    // March holds none of that trip's own photos, so there is nothing of his to show there.
    expect(result.items).toEqual([]);
    expect(result.rowHasPhotos).toBe(true);
    expect(result.key).toBeNull();
  });

  it('says there are none for the period when a trip moves the month to an empty one', () => {
    // The two facts part company here, and this is the one case where they do: the row does have
    // photos, and the period it has just moved to holds none of them. A caller showing
    // `noPhotosNote` must have something to show, or it draws an empty large photo unexplained.
    const member = memory('t-apr', '2019-04-02', [photo('t1')]);
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(tripHighlight('Lisbon', '2019-03-30', [member])),
      byColumn: { 1: { moments: [member], highlights: [] } },
      month: 3,
    });
    expect(result.month).toBe(3);
    expect(result.items).toEqual([]);
    expect(result.rowHasPhotos).toBe(true);
    expect(result.noPhotosNote).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
  });

  it('says there are none for a life-event row, which has no photos of its own', () => {
    const result = tapRow({
      selection: EMPTY_SELECTION,
      row: rowFor(lifeEventHighlight('married', '2019-03-20')),
      byColumn: SAMI_YEAR,
      month: null,
    });
    expect(result.rowHasPhotos).toBe(false);
    expect(result.noPhotosNote).toBe(TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT);
    expect(result.selection.largeColumn).toBe(1);
  });

  it('changes nothing it was given nothing for', () => {
    const before = { keys: {}, largeColumn: 0 };
    const result = tapRow({ selection: before, row: null, byColumn: SAMI_YEAR });
    expect(result.selection).toBe(before);
    expect(result.items).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Civil dates. A stored date is a calendar day (root CLAUDE.md: "A civil date is a day, not an
// instant"), so nothing here may read a `Date`'s local fields -- under the UTC-8 this block
// installs, `new Date('2019-01-01').getMonth()` is December 2018.
// ---------------------------------------------------------------------------------------------

describe('civil dates under a negative UTC offset', () => {
  // Installed rather than asked of the environment: a `process.env.TZ` pin inside a test file is
  // inert (this file's header), and even a real ambient zone would make this block pass or fail
  // on where it is run. See `fixtures/westOfGreenwichDate.js`.
  beforeAll(() => { global.Date = WestOfGreenwichDate; });
  afterAll(() => { global.Date = RealDate; });

  it('is really running in a negative-offset zone (otherwise this block proves nothing)', () => {
    // `Date` as the code under test sees it -- not the captured real one, which is whatever the
    // machine's zone says and so could never be evidence about this block.
    expect(new Date('2019-01-01T00:00:00Z').getFullYear()).toBe(2018);
    expect(new Date('2019-01-01T00:00:00Z').getMonth()).toBe(11);
    expect(new Date('2019-01-01T00:00:00Z').getDate()).toBe(31);
    expect(new Date('2019-06-01T00:00:00Z').getTimezoneOffset()).toBeGreaterThan(0);
  });

  it('keeps a photo taken on New Year\'s Day in January', () => {
    const moments = [memory('ny', '2019-01-01', [photo('p1')])];
    expect(personMedia({ moments, month: 1 }).map((item) => item.id)).toEqual(['p1']);
    expect(personMedia({ moments, month: 12 })).toEqual([]);
  });

  it('keeps a memory of New Year\'s morning under January, time component and all', () => {
    const one = memory('ny', '2019-01-01T07:30:00Z', [photo('p1')]);
    const groups = listGroups({
      shown: ALL_SHOWN, year: YEAR, byColumn: { 1: { highlights: [momentHighlight(one)], moments: [one] } },
    });
    expect(groups.map((group) => group.key)).toEqual([1]);
  });

  it('keeps the last night of December under December', () => {
    const one = memory('nye', '2019-12-31T23:30:00Z', [photo('p1')]);
    const groups = listGroups({
      shown: ALL_SHOWN, year: YEAR, byColumn: { 1: { highlights: [momentHighlight(one)], moments: [one] } },
    });
    expect(groups.map((group) => group.key)).toEqual([12]);
  });

  /**
   * The stronger version of the same guarantee, as `periodDate.test.js`, `timelineModel.test.js`
   * and T003's own test file all make it: not "right in one zone", but "cannot be reading a zone
   * at all". The block above catches a local-field read; a `Date` that throws catches any use of
   * `Date` whatsoever, including the `toLocaleDateString` the block above cannot see.
   */
  describe('without constructing a Date at all', () => {
    beforeAll(() => {
      global.Date = function ForbiddenDate() {
        throw new Error('sameYearModel must not construct a Date -- a civil date is a day.');
      };
      global.Date.now = RealDate.now;
    });

    afterAll(() => {
      global.Date = RealDate;
    });

    it('orders, groups and places a year\'s photos with no Date in reach', () => {
      const jan = memory('jan', '2019-01-01', [photo('a')]);
      const dec = memory('dec', '2019-12-31', [photo('b')]);
      const some = memory('some', '2019-01-01', [photo('c')], { datePrecision: 'year' });
      const moments = [dec, some, jan];
      expect(personMedia({ moments }).map((item) => item.id)).toEqual(['a', 'b', 'c']);

      const groups = listGroups({
        shown: ALL_SHOWN,
        year: YEAR,
        byColumn: {
          1: {
            highlights: [momentHighlight(jan), momentHighlight(dec), momentHighlight(some)],
            moments,
          },
        },
      });
      expect(groups.map((group) => group.key)).toEqual([1, 12, 'sometime']);
    });

    it('taps a row with no Date in reach', () => {
      const jan = memory('jan', '2019-01-01', [photo('a')]);
      const result = tapRow({
        selection: EMPTY_SELECTION,
        row: { type: 'highlight', column: 1, highlight: momentHighlight(jan) },
        byColumn: { 1: { moments: [jan], highlights: [] } },
        month: 6,
      });
      expect(result.month).toBe(1);
      expect(result.items.map((item) => item.id)).toEqual(['a']);
    });
  });
});
