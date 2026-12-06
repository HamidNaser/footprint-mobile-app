/**
 * 041 T005: Same age's own rules -- `data-model.md`'s "Worked out" and "State wording, per
 * person and period" (FR-004–FR-006, FR-009, FR-012–FR-016), test-first.
 *
 * The people are the spec's own invented family (spec.md's User Scenarios intro): Nadia the
 * reader, born 1992; her father Sami, born 1963; her grandfather Yusuf, born 1936; a grandmother
 * Hana, born 1940, who died in 1985. "Now" is 2026.
 */

import {
  SameAgeStatus,
  combineStatus,
  knownYear,
  readerBirthYear,
  personBirthYear,
  isDropped,
  droppedNotices,
  yearForAge,
  SameAgeReaderState,
  readerState,
  ageHasSomething,
  ageMonthHasSomething,
  agesOffered,
  previousAgeWithSomething,
  nextAgeWithSomething,
  defaultAge,
  everyChosenPersonReady,
  ageAfterLineChange,
  shouldSaySameAgeNothingYet,
  SameAgeGapKind,
  ageGapWording,
  ageCalendarCounts,
  ageCalendarPeriodOpen,
} from '../sameAgeModel';

const NADIA = { personId: 'p-nadia', name: 'Nadia', birthYear: 1992, isSelf: true };
const SAMI = {
  personId: 'p-sami', name: 'Sami', birthYear: 1963, relationship: 'Dad', isSelf: false,
};
const YUSUF = {
  personId: 'p-yusuf', name: 'Yusuf', birthYear: 1936, relationship: 'Grandpa', isSelf: false,
};
const YUSUF_NO_YEAR = { ...YUSUF, birthYear: 0 };
const HANA = {
  personId: 'p-hana', name: 'Hana', birthYear: 1940, deathYear: 1985, relationship: 'Grandma', isSelf: false,
};
const NOW = 2026;

function readyRead(years) {
  return { status: SameAgeStatus.READY, years };
}

// ---------------------------------------------------------------------------------------------
// knownYear
// ---------------------------------------------------------------------------------------------

