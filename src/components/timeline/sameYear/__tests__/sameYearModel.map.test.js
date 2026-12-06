/**
 * 036 T028: Same Year's own rules for the shared map -- FR-012, and User Story 5's Scenarios 3
 * and 4.
 *
 * <p>
 * FR-012 (binding): "Map MUST take the large photo's place and show one map of the chosen
 * people's places for the shown period. It MUST say whose each place is, keep every person
 * visible where places coincide, show a roughly known place as an area, and show no hidden
 * place. Tapping a face MUST make that person's photo from there the shown one. With no places
 * there MUST be no map to choose."
 * </p>
 *
 * <p>
 * Nothing here draws anything: {@link mapPlaces} and {@link mapHasPlaces} are pure data, and
 * `sy/SameYearMap.js` (T029) is what turns an entry into a face, a circle and a tap.
 * </p>
 *
 * <p>
 * <b>Civil dates.</b> The last two blocks hold this to the rule that a stored date is a calendar
 * day: the first installs a `Date` fixed west of Greenwich
 * (`fixtures/westOfGreenwichDate.js`) and runs the real code path under it, the second removes
 * `Date` entirely. The map's own period scoping is `mediaByColumn`'s (T004), so this file holds
 * it to the same standard rather than taking it on trust.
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
  SAME_YEAR_MAP_OFFSET_STEP,
  SameYearMapShape,
  chosenColumns,
  mapHasPlaces,
  mapPlaces,
  mediaByColumn,
  personMedia,
  selectMedia,
  selectedMedia,
  shownColumns,
} from '../sameYearModel';
import { WestOfGreenwichDate } from './fixtures/westOfGreenwichDate';

const YEAR = 2019;

const NADIA = { personId: 'p-nadia', name: 'Nadia', birthYear: 2010, isSelf: true };
const SAMI = { personId: 'p-sami', name: 'Sami', birthYear: 1980 };
const HANA = { personId: 'p-hana', name: 'Hana', birthYear: 1940, deathYear: 2019 };

/** `shownColumns`' own answer for all three chosen -- the map takes that and never the raw
 * columns, which is the whole of FR-007 and FR-017 as far as this file is concerned. */
const ALL_SHOWN = [
  { column: 0, person: NADIA },
  { column: 1, person: SAMI },
  { column: 2, person: HANA },
];

// ---------------------------------------------------------------------------------------------
// Fixtures. A `location` is `LifelineLocationResponse`-shaped: `{ name, lat, lng, isApproximate }`,
// with **nullable coordinates** -- the backend's own comment says why ("Nullable coordinates
// rather than a null location so a moment can still say where it was without being mappable"),
// and that is exactly FR-012's hidden place.
// ---------------------------------------------------------------------------------------------

/** A place the viewer may see exactly. */
const exact = (name, lat, lng) => ({ name, lat, lng, isApproximate: false });

/** A place the viewer may see only roughly -- the point was coarsened, so FR-012's area. */
const rough = (name, lat, lng) => ({ name, lat, lng, isApproximate: true });

/** A place the viewer may not see at all: a name and no point. `LifelineService` returns exactly
 * this when the author's precision resolves to nothing ("Private: the name still says where, and
 * there is no point to plot"). */
const hidden = (name) => ({ name, lat: null, lng: null, isApproximate: true });

const LISBON = exact('Lisbon', 38.7223, -9.1393);
const PORTO = exact('Porto', 41.1579, -8.6291);
const CAIRO_ROUGH = rough('Cairo', 30.0, 31.2);

const photo = (id, location) => ({ id, url: `https://e/${id}.jpg`, kind: 'photo', location });
const video = (id, location) => ({
  id, url: `https://e/${id}.mp4`, kind: 'video', durationSeconds: 12, location,
});

const memory = (entryId, date, media, extra) => ({
  entryId,
  date,
  datePrecision: 'day',
  title: entryId,
  media,
  ...extra,
});

/** `mediaByColumn`'s own answer for a `byColumn`, for the whole year or a picked month -- the map
 * is given that and nothing else, so every test here goes through T004's scoping rather than
 * hand-building gallery items. */
const mediaFor = (byColumn, month) => mediaByColumn({ shown: ALL_SHOWN, byColumn, month });

