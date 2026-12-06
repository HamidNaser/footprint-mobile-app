/**
 * 036 T021 -- `sy/sameYearModel.js`'s calendar rules: `data-model.md`'s "Calendar and arrows",
 * which is three sentences and is pinned here one sentence at a time (FR-021, FR-022, FR-027).
 *
 * <blockquote>
 * - A year is listed, and reached by ‹ ›, when a shown person with a ready overview has something
 *   in it.
 * - Calendar counts are memories only, summed over the shown people with a ready overview.
 * - A period is pickable without a count when it holds only life events, when any shown person is
 *   loading or failed, or when a month is unknown (no `monthCounts` and the year not read).
 * </blockquote>
 *
 * The first sentence is already {@link listedYears} (T003), which this file does not re-pin; the
 * other two are {@link calendarCounts} and {@link calendarPeriodOpen}, added by T021.
 *
 * <h3>⚠ The degraded server is the normal case, not an edge case</h3>
 * <p>
 * `monthCounts` arrives with the sibling feature `035-same-year-web`, which <b>has not shipped</b>.
 * So "a year row with no `monthCounts`" is what every row looks like in production today, and this
 * file tests that path first and hardest: a month of a year nobody has fetched is <b>unknown</b> --
 * pickable, unfaded, and carrying no count -- and is never drawn as empty
 * (`contracts/server-reads.md`: "months of unread years are unknown, not faded"; `035`'s own
 * `contracts/lifeline-api.md`: "Optional. A client that gets a row without it must treat the months
 * as unknown, not empty").
 * </p>
 * <p>
 * The signal for it is <b>the absence of twelve integers on the year row</b> -- `undefined`, `null`
 * and a wrong-length array all read the same way, because a client cannot tell a field the server
 * omitted from one it sent as null, and must not guess. The one thing that is <i>not</i> unknown is
 * a row whose own `momentCount` is `0`: the year holds no visible memory at all, so no month of it
 * can hold one either, and those months stay faded.
 * </p>
 *
 * <h3>Civil dates</h3>
 * <p>
 * A month read through a `Date` west of Greenwich moves a New Year's morning memory into the
 * previous December, so this file runs west of Greenwich (`America/Los_Angeles`, pinned by
 * `jest.config.js`) and ends with a block that removes `Date` altogether, which is the stronger
 * property.
 * </p>
 * <p>
 * ⚠ The zone used to be asked for here, with `process.env.TZ = 'America/Los_Angeles'` at module
 * top. <b>That does nothing</b> -- jest's sandboxed `process.env` never reaches the environment
 * store whose setter drops V8's cached zone -- so this file was in fact running in whatever zone
 * the machine was in, UTC on CI. `jest.config.js` has the measurements.
 * </p>
 */

const RealDate = global.Date;

import {
  SameYearStatus,
  calendarCounts,
  calendarPeriodOpen,
  listedYears,
} from '../sameYearModel';
import { monthKey } from '../../../../utils/calendarModel';

// ---------------------------------------------------------------------------------------------
// The family of the spec's own examples: Nadia the reader, her father Sami, her grandfather Yusuf.
// ---------------------------------------------------------------------------------------------

const NADIA = { personId: 'p-nadia', name: 'Nadia', isSelf: true, birthYear: 2010 };
const SAMI = { personId: 'p-sami', name: 'Sami', birthYear: 1980 };
const YUSUF = { personId: 'p-yusuf', name: 'Yusuf', birthYear: 1940, deathYear: 2019 };

const SHOWN_THREE = [
  { column: 0, person: NADIA },
  { column: 1, person: SAMI },
  { column: 2, person: YUSUF },
];

/** Twelve integers, January first, with the named months filled in -- `035`'s own `monthCounts`. */
const monthCounts = (byMonth) => {
  const counts = new Array(12).fill(0);
  Object.entries(byMonth).forEach(([month, count]) => {
    counts[Number(month) - 1] = count;
  });
  return counts;
};

/** A ready overview read, in the shape `useSameYearData().overviewByColumn` hands out:
 * `{ status, overview: { years } }`. */
const ready = (years) => ({ status: SameYearStatus.READY, overview: { years } });
const loading = () => ({ status: SameYearStatus.LOADING, overview: null });
const failed = () => ({ status: SameYearStatus.FAILED, overview: null });

const yearCount = (index, year) => index.years.get(String(year)) || 0;
const monthCount = (index, year, month) => index.months.get(monthKey(year, month)) || 0;

