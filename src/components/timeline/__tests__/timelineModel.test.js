/**
 * 033 T003: the Timeline tab's own pure-logic model -- the year header line (FR-004), the
 * decade grouping "Jump to a year" will use (FR-005), the month grouping Show all will use
 * (FR-024), the highlights-to-moments bridge, and the photo-area gallery/map-pin lists built
 * from those moments.
 *
 * Modelled on the web's own `src/pages/Timeline/lifelineUtils.js` (029) and
 * `src/pages/Timeline/components/LifelineMediaPage.jsx`'s `galleryOf`/`placesOf`, read with
 * `git show origin/main:...` -- never edited, ported in semantics only, since mobile has no
 * shared module with the web to import from directly.
 */

const RealDate = global.Date;

import {
  yearHeaderLine,
  groupByDecade,
  groupByMonthWithSometime,
  momentsFromHighlights,
  galleryItemsFromMoments,
  mapPinsFromGallery,
} from '../timelineModel';

/**
 * ⚠ This file used to pin `process.env.TZ = 'America/Los_Angeles'` here, at module top. <b>That
 * does nothing</b>: jest's sandbox gives each test file a `process` whose `env` is an ordinary
 * object, so the write never reaches Node's real environment store -- and it is that store's own
 * setter which tells V8 to drop its cached zone. Measured on this repo; `jest.config.js` carries
 * the numbers, and `periodDate.test.js` and `memoryPieces.test.js` had each found it before.
 *
 * The zone is now pinned where it works, in the environment of the process that starts jest
 * (`jest.config.js`, `America/Los_Angeles` unless the environment asks for another), so this
 * file really does run west of Greenwich -- on a CI runner as much as on a developer's machine,
 * which was not true while the pin lived here.
 *
 * Nothing in this file *depends* on that: the "under a negative UTC offset" block below asserts
 * answers that are right in any zone, and the block after it removes `Date` altogether, which is
 * the real proof. The three `sameYear/__tests__/sameYearModel.*` suites, whose guard test does
 * assert the offset, install a west-of-Greenwich `Date` of their own rather than trust any zone.
 */

describe('yearHeaderLine (FR-004)', () => {
  it('names the person alone when the birth year is unknown', () => {
    expect(yearHeaderLine({ name: 'Nadia' }, 2019)).toBe('Nadia');
  });

  it('omits the age in the birth year itself', () => {
    expect(yearHeaderLine({ name: 'Nadia', birthYear: 2019 }, 2019)).toBe('Nadia');
  });

  it('shows the age once the birth year is known and this is not it', () => {
    expect(yearHeaderLine({ name: 'Nadia', birthYear: 2010 }, 2019)).toBe('Nadia · age 9');
  });

  it('appends the relationship on a relative\'s Timeline, never the viewer\'s own', () => {
    expect(yearHeaderLine(
      { name: 'Nadia', birthYear: 2010, relationship: 'Daughter', isSelf: false },
      2019,
    )).toBe('Nadia · age 9 · Daughter');

    expect(yearHeaderLine(
      { name: 'Nadia', birthYear: 2010, relationship: 'Daughter', isSelf: true },
      2019,
    )).toBe('Nadia · age 9');
  });

  it('shows the relationship even with no age (unknown birth year)', () => {
    expect(yearHeaderLine(
      { name: 'Nadia', relationship: 'Daughter', isSelf: false },
      2019,
    )).toBe('Nadia · Daughter');
  });

  it('answers empty rather than guessing with no person or no name', () => {
    expect(yearHeaderLine(null, 2019)).toBe('');
    expect(yearHeaderLine({}, 2019)).toBe('');
    expect(yearHeaderLine({ name: '' }, 2019)).toBe('');
  });

  it('tolerates a year that is not an integer', () => {
    expect(yearHeaderLine({ name: 'Nadia', birthYear: 2010 }, undefined)).toBe('Nadia');
    expect(yearHeaderLine({ name: 'Nadia', birthYear: 2010 }, null)).toBe('Nadia');
  });

  it('treats birth year 0 as unknown, never inventing an age from it', () => {
    // LifelinePersonResponse.BirthYear is a non-nullable int; the backend writes the literal 0
    // to mean "unknown" (every other reader of this field guards it with `> 0`). 0 is a distinct
    // case from birthYear being absent/undefined: Number.isInteger(0) is true, so a naive
    // `Number.isInteger(person.birthYear)` check would wrongly treat it as known and compute
    // "age 2019" for a person with no recorded birth year. PeopleRail.js's own `!person?.birthYear`
    // guard already treats 0 the same as absent -- this must match it.
    expect(yearHeaderLine({ name: 'Karim', birthYear: 0 }, 2019)).toBe('Karim');
    expect(yearHeaderLine(
      { name: 'Karim', birthYear: 0, relationship: 'Father', isSelf: false },
      2019,
    )).toBe('Karim · Father');
  });
});