// ---------------------------------------------------------------------------------------------
// FR-012: one entry per person per place, never one merged entry.
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- the places of the shown people photos', () => {
  it('gives one entry per person per place, in column order', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('b', PORTO)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => [place.column, place.name])).toEqual([
      [0, 'Lisbon'],
      [1, 'Porto'],
    ]);
    expect(places.map((place) => place.person.name)).toEqual(['Nadia', 'Sami']);
  });

  it('gives two entries, not one, where two people share the very same place', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
      2: { moments: [memory('h1', '2019-05-01', [photo('b', LISBON)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places).toHaveLength(2);
    expect(places.map((place) => place.column)).toEqual([0, 2]);
    // The same place, said twice -- one per person, each saying whose it is (FR-012).
    expect(new Set(places.map((place) => place.placeKey)).size).toBe(1);
    expect(places.map((place) => place.person.name)).toEqual(['Nadia', 'Hana']);
    // ...and two different entries, so two different markers.
    expect(new Set(places.map((place) => place.key)).size).toBe(2);
  });

  it('gives one entry per place for one person with several photos there', () => {
    const byColumn = {
      1: {
        moments: [
          memory('s1', '2019-03-01', [photo('a', LISBON), photo('b', LISBON)]),
          memory('s2', '2019-04-01', [photo('c', PORTO)]),
          memory('s3', '2019-05-01', [photo('d', LISBON)]),
        ],
      },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => [place.name, place.count])).toEqual([
      ['Lisbon', 3],
      ['Porto', 1],
    ]);
  });

  it('keeps every coordinate exactly as it arrived, never rounded', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.lat).toBe(38.7223);
    expect(place.lng).toBe(-9.1393);
  });

  it('tells two nearby-but-different places apart', () => {
    const near = exact('Lisbon again', 38.7224, -9.1393);
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON), photo('b', near)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places).toHaveLength(2);
    expect(places.every((place) => place.offsetIndex === 0)).toBe(true);
  });

  it('answers an empty list for no input at all', () => {
    expect(mapPlaces()).toEqual([]);
    expect(mapPlaces({})).toEqual([]);
    expect(mapPlaces({ shown: ALL_SHOWN })).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-012: "keep every person visible where places coincide" -- research R10's sideways shift,
// "because a marker on iPhone is a single touch target".
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- the sideways offset where places coincide', () => {
  it('leaves a place only one person has exactly on its own point', () => {
    const byColumn = { 1: { moments: [memory('s1', '2019-03-01', [photo('a', LISBON)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.offsetIndex).toBe(0);
    expect(place.offsetCount).toBe(1);
    expect(place.offset).toEqual({ x: 0, y: 0 });
  });

  it('shifts two people at the same place apart, and keeps the pair centred on it', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('b', LISBON)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => place.offsetIndex)).toEqual([0, 1]);
    expect(places.map((place) => place.offsetCount)).toEqual([2, 2]);
    expect(places.map((place) => place.offset.x)).toEqual([
      -SAME_YEAR_MAP_OFFSET_STEP / 2,
      SAME_YEAR_MAP_OFFSET_STEP / 2,
    ]);
    // No vertical shift: "sideways" is what FR-012 and research R10 ask for.
    expect(places.every((place) => place.offset.y === 0)).toBe(true);
    // The shifts cancel, so the group still sits on the real coordinate.
    expect(places.reduce((total, place) => total + place.offset.x, 0)).toBe(0);
  });

  it('shifts three people at the same place apart, one step each', () => {
    const one = (entryId, date) => memory(entryId, date, [photo(entryId, LISBON)]);
    const byColumn = {
      0: { moments: [one('n1', '2019-03-01')] },
      1: { moments: [one('s1', '2019-04-01')] },
      2: { moments: [one('h1', '2019-05-01')] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => place.offset.x)).toEqual([
      -SAME_YEAR_MAP_OFFSET_STEP,
      0,
      SAME_YEAR_MAP_OFFSET_STEP,
    ]);
    expect(new Set(places.map((place) => place.offset.x)).size).toBe(3);
  });

  it('offsets each coinciding place on its own, not the whole map', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON), photo('b', PORTO)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('c', PORTO)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    const lisbon = places.filter((place) => place.name === 'Lisbon');
    const porto = places.filter((place) => place.name === 'Porto');

    expect(lisbon.map((place) => place.offset.x)).toEqual([0]);
    expect(porto.map((place) => place.offset.x)).toEqual([
      -SAME_YEAR_MAP_OFFSET_STEP / 2,
      SAME_YEAR_MAP_OFFSET_STEP / 2,
    ]);
  });

  it('shifts in screen points, so the shift is the same whatever the zoom', () => {
    // The offset is deliberately not a coordinate shift: the entry's own lat/lng is untouched, so
    // no marker is ever drawn at a point the data does not claim.
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('b', LISBON)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.every((place) => place.lat === LISBON.lat && place.lng === LISBON.lng))
      .toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-012 and User Story 5 Scenario 3: "a place the viewer may only see roughly ... is an area".
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- a roughly known place is an area', () => {
  it('marks a coarsened place as an area and an exact one as a pin', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('b', CAIRO_ROUGH)])] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => [place.name, place.approximate, place.shape])).toEqual([
      ['Lisbon', false, SameYearMapShape.PIN],
      ['Cairo', true, SameYearMapShape.AREA],
    ]);
  });

  it('still says whose a rough place is', () => {
    const byColumn = { 2: { moments: [memory('h1', '2019-03-01', [photo('a', CAIRO_ROUGH)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.shape).toBe(SameYearMapShape.AREA);
    expect(place.person.name).toBe('Hana');
    expect(place.column).toBe(2);
  });

  it('reads a missing isApproximate as exact, the same way `mapPinsFromGallery` does', () => {
    const noFlag = { name: 'Lisbon', lat: 38.7223, lng: -9.1393 };
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', noFlag)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.approximate).toBe(false);
    expect(place.shape).toBe(SameYearMapShape.PIN);
  });

  it('carries no radius of its own -- the contract sends no precision in metres', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', CAIRO_ROUGH)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.radiusMeters).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------
// FR-012: "show no hidden place", and nothing without a location at all.
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- nothing without a place to plot', () => {
  it('contributes nothing for a photo with no location at all', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', null)])] } };

    expect(mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) })).toEqual([]);
  });

  it('contributes nothing for a hidden place -- a name with no point', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', hidden('Home'))])] } };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places).toEqual([]);
    // Not an entry with null coordinates, and not an entry named "Home" either.
    expect(places.some((place) => place.name === 'Home')).toBe(false);
  });

  it('keeps the places that can be plotted beside the ones that cannot', () => {
    const byColumn = {
      0: {
        moments: [
          memory('n1', '2019-03-01', [photo('a', hidden('Home')), photo('b', LISBON)]),
          memory('n2', '2019-04-01', [photo('c', null)]),
        ],
      },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => place.name)).toEqual(['Lisbon']);
    expect(places[0].count).toBe(1);
  });

  it('falls back to a memory place where a photo has none (galleryItemsFromMoments)', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', null)], { location: LISBON })] },
    };

    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => place.name)).toEqual(['Lisbon']);
  });

  it('names a place with no name at all as an empty string, not undefined', () => {
    const unnamed = { lat: 1.5, lng: 2.5, isApproximate: false };
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', unnamed)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.name).toBe('');
    expect(place.lat).toBe(1.5);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-012: "Tapping a face MUST make that person's photo from there the shown one."
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- the photo a tapped face shows', () => {
  it('names that person own first photo from there, in FR-009 order', () => {
    const byColumn = {
      1: {
        moments: [
          memory('s2', '2019-05-01', [photo('later', LISBON)]),
          memory('s1', '2019-03-01', [photo('first', LISBON)]),
        ],
      },
    };
    const media = mediaFor(byColumn);
    const [place] = mapPlaces({ shown: ALL_SHOWN, media });

    // `personMedia` orders March before May, so "that person's photo from there" is March's.
    expect(media[1].map((item) => item.id)).toEqual(['first', 'later']);
    expect(place.item.id).toBe('first');
    expect(place.mediaKey).toBe(media[1][0].key);
    expect(place.mediaKeys).toEqual(media[1].map((item) => item.key));
  });

  it('hands a key `selectMedia` and `selectedMedia` already understand', () => {
    const byColumn = {
      1: {
        moments: [
          memory('s1', '2019-03-01', [photo('a', PORTO)]),
          memory('s2', '2019-04-01', [photo('b', LISBON)]),
        ],
      },
    };
    const media = mediaFor(byColumn);
    const places = mapPlaces({ shown: ALL_SHOWN, media });
    const lisbon = places.find((place) => place.name === 'Lisbon');

    const selection = selectMedia({ keys: {}, largeColumn: 0 }, lisbon.column, lisbon.mediaKey);

    expect(selection.largeColumn).toBe(1);
    expect(selectedMedia(selection, 1, media[1]).item.id).toBe('b');
  });

  it('names only that person own photos, never another person at the same place', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('nadia-lisbon', LISBON)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('sami-lisbon', LISBON)])] },
    };
    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(places.map((place) => place.item.id)).toEqual(['nadia-lisbon', 'sami-lisbon']);
    expect(places.map((place) => place.count)).toEqual([1, 1]);
  });

  it('plots a video place as readily as a photo one', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [video('v', LISBON)])] } };
    const [place] = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) });

    expect(place.item.kind).toBe('video');
  });
});

