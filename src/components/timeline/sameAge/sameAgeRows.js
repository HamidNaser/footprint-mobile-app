/**
 * 041 T007 -- the non-React glue between Same age's rules (`sameAgeModel.js`, 041 T005) and the
 * "list of ages" screen (FR-002, FR-003): one row per age at which a chosen person has something,
 * a card per chosen person carrying a picture, a count and that person's own year for the age.
 *
 * <p>
 * This is deliberately a pure module, no React, the same discipline `sameAgeModel.js` and
 * `sameYear/sameYearModel.js` each keep -- `sameAge/SameAge.js`/`sameAge/SameAgeAges.js` call it
 * rather than each working the rule out for themselves. <b>Fix round 1 (code review): unlike
 * `sameAgeModel.js`, this file has no test file of its own yet</b> -- it is exercised today only
 * indirectly, through `screens/__tests__/TimelineScreen.sameAge.test.js`'s own assertions on what
 * the list and the open-age view draw. A `sameAgeRows.test.js` calling {@link buildAgeRows}
 * directly, the way `sameAgeModel.test.js` already does for the rules this file is built on, is
 * worth its own task.
 * </p>
 *
 * <h3>Why this cannot simply hand Same year's own `SameYearYears.js` a remapped row key</h3>
 * <p>
 * Same year's list draws every card on a row by looking a person's own overview up at the row's
 * <i>one shared</i> year -- every column asks the same question because Same year has one year
 * for everybody. Same age's row is one <i>age</i>, and each column's own real year for it differs
 * (`birthYear + N`), so the lookup has to resolve each person's own year first and only then look
 * their own overview up at it. `SameYearYears.js`'s own `cardOf` has no hook for that (it is asked
 * a `year`, and reads `info.rowsByYear.get(year)` directly), and feeding it an age in place of a
 * year would also run Same year's own birth/death comparisons against the wrong kind of number
 * (an age of 30 read as "the year 30" would compare younger than any real birth year, and every
 * row would misread as "Not born yet" -- exactly what FR-015 forbids Same age from ever showing).
 * So this is new code, built on `sameAgeModel.js`'s own rules, rather than a remapping trick on
 * top of Same year's.
 * </p>
 *
 * <h3>What a caller hands in</h3>
 * <ul>
 *   <li><b>`columns`</b> -- `useSameYearData().columns`, the window of the line now on screen.</li>
 *   <li><b>`chosen`</b> -- one boolean per column (FR-002, the same chooser Same year uses).</li>
 *   <li><b>`overviewByColumn`</b> -- `useSameYearData().overviewByColumn`, one overview read per
 *   column -- the same reads Same year's own list draws its cards from; Same age never asks the
 *   server anything Same year did not already ask (the Assumptions in `spec.md`: "No server
 *   change; each person's existing year requests are used at that person's own year").</li>
 *   <li><b>`birthYearFor`</b> -- `(person) => number|null`, the caller's own resolved birth year
 *   per person (`sameAgeModel.personBirthYear`, with the reader's profile date already applied).</li>
 *   <li><b>`now`</b> -- the current calendar year, read once by the caller (never by this file;
 *   see `sameAgeModel.js`'s own header for why).</li>
 *   <li><b>`width`</b> -- how many column slots a row carries (FR-004's "cards MUST NOT grow or
 *   move when others are left out", carried over from Same year's own list for the same reason:
 *   a column left out keeps its slot rather than letting the others spread into it).</li>
 * </ul>
 */

import {
  SameAgeGapKind,
  SameAgeStatus,
  ageGapWording,
  ageHasSomething,
  ageMonthHasSomething,
  agesOffered,
  isDropped,
  knownYear,
  shouldSaySameAgeNothingYet,
  yearForAge,
} from './sameAgeModel';
import { shownColumns } from '../sameYear/sameYearModel';
import { timelineRealName, timelineShortName } from '../timelineWording';

/** The overview's year rows out of either read shape `useSameYearData` hands back. */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/**
 * The shown people this file's own rows are built from: their column, their resolved birth year
 * (never `null` -- a person whose birth year cannot be resolved is left out entirely here, the
 * same floor `sameAgeModel.agePeople` keeps, FR-013's "ages and counts MUST come only from the
 * people shown"), their combined read status, and their own overview rows by calendar year.
 */