describe('groupByDecade (FR-005, "Jump to a year")', () => {
  it('answers nothing for nothing', () => {
    expect(groupByDecade([])).toEqual([]);
    expect(groupByDecade(undefined)).toEqual([]);
  });

  it('buckets years into their decade, newest decade and newest year first', () => {
    const years = [
      { year: 2019 }, { year: 2011 }, { year: 2010 }, { year: 1998 }, { year: 2015 },
    ];
    expect(groupByDecade(years)).toEqual([
      { decade: 2010, rows: [{ year: 2019 }, { year: 2015 }, { year: 2011 }, { year: 2010 }] },
      { decade: 1990, rows: [{ year: 1998 }] },
    ]);
  });

  it('carries every other field on the row through untouched', () => {
    const years = [{ year: 2019, count: 4, caption: 'A trip' }];
    expect(groupByDecade(years)[0].rows[0]).toEqual({ year: 2019, count: 4, caption: 'A trip' });
  });

  it('the decade of a year ending in 0 is itself, not the decade before', () => {
    expect(groupByDecade([{ year: 2000 }])).toEqual([{ decade: 2000, rows: [{ year: 2000 }] }]);
  });
});

describe('groupByMonthWithSometime (FR-024, civil dates only)', () => {
  it('groups day- and month-precision memories by calendar month, January to December', () => {
    const memories = [
      { id: 'a', date: '2019-03-05', datePrecision: 'day' },
      { id: 'b', date: '2019-01-20', datePrecision: 'day' },
      { id: 'c', date: '2019-03-01', datePrecision: 'month' },
    ];
    const groups = groupByMonthWithSometime(memories, 2019);
    expect(groups.map((g) => g.key)).toEqual([1, 3]);
    expect(groups[0]).toEqual({ key: 1, label: 'January', items: [memories[1]] });
    expect(groups[1]).toEqual({ key: 3, label: 'March', items: [memories[0], memories[2]] });
  });

  it('collects year-precision memories under "Sometime in <year>", last', () => {
    const memories = [
      { id: 'a', date: '2019-06-01', datePrecision: 'month' },
      { id: 'b', date: '2019-01-01', datePrecision: 'year' },
    ];
    const groups = groupByMonthWithSometime(memories, 2019);
    expect(groups).toHaveLength(2);
    expect(groups[1]).toEqual({ key: 'sometime', label: 'Sometime in 2019', items: [memories[1]] });
  });

  it('defaults a missing precision to day, same as the stored-date contract', () => {
    const memories = [{ id: 'a', date: '2019-07-04' }];
    const groups = groupByMonthWithSometime(memories, 2019);
    expect(groups).toEqual([{ key: 7, label: 'July', items: memories }]);
  });

  it('drops a memory with no usable date rather than guessing which month it belongs in', () => {
    const memories = [{ id: 'a', date: null }, { id: 'b', date: 'not a date' }];
    expect(groupByMonthWithSometime(memories, 2019)).toEqual([]);
  });

  it('answers nothing for nothing', () => {
    expect(groupByMonthWithSometime([], 2019)).toEqual([]);
    expect(groupByMonthWithSometime(undefined, 2019)).toEqual([]);
  });

  /**
   * FR-024: never shifted by time zone. `new Date('2019-01-01')` is UTC midnight, which reads
   * back as 31 December 2018 anywhere west of Greenwich -- the exact defect SD-03 exists to
   * rule out. The whole file runs under `America/Los_Angeles` (UTC-8/-7, pinned by
   * `jest.config.js`; see the note above), so these two cases exercise the two ends of the year
   * under it -- and they are the right answers in any zone, so the pin cannot flatter them.
   */
  describe('under a negative UTC offset', () => {
    it('still reads 1 January as January, not December of the year before', () => {
      const memories = [{ id: 'a', date: '2019-01-01', datePrecision: 'day' }];
      const groups = groupByMonthWithSometime(memories, 2019);
      expect(groups).toEqual([{ key: 1, label: 'January', items: memories }]);
    });

    it('still groups 31 December as December, not the next day', () => {
      const memories = [{ id: 'a', date: '2019-12-31', datePrecision: 'day' }];
      const groups = groupByMonthWithSometime(memories, 2019);
      expect(groups).toEqual([{ key: 12, label: 'December', items: memories }]);
    });
  });

  /**
   * The stronger version of the same guarantee: not merely "gives the right answer in one
   * zone", but "cannot possibly be reading the zone at all" -- `periodDate.test.js` makes the
   * same move for the same reason (any zone pin is a fact about the environment and can be got
   * wrong, as the inert `process.env.TZ` pin above was for months; a `Date` that throws cannot).
   */
  describe('without constructing a Date at all', () => {
    beforeAll(() => {
      global.Date = function ForbiddenDate() {
        throw new Error('groupByMonthWithSometime must not construct a Date -- a civil date is a day.');
      };
      global.Date.now = RealDate.now;
    });

    afterAll(() => {
      global.Date = RealDate;
    });

    it('still groups correctly with no Date in reach', () => {
      const memories = [
        { id: 'a', date: '2019-03-05', datePrecision: 'day' },
        { id: 'b', date: '2019-01-01', datePrecision: 'year' },
      ];
      const groups = groupByMonthWithSometime(memories, 2019);
      expect(groups).toEqual([
        { key: 3, label: 'March', items: [memories[0]] },
        { key: 'sometime', label: 'Sometime in 2019', items: [memories[1]] },
      ]);
    });
  });
});

