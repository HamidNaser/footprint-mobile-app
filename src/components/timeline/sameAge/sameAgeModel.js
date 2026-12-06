/**
 * 041 T005: Same age's own pure-logic model -- no React, no screens, nothing that touches the
 * network, the same shape `sameYear/sameYearModel.js` (036 T003) and `tl/timelineModel.js` (033
 * T003) take for their own sides of the Timeline tab. Every later Same age piece (the switch and
 * list of ages, the age page, the notices, the calendar sheet's age form, the kept place) reads
 * this file rather than recomputing any of its rules for itself.
 *
 * <p>
 * This file is `data-model.md`'s "Worked out" and "State wording" sections in code, for
 * FR-004–FR-006, FR-009, FR-012–FR-016. It states no wording of its own beyond what it must
 * choose between (a whole age or a month): every string it returns comes from
 * `timelineWording.js`, so Same age's words live in one file with the rest of the tab's.
 * </p>
 *
 * <h3>Deliberately its own module, not a generalisation of Same year's</h3>
 * <p>
 * `sameYear/sameYearModel.js` is read for style only, never imported from here. The two features
 * share a shape (an overview per person, a gap or a wording to pick) but not a rule: Same year's
 * "Gap wording" family is "Not born yet" / "Died in {year}" / "Nothing saved for {period}", and
 * FR-015 forbids this feature from ever producing the first of those. Same age's own family --
 * "Not {N} yet", "Died in {year}, at {age}", "Nothing saved at {N} ({year})" -- is written fresh
 * below, in the data model's own order, rather than reusing or editing 036's. Keeping the two
 * modules apart is also what keeps 036's suites passing unchanged while this one is built
 * (FR-008): nothing here can regress Same year, because nothing here is reachable from it.
 * </p>
 *
 * <h3>Why "Not born yet" cannot happen here</h3>
 * <p>
 * Same year reads the open year against a person's birth year and can find it earlier. Same age
 * never can: every year this file produces is `birthYear + N` for an `N >= 0` ({@link
 * yearForAge}), so it is never earlier than the birth year by construction. There is no branch
 * in {@link ageGapWording} that compares a year against a birth year at all -- the one case that
 * could read as "too early" is case 3, and it compares against *this year*, the day it is
 * viewed, never against a birth year. FR-015 and SC-003 are therefore met by what this file
 * cannot express, not by a check it remembers to run.
 * </p>
 *
 * <h3>Nothing here constructs a `Date`, except to read "now" as a year</h3>
 * <p>
 * A stored date is a calendar day, not an instant -- the root `CLAUDE.md` is blunt about why it
 * matters, and `civilYearOf`/`civilYearMonthOf` below read a stored civil date by regex, the
 * same discipline `calendarModel.js` and `sameYearModel.js` each keep in their own copy rather
 * than share. The one exception a caller may hand in is `now`, case 3's "this year" -- a plain
 * integer the caller reads however it likes (typically `new Date().getFullYear()`, the device's
 * own year, read once, outside this file); this module never reads today's date for itself.
 * </p>
 *
 * <h3>What a caller hands in</h3>
 * <ul>
 *   <li><b>`shown`</b> -- `{column, person}` entries, in column order: who is on screen and
 *   where, after a dropped person ({@link isDropped}) has already been kept off it. `person`
 *   carries `birthYear` (`0` or absent means unknown), `deathYear`, `relationship`, `isSelf`.</li>
 *   <li><b>`overviewByColumn`</b> -- one overview read per column, `{status, years}` or
 *   `{status, overview: {years}}`, where `years` are the overview's own rows (`momentCount`,
 *   `monthCounts`, `milestones`), exactly as `sameYear/useSameYearData.js` already shapes them
 *   for Same year, read here at each person's own year rather than one shared year.</li>
 *   <li><b>`birthYearFor`</b> -- `(person) => number|null`, the caller's own resolved birth year
 *   per person ({@link personBirthYear}, applied once per person by the caller so this file need
 *   not know about a profile read at every call site).</li>
 *   <li><b>`byColumn`</b> -- as Same year's: the open age's own `moments`, present only for a
 *   person whose own year at the open age has been read.</li>
 * </ul>
 */

import {
  timelineShortName,
  timelineSameAgeDroppedText,
  timelineSameAgeNotYetText,
  timelineSameAgeDiedAtText,
  timelineSameAgeNothingSavedAtText,
  timelineSameAgeNothingSavedInMonthText,
  TIMELINE_SAME_AGE_LOAD_ERROR_TEXT,
  TIMELINE_SAME_AGE_LOADING_TEXT,
  TIMELINE_SAME_AGE_NOTHING_YET_TEXT,
} from '../timelineWording';

// ---------------------------------------------------------------------------------------------
// Status (data-model.md's three-state reads) -- the same vocabulary `useTimelineData.js` and
// `sameYear/sameYearModel.js` each keep their own copy of, for the reason they both state: this
// module pulls in no React and no API client, and cannot import across a sibling feature either.
// ---------------------------------------------------------------------------------------------

