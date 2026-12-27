/**
 * 041 T007/T008 -- Same age's own screen: the people rail with any one, two or three chosen
 * (FR-002), the list of ages below it (FR-003), and -- since T008 -- the opened age's own real
 * page, built from 036's own parts.
 *
 * <p>
 * Built the same mount-once-hide way `sameYear/SameYear.js` is (036 T012, FR-029): `TimelineScreen.js`
 * mounts this on first use (`sameAgeUsed`) and from then on only hides it, so this component has
 * to carry every piece of state the reader has set itself -- there is no `TimelineScreen.js` state
 * for it to lean on, the same reason `SameYear.js` is not a stateless body drawn by its caller.
 * </p>
 *
 * <h3>Why this is a component, and not a Hook call inlined into `TimelineScreen.js`</h3>
 * <p>
 * A first draft of this task called `useSameYearData` directly from `TimelineScreen.js`'s own
 * function body. Hooks cannot be gated the way a child component's mounting can -- unlike
 * `{sameAgeUsed && <SameAge/>}`, a Hook call sitting in the parent's own body runs on <i>every</i>
 * render of that parent, whatever `tabMode` says -- so it fetched Same age's three overviews from
 * the very first render of the Timeline tab, long before the reader had ever chosen Same age.
 * `TimelineScreen.sameYear.test.js`'s own "Same year has not been mounted at all yet: nothing is
 * read for anybody else" check is what caught it (it counts reads across a Generations-only
 * mount, and Same age's own three extra reads showed up in that count). Wrapping the same call in
 * this component, mounted only once `sameAgeUsed` is true, is the fix -- `SameYear.js` already
 * makes exactly this choice for the same reason.
 * </p>
 *
 * <h3>T008: the opened age's own page, reusing `useSameYearPlace` for "age" where it says "year"</h3>
 * <p>
 * T007 held `openAge`/`only` as this file's own local state, because at that point there was no
 * richer page to drive and `useSameYearPlace` (036 T007) is written entirely in terms of a single
 * open <i>year</i> -- `openYear`, `closeYear`, `stepYear`, the month picked <i>of</i> it, the one
 * open memory, the dismissed picks, the photo selection. Every one of those is opaque state
 * management: nothing in `useSameYearPlace.js` ever interprets the number it is holding as a
 * calendar year (`state.year === year`, `nextYearWithSomething(years, from)` and friends are
 * integer-list arithmetic, not year arithmetic) -- the only place a <i>year</i> is actually meant
 * by it is in the name. So this file now calls that same hook and feeds it the open <b>age</b>
 * through its `year` slot: `place.openYear(age)`, `place.closeYear()`, `place.month`,
 * `place.selection`, `place.openEntryId`, `place.dismissed`, `place.showAllFor`, `place.only` are
 * all exactly what Same age's own page needs, unchanged -- the month picked, the photo selection,
 * the one open memory, the dismissed picks and the card narrowed to one person are none of them
 * about what a "year" means, so there is nothing of Same year's own semantics left in them to be
 * wrong for an age. This is reuse through an existing, already-generalised hook, not a second copy
 * of it: see `useSameYearPlace.js`'s own header for the whole of what it holds and why.
 * </p>
 *
 * <h3>T008: `SameYearHeader`/`SameYearPhotos`/`SameYearMap` take their words from this file, not
 * from a fork of any of them</h3>
 * <p>
 * 041 T003 gave those three files caller-supplied `heading`, `yearsLine`, `rowAgeTextByColumn`,
 * `ownerLabelByColumn`, `captionOf` and `mapYearOf` for exactly this caller. One real gap remained
 * once this file actually tried to use them, and it is fixed here rather than worked around:
 * `SameYearPhotos.js`'s own internal `gapWording` cascade (a no-photo row's own words, and its
 * died note) is still read from the <i>one shared</i> `year` prop T003 left untouched -- right for
 * Same year, wrong for Same age, whose columns do not share one year. This task's own fix is two
 * more caller-supplied maps on that file, `wordsByColumn`/`diedNoteByColumn`, built here from
 * `sameAgeModel.ageGapWording` (through `sameAgeRows.buildAgePageColumns`) exactly the way
 * `rowAgeTextByColumn` already is -- see `SameYearPhotos.js`'s own header for the fix and why it
 * is additive rather than a fork. The footer's own period line ("The whole of {year}") had the
 * same gap (no one shared year to word it from) and is fixed the same way, with a plain
 * `periodText` override. `SameYearHeader.js`'s own back control ("Years", hardcoded) is the third
 * and last: a `backText` prop, the same treatment as `heading` beside it.
 * </p>
 * <p>
 * Everything else -- the months a highlight or a memory falls under, "Sometime that year", the
 * count lines, the gap wording above the month headings, the list's own full-list/dismiss/star/
 * Hide/Open in Journal machinery -- already takes `year` as a <i>function</i> of the person
 * (`sameYearModel.yearFor`, 041 T001/T004), so this file hands `SameYearList.js` exactly that:
 * `(person) => yearForAge(birthYearFor(person), openAge)`. Nothing here recomputes a rule
 * `sameYearModel.js` or `sameAgeModel.js` already states.
 * </p>
 *
 * <h3>T011: the Journal's own calendar sheet, wired at last</h3>
 * <p>
 * T008 left `onOpenCalendar` ungiven, so the header drew no chevron and the year was not tappable
 * ("nothing listening means nothing tappable") -- deliberately, since until `SameYearCalendar.js`
 * learned Same age's own `ageForm` (T010/T011) there was no calendar to open. This task gives the
 * header `onOpenCalendar={openCalendar}` and renders `<SameYearCalendar age={openAge} ... />` at
 * the end of the open-age branch below, the same shape `SameYear.js`'s own T022 wires for a year
 * -- `openAgeFromCalendar`/`seeWholeAgeFromCalendar` mirror that file's
 * `openYearFromCalendar`/`seeWholeYearFromCalendar` line for line, closing the sheet themselves
 * since `CalendarSheetBody`'s own contract is that a pick reports and nothing else.
 * </p>
 * <p>
 * <b>T012 wired the two pieces T011 left out</b>: the sideways swipe between ages with something,
 * and the scroll-to-a-picked-month mechanics (036 T022's own two), reproduced below as
 * `swipeRef`/`agesRef`/`stepRef` and `ageScrollRef`/`monthTopsRef`/`monthOwedRef`/
 * `scrollListToMonth`/`handleMonthLayout` -- landing on `place.goToPreviousYear`/`goToNextYear`
 * and `place.openYear`/`tapMonthHeading`/`seeWholeYear`, the very transitions the header's ‹ ›
 * and the calendar sheet already use, so a swipe, an arrow and a calendar pick can never disagree
 * about which age or month they land on. T012 also fixed two gaps Task 8's review found and
 * handed to it, both in `sameAgeRows.js`'s own `pageColumnOf`/`buildAgePageColumns`: a picked
 * month's own `words`/`diedNote` are now worked out for that month, not always the whole age (a
 * row with nothing in the picked month, but something elsewhere in the age, used to draw no
 * words at all); and every chosen column this file hands `SameYearPhotos.js` a row for now gets
 * an explicit `wordsByColumn`/`diedNoteByColumn` entry, even one absent from `pageColumns`
 * (a dropped person, chosen but with no resolvable birth year) -- see `droppedTextByColumn`
 * below for why leaving such a column to that file's own fallback `gapWording` cascade produced
 * a garbled message built from this file's own composite `periodText`.
 * </p>
 * <p>
 * <b>T014 closes FR-013's own gap: the dropped-person notice, and three places it had been
 * silently inflating a count or a choice.</b> `SameAgeNotices.js` is the new file -- the line
 * itself, and the two small predicates (`canChooseFace`, `chosenForRail`) that read
 * `sameAgeModel.isDropped` at the one place a tap and a face's own display each need it. This
 * file wires all three: `chooseOrLeaveOut` refuses a tap on a dropped face before it ever reaches
 * `place.toggleColumn`; `PeopleRail`'s own `chosen` prop is now `chosenForFaceRow`, a display-only
 * view with every dropped column forced out, never `place.chosen` directly, so a dropped face
 * reads as unchosen and is faded by that component's own existing "the rest are dimmed" rule;
 * and `showEveryoneText` (FR-006/FR-017's "Show all three") now excludes a dropped column from
 * its own count, which it did not before -- a dropped person chosen by the "all chosen at first"
 * default could otherwise still be counted into "Show all three" while narrowed to somebody else,
 * promising a column that would never actually appear. The known inconsistency Task 13's review
 * carried forward (the list's own top gap line disagreeing with its photo row for a dropped
 * column) is fixed the same way: `droppedTextByColumn` is now read by `gapByColumn` too, not only
 * by `wordsByColumn` -- see each of their own docs, above, for the fold.
 * </p>
 * <p>
 * <b>T014 fix round 1 (independent review, Important): "faded" has to hold unconditionally, not
 * only while somebody else is chosen.</b> `chosenForFaceRow` alone left a reachable state
 * undimmed: tap off every other face one at a time (ordinary taps -- `canChooseFace` only refuses
 * the dropped column's own) and the real `chosen` state can settle with only the dropped column
 * `true` (the shared, dropped-unaware `isLastChosenPerson`/`toggleChosen` count it as valid
 * company for "at least one stays selected"); `chosenForFaceRow` then forces that one `true` to
 * `false` too, `anyChosen` goes `false`, and `PeopleRail`'s own "the rest are dimmed" rule
 * (relative to `anyChosen`) dims nobody -- the dropped face renders at full strength exactly
 * while the screen reads "there is nothing here yet". `PeopleRail` now takes an `alwaysDimmed`
 * prop (a column named there is dimmed regardless of `anyChosen`), fed
 * `SameAgeNotices.droppedFaceMask(data.columns)` here as `droppedFaceMaskForRail` -- see that
 * function's own doc, and `PeopleRail.js`'s own `alwaysDimmed` doc, for the fix in full.
 * </p>
 *
 * <h3>T015 (FR-014): the reader's own "no birth year" message</h3>
 * <p>
 * `sameAgeModel.agePeople`/`sameAgeRows.agePeople` both drop a column whose birth year cannot be
 * resolved -- the reader's own column included, since `isDropped` excludes `isSelf` by
 * construction. Until this task that left a reader with no birth year saying nothing at all: their
 * column simply stopped appearing in every age and count, with no notice the way a dropped
 * relative gets one (FR-013). `readerNodeBirthYear` (the reader's own column's raw `birthYear`,
 * read the same way {@link droppedNotices} reads everyone else's) and `readerSameAgeState`
 * (`sameAgeModel.readerState`, Task 5 -- unchanged here, only now actually called) are the fix:
 * `SameAgeNotices.ReaderNotice` reads that state and says the right thing (`SameAgeNotices.js`'s
 * own header states the three cases in full). `readerProfileStatus` is this component's own new
 * prop, told by `TimelineScreen.js` from `useAuth()` (there is no network status for the profile
 * read inside this file otherwise) -- a caller that does not pass it leaves `readerState` reading
 * it as not-ready, which falls to that function's own fail-safe "not sure yet" default, exactly as
 * before this task for every caller that does not know about it yet.
 * </p>
 * <p>
 * Mounted in two places, for the two reasons `SameAgeNotices.js`'s own header gives: the list of
 * ages gets the full `SameAgeNotices` (dropped relatives and the reader's own notice together,
 * since nothing else on that screen says either); the age page gets the bare `ReaderNotice` alone,
 * since a dropped relative's own words are already said there a different way
 * (`wordsByColumn`/`gapByColumn`, T012/T014) and mounting the full component there too would draw
 * that same line twice.
 * </p>
 */

