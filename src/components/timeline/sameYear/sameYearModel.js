/**
 * 036 T003: Same year's own pure-logic model -- no React, no screens, nothing that touches the
 * network, the same shape `tl/timelineModel.js` (033 T003) takes for the Generations side. Every
 * later Same Year piece (T004's photo order and month groups, T008's rows, T011's place, T017's
 * list of years, T021's calendar, T023's rows) imports from here rather than recomputing any of
 * this for itself.
 *
 * <p>
 * This file is `data-model.md`'s three rules in code -- <b>Shown people</b>, <b>Has something</b>
 * and <b>Gap wording, in this order</b> -- plus the listed years and the ‹ › steps between them
 * (FR-003, FR-004, FR-005, FR-024, FR-026, FR-027, SC-004). It states no wording of its own:
 * every string it returns comes from `tl/timelineWording.js` (T002), so Same Year's words live
 * in one file with the rest of the tab's.
 * </p>
 *
 * <h3>Nothing here constructs a `Date`</h3>
 * A stored date is a calendar day, not an instant -- the server sends `yyyy-MM-dd` through its
 * own `CivilDateJsonConverter`, and the root `CLAUDE.md` is blunt about why it matters: "A civil
 * date is a day, not an instant. Naive timezone handling on date-only values has already caused
 * production bugs here." `new Date('2019-01-01')` is midnight UTC, so reading its month anywhere
 * west of Greenwich gives December 2018 -- a memory taken on New Year's morning would move into
 * the previous year's December. Every date this file touches is read by regex, the same
 * discipline `src/utils/periodDate.js` and `tl/timelineModel.js` already enforce; a `Date`
 * appearing in this file is a defect, and `__tests__/sameYearModel.test.js` proves it twice over
 * (pinned to UTC-8, and again with `Date` itself removed).
 *
 * <h3>What a caller hands in</h3>
 * <ul>
 *   <li><b>`columns`</b> -- the three places of the family line, newest first, each holding a
 *   person or `null` (fewer than three in the line, spec Edge Cases). Chosen-ness is kept
 *   <i>by column</i>, not by person (research R3), so every function here takes a column index.</li>
 *   <li><b>`chosen`</b> -- a boolean per column, parallel to `columns`.</li>
 *   <li><b>`only`</b> -- the one column shown alone, or `null` (`data-model.md`'s `only`).</li>
 *   <li><b>a read</b> -- `{ status, years }` or `{ status, overview: { years } }`, where `years`
 *   are the overview's own year rows (`LifelineYearResponse`: `year`, `momentCount`,
 *   `previewMedia`, `isBirthYear`, `milestones`, and `035`'s `monthCounts` once released).
 *   Both shapes are read because `useTimelineOverview` (033) returns the second and
 *   `useSameYearData` (T006) will hold the first.</li>
 * </ul>
 */

import {
  timelineNothingSavedText,
  timelineDiedInYearText,
  TIMELINE_NOT_BORN_YET_TEXT,
  TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT,
  TIMELINE_SAME_YEAR_LOADING_TEXT,
  TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
} from '../timelineWording';

/**
 * The three states every read can be in -- deliberately the same three strings as
 * `useTimelineData.js`'s own `TimelineLoadStatus`, declared again here rather than imported so
 * that this pure module pulls in no React and no API client (and so `useSameYearData` can import
 * it without a cycle). `__tests__/sameYearModel.test.js` asserts the two objects are equal, so
 * they cannot drift apart silently.
 */
export const SameYearStatus = Object.freeze({
  LOADING: 'loading',
  READY: 'ready',
  FAILED: 'failed',
});

/**
 * Which of `data-model.md`'s six gap cases applies -- the caller's switch, so no screen has to
 * match on the wording to know what it is looking at. `CONTENT` is case 3: there is something to
 * draw, and the gap has no words of its own.
 */
export const SameYearGapKind = Object.freeze({
  FAILED: 'failed',
  LOADING: 'loading',
  CONTENT: 'content',
  NOT_BORN: 'notBorn',
  DIED: 'died',
  NOTHING_SAVED: 'nothingSaved',
});

const MONTHS_IN_YEAR = 12;