/** loading / ready / failed, read the same way everywhere this app reads a network state. */
export const SameAgeStatus = Object.freeze({
  LOADING: 'loading',
  READY: 'ready',
  FAILED: 'failed',
});

/**
 * One person's several reads (their overview, and their year at the open age) as one status --
 * ready only when every one of them is, failed when any one of them is, and loading for anything
 * else, including no reads at all. The uncertain answer is the loading one (FR-016: a loading or
 * failed person must never be drawn as empty), never the ready one by default.
 *
 * @param {Array<string>} statuses
 */
export function combineStatus(statuses) {
  const list = Array.isArray(statuses) ? statuses : [];
  if (list.length === 0) return SameAgeStatus.LOADING;
  if (list.some((status) => status === SameAgeStatus.FAILED)) return SameAgeStatus.FAILED;
  if (list.every((status) => status === SameAgeStatus.READY)) return SameAgeStatus.READY;
  return SameAgeStatus.LOADING;
}

// ---------------------------------------------------------------------------------------------
// Civil dates and years, read by regex -- never through a `Date` (see this file's header).
// ---------------------------------------------------------------------------------------------

const MONTHS_IN_YEAR = 12;

/** A year the backend actually knows: `0`, absent or anything else that is not a positive
 * integer means unknown, the same sentinel every reader of `birthYear`/`deathYear` in this app
 * already treats that way. */
export function knownYear(value) {
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** The leading civil year of a stored date string (`YYYY-MM-DD`, or a full ISO instant whose
 * date half is the civil day it was stored for) -- just the year, for a profile's birth date.
 * `null` for anything that is not that shape, so an unreadable value is never guessed into a
 * year. */
function civilYearOf(dateValue) {
  if (typeof dateValue !== 'string') return null;
  const match = dateValue.trim().match(/^(\d{4})-\d{2}-\d{2}/);
  return match ? Number(match[1]) : null;
}

/** The civil year and month of a stored date, for a memory's or a milestone's own placement --
 * `civilYearOf` widened to read the month too, the same regex Same year's own `sameYearModel.js`
 * keeps a second copy of rather than share one with this file (see this file's header). */
function civilYearMonthOf(dateValue) {
  if (typeof dateValue !== 'string') return null;
  const match = dateValue.trim().match(/^(\d{4})-(\d{2})-\d{2}/);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > MONTHS_IN_YEAR) return null;
  return { year: Number(match[1]), month };
}

// ---------------------------------------------------------------------------------------------
// Birth year used (data-model.md): the reader's from the profile date, else their node's;
// anyone else's from their node.
// ---------------------------------------------------------------------------------------------

/**
 * The reader's own birth year: the year of their profile's birth date (R1: "read from the date's
 * text, never through a time zone") when there is one, otherwise their family node's `birthYear`.
 * `null` when neither says.
 *
 * @param {string} [birthDate] `useAuth().user.birthDate`, a civil date, possibly carrying a time
 * @param {number} [nodeBirthYear] the reader's own column's `birthYear`
 */
export function readerBirthYear(birthDate, nodeBirthYear) {
  const fromProfile = civilYearOf(birthDate);
  return fromProfile !== null ? fromProfile : knownYear(nodeBirthYear);
}

/**
 * The birth year used for one person (data-model.md's "Birth year used"): the reader's own
 * {@link readerBirthYear}, resolved against `readerBirthDate`; anyone else's plain node
 * `birthYear`, which never reads a profile at all -- only the reader has one.
 *
 * @param {{isSelf?: boolean, birthYear?: number}} person
 * @param {string} [readerBirthDate] only consulted when `person.isSelf`
 */
export function personBirthYear(person, readerBirthDate) {
  if (!person) return null;
  if (person.isSelf === true) return readerBirthYear(readerBirthDate, person.birthYear);
  return knownYear(person.birthYear);
}

// ---------------------------------------------------------------------------------------------
// Year for age N (data-model.md): birthYear + N; none when the birth year is unknown.
// ---------------------------------------------------------------------------------------------

/**
 * `data-model.md`: "Year for age N: `birthYear + N`; none when the birth year is unknown; not
 * read when after this year." The "not read" half belongs to the caller that decides what to
 * fetch (research R5) -- this function only ever does the arithmetic, for any `age >= 0`, past
 * or future; {@link ageGapWording}'s own case 3 is where a future year gets its wording.
 *
 * <p>
 * Because `age` is never negative here, the year this returns is never earlier than the birth
 * year -- which is the whole reason "Not born yet" cannot be produced anywhere in this file (see
 * this file's header).
 * </p>
 *
 * @param {number} [birthYear] `0`, absent or not an integer means unknown
 * @param {number} age
 * @returns {number|null}
 */
export function yearForAge(birthYear, age) {
  const birth = knownYear(birthYear);
  if (birth === null || !Number.isInteger(age) || age < 0) return null;
  return birth + age;
}