import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  PanResponder, StyleSheet, ScrollView, Text, TouchableOpacity, View,
} from 'react-native';

import PeopleRail from '../PeopleRail';
import { announceTimelineChange } from '../timelineChanges';
import { useTravelHeadingStyle } from '../timelineStyles';
import { yearSwipePanConfig } from '../timelineSwipe';
import {
  captionDateText,
  isLastChosenPerson,
  shownColumns,
} from '../sameYear/sameYearModel';
import SameYearCalendar from '../sameYear/SameYearCalendar';
import SameYearHeader from '../sameYear/SameYearHeader';
import SameYearPhotos from '../sameYear/SameYearPhotos';
import SameYearList, { sameYearFullListOpen, sameYearOpenMemoryShown } from '../sameYear/SameYearList';
import { useSameYearData } from '../sameYear/useSameYearData';
import { SAME_YEAR_SCROLLS, useSameYearPlace } from '../sameYear/useSameYearPlace';
import {
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_SAME_AGE_BACK_TO_AGES_TEXT,
  TIMELINE_SAME_AGE_SEE_WHOLE_TEXT,
  TIMELINE_SAME_AGE_SOMETIME_TEXT,
  TIMELINE_TRAVEL_TO_AN_AGE_TEXT,
  TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT,
  timelineMonthYearHeadingText,
  timelineSameAgeMonthHeadingText,
  timelineSameAgeWholeOfAgeText,
  timelineShowAllChosenText,
} from '../timelineWording';
import {
  SameAgeGapKind, SameAgeReaderState, agesOffered, ageAfterLineChange, droppedNotices,
  everyChosenPersonReady, isDropped, personBirthYear, readerState, yearForAge,
} from './sameAgeModel';
import { buildAgePageColumns } from './sameAgeRows';
import SameAgeAges from './SameAgeAges';
import SameAgeNotices, {
  ReaderNotice, canChooseFace, chosenForRail, droppedFaceMask,
} from './SameAgeNotices';
import { makeStyles } from '../../../theme/makeStyles';

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** The two views this component can be on, told to whoever mounted it -- the mirror of
 * `sameYear/useSameYearPlace.js`'s own `SAME_YEAR_VIEW`. */
export const SAME_AGE_VIEW = Object.freeze({ AGES: 'ages', AGE: 'age' });

/** `useSameYearData`'s own first render has no `columns` yet -- shared, so this ref's own initial
 * value is a stable identity rather than a fresh array per mount (`SameYear.js`'s own
 * `NO_COLUMNS`). */
const NO_COLUMNS = Object.freeze([]);

/**
 * @param {object} props
 * @param {string} [props.readerBirthDate] `useAuth().user.birthDate` -- the reader's own profile
 *   date, for `sameAgeModel.personBirthYear`'s own `isSelf` branch (R1: "the reader's birth year
 *   comes from the profile first, then the family tree").
 * @param {(view: string) => void} [props.onViewChange] told which of the two views this is on
 *   (`SAME_AGE_VIEW`) whenever it changes -- `TimelineScreen.js` draws the brand and the switch
 *   only over the list of ages (FR-001), the same reason `SameYear.js` reports its own view up.
 * @param {string|null} [props.currentUserId] T008, FR-007: the reader's own id, for the ownership
 *   check behind a memory row's star/Hide and `MemoryPanel`'s "Open in Journal" -- the same
 *   `authUser?.id` `TimelineScreen.js` already gives Generations' and Same year's own lists.
 * @param {(entryId: string) => void} [props.onOpenInJournal] T008, FR-007/FR-029: opening a memory
 *   in the Journal -- `TimelineScreen.js`'s own `openInJournal`, handed down by identity for the
 *   same reason `SameYear.js`'s own doc gives.
 * @param {string} [props.readerProfileStatus] T015, FR-014: the reader's own profile read, as a
 *   `SameAgeStatus` (`TimelineScreen.js`'s own reading of `useAuth()` -- there is nothing inside
 *   this file that can tell a profile read failed from one still in flight). Omitted by a caller
 *   that does not know about it, which reads the same as "not ready yet" to `sameAgeModel.readerState`.
 * @param {() => void} [props.onAddBirthYear] T015, FR-014: "Add your birth year" --
 *   `TimelineScreen.js`'s own `navigation.navigate('Profile', { edit: 'birthDate' })`.
 * @param {boolean} [props.visible] T017 (`contracts/kept-place.md`): whether this pane is the one
 *   on screen -- `TimelineScreen.js`'s own `showingSameAge`, the same prop `SameYear.js` already
 *   takes and for the same reason (that file's own "Fix round 1" doc): a scroll report arriving
 *   while `display: 'none'` is the platform's, not the reader's, and is discarded; coming back
 *   into view re-applies the stored offset as a safety net for a native list that did not keep it
 *   on its own.
 */