// ---------------------------------------------------------------------------------------------
// FR-007 and FR-017: the shown people, and only them.
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- whose places are on it', () => {
  const byColumn = {
    0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] },
    1: { moments: [memory('s1', '2019-04-01', [photo('b', PORTO)])] },
  };

  it('is limited to the one person shown alone (FR-017)', () => {
    const columns = [NADIA, SAMI, HANA];
    const chosen = [true, true, true];
    const shown = shownColumns(columns, chosen, 1);

    // The rows do not collapse -- T027's `chosenColumns` still has all three, and the media map
    // the page builds therefore covers all three. The map must still show the one person's places.
    const rows = chosenColumns(columns, chosen, 1);
    expect(rows).toHaveLength(3);
    const media = mediaByColumn({ shown: rows, byColumn, month: null });

    const places = mapPlaces({ shown, media });

    expect(places.map((place) => place.name)).toEqual(['Porto']);
    expect(places.map((place) => place.column)).toEqual([1]);
  });

  it('shows the chosen people own places when nobody is shown alone', () => {
    const columns = [NADIA, SAMI, HANA];
    const shown = shownColumns(columns, [true, false, false], null);
    const media = mediaByColumn({ shown, byColumn, month: null });

    expect(mapPlaces({ shown, media }).map((place) => place.name)).toEqual(['Lisbon']);
  });

  it('ignores a media entry for a column nobody is shown in', () => {
    const shown = [{ column: 0, person: NADIA }];
    const places = mapPlaces({ shown, media: mediaFor(byColumn) });

    expect(places.map((place) => place.column)).toEqual([0]);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-012: "With no places there MUST be no map to choose", and US5 Scenario 4.
// ---------------------------------------------------------------------------------------------

describe('mapHasPlaces -- whether there is a map to choose at all', () => {
  it('is false for a period with no place anywhere', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', null)])] },
      1: { moments: [memory('s1', '2019-04-01', [photo('b', hidden('Home'))])] },
    };

    expect(mapHasPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) })).toBe(false);
  });

  it('is false for nobody shown, and for nothing read yet', () => {
    expect(mapHasPlaces()).toBe(false);
    expect(mapHasPlaces({ shown: [], media: {} })).toBe(false);
    expect(mapHasPlaces({ shown: ALL_SHOWN, media: {} })).toBe(false);
  });

  it('is true as soon as one place can be plotted', () => {
    const byColumn = {
      0: { moments: [memory('n1', '2019-03-01', [photo('a', null)])] },
      2: { moments: [memory('h1', '2019-05-01', [photo('b', CAIRO_ROUGH)])] },
    };

    expect(mapHasPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn) })).toBe(true);
  });

  it('agrees with `mapPlaces` exactly, so the offer and the map cannot disagree', () => {
    const cases = [
      {},
      { 0: { moments: [memory('n1', '2019-03-01', [photo('a', null)])] } },
      { 1: { moments: [memory('s1', '2019-04-01', [photo('b', LISBON)])] } },
    ];

    for (const byColumn of cases) {
      const input = { shown: ALL_SHOWN, media: mediaFor(byColumn) };
      expect(mapHasPlaces(input)).toBe(mapPlaces(input).length > 0);
    }
  });

  it('answers false for a shown period that holds no photos, with places in another month', () => {
    const byColumn = { 0: { moments: [memory('n1', '2019-03-01', [photo('a', LISBON)])] } };

    expect(mapHasPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, 3) })).toBe(true);
    expect(mapHasPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, 6) })).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// FR-012's "for the shown period" -- T004's own scoping, reused rather than repeated.