// ---------------------------------------------------------------------------------------------
// Dropped (data-model.md): anyone but the reader with no birth year -- FR-013.
// ---------------------------------------------------------------------------------------------

/**
 * Whether a person is dropped: anyone other than the reader whose node carries no birth year.
 * The reader is never dropped by this rule -- a reader with no birth year gets {@link
 * readerState}'s own message instead, never the "isn't shown" line (FR-013 names relatives,
 * FR-014 names the reader, and the two notices are not interchangeable).
 *
 * @param {{isSelf?: boolean, birthYear?: number}|null} person
 */
export function isDropped(person) {
  return !!person && person.isSelf !== true && knownYear(person.birthYear) === null;
}

/**
 * Every dropped person in `columns`, each with the one line that names them and says why
 * (FR-013, quoted by spec's own acceptance scenario: "Grandpa · Yusuf isn't shown: no birth year
 * saved"). The caller draws the line, fades the face and refuses the tap; this just says which
 * columns those are and what the line reads.
 *
 * @param {Array<object|null>} columns
 * @returns {Array<{column: number, person: object, text: string}>}
 */
export function droppedNotices(columns) {
  return (Array.isArray(columns) ? columns : [])
    .map((person, column) => ({ column, person: person || null }))
    .filter((entry) => isDropped(entry.person))
    .map((entry) => ({
      column: entry.column,
      person: entry.person,
      text: timelineSameAgeDroppedText(entry.person.relationship, timelineShortName(entry.person)),
    }));
}

// ---------------------------------------------------------------------------------------------
// Reader state (data-model.md): birth year known -> Same age; none anywhere -> "Add your birth
// year"; profile not readable and no node year -> "Couldn't load · Try again" (FR-014).
// ---------------------------------------------------------------------------------------------

/** The three situations a reader with no family-node birth year can be in, plus the one where
 * none of this matters because a birth year is already known from somewhere. */
export const SameAgeReaderState = Object.freeze({
  OK: 'ok',
  NEEDS_BIRTH_YEAR: 'needsBirthYear',
  LOADING: 'loading',
  FAILED: 'failed',
});

/**
 * `data-model.md`'s "Reader state", in the order that table reads:
 *
 * <ol>
 *   <li>a birth year is known, from the profile or the node -> {@link
 *   SameAgeReaderState.OK}: Same age works.</li>
 *   <li>none known, and the profile read failed -> {@link SameAgeReaderState.FAILED}:
 *   "Couldn't load · Try again", never the ask (R1).</li>
 *   <li>none known, and the profile read is ready (so it genuinely has no birth date, not just
 *   not-yet-read) -> {@link SameAgeReaderState.NEEDS_BIRTH_YEAR}: "Add your birth year".</li>
 *   <li>none known, and the profile is still loading (or any other unrecognised status) ->
 *   {@link SameAgeReaderState.LOADING}, the fail-safe default for "not sure yet", the same
 *   direction {@link combineStatus} always takes.</li>
 * </ol>
 *
 * @param {object} [input]
 * @param {string} [input.profileStatus] the profile read's own status
 * @param {string} [input.birthDate] `useAuth().user.birthDate`
 * @param {number} [input.nodeBirthYear] the reader's own column's `birthYear`
 */
export function readerState(input) {
  const { profileStatus, birthDate, nodeBirthYear } = input || {};
  const birthYear = readerBirthYear(birthDate, nodeBirthYear);
  if (birthYear !== null) return SameAgeReaderState.OK;
  if (profileStatus === SameAgeStatus.FAILED) return SameAgeReaderState.FAILED;
  if (profileStatus === SameAgeStatus.READY) return SameAgeReaderState.NEEDS_BIRTH_YEAR;
  return SameAgeReaderState.LOADING;
}

// ---------------------------------------------------------------------------------------------
// Has something at N (data-model.md): a memory, or a life event other than their own birth, in
// their year for N.
// ---------------------------------------------------------------------------------------------

/** A life event's precision that places it in a month -- year and decade precision do not. */
function datedToAMonth(precision) {
  const value = (precision || 'day').toLowerCase();
  return value === 'day' || value === 'month';
}

/** The life events of an overview year row that are really dated in that row's year -- a date
 * reading as another year is dropped; a date that cannot be read at all is kept, since the row
 * it arrived in is the only statement of its year. */
function milestonesOfRow(yearRow) {
  const rowYear = Number.isInteger(yearRow?.year) ? yearRow.year : null;
  return (Array.isArray(yearRow?.milestones) ? yearRow.milestones : []).filter((milestone) => {
    if (rowYear === null) return true;
    const when = civilYearMonthOf(milestone?.date);
    return when === null || when.year === rowYear;
  });
}

