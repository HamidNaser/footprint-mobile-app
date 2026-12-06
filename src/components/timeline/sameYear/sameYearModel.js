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
 *
 * <h3>036 T004: the open year -- photos, selection, month groups, "and N more", row taps</h3>
 * <p>
 * The second half of this file (everything below the "The open year" banner) is the rest of
 * `data-model.md`: one person's photos and videos for the shown period (FR-009), the per-person
 * selection the ‹ › arrows move and a month change must not throw away (FR-010), the month groups
 * of "Where a listed item sits" with their count lines (FR-013 to FR-015), the per-person
 * "and N more" list (FR-016) and what tapping a row does (FR-018). It adds a second per-person
 * input beside the overview:
 * </p>
 * <ul>
 *   <li><b>`byColumn`</b> -- one entry per column (an array or an object keyed by column index),
 *   each `{ highlights, moreCount, moments }`: `view=highlights`' own picks and its
 *   `moreCount`, and `view=all`'s own `moments`, exactly as the two reads
 *   (`contracts/server-reads.md`) deliver them. `useSameYearData` (T006) is what will assemble
 *   it; an absent or part-filled entry is tolerated everywhere, because a person's two reads land
 *   at different times.</li>
 * </ul>
 * <p>
 * <b>Which memories are highlights is not decided here</b>, and must not be: FR-013 binds it --
 * "Which memories are highlights MUST be the same as on a person's own year page" -- and on that
 * page it is the server's own pick, fetched with `view=highlights` and rendered "exactly as given"
 * with "no network call, no sorting, no grouping" of the client's own (`HighlightList.js`, 033 T009,
 * which quotes `029`'s `LifelineYearPage.jsx` for the same rule). So `listGroups` places the
 * server's own `highlights` array and never re-picks it, and {@link andMoreOffers} prefers the
 * server's own `moreCount` -- "visible MEMORIES in the year that are not among the highlights"
 * (`026` `contracts/lifeline-highlights.md`) -- so that "beyond those shown" means exactly what it
 * means on a person's own year page.
 * </p>
 * <p>
 * <b>And the full list behind "and N more" is deliberately the plain one.</b> FR-016: "That list
 * MUST be as on a person's own year page: no reason labels and no 'Not for me' there." On that page
 * the list is `ShowAllList.js` (033 T010), which takes `view=all`'s own `moments` -- "ordinary
 * memories, already flattened out of any trip they belong to" -- and renders each through
 * `MomentRow` with `reason={null}`, never the `kind`/`event`/`reason` highlight wrapper and never
 * `TripRow`, which is the only row that carries "Not for me". {@link personFullList} therefore
 * hands on those same plain moments and nothing else: the two properties FR-016 names are not
 * re-implemented here, they are what you get by passing `view=all`'s moments to the component that
 * already behaves that way.
 * </p>
 *
 * <h3>036 T021: the calendar -- the counts, and what may be picked</h3>
 * <p>
 * The last section of this file is the rest of `data-model.md`'s "Calendar and arrows": the counts
 * the Journal's calendar sheet is given ({@link calendarCounts}) and which of its periods may be
 * picked with no count on them ({@link calendarPeriodOpen}), for FR-021, FR-022 and FR-027. It
 * takes no new input -- the same `shown`, the same `byColumn`, and the overview reads
 * `useSameYearData` already hands out -- and it is where `035-same-year-web`'s not-yet-shipped
 * `monthCounts` is told apart from a month that is genuinely empty. Read that section's own banner
 * before changing anything in it.
 * </p>
 *
 * <h3>036 T028: the shared map -- whose places, where they coincide, and which are areas</h3>
 * <p>
 * The last section of this file is the whole of FR-012 as data: one entry per shown person per
 * place among their photos of the shown period ({@link mapPlaces}), and whether there is any map
 * to choose at all ({@link mapHasPlaces}). It draws nothing -- `sy/SameYearMap.js` (T029) is what
 * turns an entry into a face, a circle and a tap -- and it takes no new input either: the same
 * `shown` and the same photos of the shown period {@link mediaByColumn} already hands out. Read
 * that section's own banner before changing anything in it.
 * </p>
 */

import { monthKey } from '../../../utils/calendarModel';
import {
  formatMomentDate,
  galleryItemsFromMoments,
  groupByMonthWithSometime,
  mapPinsFromGallery,
} from '../timelineModel';
import {
  timelineNothingSavedText,
  timelineDiedInYearText,
  timelineMemoriesCountLineText,
  timelineSameYearAndMoreText,
  timelineShortName,
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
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
 * The calendar year, month (1-12) and day a stored civil date falls in, read by regex -- never
 * through a `Date`, for the reason this file's header explains. `null` for anything that is not
 * a `YYYY-MM-DD` (or a full ISO instant, whose date half is the civil day it was stored for), so
 * a malformed value is left out of every period rather than guessed into one.
 *
 * <p>
 * `day` is T004's own addition, for ordering a person's photos within a month (FR-009) -- the
 * same single match the month already came out of, rather than a second date regex in this file.
 * </p>
 */
function civilYearMonthOf(dateValue) {
  if (typeof dateValue !== 'string') return null;
  const match = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > MONTHS_IN_YEAR) return null;
  return { year: Number(match[1]), month, day: Number(match[3]) };
}

/** A year the backend actually knows: its `BirthYear`/`DeathYear` are plain ints and write the
 * literal `0` to mean "unknown", the same sentinel `PeopleRail.js`'s `!person?.birthYear` guard
 * and `timelineModel.js`'s `yearHeaderLine` already read that way. Exported since 041 T003, for
 * a caller resolving a birth year the same way this file always has (`SameYear.js`, building the
 * per-column props `sy/SameYearPhotos.js` now takes instead of assuming one shared year). */