export default function SameAge({
  readerBirthDate = null, onViewChange, currentUserId = null, onOpenInJournal,
  readerProfileStatus, onAddBirthYear, visible = true,
}) {
  const styles = useStyles();
  const travelHeadingStyle = useTravelHeadingStyle();
  // The window of the line Same age shows -- its own, never Generations' or Same year's
  // (`data-model.md`: "Generations and Same year each keep their own"; Same age is a third).
  const [windowStart, setWindowStart] = useState(0);

  // T008: `useSameYearPlace` holds `chosen`, which age (if any) is open (in its own `year` slot --
  // see this file's header), the picked month, the photo selection, the one open memory, the
  // dismissed picks and the narrowed `only` -- everything `data-model.md` asks Same age to carry
  // beyond the window above, and none of it is specific to a real calendar year. The one-render
  // lag between the two hooks is `useSameYearPlace.js`'s own documented wiring (its header,
  // "`columns` comes back through a ref, one render behind"), copied here exactly as `SameYear.js`
  // copies it.
  const columnsRef = useRef(NO_COLUMNS);
  const place = useSameYearPlace({ columns: columnsRef.current });
  const { setScrollOffset, scrollRef } = place;

  // `sameAgeModel.personBirthYear`, with the reader's own profile date applied.
  const birthYearFor = useCallback(
    (person) => personBirthYear(person, readerBirthDate),
    [readerBirthDate],
  );

  /** The open age, or `null` on the list of ages -- `place.year`, named for what it actually holds
   * here (see this file's header). */
  const openAge = place.year;

  // Read once per render, never stored: `sameAgeModel.js`'s own rule for "now" (see its header).
  // Moved above `yearForOpenAge` (T013): that function now needs it too, to decide whether a
  // year is even read.
  const now = new Date().getFullYear();

  /** Every chosen person's own year for the open age, `birthYear + N` -- `null` while no age is
   * open, `null` per person when their own birth year is not known, and (T013, the known gap
   * carried forward from Task 8's review) `null` per person whose resolved year has not happened
   * yet. The one function this file hands to `useSameYearData` (what to read) and `SameYearList`
   * (what to group and word by), so the two can never resolve a person's year two different ways
   * -- and, now, so a person who has not reached this age is never read by either.
   *
   * <p>
   * `sameAgeModel.yearForAge` deliberately leaves "not read when after this year" to its caller
   * (see that function's own doc): it only ever does the arithmetic, past or future, so that
   * `ageGapWording`'s own case 3 can still word a future year as "Not {N} yet" from the plain
   * year it is handed, whether or not a read was ever attempted. This is the one place that
   * arithmetic answer is turned into "nothing to read" before it reaches a network call --
   * `useSameYearData`'s own `yearAt` never starts a read for a `null` year (see that file's own
   * header, "not yet that age, or not read -- not a failure"). `pageColumns` below computes this
   * same year a second time, through `buildAgePageColumns`/`yearForAge` directly rather than
   * through this function, which is deliberate: the header's line of years, the large photo's
   * label and every row's own "30 · —" must keep saying "Not {N} yet" from the arithmetic alone,
   * never from whether a read happened to be skipped.
   * </p>
   */
  const yearForOpenAge = useCallback((person) => {
    if (openAge === null) return null;
    const year = yearForAge(birthYearFor(person), openAge);
    return (year !== null && year > now) ? null : year;
  }, [openAge, birthYearFor, now]);

  // The reads -- the very same `useSameYearData` Same year's own pane uses. `openYear` is this
  // file's own `yearForOpenAge`: a plain number for Same year's own case does not apply here, so
  // this is always the function form 041 T002 added `useSameYearData` for.
  const data = useSameYearData({
    window: windowStart, chosen: place.chosen, only: place.only, openYear: yearForOpenAge,
  });
  // During render, for the next one -- never in an effect (`useSameYearPlace.js`'s own header
  // explains why).
  columnsRef.current = data.columns;

  // ---------------------------------------------------------------------------------------------
  // T017 (`contracts/kept-place.md`): "A value that cannot be honoured is dropped silently: a
  // dropped person as `only`..." Left alone, such an `only` narrows the whole age page down to a
  // column with nothing to show -- `shownColumns` collapses to it regardless of droppedness, so
  // the list below loses every memory on the page -- which is the exact partial state that bullet
  // forbids. `place.showEveryoneChosen()` is the same "way back" the explicit **Show all** link
  // already uses, so clearing it this way can never disagree with what that link would have done
  // by hand. Dropped-ness needs no network read to know (`isDropped` is pure over
  // `person.birthYear`), so this runs the moment the columns say so, never waiting on a status
  // the way the age rule below must.
  //
  // T020 fix round 1 narrowed what this is for. It was written as a catcher: `SameYearPhotos.js`
  // drew a row -- and so a tappable face (`onShowOnlyPerson`, FR-017) -- for every chosen column,
  // dropped or not, and that tap reached `place.showOnlyPerson` unguarded by `canChooseFace` the
  // way the rail's own tap already is (`chooseOrLeaveOut`, below). FR-013's "MUST NOT be shown"
  // now keeps a dropped column out of the photo area altogether (`shownForPhotos`/
  // `chosenForPhotos`, below), which is the better answer: there is no control to tap. With the
  // list of ages giving a dropped column no card either (`buildAgeRows`' untappable `emptyCard`)
  // and `SameYearList` giving it no memory row (its year is never read), every *direct* route to
  // this state is now closed by construction. What is left -- and what this still guards -- is a
  // column that *becomes* dropped while `only` already names it: `closeYear` clears `only`, so it
  // takes a line change landing while the age is open, which the in-flight switch below is
  // genuinely able to do. `TimelineScreen.sameAge.test.js` pins that path, and pins it
  // discriminatingly (its own comment records the check).
  // ---------------------------------------------------------------------------------------------
  useEffect(() => {
    if (place.only === null) return;
    if (isDropped(data.columns[place.only])) place.showEveryoneChosen();
  }, [place.only, place.showEveryoneChosen, data.columns]);

  // ---------------------------------------------------------------------------------------------
  // T017 (`contracts/kept-place.md`): "Changing the father/mother switch keeps `age` when someone
  // in the new line has something at it, otherwise opens the nearest lower age with something."
  //
  // `data.line.path` is a fresh array only when `useLifelineChain`'s own chain state actually
  // changes -- never for a window scroll (which `choose()` never touches) and never for a mere
  // retry or a fresh read landing (neither touches `path` either) -- so comparing its identity
  // during render, the same pattern that hook's own `previousPersonIdRef` uses for the same
  // reason, is what tells "the line changed" apart from every other reason `data.columns` moves.
  // The age open *at that moment* is captured into a ref rather than acted on immediately: the new
  // line's chosen people have not been read yet, so `ages` below would still be the old line's (or
  // emptied by the newly-loading columns), and judging against either would be exactly the
  // "judged only when loaded or failed" rule this task's contract states. The settle effect further
  // down consumes the ref once that condition genuinely holds.
  //
  // ⚠ Found while building this: `PeopleRail` (and so this switch) only ever renders while
  // `openAge === null` (below, the list-of-ages branch) -- the same structural choice `SameYear.js`
  // makes for its own rail, which is exactly why `036`'s own spec states no equivalent rule at
  // all (there is never an open year under that rail either). So `openAge` is always `null` at the
  // one moment this ref could capture it, in the UI as built today, and this wiring is inert in
  // practice -- but it is built to the contract's letter, correctly and defensively, in case a
  // later task puts the switch somewhere an age can genuinely be open under it (see this task's
  // own report for the full finding).
  // ---------------------------------------------------------------------------------------------
  const linePathRef = useRef(data.line.path);
  const pendingLineChangeAgeRef = useRef(null);
  if (linePathRef.current !== data.line.path) {
    linePathRef.current = data.line.path;
    if (openAge !== null) pendingLineChangeAgeRef.current = openAge;
  }

  useEffect(() => {
    onViewChange?.(openAge === null ? SAME_AGE_VIEW.AGES : SAME_AGE_VIEW.AGE);
  }, [openAge, onViewChange]);

  // ---------------------------------------------------------------------------------------------
  // T011, FR-010: the calendar the age opens -- `SameYear.js`'s own T022 wiring, to the letter
  // (that file's own header explains why this state is plain `useState` and not part of
  // `useSameYearPlace`'s reducer: it is not a place in the data, and a reader who leaves the
  // Timeline tab with the sheet up has not chosen anything to come back to).
  // ---------------------------------------------------------------------------------------------
  const [calendarOpen, setCalendarOpen] = useState(false);

  const openCalendar = useCallback(() => setCalendarOpen(true), []);
  const closeCalendar = useCallback(() => setCalendarOpen(false), []);

  // Leaving the age closes it, the same reason `SameYear.js` closes its own on leaving the year.
  useEffect(() => {
    if (openAge === null) setCalendarOpen(false);
  }, [openAge]);

  /** A period picked in the calendar: `place.openYear` (aliased to the open age, see this file's
   * header), which is the single route every age change takes, and then the sheet comes down --
   * `SameYear.js`'s own `openYearFromCalendar`, to the letter. */
  const openAgeFromCalendar = useCallback((pickedAge, opts) => {
    place.openYear(pickedAge, opts);
    setCalendarOpen(false);
  }, [place.openYear]);

  /** "The whole of age N" for the age already open -- `place.openYear` deliberately cannot do it,
   * for the reason `SameYearCalendar.js`'s header gives, so `place.seeWholeYear` (already wired
   * below to the page's own "See whole year" link) is handed over beside it and that component
   * picks between the two -- `SameYear.js`'s own `seeWholeYearFromCalendar`, to the letter. */
  const seeWholeAgeFromCalendar = useCallback(() => {
    place.seeWholeYear();
    setCalendarOpen(false);
  }, [place.seeWholeYear]);

  const note = useMemo(
    () => (data.columns.some((_person, column) => isLastChosenPerson(place.chosen, data.columns, column))
      ? TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT
      : ''),
    [data.columns, place.chosen],
  );

  // FR-002: "exactly as Same year on the phone" -- the very function Same year's own face tap
  // calls, applied through `useSameYearPlace`'s own `toggleColumn` for the same reasons
  // `SameYear.js` uses it rather than reimplementing `toggleChosen` itself.
  //
  // T014 (FR-013, "not choosable in the row"): a dropped column's own face never reaches
  // `toggleColumn` at all -- `SameAgeNotices.canChooseFace` is the one place that decision is
  // made, so a tap and the face row's own display (`chosenForFaceRow`, below) can never disagree
  // about which columns may be chosen.
  const chooseOrLeaveOut = useCallback((column) => {
    if (!canChooseFace(data.columns, column)) return;
    place.toggleColumn(column);
  }, [place.toggleColumn, data.columns]);

  // T014 (FR-013, "their face MUST be faded"): `PeopleRail`'s own `chosen` prop, with every
  // dropped column forced out -- see `SameAgeNotices.chosenForRail`'s own doc for why this is a
  // display-only view and never written back to `place.chosen`.
  const chosenForFaceRow = useMemo(
    () => chosenForRail(place.chosen, data.columns),
    [place.chosen, data.columns],
  );

  // T014 fix round 1 (FR-013, "their face MUST be faded", unconditionally): `chosenForFaceRow`
  // alone leaves a dropped face undimmed the moment nobody *else* on the row is chosen either
  // (reachable by tapping off every other face one at a time -- `SameAgeNotices.js`'s own header
  // states the trace in full). `droppedFaceMask` is fed to `PeopleRail`'s own `alwaysDimmed`,
  // which dims a named column regardless of what else is or is not chosen.
  const droppedFaceMaskForRail = useMemo(
    () => droppedFaceMask(data.columns),
    [data.columns],
  );

  // ---------------------------------------------------------------------------------------------
  // T008: the opened age's own per-column words -- label, each person's own year ("—" where
  // FR-005 says), a no-photo row's own words and died note. One call, shared by the header's line
  // of years, the large photo's label, every row's own "30 · 1993" and the map's own place years,
  // so none of those can disagree about a column's year or its words (`sameAgeRows.js`'s own
  // header states the same reasoning for `cardOf`, which this is built beside).
  // ---------------------------------------------------------------------------------------------
  // T012 fix (known gap 1, FR-011's "limit ... to it"): `place.month` and `data.byColumn` are
  // handed to `buildAgePageColumns` so a column's own `words`/`diedNote` answer the *picked
  // month*, not always the whole age -- see that function's own doc for the bug this replaces (a
  // row with nothing in the picked month, but something elsewhere in the age, drew no words at
  // all, while its photo strip was correctly empty for that same month).
  //
  // T012 fix round 1 (review Important): `data.statusByColumn` -- the *combined* per-person
  // status `SameYearPhotos.js` already prefers for exactly this reason -- is handed over too, so
  // a column whose year read (not just its overview) is still loading or has failed reads as
  // loading/failed rather than "Nothing saved": `buildAgePageColumns`'s own doc (and
  // `pageColumnOf`'s beside it) states the bug this closes and why the overview's own status alone
  // was not enough once a picked month's `hasSomething` started reading the year read too.
  const pageColumns = useMemo(() => {
    if (openAge === null) return {};
    return buildAgePageColumns({
      columns: data.columns, chosen: place.chosen, overviewByColumn: data.overviewByColumn,
      birthYearFor, now, age: openAge, month: place.month, byColumn: data.byColumn,
      statusByColumn: data.statusByColumn,
    });
  }, [
    openAge, data.columns, place.chosen, data.overviewByColumn, birthYearFor, now, place.month,
    data.byColumn, data.statusByColumn,
  ]);

  // ---------------------------------------------------------------------------------------------
  // T013: the list's own per-person gap -- always the *whole* age, never the picked month. The
  // top-of-list gap line (`SameYearList.js`'s own `describePerson`) never reads `month` at all --
  // the same reason Same year's own list keeps this line about the whole year while its photo
  // rows above are month-filtered -- so this is `pageColumns` recomputed with `month` fixed to
  // `null`, reusing `pageColumns` itself outright while `place.month` already is `null` (when the
  // two calls would answer identically) rather than paying for a second pass of the same work on
  // every page with no month picked.
  // ---------------------------------------------------------------------------------------------
  const wholeAgeColumns = useMemo(() => {
    if (openAge === null) return {};
    if (place.month === null) return pageColumns;
    return buildAgePageColumns({
      columns: data.columns, chosen: place.chosen, overviewByColumn: data.overviewByColumn,
      birthYearFor, now, age: openAge, month: null, byColumn: data.byColumn,
      statusByColumn: data.statusByColumn,
    });
  }, [
    openAge, place.month, pageColumns, data.columns, place.chosen, data.overviewByColumn,
    birthYearFor, now, data.byColumn, data.statusByColumn,
  ]);

  /** T012 fix (known gap 2) / T014's own `SameAgeNotices`: every column `data.columns` holds a
   * person in, keyed by column, to the words FR-013's own dropped notice gives them
   * (`sameAgeModel.droppedNotices`) -- read by both {@link wordsByColumn} (the photo row, below)
   * and {@link gapByColumn} (the list's own top line, next), so the two can never say two
   * different things about the one dropped person. A dropped person (no resolvable birth year) is
   * absent from `pageColumns`/`wholeAgeColumns` by construction ({@link buildAgePageColumns}'s own
   * floor), but `SameYearPhotos.js`'s own `rowList` and `SameYearList.js`'s own `people` are each
   * built from `chosen`/`shown`, not from those maps' keys, and *include* a dropped column --
   * without an explicit entry here for every such column, each file's own `gapWording` cascade is reached
   * instead, fed this file's own composite `periodText` or a `null`/`undefined` year, which is the
   * garbled "January · Age 30" message Task 8's review found (the photo row, fixed at T012) and
   * the "Nothing saved for {year}" the list's own top line still fell through to until now (Task
   * 13's review, carried forward as this task's own known gap -- see {@link gapByColumn}'s own
   * doc below for the other half of the fix). */
  const droppedTextByColumn = useMemo(() => {
    const out = {};
    droppedNotices(data.columns).forEach((entry) => { out[entry.column] = entry.text; });
    return out;
  }, [data.columns]);

  /** T015 (FR-014): the reader's own column's raw `birthYear` -- read the very same way
   * {@link droppedNotices} reads everyone else's, never `birthYearFor` (which, for the reader,
   * already folds the profile date in; `sameAgeModel.readerState` wants the node value on its own,
   * so it can tell "the node has none either" apart from "the profile already answered it"). `null`
   * when the reader's own column is not in `data.columns` at all (nothing shown yet). */
  const readerNodeBirthYear = useMemo(
    () => data.columns.find((person) => person?.isSelf === true)?.birthYear,
    [data.columns],
  );

  /** T015 (FR-014): `sameAgeModel.readerState`'s own three-way answer for this reader --
   * {@link SameAgeNotices.ReaderNotice}'s whole input, mounted below on both the list of ages and
   * the age page (see this file's own header for why each gets it a different way). */
  const readerSameAgeState = useMemo(() => readerState({
    profileStatus: readerProfileStatus,
    birthDate: readerBirthDate,
    nodeBirthYear: readerNodeBirthYear,
  }), [readerProfileStatus, readerBirthDate, readerNodeBirthYear]);

  /** 094 T015 (research R2): the reader is shown (chosen) and their own birth year is still
   * loading or failed -- `buildAgeRows` leaves them out until it is known, so a row total would
   * silently miss them; the New look shows no totals meanwhile. A reader with none saved
   * (`NEEDS_BIRTH_YEAR`) is neither: totals show for the others, beside the notice. Classic
   * ignores the prop. */
  const readerPending = useMemo(
    () => (readerSameAgeState === SameAgeReaderState.LOADING
      || readerSameAgeState === SameAgeReaderState.FAILED)
      && shownColumns(data.columns, place.chosen, null)
        .some((entry) => entry.person?.isSelf === true),
    [readerSameAgeState, data.columns, place.chosen],
  );

  /** `SameYearList.js`'s own `gapByColumn` override (T013): {@link wholeAgeColumns}' `kind`/
   * `words`/`diedNote`, reshaped to `{kind, text, diedNote}` -- so the list's top gap line says
   * `sameAgeModel.ageGapWording`'s own words ("Not {N} yet", "Died in {year}, at {age}",
   * "Nothing saved at {N} ({year})") rather than falling through that file's own cascade, which
   * -- fed a year this file no longer even reads once it is after `now` (this file's own
   * `yearForOpenAge`, above) -- would otherwise land on "Nothing saved for {year}" for exactly
   * the column this task's known gap is about.
   *
   * <p>
   * <b>T014 fix (the known inconsistency carried forward from Task 13's own review):</b> a
   * dropped column is absent from `wholeAgeColumns` by construction (same reason as
   * {@link droppedTextByColumn}'s own doc), so until this task it was simply left out of this map
   * -- and so fell through to `SameYearList`'s own internal cascade, which produced Same-year-
   * flavoured text ("Nothing saved for {year}", with `year` actually `undefined` for a dropped
   * column, since nothing here ever resolves one) instead of FR-013's own words, while the photo
   * row *beside* the very same column already said the right thing ({@link wordsByColumn}'s own
   * `droppedTextByColumn` fallback, T012). Folding `droppedTextByColumn` into this map too, for
   * every column `wholeAgeColumns` does not cover, is the fix: the list's own top line and the
   * row/photo beside it now both read `sameAgeModel.droppedNotices`' one text, never two different
   * cascades for the one dropped person. `SameAgeGapKind.DROPPED` labels the entry (never
   * `FAILED`), so `SameYearList.js`'s own retry-button check keeps reading it correctly --
   * there is nothing to retry for a dropped person; the fix is the birth year itself.
   * </p>
   */
  const gapByColumn = useMemo(() => {
    const out = {};
    Object.values(wholeAgeColumns).forEach((col) => {
      out[col.column] = { kind: col.kind, text: col.words, diedNote: col.diedNote };
    });
    data.columns.forEach((person, column) => {
      if (!person || Object.prototype.hasOwnProperty.call(out, column)) return;
      const text = droppedTextByColumn[column];
      if (text) out[column] = { kind: SameAgeGapKind.DROPPED, text, diedNote: '' };
    });
    return out;
  }, [wholeAgeColumns, data.columns, droppedTextByColumn]);

  /** Every age a chosen person has something in, for the header's ‹ › -- `sameAgeModel.agesOffered`,
   * the very function the list of ages is built from (`sameAgeRows.buildAgeRows` calls it over the
   * same `shownColumns(columns, chosen, null)` set), so the header can never step to an age the
   * list itself does not offer. `SameYearHeader.js`'s own `previousYearWithSomething`/
   * `nextYearWithSomething` are what actually step it, given this list. */
  const ages = useMemo(() => agesOffered({
    shown: shownColumns(data.columns, place.chosen, null),
    overviewByColumn: data.overviewByColumn,
    birthYearFor,
  }), [data.columns, place.chosen, data.overviewByColumn, birthYearFor]);

  /** T017 (`contracts/kept-place.md`): the other half of the father/mother-switch rule's own
   * gate -- "judged only when every chosen person shown has loaded or failed ... nothing is
   * dropped while anyone has failed", read as "every chosen person shown is cleanly ready"
   * (`sameAgeModel.everyChosenPersonReady`'s own doc states why). Over the same `shown` set
   * {@link ages} is built from, so the two can never disagree about who is being waited for. */
  const everyChosenShownReady = useMemo(() => everyChosenPersonReady({
    shown: shownColumns(data.columns, place.chosen, null),
    overviewByColumn: data.overviewByColumn,
    birthYearFor,
  }), [data.columns, place.chosen, data.overviewByColumn, birthYearFor]);

  /** T017: settles the pending line-change check captured above, once it genuinely can be --
   * the reader's own birth year known (`readerSameAgeState`) and every chosen person shown
   * cleanly ready (`everyChosenShownReady`), never sooner. Re-reads `place.year` before acting,
   * rather than trusting the captured age blindly: if the reader has since moved on by hand
   * (closed the age, opened another), that is their own navigation and this leaves it alone. */
  useEffect(() => {
    const pendingAge = pendingLineChangeAgeRef.current;
    if (pendingAge === null) return;
    if (readerSameAgeState !== SameAgeReaderState.OK) return;
    if (!everyChosenShownReady) return;
    pendingLineChangeAgeRef.current = null;
    if (place.year !== pendingAge) return;
    const target = ageAfterLineChange(ages, pendingAge);
    if (target === pendingAge) return;
    if (target === null) place.closeYear();
    else place.openYear(target);
  }, [
    ages, readerSameAgeState, everyChosenShownReady, place.year, place.openYear, place.closeYear,
  ]);

  /** The columns actually on screen right now (`data.shown`, which `only` has already narrowed) --
   * what the header's own line of years is scoped to. The rows below keep every chosen column
   * (dimmed, not removed, per FR-017), which is `pageColumns` itself, unfiltered. */
  const shownColumnSet = useMemo(
    () => new Set(data.shown.map((entry) => entry.column)),
    [data.shown],
  );

  // ---------------------------------------------------------------------------------------------
  // T020 fix round 1 (independent review, Important -- FR-013: "A relative with no birth year saved
  // MUST NOT be shown; **one** line MUST name them and say why").
  //
  // `SameYearPhotos.js` draws a row for every **chosen** column, dimmed rather than removed
  // (036 T027/FR-017's "the other rows MUST be dimmed" -- a dimmed row is a drawn row, so its own
  // `rowList` deliberately reads `chosen` and not `shown`). Both `data.shown` and
  // `data.chosenPeople` come from `sameYearModel`'s own `shownColumns`/`chosenColumns`, which know
  // nothing of droppedness -- so a dropped relative, chosen by FR-003's "all chosen at first"
  // default, got a **second** row of his own in the photo area, saying the very same notice the
  // list already says above the first month heading. The approved `no-birth-year` state draws no
  // such row at all: only You and Sami have one, and the notice appears exactly once.
  //
  // The fix is a display-only filter here, never a write to `place.chosen` -- the same shape
  // `chosenForRail`/`droppedFaceMask` already take for the face row (T014), and for the same
  // reason: the real state keeps whatever it held for that column, this is only what one component
  // is shown. `SameYearList` is deliberately **not** given these (it still gets `data.shown`), so
  // its own per-person gap part keeps drawing FR-013's one line -- which is the single place this
  // is now said, exactly as the prototype places it.
  //
  // Both props are filtered, not just `chosen`: `rowList` falls back to `shownList` when `chosen`
  // comes through empty, and that is genuinely reachable here (tap every other face off one at a
  // time and the real `chosen` can settle with only the dropped column `true` -- the trace
  // `SameAgeNotices.js`'s own header sets out). Filtering one and not the other would put the row
  // straight back in exactly that state.
  // ---------------------------------------------------------------------------------------------
  const shownForPhotos = useMemo(
    () => data.shown.filter((entry) => !isDropped(entry?.person)),
    [data.shown],
  );

  const chosenForPhotos = useMemo(
    () => data.chosenPeople.filter((entry) => !isDropped(entry?.person)),
    [data.chosenPeople],
  );

  const yearsLine = useMemo(() => {
    if (openAge === null) return '';
    return Object.values(pageColumns)
      .filter((col) => shownColumnSet.has(col.column))
      .sort((a, b) => a.column - b.column)
      .map((col) => `${col.label} ${col.yearText || '—'}`)
      .join('   ·   ');
  }, [openAge, pageColumns, shownColumnSet]);

  const rowAgeTextByColumn = useMemo(() => {
    const out = {};
    Object.values(pageColumns).forEach((col) => {
      out[col.column] = `${openAge} · ${col.yearText || '—'}`;
    });
    return out;
  }, [pageColumns, openAge]);

  /** T012 fix (known gap 2): the photo row's own words for a column `pageColumns` does not cover
   * (a dropped person) -- {@link droppedTextByColumn}'s own doc, above, states the bug this
   * avoids and why `gapByColumn` (also above) now reads the very same map for the list's line.
   *
   * <p>
   * <b>T020 fix round 1:</b> a dropped column no longer reaches `SameYearPhotos.js` at all
   * ({@link shownForPhotos}/{@link chosenForPhotos}, above), so its entry here is now inert rather
   * than load-bearing. It is kept deliberately: this map is keyed by column and an unused key costs
   * nothing, whereas dropping the fallback would leave that file's own `gapWording` cascade as the
   * only answer the day a dropped row is drawn again for some other reason -- which is the exact
   * garbled message T012 was written to close. `gapByColumn`'s own copy of the same fallback is
   * still live, and still the one place FR-013's line is said on this page.
   *
   * <h3>Final review fix (Important): a CONTENT column is left out, not set to `''`</h3>
   * <p>
   * `sameAgeRows.pageColumnOf`'s own `words` is `gap.text || ''` -- `''` for
   * {@link SameAgeGapKind.CONTENT}, since that case has nothing to say about the row as a whole
   * (its own `diedNote` is the separate, narrower thing it can say). Setting the key to that `''`
   * unconditionally meant it won outright over `SameYearPhotos.js`'s own key-presence rule, so a
   * person with something in the period but no photo in it never got that file's own
   * `noPhotosNote` ("No photos or videos for this period.") -- Same year's approved `no-photos`
   * state (FR-007), silently blank on Same age. Leaving the key out for CONTENT columns lets that
   * file's own cascade answer instead; its `hasPhotos`/`hasSomething` are read straight from this
   * column's own per-person data (`byColumn`), never from the shared `year` prop Same age leaves
   * undefined, so the fallback is correct here exactly as T008's own doc above explains.
   * </p> */
  const wordsByColumn = useMemo(() => {
    const out = {};
    const coveredColumns = new Set();
    Object.values(pageColumns).forEach((col) => {
      coveredColumns.add(col.column);
      if (col.kind === SameAgeGapKind.CONTENT) return;
      out[col.column] = col.words;
    });
    // A column `pageColumns` has no entry for at all (a dropped person) is the one case this
    // backfill is for -- never a CONTENT column deliberately left out just above, which
    // `coveredColumns` (every column `pageColumns` names, CONTENT or not) is what tells apart
    // from a column genuinely missing from it.
    data.columns.forEach((person, column) => {
      if (!person || coveredColumns.has(column)) return;
      out[column] = droppedTextByColumn[column] || '';
    });
    return out;
  }, [pageColumns, data.columns, droppedTextByColumn]);

  /** T020 (the approved `not-yet` state; spec Edge Cases: "An age not yet known for someone must
   * not show a count of 0 or be faded"): `SameYearPhotos.js`'s own `rowCountTextByColumn`, naming
   * exactly the columns whose row must carry no count -- the ones at an age they have not reached.
   * Their year is never read at all ({@link yearForOpenAge} returns `null` for it, T013), so the
   * "0 memories" that file would otherwise draw beside "Not {N} yet" is a confident statement
   * about data nobody fetched. Every other column is absent from this map and keeps that file's
   * own count rule, including a died one -- whose year *is* read, and whose "0 memories" is
   * therefore true (the approved `died-dated` state draws "50 · 1990 · 1" and "50 · 2013 · 0"
   * side by side). FR-005's own "56 · —" segment is untouched: only the count goes. */
  const rowCountTextByColumn = useMemo(() => {
    const out = {};
    Object.values(pageColumns).forEach((col) => {
      if (col.kind === SameAgeGapKind.NOT_YET) out[col.column] = '';
    });
    return out;
  }, [pageColumns]);

  const diedNoteByColumn = useMemo(() => {
    const out = {};
    Object.values(pageColumns).forEach((col) => { out[col.column] = col.diedNote; });
    data.columns.forEach((person, column) => {
      if (!person || Object.prototype.hasOwnProperty.call(out, column)) return;
      out[column] = '';
    });
    return out;
  }, [pageColumns, data.columns]);

  const ownerLabelByColumn = useMemo(() => {
    const out = {};
    Object.values(pageColumns).forEach((col) => {
      const suffix = [Number.isInteger(openAge) ? String(openAge) : '', col.yearText || '—']
        .filter(Boolean).join(' · ');
      out[col.column] = col.person?.isSelf === true
        ? [col.label, col.name, suffix].filter(Boolean).join(' · ')
        : [col.label, suffix].filter(Boolean).join(' · ');
    });
    return out;
  }, [pageColumns, openAge]);

  /** The column whose photo a caption is about, when the full-screen viewer has not been told one
   * by a tap yet -- the reader's own column, or the first chosen one, the nearest approximation of
   * `SameYearPhotos.js`'s own `firstLargeColumn` this file can make without its media. */
  const defaultLargeColumn = useMemo(() => {
    const columns = Object.values(pageColumns).sort((a, b) => a.column - b.column);
    const self = columns.find((col) => col.person?.isSelf === true);
    return (self || columns[0])?.column ?? null;
  }, [pageColumns]);

  // FR-005's "the full-screen viewer's caption": "You at 30 · 8 Jan 2022", the words
  // `SameYearPhotos.js`'s own T003 doc names for this exact caller. `captionDateText` is given no
  // year to strip (there is no one shared year here to duplicate), so the full date -- year
  // included -- is what it returns.
  const captionOf = useCallback((item) => {
    if (!item) return null;
    const largeColumn = Number.isInteger(place.selection?.largeColumn)
      ? place.selection.largeColumn
      : defaultLargeColumn;
    const col = Number.isInteger(largeColumn) ? pageColumns[largeColumn] : null;
    const who = col ? `${col.label} at ${openAge}` : '';
    const dateText = captionDateText(item.date, item.datePrecision, null);
    const whose = [who, dateText, item.location?.name].filter(Boolean).join(' · ');
    return [item.caption, whose].filter(Boolean).join(' · ') || null;
  }, [place.selection, pageColumns, openAge, defaultLargeColumn]);

  /** FR-005's "each map place" -- a place's own owner's year for the open age, matched by person
   * identity first (the common case: `mapPlaces` carries the very same person object this file's
   * own `pageColumns` was built from) and by id/self otherwise, for a caller that has cloned it. */
  const mapYearOf = useCallback((person) => {
    if (!person) return '';
    const match = Object.values(pageColumns).find((col) => (
      col.person === person
      || (person.personId && col.person?.personId === person.personId)
      || (person.isSelf === true && col.person?.isSelf === true)
    ));
    return match ? (match.yearText || '') : '';
  }, [pageColumns]);

  /** The footer's own line -- "The whole of age 30", or "June · Age 30" for a picked month. Same
   * age has no one shared year to build `SameYearPhotos.js`'s own default from (see this file's
   * header), so this is worded here and handed over outright. */
  const periodText = place.month === null
    ? timelineSameAgeWholeOfAgeText(openAge)
    : timelineSameAgeMonthHeadingText(place.month, openAge);

  /** FR-007's "count lines ... each for that person's own year" -- `listGroups`' own `item.text`
   * ("Sami: 2 memories →"), with that column's own period spliced in before the arrow: the month
   * and that person's own year for a month group ("May 1993"), or just their own year for
   * "Sometime that year". `undefined` (the no-override answer `SameYearList.js` already falls
   * back on) when this column's own year is not known, so a loading/not-yet/died column keeps
   * `listGroups`' own plain count rather than a line naming no period at all. */
  const countLineTextOf = useCallback((item) => {
    const base = item?.text;
    if (!base) return undefined;
    const col = pageColumns[item?.column];
    const period = col && Number.isInteger(item.monthKey)
      ? timelineMonthYearHeadingText(item.monthKey, col.year)
      : (col?.yearText || '');
    if (!period) return undefined;
    return base.replace(/ →\s*$/, ` · ${period} →`);
  }, [pageColumns]);

  /** FR-006's "a way back to everyone chosen" / FR-017's "Show all three" -- `SameYear.js`'s own
   * `showEveryoneText`, widened by one clause for FR-013's own "ages, counts, cards and 'Show
   * all' MUST come only from the people actually shown": a dropped column counts for nothing
   * here, whatever `place.chosen` happens to say for it (FR-003 starts every column chosen, a
   * dropped one included) -- otherwise "Show all three" could still be offered, and could still
   * be *wrong*, the moment the one person shown alone is narrowed to while a dropped relative sits
   * in a third column, counted as if they would appear once shown. `canChooseFace` is the same
   * predicate the face row's own tap and fading already apply, read here a third time so all
   * three can never answer differently for the one column. */
  const showEveryoneText = place.only === null ? '' : timelineShowAllChosenText(
    data.columns.reduce(
      (count, person, column) => (
        person && place.chosen[column] && canChooseFace(data.columns, column) ? count + 1 : count
      ),
      0,
    ),
  );

  /** T025/T026's own re-read on a landed write -- `announceTimelineChange()`, the one channel
   * `useSameYearData` (and Generations' own cache) already subscribe to, never a second refetch
   * route invented for this side. */
  const refreshAfterWrite = useCallback(() => {
    announceTimelineChange();
  }, []);

  // ---------------------------------------------------------------------------------------------
  // T017 (`contracts/kept-place.md`): the list of ages' own scroll offset -- `SameYear.js`'s own
  // T012 mechanism (`yearsListRef`/`restoredRef`/`handleScroll`/`handleContentSizeChange`), to the
  // letter: a one-shot restore on a content-size change (this branch really does unmount on every
  // list-to-page move, so a freshly mounted `FlatList` is always at the top until this runs), a
  // scroll report discarded while this whole pane is hidden (`visible`, below), and the one-shot
  // flag cleared again the moment the list is away so the next time it comes back restores once
  // more (see the two "list drawn" effects, further down).
  // ---------------------------------------------------------------------------------------------
  const agesListRef = useRef(null);
  const agesListRestoredRef = useRef(false);

  const handleAgesScroll = useCallback((event) => {
    if (!visible) return;
    setScrollOffset(SAME_YEAR_SCROLLS.YEARS, event?.nativeEvent?.contentOffset?.y);
  }, [visible, setScrollOffset]);

  const handleAgesContentSizeChange = useCallback(() => {
    if (agesListRestoredRef.current) return;
    agesListRestoredRef.current = true;
    const offset = scrollRef.current.years;
    if (offset > 0) agesListRef.current?.scrollToOffset({ offset, animated: false });
  }, [scrollRef]);

  // ---------------------------------------------------------------------------------------------
  // T012, FR-011: the age's own scroller, for "a picked month ... MUST scroll the list to it" --
  // `SameYear.js`'s own T022 mechanism (`yearScrollRef`/`monthTopsRef`/`monthOwedRef`/
  // `scrollListToMonth`/`handleMonthLayout`), to the letter, keyed on the open age rather than the
  // open year (the same `place.year` slot this file's own header already explains aliases to the
  // open age -- `monthTopsAgeRef` is that file's `monthTopsYearRef`, renamed for what it actually
  // holds here).
  //
  // T017: Same age now holds the age page's own scroll *offset* too, the same way Same year's
  // `yearScrollRef`/`handleYearScroll`/`handleYearContentSizeChange` do, reusing this same
  // `ageScrollRef` -- a plain scroll report (`handleAgeScroll`) and a one-shot restore
  // (`handleAgeContentSizeChange`), exactly beside the scroll-to-a-picked-month half above, which
  // owns the ref's imperative calls but never its own stored position.
  // ---------------------------------------------------------------------------------------------
  const ageScrollRef = useRef(null);
  const ageRestoredRef = useRef(false);

  const monthTopsRef = useRef(new Map());
  const monthTopsAgeRef = useRef(null);
  const monthOwedRef = useRef(null);

  const handleAgeScroll = useCallback((event) => {
    if (!visible) return;
    setScrollOffset(SAME_YEAR_SCROLLS.YEAR, event?.nativeEvent?.contentOffset?.y);
  }, [visible, setScrollOffset]);

  const handleAgeContentSizeChange = useCallback(() => {
    if (ageRestoredRef.current) return;
    ageRestoredRef.current = true;
    const offset = scrollRef.current.year;
    if (offset > 0) ageScrollRef.current?.scrollTo({ y: offset, animated: false });
  }, [scrollRef]);

  const scrollListToMonth = useCallback((key) => {
    const top = monthTopsRef.current.get(key);
    if (typeof top !== 'number') return;
    monthOwedRef.current = null;
    ageScrollRef.current?.scrollTo({ y: Math.max(0, top), animated: true });
  }, []);

  /** `SameYearList`'s own `onMonthLayout` -- each group reporting its own place, so this page can
   * scroll to the one actually owed (the month just picked) without dragging a reader who is
   * already elsewhere in the list. */
  const handleMonthLayout = useCallback((key, y) => {
    monthTopsRef.current.set(key, y);
    if (monthOwedRef.current === key) scrollListToMonth(key);
  }, [scrollListToMonth]);

  // T017: a genuinely different age opens at the top of its own list -- `place.openYear`'s own
  // `noteYearChange` has already zeroed the *stored* offset by the time this runs (the age-keeping
  // rule above, and a tapped row/card/›, all go through it); what is missing is the *native*
  // scroll, since none of those routes unmount this `ScrollView` on their own. Guarded on the
  // stored offset still being 0, so ‹ Ages and straight back into the same age (which keeps it) is
  // left alone -- `SameYear.js`'s own `drawnYearRef`, to the letter.
  const drawnAgeRef = useRef(null);
  useEffect(() => {
    if (openAge === null) {
      drawnAgeRef.current = null;
      return;
    }
    const previous = drawnAgeRef.current;
    drawnAgeRef.current = openAge;
    if (previous === null || previous === openAge) return;
    if (scrollRef.current.year === 0) ageScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [openAge, scrollRef]);

  useEffect(() => {
    if (monthTopsAgeRef.current !== openAge) {
      monthTopsAgeRef.current = openAge;
      monthTopsRef.current = new Map();
    }
    if (place.month === null) {
      monthOwedRef.current = null;
      return;
    }
    monthOwedRef.current = place.month;
    scrollListToMonth(place.month);
  }, [openAge, place.month, scrollListToMonth]);

  // ---------------------------------------------------------------------------------------------
  // T012, FR-009: the sideways swipe on the list, between ages with something -- the gesture rule
  // shared with Same year's own swipe (`tl/timelineSwipe.js`), landing on `place.goToPreviousYear`/
  // `goToNextYear` (the `useSameYearPlace` transitions this file's own `openAge` is a plain alias
  // of, see this file's header), the very functions the header's ‹ › already land on through
  // `SameYearHeader.js`'s own `previousYearWithSomething`/`nextYearWithSomething` resolution and
  // `place.openYear` above -- so "the arrow is disabled" and "the swipe does nothing" stay the
  // same answer here too. Built once, never rebuilt, and read through refs at release time, the
  // same reason `SameYear.js`'s own copy is: `PanResponder`'s handlers are plain closures, and a
  // responder rebuilt on every render would read a stale `ages` the moment a sibling state update
  // re-renders this page mid-gesture.
  // ---------------------------------------------------------------------------------------------
  const agesRef = useRef(ages);
  agesRef.current = ages;
  const stepRef = useRef(null);
  stepRef.current = place;
  const swipeRef = useRef(null);
  if (swipeRef.current === null) {
    swipeRef.current = PanResponder.create(yearSwipePanConfig({
      onPrevious: () => stepRef.current.goToPreviousYear(agesRef.current),
      onNext: () => stepRef.current.goToNextYear(agesRef.current),
    }));
  }

  const listProps = {
    shown: data.shown,
    byColumn: data.byColumn,
    overviewByColumn: data.overviewByColumn,
    statusByColumn: data.statusByColumn,
    year: yearForOpenAge,
    month: place.month,
    selection: place.selection,
    showAllFor: place.showAllFor,
    onShowAllForPerson: place.showAllForPerson,
    onShowOnlyPerson: place.showOnlyPerson,
    onBackToHighlights: place.backToHighlights,
    onRowTap: place.applyRowTap,
    onRetryPerson: data.retryPerson,
    onTapMonthHeading: place.tapMonthHeading,
    onMonthLayout: handleMonthLayout,
    openEntryId: place.openEntryId,
    onToggleMemory: place.toggleMemory,
    currentUserId,
    onOpenInJournal,
    onAfterWrite: refreshAfterWrite,
    dismissed: place.dismissed,
    onDismissed: place.dismiss,
    onRestored: place.restore,
    // FR-006 (quoted exactly): "a year-only memory under 'Sometime that year'" -- Same age's own
    // words, never Same year's "Sometime in {year}" (there is no one shared year here to name).
    sometimeLabel: TIMELINE_SAME_AGE_SOMETIME_TEXT,
    countLineTextOf,
    // T013: the list's own per-person gap line, in Same age's own words -- see `gapByColumn`'s
    // own doc above.
    gapByColumn,
  };
  const fullListOpen = sameYearFullListOpen(listProps);
  const memoryOnScreen = sameYearOpenMemoryShown(listProps);

  // ---------------------------------------------------------------------------------------------
  // T017: each scroller is owed its restore again whenever it is not the one on screen -- the two
  // views are branches (see this file's header), so opening an age really does unmount the list of
  // ages, and the age's own highlights `ScrollView` is itself replaced by `SameYearList` alone
  // while a full list is open (the two "sibling branches" the JSX below keeps, the same split
  // `SameYear.js` keeps and explains). A list that mounts fresh is at the top whatever the stored
  // offset says, and the one-shot flags above were spent on the mount before -- so each is cleared
  // for as long as its own list is away, and the first content-size change after it comes back
  // restores from `scrollRef` again. `SameYear.js`'s own equivalent pair, to the letter.
  // ---------------------------------------------------------------------------------------------
  const agesListDrawn = openAge === null;
  const ageListDrawn = openAge !== null && !fullListOpen;

  useEffect(() => {
    if (!agesListDrawn) agesListRestoredRef.current = false;
  }, [agesListDrawn]);

  useEffect(() => {
    if (!ageListDrawn) ageRestoredRef.current = false;
  }, [ageListDrawn]);

  // ---------------------------------------------------------------------------------------------
  // T017, fix-round-1 parity (`SameYear.js`'s own, FR-029): the safety net for this whole pane
  // hidden with `display: 'none'` by `TimelineScreen.js` (`visible`, above) -- that file's own doc
  // states the reasoning in full; the short version is that whether a `FlatList`/`ScrollView`
  // keeps its *native* offset across a `display: 'none'` round trip cannot be proved without a
  // device, so going hidden clears both one-shot flags (the next content-size-change restores
  // again) and coming back re-applies the stored offsets directly, for the case where coming back
  // changes no content size at all. Only one of `agesListRef`/`ageScrollRef` is ever mounted at a
  // time, so the other call here is a no-op rather than something to branch around.
  // ---------------------------------------------------------------------------------------------
  useEffect(() => {
    if (!visible) {
      agesListRestoredRef.current = false;
      ageRestoredRef.current = false;
      return;
    }
    const { years: agesOffset, year: ageOffset } = scrollRef.current;
    if (agesOffset > 0) agesListRef.current?.scrollToOffset({ offset: agesOffset, animated: false });
    if (ageOffset > 0) ageScrollRef.current?.scrollTo({ y: ageOffset, animated: false });
  }, [visible, scrollRef]);

  const body = openAge === null ? (
    <>
      <PeopleRail
        steps={data.line.steps}
        path={data.line.path}
        canSwitch={data.line.canSwitch}
        // T014 (FR-013): the display-only `chosen`, not `place.chosen` directly -- a dropped
        // column is never ticked here, whatever the real state says for it (see
        // `chosenForFaceRow`'s own doc, above).
        chosen={chosenForFaceRow}
        // T014 fix round 1 (FR-013): a dropped column is dimmed unconditionally, never only
        // while somebody else happens to be chosen too -- see `droppedFaceMaskForRail`'s own
        // doc, above, for the state `chosen` alone leaves undimmed.
        alwaysDimmed={droppedFaceMaskForRail}
        onTapFace={(column) => chooseOrLeaveOut(column)}
        onChoose={data.line.choose}
        window={data.windowStart}
        onWindowChange={setWindowStart}
        heading={TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT}
        faceHint={TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT}
        note={note}
      />

      {/* T014 (FR-013): the dropped-person notice, right under the face row -- the approved
          prototype's own `phone-ages-gaps.png` places it there, above "TRAVEL TO AN AGE". Draws
          nothing at all when nobody shown is dropped (the common case).
          T015 (FR-014): now also the reader's own "no birth year" notice, in the same container --
          see `SameAgeNotices.js`'s own header for why both belong here together. */}
      <SameAgeNotices
        columns={data.columns}
        readerState={readerSameAgeState}
        onAddBirthYear={onAddBirthYear}
      />

      {/* Shared with Generations' and Same year's own copy of this heading. */}
      <Text style={travelHeadingStyle}>{TIMELINE_TRAVEL_TO_AN_AGE_TEXT}</Text>

      <SameAgeAges
        ref={agesListRef}
        columns={data.columns}
        chosen={place.chosen}
        overviewByColumn={data.overviewByColumn}
        birthYearFor={birthYearFor}
        now={now}
        readerStatus={data.readerOverview.status}
        onRetry={data.refresh}
        onRetryPerson={data.retryPerson}
        onOpenAge={place.openYear}
        onOpenCard={place.openCard}
        onScroll={handleAgesScroll}
        onContentSizeChange={handleAgesContentSizeChange}
        readerPending={readerPending}
      />
    </>
  ) : (
    // T008: the real age page, 036's own parts fed with each person's own year
    // (`yearForOpenAge`) -- see this file's header for how each piece is wired.
    <>
      <SameYearHeader
        year={openAge}
        years={ages}
        heading={`Age ${openAge}`}
        yearsLine={yearsLine}
        backText={TIMELINE_SAME_AGE_BACK_TO_AGES_TEXT}
        onBackToYears={place.closeYear}
        onPreviousYear={place.openYear}
        onNextYear={place.openYear}
        // T011, FR-010: "Tapping the age MUST open the Journal's calendar sheet." T008 left this
        // deliberately unwired ("nothing listening means nothing tappable") because until now
        // there was no calendar to open; the sheet itself is at the end of this branch.
        onOpenCalendar={openCalendar}
      />

      {/* T015 (FR-014): the reader's own "no birth year" notice, alone -- never the full
          `SameAgeNotices` here, which would also redraw a dropped relative's own line a second
          time (that one is already said on this page via `wordsByColumn`/`gapByColumn`, T012/
          T014). See `SameAgeNotices.js`'s own header for the fold in full. */}
      <ReaderNotice state={readerSameAgeState} onAddBirthYear={onAddBirthYear} />

      <SameYearPhotos
        // T020 fix round 1 (FR-013): the dropped-free views -- see their own doc above for why
        // both are filtered and why `SameYearList` below is deliberately not.
        shown={shownForPhotos}
        chosen={chosenForPhotos}
        only={place.only}
        byColumn={data.byColumn}
        overviewByColumn={data.overviewByColumn}
        statusByColumn={data.statusByColumn}
        month={place.month}
        selection={place.selection}
        memoryOpen={memoryOnScreen}
        onStepPhoto={place.stepPhoto}
        onSelectPhoto={place.selectPhoto}
        onFocusColumn={place.focusColumn}
        onReconcile={place.reconcilePhotos}
        onShowOnlyPerson={place.showOnlyPerson}
        onRetryPerson={data.retryPerson}
        onSeeWholeYear={place.seeWholeYear}
        rowAgeTextByColumn={rowAgeTextByColumn}
        ownerLabelByColumn={ownerLabelByColumn}
        wordsByColumn={wordsByColumn}
        diedNoteByColumn={diedNoteByColumn}
        rowCountTextByColumn={rowCountTextByColumn}
        captionOf={captionOf}
        mapYearOf={mapYearOf}
        periodText={periodText}
        // T020 (FR-011's "a way back to **the whole age**"; the approved `month`/`no-photos`/
        // `nothing-month` states): Same year's own "See whole year" names a year this page does
        // not have -- the same gap `backText` and `periodText` above already close for their own
        // lines, closed here for the last one that still said "year".
        seeWholeText={TIMELINE_SAME_AGE_SEE_WHOLE_TEXT}
      />

      {!!showEveryoneText && (
        <TouchableOpacity
          style={styles.showEveryone}
          onPress={place.showEveryoneChosen}
          accessibilityRole="button"
          accessibilityLabel={showEveryoneText}
          hitSlop={HIT_SLOP}
          testID="same-age-show-everyone"
        >
          <Text style={styles.showEveryoneText}>{showEveryoneText}</Text>
        </TouchableOpacity>
      )}

      {/* T012 (FR-009): the sideways swipe's own `PanResponder`, on the list region only -- never
          the whole page, which also carries the header and the photo area above it. The same
          structural placement `SameYear.js`'s own swipe region keeps, for the same reason: the
          photo area's own touches (its ‹ ›, its tiles, full screen) are siblings of the swipe
          region rather than descendants of it. */}
      <View
        style={styles.listRegion}
        testID="same-age-list-region"
        {...swipeRef.current.panHandlers}
      >
        {fullListOpen ? (
          <View style={styles.yearFill} testID="same-age-year-fill">
            <SameYearList {...listProps} />
          </View>
        ) : (
          <ScrollView
            ref={ageScrollRef}
            style={styles.yearScroll}
            onScroll={handleAgeScroll}
            scrollEventThrottle={16}
            onContentSizeChange={handleAgeContentSizeChange}
            testID="same-age-year-scroll"
          >
            <SameYearList {...listProps} />
          </ScrollView>
        )}
      </View>

      {/* T011, FR-010: the Journal's own calendar sheet, opened by the age above, in its own
          age form (`SameYearCalendar.js`'s own `ageForm` mode). It reports a pick and never
          closes itself (`CalendarSheetBody`'s contract), so every handler here takes it down --
          see `openAgeFromCalendar` and `seeWholeAgeFromCalendar`. Given the same already-scoped
          reads as the photos and the list, so FR-007 holds by construction here too. */}
      <SameYearCalendar
        visible={calendarOpen}
        shown={data.shown}
        overviewByColumn={data.overviewByColumn}
        byColumn={data.byColumn}
        age={openAge}
        month={place.month}
        birthYearFor={birthYearFor}
        now={now}
        onOpenAge={openAgeFromCalendar}
        onSeeWholeAge={seeWholeAgeFromCalendar}
        onClose={closeCalendar}
      />
    </>
  );

  return (
    <View style={styles.root} testID="same-age">
      {body}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  root: { flex: 1 },
  // FR-006's own "way back to everyone chosen", carried over for Same age's own narrowing.
  showEveryone: { alignSelf: 'flex-start', paddingHorizontal: 18, paddingVertical: 8 },
  showEveryoneText: { color: p.primaryText, fontSize: 14, fontWeight: '600' },
  listRegion: { flex: 1 },
  yearScroll: { flex: 1 },
  yearFill: { flex: 1 },
}));