/**
 * {@link milestonesOfRow}, with a person's own "Born" event taken out -- the backend's one
 * `type: 'born'` life event (`LifeEventTypes.Born`), told apart from `married`/`died`/`trip`/etc,
 * which this rule counts same as any other. This is the one place "a life event other than their
 * own birth" (data-model.md) is enforced, so {@link ageHasSomething} and {@link
 * ageMonthHasSomething} cannot each decide it differently.
 */
function nonBirthMilestones(yearRow) {
  return milestonesOfRow(yearRow).filter(
    (milestone) => (milestone?.type || '').toLowerCase() !== 'born',
  );
}

/**
 * Whether a person has something at one age -- their overview row for that age's year, read the
 * same way Same year's `yearHasSomething` is, except a "Born" life event never counts
 * ({@link nonBirthMilestones}), which is what keeps age 0 from being listed on a birth alone
 * (spec Edge Cases: "Age 0 is listed only when someone has a memory or a life event other than
 * their own birth in it").
 *
 * @param {{momentCount?: number, milestones?: Array<object>}|null} yearRow that person's own
 *   overview row at `birthYear + N`
 */
export function ageHasSomething(yearRow) {
  if (!yearRow) return false;
  if (Number.isInteger(yearRow.momentCount) && yearRow.momentCount > 0) return true;
  return nonBirthMilestones(yearRow).length > 0;
}

/**
 * {@link ageHasSomething}, narrowed to one month (1-12) of that age's year -- for the calendar's
 * faded tiles and a picked month's own rows, the same three sources Same year's
 * `monthHasSomething` reads (a fetched year's own memories, `monthCounts`, a dated milestone),
 * with the same "Born never counts" rule {@link ageHasSomething} keeps.
 *
 * <p>
 * <b>False means "not known to have anything", not "known to be empty."</b> Telling those apart
 * is the calendar's own job, which knows whether the age's year has been fetched at all; this
 * function only ever answers the question it is asked.
 * </p>
 *
 * @param {{year?: number, monthCounts?: Array<number>, milestones?: Array<object>}|null} yearRow
 * @param {number} month 1-12
 * @param {Array<{date: string, datePrecision?: string}>} [memories] the fetched age-year's own
 */
export function ageMonthHasSomething(yearRow, month, memories) {
  if (!Number.isInteger(month) || month < 1 || month > MONTHS_IN_YEAR) return false;

  const rowYear = Number.isInteger(yearRow?.year) ? yearRow.year : null;

  const hasMemory = (Array.isArray(memories) ? memories : []).some((memory) => {
    if (!datedToAMonth(memory?.datePrecision)) return false;
    const when = civilYearMonthOf(memory?.date);
    if (!when) return false;
    if (rowYear !== null && when.year !== rowYear) return false;
    return when.month === month;
  });
  if (hasMemory) return true;

  const counts = yearRow?.monthCounts;
  if (Array.isArray(counts) && counts.length === MONTHS_IN_YEAR) {
    const count = counts[month - 1];
    if (Number.isInteger(count) && count > 0) return true;
  }

  return nonBirthMilestones(yearRow).some((milestone) => {
    if (!datedToAMonth(milestone?.precision)) return false;
    const when = civilYearMonthOf(milestone?.date);
    return when !== null && when.month === month;
  });
}

// ---------------------------------------------------------------------------------------------
// Shared people-plus-overview reading, for the ages list, the counts and the calendar below.
// ---------------------------------------------------------------------------------------------

/** One column's overview read out of `overviewByColumn`, however the caller keys it. */
function overviewReadAt(overviewByColumn, column) {
  return (overviewByColumn && overviewByColumn[column]) || null;
}

/** The overview's year rows out of either read shape Same year's own reads may carry. */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/** A ready overview's year rows, by calendar year. An unready read has none -- not an empty
 * overview, which is what {@link agesOffered} and {@link shouldSaySameAgeNothingYet} turn on. */
function overviewRowsByYear(read) {
  const rows = new Map();
  if (read?.status !== SameAgeStatus.READY) return rows;
  for (const row of yearRowsOf(read)) {
    if (Number.isInteger(row?.year)) rows.set(row.year, row);
  }
  return rows;
}

/**
 * The shown people every function below is built from: their column, whether their overview is
 * ready, their resolved birth year, and their own year rows by calendar year.
 *
 * <p>
 * A person whose birth year cannot be resolved is left out entirely, rather than counted as
 * "ready with nothing" -- that is what {@link isDropped} already decided for a relative, and a
 * reader with none is gated by {@link readerState} before any of this runs at all; this is the
 * fail-safe floor under both, so a caller's slip cannot draw a false "age 0" or a false "nothing
 * yet" on their behalf.
 * </p>
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown]
 * @param {Object<number, object>} [input.overviewByColumn]
 * @param {(person: object) => number|null} [input.birthYearFor]
 */
