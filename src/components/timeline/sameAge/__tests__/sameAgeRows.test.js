/**
 * 041 T012 fix round 1 (review Important) -- a focused unit test for `sameAgeRows.js`'s own
 * `buildAgePageColumns`/`pageColumnOf`: with a month picked, the <i>combined</i> per-person status
 * (`statusByColumn`, the same thing `SameYearPhotos.js`'s own `describeRow` already prefers) must
 * gate whether a row reads as "Nothing saved", not the overview read's status alone.
 *
 * <p>
 * The bug this pins: before the fix, `pageColumnOf` read only the overview's own status
 * (`agePeople`'s `info.status`). That was fine while a row's `hasSomething` came from the
 * overview's own `momentCount` -- the overview being ready is exactly when that number is
 * trustworthy -- but a month-picked row's `hasSomething` reads `ageMonthHasSomething`, which
 * answers from the open age's own <i>year</i> read (`byColumn`/`monthCounts`), a different read
 * that is only populated once the <b>combined</b> status is ready. With the overview ready but the
 * year read still loading or failed, the old code saw `status: READY` and walked straight to
 * "Nothing saved" instead of "Loading…"/"Couldn't load" -- reachable in production the moment the
 * calendar opens a different age with a month already picked (`SameAge.js`'s own
 * `openAgeFromCalendar`): every overview is ready at that instant, and nobody's year read has
 * landed yet.
 * </p>
 *
 * <p>
 * `sameAgeRows.js`'s own header has long said this file has no test of its own yet ("worth its
 * own task") -- this is the first one, deliberately scoped to exactly the review finding that
 * asked for it, not the whole file's own coverage.
 * </p>
 */

import {
  TIMELINE_SAME_AGE_LOAD_ERROR_TEXT,
  TIMELINE_SAME_AGE_LOADING_TEXT,
  timelineSameAgeNothingSavedInMonthText,
} from '../../timelineWording';
import { SameAgeGapKind, SameAgeStatus } from '../sameAgeModel';
import { buildAgePageColumns, buildAgeRows } from '../sameAgeRows';

const NADIA = { personId: 'p-nadia', name: 'Nadia', birthYear: 1992, isSelf: true };
const AGE = 30; // -> yearForAge(1992, 30) = 2022
const YEAR = 2022;
const NOW = 2024;
const JANUARY = 1;

/** The overview read alone: ready, with something that year (`momentCount: 1`), but no
 * `monthCounts` -- the shape today's server sends (035 unshipped), where a month is "open"
 * (not known to be empty) rather than faded. */
function readyOverview(momentCount) {
  return {
    status: SameAgeStatus.READY,
    years: [{ year: YEAR, momentCount, milestones: [] }],
  };
}

const BASE_INPUT = {
  columns: [NADIA],
  chosen: [true],
  birthYearFor: (person) => person.birthYear,
  now: NOW,
  age: AGE,
  month: JANUARY,
};

describe('041 T012 fix round 1: a month-picked row reads the combined status, not the overview\'s own', () => {
  it('reads as loading, never "Nothing saved", while the combined status says the year read has not landed', () => {
    const out = buildAgePageColumns({
      ...BASE_INPUT,
      overviewByColumn: { 0: readyOverview(1) },
      byColumn: {}, // nothing read yet for the open age
      statusByColumn: { 0: SameAgeStatus.LOADING },
    });

    expect(out[0].kind).toBe(SameAgeGapKind.LOADING);
    expect(out[0].words).toBe(TIMELINE_SAME_AGE_LOADING_TEXT);
  });

  it('reads as failed, with a retryable message, while the combined status says the year read failed', () => {
    const out = buildAgePageColumns({
      ...BASE_INPUT,
      overviewByColumn: { 0: readyOverview(1) },
      byColumn: {},
      statusByColumn: { 0: SameAgeStatus.FAILED },
    });

    expect(out[0].kind).toBe(SameAgeGapKind.FAILED);
    expect(out[0].words).toBe(TIMELINE_SAME_AGE_LOAD_ERROR_TEXT);
  });

  it('still says "Nothing saved in {Month} {year}" once the combined status is genuinely ready and the month has nothing', () => {
    const out = buildAgePageColumns({
      ...BASE_INPUT,
      overviewByColumn: { 0: readyOverview(1) },
      byColumn: { 0: { moments: [] } },
      statusByColumn: { 0: SameAgeStatus.READY },
    });

    expect(out[0].kind).toBe(SameAgeGapKind.NOTHING_SAVED);
    expect(out[0].words).toBe(timelineSameAgeNothingSavedInMonthText(JANUARY, YEAR));
  });

  it('falls back to the overview\'s own status when no combined status is given at all', () => {
    // `statusByColumn` omitted entirely -- a caller that does not supply one (every production
    // caller does; `SameAge.js` always hands `data.statusByColumn` over) still gets an answer
    // rather than a crash, the same defensive fallback `SameYearPhotos.js`'s own `describeRow`
    // keeps for its own `read.status`.
    const out = buildAgePageColumns({
      ...BASE_INPUT,
      overviewByColumn: { 0: readyOverview(1) },
      byColumn: {},
    });

    expect(out[0].kind).toBe(SameAgeGapKind.NOTHING_SAVED);
  });
});

