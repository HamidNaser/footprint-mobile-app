/**
 * 036 T003: Same year's own presence and gap rules -- `data-model.md`'s "Shown people",
 * "Has something" and "Gap wording, in this order", plus the listed years and the ‹ › steps
 * between them (FR-003, FR-004, FR-005, FR-024, FR-026, FR-027, SC-004).
 *
 * <p>
 * The people are the spec's own invented family: Nadia the reader (born 2010), her father Sami
 * (born 1980) and her grandmother Hana (born 1940, died 2019).
 * </p>
 *
 * <p>
 * <b>Civil dates.</b> The last two describe blocks hold this module to the rule that a stored
 * date is a calendar day. The first of them installs a `Date` fixed west of Greenwich
 * (`fixtures/westOfGreenwichDate.js`) and exercises the real code path under it; the second goes
 * further and removes `Date` entirely, the stronger property `periodDate.test.js` asserts.
 * </p>
 *
 * <p>
 * ⚠ This file used to ask for the zone with `process.env.TZ = 'America/Los_Angeles'` at module
 * top. <b>That does nothing</b> -- jest's sandboxed `process.env` never reaches the environment
 * store whose setter drops V8's cached zone, so the pin was inert on every platform and the
 * block's own guard passed only because this laptop sits in `America/Chicago` anyway. It failed
 * on CI's UTC runner, which is how it was found. The suite's zone is now pinned for real, in the
 * environment, by `jest.config.js`; the block's premise no longer depends on it either way.
 * </p>
 */

const RealDate = global.Date;

import {
  SameYearStatus,
  SameYearGapKind,
  shownColumns,
  shownPeople,
  chosenColumns,
  initialChosen,
  normalizeChosen,
  isLastChosenPerson,
  toggleChosen,
  yearHasSomething,
  monthHasSomething,
  listedYears,
  previousYearWithSomething,
  nextYearWithSomething,
  shouldSayNothingYet,
  combineStatus,
  gapWording,
} from '../sameYearModel';

/**
 * `useTimelineData.js` is imported for one assertion only -- that its `TimelineLoadStatus` and
 * this module's `SameYearStatus` are the same three words. Importing it reaches `LifelineApi` ->
 * `ApiClient` -> AsyncStorage, which cannot load under jest, so the API module is stubbed the
 * same way `useTimelineData.test.js` stubs it. Nothing here calls it.
 */
jest.mock('../../../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(),
  getLifelineYear: jest.fn(),
}));

import { TimelineLoadStatus } from '../../useTimelineData';
import {
  timelineNothingSavedText,
  timelineDiedInYearText,
  TIMELINE_NOT_BORN_YET_TEXT,
  TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_SAME_YEAR_LOADING_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
} from '../../timelineWording';
import { WestOfGreenwichDate } from './fixtures/westOfGreenwichDate';

const NADIA = { personId: 'p-nadia', name: 'Nadia', birthYear: 2010, isSelf: true };
const SAMI = { personId: 'p-sami', name: 'Sami', birthYear: 1980 };
const HANA = { personId: 'p-hana', name: 'Hana', birthYear: 1940, deathYear: 2019 };
const THREE = [NADIA, SAMI, HANA];

// ---------------------------------------------------------------------------------------------
// The two status vocabularies must be one vocabulary.
// ---------------------------------------------------------------------------------------------

describe('SameYearStatus', () => {
  it('is exactly the data layer\'s own loading/ready/failed', () => {
    expect(SameYearStatus).toEqual(TimelineLoadStatus);
  });
});

// ---------------------------------------------------------------------------------------------
// Shown people: `only` if set, otherwise the chosen columns that have a person (data-model.md).
// ---------------------------------------------------------------------------------------------