function agePeople(input) {
  const { shown, overviewByColumn, birthYearFor } = input || {};
  return (Array.isArray(shown) ? shown : [])
    .filter((entry) => entry && Number.isInteger(entry.column))
    .map((entry) => {
      const read = overviewReadAt(overviewByColumn, entry.column);
      const birthYear = typeof birthYearFor === 'function'
        ? knownYear(birthYearFor(entry.person))
        : null;
      return {
        column: entry.column,
        person: entry.person,
        ready: read?.status === SameAgeStatus.READY,
        birthYear,
        rows: overviewRowsByYear(read),
      };
    })
    .filter((person) => person.birthYear !== null);
}

// ---------------------------------------------------------------------------------------------
// Ages offered, ‹ ›, the default age (data-model.md): the union over the chosen people shown;
// the nearest lower or higher; the highest.
// ---------------------------------------------------------------------------------------------

/**
 * Every age the list of ages shows, and the one ‹ › step through -- the union, over every ready
 * shown person, of the ages at which they have something (research R3). Descending, the same
 * direction Same year lists years in, so {@link defaultAge} is simply the first entry.
 *
 * <p>
 * A person still loading or failed contributes nothing (FR-016): their ages are not known yet,
 * not zero of them.
 * </p>
 *
 * @param {object} [input] {@link agePeople}'s own input
 * @returns {Array<number>} descending, each age once
 */
export function agesOffered(input) {
  const ages = new Set();
  for (const person of agePeople(input).filter((p) => p.ready)) {
    for (const [year, row] of person.rows) {
      if (year < person.birthYear) continue;
      if (ageHasSomething(row)) ages.add(year - person.birthYear);
    }
  }
  return [...ages].sort((a, b) => b - a);
}

/** The nearest age below `age` with something, or `null`. Takes {@link agesOffered}'s answer, in
 * any order -- the age stepped from need not itself be listed. */
export function previousAgeWithSomething(ages, age) {
  if (!Number.isInteger(age)) return null;
  let best = null;
  for (const candidate of Array.isArray(ages) ? ages : []) {
    if (!Number.isInteger(candidate) || candidate >= age) continue;
    if (best === null || candidate > best) best = candidate;
  }
  return best;
}

/** The nearest age above `age` with something, or `null`. See {@link previousAgeWithSomething}. */
export function nextAgeWithSomething(ages, age) {
  if (!Number.isInteger(age)) return null;
  let best = null;
  for (const candidate of Array.isArray(ages) ? ages : []) {
    if (!Number.isInteger(candidate) || candidate <= age) continue;
    if (best === null || candidate < best) best = candidate;
  }
  return best;
}

/** `data-model.md`: "Default: the highest." `null` when there is none. */
export function defaultAge(ages) {
  const list = (Array.isArray(ages) ? ages : []).filter((age) => Number.isInteger(age));
  return list.length === 0 ? null : Math.max(...list);
}

/**
 * "There is nothing here yet", said only once every chosen person shown has loaded and between
 * them they have no age with anything in it (spec Edge Cases: "Everyone shown has nothing at
 * all"). An empty list for any other reason -- somebody still loading, somebody failed -- is not
 * nothing, it is not known yet, and {@link ageGapWording} says so per person instead.
 *
 * @param {object} [input] {@link agePeople}'s own input
 */
export function shouldSaySameAgeNothingYet(input) {
  const people = agePeople(input);
  if (people.length === 0) return false;
  if (!people.every((person) => person.ready)) return false;
  return agesOffered(input).length === 0;
}

// ---------------------------------------------------------------------------------------------
// 041 T017 (`contracts/kept-place.md`): the father/mother switch, and the one judgment that
// applies to it alone -- "keeps `age` when someone in the new line has something at it, otherwise
// opens the nearest lower age with something." Same year has no equivalent (its own switch lives
// on the years list the same way this one lives on the list of ages, so there is never an open
// year under it to move); this is Same age's own.
// ---------------------------------------------------------------------------------------------

/**
 * The gate in front of {@link ageAfterLineChange}: `contracts/kept-place.md`'s own words are
 * "judged only when every chosen person shown has loaded or failed ... nothing is dropped while
 * anyone has failed." Read together, the two clauses are stricter than "not loading" -- a failed
 * person is *settled*, but the second clause still refuses to act while one, so this answers
 * `true` only once every chosen person shown is cleanly {@link SameAgeStatus.READY} (never
 * loading, never failed): the same fail-closed reading `CLAUDE.md`'s "Sharing fails closed"
 * states for an audience, applied here to a kept place instead -- acting on an uncertain answer
 * is the one failure mode with no safe side, so this waits rather than guesses.
 *
 * <p>
 * Reader's-own-birth-year-known is deliberately not re-checked here: a reader with none is
 * already absent from {@link agePeople}'s own list (its birth-year floor), which would make
 * `every(...)` vacuously true over the rest. Callers pair this with `sameAgeModel.readerState`
 * (`SameAgeReaderState.OK`) for that half of the gate, the same two conditions
 * `contracts/kept-place.md` lists side by side.
 * </p>
 *
 * <p>
 * <b>Fix round 1 (independent review, Important): an empty list is never "ready".</b>
 * `[].every(...)` is `true` in JavaScript, which would read "everyone shown has loaded" the
 * moment nobody shown has a resolvable birth year (the reader un-chosen plus every relative
 * dropped) -- the exact opposite of what this gate exists to say. {@link
 * shouldSaySameAgeNothingYet} already guards this same empty-set case for the same reason;
 * this now does too, rather than vacuously passing a gate whose whole point is to fail closed.
 * </p>
 *
 * @param {object} [input] {@link agePeople}'s own input
 */