describe('knownYear', () => {
  it('reads a positive integer as known', () => {
    expect(knownYear(1992)).toBe(1992);
  });

  it('reads 0, absent and non-integers as unknown', () => {
    expect(knownYear(0)).toBeNull();
    expect(knownYear(undefined)).toBeNull();
    expect(knownYear(null)).toBeNull();
    expect(knownYear('1992')).toBeNull();
    expect(knownYear(-5)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// Birth year used: the reader's from the profile date, else their node's; anyone else's from
// their node.
// ---------------------------------------------------------------------------------------------

describe('readerBirthYear / personBirthYear', () => {
  it("reads the reader's year from the profile date when there is one", () => {
    expect(readerBirthYear('1992-04-10T00:00:00.000Z', 1990)).toBe(1992);
  });

  it("falls back to the reader's node year when the profile has none", () => {
    expect(readerBirthYear(undefined, 1992)).toBe(1992);
    expect(readerBirthYear(null, 1992)).toBe(1992);
    expect(readerBirthYear('not a date', 1992)).toBe(1992);
  });

  it('answers null when neither the profile nor the node says', () => {
    expect(readerBirthYear(undefined, 0)).toBeNull();
    expect(readerBirthYear(undefined, undefined)).toBeNull();
  });

  it("uses the profile date for the reader's own column, never for anyone else", () => {
    expect(personBirthYear(NADIA, '1992-01-01')).toBe(1992);
    expect(personBirthYear(SAMI, '1992-01-01')).toBe(1963);
  });

  it("falls back to the node for the reader when the profile has no date", () => {
    expect(personBirthYear(NADIA, undefined)).toBe(1992);
  });

  it('answers null for a missing person, never throwing', () => {
    expect(personBirthYear(null, '1992-01-01')).toBeNull();
    expect(personBirthYear(undefined, undefined)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// Year for age N: birthYear + N; none when the birth year is unknown.
// ---------------------------------------------------------------------------------------------

describe('yearForAge', () => {
  it('is birthYear + age', () => {
    expect(yearForAge(1992, 30)).toBe(2022);
    expect(yearForAge(1963, 30)).toBe(1993);
    expect(yearForAge(1936, 30)).toBe(1966);
  });

  it('is null when the birth year is unknown (0, absent, not an integer)', () => {
    expect(yearForAge(0, 30)).toBeNull();
    expect(yearForAge(undefined, 30)).toBeNull();
    expect(yearForAge('1992', 30)).toBeNull();
  });

  it('is null for a negative or non-integer age, never a year before the birth year', () => {
    expect(yearForAge(1992, -1)).toBeNull();
    expect(yearForAge(1992, 1.5)).toBeNull();
    expect(yearForAge(1992, undefined)).toBeNull();
  });

  it('is still computed for an age far in the future -- "not read" is the caller\'s own concern', () => {
    expect(yearForAge(1992, 200)).toBe(2192);
  });
});

// ---------------------------------------------------------------------------------------------
// Dropped: anyone but the reader with no birth year (FR-013).
// ---------------------------------------------------------------------------------------------

describe('isDropped / droppedNotices', () => {
  it('drops a relative with no birth year saved', () => {
    expect(isDropped(YUSUF_NO_YEAR)).toBe(true);
  });

  it('never drops the reader, even with no birth year on their node', () => {
    expect(isDropped({ ...NADIA, birthYear: 0 })).toBe(false);
  });

  it('does not drop a relative who has a birth year', () => {
    expect(isDropped(SAMI)).toBe(false);
    expect(isDropped(YUSUF)).toBe(false);
  });

  it('is false for a missing column, never throwing', () => {
    expect(isDropped(null)).toBe(false);
    expect(isDropped(undefined)).toBe(false);
  });

  it('names the dropped relative and says why (FR-013, spec\'s own acceptance scenario)', () => {
    const notices = droppedNotices([NADIA, SAMI, YUSUF_NO_YEAR]);
    expect(notices).toEqual([
      { column: 2, person: YUSUF_NO_YEAR, text: "Grandpa · Yusuf isn't shown: no birth year saved" },
    ]);
  });

  it('names nobody when everyone shown has a birth year', () => {
    expect(droppedNotices([NADIA, SAMI, YUSUF])).toEqual([]);
  });

  it('tolerates empty columns and gaps', () => {
    expect(droppedNotices([null, undefined])).toEqual([]);
    expect(droppedNotices(undefined)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Reader state: birth year known -> Same age; none anywhere -> "Add your birth year"; profile
// not readable and no node year -> "Couldn't load · Try again" (FR-014).
// ---------------------------------------------------------------------------------------------

describe('readerState', () => {
  it('is OK when the profile has a birth date, whatever the profile status says', () => {
    expect(readerState({
      profileStatus: SameAgeStatus.READY, birthDate: '1992-01-01', nodeBirthYear: 0,
    })).toBe(SameAgeReaderState.OK);
  });

  it('is OK from the node alone, even while the profile is still loading', () => {
    expect(readerState({
      profileStatus: SameAgeStatus.LOADING, birthDate: undefined, nodeBirthYear: 1992,
    })).toBe(SameAgeReaderState.OK);
  });

  it('needs the birth year when the profile read is ready and says none, and the node has none', () => {
    expect(readerState({
      profileStatus: SameAgeStatus.READY, birthDate: undefined, nodeBirthYear: 0,
    })).toBe(SameAgeReaderState.NEEDS_BIRTH_YEAR);
  });

  it("can't load when the profile read failed and the node has no year", () => {
    expect(readerState({
      profileStatus: SameAgeStatus.FAILED, birthDate: undefined, nodeBirthYear: 0,
    })).toBe(SameAgeReaderState.FAILED);
  });

  it('is loading while the profile is still loading and the node has no year', () => {
    expect(readerState({
      profileStatus: SameAgeStatus.LOADING, birthDate: undefined, nodeBirthYear: 0,
    })).toBe(SameAgeReaderState.LOADING);
  });

  it('is loading for an unrecognised or missing profile status (the fail-safe direction)', () => {
    expect(readerState({})).toBe(SameAgeReaderState.LOADING);
    expect(readerState({ profileStatus: 'something-else', nodeBirthYear: 0 })).toBe(SameAgeReaderState.LOADING);
  });
});

// ---------------------------------------------------------------------------------------------
// Status vocabulary and combineStatus
// ---------------------------------------------------------------------------------------------

describe('SameAgeStatus / combineStatus', () => {
  it('is the loading/ready/failed vocabulary', () => {
    expect(SameAgeStatus).toEqual({ LOADING: 'loading', READY: 'ready', FAILED: 'failed' });
  });

  it('is ready only when every read is', () => {
    expect(combineStatus([SameAgeStatus.READY, SameAgeStatus.READY])).toBe(SameAgeStatus.READY);
  });

  it('is failed when any read failed, even beside a ready one', () => {
    expect(combineStatus([SameAgeStatus.READY, SameAgeStatus.FAILED])).toBe(SameAgeStatus.FAILED);
  });

  it('is loading for anything uncertain, including no reads at all', () => {
    expect(combineStatus([])).toBe(SameAgeStatus.LOADING);
    expect(combineStatus([SameAgeStatus.READY, SameAgeStatus.LOADING])).toBe(SameAgeStatus.LOADING);
  });
});

// ---------------------------------------------------------------------------------------------
// Has something at N: a memory, or a life event other than their own birth.
// ---------------------------------------------------------------------------------------------

describe('ageHasSomething', () => {
  it('has something with a positive momentCount', () => {
    expect(ageHasSomething({ year: 1993, momentCount: 2 })).toBe(true);
  });

  it('has nothing for an absent or empty row', () => {
    expect(ageHasSomething(null)).toBe(false);
    expect(ageHasSomething({ year: 1993, momentCount: 0, milestones: [] })).toBe(false);
  });

  it('has something for a life event that is not their own birth', () => {
    expect(ageHasSomething({
      year: 1993, momentCount: 0, milestones: [{ type: 'married', date: '1993-06-01', title: 'Married' }],
    })).toBe(true);
  });

  it('a "Born" life event alone is not something -- age 0 is not listed on a birth alone', () => {
    expect(ageHasSomething({
      year: 1963, momentCount: 0, milestones: [{ type: 'born', date: '1963-01-01', precision: 'year', title: 'Born' }],
    })).toBe(false);
  });

  it('a non-birth life event beside a "Born" one still counts', () => {
    expect(ageHasSomething({
      year: 1963,
      momentCount: 0,
      milestones: [
        { type: 'born', date: '1963-01-01', precision: 'year', title: 'Born' },
        { type: 'moved_home', date: '1963-08-01', precision: 'month', title: 'Moved home' },
      ],
    })).toBe(true);
  });

  it('ignores a milestone dated to another year than the row', () => {
    expect(ageHasSomething({
      year: 1993, momentCount: 0, milestones: [{ type: 'married', date: '1994-06-01', title: 'Married' }],
    })).toBe(false);
  });
});

describe('ageMonthHasSomething', () => {
  it('has something from a memory dated in that month', () => {
    const memories = [{ date: '1993-06-23', datePrecision: 'day' }];
    expect(ageMonthHasSomething({ year: 1993 }, 6, memories)).toBe(true);
  });

  it('ignores a memory in another month or a year-only memory', () => {
    const memories = [{ date: '1993-07-01', datePrecision: 'day' }, { date: '1993-01-01', datePrecision: 'year' }];
    expect(ageMonthHasSomething({ year: 1993 }, 6, memories)).toBe(false);
  });

  it('has something from monthCounts alone (no memories fetched)', () => {
    const counts = new Array(12).fill(0);
    counts[2] = 3; // March
    expect(ageMonthHasSomething({ year: 1993, monthCounts: counts }, 3, undefined)).toBe(true);
    expect(ageMonthHasSomething({ year: 1993, monthCounts: counts }, 4, undefined)).toBe(false);
  });

  it('has something from a non-birth milestone dated in that month', () => {
    const row = { year: 1963, milestones: [{ type: 'moved_home', date: '1963-08-14', precision: 'day' }] };
    expect(ageMonthHasSomething(row, 8, undefined)).toBe(true);
  });

  it('a "Born" milestone in the month does not count', () => {
    const row = { year: 1963, milestones: [{ type: 'born', date: '1963-01-01', precision: 'month' }] };
    expect(ageMonthHasSomething(row, 1, undefined)).toBe(false);
  });

  it('is false for a month out of range or a missing row', () => {
    expect(ageMonthHasSomething({ year: 1993 }, 0, [])).toBe(false);
    expect(ageMonthHasSomething({ year: 1993 }, 13, [])).toBe(false);
    expect(ageMonthHasSomething(null, 6, [])).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Ages offered, ‹ ›, the default age: the union over the chosen people shown; each in their own
// year for it.
// ---------------------------------------------------------------------------------------------

describe('agesOffered / previousAgeWithSomething / nextAgeWithSomething / defaultAge', () => {
  const shown = [
    { column: 0, person: NADIA },
    { column: 1, person: SAMI },
    { column: 2, person: YUSUF },
  ];
  const birthYearFor = (person) => person?.birthYear;

  it("is the union of each person's own ages with something, each read at their own year", () => {
    const overviewByColumn = {
      0: readyRead([{ year: 2022, momentCount: 1 }]), // Nadia age 30, in 2022
      1: readyRead([{ year: 1993, momentCount: 2 }]), // Sami age 30, in 1993
      2: readyRead([{ year: 1960, momentCount: 1 }]), // Yusuf age 24, in 1960
    };
    const ages = agesOffered({ shown, overviewByColumn, birthYearFor });
    expect(ages).toEqual([30, 24]);
  });

  it('contributes nothing for a person still loading or failed', () => {
    const overviewByColumn = {
      0: { status: SameAgeStatus.LOADING },
      1: readyRead([{ year: 1993, momentCount: 2 }]),
      2: { status: SameAgeStatus.FAILED },
    };
    expect(agesOffered({ shown, overviewByColumn, birthYearFor })).toEqual([30]);
  });

  it('ignores a row before the birth year', () => {
    const overviewByColumn = {
      0: readyRead([{ year: 1990, momentCount: 5 }]), // before Nadia was born
    };
    expect(agesOffered({ shown: [shown[0]], overviewByColumn, birthYearFor })).toEqual([]);
  });

  it('steps to the nearest lower or higher age with something', () => {
    const ages = [15, 24, 27, 30, 34, 56];
    expect(previousAgeWithSomething(ages, 30)).toBe(27);
    expect(nextAgeWithSomething(ages, 30)).toBe(34);
    expect(previousAgeWithSomething(ages, 15)).toBeNull();
    expect(nextAgeWithSomething(ages, 56)).toBeNull();
  });

  it('defaults to the highest age with something', () => {
    expect(defaultAge([15, 24, 27, 30, 34, 56])).toBe(56);
    expect(defaultAge([])).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------
// T017 (`contracts/kept-place.md`): the father/mother switch keeps `age` when the new line still
// has something at it, otherwise opens the nearest lower age with something.
// ---------------------------------------------------------------------------------------------

describe('everyChosenPersonReady', () => {
  const shown = [{ column: 0, person: NADIA }, { column: 1, person: SAMI }];
  const birthYearFor = (person) => person?.birthYear;

  it('is true once every chosen person shown is cleanly ready', () => {
    const overviewByColumn = { 0: readyRead([]), 1: readyRead([]) };
    expect(everyChosenPersonReady({ shown, overviewByColumn, birthYearFor })).toBe(true);
  });

  it('is false while anyone is still loading -- not settled yet', () => {
    const overviewByColumn = { 0: readyRead([]), 1: { status: SameAgeStatus.LOADING } };
    expect(everyChosenPersonReady({ shown, overviewByColumn, birthYearFor })).toBe(false);
  });

  it('is false while anyone has failed -- settled, but fails closed rather than acting', () => {
    const overviewByColumn = { 0: readyRead([]), 1: { status: SameAgeStatus.FAILED } };
    expect(everyChosenPersonReady({ shown, overviewByColumn, birthYearFor })).toBe(false);
  });

  it('fix round 1 (independent review): is false for an empty shown set, not vacuously true', () => {
    expect(everyChosenPersonReady({ shown: [], overviewByColumn: {}, birthYearFor })).toBe(false);
  });

  it('fix round 1: is false when everyone shown resolves to nobody with a known birth year', () => {
    // The reader un-chosen, plus every other shown column dropped (no birth year) -- `agePeople`
    // filters all three out, leaving `[].every(...)` to vacuously (and wrongly) say "ready" if
    // this did not also require somebody to actually be checked.
    const droppedShown = [
      { column: 0, person: SAMI },
      { column: 1, person: YUSUF },
    ];
    const noBirthYearFor = () => null;
    const overviewByColumn = { 0: readyRead([]), 1: readyRead([]) };
    expect(everyChosenPersonReady({
      shown: droppedShown, overviewByColumn, birthYearFor: noBirthYearFor,
    })).toBe(false);
  });
});

describe('ageAfterLineChange', () => {
  it('keeps the age when the new line still has something at it', () => {
    expect(ageAfterLineChange([15, 24, 27, 30, 34, 56], 30)).toBe(30);
  });

  it('opens the nearest lower age with something when the new line has nothing at the kept age', () => {
    expect(ageAfterLineChange([15, 24, 34, 56], 30)).toBe(24);
  });

  it('falls to the default (the highest) when there is no lower age either', () => {
    expect(ageAfterLineChange([34, 56], 30)).toBe(56);
  });

  it('answers null when the new line has nothing at all -- there is no age to open', () => {
    expect(ageAfterLineChange([], 30)).toBeNull();
  });

  it('answers null when nothing was open to begin with -- nothing for a line change to move', () => {
    expect(ageAfterLineChange([15, 24, 30], null)).toBeNull();
  });
});

describe('shouldSaySameAgeNothingYet', () => {
  const shown = [{ column: 0, person: NADIA }, { column: 1, person: SAMI }];
  const birthYearFor = (person) => person?.birthYear;

  it('is true once everyone shown has loaded and nobody has anything', () => {
    const overviewByColumn = {
      0: readyRead([]),
      1: readyRead([{ year: 1993, momentCount: 0, milestones: [] }]),
    };
    expect(shouldSaySameAgeNothingYet({ shown, overviewByColumn, birthYearFor })).toBe(true);
  });

  it('is false while anybody is still loading or failed', () => {
    const overviewByColumn = { 0: { status: SameAgeStatus.LOADING }, 1: readyRead([]) };
    expect(shouldSaySameAgeNothingYet({ shown, overviewByColumn, birthYearFor })).toBe(false);
  });

  it('is false once somebody has an age with something', () => {
    const overviewByColumn = {
      0: readyRead([{ year: 2022, momentCount: 1 }]),
      1: readyRead([]),
    };
    expect(shouldSaySameAgeNothingYet({ shown, overviewByColumn, birthYearFor })).toBe(false);
  });

  it('is false with nobody shown', () => {
    expect(shouldSaySameAgeNothingYet({ shown: [], overviewByColumn: {}, birthYearFor })).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// State wording, in data-model.md's order (FR-012, FR-015).
// ---------------------------------------------------------------------------------------------

describe('ageGapWording', () => {
  it('SameAgeGapKind names the six cases `ageGapWording` itself can produce, plus T014\'s own DROPPED', () => {
    // DROPPED is never one of `ageGapWording`'s own cases (a dropped column is never read with a
    // year or a status at all) -- it exists only so a caller building a `gapByColumn`-shaped entry
    // from `droppedNotices` (`SameAge.js`) can label it with something other than FAILED. See
    // `SameAgeGapKind`'s own doc.
    expect(SameAgeGapKind).toEqual({
      FAILED: 'failed',
      LOADING: 'loading',
      NOT_YET: 'notYet',
      CONTENT: 'content',
      DIED: 'died',
      NOTHING_SAVED: 'nothingSaved',
      DROPPED: 'dropped',
    });
  });

  it('1. failed, before everything else', () => {
    const result = ageGapWording({ status: SameAgeStatus.FAILED, hasSomething: true, age: 30, year: 2022 });
    expect(result.kind).toBe(SameAgeGapKind.FAILED);
    expect(result.text).toBe("Couldn't load · Try again");
  });

  it('2. loading, for anything that is not plainly ready', () => {
    const result = ageGapWording({ status: SameAgeStatus.LOADING, age: 30 });
    expect(result.kind).toBe(SameAgeGapKind.LOADING);
    expect(result.text).toBe('Loading…');
    expect(ageGapWording({ age: 30 }).kind).toBe(SameAgeGapKind.LOADING);
  });

  it('3. not reached this age yet -- "Not {N} yet", no year, even with hasSomething somehow true', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: true, age: 56, year: 2048, now: NOW,
    });
    expect(result.kind).toBe(SameAgeGapKind.NOT_YET);
    expect(result.text).toBe('Not 56 yet');
  });

  it('4. has something -- content, with no died note before death', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: true, age: 30, year: 1993, now: NOW,
      birthYear: 1963, deathYear: undefined,
    });
    expect(result.kind).toBe(SameAgeGapKind.CONTENT);
    expect(result.text).toBe('');
    expect(result.diedNote).toBe('');
  });

  it('4. has something after death -- content, with the died note beside it', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: true, age: 50, year: 1990, now: NOW,
      birthYear: 1940, deathYear: 1985,
    });
    expect(result.kind).toBe(SameAgeGapKind.CONTENT);
    expect(result.diedNote).toBe('Died in 1985, at 45');
  });

  it('5. after the death year, with nothing dated then', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: false, age: 56, year: 1996, now: NOW,
      birthYear: 1940, deathYear: 1985,
    });
    expect(result.kind).toBe(SameAgeGapKind.DIED);
    expect(result.text).toBe('Died in 1985, at 45');
  });

  it('the year of death itself is not "after death" -- it is shown like any other year', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: false, age: 45, year: 1985, now: NOW,
      birthYear: 1940, deathYear: 1985,
    });
    expect(result.kind).toBe(SameAgeGapKind.NOTHING_SAVED);
  });

  it('6. otherwise -- nothing saved at the age', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: false, age: 30, year: 1993, now: NOW,
    });
    expect(result.kind).toBe(SameAgeGapKind.NOTHING_SAVED);
    expect(result.text).toBe('Nothing saved at 30 (1993)');
  });

  it('6. otherwise, for a picked month -- nothing saved in that month', () => {
    const result = ageGapWording({
      status: SameAgeStatus.READY, hasSomething: false, age: 30, year: 1993, now: NOW, period: 3,
    });
    expect(result.kind).toBe(SameAgeGapKind.NOTHING_SAVED);
    expect(result.text).toBe('Nothing saved in March 1993');
  });

  it('never produces "Not born yet", across every case this function can reach', () => {
    const cases = [
      { status: SameAgeStatus.FAILED },
      { status: SameAgeStatus.LOADING },
      { status: SameAgeStatus.READY, age: 56, year: 2048, now: NOW },
      { status: SameAgeStatus.READY, hasSomething: true, age: 30, year: 1993, now: NOW, birthYear: 1963, deathYear: 1985 },
      { status: SameAgeStatus.READY, age: 56, year: 1996, now: NOW, birthYear: 1940, deathYear: 1985 },
      { status: SameAgeStatus.READY, age: 30, year: 1993, now: NOW },
      { status: SameAgeStatus.READY, age: 30, year: 1993, now: NOW, period: 3 },
    ];
    cases.forEach((input) => {
      const result = ageGapWording(input);
      expect(result.text).not.toContain('Not born yet');
      expect(result.diedNote).not.toContain('Not born yet');
    });
  });
});

// ---------------------------------------------------------------------------------------------
// The calendar's age index, and whether a period on it is known (data-model.md's "Counts").
// ---------------------------------------------------------------------------------------------

describe('ageCalendarCounts', () => {
  const shown = [{ column: 0, person: SAMI }, { column: 1, person: YUSUF }];
  const birthYearFor = (person) => person?.birthYear;

  it("sums momentCount at each person's own year for the same age", () => {
    const overviewByColumn = {
      // Sami age 30 is 1993; Yusuf age 30 is 1966 -- different calendar years, same age.
      0: readyRead([{ year: 1993, momentCount: 2, monthCounts: new Array(12).fill(0) }]),
      1: readyRead([{ year: 1966, momentCount: 3, monthCounts: new Array(12).fill(0) }]),
    };
    const { years } = ageCalendarCounts({ shown, overviewByColumn, birthYearFor });
    expect(years.get('30')).toBe(5);
  });

  it('sums monthCounts[m] across people, keyed "{age}-{MM}"', () => {
    const samiMonths = new Array(12).fill(0);
    samiMonths[2] = 1; // March
    const yusufMonths = new Array(12).fill(0);
    yusufMonths[2] = 4; // March
    const overviewByColumn = {
      0: readyRead([{ year: 1993, momentCount: 1, monthCounts: samiMonths }]),
      1: readyRead([{ year: 1966, momentCount: 4, monthCounts: yusufMonths }]),
    };
    const { months } = ageCalendarCounts({ shown, overviewByColumn, birthYearFor });
    expect(months.get('30-03')).toBe(5);
  });

  it("gives no month total for an age when one shown ready person's row is not legible", () => {
    const yusufMonths = new Array(12).fill(0);
    yusufMonths[2] = 4;
    const overviewByColumn = {
      // Sami's row at 1993 has a momentCount > 0 but no monthCounts at all -- illegible.
      0: readyRead([{ year: 1993, momentCount: 1 }]),
      1: readyRead([{ year: 1966, momentCount: 4, monthCounts: yusufMonths }]),
    };
    const { months, years } = ageCalendarCounts({ shown, overviewByColumn, birthYearFor });
    expect(months.get('30-03')).toBeUndefined();
    expect(years.get('30')).toBe(5);
  });

  it('counts memories only, never a life event, towards an age total', () => {
    const overviewByColumn = {
      0: readyRead([{
        year: 1993, momentCount: 0, monthCounts: new Array(12).fill(0),
        milestones: [{ type: 'married', date: '1993-06-01' }],
      }]),
    };
    const { years } = ageCalendarCounts({ shown: [shown[0]], overviewByColumn, birthYearFor });
    expect(years.get('30')).toBeUndefined();
  });

  // Fix (code review, round 1): a not-ready shown person used to be silently dropped from the
  // sum rather than withholding it -- Sami's own momentCount of 2 would have come back as the
  // whole age's total while Yusuf was still loading, a too-low number reported with no sign it
  // was partial. data-model.md: "known only when every chosen person shown has a ready
  // overview" -- a global gate, matching ageCalendarPeriodOpen's own first clause.
  it('withholds the whole age -- never a partial sum -- while any shown person is still loading', () => {
    const overviewByColumn = {
      0: readyRead([{ year: 1993, momentCount: 2, monthCounts: new Array(12).fill(0) }]),
      1: { status: SameAgeStatus.LOADING },
    };
    const { years, months } = ageCalendarCounts({ shown, overviewByColumn, birthYearFor });
    expect(years.get('30')).toBeUndefined();
    expect(months.size).toBe(0);
  });

  it('withholds the whole age -- never a partial sum -- while any shown person has failed', () => {
    const overviewByColumn = {
      0: readyRead([{ year: 1993, momentCount: 2, monthCounts: new Array(12).fill(0) }]),
      1: { status: SameAgeStatus.FAILED },
    };
    const { years, months } = ageCalendarCounts({ shown, overviewByColumn, birthYearFor });
    expect(years.get('30')).toBeUndefined();
    expect(months.size).toBe(0);
  });

  it('gives no counts at all with nobody shown', () => {
    const { years, months, days } = ageCalendarCounts({ shown: [], overviewByColumn: {}, birthYearFor });
    expect(years.size).toBe(0);
    expect(months.size).toBe(0);
    expect(days.size).toBe(0);
  });
});

describe('ageCalendarPeriodOpen', () => {
  const shown = [{ column: 0, person: SAMI }];
  const birthYearFor = (person) => person?.birthYear;

  it('is open (pickable, unfaded) while nobody shown has loaded', () => {
    expect(ageCalendarPeriodOpen(
      { shown, overviewByColumn: { 0: { status: SameAgeStatus.LOADING } }, birthYearFor },
      { kind: 'year', age: 30 },
    )).toBe(true);
  });

  it('an age with something is open', () => {
    const overviewByColumn = { 0: readyRead([{ year: 1993, momentCount: 2 }]) };
    expect(ageCalendarPeriodOpen(
      { shown, overviewByColumn, birthYearFor },
      { kind: 'year', age: 30 },
    )).toBe(true);
  });

  it('a known-empty age is not open (faded)', () => {
    const overviewByColumn = { 0: readyRead([{ year: 1993, momentCount: 0, milestones: [] }]) };
    expect(ageCalendarPeriodOpen(
      { shown, overviewByColumn, birthYearFor },
      { kind: 'year', age: 30 },
    )).toBe(false);
  });

  it('a month with monthCounts showing something is open', () => {
    const counts = new Array(12).fill(0);
    counts[2] = 1;
    const overviewByColumn = { 0: readyRead([{ year: 1993, momentCount: 1, monthCounts: counts }]) };
    expect(ageCalendarPeriodOpen(
      { shown, overviewByColumn, birthYearFor },
      { kind: 'month', age: 30, month: 3 },
    )).toBe(true);
  });

  it('a month known (monthCounts present) and empty is not open', () => {
    const counts = new Array(12).fill(0);
    const overviewByColumn = { 0: readyRead([{ year: 1993, momentCount: 0, monthCounts: counts }]) };
    expect(ageCalendarPeriodOpen(
      { shown, overviewByColumn, birthYearFor },
      { kind: 'month', age: 30, month: 3 },
    )).toBe(false);
  });

  it('a month with no monthCounts (unread year) is open -- unknown stays unfaded, never 0', () => {
    // A positive year total with no monthCounts at all is the genuinely unknown case (035's
    // field not deployed yet) -- unlike a row whose momentCount is 0, which is known-empty
    // every month without needing monthCounts to say so (see the previous test).
    const overviewByColumn = { 0: readyRead([{ year: 1993, momentCount: 2 }]) };
    expect(ageCalendarPeriodOpen(
      { shown, overviewByColumn, birthYearFor },
      { kind: 'month', age: 30, month: 3 },
    )).toBe(true);
  });
});