describe('shownColumns / shownPeople', () => {
  it('shows every chosen column that has a person, in column order', () => {
    expect(shownColumns(THREE, [true, true, true], null)).toEqual([
      { column: 0, person: NADIA },
      { column: 1, person: SAMI },
      { column: 2, person: HANA },
    ]);
    expect(shownPeople(THREE, [true, true, true], null)).toEqual([NADIA, SAMI, HANA]);
  });

  it('leaves out a column that is not chosen, without moving the others', () => {
    expect(shownColumns(THREE, [true, false, true], null)).toEqual([
      { column: 0, person: NADIA },
      { column: 2, person: HANA },
    ]);
  });

  it('leaves out a column that has no person at all (fewer than three in the line)', () => {
    const twoOfThree = [NADIA, SAMI, null];
    expect(shownPeople(twoOfThree, [true, true, true], null)).toEqual([NADIA, SAMI]);
  });

  it('shows only that one person when `only` is set, chosen or not', () => {
    expect(shownPeople(THREE, [true, true, true], 2)).toEqual([HANA]);
    expect(shownColumns(THREE, [true, false, false], 1)).toEqual([{ column: 1, person: SAMI }]);
  });

  it('ignores `only` pointing at a column with no person rather than showing nobody', () => {
    const twoOfThree = [NADIA, SAMI, null];
    expect(shownPeople(twoOfThree, [true, true, true], 2)).toEqual([NADIA, SAMI]);
  });

  it('falls back to everyone who is there when nothing is chosen (FR-003)', () => {
    expect(shownPeople(THREE, [false, false, false], null)).toEqual([NADIA, SAMI, HANA]);
    expect(shownPeople(THREE, null, null)).toEqual([NADIA, SAMI, HANA]);
  });

  it('says nobody when there is nobody', () => {
    expect(shownPeople([], [], null)).toEqual([]);
    expect(shownPeople(null, null, null)).toEqual([]);
    expect(shownPeople([null, null, null], [true, true, true], null)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// 036 T027 (FR-017): the *other* reading of `only`. The list, the photos and the map collapse to
// the one person ({@link shownColumns} above); the photo rows do not -- "the other rows MUST be
// dimmed", and a dimmed row is still a drawn row.
// ---------------------------------------------------------------------------------------------

describe('chosenColumns (FR-017: the photo rows are drawn from chosen, never collapsed)', () => {
  const ALL = [
    { column: 0, person: NADIA },
    { column: 1, person: SAMI },
    { column: 2, person: HANA },
  ];

  it('answers the same chosen people whoever is shown alone -- a property, not an example', () => {
    expect(chosenColumns(THREE, [true, true, true], null)).toEqual(ALL);
    for (const only of [0, 1, 2]) {
      expect(chosenColumns(THREE, [true, true, true], only)).toEqual(ALL);
    }
  });

  it('is exactly `shownColumns` while nobody is shown alone', () => {
    for (const chosen of [[true, true, true], [true, false, true], [false, false, true]]) {
      expect(chosenColumns(THREE, chosen, null)).toEqual(shownColumns(THREE, chosen, null));
    }
  });

  it('leaves out a column that is not chosen, shown alone or not (FR-007)', () => {
    expect(chosenColumns(THREE, [true, false, true], 2)).toEqual([
      { column: 0, person: NADIA },
      { column: 2, person: HANA },
    ]);
  });

  it('still draws the person shown alone if they are somehow not chosen, in their own column', () => {
    // An impossible state through the taps that exist (only a chosen person has a card or a face
    // to tap), refused here rather than left to produce rows with no undimmed one among them.
    expect(chosenColumns(THREE, [true, false, false], 1)).toEqual([
      { column: 0, person: NADIA },
      { column: 1, person: SAMI },
    ]);
  });

  it('ignores an `only` naming a column with nobody in it', () => {
    const twoOfThree = [NADIA, SAMI, null];
    expect(chosenColumns(twoOfThree, [true, true, true], 2)).toEqual([
      { column: 0, person: NADIA },
      { column: 1, person: SAMI },
    ]);
  });

  it('falls back to everyone who is there when nothing is chosen (FR-003)', () => {
    expect(chosenColumns(THREE, [false, false, false], 1)).toEqual(ALL);
    expect(chosenColumns(THREE, null, 1)).toEqual(ALL);
  });

  it('says nobody when there is nobody', () => {
    expect(chosenColumns([], [], null)).toEqual([]);
    expect(chosenColumns(null, null, 0)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Choosing (FR-003): all chosen at first; the last chosen person stays chosen; none chosen
// means all chosen again.
// ---------------------------------------------------------------------------------------------

describe('initialChosen (FR-003: all chosen at first)', () => {
  it('chooses every column, including one with nobody in it yet', () => {
    expect(initialChosen(THREE)).toEqual([true, true, true]);
    expect(initialChosen([NADIA, null, null])).toEqual([true, true, true]);
    expect(initialChosen([])).toEqual([]);
    expect(initialChosen(null)).toEqual([]);
  });
});

describe('normalizeChosen (FR-003, research R3)', () => {
  it('keeps each column\'s own state when at least one person is chosen', () => {
    expect(normalizeChosen([true, false, true], THREE)).toEqual([true, false, true]);
  });

  it('chooses everyone again when no column with a person is chosen', () => {
    expect(normalizeChosen([false, false, false], THREE)).toEqual([true, true, true]);
  });

  it('chooses everyone again when the only chosen columns have nobody in them', () => {
    expect(normalizeChosen([false, true, true], [NADIA, null, null])).toEqual([true, true, true]);
  });

  it('matches the number of columns, treating a column it has never seen as chosen', () => {
    expect(normalizeChosen([false, true], THREE)).toEqual([false, true, true]);
    expect(normalizeChosen([true, true, true, true], [NADIA, SAMI])).toEqual([true, true]);
  });

  it('coerces anything that is not `true` to not chosen', () => {
    expect(normalizeChosen([1, 'yes', true], THREE)).toEqual([false, false, true]);
  });

  it('returns the very same array when nothing needed changing, so a caller\'s effect settles', () => {
    const chosen = [true, false, true];
    expect(normalizeChosen(chosen, THREE)).toBe(chosen);
  });
});

describe('isLastChosenPerson (FR-003: the note saying at least one stays selected)', () => {
  it('is true for the one chosen person left', () => {
    expect(isLastChosenPerson([false, true, false], THREE, 1)).toBe(true);
  });

  it('is false while somebody else is chosen too', () => {
    expect(isLastChosenPerson([true, true, false], THREE, 1)).toBe(false);
  });

  it('is false for a column that is not chosen, and for one with no person', () => {
    expect(isLastChosenPerson([false, true, false], THREE, 0)).toBe(false);
    expect(isLastChosenPerson([true, true, true], [NADIA, null, null], 1)).toBe(false);
  });

  it('ignores chosen columns that have nobody in them', () => {
    expect(isLastChosenPerson([true, true, true], [NADIA, null, null], 0)).toBe(true);
  });
});

describe('toggleChosen (FR-003)', () => {
  it('leaves a person out', () => {
    expect(toggleChosen([true, true, true], THREE, 1)).toEqual([true, false, true]);
  });

  it('brings a person back', () => {
    expect(toggleChosen([true, false, true], THREE, 1)).toEqual([true, true, true]);
  });

  it('reaches one, two or three chosen', () => {
    let chosen = initialChosen(THREE);
    chosen = toggleChosen(chosen, THREE, 2);
    expect(shownPeople(THREE, chosen, null)).toEqual([NADIA, SAMI]);
    chosen = toggleChosen(chosen, THREE, 0);
    expect(shownPeople(THREE, chosen, null)).toEqual([SAMI]);
    chosen = toggleChosen(chosen, THREE, 2);
    expect(shownPeople(THREE, chosen, null)).toEqual([SAMI, HANA]);
  });

  it('refuses to leave out the last chosen person, keeping the array itself unchanged', () => {
    const chosen = [false, true, false];
    expect(toggleChosen(chosen, THREE, 1)).toBe(chosen);
    expect(shownPeople(THREE, toggleChosen(chosen, THREE, 1), null)).toEqual([SAMI]);
  });

  it('does nothing for a column with no person, or no column at all', () => {
    const columns = [NADIA, null, null];
    const chosen = [true, true, true];
    expect(toggleChosen(chosen, columns, 1)).toBe(chosen);
    expect(toggleChosen(chosen, THREE, 7)).toBe(chosen);
    expect(toggleChosen(chosen, THREE, null)).toBe(chosen);
  });

  it('taps against what is on screen when handed a state with nobody chosen', () => {
    // `normalizeChosen` shows all three for this state, so the face tapped is on screen and the
    // tap must leave that one out -- not write the same three back and look like a dead tap.
    expect(toggleChosen([false, false, false], THREE, 0)).toEqual([false, true, true]);
  });
});

// ---------------------------------------------------------------------------------------------
// The three choosing functions must answer the same question. A state shorter than the columns
// is the case that caught them disagreeing: `normalizeChosen` counts a column it has never seen
// as chosen, so reading the raw array instead made `isLastChosenPerson` report a lone chosen
// person who was not alone -- putting the "At least one person stays selected." note beside a
// face whose tap was then refused, which on screen is a face that does nothing when tapped.
// ---------------------------------------------------------------------------------------------

describe('choosing: all three functions agree about what is chosen', () => {
  it('counts a column none of them has ever seen as chosen (a window that gained a column)', () => {
    const short = [true];
    expect(normalizeChosen(short, THREE)).toEqual([true, true, true]);

    expect(isLastChosenPerson(short, THREE, 0)).toBe(false);
    expect(isLastChosenPerson(short, THREE, 1)).toBe(false);
    expect(isLastChosenPerson(short, THREE, 2)).toBe(false);

    expect(toggleChosen(short, THREE, 0)).toEqual([false, true, true]);
    expect(toggleChosen(short, THREE, 1)).toEqual([true, false, true]);
    expect(toggleChosen(short, THREE, 2)).toEqual([true, true, false]);
    expect(shownPeople(THREE, toggleChosen(short, THREE, 1), null)).toEqual([NADIA, HANA]);
  });

  it('is the last chosen person on a short state only when they really are the only one', () => {
    const columns = [NADIA, null, null];
    const short = [true];
    expect(normalizeChosen(short, columns)).toEqual([true, true, true]);
    expect(isLastChosenPerson(short, columns, 0)).toBe(true);
    expect(toggleChosen(short, columns, 0)).toBe(short);
  });

  it('drops the columns that are gone when the state is longer than the line', () => {
    const long = [true, true, true];
    const columns = [NADIA, SAMI];
    expect(normalizeChosen(long, columns)).toEqual([true, true]);
    expect(isLastChosenPerson(long, columns, 0)).toBe(false);
    expect(toggleChosen(long, columns, 0)).toEqual([false, true]);
  });

  it('agrees about a state with nobody chosen: everyone is, so no one face is the last', () => {
    const none = [false, false, false];
    expect(normalizeChosen(none, THREE)).toEqual([true, true, true]);
    expect(isLastChosenPerson(none, THREE, 0)).toBe(false);
    expect(toggleChosen(none, THREE, 0)).toEqual([false, true, true]);
  });
});

// ---------------------------------------------------------------------------------------------
// Has something (data-model.md): a visible memory or a life event dated in the period.
// ---------------------------------------------------------------------------------------------

describe('yearHasSomething (data-model.md "Has something")', () => {
  it('is true for a year with memories', () => {
    expect(yearHasSomething({ year: 2019, momentCount: 3 })).toBe(true);
  });

  it('is true for a year with a life event and no memories at all', () => {
    expect(yearHasSomething({
      year: 1980,
      momentCount: 0,
      milestones: [{ type: 'married', date: '1980-06-14', precision: 'day', title: 'Married' }],
    })).toBe(true);
  });

  it('is true for a birth year, whose life event is "Born"', () => {
    expect(yearHasSomething({
      year: 2010,
      momentCount: 0,
      isBirthYear: true,
      milestones: [{ type: 'born', date: '2010-01-01', precision: 'year', title: 'Born' }],
    })).toBe(true);
  });

  it('is false for a year with nothing in it', () => {
    expect(yearHasSomething({ year: 1999, momentCount: 0 })).toBe(false);
    expect(yearHasSomething({ year: 1999, momentCount: 0, milestones: [] })).toBe(false);
    expect(yearHasSomething({ year: 1999, momentCount: 0, milestones: null })).toBe(false);
    expect(yearHasSomething(null)).toBe(false);
  });

  it('ignores a life event the row carries that is dated in another year', () => {
    expect(yearHasSomething({
      year: 2019,
      momentCount: 0,
      milestones: [{ type: 'married', date: '2018-06-14', precision: 'day' }],
    })).toBe(false);
  });

  it('keeps a life event whose date cannot be read, since the row it came in names the year', () => {
    expect(yearHasSomething({
      year: 2019,
      momentCount: 0,
      milestones: [{ type: 'married', date: null }],
    })).toBe(true);
  });
});

describe('monthHasSomething (data-model.md "Has something", FR-021)', () => {
  const row2019 = {
    year: 2019,
    momentCount: 4,
    monthCounts: [0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2],
  };

  it('is true for a month the overview counts memories in', () => {
    expect(monthHasSomething(row2019, 3)).toBe(true);
    expect(monthHasSomething(row2019, 12)).toBe(true);
  });

  it('is false for a month the overview counts nothing in', () => {
    expect(monthHasSomething(row2019, 1)).toBe(false);
    expect(monthHasSomething(row2019, 7)).toBe(false);
  });

  it('is true for a month holding only a life event (edge case: "a life event is something")', () => {
    const row = {
      year: 1980,
      momentCount: 0,
      monthCounts: new Array(12).fill(0),
      milestones: [{ type: 'married', date: '1980-06-14', precision: 'day' }],
    };
    expect(monthHasSomething(row, 6)).toBe(true);
    expect(monthHasSomething(row, 5)).toBe(false);
  });

  it('does not put a year-precision life event into January', () => {
    const row = {
      year: 2010,
      momentCount: 0,
      monthCounts: new Array(12).fill(0),
      milestones: [{ type: 'born', date: '2010-01-01', precision: 'year', title: 'Born' }],
    };
    expect(monthHasSomething(row, 1)).toBe(false);
  });

  it('reads the year\'s own memories when it has been fetched, counts or not', () => {
    const memories = [
      { entryId: 'a', date: '2019-07-04', datePrecision: 'day' },
      { entryId: 'b', date: '2019-01-01', datePrecision: 'year' },
    ];
    expect(monthHasSomething({ year: 2019, momentCount: 2 }, 7, memories)).toBe(true);
    expect(monthHasSomething({ year: 2019, momentCount: 2 }, 8, memories)).toBe(false);
    // The year-precision memory belongs to "Sometime in 2019", not to January.
    expect(monthHasSomething({ year: 2019, momentCount: 2 }, 1, memories)).toBe(false);
  });

  it('treats a memory with no precision as the stored day', () => {
    const memories = [{ entryId: 'a', date: '2019-07-04' }];
    expect(monthHasSomething({ year: 2019 }, 7, memories)).toBe(true);
  });

  it('ignores a memory of another year', () => {
    const memories = [{ entryId: 'a', date: '2018-07-04', datePrecision: 'day' }];
    expect(monthHasSomething({ year: 2019 }, 7, memories)).toBe(false);
  });

  it('is false, never true, for a month of a year nothing is known about yet', () => {
    expect(monthHasSomething({ year: 2019, momentCount: 4 }, 3)).toBe(false);
    expect(monthHasSomething(null, 3)).toBe(false);
  });

  it('says no for a month that is not one', () => {
    expect(monthHasSomething(row2019, 0)).toBe(false);
    expect(monthHasSomething(row2019, 13)).toBe(false);
    expect(monthHasSomething(row2019, null)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// The listed years and the ‹ › steps between them (FR-004, FR-005, FR-024).
// ---------------------------------------------------------------------------------------------

const readyRead = (years) => ({ status: SameYearStatus.READY, years });

describe('listedYears (FR-004: newest first)', () => {
  it('lists every year a shown person has something in, newest first, once each', () => {
    const reads = [
      readyRead([{ year: 2019, momentCount: 2 }, { year: 2015, momentCount: 1 }]),
      readyRead([{ year: 2019, momentCount: 5 }, { year: 1998, momentCount: 1 }]),
    ];
    expect(listedYears(reads)).toEqual([2019, 2015, 1998]);
  });

  it('leaves out a year in which nobody shown has anything', () => {
    expect(listedYears([readyRead([
      { year: 2019, momentCount: 2 },
      { year: 2018, momentCount: 0 },
    ])])).toEqual([2019]);
  });

  it('lists a year after a person\'s death when they have something dated in it (FR-005)', () => {
    expect(listedYears([readyRead([{ year: 2022, momentCount: 1 }])])).toEqual([2022]);
  });

  it('lists nothing from a person who is still loading or has failed (FR-027)', () => {
    const years = [{ year: 2019, momentCount: 2 }];
    expect(listedYears([{ status: SameYearStatus.LOADING, years }])).toEqual([]);
    expect(listedYears([{ status: SameYearStatus.FAILED, years }])).toEqual([]);
  });

  it('reads a read that carries its overview whole, as well as one carrying the rows', () => {
    expect(listedYears([
      { status: SameYearStatus.READY, overview: { years: [{ year: 2019, momentCount: 1 }] } },
    ])).toEqual([2019]);
  });

  it('says nothing for nothing', () => {
    expect(listedYears([])).toEqual([]);
    expect(listedYears(null)).toEqual([]);
    expect(listedYears([readyRead(null)])).toEqual([]);
  });
});

describe('previousYearWithSomething / nextYearWithSomething (FR-024)', () => {
  const years = [2022, 2019, 2015, 1998];

  it('goes back to the nearest earlier year with something', () => {
    expect(previousYearWithSomething(years, 2019)).toBe(2015);
    expect(previousYearWithSomething(years, 2016)).toBe(2015);
  });

  it('goes on to the nearest later year with something', () => {
    expect(nextYearWithSomething(years, 2019)).toBe(2022);
    expect(nextYearWithSomething(years, 2016)).toBe(2019);
  });

  it('has nowhere further to go at either end', () => {
    expect(previousYearWithSomething(years, 1998)).toBeNull();
    expect(nextYearWithSomething(years, 2022)).toBeNull();
  });

  it('works from a year that is not itself listed any more', () => {
    expect(previousYearWithSomething(years, 2030)).toBe(2022);
    expect(nextYearWithSomething(years, 1900)).toBe(1998);
  });

  it('does not depend on the order it is given the years in', () => {
    expect(previousYearWithSomething([1998, 2022, 2015, 2019], 2019)).toBe(2015);
    expect(nextYearWithSomething([1998, 2022, 2015, 2019], 2019)).toBe(2022);
  });

  it('answers nothing when there are no years, or no year to step from', () => {
    expect(previousYearWithSomething([], 2019)).toBeNull();
    expect(nextYearWithSomething(null, 2019)).toBeNull();
    expect(previousYearWithSomething(years, null)).toBeNull();
  });
});

describe('shouldSayNothingYet (FR-027)', () => {
  it('is true only once every chosen person has loaded and none has anything', () => {
    expect(shouldSayNothingYet([readyRead([]), readyRead([])])).toBe(true);
  });

  it('is false while anyone is still loading, or has failed', () => {
    expect(shouldSayNothingYet([readyRead([]), { status: SameYearStatus.LOADING, years: [] }]))
      .toBe(false);
    expect(shouldSayNothingYet([readyRead([]), { status: SameYearStatus.FAILED, years: null }]))
      .toBe(false);
  });

  it('is false when somebody has something', () => {
    expect(shouldSayNothingYet([readyRead([{ year: 2019, momentCount: 1 }]), readyRead([])]))
      .toBe(false);
  });

  it('is false when there is nobody to have loaded', () => {
    expect(shouldSayNothingYet([])).toBe(false);
    expect(shouldSayNothingYet(null)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// combineStatus: one person, several reads (data-model.md "Per person"; research R2).
// ---------------------------------------------------------------------------------------------

describe('combineStatus (research R2: ready when both are, failed when either is)', () => {
  it('is ready only when every read is ready', () => {
    expect(combineStatus([SameYearStatus.READY, SameYearStatus.READY]))
      .toBe(SameYearStatus.READY);
  });

  it('is failed when any read failed, even beside a loading one', () => {
    expect(combineStatus([SameYearStatus.READY, SameYearStatus.FAILED]))
      .toBe(SameYearStatus.FAILED);
    expect(combineStatus([SameYearStatus.LOADING, SameYearStatus.FAILED]))
      .toBe(SameYearStatus.FAILED);
  });

  it('is loading when any read is still loading', () => {
    expect(combineStatus([SameYearStatus.READY, SameYearStatus.LOADING]))
      .toBe(SameYearStatus.LOADING);
  });

  it('calls anything it cannot recognise loading, never ready (FR-027 fails closed)', () => {
    expect(combineStatus([SameYearStatus.READY, undefined])).toBe(SameYearStatus.LOADING);
    expect(combineStatus([])).toBe(SameYearStatus.LOADING);
    expect(combineStatus(null)).toBe(SameYearStatus.LOADING);
  });
});

// ---------------------------------------------------------------------------------------------
// Gap wording, in the order data-model.md states (FR-026, FR-027, SC-004).
// ---------------------------------------------------------------------------------------------

describe('gapWording, each of the six in turn (FR-026)', () => {
  it('1. a failed read: "Couldn\'t load · Try again"', () => {
    expect(gapWording({ status: SameYearStatus.FAILED, year: 2019, period: '2019' })).toEqual({
      kind: SameYearGapKind.FAILED,
      text: TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT,
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('2. still loading: the loading word', () => {
    expect(gapWording({ status: SameYearStatus.LOADING, year: 2019, period: '2019' })).toEqual({
      kind: SameYearGapKind.LOADING,
      text: TIMELINE_SAME_YEAR_LOADING_TEXT,
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('3. has something: the content, with no words of its own', () => {
    expect(gapWording({
      status: SameYearStatus.READY,
      hasSomething: true,
      year: 2019,
      period: '2019',
      birthYear: 2010,
    })).toEqual({
      kind: SameYearGapKind.CONTENT,
      text: '',
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('3. has something after the death year: the content, and "Died in 2019" beside it (FR-005)', () => {
    expect(gapWording({
      status: SameYearStatus.READY,
      hasSomething: true,
      year: 2022,
      period: '2022',
      birthYear: 1940,
      deathYear: 2019,
    })).toEqual({
      kind: SameYearGapKind.CONTENT,
      text: '',
      diedNote: timelineDiedInYearText(2019),
      noPhotosNote: '',
    });
  });

  it('3. has something but no photos or videos: the row says so', () => {
    expect(gapWording({
      status: SameYearStatus.READY,
      hasSomething: true,
      hasPhotos: false,
      year: 2019,
      period: 'June 2019',
    })).toEqual({
      kind: SameYearGapKind.CONTENT,
      text: '',
      diedNote: '',
      noPhotosNote: TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
    });
  });

  it('3. says nothing about photos where it was never asked about them', () => {
    expect(gapWording({ status: SameYearStatus.READY, hasSomething: true, year: 2019 }).noPhotosNote)
      .toBe('');
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: true, hasPhotos: true, year: 2019,
    }).noPhotosNote).toBe('');
  });

  it('4. a year before the birth year: "Not born yet", and no age in it', () => {
    const gap = gapWording({
      status: SameYearStatus.READY,
      hasSomething: false,
      year: 1960,
      period: '1960',
      birthYear: 2010,
    });
    expect(gap).toEqual({
      kind: SameYearGapKind.NOT_BORN,
      text: TIMELINE_NOT_BORN_YET_TEXT,
      diedNote: '',
      noPhotosNote: '',
    });
    expect(gap.text).not.toMatch(/\d/);
  });

  it('4. the birth year itself is not "Not born yet"', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2010, period: '2010', birthYear: 2010,
    }).kind).toBe(SameYearGapKind.NOTHING_SAVED);
  });

  it('5. a year after the death year: "Died in 2019"', () => {
    expect(gapWording({
      status: SameYearStatus.READY,
      hasSomething: false,
      year: 2022,
      period: '2022',
      birthYear: 1940,
      deathYear: 2019,
    })).toEqual({
      kind: SameYearGapKind.DIED,
      text: timelineDiedInYearText(2019),
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('5. the year of death itself is shown like any other year', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2019, period: '2019',
      birthYear: 1940, deathYear: 2019,
    }).kind).toBe(SameYearGapKind.NOTHING_SAVED);
  });

  it('6. otherwise: "Nothing saved for <period>"', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2019, period: 'June 2019',
      birthYear: 1980,
    })).toEqual({
      kind: SameYearGapKind.NOTHING_SAVED,
      text: timelineNothingSavedText('June 2019'),
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('6. words the year itself when no period was given', () => {
    expect(gapWording({ status: SameYearStatus.READY, hasSomething: false, year: 2019 }).text)
      .toBe(timelineNothingSavedText('2019'));
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2019, period: 2019,
    }).text).toBe(timelineNothingSavedText('2019'));
  });

  it('6. words the year rather than nothing when the period handed in is blank', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2019, period: '',
    }).text).toBe(timelineNothingSavedText('2019'));
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2019, period: '   ',
    }).text).toBe(timelineNothingSavedText('2019'));
  });

  it('6. says "There is nothing yet" rather than nothing when there is no period to name', () => {
    // No period and no open year either: `timelineNothingSavedText('')` is '', which would be a
    // gap with no words in it at all. FR-027's own wording says the same thing without a period.
    [undefined, '', '   '].forEach((period) => {
      expect(gapWording({
        status: SameYearStatus.READY, hasSomething: false, period,
      })).toEqual({
        kind: SameYearGapKind.NOTHING_SAVED,
        text: TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
        diedNote: '',
        noPhotosNote: '',
      });
    });
  });
});

describe('gapWording: no birth year, and a death year without one (spec Edge Cases)', () => {
  it('never says "Not born yet" without a birth year', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 1900, period: '1900',
    }).kind).toBe(SameYearGapKind.NOTHING_SAVED);
  });

  it('treats the backend\'s own 0 birth year as no birth year at all', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 1900, period: '1900', birthYear: 0,
    }).kind).toBe(SameYearGapKind.NOTHING_SAVED);
  });

  it('still says "Died in 2019" for a death year with no birth year beside it', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2022, period: '2022',
      deathYear: 2019,
    })).toEqual({
      kind: SameYearGapKind.DIED,
      text: timelineDiedInYearText(2019),
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('says nothing of a death year the server has not sent (035 not yet released)', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: true, year: 2022, period: '2022',
      birthYear: 1940, deathYear: null,
    }).diedNote).toBe('');
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2022, period: '2022',
      birthYear: 1940, deathYear: 0,
    }).kind).toBe(SameYearGapKind.NOTHING_SAVED);
  });

  it('falls back to "Nothing saved" when it is not even told which year it is', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, period: 'June 2019', birthYear: 2010,
    })).toEqual({
      kind: SameYearGapKind.NOTHING_SAVED,
      text: timelineNothingSavedText('June 2019'),
      diedNote: '',
      noPhotosNote: '',
    });
  });

  it('fails closed when handed no state at all -- loading, never empty (FR-027)', () => {
    expect(gapWording({}).kind).toBe(SameYearGapKind.LOADING);
    expect(gapWording().kind).toBe(SameYearGapKind.LOADING);
  });
});