const openPeriod = (input, period) => calendarPeriodOpen(input, period);
const openMonth = (input, year, month) => openPeriod(input, { kind: 'month', year, month });
const openYearPeriod = (input, year) => openPeriod(input, { kind: 'year', year });

// ---------------------------------------------------------------------------------------------

describe('calendarCounts -- memories only, summed over the shown people with a ready overview', () => {
  it('sums each year\'s momentCount over the shown people', () => {
    const input = {
      shown: SHOWN_THREE,
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3 }]),
        1: ready([{ year: 2019, momentCount: 4 }, { year: 2015, momentCount: 2 }]),
        2: ready([{ year: 2019, momentCount: 11 }]),
      },
    };

    const index = calendarCounts(input);
    expect(yearCount(index, 2019)).toBe(18);
    expect(yearCount(index, 2015)).toBe(2);
    expect(yearCount(index, 2018)).toBe(0);
  });

  it('sums each month\'s monthCounts over the shown people, under the calendar sheet\'s own key', () => {
    const input = {
      shown: SHOWN_THREE,
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3, monthCounts: monthCounts({ 1: 2, 6: 1 }) }]),
        1: ready([{ year: 2019, momentCount: 4, monthCounts: monthCounts({ 1: 1, 8: 3 }) }]),
        2: ready([{ year: 2019, momentCount: 11, monthCounts: monthCounts({ 6: 11 }) }]),
      },
    };

    const index = calendarCounts(input);
    expect(monthCount(index, 2019, 1)).toBe(3);
    expect(monthCount(index, 2019, 6)).toBe(12);
    expect(monthCount(index, 2019, 8)).toBe(3);
    expect(monthCount(index, 2019, 2)).toBe(0);
    // The key is `calendarModel.monthKey`'s own, because the sheet looks counts up with it.
    expect(index.months.has('2019-06')).toBe(true);
  });

  it('counts nothing for a person who is not shown', () => {
    const input = {
      shown: [{ column: 0, person: NADIA }],
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3, monthCounts: monthCounts({ 6: 3 }) }]),
        1: ready([{ year: 2019, momentCount: 400, monthCounts: monthCounts({ 6: 400 }) }]),
      },
    };

    const index = calendarCounts(input);
    expect(yearCount(index, 2019)).toBe(3);
    expect(monthCount(index, 2019, 6)).toBe(3);
  });

  it('counts nothing for a shown person whose overview is loading or failed', () => {
    const input = {
      shown: SHOWN_THREE,
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3, monthCounts: monthCounts({ 6: 3 }) }]),
        1: loading(),
        2: failed(),
      },
    };

    const index = calendarCounts(input);
    // Their own numbers are not invented, and not defaulted to zero either: they are simply not
    // in the sum. What stops the calendar reading as "only Nadia was ever there" is
    // `calendarPeriodOpen`, which fades nothing at all while either of them is unknown.
    expect(yearCount(index, 2019)).toBe(3);
    expect(monthCount(index, 2019, 6)).toBe(3);
  });

  it('counts memories only: a year holding nothing but a life event has no count', () => {
    const born = { type: 'born', date: '1940-03-14', precision: 'day', title: 'Born' };
    const input = {
      shown: [{ column: 2, person: YUSUF }],
      overviewByColumn: {
        2: ready([{ year: 1940, momentCount: 0, milestones: [born] }]),
      },
    };

    const index = calendarCounts(input);
    expect(yearCount(index, 1940)).toBe(0);
    expect(monthCount(index, 1940, 3)).toBe(0);
    // ...and that year is still listed, and still pickable -- the count is what it has none of.
    expect(listedYears([ready([{ year: 1940, momentCount: 0, milestones: [born] }])])).toEqual([1940]);
    expect(openYearPeriod(input, 1940)).toBe(true);
    expect(openMonth(input, 1940, 3)).toBe(true);
  });

  it('writes no month count for a year any shown person has no monthCounts for', () => {
    // The partial sum is the failure this avoids: Sami's 4 memories of June 2019 would be
    // invisible, and the tile would say "1" over a June that holds five.
    const input = {
      shown: [{ column: 0, person: NADIA }, { column: 1, person: SAMI }],
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 1, monthCounts: monthCounts({ 6: 1 }) }]),
        1: ready([{ year: 2019, momentCount: 4 }]), // 035 not deployed for this row
      },
    };

    const index = calendarCounts(input);
    expect(monthCount(index, 2019, 6)).toBe(0);
    // The year itself is still counted: `momentCount` is not the field that is missing.
    expect(yearCount(index, 2019)).toBe(5);
  });

  it('still counts a year\'s months when the person without monthCounts has no memories there', () => {
    const input = {
      shown: [{ column: 0, person: NADIA }, { column: 1, person: SAMI }],
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 1, monthCounts: monthCounts({ 6: 1 }) }]),
        // `momentCount: 0` says every month of it is empty, whatever the row carries beside it.
        1: ready([{ year: 2019, momentCount: 0, milestones: [{ type: 'died', date: '2019-05-02' }] }]),
      },
    };

    expect(monthCount(calendarCounts(input), 2019, 6)).toBe(1);
  });

  it('answers an empty index rather than throwing for nothing at all', () => {
    const index = calendarCounts();
    expect(index.years.size).toBe(0);
    expect(index.months.size).toBe(0);
    // `days` exists and is empty: the sheet reads it on Date view, which Same Year never offers.
    expect(index.days.size).toBe(0);
  });
});