function agePeople(shown, overviewByColumn, birthYearFor) {
  return (Array.isArray(shown) ? shown : [])
    .filter((entry) => entry && !isDropped(entry.person))
    .map((entry) => {
      const read = (overviewByColumn && overviewByColumn[entry.column]) || null;
      const birthYear = knownYear(
        typeof birthYearFor === 'function' ? birthYearFor(entry.person) : null,
      );
      const rowsByYear = new Map();
      for (const row of yearRowsOf(read)) {
        if (Number.isInteger(row?.year)) rowsByYear.set(row.year, row);
      }
      // The overview's own person first, then the line step's -- `SameYearYears.js`'s own
      // `personInfo` keeps the same order, and for the same reason: the death year `035`'s server
      // change sends lands on the overview read, which is richer than the line's own step and is
      // all there is while the overview is still in flight.
      const overviewPerson = read?.overview?.person || null;
      return {
        column: entry.column,
        person: entry.person,
        status: read?.status || SameAgeStatus.LOADING,
        birthYear,
        deathYear: knownYear(overviewPerson?.deathYear ?? entry.person?.deathYear),
        rowsByYear,
      };
    })
    .filter((info) => info.birthYear !== null);
}

/** One column's own `moments` out of `byColumn`, however the caller keys it -- the same question
 * `sameAgeModel.js`'s own (private) `dataAt` answers, kept as its own small copy here rather than
 * exported from that file only for this one caller, the same discipline that file's own header
 * says `civilYearOf`/`civilYearMonthOf` keep with `calendarModel.js`/`sameYearModel.js`. */
function dataAt(byColumn, column) {
  return (byColumn && byColumn[column]) || {};
}

/** One card's whole description, from `ageGapWording` and nothing else -- the Same age
 * counterpart of `SameYearYears.js`'s own `cardOf`, built on `sameAgeModel.js`'s own cascade
 * rather than `sameYearModel.gapWording` (see this file's own header for why the two cannot
 * share one). */
function cardOf(info, age, now) {
  const year = yearForAge(info.birthYear, age);
  const yearRow = year !== null ? info.rowsByYear.get(year) : null;
  const gap = ageGapWording({
    status: info.status,
    hasSomething: ageHasSomething(yearRow),
    birthYear: info.birthYear,
    deathYear: info.deathYear,
    age,
    year,
    now,
  });

  const isContent = gap.kind === SameAgeGapKind.CONTENT;
  const pictures = Array.isArray(yearRow?.previewMedia) ? yearRow.previewMedia : [];
  const count = Number.isInteger(yearRow?.momentCount) ? yearRow.momentCount : null;
  const whose = { isSelf: info.person?.isSelf, name: info.person?.name || '' };

  return {
    column: info.column,
    shown: true,
    kind: gap.kind,
    person: info.person,
    name: timelineRealName(whose),
    label: timelineShortName(whose),
    // A picture, a face mark and a count belong to a card that holds something -- the same rule
    // Same year's own card keeps (a gap card is a bare box).
    media: isContent ? (pictures[0] || null) : null,
    face: isContent ? { name: timelineRealName(whose), avatar: info.person?.avatar ?? null } : null,
    count: isContent ? count : null,
    words: (() => {
      if (isContent) return gap.diedNote || '';
      if (gap.kind === SameAgeGapKind.NOTHING_SAVED) return '';
      return gap.text || '';
    })(),
    // FR-005: "that person's year for the age"; "—" for a person who has not reached it or died
    // before it.
    yearText: (gap.kind === SameAgeGapKind.NOT_YET || gap.kind === SameAgeGapKind.DIED)
      ? '—'
      : (year !== null ? String(year) : ''),
  };
}

/** An empty slot for a column that is not shown -- the same size as a card, holding nothing
 * (FR-004's "cards MUST NOT grow or move when others are left out"). */
function emptyCard(column) {
  return { column, shown: false };
}

/**
 * Every row the list of ages draws, newest-age-first (the same descending order
 * `sameAgeModel.agesOffered` already answers in), plus the three messages the list itself can
 * carry instead of rows: still loading, nothing to list because everyone shown has nothing
 * (FR-016's own floor -- `shouldSaySameAgeNothingYet` already keeps a loading or failed person
 * from forcing that message), or a failure.
 *
 * @param {object} [input]
 * @param {Array<object|null>} [input.columns]
 * @param {Array<boolean>} [input.chosen]
 * @param {Object<number, object>} [input.overviewByColumn]
 * @param {(person: object) => number|null} [input.birthYearFor]
 * @param {number} [input.now]
 * @param {number} [input.width]
 * @returns {{ages: Array<number>, rows: Array<{age: number, cards: Array<object>}>, anyFailed:
 *   boolean, nothingYet: boolean}}
 */