/**
 * The order itself, not merely each branch: every pair below is a case where two of the six
 * could apply, and the earlier one must win. SC-004 is exactly this -- nobody unborn, dead or
 * unloaded is ever drawn as having done nothing.
 */
describe('gapWording: the order is the order, where two could apply (data-model.md)', () => {
  it('1 beats 3: a failed read with something cached still says it failed', () => {
    expect(gapWording({
      status: SameYearStatus.FAILED, hasSomething: true, year: 2019, period: '2019',
    }).kind).toBe(SameYearGapKind.FAILED);
  });

  it('1 beats 4: a failed read before the birth year is not "Not born yet"', () => {
    expect(gapWording({
      status: SameYearStatus.FAILED, hasSomething: false, year: 1960, period: '1960',
      birthYear: 2010,
    }).kind).toBe(SameYearGapKind.FAILED);
  });

  it('1 beats 5 and 6: a failed read after the death year is not "Died in"', () => {
    expect(gapWording({
      status: SameYearStatus.FAILED, hasSomething: false, year: 2022, period: '2022',
      birthYear: 1940, deathYear: 2019,
    }).kind).toBe(SameYearGapKind.FAILED);
  });

  it('2 beats 3: a loading read with something cached still says it is loading', () => {
    expect(gapWording({
      status: SameYearStatus.LOADING, hasSomething: true, year: 2019, period: '2019',
    }).kind).toBe(SameYearGapKind.LOADING);
  });

  it('2 beats 5: a loading read after the death year is not "Died in"', () => {
    expect(gapWording({
      status: SameYearStatus.LOADING, hasSomething: false, year: 2022, period: '2022',
      deathYear: 2019,
    }).kind).toBe(SameYearGapKind.LOADING);
  });

  it('3 beats 4: something dated before a birth shows (spec Edge Cases)', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: true, year: 1960, period: '1960',
      birthYear: 2010,
    }).kind).toBe(SameYearGapKind.CONTENT);
  });

  it('3 beats 5: something dated after a death shows, with "Died in" beside it, not instead', () => {
    const gap = gapWording({
      status: SameYearStatus.READY, hasSomething: true, year: 2022, period: '2022',
      birthYear: 1940, deathYear: 2019,
    });
    expect(gap.kind).toBe(SameYearGapKind.CONTENT);
    expect(gap.text).toBe('');
    expect(gap.diedNote).toBe(timelineDiedInYearText(2019));
  });

  it('4 beats 5: before the birth year wins over after a death year recorded before it', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 1950, period: '1950',
      birthYear: 1960, deathYear: 1940,
    }).kind).toBe(SameYearGapKind.NOT_BORN);
  });

  it('4 beats 6, and 5 beats 6', () => {
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 1960, period: '1960',
      birthYear: 2010,
    }).kind).toBe(SameYearGapKind.NOT_BORN);
    expect(gapWording({
      status: SameYearStatus.READY, hasSomething: false, year: 2022, period: '2022',
      deathYear: 2019,
    }).kind).toBe(SameYearGapKind.DIED);
  });
});