// ---------------------------------------------------------------------------------------------

describe('mapPlaces -- the shown period', () => {
  const byColumn = {
    0: {
      moments: [
        memory('march', '2019-03-14', [photo('a', LISBON)]),
        memory('june', '2019-06-02', [photo('b', PORTO)]),
        memory('sometime', '2019-01-01', [photo('c', CAIRO_ROUGH)], { datePrecision: 'year' }),
      ],
    },
  };

  it('shows every place of the whole year, year-only memories included', () => {
    const places = mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, null) });

    expect(places.map((place) => place.name)).toEqual(['Lisbon', 'Porto', 'Cairo']);
  });

  it('shows only the picked month places, and no year-only place in it (FR-015)', () => {
    expect(mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, 3) })
      .map((place) => place.name)).toEqual(['Lisbon']);
    expect(mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, 6) })
      .map((place) => place.name)).toEqual(['Porto']);
    expect(mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, 1) })).toEqual([]);
  });

  it('scopes the period itself when given `byColumn` and a month instead of a media map', () => {
    // The same answer either way, because it is the very same `mediaByColumn` underneath -- the
    // map does not hold a second idea of what "the shown period" means.
    for (const month of [null, 1, 3, 6]) {
      expect(mapPlaces({ shown: ALL_SHOWN, byColumn, month }))
        .toEqual(mapPlaces({ shown: ALL_SHOWN, media: mediaFor(byColumn, month) }));
    }
  });

  it('prefers a media map it was given over `byColumn`, so the page builds it once', () => {
    const places = mapPlaces({
      shown: ALL_SHOWN,
      media: mediaFor(byColumn, 3),
      byColumn,
      month: null,
    });

    expect(places.map((place) => place.name)).toEqual(['Lisbon']);
  });
});