describe('momentsFromHighlights', () => {
  it('takes a moment highlight\'s own moment', () => {
    const moment = { id: 'm1', date: '2019-03-05' };
    expect(momentsFromHighlights([{ kind: 'moment', moment }])).toEqual([moment]);
  });

  it('takes every member of a trip highlight, in order', () => {
    const member1 = { id: 'm1' };
    const member2 = { id: 'm2' };
    const highlight = { event: { type: 'trip' }, tripMembers: [member1, member2] };
    expect(momentsFromHighlights([highlight])).toEqual([member1, member2]);
  });

  it('contributes nothing for a declared life event (neither a moment nor a trip)', () => {
    expect(momentsFromHighlights([{ kind: 'lifeEvent', event: { type: 'married' } }])).toEqual([]);
  });

  it('answers nothing for nothing', () => {
    expect(momentsFromHighlights([])).toEqual([]);
    expect(momentsFromHighlights(undefined)).toEqual([]);
  });

  it('preserves highlight order across a mix of moments and trips', () => {
    const moment = { id: 'm1' };
    const member = { id: 'm2' };
    const out = momentsFromHighlights([
      { kind: 'moment', moment },
      { event: { type: 'trip' }, tripMembers: [member] },
    ]);
    expect(out).toEqual([moment, member]);
  });
});