/**
 * The calendar year and month (1-12) a stored civil date falls in, read by regex -- never
 * through a `Date`, for the reason this file's header explains. `null` for anything that is not
 * a `YYYY-MM-DD` (or a full ISO instant, whose date half is the civil day it was stored for), so
 * a malformed value is left out of every period rather than guessed into one.
 */
function civilYearMonthOf(dateValue) {
  if (typeof dateValue !== 'string') return null;
  const match = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > MONTHS_IN_YEAR) return null;
  return { year: Number(match[1]), month };
}

/** A year the backend actually knows: its `BirthYear`/`DeathYear` are plain ints and write the
 * literal `0` to mean "unknown", the same sentinel `PeopleRail.js`'s `!person?.birthYear` guard
 * and `timelineModel.js`'s `yearHeaderLine` already read that way. */
function knownYear(value) {
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** The overview's year rows out of either read shape -- see this file's header. */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/** A column index that exists and holds a person; `null` otherwise. */
function personAt(columns, column) {
  if (!Array.isArray(columns)) return null;
  if (!Number.isInteger(column) || column < 0 || column >= columns.length) return null;
  return columns[column] || null;
}

// ---------------------------------------------------------------------------------------------
// Shown people (data-model.md): `only` if set, otherwise the chosen columns that have a person.
// ---------------------------------------------------------------------------------------------

/**
 * Who is on screen, each with the column they sit in -- `data-model.md`'s "Shown people", the
 * one answer FR-007 means by "the chosen people": rows, large photo, map, memories, "and N more",
 * calendar counts and which years can be moved to all read this.
 *
 * <p>
 * The column travels with the person because FR-004 binds it: "Each person MUST keep their own
 * column under their face; cards MUST NOT grow or move when others are left out."
 * </p>
 *
 * <p>
 * Two deliberate fail-safes, both FR-003's own rule ("if somehow none is chosen, treat all as
 * chosen again") applied here rather than left to a caller:
 * </p>
 * <ul>
 *   <li>an `only` naming a column with nobody in it is ignored, rather than showing nobody --
 *   a card can only be tapped where there is a person, so this is an impossible state, and
 *   showing the chosen people is the safe reading of it;</li>
 *   <li>a `chosen` in which no column with a person is chosen shows everyone who is there.</li>
 * </ul>
 *
 * @param {Array<object|null>} columns
 * @param {Array<boolean>} chosen
 * @param {number|null} only
 * @returns {Array<{column: number, person: object}>} in column order
 */
export function shownColumns(columns, chosen, only) {
  const all = (Array.isArray(columns) ? columns : [])
    .map((person, column) => ({ column, person: person || null }))
    .filter((entry) => entry.person);

  const onlyPerson = personAt(columns, only);
  if (onlyPerson) return [{ column: only, person: onlyPerson }];

  const picked = all.filter((entry) => chosen?.[entry.column] === true);
  return picked.length > 0 ? picked : all;
}

/**
 * The same answer as {@link shownColumns} as plain people, in column order, for the callers that
 * need the names and not the places (the calendar sheet's note, the "Show all three" offer).
 */
export function shownPeople(columns, chosen, only) {
  return shownColumns(columns, chosen, only).map((entry) => entry.person);
}

// ---------------------------------------------------------------------------------------------
// Choosing (FR-003): all chosen at first, the last chosen person stays chosen, none chosen means
// all chosen again.
// ---------------------------------------------------------------------------------------------

/** FR-003: "All MUST be chosen at first." One boolean per column, including a column with
 * nobody in it yet -- the state belongs to the column, not to whoever is standing in it
 * (research R3), so a column that gains a person later gains them already chosen. */
export function initialChosen(columns) {
  return (Array.isArray(columns) ? columns : []).map(() => true);
}

/**
 * The chosen state made to fit the columns, with FR-003's floor applied: if no column that has a
 * person is chosen, every column is.
 *
 * <p>
 * Called after anything that changes the line -- a mother/father switch, moving the window
 * further back, an overview arriving -- which is exactly research R3's rule: "If no column that
 * has a person is chosen after a change, all are." A column this state has never seen (the array
 * is shorter than the columns) counts as chosen, matching {@link initialChosen}; anything that is
 * not literally `true` counts as not chosen, so a stray truthy value cannot smuggle a person
 * onto the screen.
 * </p>
 *
 * <p>
 * Returns the array it was given, unchanged, when nothing needed changing -- a caller setting
 * this from an effect would otherwise set a fresh array on every render and never settle.
 * </p>
 */
export function normalizeChosen(chosen, columns) {
  const width = Array.isArray(columns) ? columns.length : 0;
  const next = [];
  for (let column = 0; column < width; column += 1) {
    const seen = Array.isArray(chosen) && column < chosen.length;
    next.push(seen ? chosen[column] === true : true);
  }

  const anyone = next.some((isChosen, column) => isChosen && personAt(columns, column));
  const settled = anyone ? next : next.map(() => true);

  if (Array.isArray(chosen)
    && chosen.length === settled.length
    && settled.every((value, column) => chosen[column] === value)) {
    return chosen;
  }
  return settled;
}

/**
 * Whether this column is the one chosen person left -- FR-003's "the last chosen person MUST stay
 * chosen, with a note saying at least one stays selected". The note belongs beside a face for
 * which this is true, and {@link toggleChosen} refuses to leave that face out.
 *
 * <p>
 * False for a column that is not chosen (tapping it would choose, not leave out) and false for a
 * column with nobody in it (there is no person to be the last one). Chosen columns holding
 * nobody do not count as company: a lone person beside two empty chosen columns is still the
 * last chosen person.
 * </p>
 *
 * <p>
 * Reads {@link normalizeChosen}'s answer, never the raw array, so that this function, the note it
 * drives and {@link toggleChosen} can never disagree with what is actually on screen. A state
 * shorter than the columns (a window that just gained a column) or one with nobody chosen is
 * normalised to "everyone chosen" before it is read, so a lone `[true]` against three columns
 * does not read as a lone chosen person and refuse every tap.
 * </p>
 */
export function isLastChosenPerson(chosen, columns, column) {
  if (!personAt(columns, column)) return false;

  const base = normalizeChosen(chosen, columns);
  if (base[column] !== true) return false;

  return !(Array.isArray(columns) ? columns : []).some(
    (_, other) => other !== column && base[other] === true && personAt(columns, other),
  );
}

/**
 * FR-003: "tapping a face MUST choose or leave out that person. Any one, two or three MUST be
 * possible; the last chosen person MUST stay chosen."
 *
 * <p>
 * Returns the array it was given, unchanged (by identity, so a caller can tell), for every tap
 * that changes nothing: a column that is not there, a column with nobody in it, and the refused
 * tap on the last chosen person -- which is the one the "at least one stays selected" note
 * explains ({@link isLastChosenPerson}).
 * </p>
 *
 * <p>
 * The tap is applied to {@link normalizeChosen}'s answer, not to the raw array, so it always
 * flips what the screen is actually showing. Tapping a face that is on screen because the state
 * was normalised -- a column the state has never seen, or any column of a state with nobody
 * chosen -- therefore leaves that one person out, instead of writing back the same state and
 * looking like a tap that did nothing.
 * </p>
 */
export function toggleChosen(chosen, columns, column) {
  if (!personAt(columns, column)) return chosen;
  if (isLastChosenPerson(chosen, columns, column)) return chosen;

  const base = normalizeChosen(chosen, columns);
  const next = base.slice();
  next[column] = base[column] !== true;
  return normalizeChosen(next, columns);
}

// ---------------------------------------------------------------------------------------------
// Has something (data-model.md): "A year or month has something for a person when it holds a
// visible memory or a life event dated in it. A row of the overview with `momentCount > 0` or a
// milestone has something."
// ---------------------------------------------------------------------------------------------

/** A life event's precision that places it in a month. Year and decade precision do not: a
 * `born` event derived from a family tree's birth year is stored as `yyyy-01-01` at year
 * precision, and `data-model.md`'s placement table puts it in "Sometime in {year}", not January. */
function datedToAMonth(precision) {
  const value = (precision || 'day').toLowerCase();
  return value === 'day' || value === 'month';
}

/** The life events of an overview year row that are really dated in that row's year. A row the
 * server grouped by year should hold only its own, but "dated in it" is the rule, so a date that
 * reads as another year is not counted; a date that cannot be read at all is kept, since the row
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
 * Whether one person has something in a year -- a visible memory or a life event dated in it,
 * read off their overview's own row for that year.
 *
 * <p>
 * This is what FR-004 lists a year by, what FR-024's ‹ › steps to, and what FR-005 keeps showing
 * for a year after a person's death. The overview's `momentCount` is already filtered to what
 * this viewer may see (FR-030), so there is nothing to re-check here. A birth year has something
 * because it carries a "Born" life event.
 * </p>
 *
 * @param {{year?: number, momentCount?: number, milestones?: Array<object>}|null} yearRow
 */
export function yearHasSomething(yearRow) {
  if (!yearRow) return false;
  if (Number.isInteger(yearRow.momentCount) && yearRow.momentCount > 0) return true;
  return milestonesOfRow(yearRow).length > 0;
}

/**
 * Whether one person has something in one month of a year (1-12) -- the same rule as
 * {@link yearHasSomething}, narrowed to a month, for the calendar's faded periods (FR-021) and a
 * picked month's own rows (FR-023).
 *
 * <p>
 * Three sources, any one of which is enough, because what is known about a month depends on how
 * much has been read:
 * </p>
 * <ol>
 *   <li>`memories` -- the year's own memories, once that year has been fetched. The most it is
 *   possible to know. A year-precision memory belongs to "Sometime in {year}" and so counts
 *   towards no month at all, and a memory whose own civil year is not this row's year is
 *   ignored.</li>
 *   <li>`yearRow.monthCounts` -- `035`'s twelve integers, January first, on the overview row.</li>
 *   <li>`yearRow.milestones` -- a month holding only a life event has something (spec Edge
 *   Cases: "A life event is something"), at day or month precision only.</li>
 * </ol>
 *
 * <p>
 * <b>False means "not known to have anything", not "known to be empty."</b> Against a server
 * without `035`'s `monthCounts`, a month of a year that has not been fetched reads false here --
 * and FR-021 is explicit that such a month must still be pickable and unfaded. Telling those two
 * apart is the calendar's own job (T021), which knows whether the year was read; this function
 * answers only the question `data-model.md` asks of it.
 * </p>
 *
 * @param {{year?: number, monthCounts?: Array<number>, milestones?: Array<object>}|null} yearRow
 * @param {number} month 1-12
 * @param {Array<{date: string, datePrecision?: string}>} [memories] the fetched year's memories
 */
export function monthHasSomething(yearRow, month, memories) {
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

  return milestonesOfRow(yearRow).some((milestone) => {
    if (!datedToAMonth(milestone?.precision)) return false;
    const when = civilYearMonthOf(milestone?.date);
    return when !== null && when.month === month;
  });
}

// ---------------------------------------------------------------------------------------------
// The listed years, and the ‹ › steps between them (FR-004, FR-005, FR-024).
// ---------------------------------------------------------------------------------------------

/**
 * Every year the list of years shows, newest first -- `data-model.md`: "A year is listed, and
 * reached by ‹ ›, when a shown person with a ready overview has something in it" (FR-004).
 *
 * <p>
 * A person still loading or failed contributes nothing, which is FR-027 read the only safe way:
 * their years are not known yet, so listing a year on their behalf would be inventing one, and
 * leaving one out is corrected the moment their overview lands. It is also why
 * {@link shouldSayNothingYet} exists -- an empty list while somebody is still loading must not
 * be read as "there is nothing".
 * </p>
 *
 * @param {Array<{status: string, years?: Array<object>, overview?: {years?: Array<object>}}>} reads
 *   one read per shown person
 * @returns {Array<number>} descending, each year once
 */
export function listedYears(reads) {
  const years = new Set();
  for (const read of Array.isArray(reads) ? reads : []) {
    if (read?.status !== SameYearStatus.READY) continue;
    for (const row of yearRowsOf(read)) {
      if (Number.isInteger(row?.year) && yearHasSomething(row)) years.add(row.year);
    }
  }
  return [...years].sort((a, b) => b - a);
}

/** FR-024's ‹: the nearest year before this one in which a shown person has something, or `null`
 * when there is none. Takes {@link listedYears}' answer, in any order. The year stepped from need
 * not itself be listed -- the open year stays open when the choice of people changes under it
 * (FR-007), and the arrows must still work from there. */
export function previousYearWithSomething(years, year) {
  if (!Number.isInteger(year)) return null;
  let best = null;
  for (const candidate of Array.isArray(years) ? years : []) {
    if (!Number.isInteger(candidate) || candidate >= year) continue;
    if (best === null || candidate > best) best = candidate;
  }
  return best;
}

/** FR-024's ›: the nearest year after this one in which a shown person has something, or `null`.
 * See {@link previousYearWithSomething}. */
export function nextYearWithSomething(years, year) {
  if (!Number.isInteger(year)) return null;
  let best = null;
  for (const candidate of Array.isArray(years) ? years : []) {
    if (!Number.isInteger(candidate) || candidate <= year) continue;
    if (best === null || candidate < best) best = candidate;
  }
  return best;
}

/**
 * FR-027: "'There is nothing yet' MUST be said only when every chosen person has loaded." True
 * when there is somebody to have loaded, every one of them has, and between them they have no
 * year with anything in it. An empty list for any other reason -- somebody still loading,
 * somebody failed -- is not nothing, it is not known yet, and says so per person instead
 * ({@link gapWording}).
 */
export function shouldSayNothingYet(reads) {
  if (!Array.isArray(reads) || reads.length === 0) return false;
  if (!reads.every((read) => read?.status === SameYearStatus.READY)) return false;
  return listedYears(reads).length === 0;
}

// ---------------------------------------------------------------------------------------------
// Gap wording, in the order data-model.md states (FR-026, FR-027, SC-004).
// ---------------------------------------------------------------------------------------------

/**
 * One person's several reads as one status -- research R2: "A person is ready when both are;
 * failed when either failed." Anything unrecognised, and the empty case, read as loading rather
 * than ready: FR-027 forbids drawing a person as empty when their state is not known, so the
 * uncertain answer is the loading one.
 *
 * @param {Array<string>} statuses e.g. `[overview.status, year.status]`
 */
export function combineStatus(statuses) {
  const list = Array.isArray(statuses) ? statuses : [];
  if (list.length === 0) return SameYearStatus.LOADING;
  if (list.some((status) => status === SameYearStatus.FAILED)) return SameYearStatus.FAILED;
  if (list.every((status) => status === SameYearStatus.READY)) return SameYearStatus.READY;
  return SameYearStatus.LOADING;
}

/**
 * `data-model.md`'s "Gap wording, in this order", and nothing else -- the whole of FR-026, and
 * the per-person half of FR-027, in one function so that a card, a row and a part of the year
 * page cannot each decide it differently (SC-004: "No relative who was not born, had died, or
 * whose information failed to load is ever shown as having done nothing").
 *
 * <p>
 * <b>The order is the point</b>, and it is checked in this order, first match winning:
 * </p>
 * <ol>
 *   <li>the overview or the year failed: "Couldn't load · Try again"</li>
 *   <li>still loading: the loading word</li>
 *   <li>has something: the content -- "Died in {year}" <i>beside</i> it when the year is after
 *   the death year (FR-005, and spec Edge Cases: "Something dated before a birth or after a
 *   death shows"), and the no-photos note when there are memories but nothing photographed</li>
 *   <li>birth year known and this year is before it: "Not born yet", with no age</li>
 *   <li>death year known and this year is after it: "Died in {year}"</li>
 *   <li>otherwise: "Nothing saved for {period}"</li>
 * </ol>
 *
 * <p>
 * Two spec Edge Cases fall out of that order rather than needing a case of their own: <b>no
 * birth year</b> means case 4 cannot match, so "Not born yet" is never said (and the backend's
 * own `0` counts as no birth year); and <b>a death year without a birth year</b> still matches
 * case 5, because case 5 asks nothing about a birth year.
 * </p>
 *
 * <p>
 * The caller decides how to draw each kind, which is where FR-026's two different treatments
 * live: a row says its `text`, while a card on the list of years draws
 * {@link SameYearGapKind.NOTHING_SAVED} as "an empty box with no words" (owner, 2026-12-04) and
 * says the other kinds. For {@link SameYearGapKind.CONTENT} there is content to draw and `text`
 * is empty -- the notes beside it are `diedNote` and `noPhotosNote`.
 * </p>
 *
 * @param {object} [input]
 * @param {string} [input.status] this person's combined status ({@link combineStatus})
 * @param {boolean} [input.hasSomething] {@link yearHasSomething} or {@link monthHasSomething}
 *   for the shown period
 * @param {boolean} [input.hasPhotos] only where the no-photos note applies (a row): pass `false`
 *   for a period with memories but no photo or video. Omitted asks nothing about photos.
 * @param {number} [input.birthYear] the person's birth year; `0`, absent or not an integer means
 *   unknown
 * @param {number} [input.deathYear] the person's death year, when `035`'s server change has sent
 *   one; unknown the same way
 * @param {number} [input.year] the open year
 * @param {string|number} [input.period] the shown period, already worded ("June 2019" from
 *   `timelineMonthYearHeadingText`); the year itself when omitted
 * @returns {{kind: string, text: string, diedNote: string, noPhotosNote: string}}
 */
export function gapWording(input) {
  const {
    status,
    hasSomething = false,
    hasPhotos,
    birthYear,
    deathYear,
    year,
    period,
  } = input || {};

  const gap = (kind, text, extra) => ({ kind, text, diedNote: '', noPhotosNote: '', ...extra });

  // 1. The overview or the year failed. Before everything, including anything already cached:
  // a read that failed may be missing what matters, and sharing fails closed (FR-027).
  if (status === SameYearStatus.FAILED) {
    return gap(SameYearGapKind.FAILED, TIMELINE_SAME_YEAR_LOAD_ERROR_TEXT);
  }

  // 2. Still loading -- which is anything that is not plainly ready, so an absent status is a
  // loading one, never an empty person (FR-027).
  if (status !== SameYearStatus.READY) {
    return gap(SameYearGapKind.LOADING, TIMELINE_SAME_YEAR_LOADING_TEXT);
  }

  const birth = knownYear(birthYear);
  const death = knownYear(deathYear);
  const openYear = Number.isInteger(year) ? year : null;
  const afterDeath = death !== null && openYear !== null && openYear > death;

  // 3. There is something to show. It shows even before a birth and after a death; "Died in
  // {year}" goes beside it, not instead of it.
  if (hasSomething) {
    return gap(SameYearGapKind.CONTENT, '', {
      diedNote: afterDeath ? timelineDiedInYearText(death) : '',
      noPhotosNote: hasPhotos === false ? TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT : '',
    });
  }

  // 4. Before the birth year: "Not born yet", and no age anywhere near it (FR-026, FR-009).
  if (birth !== null && openYear !== null && openYear < birth) {
    return gap(SameYearGapKind.NOT_BORN, TIMELINE_NOT_BORN_YET_TEXT);
  }

  // 5. After the death year. Asks nothing about a birth year, so "a death year without a birth
  // year" still lands here (spec Edge Cases). The year of death itself does not: it is shown
  // like any other year, with an age.
  if (afterDeath) {
    return gap(SameYearGapKind.DIED, timelineDiedInYearText(death));
  }

  // 6. Nothing saved for this period. A period given as a number, and a period not given at
  // all, both word the open year rather than producing a line with no period in it --
  // `timelineNothingSavedText` answers '' to anything that is not a non-empty string, and a row
  // that silently says nothing is worse than one that names the year.
  //
  // With no period and no open year either, there is no period to name -- and
  // `timelineNothingSavedText('')` answers '', which would be a gap with no words in it at all.
  // FR-027's own "There is nothing yet" says the same thing without naming a period, so the last
  // branch falls back to that rather than to silence. No wording is invented: it is T002's export.
  const given = typeof period === 'number' ? String(period) : period;
  const periodText = typeof given === 'string' && given.trim() !== ''
    ? given
    : (openYear === null ? '' : String(openYear));
  const nothingSaved = timelineNothingSavedText(periodText);
  return gap(
    SameYearGapKind.NOTHING_SAVED,
    nothingSaved || TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
  );
}