export function buildAgeRows(input) {
  const { columns, chosen, overviewByColumn, birthYearFor, now, width } = input || {};
  const shown = shownColumns(columns, chosen, null);
  const slots = Number.isInteger(width) ? width : (Array.isArray(columns) ? columns.length : 0);

  const people = agePeople(shown, overviewByColumn, birthYearFor);

  const ages = agesOffered({ shown, overviewByColumn, birthYearFor });

  const rows = ages.map((age) => ({
    age,
    cards: Array.from({ length: slots }, (_, column) => {
      const info = people.find((candidate) => candidate.column === column);
      return info ? cardOf(info, age, now) : emptyCard(column);
    }),
  }));

  const anyFailed = people.some((info) => info.status === SameAgeStatus.FAILED);
  const nothingYet = shouldSaySameAgeNothingYet({ shown, overviewByColumn, birthYearFor });

  return { ages, rows, anyFailed, nothingYet };
}

/**
 * 041 T008 -- one column's whole description for the opened age <i>page</i>, as distinct from
 * {@link cardOf}'s own list-card description. A card on the list of ages draws "nothing saved" as
 * an empty box with no words (`sameYearModel.gapWording`'s own convention, carried into
 * {@link cardOf} for this list too, see that function's own `words`), but the opened age's own
 * rows -- 036's `SameYearPhotos.js` row shape, reused unchanged by `SameAge.js` -- say the words,
 * exactly as Same year's own rows do ("Nothing saved for June 2019"). The two therefore cannot
 * share one `words` field, so this is built alongside {@link cardOf} rather than through it.
 *
 * <p>
 * This is also the one place `SameAge.js` reads a column's own display year ({@link yearText},
 * FR-005's "—" for not reached or died before it) for everything above the photo rows: the line
 * of years under the age heading, and the large photo's own label -- the same `ageGapWording`
 * cascade {@link cardOf} already applies, so none of these can disagree about a column's own
 * year or words.
 * </p>
 *
 * <h3>T012 fix (known gap 1): a picked month's own hasSomething and wording, not the whole age's</h3>
 * <p>
 * Before this task `words`/`diedNote` were always worked out from {@link ageHasSomething} over
 * the <i>whole</i> age's year row, whatever month `SameAge.js`'s own caller had picked -- so a
 * person who has something <i>somewhere</i> in their age's year, but nothing in the one month on
 * screen, read as {@link SameAgeGapKind.CONTENT} and so got no words at all ({@link cardOf}'s
 * sibling rule, "a gap card is a bare box", applied here where it does not belong): the row's own
 * photo strip was correctly empty for that month (`mediaByColumn`'s own filtering, in
 * `SameYearPhotos.js`), but nothing explained why, which is the unexplained empty gap Task 8's
 * review named and handed to this task. The fix is to ask the <i>right</i> question for the period
 * actually on screen -- {@link ageMonthHasSomething} for a picked month (reading that person's own
 * fetched moments too, `dataAt(byColumn, info.column).moments`, the same source
 * `ageCalendarPeriodOpen` already reads this way), {@link ageHasSomething} for the whole age
 * otherwise -- and to pass that same month on as `ageGapWording`'s own `period`, so a month with
 * truly nothing produces "Nothing saved in {Month} {year}" rather than nothing at all.
 * </p>
 *
 * <h3>T012 fix round 1 (review Important): the <i>combined</i> status, not the overview's alone</h3>
 * <p>
 * `info.status` ({@link agePeople}'s own field) is only the <b>overview</b> read's status. That
 * was the right thing to gate "Nothing saved" on while `hasSomething` came from the overview's own
 * `momentCount` alone (the overview being ready is exactly when that number is trustworthy) --
 * but a month-picked row's `hasSomething` now comes from {@link ageMonthHasSomething}, which reads
 * `byColumn`/`monthCounts`, a <i>different</i> read (the open age's own year), populated only once
 * the <b>combined</b> per-person status is ready. With the overview ready but the year read still
 * loading or failed, `info.status` alone said READY and `ageGapWording` walked straight past cases
 * 1 and 2 to "Nothing saved" -- reachable today: the calendar can open a different age with a
 * month already picked in one move (`SameAge.js`'s own `openAgeFromCalendar`), and at that instant
 * every overview is still ready while nobody's year has been read yet. So `statusByColumn` --
 * `useSameYearData`'s own {@link combineStatus} of every read a person needs, the very thing
 * `SameYearPhotos.js`'s own `describeRow` already prefers over its read's lone status for exactly
 * this reason -- wins over `info.status` whenever it names this column, and `info.status` is kept
 * only as the fallback for a column it does not (there is none today; kept for the same reason
 * `describeRow`'s own `read.status` fallback is).
 * </p>
 */