export function everyChosenPersonReady(input) {
  const people = agePeople(input);
  return people.length > 0 && people.every((person) => person.ready);
}

/**
 * `contracts/kept-place.md`: "Changing the father/mother switch keeps `age` when someone in the
 * new line has something at it, otherwise opens the nearest lower age with something." `ages` is
 * {@link agesOffered}'s own answer for the <i>new</i> line's chosen people; `age` is the one that
 * was open (or kept) before the line changed.
 *
 * <p>
 * The one case {@link previousAgeWithSomething} cannot answer -- no lower age either -- falls to
 * {@link defaultAge} (the highest), which is this table's own general rule for any value that
 * cannot be honoured ("an age with nothing (opens the default)"): never a third, bespoke fallback
 * for this one row. `null` in (nothing was open) answers `null` (nothing for a line change to
 * move); `null` out (no age at all for the new line) is for the caller to read as "close the
 * age" -- this function only ever says which age, never what a `null` answer should do about it.
 * </p>
 *
 * @param {Array<number>} ages
 * @param {number|null} age
 * @returns {number|null}
 */
export function ageAfterLineChange(ages, age) {
  if (!Number.isInteger(age)) return null;
  const list = Array.isArray(ages) ? ages : [];
  if (list.includes(age)) return age;
  const lower = previousAgeWithSomething(list, age);
  return lower !== null ? lower : defaultAge(list);
}

// ---------------------------------------------------------------------------------------------
// State wording, in the order data-model.md states (FR-012, FR-015).
// ---------------------------------------------------------------------------------------------

/** Which of `data-model.md`'s six state cases applies -- the caller's switch, so no screen has
 * to match on the wording to know what it is looking at. `CONTENT` is case 4: there is something
 * to draw, and the state has no words of its own beyond the optional died note. */
export const SameAgeGapKind = Object.freeze({
  FAILED: 'failed',
  LOADING: 'loading',
  NOT_YET: 'notYet',
  CONTENT: 'content',
  DIED: 'died',
  NOTHING_SAVED: 'nothingSaved',
  // 041 T014 (FR-013): a dropped person's own kind -- `ageGapWording` itself never produces this
  // (a dropped column is never read with a year or a status at all, see `agePeople`'s own floor
  // below), so it is not one of that function's six cases. It exists only so a caller building a
  // `gapByColumn`-shaped entry from `droppedNotices` (`SameAge.js`'s own `gapByColumn`) can label
  // the entry with *something* other than `FAILED` -- the one kind `SameYearList.js` reads out of
  // a caller-supplied gap to decide whether to wire a retry button, which a dropped person never
  // gets (there is nothing to retry; the one fix is the birth year itself).
  DROPPED: 'dropped',
});

/**
 * `data-model.md`'s "State wording, per person and period", and nothing else -- the whole of
 * FR-012, checked in this order, first match winning:
 *
 * <ol>
 *   <li>failed -> "Couldn't load · Try again"</li>
 *   <li>loading -> a loading wording</li>
 *   <li>this age's year is after `now` -> "Not {N} yet", no year</li>
 *   <li>has something -> the content; the died note beside it when the year is after the death
 *   year (anything dated then still shows)</li>
 *   <li>the year is after the death year -> "Died in {deathYear}, at {deathYear − birthYear}"</li>
 *   <li>otherwise -> "Nothing saved at {N} ({year})", or for a month, "Nothing saved in {Month}
 *   {year}"</li>
 * </ol>
 *
 * <p>
 * <b>"Not born yet" cannot come out of this function</b> (FR-015): no case here ever compares the
 * year against a birth year, only against `now` (case 3) and against the death year (cases 4 and
 * 5) -- see this file's header for why a year earlier than the birth year cannot reach this
 * function at all.
 * </p>
 *
 * <p>
 * The year of death itself matches neither case 4's nor case 5's "after the death year" test (it
 * asks `year > death`, never `>=`), so it is shown like any other year, with an age -- the same
 * reading Same year's own `gapWording` keeps for its equivalent case.
 * </p>
 *
 * @param {object} [input]
 * @param {string} [input.status] this person's combined status ({@link combineStatus})
 * @param {boolean} [input.hasSomething] {@link ageHasSomething} or {@link ageMonthHasSomething}
 *   for the shown period
 * @param {number} [input.birthYear] `0`, absent or not an integer means unknown
 * @param {number} [input.deathYear] unknown the same way
 * @param {number} [input.age] the age N being shown
 * @param {number} [input.year] `yearForAge(birthYear, age)`, this person's year for N
 * @param {number} [input.now] the current calendar year, read by the caller, never by this file
 * @param {number} [input.period] the picked month (1-12), or omitted for the whole age
 * @returns {{kind: string, text: string, diedNote: string}}
 */