// ---------------------------------------------------------------------------------------------
// Civil dates. A stored date is a calendar day (root CLAUDE.md: "A civil date is a day, not an
// instant"), so nothing in this module may read a `Date`'s local fields -- under the UTC-8 this
// block installs, `new Date('2019-01-01').getMonth()` is December 2018.
// ---------------------------------------------------------------------------------------------

describe('civil dates under a negative UTC offset', () => {
  // The offset is installed rather than asked of the environment: a `process.env.TZ` pin inside
  // a test file is inert (see this file's header), and even a real ambient zone would make this
  // block pass or fail on where it is run. See `fixtures/westOfGreenwichDate.js`.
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

  it('keeps the first of January in January, not in December of the year before', () => {
    const memories = [{ entryId: 'a', date: '2019-01-01', datePrecision: 'day' }];
    expect(monthHasSomething({ year: 2019 }, 1, memories)).toBe(true);
    expect(monthHasSomething({ year: 2018 }, 12, memories)).toBe(false);
  });

  it('keeps the morning of the first of January in January, time component and all', () => {
    const memories = [{ entryId: 'a', date: '2019-01-01T07:30:00Z', datePrecision: 'day' }];
    expect(monthHasSomething({ year: 2019 }, 1, memories)).toBe(true);
    expect(monthHasSomething({ year: 2018 }, 12, memories)).toBe(false);
  });

  it('keeps the last night of December in December, not in January of the year after', () => {
    const memories = [{ entryId: 'a', date: '2019-12-31T23:30:00Z', datePrecision: 'day' }];
    expect(monthHasSomething({ year: 2019 }, 12, memories)).toBe(true);
    expect(monthHasSomething({ year: 2020 }, 1, memories)).toBe(false);
  });

  it('keeps a life event dated the first of January in its own year and month', () => {
    const born = { type: 'born', date: '1940-01-01', precision: 'day', title: 'Born' };
    expect(yearHasSomething({ year: 1940, momentCount: 0, milestones: [born] })).toBe(true);
    expect(yearHasSomething({ year: 1939, momentCount: 0, milestones: [born] })).toBe(false);
    expect(monthHasSomething({ year: 1940, momentCount: 0, milestones: [born] }, 1)).toBe(true);
    expect(monthHasSomething({ year: 1939, momentCount: 0, milestones: [born] }, 12)).toBe(false);
  });

  /**
   * The stronger version of the same guarantee, as `periodDate.test.js` and
   * `timelineModel.test.js` both make it: not "right in one zone", but "cannot be reading a zone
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

    it('still reads a year and a month with no Date in reach', () => {
      const memories = [{ entryId: 'a', date: '2019-01-01', datePrecision: 'day' }];
      expect(monthHasSomething({ year: 2019 }, 1, memories)).toBe(true);
      expect(monthHasSomething({ year: 2018 }, 12, memories)).toBe(false);
      expect(yearHasSomething({
        year: 2019, momentCount: 0, milestones: [{ type: 'born', date: '2019-01-01' }],
      })).toBe(true);
    });

    it('still words a gap with no Date in reach', () => {
      expect(gapWording({
        status: SameYearStatus.READY, hasSomething: false, year: 2022, period: '2022',
        birthYear: 1940, deathYear: 2019,
      }).text).toBe(timelineDiedInYearText(2019));
    });
  });
});