function pageColumnOf(info, age, now, month, byColumn, statusByColumn) {
  const year = yearForAge(info.birthYear, age);
  const yearRow = year !== null ? info.rowsByYear.get(year) : null;
  const periodMonth = Number.isInteger(month) ? month : null;
  const hasSomething = periodMonth !== null
    ? ageMonthHasSomething(yearRow, periodMonth, dataAt(byColumn, info.column).moments)
    : ageHasSomething(yearRow);
  const status = (statusByColumn && statusByColumn[info.column]) || info.status;
  const gap = ageGapWording({
    status,
    hasSomething,
    birthYear: info.birthYear,
    deathYear: info.deathYear,
    age,
    year,
    now,
    period: periodMonth,
  });
  const whose = { isSelf: info.person?.isSelf, name: info.person?.name || '' };

  return {
    column: info.column,
    person: info.person,
    avatar: info.person?.avatar ?? null,
    name: timelineRealName(whose),
    label: timelineShortName(whose),
    status,
    kind: gap.kind,
    year,
    // FR-005: "—" for a person who has not reached the age, or who died before it.
    yearText: (gap.kind === SameAgeGapKind.NOT_YET || gap.kind === SameAgeGapKind.DIED)
      ? '—'
      : (year !== null ? String(year) : ''),
    // Shown for a row with no photos -- never suppressed to an empty box the way a list card's
    // own `words` is (`cardOf`'s own convention, which belongs to the card alone).
    words: gap.text || '',
    diedNote: gap.diedNote || '',
  };
}

/**
 * Every shown (chosen, unnarrowed) column's own {@link pageColumnOf} for one opened age, keyed by
 * column -- what `SameAge.js` builds its header's line of years, its large photo's label, its
 * rows' own age-and-year segment and its per-column "no photos" words from. A column with nobody
 * shown, or with no resolvable birth year ({@link isDropped}), is simply absent from the result --
 * the same floor {@link buildAgeRows} already keeps for the list of ages.
 *
 * @param {object} [input]
 * @param {Array<object|null>} [input.columns]
 * @param {Array<boolean>} [input.chosen]
 * @param {Object<number, object>} [input.overviewByColumn]
 * @param {(person: object) => number|null} [input.birthYearFor]
 * @param {number} [input.now]
 * @param {number} [input.age] the opened age
 * @param {number|null} [input.month] T012, FR-011: the picked month (1-12), or `null`/omitted for
 *   the whole age -- passed on to {@link pageColumnOf} so a column's own `words`/`diedNote` answer
 *   the period actually on screen, not always the whole age (known gap 1, see that function's own
 *   doc).
 * @param {Array<object>|object} [input.byColumn] the open age's own `moments`, present only for a
 *   person whose own year at `age` has been read -- read only when `month` names one, the same
 *   source {@link ageCalendarPeriodOpen} already reads a picked month's own memories from.
 * @param {Object<number, string>} [input.statusByColumn] T012 fix round 1 (review Important) --
 *   `useSameYearData().statusByColumn`, one <i>combined</i> status per column (overview and the
 *   open age's year read together). Preferred over the overview-only status {@link pageColumnOf}
 *   would otherwise fall back to -- see that function's own doc for the bug this closes: a column
 *   whose year read is still loading or has failed must not read as "Nothing saved" merely because
 *   its overview happened to land first.
 * @returns {Object<number, object>}
 */
export function buildAgePageColumns(input) {
  const {
    columns, chosen, overviewByColumn, birthYearFor, now, age, month, byColumn, statusByColumn,
  } = input || {};
  if (!Number.isInteger(age)) return {};
  const shown = shownColumns(columns, chosen, null);
  const people = agePeople(shown, overviewByColumn, birthYearFor);

  const out = {};
  for (const info of people) {
    out[info.column] = pageColumnOf(info, age, now, month, byColumn, statusByColumn);
  }
  return out;
}

export default { buildAgeRows, buildAgePageColumns };