export function ageGapWording(input) {
  const {
    status,
    hasSomething = false,
    birthYear,
    deathYear,
    age,
    year,
    now,
    period,
  } = input || {};

  const gap = (kind, text, extra) => ({ kind, text, diedNote: '', ...extra });

  // 1. Failed, before everything else -- sharing fails closed.
  if (status === SameAgeStatus.FAILED) {
    return gap(SameAgeGapKind.FAILED, TIMELINE_SAME_AGE_LOAD_ERROR_TEXT);
  }

  // 2. Still loading -- anything that is not plainly ready, so an absent status is a loading
  // one, never an empty person (FR-016).
  if (status !== SameAgeStatus.READY) {
    return gap(SameAgeGapKind.LOADING, TIMELINE_SAME_AGE_LOADING_TEXT);
  }

  const birth = knownYear(birthYear);
  const death = knownYear(deathYear);
  const openYear = Number.isInteger(year) ? year : null;
  const nowYear = Number.isInteger(now) ? now : null;
  const afterDeath = death !== null && openYear !== null && openYear > death;
  const deathAge = (birth !== null && death !== null) ? (death - birth) : null;
  const diedText = deathAge !== null ? timelineSameAgeDiedAtText(death, deathAge) : '';

  // 3. This age has not happened yet -- checked before "has something" on purpose, so a year
  // that cannot have anything dated in it never reads as content.
  if (nowYear !== null && openYear !== null && openYear > nowYear) {
    return gap(SameAgeGapKind.NOT_YET, timelineSameAgeNotYetText(age));
  }

  // 4. There is something to show. It shows even after a death; the died note goes beside it,
  // not instead of it.
  if (hasSomething) {
    return gap(SameAgeGapKind.CONTENT, '', { diedNote: afterDeath ? diedText : '' });
  }

  // 5. After the death year, with nothing dated then.
  if (afterDeath) {
    return gap(SameAgeGapKind.DIED, diedText);
  }

  // 6. Nothing saved -- the whole age, or one picked month of it.
  const month = Number.isInteger(period) ? period : null;
  const text = month !== null
    ? timelineSameAgeNothingSavedInMonthText(month, openYear)
    : timelineSameAgeNothingSavedAtText(age, openYear);
  return gap(SameAgeGapKind.NOTHING_SAVED, text || TIMELINE_SAME_AGE_NOTHING_YET_TEXT);
}

// ---------------------------------------------------------------------------------------------
// The calendar's age index, and whether a period on it is known (data-model.md's "Counts"):
// an age, the sum of `momentCount` at each person's year; a month, the sum of `monthCounts[m]`;
// known only when every shown ready person's needed row carries month counts.
// ---------------------------------------------------------------------------------------------

/** Whether one year row's twelve months can be counted at all -- a row that is not there, or
 * whose `momentCount` is `0`, needs no `monthCounts` to say its months are all empty. */
function countedMonths(row) {
  if (!row) return true;
  const counts = row.monthCounts;
  if (Array.isArray(counts) && counts.length === MONTHS_IN_YEAR) return true;
  return Number.isInteger(row.momentCount) && row.momentCount === 0;
}

/** One row's own count for one month, or `0` where it has none to give. */
function monthCountOfRow(row, month) {
  const counts = row?.monthCounts;
  if (!Array.isArray(counts) || counts.length !== MONTHS_IN_YEAR) return 0;
  const count = counts[month - 1];
  return Number.isInteger(count) && count > 0 ? count : 0;
}

/** The sheet's own key for one age's one month, `"{age}-{MM}"` -- `contracts/calendar-sheet-
 * age-form.md`'s "Index keyed by age ... months by `"{age}-{MM}"`". */
function ageMonthKey(age, month) {
  return `${age}-${String(month).padStart(2, '0')}`;
}