export function knownYear(value) {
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

/**
 * 041 T001 -- the one normalisation every rule below that used to take "the open year" (one value
 * shared by whoever is on screen) now reads its year through: `year` may still be a plain number,
 * which is Same year's own case and exactly what every 036 caller already passes (research R4:
 * "Same year gives all the same year") -- `yearFor` then ignores the `person` it is handed and
 * answers that one number for everybody, so nothing below needs to tell the two calling
 * conventions apart. Or `year` may be a function of one shown person, `yearFor(person)` --
 * data-model.md's "Year for age N": `birthYear + N`, or `null` for a person not yet that age or
 * not read -- which is what Same age (041) will hand over once it exists.
 *
 * <p>
 * `null` out of a function, or anything that is not a plain integer either way, reads as "this
 * person's year is not known" -- not born yet, not read, or whatever the caller's own `yearFor`
 * decided -- and every rule below that asks for a year treats that exactly as it already treats
 * the open year being absent: nothing to group a "Sometime" label under, nothing for a date to
 * match.
 * </p>
 *
 * <p>
 * Exported since 041 T002 for `useSameYearData.js`, which resolves each shown person's own read
 * year the same way, one level up from the rules in this file -- the same reason this file states
 * for not re-implementing a rule rather than importing it.
 * </p>
 */
export function yearFor(year, person) {
  if (typeof year === 'function') {
    const value = year(person);
    return Number.isInteger(value) ? value : null;
  }
  return Number.isInteger(year) ? year : null;
}

/**
 * 041 T003 -- the age-and-year segment of a person's own row ("age 27", and -- once a caller
 * hands it the resolved year -- "27 · 1993"'s own first half), moved here so that both the
 * component that draws it by default (`sy/SameYearPhotos.js`) and a caller building it for
 * itself (`SameYear.js` today, Same age's own caller next) apply the exact same rule rather than
 * two copies that could drift apart.
 *
 * <p>
 * Empty -- never a line with a missing or an impossible number in it -- in the same three cases
 * `sy/SameYearPhotos.js`'s row building has always kept: no birth year the backend knows, no
 * year to show the age for, and any year before the birth year ("No age MUST show for a year
 * before the birth year"). The birth year itself is also empty, matching
 * `timelineModel.yearHeaderLine`'s own "age 0" is said nowhere in this app.
 * </p>
 *
 * @param {number} [birthYear] `0`, absent or not an integer means unknown
 * @param {number} [year] the year to show the age for
 * @returns {string} `"age 27"`, or `''`
 */
export function ageText(birthYear, year) {
  const birth = knownYear(birthYear);
  if (birth === null || !Number.isInteger(year)) return '';
  if (year <= birth) return '';
  return `age ${year - birth}`;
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

/**
 * 036 T027 -- <b>the other reading of `only`</b>: every <i>chosen</i> person, each with their
 * column, whoever is being shown alone.
 *
 * <p>
 * `only` means two different things to two different parts of the year page, and
 * `useSameYearPlace.js`'s own judgment call states both. The list, the large photo and the map
 * <b>collapse</b> to the one person -- that is {@link shownColumns}, and it is FR-017's "list and
 * photos limited to that person". The <b>photo rows do not</b>: FR-017 and User Story 6 Scenario 4
 * say "the other <i>chosen</i> rows are dimmed", and a dimmed row is still a drawn row, so there
 * has to be an answer that `only` does not collapse. This is that answer; `only` then names the
 * single row that is <i>not</i> dimmed, and `null` means none is.
 * </p>
 *
 * <p>
 * It is `shownColumns(columns, chosen, null)` -- the same chosen-people rule, FR-003's floor and
 * all -- with one fail-safe of its own: a person shown alone who is somehow <b>not</b> chosen is
 * drawn anyway, in their own column. No tap that exists can produce that state (only a chosen
 * person has a card or a face to tap, and leaving the person shown alone out of the chosen set
 * clears `only`), and refusing it here means the rows can never come out with no undimmed row
 * among them.
 * </p>
 *
 * @param {Array<object|null>} columns
 * @param {Array<boolean>} chosen
 * @param {number|null} only
 * @returns {Array<{column: number, person: object}>} in column order
 */
export function chosenColumns(columns, chosen, only) {
  const picked = shownColumns(columns, chosen, null);

  const onlyPerson = personAt(columns, only);
  if (!onlyPerson || picked.some((entry) => entry.column === only)) return picked;

  return [...picked, { column: only, person: onlyPerson }]
    .sort((left, right) => left.column - right.column);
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

// =============================================================================================
// The open year (T004). FR-009, FR-010, FR-013 to FR-016, FR-018.
// =============================================================================================

/** `groupByMonthWithSometime`'s own key for the "Sometime in {year}" group -- that function's
 * contract, named here so that this file's placement rule and its grouping can never disagree
 * about the one group that is not a month. Exported for T007's `useSameYearPlace.js`, which has to
 * tell a tapped "Sometime in {year}" heading from a tapped month without a second copy of the
 * string. */
export const SOMETIME = 'sometime';

/** The one entry of `byColumn` a column has, or an empty one -- an array and an object keyed by
 * column index are both read the same way, and a person whose two reads have not both landed yet
 * is simply a person with fewer fields (see this file's header). */
function dataAt(byColumn, column) {
  return (byColumn && byColumn[column]) || {};
}

/** A picked month, or `null` for the whole year. Anything that is not 1-12 is the whole year:
 * FR-023's month is only ever one of twelve, and a stray value must not empty the page.
 *
 * <p>
 * Exported for T007's `useSameYearPlace.js`, which is where a month is actually <i>picked</i>
 * (FR-023, FR-024) and must store the same twelve values this file reads -- one rule for "a month",
 * not one in the state container and another in the model that reads it.
 * </p>
 */
export function pickedMonth(month) {
  return Number.isInteger(month) && month >= 1 && month <= MONTHS_IN_YEAR ? month : null;
}

/**
 * Which group of `data-model.md`'s "Where a listed item sits" a stored date belongs to: the month
 * number 1-12, or {@link SOMETIME}.
 *
 * <p>
 * Year precision is {@link SOMETIME} by FR-015 ("A memory dated only to the year MUST be under
 * 'Sometime in <year>' and in no month"), and so is a date that cannot be read at all -- it is not
 * known to be in any month, and guessing it into one would move a memory to a month it never had.
 * </p>
 *
 * <p>
 * <b>The month is read out of the date itself and the year is not consulted. That is a new
 * judgement for Same Year, not an inherited behaviour</b> -- do not read it as settled precedent.
 * It reuses `groupByMonthWithSometime`'s (033 T003) month-only grouping, but that function has only
 * ever been given moments already scoped to one open year (`ShowAllList.js`, `view=all`), where
 * which year a month belonged to could not come up; `HighlightList.js` groups nothing. So no row's
 * event date has been month-grouped across a year boundary anywhere in this app before, and Same
 * Year's {@link listGroups} is the first place the question arises at all.
 * </p>
 *
 * <p>
 * <b>Open product question, flagged rather than silently resolved:</b> a trip that began on 30
 * December of the previous year and ran into January of the shown one is placed here under
 * December, the month it began -- which puts it at the bottom of this year's December, months away
 * from the January days it actually covers. Whether that is what a person expects is a product
 * decision, not something this file can settle; it needs an answer before anyone builds on this
 * placement.
 * </p>
 */
function groupKeyOf(dateValue, datePrecision) {
  if (!datedToAMonth(datePrecision)) return SOMETIME;
  const when = civilYearMonthOf(dateValue);
  return when === null ? SOMETIME : when.month;
}

/**
 * How a stored date sorts within its group: `yyyymmdd` as one number, and the largest possible
 * number for a year-only or unreadable date, which is what puts those last (FR-009: "from January
 * to December, year-only memories last").
 */
function daySortKey(dateValue, datePrecision) {
  if (!datedToAMonth(datePrecision)) return Number.MAX_SAFE_INTEGER;
  const when = civilYearMonthOf(dateValue);
  if (when === null) return Number.MAX_SAFE_INTEGER;
  return (when.year * 10000) + (when.month * 100) + when.day;
}

// ---------------------------------------------------------------------------------------------
// FR-009: a person's photos and videos for the shown period.
// ---------------------------------------------------------------------------------------------

/** FR-009 says "every photo and video", and T004's own brief says no voice notes: a recording is
 * a `kind: 'audio'` media item (`MediaApi.js`'s own `AUDIO`), and the photo row has nothing to
 * draw for one. An allowlist rather than a deny-list, so a kind this app has never seen cannot
 * appear in the photo row either -- `galleryItemsFromMoments` already defaults a missing kind to
 * `'photo'`, so the older, stills-only entries are unaffected. */
const SHOWN_MEDIA_KINDS = ['photo', 'video'];

/**
 * One photo or video's own identity, stable across periods -- what the per-person selection is
 * kept as (FR-010: "Each row MUST keep its own selection", and a month change keeps the selected
 * item when the new period still holds it).
 *
 * <p>
 * The memory it belongs to, then the item's own id; its url where the server sent no id, and its
 * position within its own memory where it has neither. <b>Never the item's position in the
 * period's list</b>, which is the whole point: that position changes with the period, and a key
 * built from it could not survive the month change FR-010 requires it to survive.
 * </p>
 */
export function sameYearMediaKey(item) {
  if (!item) return null;
  const own = item.id
    || item.url
    || (Number.isInteger(item.mediaIndex) ? `#${item.mediaIndex}` : '#?');
  return `${item.entryId || '?'}::${own}`;
}

/**
 * One memory's own photos and videos, in the order they are stored on it.
 *
 * <p>
 * <b>Why this calls `galleryItemsFromMoments` once per media item.</b> That function (033 T003) is
 * where the shape of a gallery item lives -- its place (the item's own, falling back to the
 * memory's), its caption, its date and precision, its entry, its author -- and it already bridges
 * the older, stills-only `photos` field, bare strings included. It is reused here rather than
 * copied, so that a field added to a gallery item later reaches Same Year too. But it sorts the
 * items it is given photo-before-video-before-audio <i>across the whole gallery</i>, and T004's own
 * brief requires the opposite within a memory: "items within a memory kept in their stored order".
 * Handing it one item at a time is what keeps both -- there is nothing for its sort to reorder --
 * and it is why the loop below rebuilds the one-item memory in whichever of the two fields the
 * original used.
 * </p>
 */
function mediaItemsOfMemory(memory, authorOf) {
  const hasMedia = Array.isArray(memory?.media) && memory.media.length > 0;
  const stored = hasMedia ? memory.media : (Array.isArray(memory?.photos) ? memory.photos : []);

  const items = [];
  stored.forEach((raw, mediaIndex) => {
    const oneOnly = hasMedia
      ? { ...memory, media: [raw] }
      : { ...memory, media: undefined, photos: [raw] };
    const [item] = galleryItemsFromMoments([oneOnly], authorOf);
    if (!item) return;
    if (!SHOWN_MEDIA_KINDS.includes(item.kind)) return;
    items.push({ ...item, mediaIndex, key: sameYearMediaKey({ ...item, mediaIndex }) });
  });
  return items;
}

/**
 * FR-009: "every photo and video of the shown period that the viewer may see, from January to
 * December, year-only memories last" -- one person's, in the one order the large photo's ‹ ›
 * (FR-010), its position line and the full-screen viewer (FR-011) all read.
 *
 * <p>
 * Memories are ordered by their stored civil date, with year-only ones (and any date that cannot
 * be read at all) last; the items within one memory stay in their stored order; and a voice note
 * is not a photo or a video, so it is not here ({@link SHOWN_MEDIA_KINDS}).
 * </p>
 *
 * <p>
 * <b>FR-030 needs nothing re-checked here.</b> `moments` is `view=all`'s own answer, which the
 * server has already filtered to what this viewer may see -- the same reason
 * {@link yearHasSomething} re-checks nothing about the overview's `momentCount`. What this
 * function must not do is invent an item the read did not contain, and it does not.
 * </p>
 *
 * <p>
 * <b>No open year is taken, and none is re-checked.</b> `moments` is one year's own read, and the
 * list's own grouping reads a month out of a date without consulting the year ({@link groupKeyOf});
 * a year filter here and not there would let the photo row and the list disagree about the same
 * memory, which is worse than either rule on its own.
 * </p>
 *
 * @param {object} [input]
 * @param {Array<object>} [input.moments] that person's memories of the open year (`view=all`)
 * @param {number|null} [input.month] the picked month 1-12, or `null`/absent for the whole year.
 *   A picked month holds no year-only memory at all (FR-015).
 * @param {(moment: object) => object|null} [input.authorOf] forwarded to
 *   `galleryItemsFromMoments`, for a gallery that mixes several people's memories
 * @returns {Array<object>} gallery items, each with its own `key` ({@link sameYearMediaKey})
 */
export function personMedia(input) {
  const { moments, month, authorOf } = input || {};
  const wanted = pickedMonth(month);

  const ordered = (Array.isArray(moments) ? moments : [])
    .map((memory, order) => ({
      memory,
      order,
      group: groupKeyOf(memory?.date, memory?.datePrecision),
      day: daySortKey(memory?.date, memory?.datePrecision),
    }))
    .filter((entry) => (wanted === null ? true : entry.group === wanted))
    // `order` is the explicit tie-break rather than a reliance on the engine's sort being stable:
    // two memories of the same day keep the order the read delivered them in.
    .sort((a, b) => (a.day - b.day) || (a.order - b.order));

  const items = [];
  for (const entry of ordered) items.push(...mediaItemsOfMemory(entry.memory, authorOf));
  return items;
}

/**
 * {@link personMedia} for every shown person at once, keyed by column -- what the large photo
 * (FR-008), the rows (FR-009) and the selection (FR-010) all read, and the one place the shown
 * period is applied to everybody.
 *
 * <p>
 * A column that is not shown gets no entry at all, rather than an empty one: FR-007 makes the
 * choice of people apply to everything on the page, and an empty list and "not shown" are
 * different things to {@link reconcileSelection}, which leaves a person it was given no items for
 * exactly as it found them.
 * </p>
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown] {@link shownColumns}' own answer
 * @param {Array<object>|object} [input.byColumn] see this file's header
 * @param {number|null} [input.month] the picked month, or `null` for the whole year
 * @param {(moment: object) => object|null} [input.authorOf]
 * @returns {Object<number, Array<object>>}
 */
export function mediaByColumn(input) {
  const { shown, byColumn, month, authorOf } = input || {};
  const out = {};
  for (const entry of Array.isArray(shown) ? shown : []) {
    if (!entry || !Number.isInteger(entry.column)) continue;
    out[entry.column] = personMedia({
      moments: dataAt(byColumn, entry.column).moments,
      month,
      authorOf,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// FR-010: the per-person selection, and whose photo is large (data-model.md's `selection`).
// ---------------------------------------------------------------------------------------------

/**
 * `data-model.md`'s `selection`: "per person, the chosen photo; and whose photo is large".
 * `keys` is one {@link sameYearMediaKey} per column (`null` for a person with nothing to show),
 * which is FR-010's "Each row MUST keep its own selection"; `largeColumn` is whose photo the one
 * large photo is.
 */
export const EMPTY_SELECTION = Object.freeze({ keys: Object.freeze({}), largeColumn: null });

/** The selection as an object, for a caller that has none yet. */
function asSelection(selection) {
  return selection && typeof selection === 'object' ? selection : EMPTY_SELECTION;
}

/** The key one column has selected, or `null`. */
function keyAt(selection, column) {
  const keys = asSelection(selection).keys;
  const value = keys ? keys[column] : null;
  return value === undefined ? null : value;
}

/** A selection with one column's key changed, everything else untouched. */
function withKey(selection, column, key, largeColumn) {
  const base = asSelection(selection);
  return {
    keys: { ...(base.keys || {}), [column]: key === undefined ? null : key },
    largeColumn: largeColumn === undefined ? (base.largeColumn ?? null) : largeColumn,
  };
}

/**
 * FR-010: "At first it MUST be the reader's, or, if the reader has none or is not chosen, the
 * first chosen person's who has one." Which column owns the one large photo.
 *
 * <p>
 * The reader is the person the overview marks `isSelf` (the same flag `timelineModel.js`'s own
 * `yearHeaderLine` reads), not column 0 -- Same year's columns are a family line, and a window
 * moved further back may not hold the reader at all.
 * </p>
 *
 * <p>
 * <b>With nobody holding a photo it is still the first shown column</b>, not nothing: FR-026
 * requires somebody's row to say there are none ("Someone with memories but no photos or videos in
 * the period MUST have their row say so"), and FR-018 is explicit that a person with no photos can
 * be the current one ("A row with no photos makes its owner current and says there are none") --
 * so the large photo's place belongs to somebody, who says it is empty. `null` only when nobody is
 * shown at all.
 * </p>
 *
 * @param {Array<{column: number, person: object}>} shown in column order ({@link shownColumns})
 * @param {Object<number, Array<object>>} media {@link mediaByColumn}'s own answer
 * @returns {number|null}
 */
export function firstLargeColumn(shown, media) {
  const entries = (Array.isArray(shown) ? shown : []).filter(
    (entry) => entry && Number.isInteger(entry.column),
  );
  if (entries.length === 0) return null;

  const hasPhoto = (column) => (
    media && Array.isArray(media[column]) ? media[column].length : 0
  ) > 0;

  const reader = entries.find((entry) => entry.person?.isSelf === true);
  if (reader && hasPhoto(reader.column)) return reader.column;

  const anyone = entries.find((entry) => hasPhoto(entry.column));
  return anyone ? anyone.column : entries[0].column;
}

/**
 * The selection made to fit the period now on screen -- FR-010's "survives a month change", read
 * the one way that sentence can be read safely: <b>each person keeps the item they had selected
 * when the new period still holds it, and falls back to their own first item when it does not.</b>
 *
 * <p>
 * Three deliberate choices:
 * </p>
 * <ul>
 *   <li><b>A column this was given no items for is left exactly as it was.</b> That is a person
 *   who is not shown right now ({@link mediaByColumn} gives no entry for one), and FR-029 keeps
 *   their place for when they are chosen again -- told apart from a person who is shown and simply
 *   has nothing this period, who ends up with `null`.</li>
 *   <li><b>The large person stays the large person</b> for as long as they are shown, even when
 *   the new period holds no photo of theirs: the alternative is the page handing the large photo to
 *   somebody else because a month was picked, which nobody asked for. Their part of the page says
 *   there are none instead (FR-026), the same thing FR-018 already does for a row with no photos.
 *   Only a large person who is no longer shown at all hands it on, to
 *   {@link firstLargeColumn}.</li>
 *   <li><b>The selection it was given is returned unchanged, by identity, when nothing needed
 *   changing</b> -- the same contract {@link normalizeChosen} already keeps, so a caller setting
 *   this from an effect settles instead of setting a fresh object on every render.</li>
 * </ul>
 *
 * @param {{keys?: object, largeColumn?: number|null}|null} selection
 * @param {Array<{column: number, person: object}>} shown {@link shownColumns}' own answer
 * @param {Object<number, Array<object>>} media {@link mediaByColumn}'s own answer
 */
export function reconcileSelection(selection, shown, media) {
  const base = asSelection(selection);
  const keys = { ...(base.keys || {}) };
  const byColumn = media || {};
  let changed = false;

  for (const column of Object.keys(byColumn)) {
    const items = Array.isArray(byColumn[column]) ? byColumn[column] : [];
    const current = keyAt(base, column);
    const stillThere = current !== null && items.some((item) => item?.key === current);
    const next = stillThere ? current : (items.length > 0 ? items[0].key : null);
    if (next !== current) {
      keys[column] = next;
      changed = true;
    }
  }

  const stillShown = new Set(
    (Array.isArray(shown) ? shown : [])
      .filter((entry) => entry && Number.isInteger(entry.column))
      .map((entry) => entry.column),
  );
  let largeColumn = Number.isInteger(base.largeColumn) ? base.largeColumn : null;
  if (largeColumn === null || !stillShown.has(largeColumn)) {
    const next = firstLargeColumn(shown, byColumn);
    if (next !== largeColumn) {
      largeColumn = next;
      changed = true;
    }
  }

  if (!changed && selection && typeof selection === 'object') return selection;
  return { keys, largeColumn };
}

/**
 * What one person's part of the photo area is showing: the selected item, its position within that
 * person's own photos and how many there are (FR-008's "position and ‹ ›").
 *
 * <p>
 * A selection that no longer matches anything falls back to the first item rather than to nothing,
 * so a stale key can never leave the large photo blank -- the same fallback
 * {@link reconcileSelection} would apply, applied again at the point of reading so that the two
 * can never disagree for a render.
 * </p>
 *
 * @returns {{index: number, item: object|null, key: string|null, count: number}} `index` is -1 and
 *   `item` null only for a person with no photos or videos in the period at all.
 */
export function selectedMedia(selection, column, items) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return { index: -1, item: null, key: null, count: 0 };

  const current = keyAt(selection, column);
  const found = list.findIndex((item) => item?.key === current);
  const index = found < 0 ? 0 : found;
  return { index, item: list[index], key: list[index]?.key ?? null, count: list.length };
}

/**
 * 036 T030 -- <b>a photo caption's date, without the year the page already says.</b>
 *
 * <p>
 * `timelineModel.formatMomentDate` -- which a person's own year page uses, unchanged, and must
 * keep using (FR-031) -- words a day-precision date as "8 Jan 2019". On Same year the year is
 * already in 26-point type at the top of the page and again in the footer ("The whole of 2019"),
 * and both approved states that show a caption word it without one: the `year` state's large
 * photo reads "New Year breakfast · 8 Jan", and the full-screen `photo` state reads "You · 8 Jan
 * · Amman". So this drops the open year, and only the open year, from the end of the formatted
 * date.
 * </p>
 *
 * <p>
 * <b>It drops nothing else.</b> A year-precision memory's date <i>is</i> the year -- the approved
 * `sometime` state reads "Yusuf · 2019 · Salt" -- so it is left exactly as it is; a date from some
 * other year (which the shown period cannot produce today, but a future caller might) keeps its
 * year, because a date that silently claimed to be in the open year would be worse than a
 * redundant one. Only a trailing " {year}" that matches is removed, never a year appearing
 * anywhere else in the text.
 * </p>
 *
 * @param {string} dateValue the stored civil date
 * @param {string} datePrecision `'day'`, `'month'` or `'year'`
 * @param {number} year the open year
 * @returns {string} "8 Jan", "January", "2019", or `''` for a date that cannot be worded
 */
export function captionDateText(dateValue, datePrecision, year) {
  const full = formatMomentDate(dateValue, datePrecision);
  if (!full || !Number.isInteger(year)) return full;
  if (datePrecision === 'year') return full;
  const suffix = ` ${year}`;
  return full.endsWith(suffix) ? full.slice(0, -suffix.length) : full;
}

/**
 * FR-010: "‹ › on the large photo MUST move within one person's photos and wrap at the ends."
 *
 * <p>
 * One column's own list, one step at a time, round the ends in both directions. It never changes
 * whose photo is large and never touches anybody else's selection: the arrows belong to the large
 * photo, and the large photo already belongs to a person.
 * </p>
 *
 * <h3>⚠ Fix round 1 (final review, Important): a step is taken from the photo actually on screen</h3>
 * <p>
 * A selection that matches nothing in this period used to land on the first item -- which read as
 * harmless ("there is nowhere to step from") and was not, because {@link selectedMedia} is already
 * <i>showing</i> the first item for exactly the same reason. The two fallbacks were each correct
 * alone and wrong together: the first ‹ or › after a year or month change wrote the key of the
 * photo already on screen, so nothing visibly moved, and the display only began to move on the
 * second press. A reader's ordinary path -- step a year, then step a photo -- lost a press every
 * time (FR-010).
 * </p>
 * <p>
 * So a key that matches nothing steps from <b>index 0</b>, the position
 * {@link selectedMedia} falls back to, rather than landing on it: › goes to the second item and ‹
 * wraps to the last, exactly as they would from a selection that had been reconciled. Where the key
 * does match, nothing about this changes. This is the point-of-read half of the fix; the state half
 * is `SameYearPhotos`' own `onReconcile` report, which keeps the stored key from going stale in the
 * first place -- both are kept, because the arrows must behave the same way in the render before an
 * effect has run as in the one after it.
 * </p>
 *
 * @param {object} selection
 * @param {number} column whose photos the arrows are moving through
 * @param {Array<object>} items that person's own photos and videos for the period
 * @param {number} step `1` for ›, `-1` for ‹
 */
export function stepSelection(selection, column, items, step) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) return asSelection(selection);

  const current = keyAt(selection, column);
  const found = list.findIndex((item) => item?.key === current);
  const move = Number.isInteger(step) ? step : 0;
  // `selectedMedia`'s own fallback, as the position to step *from*: a key matching nothing is
  // being drawn as item 0, so the step is counted from 0 rather than ending there.
  const from = found < 0 ? 0 : found;
  const index = (((from + move) % list.length) + list.length) % list.length;

  const next = list[index]?.key ?? null;
  if (next === current) return asSelection(selection);
  return withKey(selection, column, next);
}

/**
 * One named photo or video becomes its owner's selected one, and its owner the large one -- the
 * single move behind tapping a map pin (FR-012: "Tapping a face MUST make that person's photo from
 * there the shown one"), closing the full-screen viewer (FR-011: "Closing MUST leave the photo
 * last viewed as the large photo") and {@link tapRow}'s own selection of a row's first photo
 * (FR-018).
 */
export function selectMedia(selection, column, key) {
  return withKey(selection, column, key ?? null, column);
}

/**
 * FR-010: "Tapping a face or name in a row MUST make the large photo theirs, or say why they have
 * none."
 *
 * <p>
 * Theirs means their own selection, kept when the period still holds it and their first item
 * otherwise -- the same rule {@link reconcileSelection} applies, so a face tapped twice does not
 * move the photo on. A person with no photos or videos in the period still becomes the large one
 * (FR-026 needs somebody's part of the page to say there are none) and `noPhotosNote` is what says
 * so, T002's own wording rather than a second phrase invented here.
 * </p>
 *
 * @returns {{selection: object, hasPhotos: boolean, noPhotosNote: string}}
 */
export function focusPerson(selection, column, items) {
  const list = Array.isArray(items) ? items : [];
  const current = keyAt(selection, column);
  const stillThere = current !== null && list.some((item) => item?.key === current);
  const key = stillThere ? current : (list.length > 0 ? list[0].key : null);

  return {
    selection: withKey(selection, column, key, column),
    hasPhotos: list.length > 0,
    noPhotosNote: list.length > 0 ? '' : TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT,
  };
}

// ---------------------------------------------------------------------------------------------
// FR-013 to FR-015: the memory list's month groups -- data-model.md's "Where a listed item sits".
// ---------------------------------------------------------------------------------------------

/**
 * Where one highlight sits, as its own stored date and precision: a memory's own date, and an
 * event's own (`data-model.md`: a life event under "its date's month", a trip under "the month it
 * starts", which is the trip event's own date). The three kinds are told apart exactly as
 * `HighlightList.js` and `momentsFromHighlights` already tell them apart -- `kind === 'moment'`
 * first, then the event -- rather than on a second reading of the same shape.
 */
function highlightPlacement(highlight) {
  if (highlight?.kind === 'moment' && highlight.moment) {
    return {
      date: highlight.moment.date ?? null,
      datePrecision: highlight.moment.datePrecision || 'day',
    };
  }
  const event = highlight?.event || {};
  return { date: event.date ?? null, datePrecision: event.precision || 'day' };
}

/**
 * One listed highlight's key. `highlightKey` in `HighlightList.js` (033 T011) is the same fallback
 * chain -- the memory's entry, then the reason's dismiss key, then the position -- and cannot be
 * imported here, since that file is a React component and this module pulls in no React (see this
 * file's header). The column is prefixed because Same Year lists three people's highlights in one
 * list, where two people's positional fallbacks would otherwise collide on `h-0`.
 */
function listRowKey(column, highlight, index) {
  const own = highlight?.moment?.entryId || highlight?.reason?.dismissKey || `h-${index}`;
  return `${column}::${own}`;
}

/** A placement-only date for a count line, which has no date of its own: the first of the month it
 * belongs to, read by `groupByMonthWithSometime` for its month and nothing else. The row itself
 * carries no date, so this never reaches a screen. */
function firstOfMonth(year, month) {
  const safeYear = String(Number.isInteger(year) ? year : 2000).padStart(4, '0');
  return `${safeYear}-${String(month).padStart(2, '0')}-01`;
}

/**
 * The memory list (FR-013 to FR-015): every shown person's highlights under month headings,
 * January to December, with "Sometime in {year}" last, and a count line wherever a person has
 * memories in a group and no highlight of their own in it.
 *
 * <p>
 * <b>The grouping is `groupByMonthWithSometime` (033 T003), not a second one.</b> Both halves go
 * through it: the rows themselves, and -- per person -- that person's own memories, whose groups
 * are what the count lines count. That is deliberate: a count line must name exactly as many
 * memories as the list it opens will show ({@link personFullList} groups the same memories with the
 * same function), and the month headings must be the same headings, in the same order, with the
 * same "Sometime in {year}" label as a person's own year page.
 * </p>
 *
 * <p>
 * <b>Order within a group</b> is `data-model.md`'s: dated items (highlights) are in date order, on
 * the same date in column order -- which holds across different people's highlights too, never
 * grouped by person first (see the "orders a month's items by date" test below). <b>036 docsync
 * 036-Q1.3: a count line has no date of its own</b>, so it is spliced in afterwards, at the first
 * highlight whose column comes after its own (or last in the group when none does) -- which is
 * what keeps it in the column position the approved pictures draw it in (a reader's own
 * highlight, then a middle column's count line, then a third column's later highlight) rather
 * than always after every highlight in the group regardless of column. This is built as two
 * explicit passes per group, never one `sort` over highlights and count lines together: a
 * comparator that falls back to column whenever either side is a count line is not transitive
 * (two highlights can disagree with a count line's column in opposite directions), so it is not a
 * valid sort order at all once a month has more than one highlighted column.
 * </p>
 *
 * <p>
 * Two edges worth stating, because they pull in opposite directions and both are deliberate:
 * </p>
 * <ul>
 *   <li><b>A highlight whose date cannot be read is kept</b>, under "Sometime in {year}"
 *   ({@link groupKeyOf}) -- the server picked it, and dropping the row would hide a memory
 *   altogether.</li>
 *   <li><b>A memory whose date cannot be read is counted nowhere</b>, because
 *   `groupByMonthWithSometime` leaves it out of every group -- which is what keeps a count line
 *   equal to the list it opens, and is what a person's own year page already does with it.</li>
 * </ul>
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown] {@link shownColumns}' own answer
 * @param {Array<object>|object} [input.byColumn] see this file's header
 * @param {number|((person: object) => number|null)} [input.year] the open year, for the
 *   "Sometime in {year}" label -- a plain number (Same year's own case), or {@link yearFor}'s own
 *   `yearFor(person)` for a caller giving each person their own (041 T001). Read per entry below,
 *   via {@link yearFor}.
 * @returns {Array<{key: number|'sometime', label: string, items: Array<object>}>} each item either
 *   `{type: 'highlight', key, column, person, highlight, date, datePrecision, monthKey}` or
 *   `{type: 'count', key, column, person, count, text, monthKey}`
 */
export function listGroups(input) {
  const { shown, byColumn, year } = input || {};
  const carriers = [];
  // The year behind the merged "Sometime" label below, which has no one person of its own once
  // a month can hold several people's rows -- the first shown entry's own year, exactly the
  // single shared year every 036 caller already passes when `year` is a plain number (so the
  // label is unchanged for Same year), and a placeholder for a caller giving different years per
  // person until a later task (T004) draws that label itself, per person, from its own caller.
  let labelYear = null;
  let sawEntry = false;

  for (const entry of Array.isArray(shown) ? shown : []) {
    if (!entry || !Number.isInteger(entry.column)) continue;
    const { column, person } = entry;
    const data = dataAt(byColumn, column);
    const personYear = yearFor(year, person);
    if (!sawEntry) {
      labelYear = personYear;
      sawEntry = true;
    }

    const withHighlight = new Set();
    (Array.isArray(data.highlights) ? data.highlights : []).forEach((highlight, index) => {
      const { date, datePrecision } = highlightPlacement(highlight);
      const group = groupKeyOf(date, datePrecision);
      withHighlight.add(group);
      carriers.push({
        // What `groupByMonthWithSometime` reads. A date it could not place is carried at year
        // precision, so that it lands in "Sometime in {year}" instead of being dropped; the row
        // below keeps the date exactly as it was stored.
        date,
        datePrecision: group === SOMETIME ? 'year' : datePrecision,
        rank: 0,
        day: daySortKey(date, datePrecision),
        column,
        order: index,
        row: {
          type: 'highlight',
          key: listRowKey(column, highlight, index),
          column,
          person,
          highlight,
          date,
          datePrecision,
          monthKey: group,
        },
      });
    });

    const memoryGroups = groupByMonthWithSometime(
      Array.isArray(data.moments) ? data.moments : [],
      personYear,
    );
    for (const group of memoryGroups) {
      if (group.items.length === 0) continue;
      if (withHighlight.has(group.key)) continue;
      const isSometime = group.key === SOMETIME;
      carriers.push({
        date: firstOfMonth(personYear, isSometime ? 1 : group.key),
        datePrecision: isSometime ? 'year' : 'month',
        rank: 1,
        day: Number.MAX_SAFE_INTEGER,
        column,
        order: 0,
        row: {
          type: 'count',
          key: `count::${column}::${group.key}`,
          column,
          person,
          count: group.items.length,
          // 036 T030: the reader is "You", never their own recorded name -- the approved
          // `quiet-month` state draws "You: 2 memories →" beside "Sami: 2 memories →". One rule
          // for the whole feature (`timelineShortName`), so no two lines of one page can disagree
          // about what to call the person reading it.
          text: timelineMemoriesCountLineText(timelineShortName(person), group.items.length),
          monthKey: group.key,
        },
      });
    }
  }

  // 036 docsync 036-Q1.3: a count line has no date of its own, so it cannot simply take part in
  // one date-ordered sort across the whole feature -- a single comparator that falls back to
  // column whenever either side is a count line is not transitive (two dated highlights can
  // disagree with a count line's column in opposite directions), so this is built in two
  // explicit passes per month group instead, never a single `sort` over every carrier at once:
  // each group's highlights are sorted by date exactly as before (preserving "orders a month's
  // items by date, and by column where the date is the same" across different people's
  // highlights, untouched), and then each of that same group's count lines -- having no date --
  // is spliced in at the first highlight whose column is greater than its own, which is what
  // lets it fall into its own column's place between two other people's dated highlights, the
  // same as the approved pictures draw it, rather than always after every highlight regardless
  // of column.
  const byMonthKey = new Map();
  for (const carrier of carriers) {
    const key = carrier.row.monthKey;
    if (!byMonthKey.has(key)) byMonthKey.set(key, []);
    byMonthKey.get(key).push(carrier);
  }

  const ordered = [];
  for (const groupCarriers of byMonthKey.values()) {
    const highlights = groupCarriers
      .filter((carrier) => carrier.rank === 0)
      .sort((a, b) => (a.day - b.day) || (a.column - b.column) || (a.order - b.order));
    const counts = groupCarriers
      .filter((carrier) => carrier.rank === 1)
      .sort((a, b) => a.column - b.column);

    const merged = [...highlights];
    for (const count of counts) {
      const insertAt = merged.findIndex((carrier) => carrier.column > count.column);
      merged.splice(insertAt === -1 ? merged.length : insertAt, 0, count);
    }
    ordered.push(...merged);
  }

  return groupByMonthWithSometime(ordered, labelYear).map((group) => ({
    key: group.key,
    label: group.label,
    items: group.items.map((carrier) => carrier.row),
  }));
}

// ---------------------------------------------------------------------------------------------
// FR-016: "<name>: and N more", and the full list it opens.
// ---------------------------------------------------------------------------------------------

/** Every memory one person's highlights already account for, by entry: a memory highlight's own
 * entry, and every memory of a trip highlight -- `026`'s own `moreCount` counts a trip's memories
 * as among the highlights, and so does this. */
function entriesAmongHighlights(highlights) {
  const ids = new Set();
  for (const highlight of Array.isArray(highlights) ? highlights : []) {
    if (highlight?.kind === 'moment' && highlight.moment?.entryId) {
      ids.add(highlight.moment.entryId);
    }
    for (const member of Array.isArray(highlight?.tripMembers) ? highlight.tripMembers : []) {
      if (member?.entryId) ids.add(member.entryId);
    }
  }
  return ids;
}

/**
 * How many of one person's memories of the year are beyond those the list shows.
 *
 * <p>
 * The server's own `moreCount` first, because FR-013 ties this feature's idea of a highlight to a
 * person's own year page's, and that number is the same page's: "visible MEMORIES in the year that
 * are not among the highlights" (`026` `contracts/lifeline-highlights.md`). It is null on the
 * `all` read and on an older server, so there is a fallback -- derived from the very same boundary,
 * the `highlights` array itself, never from a second idea of what deserves to be a highlight.
 * </p>
 */
function beyondHighlightsCount(data) {
  if (Number.isInteger(data?.moreCount)) return data.moreCount;

  const moments = Array.isArray(data?.moments) ? data.moments : [];
  if (moments.length === 0) return 0;
  const shownAlready = entriesAmongHighlights(data?.highlights);
  return moments.filter((memory) => !(memory?.entryId && shownAlready.has(memory.entryId))).length;
}

/**
 * FR-016: "For each person with memories beyond those shown, the list MUST offer '<name>: and N
 * more'." One offer per shown person who has any, in column order, worded by T002.
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown]
 * @param {Array<object>|object} [input.byColumn]
 * @returns {Array<{column: number, person: object, count: number, text: string}>}
 */
export function andMoreOffers(input) {
  const { shown, byColumn } = input || {};
  const offers = [];

  for (const entry of Array.isArray(shown) ? shown : []) {
    if (!entry || !Number.isInteger(entry.column)) continue;
    const count = beyondHighlightsCount(dataAt(byColumn, entry.column));
    if (!Number.isInteger(count) || count <= 0) continue;
    // 036 T030: "You: and 2 more →" for the reader, as the approved `sometime` state draws it.
    const text = timelineSameYearAndMoreText(timelineShortName(entry.person), count);
    if (!text) continue;
    offers.push({ column: entry.column, person: entry.person, count, text });
  }

  return offers;
}

/**
 * FR-016's own list: "all of that person's memories of the year by month, with Back to
 * highlights", for the one person `showAllFor` names (`data-model.md`'s "the column whose full list
 * is open, with a starting month").
 *
 * <p>
 * <b>What it hands on is the plain `view=all` memories</b>, grouped by the same
 * `groupByMonthWithSometime` a person's own year page groups them with -- which is the whole of
 * FR-016's "as on a person's own year page: no reason labels and no 'Not for me' there". See this
 * file's header for why that is a property of handing `ShowAllList.js` what it already takes,
 * rather than anything this module has to strip.
 * </p>
 *
 * <p>
 * The list is always the whole year, never the picked month, which is FR-023's "the list MUST keep
 * the whole year"; the starting month only says where to open it -- the group a count line named
 * (FR-014: "a count line ... that opens their full list there"). A month with nothing in it, and no
 * month at all, open at the top.
 * </p>
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown]
 * @param {Array<object>|object} [input.byColumn]
 * @param {number|((person: object) => number|null)} [input.year] a plain number (Same year's own
 *   case), or `yearFor(person)` for a caller giving each person their own (041 T001) -- read for
 *   this one person via {@link yearFor}, since this list is always a single person's.
 * @param {{column: number, month?: number|'sometime'}|null} [input.showAllFor]
 * @returns {{column: number, person: object, year: number|null, moments: Array<object>,
 *   groups: Array<object>, startKey: number|'sometime'|null, startIndex: number|null,
 *   backText: string}|null} `null` when no full list is open, or when the person whose list it is
 *   is no longer among the shown people (FR-007: the choice of people applies to everything).
 */
export function personFullList(input) {
  const { shown, byColumn, year, showAllFor } = input || {};
  const column = showAllFor?.column;
  if (!Number.isInteger(column)) return null;

  const entry = (Array.isArray(shown) ? shown : []).find(
    (candidate) => candidate && candidate.column === column,
  );
  if (!entry) return null;

  const personYear = yearFor(year, entry.person);
  const data = dataAt(byColumn, column);
  const moments = Array.isArray(data.moments) ? data.moments : [];
  const groups = groupByMonthWithSometime(moments, personYear);

  const asked = showAllFor.month;
  const startKey = asked === SOMETIME || pickedMonth(asked) !== null ? asked : null;
  let startIndex = null;
  if (startKey !== null) {
    const found = groups.findIndex((group) => group.key === startKey);
    startIndex = found < 0 ? null : found;
  }

  return {
    column,
    person: entry.person,
    year: personYear,
    moments,
    groups,
    startKey,
    startIndex,
    backText: TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  };
}

// ---------------------------------------------------------------------------------------------
// FR-018: tapping a memory's or a trip's row.
// ---------------------------------------------------------------------------------------------

/** One listed row's own photos and videos, in this module's own order ({@link personMedia}): a
 * memory highlight's own, and every memory of a trip highlight. A declared life event has none,
 * the same reason `momentsFromHighlights` skips it. */
function rowMedia(highlight, authorOf) {
  if (highlight?.kind === 'moment' && highlight.moment) {
    return personMedia({ moments: [highlight.moment], authorOf });
  }
  return personMedia({
    moments: Array.isArray(highlight?.tripMembers) ? highlight.tripMembers : [],
    authorOf,
  });
}

/**
 * FR-018: "Tapping a memory's or trip's row MUST make its first photo its owner's shown photo,
 * keeping all of the period's photos, and changing the shown month if needed. A year-only row
 * returns to the whole year. A row with no photos makes its owner current and says there are
 * none."
 *
 * <p>
 * All four sentences, in one answer, because they are one move:
 * </p>
 * <ul>
 *   <li><b>the shown month</b> -- the row's own group ({@link groupKeyOf}): a year-only row returns
 *   to the whole year; a row in another month changes to that month, but <i>only while a month is
 *   picked at all</i>, since the whole year already holds the row's photos and there is nothing to
 *   change;</li>
 *   <li><b>the period's photos</b> -- all of its owner's, for the period that results, never just
 *   the tapped row's: "keeping all of the period's photos";</li>
 *   <li><b>the shown photo</b> -- the row's own first photo or video, in the same order the large
 *   photo's ‹ › will move through ({@link personMedia}), as long as the resulting period holds it;
 *   a trip's is the first of its own memories'. <b>Deliberately not `TripRow.js`'s own
 *   `firstTripPhoto`</b>, which is `galleryItemsFromMoments`' photo-before-video answer: FR-009's
 *   order is what the large photo and its position line show here, so "its first photo" is the
 *   first one shown, not the first still;</li>
 *   <li><b>a row with no photos</b> -- a declared life event, or a memory with nothing but text or
 *   a recording -- still makes its owner the large one, with `noPhotosNote` saying there are none,
 *   and leaves that owner's own selection where it was rather than dropping it.</li>
 * </ul>
 *
 * <p>
 * `rowHasPhotos` and `noPhotosNote` answer two different questions and must not be read as one.
 * `rowHasPhotos` is about the <i>row</i>: has the tapped memory or trip any photos or videos at
 * all, whatever period is shown. `noPhotosNote` is set whenever there is nothing to show -- the
 * row has none of its own <i>or</i> the period that results holds none of its owner's -- so that a
 * caller is never left drawing an empty large photo with nothing to say. The two part company on
 * exactly the case a trip creates: a trip dated 30 March whose memories are all in April, tapped
 * while March is picked, moves the month to March and finds nothing there, so `rowHasPhotos` is
 * `true` and the note is set all the same.
 * </p>
 *
 * @param {object} [input]
 * @param {object} [input.selection] the selection now ({@link EMPTY_SELECTION})
 * @param {{column: number, highlight: object}} [input.row] the tapped row -- {@link listGroups}'
 *   own `highlight` row, or anything carrying the same `column` and `highlight`
 * @param {Array<object>|object} [input.byColumn]
 * @param {number|null} [input.month] the picked month now, or `null` for the whole year
 * @param {(moment: object) => object|null} [input.authorOf]
 * @returns {{selection: object, month: number|null, items: Array<object>, key: string|null,
 *   rowHasPhotos: boolean, noPhotosNote: string}} `month` is the period to show now, `items` its
 *   owner's photos and videos for it, `key` the one now selected.
 */
export function tapRow(input) {
  const { selection, row, byColumn, month, authorOf } = input || {};
  const highlight = row?.highlight || null;
  const column = Number.isInteger(row?.column) ? row.column : null;

  if (!highlight || column === null) {
    return {
      selection: asSelection(selection),
      month: pickedMonth(month),
      items: [],
      key: null,
      rowHasPhotos: false,
      noPhotosNote: '',
    };
  }

  const { date, datePrecision } = highlightPlacement(highlight);
  const group = groupKeyOf(date, datePrecision);
  const picked = pickedMonth(month);
  let nextMonth = picked;
  if (group === SOMETIME) nextMonth = null;
  else if (picked !== null && picked !== group) nextMonth = group;

  const items = personMedia({
    moments: dataAt(byColumn, column).moments,
    month: nextMonth,
    authorOf,
  });
  const ownItems = rowMedia(highlight, authorOf);
  const rowHasPhotos = ownItems.length > 0;

  // The row's own first photo, as long as the period that results actually holds it -- a trip has
  // just moved the month to the one it started in, which need not hold any of its own memories.
  const inPeriod = new Set(items.map((item) => item.key));
  const first = ownItems.find((item) => inPeriod.has(item.key)) || null;

  if (first) {
    return {
      selection: selectMedia(selection, column, first.key),
      month: nextMonth,
      items,
      key: first.key,
      rowHasPhotos,
      noPhotosNote: '',
    };
  }

  const focused = focusPerson(selection, column, items);
  // There is a note whenever this branch leaves nothing to show: either the row itself has no
  // photos (FR-018's "says there are none" -- a life event, or a memory of only text or a
  // recording), or the period that results holds none of its owner's. The second is the case a trip
  // creates and it was blank until now: a trip dated 30 March whose memories are all in April,
  // tapped while March is picked, moves the month to March and finds nothing there -- `items` is
  // empty and `rowHasPhotos` is `true`, so a note keyed to the row alone said nothing at all and
  // the caller drew an empty large photo with no explanation. `rowHasPhotos` stays the separate
  // fact about the row, unchanged, for a caller that needs to tell the two apart.
  return {
    selection: focused.selection,
    month: nextMonth,
    items,
    key: keyAt(focused.selection, column),
    rowHasPhotos,
    noPhotosNote: (!rowHasPhotos || items.length === 0) ? TIMELINE_SAME_YEAR_NO_PHOTOS_TEXT : '',
  };
}

// =============================================================================================
// The calendar (T021). `data-model.md`'s "Calendar and arrows", FR-021, FR-022, FR-027.
// =============================================================================================
//
// `data-model.md` states three sentences, and the first is already above:
//
//   - "A year is listed, and reached by ‹ ›, when a shown person with a ready overview has
//     something in it."           -> {@link listedYears}, unchanged. Nothing here repeats it.
//   - "Calendar counts are memories only, summed over the shown people with a ready overview."
//                                 -> {@link calendarCounts}
//   - "A period is pickable without a count when it holds only life events, when any shown person
//     is loading or failed, or when a month is unknown (no `monthCounts` and the year not read)."
//                                 -> {@link calendarPeriodOpen}
//
// ⚠ **`monthCounts` is not there yet, and that is the normal case rather than an edge case.**
// It arrives with the sibling feature `035-same-year-web`, which has not shipped, so *every* year
// row in production today lacks it. `contracts/server-reads.md` says what that must look like --
// "months of unread years are unknown, not faded" -- and `035`'s own `contracts/lifeline-api.md`
// says it again from the server's side: "Optional. A client that gets a row without it must treat
// the months as unknown, not empty."
//
// **The signal is the absence of twelve integers on the year row.** `undefined`, `null` and an
// array of the wrong length all read the same way, deliberately: a client cannot tell a field the
// server omitted from one it sent as null, and a shorter array is a row this app does not
// understand. The test for it is written once, in {@link countedMonths}, and read by both
// functions below, so the count and the fading can never disagree about which rows are legible.
//
// **What is *not* unknown** is a row whose own `momentCount` is `0`: `monthCounts` counts "the
// same viewer-visible moments as `momentCount`", so a year with none has none in any month. Those
// months stay faded, which is what keeps a life-event-only year from offering twelve empty months.

/** One column's overview read out of `useSameYearData().overviewByColumn`. */
function overviewReadAt(overviewByColumn, column) {
  return (overviewByColumn && overviewByColumn[column]) || null;
}

/** A ready overview's year rows, by year. An unready read has none -- not an empty year, which is
 * the distinction FR-027 turns on; {@link calendarPeople} carries `ready` beside it. */
function overviewRowsByYear(read) {
  const rows = new Map();
  if (read?.status !== SameYearStatus.READY) return rows;
  for (const row of yearRowsOf(read)) {
    if (Number.isInteger(row?.year)) rows.set(row.year, row);
  }
  return rows;
}

/**
 * The shown people the calendar is built from: their column, whether their overview is ready, and
 * their own year rows.
 *
 * <p>
 * <b>The status read here is the overview's own, not the person's combined status</b> -- a
 * judgment, and the reason is that the calendar is built out of overviews and nothing else. A
 * person whose overview is ready has a complete, final answer about which <i>years</i> they have
 * something in, even while the open year's own two reads are still in flight; treating them as
 * loading would unfade all twelve years of the Year view every time a year is opened, for no
 * information gained. The one thing their unfinished year read does cost is month-level knowledge
 * without `monthCounts`, and that is covered exactly where it belongs, by
 * {@link calendarPeriodOpen}'s "not read" clause, rather than by unfading the whole calendar.
 * </p>
 */
function calendarPeople(input) {
  const { shown, overviewByColumn } = input || {};
  return (Array.isArray(shown) ? shown : [])
    .filter((entry) => entry && Number.isInteger(entry.column))
    .map((entry) => {
      const read = overviewReadAt(overviewByColumn, entry.column);
      return {
        column: entry.column,
        // 041 T001: kept beside `column` so {@link calendarPeriodOpen} can ask {@link yearFor}
        // this one person's own open year, rather than assuming everybody shares it.
        person: entry.person,
        ready: read?.status === SameYearStatus.READY,
        rows: overviewRowsByYear(read),
      };
    });
}

/**
 * Whether one year row's twelve months can be counted at all -- the one legibility test, read by
 * both functions below (see this section's own note).
 *
 * <p>
 * A row that is not there at all answers `true`: that person has nothing in that year, so they
 * contribute `0` to each of its months and need no `monthCounts` to say so. So does a row whose
 * `momentCount` is `0`, for the same reason.
 * </p>
 */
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

/**
 * `data-model.md`: "Calendar counts are memories only, summed over the shown people with a ready
 * overview" -- as the Journal calendar sheet's own `index` prop, so that Same Year borrows that
 * calendar rather than growing a second one (FR-021, research R9).
 *
 * <p>
 * <b>Memories only</b>: a year's count is the overview's `momentCount` and a month's is `035`'s
 * `monthCounts`, neither of which counts a life event. A year holding nothing but a "Born" is
 * therefore pickable with no number on it ({@link calendarPeriodOpen}), which is exactly FR-021's
 * "a period holding only life events can be picked and shows no count".
 * </p>
 *
 * <p>
 * <b>Over the ready people only</b>, which the rule states and which is a partial sum while
 * somebody is loading. That is deliberate and safe <i>because</i> {@link calendarPeriodOpen} fades
 * nothing at all in that state: the calendar is never drawing "2" over a month while claiming the
 * months beside it are empty. The alternative -- withholding every count until everybody has
 * landed -- would blank a calendar that is mostly knowable.
 * </p>
 *
 * <p>
 * <b>A year's months are counted only when every shown ready person's row for it is legible</b>
 * ({@link countedMonths}). A partial month sum is the one number here that would be actively
 * wrong: with `035` deployed for one row and not another, June would say "1" over a June holding
 * five, and nothing on the screen would say so. No count at all is honest, and the month is
 * unfaded and pickable anyway, because the same missing field makes it unknown.
 * </p>
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown] {@link shownColumns}' own answer
 * @param {Object<number, {status: string, overview?: object}>} [input.overviewByColumn]
 *   `useSameYearData().overviewByColumn`
 * @returns {{days: Map, months: Map, years: Map}} the sheet's own index shape. `days` is always
 *   empty: Same Year offers no Date view, and a day count is not a thing this feature knows.
 */
export function calendarCounts(input) {
  const people = calendarPeople(input).filter((person) => person.ready);
  const years = new Map();
  const months = new Map();

  const everyYear = new Set();
  for (const person of people) {
    for (const [year, row] of person.rows) {
      everyYear.add(year);
      const count = Number.isInteger(row?.momentCount) ? row.momentCount : 0;
      if (count > 0) years.set(String(year), (years.get(String(year)) || 0) + count);
    }
  }

  for (const year of everyYear) {
    if (!people.every((person) => countedMonths(person.rows.get(year)))) continue;
    for (let month = 1; month <= MONTHS_IN_YEAR; month += 1) {
      let total = 0;
      for (const person of people) total += monthCountOfRow(person.rows.get(year), month);
      if (total > 0) months.set(monthKey(year, month), total);
    }
  }

  return { days: new Map(), months, years };
}

/**
 * Whether one month of a year is <b>unknown</b> for one person -- "no `monthCounts` and the year
 * not read". Not "known to be empty", which is the whole distinction {@link monthHasSomething}'s
 * own note makes: that function answers `false` for both, and telling them apart is this file's
 * calendar's job, because only it knows whether the year was fetched.
 *
 * @param {object|null} row that person's overview row for the year, or `null`/absent
 * @param {boolean} read whether that person's memories for that year are in hand
 */
function monthsUnknown(row, read) {
  if (countedMonths(row)) return false;
  return !read;
}

/**
 * FR-021's permissive half, as the sheet's own `isOpen(period)`: <b>"a period holding only life
 * events can be picked and shows no count"</b>, and <b>"while a chosen person is loading or has
 * failed, a period with nothing known is not faded"</b> -- plus the contract's "months of unread
 * years are unknown, not faded".
 *
 * <p>
 * It answers `true` for a period with a count as well, so it is a complete answer to "can this be
 * picked" and the month footer's own question ("when that year has something") can be asked of it
 * too. The sheet reads it as `count > 0 || isOpen(period)`, so the overlap costs nothing and the
 * one direction that would be wrong -- closing a period the counts say has memories in it -- is
 * impossible from here by construction.
 * </p>
 *
 * <p>
 * The order of the three clauses is the point, and the first one outranks everything:
 * </p>
 * <ol>
 *   <li><b>Anybody shown whose overview is not ready, and nobody shown at all</b>: nothing is
 *   known to be empty, so nothing is faded. FR-027 -- "A failed or still-loading person MUST NOT
 *   be drawn as empty anywhere: the list of years, the year page or the calendar." Checked before
 *   any row is read, because a cached row for one person is not evidence about another.</li>
 *   <li><b>A year</b>: {@link yearHasSomething} for any shown ready person -- their `momentCount`
 *   or a life event dated in it. A ready overview's years are complete, so a year it does not
 *   mention is genuinely empty and is faded.</li>
 *   <li><b>A month</b>: {@link monthHasSomething} for any shown ready person -- their
 *   `monthCounts`, a life event in that month, or (for the open year, the only year whose memories
 *   are in hand) one of their own memories dated in it -- or else the month is
 *   {@link monthsUnknown} for somebody, which is the degraded case `035` will remove.</li>
 * </ol>
 *
 * @param {object} [input] {@link calendarCounts}' own input, plus:
 * @param {Array<object>|object} [input.byColumn] `useSameYearData().byColumn` -- only the open
 *   year's memories are in it, and only for a person whose whole read is ready
 * @param {number|null|((person: object) => number|null)} [input.year] the open year, the one
 *   year `byColumn` is about -- a plain number (Same year's own case, the same year `byColumn` is
 *   about for everybody), or `yearFor(person)` for a caller giving each person their own open
 *   year (041 T001), read per person below via {@link yearFor}.
 * @param {{kind: string, year: number, month?: number}} period the sheet's own period object
 */
export function calendarPeriodOpen(input, period) {
  const { byColumn, year } = input || {};
  const people = calendarPeople(input);

  // 1. FR-027, before anything is read: a person whose overview has not landed, or has failed,
  // may have something in any period at all, so no period is known to be empty.
  if (people.length === 0) return true;
  if (people.some((person) => !person.ready)) return true;

  const periodYear = Number.isInteger(period?.year) ? period.year : null;
  if (periodYear === null) return false;

  // 2. A year. Asks nothing about months: `momentCount` is not the optional field.
  if (period.kind === 'year') {
    return people.some((person) => yearHasSomething(person.rows.get(periodYear)));
  }

  // 3. A month. `day` is never asked about -- Same Year offers no Date view, and `extraDays` is
  // already the sheet's own day-level version of this question.
  if (period.kind !== 'month') return false;
  const month = pickedMonth(period.month);
  if (month === null) return false;

  return people.some((person) => {
    const row = person.rows.get(periodYear);
    // 041 T001: each person's own open year, never a year every shown person is assumed to
    // share -- `byColumn` only holds one person's memories when that person's own year is the
    // one being looked at, which for Same year is always the same year for everybody, and for
    // Same age is each person's own `birthYear + N`.
    const isOpenYear = periodYear === yearFor(year, person.person);
    const moments = isOpenYear ? dataAt(byColumn, person.column).moments : null;
    const read = Array.isArray(moments);
    if (monthHasSomething(row, month, read ? moments : null)) return true;
    return monthsUnknown(row, read);
  });
}

// =============================================================================================
// The shared map (T028). FR-012, and User Story 5's Scenarios 3 and 4.
// =============================================================================================
//
// FR-012, in full, because every rule below is one clause of it:
//
//   "Map MUST take the large photo's place and show one map of the chosen people's places for the
//    shown period. It MUST say whose each place is, keep every person visible where places
//    coincide, show a roughly known place as an area, and show no hidden place. Tapping a face
//    MUST make that person's photo from there the shown one. With no places there MUST be no map
//    to choose."
//
// Four things this section deliberately does *not* decide, each with its reason:
//
//   - **It does not decide which photos are in the shown period.** That is {@link mediaByColumn}
//     (T004), which is already the one place the period is applied to everybody, and already the
//     one place a civil date is read (this file's header). {@link mapPlaces} takes its answer --
//     or builds it with the very same function when a caller hands over `byColumn` and a month
//     instead -- so the map and the photo rows can never disagree about which photos are in the
//     period, nor about the `sameYearMediaKey` that names one.
//
//   - **It does not decide what a place is, nor whether it can be plotted.** That is
//     `mapPinsFromGallery` (033 T003), called an item at a time for exactly the reason
//     {@link mediaItemsOfMemory} calls `galleryItemsFromMoments` an item at a time: to reuse the
//     rule rather than copy it. It is where the key format, the fallback to a memory's own place
//     (via `galleryItemsFromMoments`) and the "no numeric lat/lng means nothing to plot" test
//     live, and borrowing it is what makes FR-012's **"show no hidden place"** automatic -- a
//     private place arrives as a *name with null coordinates* ("Private: the name still says
//     where, and there is no point to plot", `LifelineService`), which that function already
//     declines to pin, and so does this.
//
//   - **It does not decide how wide a rough place's area is.** `LifelineLocationResponse` carries
//     `IsApproximate` and no precision in metres -- the server coarsens the point and keeps the
//     grid size to itself -- so a radius computed here would be a number this app invented about
//     somebody's privacy. Every entry says which of two {@link SameYearMapShape}s it is and stops
//     there; how big T029 draws an area is T029's own presentation choice.
//
//   - **It does not decide which people are on the map.** That is `shownColumns` -- the
//     *collapsed* set -- and the choice matters, so it is stated rather than left implicit.
//     FR-012 says "the chosen people's places", which is what `shownColumns` answers for every
//     part of this page (FR-007); and FR-017 settles the one case where the two readings of `only`
//     differ, in as many words: **"the other rows MUST be dimmed and the map limited to that
//     person"**. So the map collapses, exactly as the list and the large photo do, and T027's
//     {@link chosenColumns} -- the uncollapsed set -- is for the photo *rows* alone, which have to
//     keep drawing a dimmed row. `SameYearPhotos.js` builds its `media` over the rows, dimmed
//     people included, so {@link mapPlaces} iterates `shown` and reads `media` by column rather
//     than the other way round: handing it that same row-wide map cannot leak a dimmed person's
//     place onto it.

/** How FR-012's "show a roughly known place as an area" reaches T029: the two shapes a map entry
 * can be, named once here so that the component switches on a value rather than on a bare
 * boolean. `AREA` is a coarsened point (`LifelineLocationResponse.IsApproximate`), which research
 * R10 draws as "a circle with the person's face, labelled as an area"; `PIN` is a point the viewer
 * may see exactly. */
export const SameYearMapShape = Object.freeze({ PIN: 'pin', AREA: 'area' });

/**
 * How far apart, in screen points, two people's markers at the very same place are drawn --
 * FR-012's "keep every person visible where places coincide", and research R10's reason for it:
 * "One marker for each person at each place, shifted sideways when places coincide, because a
 * marker on iPhone is a single touch target."
 *
 * <p>
 * <b>Points, not degrees.</b> The shift is a marker offset on the screen (`react-native-maps`'
 * own `centerOffset`), so it is the same shift at every zoom -- two faces cannot merge back into
 * one touch target as the map is zoomed out, which a coordinate shift would allow. It also means
 * the entry's own `lat`/`lng` is never touched: no marker is ever drawn at a point the data does
 * not claim, which is the same discipline `YearMap.js` keeps ("draws every coordinate exactly as
 * it arrived, never a rounded or re-geocoded point").
 * </p>
 *
 * <p>
 * 28 is chosen against a face marker a little wider than that, so two faces overlap slightly and
 * three still fit within a thumb's width of the place -- no spec gives a figure, and T029 is the
 * file that knows how wide a face actually is, so it may want a different one. It is a whole
 * number so that a two-person pair's own half-steps stay whole points too.
 * </p>
 */
export const SAME_YEAR_MAP_OFFSET_STEP = 28;

/** One gallery item's own place, or `null` when there is nothing to plot -- `mapPinsFromGallery`
 * (033 T003) asked about a single item, for the reason this section's banner gives. */
function placeOfItem(item) {
  const [pin] = mapPinsFromGallery([item]);
  return pin || null;
}

/** The photos and videos of the shown period, by column: the caller's own, when it already has
 * {@link mediaByColumn}'s answer (`SameYearPhotos.js` builds one per render and the map must read
 * the very same items and keys), or that same function's answer built from `byColumn` and a month
 * for a caller that has not. Never a second idea of what the shown period is. */
function mapMediaOf(input) {
  const { shown, media, byColumn, month, authorOf } = input || {};
  if (media && typeof media === 'object') return media;
  return mediaByColumn({ shown, byColumn, month, authorOf });
}

/**
 * FR-012's map, as data: <b>one entry per shown person per place</b> among their photos and videos
 * of the shown period.
 *
 * <p>
 * <b>Per person per place, never merged.</b> Two people photographed at the same place are two
 * entries sharing one `placeKey`, because FR-012 requires the map to "say whose each place is" and
 * to "keep every person visible where places coincide" -- a merged entry could do neither. This is
 * the one way this function differs in kind from `mapPinsFromGallery`, which merges one gallery's
 * items down to one pin per coordinate and knows no owner.
 * </p>
 *
 * <p>
 * <b>Where entries coincide they are shifted sideways</b>, by `offsetIndex` steps of
 * {@link SAME_YEAR_MAP_OFFSET_STEP} about the place's own point: the shifts are symmetric, so the
 * group of faces stays centred on the real coordinate rather than drifting off it as more people
 * are added. A place only one person has is shifted by nothing at all.
 * </p>
 *
 * <p>
 * <b>Order</b> is column order, and within one person the order each place first appears in their
 * own photos -- which is {@link personMedia}'s order, FR-009's "January to December, year-only
 * memories last". So `item` and `mediaKey`, which are what FR-012's "that person's photo from
 * there" means, are that person's <i>first</i> photo from there in the order the large photo's
 * ‹ › will move through, and `mediaKeys` is every one of them, for T029 to mark the place the shown
 * photo belongs to.
 * </p>
 *
 * @param {object} [input]
 * @param {Array<{column: number, person: object}>} [input.shown] {@link shownColumns}' own answer
 *   -- the collapsed set, per FR-017; see this section's banner
 * @param {Object<number, Array<object>>} [input.media] {@link mediaByColumn}'s own answer. Entries
 *   for a column nobody is shown in are ignored, so the page's row-wide map is safe to pass.
 * @param {Array<object>|object} [input.byColumn] read only when `media` is not given
 * @param {number|null} [input.month] the picked month, or `null` for the whole year -- likewise
 * @param {(moment: object) => object|null} [input.authorOf] likewise
 * @returns {Array<{key: string, column: number, person: object, placeKey: string, name: string,
 *   lat: number, lng: number, approximate: boolean, shape: string, offsetIndex: number,
 *   offsetCount: number, offset: {x: number, y: number}, item: object, mediaKey: string|null,
 *   mediaKeys: Array<string>, count: number}>}
 */
export function mapPlaces(input) {
  const { shown } = input || {};
  const media = mapMediaOf(input);

  // One pass, in column order, collecting each person's places in the order their own photos
  // reach them. `groups` keeps the entries' own order; `together` is the same entries indexed by
  // place, which is what the offsets below are counted within.
  const groups = [];
  const together = new Map();

  for (const entry of Array.isArray(shown) ? shown : []) {
    if (!entry || !Number.isInteger(entry.column)) continue;
    const items = Array.isArray(media?.[entry.column]) ? media[entry.column] : [];

    const mine = new Map();
    for (const item of items) {
      const pin = placeOfItem(item);
      if (!pin) continue;

      const found = mine.get(pin.key);
      if (found) {
        found.items.push(item);
        continue;
      }

      const group = { column: entry.column, person: entry.person, pin, items: [item] };
      mine.set(pin.key, group);
      groups.push(group);
      const peers = together.get(pin.key);
      if (peers) peers.push(group);
      else together.set(pin.key, [group]);
    }
  }

  return groups.map((group) => {
    const { column, person, pin, items } = group;
    const peers = together.get(pin.key);
    const offsetIndex = peers.indexOf(group);
    const offsetCount = peers.length;

    return {
      key: `${column}::${pin.key}`,
      column,
      person,
      placeKey: pin.key,
      name: pin.name,
      lat: pin.lat,
      lng: pin.lng,
      approximate: pin.approximate,
      shape: pin.approximate ? SameYearMapShape.AREA : SameYearMapShape.PIN,
      offsetIndex,
      offsetCount,
      offset: {
        x: (offsetIndex - ((offsetCount - 1) / 2)) * SAME_YEAR_MAP_OFFSET_STEP,
        y: 0,
      },
      item: items[0],
      mediaKey: items[0]?.key ?? null,
      mediaKeys: items.map((item) => item.key),
      count: items.length,
    };
  });
}

/**
 * FR-012's last sentence, and User Story 5's Scenario 4 ("Given no place for the shown period,
 * Then there is no map to choose"): whether there is anything to put on a map at all, so that
 * T029 can leave **Map** out of the Photos | Map choice rather than offering an empty map.
 *
 * <p>
 * It is {@link mapPlaces}' own answer and nothing else, deliberately: the offer and the map must
 * not be able to disagree, and a cheaper test of its own -- "does anybody have a photo with a
 * location" -- is exactly the kind of second rule that would drift from it. A period whose every
 * place is hidden or absent is a period with no map, which is the case this exists for.
 * </p>
 *
 * @param {object} [input] {@link mapPlaces}' own input
 */
export function mapHasPlaces(input) {
  return mapPlaces(input).length > 0;
}