// ---------------------------------------------------------------------------------------------
// 041 T014 (FR-013): "ages and counts MUST come only from the people shown" -- a dropped column
// (no resolvable birth year) must never contribute an age the list offers, a count on a shared
// age's card, or an entry in `buildAgePageColumns`' own output, confirmed here at the pure-logic
// level rather than only through the screen (`TimelineScreen.sameAge.test.js`'s own T014 block).
// ---------------------------------------------------------------------------------------------

describe('041 T014 (FR-013): a dropped column contributes no age, no card and no count', () => {
  const SAMI = { personId: 'p-sami', name: 'Sami', birthYear: 1963 };
  // No resolvable birth year (`0`, the backend's own sentinel for unknown) -- `isDropped` reads
  // this as dropped for anyone but the reader.
  const YUSUF_DROPPED = { personId: 'p-yusuf', name: 'Yusuf', birthYear: 0 };
  const birthYearFor = (person) => person?.birthYear;

  // Sami: something at 30 (1993) and at his own exclusive 27 (1990). Yusuf (dropped): rows that
  // *would* offer 30 and his own exclusive 24 (1960) if he were not dropped -- the row data
  // itself is deliberately ordinary, so only `isDropped` can be what keeps it from counting.
  const OVERVIEW_BY_COLUMN = {
    0: { status: SameAgeStatus.READY, years: [{ year: 1993, momentCount: 5, milestones: [] }, { year: 1990, momentCount: 1, milestones: [] }] },
    1: { status: SameAgeStatus.READY, years: [{ year: 1966, momentCount: 9, milestones: [] }, { year: 1960, momentCount: 3, milestones: [] }] },
  };

  const BASE = {
    columns: [SAMI, YUSUF_DROPPED],
    chosen: [true, true],
    overviewByColumn: OVERVIEW_BY_COLUMN,
    birthYearFor,
    now: 2026,
    width: 2,
  };

  it('buildAgeRows: the dropped column\'s own exclusive age (24) never appears, and his column is an empty slot, never a card or a count, on the shared age (30)', () => {
    const { ages, rows } = buildAgeRows(BASE);

    // Sami's own exclusive age (27) is offered; Yusuf's own exclusive age (24, from his 1960 row)
    // is not -- it would be, were he not dropped.
    expect(ages).toContain(27);
    expect(ages).not.toContain(24);

    const row30 = rows.find((r) => r.age === 30);
    expect(row30.cards[0]).toMatchObject({ shown: true, count: 5 });
    // Column 1 (Yusuf) is an empty slot: never a card, and in particular never a count that
    // could be mistaken for his own (his overview's `momentCount: 9` at 1966 must not surface
    // anywhere on this row).
    expect(row30.cards[1]).toEqual({ column: 1, shown: false });
  });

  it('buildAgePageColumns: the dropped column is simply absent from the opened page\'s own columns', () => {
    const out = buildAgePageColumns({ ...BASE, age: 30, month: null, byColumn: {}, statusByColumn: {} });

    expect(Object.keys(out)).toEqual(['0']);
    expect(out[1]).toBeUndefined();
  });
});