describe('galleryItemsFromMoments', () => {
  it('prefers a moment\'s own media over its photos', () => {
    const moment = {
      entryId: 'e1',
      date: '2019-03-05',
      media: [{ id: 'media1', url: 'u1', kind: 'photo' }],
      photos: [{ id: 'photo1', url: 'legacy' }],
    };
    const gallery = galleryItemsFromMoments([moment]);
    expect(gallery).toHaveLength(1);
    expect(gallery[0].id).toBe('media1');
  });

  it('falls back to photos when the moment has no media', () => {
    const moment = {
      entryId: 'e1',
      date: '2019-03-05',
      photos: [{ id: 'photo1', url: 'legacy' }],
    };
    const gallery = galleryItemsFromMoments([moment]);
    expect(gallery).toHaveLength(1);
    expect(gallery[0]).toMatchObject({ id: 'photo1', kind: 'photo' });
  });

  it('falls back to photos when the moment has an empty media array', () => {
    const moment = { entryId: 'e1', media: [], photos: [{ id: 'p1' }] };
    expect(galleryItemsFromMoments([moment])).toHaveLength(1);
  });

  it('keeps each gallery item\'s own location when the media item has one', () => {
    const moment = {
      entryId: 'e1',
      location: { lat: 1, lng: 1, name: 'Memory place' },
      media: [{ id: 'm1', location: { lat: 2, lng: 2, name: 'Photo place' } }],
    };
    expect(galleryItemsFromMoments([moment])[0].location).toEqual({ lat: 2, lng: 2, name: 'Photo place' });
  });

  it('falls back to the memory\'s own location when the media item has none', () => {
    const moment = {
      entryId: 'e1',
      location: { lat: 1, lng: 1, name: 'Memory place' },
      media: [{ id: 'm1' }],
    };
    expect(galleryItemsFromMoments([moment])[0].location).toEqual({ lat: 1, lng: 1, name: 'Memory place' });
  });

  it('answers null location when neither the media item nor the memory has one', () => {
    const moment = { entryId: 'e1', media: [{ id: 'm1' }] };
    expect(galleryItemsFromMoments([moment])[0].location).toBeNull();
  });

  it('carries the moment\'s date and precision onto every gallery item (FR-024 downstream)', () => {
    const moment = { entryId: 'e1', date: '2019-03-05', datePrecision: 'month', media: [{ id: 'm1' }] };
    const item = galleryItemsFromMoments([moment])[0];
    expect(item.date).toBe('2019-03-05');
    expect(item.datePrecision).toBe('month');
  });

  it('answers nothing for nothing', () => {
    expect(galleryItemsFromMoments([])).toEqual([]);
    expect(galleryItemsFromMoments(undefined)).toEqual([]);
  });

  it('combines several moments\' media in order', () => {
    const m1 = { entryId: 'e1', media: [{ id: 'a' }] };
    const m2 = { entryId: 'e2', media: [{ id: 'b' }, { id: 'c' }] };
    expect(galleryItemsFromMoments([m1, m2]).map((g) => g.id)).toEqual(['a', 'b', 'c']);
  });

  it('carries the author an authorOf callback supplies, for a gallery mixing several people\'s memories', () => {
    const moment = { entryId: 'e1', media: [{ id: 'm1' }], ownerId: 'u1' };
    const authorOf = (m) => (m.ownerId === 'u1' ? { id: 'u1', name: 'Nadia' } : null);
    const item = galleryItemsFromMoments([moment], authorOf)[0];
    expect(item.author).toEqual({ id: 'u1', name: 'Nadia' });
  });

  it('answers a null author when authorOf finds nothing, or is not given at all', () => {
    const moment = { entryId: 'e1', media: [{ id: 'm1' }], ownerId: 'unknown' };
    const authorOf = (m) => (m.ownerId === 'u1' ? { id: 'u1', name: 'Nadia' } : null);
    expect(galleryItemsFromMoments([moment], authorOf)[0].author).toBeNull();
    expect(galleryItemsFromMoments([moment])[0].author).toBeNull();
  });
});

describe('mapPinsFromGallery', () => {
  it('derives one pin per distinct coordinate', () => {
    const gallery = [
      { location: { lat: 1, lng: 1, name: 'Lisbon' } },
      { location: { lat: 1, lng: 1, name: 'Lisbon' } },
      { location: { lat: 2, lng: 2, name: 'Rome' } },
    ];
    expect(mapPinsFromGallery(gallery)).toEqual([
      { key: '1,1', lat: 1, lng: 1, name: 'Lisbon', approximate: false },
      { key: '2,2', lat: 2, lng: 2, name: 'Rome', approximate: false },
    ]);
  });

  it('skips a gallery item with no plottable location', () => {
    const gallery = [{ location: null }, { location: { name: 'Somewhere, no point' } }];
    expect(mapPinsFromGallery(gallery)).toEqual([]);
  });

  it('marks a coarsened coordinate approximate', () => {
    const gallery = [{ location: { lat: 1, lng: 1, name: 'Lisbon', isApproximate: true } }];
    expect(mapPinsFromGallery(gallery)[0].approximate).toBe(true);
  });

  it('answers nothing for nothing', () => {
    expect(mapPinsFromGallery([])).toEqual([]);
    expect(mapPinsFromGallery(undefined)).toEqual([]);
  });
});