/**
 * `data-model.md`'s "Counts", as the Journal calendar sheet's own `index` prop keyed by age
 * instead of by year (`contracts/calendar-sheet-age-form.md`), so Same age's age form borrows
 * that sheet rather than growing a second one.
 *
 * <p>
 * <b>Known only when every shown person is ready</b> -- a global gate, not a per-age one.
 * `data-model.md` says so in so many words ("known only when every chosen person shown has a
 * ready overview"), and the reason is that every shown person contributes to every age's sum
 * (their own year for it, possibly with nothing in it), so one person whose overview has not
 * landed makes every age's total unknown, not just theirs. Fix (code review, round 1): this used
 * to pre-filter to the ready subset and sum that, which silently produced a too-low, confident
 * number -- `years.get('30')` reading `2` instead of withheld, with a second person still
 * loading -- the exact "partial audience" shape the root `CLAUDE.md` forbids for sharing,
 * applied here to a count. {@link ageCalendarPeriodOpen}'s own first clause already refuses on
 * the same condition before reading anything; this now refuses the same way, before summing
 * anything, rather than relying on a caller to also check `isOpen` before trusting a number.
 * </p>
 *
 * <p>
 * Once every shown person is ready, an age's months are counted only when every one of their
 * rows for that age's year is legible ({@link countedMonths}); otherwise no month total is given
 * for that age at all, rather than a total that silently omits one person's `monthCounts`.
 * </p>
 *
 * @param {object} [input] {@link agePeople}'s own input
 * @returns {{days: Map, months: Map, years: Map}} `years` is keyed by age (as a string); `days`
 *   is always empty, matching Same year's own calendar (no Date view). Both maps are empty --
 *   not partially filled -- when anybody shown is not yet ready, or nobody is shown at all.
 */
export function ageCalendarCounts(input) {
  const people = agePeople(input);
  const years = new Map();
  const months = new Map();

  if (people.length === 0 || people.some((person) => !person.ready)) {
    return { days: new Map(), months, years };
  }

  const everyAge = new Set();
  for (const person of people) {
    for (const [year, row] of person.rows) {
      if (year < person.birthYear) continue;
      const age = year - person.birthYear;
      everyAge.add(age);
      const count = Number.isInteger(row?.momentCount) ? row.momentCount : 0;
      if (count > 0) years.set(String(age), (years.get(String(age)) || 0) + count);
    }
  }

  for (const age of everyAge) {
    const rowAt = (person) => person.rows.get(person.birthYear + age);
    if (!people.every((person) => countedMonths(rowAt(person)))) continue;
    for (let month = 1; month <= MONTHS_IN_YEAR; month += 1) {
      let total = 0;
      for (const person of people) total += monthCountOfRow(rowAt(person), month);
      if (total > 0) months.set(ageMonthKey(age, month), total);
    }
  }

  return { days: new Map(), months, years };
}

/** One column's own `moments` out of `byColumn`, however the caller keys it. */
function dataAt(byColumn, column) {
  return (byColumn && byColumn[column]) || {};
}

/** Whether one month of one person's row is unknown -- no `monthCounts`, and that age's own year
 * has not been read for this person either (so nothing else can say the month is empty). */
function monthUnknown(row, read) {
  if (countedMonths(row)) return false;
  return !read;
}

/**
 * FR-021's permissive half, as the age form's own `isOpen(period)` -- the same question Same
 * year's `calendarPeriodOpen` answers for a year or a month, asked here of an age or one of its
 * months: can this be picked and drawn without a count, because nothing says it is empty.
 *
 * <p>
 * The three clauses, in order, outranking each other exactly as Same year's own version does:
 * </p>
 * <ol>
 *   <li><b>Anybody shown whose overview is not ready, or nobody shown at all</b>: nothing is
 *   known to be empty (FR-016).</li>
 *   <li><b>An age</b>: {@link ageHasSomething} for any shown ready person's row at their own year
 *   for it.</li>
 *   <li><b>A month</b>: {@link ageMonthHasSomething} for any shown ready person, or else the
 *   month is {@link monthUnknown} for somebody -- the degraded case while `monthCounts` is
 *   missing on an unread year.</li>
 * </ol>
 *
 * @param {object} [input] {@link agePeople}'s own input, plus:
 * @param {Array<object>|object} [input.byColumn] the open age's own `moments`, present only for
 *   a person whose own year at `input.openAge` has been read
 * @param {number} [input.openAge] the age currently open -- a plain number, since (unlike Same
 *   year's open year) the age is the one dimension every shown person already shares
 * @param {{kind: string, age: number, month?: number}} period the sheet's own period
 */
export function ageCalendarPeriodOpen(input, period) {
  const { byColumn, openAge } = input || {};
  const people = agePeople(input);

  // 1. FR-016, before anything is read.
  if (people.length === 0) return true;
  if (people.some((person) => !person.ready)) return true;

  const age = Number.isInteger(period?.age) ? period.age : null;
  if (age === null || age < 0) return false;

  // 2. An age.
  if (period.kind === 'year') {
    return people.some((person) => person.ready
      && ageHasSomething(person.rows.get(person.birthYear + age)));
  }

  // 3. A month.
  if (period.kind !== 'month') return false;
  const month = Number.isInteger(period.month) && period.month >= 1 && period.month <= MONTHS_IN_YEAR
    ? period.month
    : null;
  if (month === null) return false;

  return people.some((person) => {
    const row = person.rows.get(person.birthYear + age);
    const isOpenAge = age === openAge;
    const moments = isOpenAge ? dataAt(byColumn, person.column).moments : null;
    const read = Array.isArray(moments);
    if (ageMonthHasSomething(row, month, moments)) return true;
    return monthUnknown(row, read);
  });
}