// ---------------------------------------------------------------------------------------------
// Civil dates. A stored date is a calendar day (root CLAUDE.md: "A civil date is a day, not an
// instant"), so nothing the map reaches may read a `Date`'s local fields -- under the UTC-8 this
// block installs, `new Date('2019-01-01').getMonth()` is December 2018.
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

  it('keeps a place photographed on New Year Day on the January map', () => {
    const byColumn = { 0: { moments: [memory('ny', '2019-01-01', [photo('a', LISBON)])] } };

    expect(mapPlaces({ shown: ALL_SHOWN, byColumn, month: 1 }).map((place) => place.name))
      .toEqual(['Lisbon']);
    expect(mapPlaces({ shown: ALL_SHOWN, byColumn, month: 12 })).toEqual([]);
  });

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

    it('builds the map places, the offsets and the offer with no Date in reach', () => {
      const byColumn = {
        0: { moments: [memory('n1', '2019-12-31', [photo('a', LISBON)])] },
        1: { moments: [memory('s1', '2019-01-01', [photo('b', LISBON)])] },
      };

      const places = mapPlaces({ shown: ALL_SHOWN, byColumn, month: null });
      expect(places.map((place) => place.offset.x)).toEqual([
        -SAME_YEAR_MAP_OFFSET_STEP / 2,
        SAME_YEAR_MAP_OFFSET_STEP / 2,
      ]);
      expect(mapHasPlaces({ shown: ALL_SHOWN, byColumn, month: 12 })).toBe(true);
      expect(mapHasPlaces({ shown: ALL_SHOWN, byColumn, month: 6 })).toBe(false);
      expect(personMedia({ moments: byColumn[0].moments, month: 12 })).toHaveLength(1);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// The one constant T029 draws with.
// ---------------------------------------------------------------------------------------------

describe('the offset step', () => {
  it('is a whole number of screen points, big enough to separate two faces', () => {
    expect(Number.isInteger(SAME_YEAR_MAP_OFFSET_STEP)).toBe(true);
    expect(SAME_YEAR_MAP_OFFSET_STEP).toBeGreaterThanOrEqual(24);
  });

  it('names its two shapes once, for T029 to switch on', () => {
    expect(SameYearMapShape).toEqual({ PIN: 'pin', AREA: 'area' });
    expect(Object.isFrozen(SameYearMapShape)).toBe(true);
  });
});