describe('calendarPeriodOpen -- pickable without a count (FR-021)', () => {
  describe('a period holding only life events', () => {
    const born = { type: 'born', date: '1940-03-14', precision: 'day', title: 'Born' };
    const input = {
      shown: [{ column: 2, person: YUSUF }],
      overviewByColumn: {
        2: ready([
          { year: 1940, momentCount: 0, milestones: [born], monthCounts: monthCounts({}) },
          { year: 1941, momentCount: 0, monthCounts: monthCounts({}) },
        ]),
      },
    };

    it('opens the year and the life event\'s own month', () => {
      expect(openYearPeriod(input, 1940)).toBe(true);
      expect(openMonth(input, 1940, 3)).toBe(true);
    });

    it('leaves the year\'s other months, and a year with nothing at all, faded', () => {
      expect(openMonth(input, 1940, 4)).toBe(false);
      expect(openYearPeriod(input, 1941)).toBe(false);
      expect(openMonth(input, 1941, 3)).toBe(false);
      // A year the overview does not mention at all is a year that person has nothing in.
      expect(openYearPeriod(input, 1950)).toBe(false);
      expect(openMonth(input, 1950, 7)).toBe(false);
    });

    it('places a year-precision life event in no month, as data-model.md does', () => {
      // A "born" derived from a family tree is stored as `yyyy-01-01` at year precision, and
      // belongs to "Sometime in {year}" -- not to January.
      const roughly = {
        shown: [{ column: 2, person: YUSUF }],
        overviewByColumn: {
          2: ready([{
            year: 1940,
            momentCount: 0,
            monthCounts: monthCounts({}),
            milestones: [{ type: 'born', date: '1940-01-01', precision: 'year' }],
          }]),
        },
      };

      expect(openYearPeriod(roughly, 1940)).toBe(true);
      expect(openMonth(roughly, 1940, 1)).toBe(false);
    });
  });

  describe('any shown person loading or failed (FR-027)', () => {
    const base = {
      shown: SHOWN_THREE,
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3, monthCounts: monthCounts({ 6: 3 }) }]),
        1: ready([{ year: 2019, momentCount: 1, monthCounts: monthCounts({ 6: 1 }) }]),
        2: ready([{ year: 2019, momentCount: 0, monthCounts: monthCounts({}) }]),
      },
    };

    it('fades a period nobody has anything in while everybody is ready', () => {
      expect(openMonth(base, 2019, 2)).toBe(false);
      expect(openYearPeriod(base, 2018)).toBe(false);
    });

    it('fades nothing at all while one of them is still loading', () => {
      const input = { ...base, overviewByColumn: { ...base.overviewByColumn, 1: loading() } };
      expect(openMonth(input, 2019, 2)).toBe(true);
      expect(openYearPeriod(input, 2018)).toBe(true);
      expect(openMonth(input, 1904, 11)).toBe(true);
    });

    it('fades nothing at all while one of them has failed', () => {
      const input = { ...base, overviewByColumn: { ...base.overviewByColumn, 2: failed() } };
      expect(openMonth(input, 2019, 2)).toBe(true);
      expect(openYearPeriod(input, 2018)).toBe(true);
    });

    it('fades nothing while a shown column has no overview read at all', () => {
      // A read nobody has started is loading, never an empty ready (`useSameYearData`).
      const input = { ...base, overviewByColumn: { 0: base.overviewByColumn[0] } };
      expect(openMonth(input, 2019, 2)).toBe(true);
    });

    it('fades nothing when nobody is shown yet', () => {
      expect(openMonth({ shown: [] }, 2019, 2)).toBe(true);
      expect(openYearPeriod(undefined, 2019)).toBe(true);
    });
  });

  describe('a month unknown because 035 has not shipped (no monthCounts, the year not read)', () => {
    /** Every row as today's server sends it: `momentCount` and no `monthCounts` anywhere. */
    const input = {
      shown: [{ column: 0, person: NADIA }, { column: 1, person: SAMI }],
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3 }, { year: 2015, momentCount: 2 }]),
        1: ready([{ year: 2019, momentCount: 4 }]),
      },
      byColumn: {},
      year: null,
    };

    it('opens every month of a year that has memories but has not been read', () => {
      for (let month = 1; month <= 12; month += 1) {
        expect(openMonth(input, 2019, month)).toBe(true);
        expect(monthCount(calendarCounts(input), 2019, month)).toBe(0);
      }
      expect(openMonth(input, 2015, 7)).toBe(true);
    });

    it('still fades a year nobody has anything in', () => {
      // Unknown is about the months of a year that has something, never about the year itself:
      // `momentCount` is not the optional field.
      expect(openYearPeriod(input, 2018)).toBe(false);
      expect(openMonth(input, 2018, 6)).toBe(false);
    });

    it('fades the months of a year whose own momentCount is 0', () => {
      const quiet = {
        ...input,
        overviewByColumn: {
          0: ready([{ year: 2019, momentCount: 0, milestones: [{ type: 'died', date: '2019-05-02' }] }]),
          1: ready([{ year: 2019, momentCount: 0 }]),
        },
      };

      expect(openMonth(quiet, 2019, 5)).toBe(true); // the life event's own month
      expect(openMonth(quiet, 2019, 6)).toBe(false); // no memory can be hiding there
    });

    it('reads a null or wrong-length monthCounts as unknown, never as twelve empty months', () => {
      const malformed = {
        ...input,
        overviewByColumn: {
          0: ready([{ year: 2019, momentCount: 3, monthCounts: null }]),
          1: ready([{ year: 2019, momentCount: 4, monthCounts: [] }]),
        },
      };

      expect(openMonth(malformed, 2019, 2)).toBe(true);
      expect(monthCount(calendarCounts(malformed), 2019, 2)).toBe(0);
    });

    it('knows the open year\'s months from its own memories once it has been read', () => {
      // The read year is the one month-level fact a server without 035 can still give: the
      // `view=all` memories `useSameYearData` already holds for the open year.
      const read = {
        shown: [{ column: 0, person: NADIA }, { column: 1, person: SAMI }],
        overviewByColumn: {
          0: ready([{ year: 2019, momentCount: 3 }]),
          1: ready([{ year: 2019, momentCount: 1 }]),
        },
        byColumn: {
          0: { moments: [{ entryId: 'a', date: '2019-06-02', datePrecision: 'day' }] },
          1: { moments: [{ entryId: 'b', date: '2019-10-19', datePrecision: 'day' }] },
        },
        year: 2019,
      };

      expect(openMonth(read, 2019, 6)).toBe(true);
      expect(openMonth(read, 2019, 10)).toBe(true);
      expect(openMonth(read, 2019, 7)).toBe(false);
      // ...and still no count for any of them: counts are `monthCounts`', and there are none.
      expect(monthCount(calendarCounts(read), 2019, 6)).toBe(0);
    });

    it('leaves another year\'s months unknown while only the open year has been read', () => {
      const read = {
        shown: [{ column: 0, person: NADIA }],
        overviewByColumn: {
          0: ready([{ year: 2019, momentCount: 3 }, { year: 2015, momentCount: 2 }]),
        },
        byColumn: { 0: { moments: [{ entryId: 'a', date: '2019-06-02', datePrecision: 'day' }] } },
        year: 2019,
      };

      expect(openMonth(read, 2019, 7)).toBe(false);
      expect(openMonth(read, 2015, 7)).toBe(true);
    });

    it('leaves a person\'s months unknown while their own year read has not landed', () => {
      // `byColumn` carries a person's content only once that whole person is ready, so an absent
      // entry is "not read", not "read and empty" (`useSameYearData`, R2).
      const half = {
        shown: [{ column: 0, person: NADIA }, { column: 1, person: SAMI }],
        overviewByColumn: {
          0: ready([{ year: 2019, momentCount: 3 }]),
          1: ready([{ year: 2019, momentCount: 4 }]),
        },
        byColumn: { 0: { moments: [{ entryId: 'a', date: '2019-06-02', datePrecision: 'day' }] } },
        year: 2019,
      };

      expect(openMonth(half, 2019, 7)).toBe(true);
    });
  });

  // 041 T001: `input.year` ("the open year") now reads through `yearFor(person)` -- Same year
  // gives everybody the same year, which is every case above and is untouched by this; these
  // three prove each shown person's *own* year is asked for, not one year assumed for everybody.
  describe('yearFor: each shown person\'s own open year, not one shared by all (041 T001)', () => {
    // Nadia's own open year is 2019, Sami's 2005, Yusuf's 1960 -- three different years, each
    // read from their own byColumn entry only when the period being asked about is *their* own.
    const yearFor = (person) => ({
      [NADIA.personId]: 2019, [SAMI.personId]: 2005, [YUSUF.personId]: 1960,
    }[person?.personId] ?? null);

    const input = {
      shown: SHOWN_THREE,
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3 }]),
        1: ready([{ year: 2005, momentCount: 2 }]),
        2: ready([{ year: 1960, momentCount: 1 }]),
      },
      byColumn: {
        0: { moments: [{ entryId: 'n', date: '2019-06-02', datePrecision: 'day' }] },
        1: { moments: [{ entryId: 's', date: '2005-08-02', datePrecision: 'day' }] },
        2: { moments: [{ entryId: 'y', date: '1960-12-02', datePrecision: 'day' }] },
      },
      year: yearFor,
    };

    it('reads each person\'s own month from their own byColumn entry, at their own year', () => {
      expect(openMonth(input, 2019, 6)).toBe(true); // Nadia's own memory, at her own year
      expect(openMonth(input, 2005, 8)).toBe(true); // Sami's, at his
      expect(openMonth(input, 1960, 12)).toBe(true); // Yusuf's, at his
    });

    // The discriminating case: each person's own year holds a real, read memory in one month and
    // genuinely nothing in another. A rule that could not tell one person's open year from
    // another's would never reach `byColumn` for that other month (`isOpenYear` would be false
    // for everybody, always) and would fall back to "not known" -- which this permissive
    // function reads as open -- so it would wrongly say `true` here instead of the `false` a
    // real, already-read "nothing this month" answers with.
    it('knows a month of a person\'s own year is genuinely empty, rather than falling back to "unknown"', () => {
      expect(openMonth(input, 2019, 8)).toBe(false); // Nadia's own year, a month she has nothing in
      expect(openMonth(input, 2005, 3)).toBe(false); // Sami's own year, likewise
      expect(openMonth(input, 1960, 6)).toBe(false); // Yusuf's own year, likewise
    });

    it('treats a person yearFor says is not known yet exactly as a year never read', () => {
      const notYetAge = {
        ...input,
        year: () => null,
      };
      // Nobody's own year is ever this period's year, so nobody's byColumn is read for it --
      // the same "not known" answer as 036's own absent-open-year case.
      expect(openMonth(notYetAge, 2019, 6)).toBe(true); // unknown, so still pickable (FR-021)
    });
  });

  describe('a period with a count is pickable whatever else is true', () => {
    const input = {
      shown: [{ column: 0, person: NADIA }],
      overviewByColumn: {
        0: ready([{ year: 2019, momentCount: 3, monthCounts: monthCounts({ 6: 3 }) }]),
      },
    };

    it('opens a counted year and a counted month', () => {
      expect(openYearPeriod(input, 2019)).toBe(true);
      expect(openMonth(input, 2019, 6)).toBe(true);
    });

    it('answers false for something that is not a period at all', () => {
      expect(openPeriod(input, null)).toBe(false);
      expect(openPeriod(input, { kind: 'day', date: '2019-06-02' })).toBe(false);
      expect(openPeriod(input, { kind: 'month', year: 2019, month: 13 })).toBe(false);
      expect(openPeriod(input, { kind: 'month', month: 6 })).toBe(false);
    });
  });
});

/**
 * The stronger civil-date guarantee, as `sameYearModel.test.js` makes it for the rest of the
 * module: not "right in one zone", but "cannot be reading a zone at all".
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

  it('still counts and still opens a period with no Date in reach', () => {
    const input = {
      shown: [{ column: 0, person: NADIA }],
      overviewByColumn: {
        0: ready([{
          year: 2019,
          momentCount: 1,
          monthCounts: monthCounts({ 1: 1 }),
          milestones: [{ type: 'born', date: '2019-12-31', precision: 'day' }],
        }]),
      },
      byColumn: { 0: { moments: [{ entryId: 'a', date: '2019-01-01', datePrecision: 'day' }] } },
      year: 2019,
    };

    expect(monthCount(calendarCounts(input), 2019, 1)).toBe(1);
    expect(openMonth(input, 2019, 1)).toBe(true);
    expect(openMonth(input, 2019, 12)).toBe(true);
    expect(openMonth(input, 2018, 12)).toBe(false);
  });
});
