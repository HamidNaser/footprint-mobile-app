/**
 * 036 T017 -- Same year's memory list: the part of the year page beneath T014's photos. Every
 * shown person's highlights under month headings, January to December, with "Sometime in {year}"
 * last and each row wrapped with its owner's face and name; a count line for a group in which a
 * person has memories and no highlight of their own; "<name>: and N more" opening that person's
 * own full list, plain, with **Back to highlights**; each person's loading, failed and gap parts;
 * and what tapping a row does (FR-013 to FR-016, FR-018, FR-026).
 *
 * <p>
 * Its Generations counterpart is `tl/HighlightList.js` (033 T009), and the difference is the same
 * one difference the whole feature has: <b>Same year lists three people's memories in one list,
 * where a person's own year page lists one person's.</b> So every listed item carries its owner's
 * face and name (FR-013, SC-001: "For every photo, map place and listed item, a reader can say
 * whose it is without tapping"), which `HighlightList` needs nowhere -- there is only ever one
 * owner there -- and the two offers below the rows ("and N more", and the count lines) are
 * per-person rather than the single "and N more memories from {year}" that list has.
 * </p>
 *
 * <h3>It decides nothing: every rule here is T003/T004's, applied</h3>
 * <p>
 * This file is presentational in exactly the sense `SameYearPhotos.js` (T014) is. In particular it
 * does <b>not</b> group, does not pick highlights, does not count "beyond those shown" and does
 * not work out what a tap means:
 * </p>
 * <ul>
 *   <li>{@link listGroups} -- the month headings, their order, which row sits in which group,
 *   "Sometime in {year}" last, and the count lines with their own wording (FR-013 to FR-015). This
 *   component renders its `{ key, label, items }` groups and its `highlight`/`count` rows exactly
 *   as given;</li>
 *   <li>{@link andMoreOffers} -- who has memories beyond those shown and what the offer says
 *   (FR-016). Never a count worked out here;</li>
 *   <li>{@link personFullList} -- whose full list is open, which memories are in it and which
 *   group it opens at (FR-016);</li>
 *   <li>{@link tapRow} -- the whole of FR-018, in one answer: the row's own first photo, the shown
 *   month, a year-only row returning to the whole year, and a row with no photos making its owner
 *   current with the no-photos note. This file calls it and hands the answer to T007's
 *   `applyRowTap`; it holds no selection and no month of its own;</li>
 *   <li>{@link gapWording} -- the whole of FR-026, so that a person's part of this list says the
 *   same words in the same order as their card and their photo row.</li>
 * </ul>
 * <p>
 * <b>Which memories are highlights is the server's own pick</b>, rendered in the order
 * {@link listGroups} places them, never re-picked here -- the same rule `HighlightList.js` states
 * for a person's own year page and FR-013 binds this list to ("Which memories are highlights MUST
 * be the same as on a person's own year page").
 * </p>
 *
 * <h3>FR-016's "no reason labels and no 'Not for me'" is a property of what is handed over</h3>
 * <p>
 * The full list behind "and N more" is `tl/ShowAllList.js` (033 T010), given
 * {@link personFullList}'s own `moments` -- which is the `view=all` read's own array, by identity:
 * ordinary memories, already flattened out of any trip. `ShowAllList` renders each through
 * `MomentRow` with `reason={null}`, and a reason is the only thing that can produce a chip or
 * "Not for me" at all (`MomentRow.js`'s own dismiss gate is
 * `(reason.kind === 'gathering' || reason.kind === 'trip') && reason.dismissKey`). So neither is
 * stripped here, and neither could be re-introduced here: this file passes the plain read to the
 * component that already behaves that way, exactly as a person's own year page does.
 * (The month-grouped rows above are the other branch entirely, and they carry each row owner's own
 * `isOwnTimeline` -- see the next section; nothing is shared between the two branches.)
 * `sameYearModel.js`'s own header sets out the same reasoning for the model half.
 * </p>
 * <p>
 * <b>036 T025 narrowed one half of that</b>: the owner's "Hidden trips" section (033 T019) is
 * <i>not</i> part of a relative's full list, which is what FR-016 asks for, but it <b>is</b> part
 * of the reader's own -- FR-020 binds Same year to 033 FR-016's "hidden items and showing them
 * again", applied "according to who is reading". So `isOwnTimeline`/`hiddenTrips` are passed to
 * `ShowAllList` when, and only when, the open list is the reader's own. See the T025 section
 * below.
 * </p>
 *
 * <h3>Whose row it is, is answered per row -- never once for the whole list</h3>
 * <p>
 * `MomentRow` and `TripRow` both draw a control that depends on whose Timeline they are in: a
 * trip row is "Hide" on its owner's own and "Not for me" on anybody else's
 * (`TripRow.js`'s own `isOwnTimeline ? ... : ...`, unconditional -- there is no "neither"), and a
 * memory row with a gathering or trip `reason` carries "Not for me" on anybody else's
 * (`MomentRow.js`'s own `dismissEligible = !isOwnTimeline && ...`). Both default to
 * `isOwnTimeline = false`, i.e. "a stranger's".
 * </p>
 * <p>
 * <b>Same Year lists three people's rows in one list, so a single file-wide answer is wrong by
 * construction</b> -- which is the one place this file must differ from `HighlightList.js`, where
 * `isOwnTimeline` is a prop pinned to `true` when omitted (033 T017's own fix round: "nothing said
 * → assume it's mine" is the safe default, never "nothing said → assume it's a stranger's") and
 * `TimelineScreen.js` supplies the real answer for the one person that page is showing. Here each
 * row's own owner carries it: `listGroups` puts the person on every row it emits, and that person
 * is `shownColumns`' own `person`, with the overview's `isSelf` and `personId` on it.
 * </p>
 * <p>
 * So `isOwnTimeline={item.person?.isSelf !== false}` -- the same "assume it's mine unless the data
 * actually says otherwise" default, applied per row -- and `personId={item.person?.personId ??
 * null}`, which is the "the Timeline's own personId" the dismiss call's body requires
 * (`contracts/lifeline-trips-and-dismissal.md`, 029). That is what the approved prototype's
 * `relative-actions` state asks for: <i>"Star and Hide on own rows, Not for me on a relative's."</i>
 * `LifeEventRow` is given neither -- it takes no props but its `event` and has no controls at all
 * (FR-011).
 * </p>
 *
 * <h3>036 T025: one memory open in place, and the controls that belong to whoever is reading</h3>
 * <p>
 * <b>Every piece of this already exists for one person and is reused here, not rebuilt.</b>
 * `MomentRow` holds the expand control, mounts `MemoryPanel` under itself when told it is
 * `expanded`, and draws star/Hide; `MemoryPanel` holds the date, place, text and voice notes, the
 * 404-versus-anything-else distinction (a gone memory reads as unavailable with no retry, a failed
 * one as an error with <b>Try again</b> -- FR-019's "told apart", decided there and nowhere else)
 * and "Open in Journal". `HighlightList.js` wires exactly the same five props on a person's own
 * year page, and this file wires them the same way, with one difference that is the whole of this
 * feature: <b>three people's rows at once</b>.
 * </p>
 * <ul>
 *   <li><b>`openEntryId` is one value for the page, compared per row</b> -- a row is expanded when
 *   its own `moment.entryId` equals it. So opening a second person's memory closes the first
 *   without this file tracking anything: there is only ever one id, and at most one row can match
 *   it. FR-019's "one at a time" is T007's `openMemory`/`toggleMemory` to decide (a tap on the one
 *   already open closes it), and this component only reports the tap -- `onToggleMemory` is that
 *   transition, called with the row's own entry id, exactly as `TimelineScreen.js` calls its own.
 *   </li>
 *   <li><b>`currentUserId` is the reader, and is the same for every row</b> -- which is right, and
 *   is <i>not</i> the same question as the per-row `isOwnTimeline` above. A memory row's star/Hide
 *   and `MemoryPanel`'s "Open in Journal" are both gated on who <b>wrote</b> the memory
 *   (`isOwnMemory`, `MomentRow.js`'s `showOwnControls`), which is a fact about the entry rather
 *   than about the row it is drawn in. A relative's memory is written by the relative, so a
 *   relative's row carries neither -- which is what User Story 6 Scenario 2 asks for ("her own
 *   memory ... carries star, Hide and, when opened, Open in Journal; a relative's carries none of
 *   these"), and it holds here as a property of the data rather than as a rule this file
 *   applies.</li>
 *   <li><b>`onAfterWrite` closes T017's own flag</b>: until this task nothing was wired, so a
 *   successful Hide on an own trip row stayed on screen until some unrelated refetch. Every memory
 *   row, every trip row and the full list are now given it, the same one call
 *   `HighlightList.js`/`ShowAllList.js` already take -- the page closes over the refetch (see
 *   `SameYear.js`), never this file, which has no reads of its own.</li>
 *   <li><b>Hidden trips (FR-016's own half) are offered in the reader's own full list only.</b>
 *   `ShowAllList` gates its "Hidden trips" section on `isOwnTimeline`, and the `hiddenTrips` array
 *   is `view=all`'s own, carried for the owner alone. Both are passed <i>only</i> when the open
 *   list is the reader's own, so a relative's full list is withheld the section because of whose
 *   it is -- never merely because that read happened to carry none (fail-closed; FR-016's "no
 *   reason labels and no 'Not for me'" has the same shape one paragraph up).</li>
 * </ul>
 * <p>
 * <b>Fix round 1 (review Important 1) added one export to that</b>:
 * {@link sameYearOpenMemoryShown}, which answers whether the page's one `openEntryId` still names a
 * memory this list draws a row for. It exists because the page's half-height large photo must
 * follow the panel that is actually on screen rather than the id that is held -- see that
 * function's own doc for the two routes that part them, and why the id itself is deliberately left
 * alone.
 * </p>
 *
 * <h3>036 T026: one dismissal, every row showing that pick (FR-020, FR-028)</h3>
 * <p>
 * FR-020's second half -- "A 'Not for me' or its Undo MUST apply to every row on the page showing
 * the same pick, and change nobody else's view" -- is the one piece of dismissal behaviour that
 * cannot live in a row, and `research.md` R7 says why: <b>the server keeps a dismissal by viewer
 * and pick, not by person</b> ("so one dismissal covers every row showing that pick"), while "a
 * row only knows about itself". Its decision is the shape built here: <i>"Same Year keeps the
 * page's dismissed picks and draws the placeholder for every row with that key."</i>
 * </p>
 * <ul>
 *   <li><b>The state is the page's, never this file's.</b> `dismissed` is T007's own
 *   `Map<dismissKey, entryId|null>` (`useSameYearPlace`), handed in as a prop, with `onDismissed`/
 *   `onRestored` its two transitions -- so a year change empties it where it is held (T007), and
 *   this component holds nothing that could disagree with it. That is the one difference from
 *   `HighlightList.js`, which keeps the identical map in its own `useState`: a person's own year
 *   page has one list and nothing else to tell, where Same Year's page has three columns' rows and
 *   a hook that already owns "what the reader has done".</li>
 *   <li><b>Every row showing that pick is replaced by {@link DismissedPlaceholder}</b> -- the
 *   T016-extracted component, so both sides draw the same words with the same two calls
 *   (`restoreCandidate`, then `onAfterWrite`). Replaced <i>including the row that was tapped</i>,
 *   which is deliberate: `MomentRow`/`TripRow` each hold a local `isDismissed` of their own that
 *   nothing outside them can clear, so leaving the tapped row to its own placeholder would mean an
 *   Undo taken on <i>another</i> row restored every row but that one. One source of truth for the
 *   whole page is what makes "its Undo applies to every row showing the same pick" true in both
 *   directions. The rows still report through `onDismissed`/`onRestored` (that is how the page
 *   learns at all) and still keep their own placeholder for the instant before the page's state
 *   lands.</li>
 *   <li><b>A dismissed pick no row shows any more is appended after the rows</b>, with its Undo --
 *   the second layer `HighlightList.js` keeps for one person, generalised to three columns. A
 *   dismissed trip always reaches this state (`contracts/lifeline-trips-and-dismissal.md`: it
 *   leaves the highlights outright), and so does a memory whose only reason was the dismissed
 *   gathering. <b>Judgment call:</b> `HighlightList.js` appends only for a key whose item is
 *   <i>gone</i>, leaving a memory still present under another reason to its own row's inline Undo
 *   (`MomentRow`'s `showInlineUndo`) -- which cannot work here, the row having been remounted
 *   fresh. So the rule here is the simpler and stricter one: <b>a dismissed key with no drawn row
 *   showing it is appended, always</b>, so the Undo is never lost, at the cost of sitting under
 *   the rows rather than beside the memory's own. The web's own fix-round note already settled
 *   that appending "is sufficient for FR-027's 'in its place'" (`029`, `spec.md`'s "Changes during
 *   build").</li>
 *   <li><b>A declared life event is never replaced</b>, whatever its reason carries: it has no
 *   "Not for me" to have been dismissed (FR-011 -- "no picture and no controls").</li>
 *   <li><b>Nothing is drawn in a person's open full list.</b> FR-016 gives that list "no reason
 *   labels and no 'Not for me'", and a placeholder appended there would be exactly the "Not for
 *   me" it withholds. The full-list branch returns before any of this.</li>
 *   <li><b>FR-028 needs no code here.</b> "A star, Hide, 'Not for me' or Undo that fails MUST say
 *   so and leave the row as it was": a row calls `onDismissed` only <i>after</i> its own
 *   `dismissCandidate` resolves (`MomentRow.js`/`TripRow.js`), and `DismissedPlaceholder` calls
 *   `onRestored` only after `restoreCandidate` resolves, each saying
 *   {@link TIMELINE_CAPTION_SAVE_ERROR_TEXT} on its own failure. So a failed write records nothing
 *   for the page, which is what stops the one failure shape a three-column page has and a
 *   one-person list does not: <i>some</i> rows showing the pick changed and the rest not.</li>
 * </ul>
 *
 * <h3>What is deliberately not here</h3>
 * <ul>
 *   <li><b>Scrolling the list to a picked month is the page's</b> (T022, FR-023), not this
 *   component's -- it has no scroller of its own (see "No scroller of its own" below). What T022
 *   added here is the two halves it cannot do from outside: the <b>"show above" affordance on every
 *   month heading</b>, and <b>`onMonthLayout`</b>, each group reporting its own top so the page has
 *   somewhere to scroll to. Both are described at {@link MonthHeading} and at the groups' own
 *   `onLayout`; neither picks a month or scrolls anything.</li>
 *   <li><b>The dimming of the other people's photo rows</b> (FR-017) is not here and cannot be:
 *   this list <i>does</i> narrow to the person shown alone -- it is handed `shownColumns`' own
 *   answer, which collapses to that one column -- while the <b>photo rows above it</b> keep a row
 *   per chosen person with the others dimmed. The two readings of `only` are stated at
 *   `sameYearModel.js`'s {@link chosenColumns}; `SameYearPhotos.js` is where the dimming is drawn.
 *   What belongs here is the tap that starts it, {@link Owner}'s own, wired by T027.</li>
 * </ul>
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>The owner's face sits to the left of the row; the name and the place are on the row's
 *   own meta line.</b> ⚠ <b>T017 deferred this and got it wrong, and the deferral note itself is
 *   why</b> -- it read "content and taps match the prototype; the placement of the name is the one
 *   difference", which invited T030 to re-check a <i>name</i> and nothing else. There were two
 *   differences, not one: the prototype's `row()` builds that line as <b>chip, name, date,
 *   place</b> ("Sami · 14 Oct · Amman"), and T017 drew the name under the face and the place
 *   nowhere at all. T030 moved the name; <b>fix round 1 added the place</b>. Both now go through
 *   `MomentRow`/`TripRow`'s own optional `ownerName`/`placeName` props -- additive, so Generations
 *   passes neither and its rows are byte-identical (FR-031, SC-007) -- and the gutter holds
 *   nothing but the face. See {@link Owner} and {@link placeShownBy}. <b>The lesson that
 *   generalises: a deferral note must name what is actually unresolved, never summarise the rest
 *   as matching</b> -- a later task reads the note instead of the picture.</li>
 *   <li><b>A declared life event's row is not tappable</b>, exactly as in `HighlightList.js`,
 *   where a life event is dispatched to neither `onFocusMoment` nor anything else: it has no
 *   memories of its own to show a photo from, and FR-018 names "a memory's or trip's row". A
 *   person whose only item in a group is a life event therefore has nothing to tap there, which is
 *   the same answer that list already gives.</li>
 *   <li><b>A person's gap part is drawn above the month headings, not among them.</b> It is what
 *   explains their absence from every heading below it -- "Couldn't load · Try again" after the
 *   list would read as a footnote to memories that are not there. `data-model.md` states no place
 *   for it.</li>
 *   <li><b>The gap is worded for the whole year, never for the picked month.</b> FR-023 keeps this
 *   list on the whole year while a month is picked ("the list MUST keep the whole year"), so the
 *   period its words name is the year. The photo row above it is the part that speaks for the
 *   picked month, and `SameYearPhotos.js` words its own gap accordingly.</li>
 *   <li><b>Nothing listening means nothing tappable</b>, as everywhere else in this feature: a
 *   failed person's own words are a plain `Text` with no `onRetryPerson` wired, never a
 *   `Touchable` that swallows the touch and does nothing.</li>
 *   <li><b>No scroller of its own -- and ⚠ the page MUST branch around the two modes, not wrap
 *   this one component in one `ScrollView`.</b> In the month-grouped view this is plain content of
 *   whatever height its rows come to, and the page scrolls it (T019; T022 is what scrolls it to a
 *   month -- the same boundary `SameYearPhotos.js` keeps). But <b>when a person's full list is open
 *   this renders `ShowAllList`, which brings its own `FlatList`</b> (that component's own
 *   long-standing choice, 033 T010), and a `FlatList` inside a `ScrollView` of the same orientation
 *   is both a React Native warning ("VirtualizedLists should never be nested") and, worse, a
 *   silently blank region: a `flex: 1` child measured inside an auto-height scroll content view
 *   comes out zero-height.
 *   <p>
 *   `TimelineScreen.js` already keeps exactly these two as sibling branches at screen level for
 *   Generations -- a `ScrollView` for highlights, a plain `<View style={flexFill}>` for Show all --
 *   and Same Year's page must do the same. {@link sameYearFullListOpen} is exported for precisely
 *   that: given the same props this component is given, it answers whether the full list is open
 *   right now, so the page can pick its wrapper without reaching into `personFullList` itself (and
 *   without the wrong shortcut of testing `showAllFor != null`, which is still "open" for a person
 *   who is no longer shown, where `personFullList` already returns `null`). This file's own root
 *   takes `flex: 1` in that branch so a bounded parent is filled rather than collapsed.</p></li>
 * </ul>
 */

import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Avatar from '../../Avatar';
import DismissedPlaceholder from '../DismissedPlaceholder';
import LifeEventRow from '../LifeEventRow';
import MomentRow from '../MomentRow';
import ShowAllList from '../ShowAllList';
import TripRow from '../TripRow';
import {
  TIMELINE_MONTH_SHOWN_ABOVE_TEXT,
  TIMELINE_SHOW_MONTH_ABOVE_TEXT,
  TIMELINE_SHOW_ONLY_PERSON_HINT_TEXT,
  timelineRealName,
  timelineShortName,
} from '../timelineWording';
import {
  SOMETIME,
  SameYearGapKind,
  SameYearStatus,
  andMoreOffers,
  gapWording,
  listGroups,
  personFullList,
  pickedMonth,
  tapRow,
  yearFor,
  yearHasSomething,
} from './sameYearModel';
import { makeStyles } from '../../../theme/makeStyles';






/** The approved prototype's own dot beside the month whose memories are the ones shown above --
 * arrangement, not wording (`timelineWording.js` holds the words). */
const PICKED_MARKER = '●';

const OWNER_FACE_SIZE = 28;
const GAP_FACE_SIZE = 24;

const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/** A read nobody has started, for a column with no overview entry: loading, never an empty ready
 * one (FR-027, and the same default `useSameYearData` and `SameYearPhotos.js` both apply). */
const LOADING_READ = Object.freeze({ status: SameYearStatus.LOADING, overview: null });

/** The overview's year rows out of either read shape -- `{ years }` or `{ overview: { years } }`.
 * `sameYearModel`'s own copy is private to that module; `SameYearYears.js` and
 * `SameYearPhotos.js` already keep the same four lines for the same reason. */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/** The first of the values that is a real year the backend knows -- its `0` means "unknown". */
function firstKnownYear(...values) {
  for (const value of values) {
    if (Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

/**
 * One shown person's name, face and gap for this list -- `gapWording`'s own answer and nothing of
 * this file's own. The column's person comes first and the overview's second, the same order
 * `SameYearPhotos.js` and `SameYearYears.js` read them in: the overview is where the birth and
 * death years live, and the column's person is all there is until it lands.
 *
 * <p>
 * <b>041 T004:</b> `year` is read through {@link yearFor}, exactly as `listGroups` already reads
 * it (T001) -- a plain number for Same year's own case, unchanged, or a caller's
 * `yearFor(person)` resolving each person's own year once Same age hands one over. Before this
 * task the raw `year` prop was compared and passed on directly, which happened to agree with
 * `yearFor`'s answer for every number Same year has ever passed (a function would ignore the
 * `person` it is handed), but would have silently matched nothing and said the wrong thing the
 * moment a caller's year started to differ by person.
 * </p>
 */
function describePerson(entry, input) {
  const { column, person } = entry;
  const { byColumn, overviewByColumn, statusByColumn, year, gapByColumn } = input;

  const read = (overviewByColumn && overviewByColumn[column]) || LOADING_READ;
  const fromOverview = read.overview?.person || null;
  const data = (byColumn && byColumn[column]) || {};
  const moments = Array.isArray(data.moments) ? data.moments : [];
  const highlights = Array.isArray(data.highlights) ? data.highlights : [];

  // 041 T004: this person's own resolved year, never the raw `year` prop -- see this function's
  // own header.
  const personYear = yearFor(year, person);
  const yearRow = yearRowsOf(read).find((row) => row?.year === personYear) || null;
  const status = statusByColumn?.[column] || read.status || SameYearStatus.LOADING;

  // "Has something" for the year -- the list keeps the whole year even while a month is picked
  // (FR-023). The overview's own row, or, for a person whose year read landed before their
  // overview did, what that read itself holds.
  const hasSomething = yearHasSomething(yearRow) || moments.length > 0 || highlights.length > 0;

  // 036 T030: the two names this feature keeps apart -- `name` for an `Avatar`'s own initial,
  // `label` ("You" for the reader) for everything a person is actually shown or told. See
  // `timelineWording.js`.
  const whose = { isSelf: person?.isSelf ?? fromOverview?.isSelf, name: person?.name || fromOverview?.name || '' };

  // 041 T013: a caller's own gap for this column, in place of this file's own cascade -- see
  // `gapByColumn`'s own doc above for why Same age's caller needs this and Same year's does not.
  const gap = (gapByColumn && Object.prototype.hasOwnProperty.call(gapByColumn, column))
    ? gapByColumn[column]
    : gapWording({
      status,
      hasSomething,
      birthYear: firstKnownYear(fromOverview?.birthYear, person?.birthYear),
      deathYear: firstKnownYear(fromOverview?.deathYear, person?.deathYear),
      year: personYear,
    });

  return {
    column,
    person,
    name: timelineRealName(whose),
    label: timelineShortName(whose),
    avatar: person?.avatar ?? fromOverview?.avatar ?? null,
    gap,
  };
}

/** The shown people this component will actually draw -- the one filter both it and
 * {@link sameYearFullListOpen} apply, so the page's branch and this component's own branch can
 * never disagree about who is shown. */
function shownEntries(shown) {
  return (Array.isArray(shown) ? shown : []).filter(
    (entry) => entry && Number.isInteger(entry.column),
  );
}

/** T026: no dismissals at all, as the same empty `Map` every render -- so a page that holds none
 * (or a caller that passes none) costs no new identity below. */
const NO_DISMISSALS = new Map();

/** T026: the page's own dismissed picks, defensively (`dismissed` is T007's `Map`; anything else
 * is read as "nothing is dismissed" rather than thrown over). */
function dismissedKeys(dismissed) {
  return dismissed instanceof Map ? dismissed : NO_DISMISSALS;
}

/**
 * T026: the pick a listed item's row <i>shows</i>, as the dismiss key it would be dismissed under
 * -- or `null` for a row that shows no pick that could be dismissed.
 *
 * <p>
 * It is the row components' own reading of the same field, not a second one: `MomentRow`'s dismiss
 * calls `dismissCandidate(reason.dismissKey, personId)` and `TripRow`'s does the same with the
 * trip's own key, which is `highlight.reason.dismissKey` there too. A declared life event is
 * excluded because it has no controls at all (FR-011), so it has nothing that could have been
 * dismissed, whatever its `reason` happens to carry.
 * </p>
 */
function pickShownBy(highlight) {
  const key = highlight?.reason?.dismissKey || null;
  if (!key) return null;
  const dismissable = highlight?.kind === 'moment' || highlight?.event?.type === 'trip';
  return dismissable ? key : null;
}

/**
 * <b>036 T030 fix round 1</b> -- <i>where</i> a listed item was, as the last part of its row's own
 * meta line: `''` for an item with no resolved place, which draws nothing.
 *
 * <p>
 * The approved states draw it on every listed memory and every trip -- "You · 8 Jan · Amman",
 * "Sami · 13 Jan · Zarqa", "Yusuf · 18 Jan · Salt", "A gathering of 11 · Sami · 9 Mar · Zarqa",
 * "Trip · You · 9 Jun · Lisbon" -- and the prototype's own `row()` builds exactly that order:
 * chip, name, date, place. This is the same `location` every other surface of this feature already
 * reads (`SameYearPhotos.js`'s large-photo and full-screen captions, `MemoryPanel`'s own place
 * line, `YearMedia.js`'s caption on the other side of the tab), never a second resolution of it.
 * </p>
 *
 * <p>
 * <b>A trip has no place of its own on the read</b> (its `event` carries a title, a date and a
 * precision, and that is all -- the web's own released `TripRow.jsx` draws none for the same
 * reason), so its place is the first of its member memories that has one. That is deliberately the
 * same rule `TripRow.js`'s own {@link firstTripPhoto} already applies to the members' photos, so
 * the thumbnail and the place a trip row shows come from the same place in the same order.
 * </p>
 *
 * <p>
 * <b>A declared life event is excluded</b>, and that is the prototype's own exclusion rather than
 * an omission here: its `row()` guards the place with {@code m.place && !m.life}, and
 * `phone-relative-actions.png` draws "Life event · You · 4 Mar" with no place beside a gathering
 * row that has one. See `LifeEventRow.js`'s own header.
 * </p>
 */
function placeShownBy(highlight) {
  if (highlight?.kind === 'moment') return highlight.moment?.location?.name || '';
  if (highlight?.event?.type === 'trip') {
    const members = Array.isArray(highlight.tripMembers) ? highlight.tripMembers : [];
    for (const member of members) {
      const name = member?.location?.name;
      if (name) return name;
    }
  }
  return '';
}

/**
 * Whether one person's full list (FR-016) is open right now, for the page that wraps this
 * component -- `true` exactly when {@link SameYearList} would render `ShowAllList` instead of the
 * month-grouped view.
 *
 * <p>
 * <b>Why this is exported at all:</b> `ShowAllList` brings its own `FlatList`, so the two modes
 * need different wrappers from the page -- a scroller for the month groups, a plain bounded `View`
 * for the full list -- exactly as `TimelineScreen.js` already branches between them for
 * Generations. See this file's header ("No scroller of its own") for what goes wrong when they
 * share one `ScrollView`.
 * </p>
 *
 * <p>
 * It is `personFullList`'s own answer, not a reading of `showAllFor`: a `showAllFor` naming a
 * person who is no longer among the shown people is <i>not</i> an open list (FR-007), and that is
 * T004's rule to state, never the page's.
 * </p>
 *
 * @param {object} [props] the same `shown`/`byColumn`/`year`/`showAllFor` given to
 *   {@link SameYearList}; extra props are ignored, so the page can pass its whole object.
 * @returns {boolean}
 */
export function sameYearFullListOpen(props) {
  const { shown, byColumn, year, showAllFor } = props || {};
  return personFullList({
    shown: shownEntries(shown), byColumn, year, showAllFor,
  }) !== null;
}

/**
 * <b>Fix round 1 (review Important 1)</b> -- whether the one open memory (FR-019) is still a
 * memory this list actually draws a row for.
 *
 * <p>
 * <b>What it is for.</b> `openEntryId` is one id for the whole page and is not cleared when the
 * page changes what it shows, so it can name a memory that has no row on screen any more. The only
 * thing that then reads wrong is the page's own <b>half-height large photo</b> (FR-019's shrink,
 * `SameYearPhotos`' `memoryOpen`): the panel is simply not drawn, because no row matches the id,
 * but a flag read as `openEntryId !== null` would leave the photo shrunk under nothing, with no
 * way back but opening and closing another memory. So the page asks this instead of asking whether
 * an id is held. <b>Two routes reach it today</b>, and one change covers both:
 * </p>
 * <ul>
 *   <li><b>Another person's full list.</b> With a memory open, tapping a different person's "and N
 *   more" (or one of their count lines) replaces the month-grouped view with that person's
 *   `ShowAllList`, whose rows are their memories alone -- so the open id matches nothing there.</li>
 *   <li><b>A write's own re-read.</b> `onAfterWrite` re-reads all three people's year, and a row
 *   can come back missing: hiding the memory that is open is the plain case, and so is a memory
 *   that is no longer shared with the reader.</li>
 * </ul>
 * <p>
 * <b>Why this rather than clearing `openEntryId`.</b> Generations clears its own on both moves
 * (`TimelineScreen.js`'s `showAll` and `backToHighlights`), and clearing here would answer the
 * first route alone -- a refetch is nobody's transition to clear on. Deriving the flag from what is
 * drawn answers both, and it keeps this side's own rule, which is deliberate and stated at the
 * `expandedEntryId` passed to `ShowAllList` below: there is one open memory for the page, so coming
 * <i>back</i> to the highlights finds it still open rather than closed behind the reader's back.
 * </p>
 *
 * @param {object} [props] the same props given to {@link SameYearList} -- `shown`/`byColumn`/
 *   `year`/`showAllFor` and `openEntryId`; extra props are ignored, so the page can pass its whole
 *   object, which is what stops the page's answer and this component's own rows disagreeing.
 * @returns {boolean} `false` whenever no memory is open at all, which is the common case and costs
 *   nothing.
 */
export function sameYearOpenMemoryShown(props) {
  const { shown, byColumn, year, showAllFor, openEntryId, dismissed } = props || {};
  if (!openEntryId) return false;
  const entries = shownEntries(shown);
  const dismissals = dismissedKeys(dismissed);

  // Exactly the branch that is actually drawn, and never the other: a month-grouped row is not on
  // screen while a full list is open, and the full list's rows are not on screen while it is not.
  const fullList = personFullList({ shown: entries, byColumn, year, showAllFor });
  if (fullList) {
    // `ShowAllList` draws a panel for the rows of `moments` alone -- the "Hidden trips" footer
    // beneath them is trip rows, which carry no expand control and no panel (see T025, above).
    return fullList.moments.some((moment) => moment?.entryId === openEntryId);
  }

  // The month-grouped view: a panel is `MomentRow`'s, so only a memory *highlight* can be the open
  // one. A count line names memories that have no row of their own until their list is opened.
  //
  // T026 adds the third route to a held id with no panel under it (the other two are at this
  // function's own header): a row showing a pick the page has dismissed is replaced by
  // `DismissedPlaceholder`, which draws no panel -- and that can be done from *another person's*
  // row, so no transition on this memory's own row could have cleared the id either.
  return listGroups({ shown: entries, byColumn, year }).some((group) => (
    Array.isArray(group.items) ? group.items : []
  ).some(
    (item) => item?.type === 'highlight'
      && item.highlight?.kind === 'moment'
      && item.highlight.moment?.entryId === openEntryId
      && !dismissals.has(pickShownBy(item.highlight)),
  ));
}

/**
 * 036 T022 -- one group's heading, with FR-023's own way of picking that month.
 *
 * <p>
 * Three states, and the difference between them is the whole of what this draws:
 * </p>
 * <ul>
 *   <li><b>A month, not picked</b> -- the month's name and "show above", tappable. The words are
 *   the approved prototype's and say what the reader will see: the large photo, the rows and the
 *   map are literally above this list, and the tap limits them to this month.</li>
 *   <li><b>A month, picked</b> -- the same heading reading "shown above", marked as the selected
 *   one, and <b>still tappable</b>: FR-023 makes that same heading the way back ("tapping the
 *   picked month's heading again MUST restore the whole year"). Which of the two a tap means is
 *   T007's {@link tapMonthHeading} to decide, never this component's -- it reports the month and
 *   nothing else, exactly as every other control in this file reports a tap.</li>
 *   <li><b>"Sometime in {year}"</b> -- a plain heading, with no affordance at all. It is no month,
 *   so there is nothing it could limit the photos to; the prototype draws it plain, and T007's own
 *   comment agrees ("a heading that is not a month at all limits nothing"). Drawing it as a button
 *   that silently restored the whole year would be the swallowed touch this feature refuses
 *   everywhere else.</li>
 * </ul>
 * <p>
 * And with no `onTap` given at all, every heading is plain -- "nothing listening means nothing
 * tappable", the same rule `SameYearHeader.js`'s year and `SameYearYears.js`'s cards follow.
 * </p>
 *
 * <h3>041 T004: "Sometime that year" is the caller's own words, for the one heading that named a
 * year nobody shown necessarily shares</h3>
 * <p>
 * Before this task the {@link SOMETIME} group's own heading was `group.label` -- `listGroups`'
 * (T001) `"Sometime in {year}"`, built from "the first shown entry's own resolved year", a
 * placeholder that is harmless for Same year (one shared year, so the placeholder is always
 * right) and wrong the moment a caller's years differ by person: the group can hold several
 * people's items at once, and nothing says the first shown person's year is the right one to
 * print on all of them. So this heading, alone among the headings here, is {@link sometimeLabel}
 * when the caller gives one -- never derived from `group.label` at all, which is what keeps a
 * caller with differing years from ever having the wrong one reach the screen. Falling back to
 * `group.label` when none is given is exactly Same year's own case, unchanged.
 * </p>
 */
function MonthHeading({ group, picked, onTap, sometimeLabel }) {
  const styles = useStyles();
  const headingText = group.key === SOMETIME && typeof sometimeLabel === 'string'
    ? sometimeLabel
    : group.label;

  const label = (
    <Text style={styles.heading} testID={`same-year-list-heading-${group.key}`}>
      {headingText}
    </Text>
  );

  const isMonth = pickedMonth(group.key) !== null;
  if (!isMonth || typeof onTap !== 'function') return label;

  const words = picked ? TIMELINE_MONTH_SHOWN_ABOVE_TEXT : TIMELINE_SHOW_MONTH_ABOVE_TEXT;

  return (
    <TouchableOpacity
      style={styles.headingRow}
      onPress={() => onTap(group.key)}
      accessibilityRole="button"
      // The month, then what tapping it does or has already done -- the same shape
      // `SameYearHeader.js` gives its own year control, so a screen reader announces both without
      // a second visible string.
      accessibilityLabel={`${headingText}, ${words}`}
      accessibilityState={{ selected: !!picked }}
      hitSlop={HIT_SLOP}
      testID={`same-year-list-month-${group.key}`}
    >
      {label}
      {/* The affordance is one child of the row, so the month's name stays hard left and this
          stays hard right whatever is inside it. */}
      <View style={styles.above}>
        {/* The prototype's own dot beside the month being shown. Kept as its own node rather than
            folded into the words, so that the words stay exactly `timelineWording.js`'s -- a glyph
            inside a string is a glyph a screen reader reads out. */}
        {!!picked && (
          <Text style={styles.shownMarker} testID={`same-year-list-above-marker-${group.key}`}>
            {PICKED_MARKER}
          </Text>
        )}
        <Text
          style={[styles.showAbove, picked && styles.shownAbove]}
          testID={`same-year-list-above-${group.key}`}
        >
          {words}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Whose a listed item is -- FR-013's "each with its owner's face and name", and SC-001.
 *
 * <p>
 * <b>036 T027 (FR-017) made it a control</b>: "Tapping the face beside a listed memory MUST show
 * only that person." The tap reports the row's <i>own</i> column and decides nothing -- T007's
 * `showOnlyPerson` is the transition, and it is the very same `only` field a tapped card on the
 * list of years sets (FR-006), so both routes land on one state and share one way back.
 * </p>
 * <p>
 * With nobody listening it stays the plain `View` T017 drew: "nothing listening means nothing
 * tappable", the rule this whole file keeps, and a face that swallowed the touch and did nothing
 * would be worse than one that is simply a face.
 * </p>
 *
 * <h3>036 T030: the face here, the name in the row</h3>
 * <p>
 * T017 drew the name <i>under</i> the face in this gutter, flagging the arrangement for T030 as a
 * genuine difference from the prototype rather than a styling one. It is: every approved state
 * that lists a memory puts the owner's name <b>first on the row's own second line</b>, beside the
 * date and the place and after the reason chip -- "You · 8 Jan · Amman", "Sami · 13 Jan · Zarqa",
 * "Yusuf · 2019 · Salt" -- with nothing but the face in the gutter. FR-013's "face and name" is
 * satisfied either way; which of the two it is, is exactly what the prototype settles.
 * </p>
 * <p>
 * So the name moved into `MomentRow`/`TripRow`/`LifeEventRow`'s own meta line, through an optional
 * `ownerName` prop those three now take. It is <b>additive</b>: Generations' own year page passes
 * none and draws exactly what it drew before (FR-031, SC-007), because there one page is one
 * person and naming them on every row would say nothing. It is also the only place the name could
 * go without being duplicated -- drawn here as well, every row would say "You" twice.
 * </p>
 * <p>
 * <b>Fix round 1 carried the other half of that same line across</b>: the place, after the date.
 * T030's own sweep moved the name and left the place behind, because T017's deferral note said
 * only the name was in question -- see this file's header for the note and why it misled. The
 * prop is `placeName`, on the same two rows, and {@link placeShownBy} is the one place the
 * item's own `location` is read.
 * </p>
 */
function Owner({ who, column, testID, onShowOnlyPerson }) {
  const styles = useStyles();
  const label = who?.label || '';
  const face = <Avatar src={who?.avatar} name={who?.name || ''} size={OWNER_FACE_SIZE} />;

  if (typeof onShowOnlyPerson !== 'function' || !Number.isInteger(column)) {
    return (
      <View style={styles.owner} testID={testID} accessible accessibilityLabel={label}>
        {face}
      </View>
    );
  }

  return (
    <TouchableOpacity
      style={styles.owner}
      onPress={() => onShowOnlyPerson(column)}
      accessibilityRole="button"
      accessibilityLabel={label}
      // What the tap does, as the face's own hint -- never folded into the label, which is whose
      // face this is (the same split `PeopleRail.js` keeps for its own faces).
      accessibilityHint={TIMELINE_SHOW_ONLY_PERSON_HINT_TEXT}
      hitSlop={HIT_SLOP}
      testID={testID}
    >
      {face}
    </TouchableOpacity>
  );
}

/**
 * Same year's memory list.
 *
 * @param {object} props
 * @param {Array<{column: number, person: object}>} [props.shown] who is on screen, in column
 *   order -- `sameYearModel.shownColumns`' own answer (FR-007).
 * @param {Array<object>|object} [props.byColumn] `useSameYearData().byColumn`.
 * @param {Object<number, object>} [props.overviewByColumn] `useSameYearData().overviewByColumn`.
 * @param {Object<number, string>} [props.statusByColumn] one combined status per column.
 * @param {number} [props.year] the open year.
 * @param {number|null} [props.month] the picked month 1-12, or `null` for the whole year. Read by
 *   {@link tapRow}, and by the month headings, which say which of them is the one shown above --
 *   never to filter: the list itself always shows the whole year (FR-023).
 * @param {{keys?: object, largeColumn?: number|null}} [props.selection] T007's own selection,
 *   handed to {@link tapRow}.
 * @param {{column: number, month?: number|'sometime'}|null} [props.showAllFor] T007's own
 *   `showAllFor`: whose full list is open, and where it opens (FR-016).
 * @param {(moment: object) => object|null} [props.authorOf] forwarded to `personMedia` through
 *   {@link tapRow}.
 * @param {(column: number, month?: number|'sometime') => void} [props.onShowAllForPerson] T007's
 *   `showAllForPerson` -- an "and N more" offer (no month) or a count line (its own group).
 * @param {(column: number) => void} [props.onShowOnlyPerson] T027, FR-017: a tapped face beside a
 *   listed memory -- T007's `showOnlyPerson`, which sets the one `only` field a tapped card sets
 *   too (FR-006). Absent means no face is tappable at all (the face itself is still drawn, FR-013).
 * @param {() => void} [props.onBackToHighlights] T007's `backToHighlights`.
 * @param {(answer: object, row: object) => void} [props.onRowTap] T007's `applyRowTap`, given
 *   {@link tapRow}'s whole answer (FR-018). The second argument is the row that was tapped, for a
 *   caller that wants it; `applyRowTap` ignores it.
 * @param {(month: number) => void} [props.onTapMonthHeading] T022: a tapped month heading --
 *   T007's `tapMonthHeading`, which picks that month or, on the one already picked, restores the
 *   whole year (FR-023). Absent means no heading is tappable at all.
 * @param {(key: number|string, y: number) => void} [props.onMonthLayout] T022: where each group
 *   sits in this list, as it is laid out -- for the page to scroll to a picked month (FR-023).
 *   `key` is `listGroups`' own group key (1-12, or {@link SOMETIME}).
 * @param {(column: number) => void} [props.onRetryPerson] "Couldn't load · Try again".
 * @param {string|null} [props.openEntryId] T025, FR-019: the one memory open on this page, by its
 *   entry id -- T007's own `openEntryId`. One value for the whole page, compared against each
 *   row's own `moment.entryId`, which is what makes "one at a time" true across three people's
 *   rows without this component tracking anything.
 * @param {(entryId: string) => void} [props.onToggleMemory] T025: a tapped expand control --
 *   T007's `toggleMemory`, which opens that memory and closes whichever was open, or closes it if
 *   it was the one already open (FR-019). Omitting it leaves the control on screen and inert
 *   rather than taking it away: `MomentRow` draws its own expand control for every memory row and
 *   for any reader, FR-019 being a MUST rather than an opt-in affordance.
 * @param {string|null} [props.currentUserId] T025: the reader's own id (`useAuth().user.id`), for
 *   the ownership check behind a memory row's star/Hide and `MemoryPanel`'s "Open in Journal"
 *   (FR-020). A fact about who <i>wrote</i> each memory -- see this file's T025 section for why
 *   that is a different question from the per-row `isOwnTimeline` above.
 * @param {(entryId: string) => void} [props.onOpenInJournal] T025, FR-029/SC-005: forwarded to
 *   `MemoryPanel`, which draws "Open in Journal" on the reader's own memories only. Navigation is
 *   the page's -- Same year's call is `TimelineScreen.js`'s own `openInJournal`, handed down
 *   unchanged, so both sides of the tab navigate identically and come back to the same place.
 * @param {Map<string, string|null>} [props.dismissed] T026, FR-020: the picks dismissed on this
 *   page, by dismiss key -- T007's own `dismissed`, held by the page and never here. Every row
 *   showing one of these keys is drawn as `DismissedPlaceholder` instead, whichever person's
 *   column it is in, and a key no drawn row shows is appended after the rows with its own Undo.
 *   Omitted means nothing is dismissed.
 * @param {(dismissKey: string, entryId: string|null) => void} [props.onDismissed] T026: a row
 *   reporting that its own "Not for me" write <i>landed</i> -- T007's `dismiss`. Forwarded to every
 *   memory row and every trip row.
 * @param {(dismissKey: string) => void} [props.onRestored] T026: an Undo that landed, from a row or
 *   from one of this list's own placeholders -- T007's `restore`, which clears that key for the
 *   whole page and so restores every row showing it.
 * @param {() => void} [props.onAfterWrite] T025: called by a row once a star, Hide, trip-Hide,
 *   dismissal or Undo write succeeds, so the page can re-read (T017's own open flag). Forwarded
 *   to every memory row, every trip row and the full list, exactly as `HighlightList.js` does.
 * @param {string} [props.sometimeLabel] 041 T004 -- the words for the {@link SOMETIME} group's
 *   own heading, in place of `listGroups`' own `group.label` ("Sometime in {year}", built from one
 *   placeholder year that is wrong to print once people's years differ -- see {@link MonthHeading}).
 *   Omitted falls back to `group.label`, which is every 036 caller's own case today, unchanged.
 * @param {(item: object) => string|undefined} [props.countLineTextOf] 041 T004 -- a count line's
 *   own words ("Sami: 2 memories →"), in place of `listGroups`' own `item.text`. Given the whole
 *   count item (`{type: 'count', column, person, count, text, monthKey}`); a caller building
 *   Same age's own "Sami: 2 memories · May 1993 →" has everything it needs off that one object.
 *   Omitted, or answering `undefined`, falls back to `item.text`, which is every 036 caller's own
 *   case today, unchanged.
 * @param {Object<number, {kind: string, text: string, diedNote: string}>} [props.gapByColumn]
 *   041 T013 -- a column's own gap part (the line drawn above the headings: "Not born yet",
 *   "Died in {year}", "Nothing saved for {period}", or nothing at all for content), in place of
 *   this file's own `gapWording` cascade below. The same key-presence override
 *   `SameYearPhotos.js`'s `wordsByColumn`/`diedNoteByColumn` already use (041 T008), and for the
 *   same reason: this file's own cascade knows a birth-year comparison only, never "has this
 *   period even happened yet" (Same age's own case 3), so a column fed a *future* year would
 *   otherwise read as "Nothing saved for {year}" rather than "Not {N} yet" (041 T013's own known
 *   gap). A column present in the map wins outright, even for an empty `text`/`diedNote`; a
 *   column absent falls back to this file's own `gapWording`, unchanged -- every 036 caller's own
 *   case today.
 * @param {object} [props.style] merged onto the root view.
 */
export default function SameYearList({
  shown,
  byColumn,
  overviewByColumn,
  statusByColumn,
  year,
  month,
  selection,
  showAllFor,
  authorOf,
  onShowAllForPerson,
  onShowOnlyPerson,
  onBackToHighlights,
  onRowTap,
  onTapMonthHeading,
  onMonthLayout,
  onRetryPerson,
  openEntryId = null,
  onToggleMemory,
  currentUserId = null,
  onOpenInJournal,
  onAfterWrite,
  dismissed,
  onDismissed,
  onRestored,
  sometimeLabel,
  countLineTextOf,
  gapByColumn,
  style,
}) {
  const styles = useStyles();
  const shownList = useMemo(() => shownEntries(shown), [shown]);

  /** Which month, if any, is the one the photos, rows and map above this list are limited to --
   * `pickedMonth`'s own answer, so a stray value is "the whole year" here exactly as it is
   * everywhere else, and no heading is ever marked as shown when nothing is. */
  const picked = pickedMonth(month);

  /** FR-016: the one person's full list, when one is open -- `null` otherwise, and `null` too for
   * a person who is no longer among the shown people, which `personFullList` already decides. */
  const fullList = useMemo(
    () => personFullList({ shown: shownList, byColumn, year, showAllFor }),
    [shownList, byColumn, year, showAllFor],
  );

  const groups = useMemo(
    () => listGroups({ shown: shownList, byColumn, year }),
    [shownList, byColumn, year],
  );

  const offers = useMemo(
    () => andMoreOffers({ shown: shownList, byColumn }),
    [shownList, byColumn],
  );

  const people = useMemo(
    () => shownList.map((entry) => describePerson(entry, {
      byColumn, overviewByColumn, statusByColumn, year, gapByColumn,
    })),
    [shownList, byColumn, overviewByColumn, statusByColumn, year, gapByColumn],
  );

  /** Who one column is, for the face and name beside their listed items. */
  const whoAt = useCallback(
    (column) => people.find((who) => who.column === column) || null,
    [people],
  );

  /** FR-018, in one call: T004 decides, T007 applies. Nothing is decided here. */
  const handleRowTap = useCallback((row) => {
    const answer = tapRow({ selection, row, byColumn, month, authorOf });
    onRowTap?.(answer, row);
  }, [selection, byColumn, month, authorOf, onRowTap]);

  // -------------------------------------------------------------------------------------------
  // T026 (FR-020): the page's dismissed picks, applied to every row that shows one.
  // -------------------------------------------------------------------------------------------

  /** The page's own map, read through one helper so an absent or malformed prop is "nothing is
   * dismissed" rather than a crash in the middle of a list. */
  const dismissals = dismissedKeys(dismissed);

  /** A row telling the page its own write landed. Wrapped rather than passed through, so a row is
   * always given a function (`DismissedPlaceholder` calls `onRestored` unconditionally, as it does
   * in `HighlightList.js`, where it is likewise always given one). */
  const handleDismissed = useCallback((dismissKey, entryId) => {
    onDismissed?.(dismissKey, entryId ?? null);
  }, [onDismissed]);

  const handleRestored = useCallback((dismissKey) => {
    onRestored?.(dismissKey);
  }, [onRestored]);

  /** One dismissed pick, in the place of the row that showed it -- the same component, the same
   * words and the same two calls `HighlightList.js` draws for its own list (T016). */
  const renderDismissed = (dismissKey) => (
    <DismissedPlaceholder
      dismissKey={dismissKey}
      onRestored={handleRestored}
      onAfterWrite={onAfterWrite}
    />
  );

  // -------------------------------------------------------------------------------------------
  // FR-016: one person's own year, plain -- see this file's header for why nothing is stripped.
  // -------------------------------------------------------------------------------------------

  if (fullList) {
    // T025, FR-016: the owner's own "Hidden trips" and their "Show in highlights" belong to the
    // reader's own full list and to nobody else's. The same "assume it's mine unless the data
    // actually says otherwise" reading of `isSelf` every row above makes -- and the `hiddenTrips`
    // array is withheld with it, so a relative's list is missing the section because of whose it
    // is, not because that particular read happened to carry none.
    const ownFullList = fullList.person?.isSelf !== false;
    const fullListData = (byColumn && byColumn[fullList.column]) || {};

    return (
      // `flex: 1` on the root here, and only here: `ShowAllList` fills what it is given, so a
      // bounded parent must be filled rather than collapsed to its content's height. The page is
      // what provides that bounded, non-scrolling parent -- see this file's header and
      // {@link sameYearFullListOpen}.
      <View style={[styles.container, styles.containerFull, style]} testID="same-year-list">
        <View style={styles.showAll} testID="same-year-list-show-all">
          <ShowAllList
            person={fullList.person}
            year={fullList.year}
            moments={fullList.moments}
            onBack={onBackToHighlights}
            initialGroupKey={fullList.startKey}
            // FR-019, the same one open memory as the month-grouped view above: there is one
            // `openEntryId` for the page, so a memory opened here is the memory opened anywhere.
            expandedEntryId={openEntryId}
            onToggleExpand={onToggleMemory}
            currentUserId={currentUserId}
            onOpenInJournal={onOpenInJournal}
            onAfterWrite={onAfterWrite}
            isOwnTimeline={ownFullList}
            // 036 docsync 036-Q1.3: a relative's full list says whose row each one is (face, name,
            // place) -- deliberately a different prop from `isOwnTimeline` above, which
            // `TimelineScreen.js`'s own (non-Same-Year) full list also sets, for a page that is
            // already one person's and must stay exactly as it was (FR-031, SC-007). Only here,
            // where several people's rows can appear beneath one full list, does naming the owner
            // on every row say something the heading alone does not.
            showOwner={!ownFullList}
            hiddenTrips={ownFullList ? fullListData.hiddenTrips : undefined}
          />
        </View>
      </View>
    );
  }

  // -------------------------------------------------------------------------------------------
  // The month-grouped highlights (FR-013 to FR-015), with each person's own gap parts (FR-026).
  // -------------------------------------------------------------------------------------------

  const renderRow = (item) => {
    const highlight = item.highlight;

    // T026 (FR-020): this row shows a pick the reader has already said is not for them, so it is
    // the placeholder in its place -- whichever person's column it is in, and whether or not the
    // dismissal was tapped on this row. See this file's T026 section for why the tapped row is
    // replaced too, rather than left to its own local placeholder.
    const shownPick = pickShownBy(highlight);
    if (shownPick && dismissals.has(shownPick)) return renderDismissed(shownPick);

    // Whose row this is, answered per row and never once for the list -- see this file's header.
    // `isSelf !== false` is "assume it's mine unless the data actually says otherwise", the same
    // direction `HighlightList.js` pins for its own prop; `personId` is the dismiss call's own
    // required "the Timeline's own personId".
    const isOwnTimeline = item.person?.isSelf !== false;
    const personId = item.person?.personId ?? null;

    // 036 T030 (FR-013, SC-001): whose row this is, drawn first on the row's own meta line --
    // "You · 8 Jan · Amman". Taken from this column's own `describePerson` entry -- the very one
    // the face in the gutter is drawn from -- so the face and the name beside it can never name
    // two different people. Generations passes none and its rows are unchanged (FR-031).
    const ownerName = whoAt(item.column)?.label || '';

    // 036 T030 fix round 1 (FR-013): and where it was, last on that same line -- "You · 8 Jan ·
    // Amman". `placeShownBy`'s own answer; nothing is resolved here. Generations passes none and
    // its rows are unchanged (FR-031).
    const placeName = placeShownBy(highlight);

    if (highlight?.kind === 'moment') {
      const entryId = highlight.moment?.entryId;
      return (
        <MomentRow
          moment={highlight.moment}
          reason={highlight.reason}
          ownerName={ownerName}
          placeName={placeName}
          onPress={() => handleRowTap(item)}
          isOwnTimeline={isOwnTimeline}
          personId={personId}
          // T025 (FR-019): one `openEntryId` for the page, compared here -- which is why opening
          // a second person's memory closes the first with nothing tracked (see this file's
          // header). A row with no entry id of its own can never be the open one.
          expanded={!!entryId && openEntryId === entryId}
          onToggleExpand={onToggleMemory}
          // T026 (FR-020): this row reports its own landed dismissal/Undo to the page, which is
          // how a pick dismissed here reaches every other row showing it.
          onDismissed={handleDismissed}
          onRestored={handleRestored}
          // T025 (FR-020): the reader, for this row's own star/Hide and for the panel's "Open in
          // Journal" -- both answered from who wrote the memory, never from whose row it is.
          currentUserId={currentUserId}
          onOpenInJournal={onOpenInJournal}
          onAfterWrite={onAfterWrite}
        />
      );
    }

    if (highlight?.event?.type === 'trip') {
      return (
        <TripRow
          highlight={highlight}
          ownerName={ownerName}
          placeName={placeName}
          onPress={() => handleRowTap(item)}
          isOwnTimeline={isOwnTimeline}
          personId={personId}
          // T025: a trip is not one memory, so it carries no expand control and no panel -- only
          // the refetch its own Hide/"Not for me" owes the page (T017's own flag).
          onAfterWrite={onAfterWrite}
          // T026 (FR-020): a dismissed trip always leaves the fetch, so the page's own state is
          // the only thing that can still be holding its Undo a moment later.
          onDismissed={handleDismissed}
          onRestored={handleRestored}
        />
      );
    }

    // A declared life event: no memories of its own, so nothing to tap -- the same answer
    // `HighlightList.js` gives (see this file's judgment calls).
    return <LifeEventRow event={highlight?.event} ownerName={ownerName} />;
  };

  /**
   * T026 (FR-020, `029` FR-027): what every drawn row accounts for -- the pick it shows, and, for
   * a memory, the entry it is. {@link missingDismissed} below is what the two are read for: a
   * dismissed trip (which always leaves the highlights) and a memory whose only reason was the
   * dismissed gathering have an Undo that would vanish with their rows, so it is kept, appended
   * after the rows and before the "and N more" offers, exactly as `HighlightList.js` appends its
   * own. See this file's T026 section for the one way this rule is stricter than that list's.
   */
  const drawnPicks = new Set();
  const drawnEntries = new Set();
  groups.forEach((group) => (Array.isArray(group.items) ? group.items : []).forEach((item) => {
    if (item?.type !== 'highlight') return;
    const pick = pickShownBy(item.highlight);
    if (pick) drawnPicks.add(pick);
    // 036 T030: see `missingDismissed` below -- a dismissed memory is followed by its entry, not
    // only by the pick it was dismissed under, which can change between fetches.
    if (item.highlight?.kind === 'moment' && item.highlight.moment?.entryId) {
      drawnEntries.add(item.highlight.moment.entryId);
    }
  }));

  /**
   * 036 T030 (FR-020: "MUST behave as on a person's own year page") -- <b>a dismissed memory is
   * followed by its own entry id, a dismissed trip by its key.</b>
   *
   * <p>
   * T026 appended a placeholder for any dismissed key no drawn row still <i>shows</i>. That is
   * right for a trip, which always leaves the highlights once dismissed and has no entry id of
   * its own. It is wrong for a memory that the next fetch picks again under a different reason:
   * the row comes back, draws normally under its new pick -- and a second, orphaned "Not for me ·
   * Undo" was appended at the bottom of the list for the old one, for a memory the reader can see
   * listed perfectly well a few lines above.
   * </p>
   *
   * <p>
   * `HighlightList.js` -- a person's own year page, which FR-020 binds this list to -- has never
   * had that: its `isHighlightStillPresent` follows a moment "by its own `entryId` (present even
   * if the reason that re-picked it has changed)" and a trip by its `dismissKey`, ported from the
   * web's own released `LifelineYearPage.jsx`. The page's `dismissed` state here is already the
   * same `Map<dismissKey, entryId|null>` that file keeps, so this is the same rule read off the
   * same data, not a new one. The Undo itself is not lost: the row that came back carries its own.
   * </p>
   */
  const missingDismissed = [...dismissals.entries()]
    .filter(([key, entryId]) => (entryId != null
      ? !drawnEntries.has(entryId)
      : !drawnPicks.has(key)))
    .map(([key]) => key);

  return (
    <View style={[styles.container, style]} testID="same-year-list">
      {/* FR-026, FR-027: each person's own loading, failed and gap part, above the headings it
          explains the absence from. "Died in {year}" goes *beside* what a person has, never
          instead of it, so it is drawn for a person with content too. */}
      {people.map((who) => {
        if (!who.gap.text && !who.gap.diedNote) return null;
        const failed = who.gap.kind === SameYearGapKind.FAILED;

        /**
         * 036 T030, SC-001 ("a reader can say whose it is without tapping"): <b>the gap line
         * names the person</b>, it does not leave a bare face to be recognised.
         *
         * <p>
         * Every approved state that draws one draws the name: `not-born` has "You · Not born
         * yet" above "Sami · Not born yet", `failed` has "Sami · Couldn't load · Try again",
         * `loading` has "Sami · Loading…", and `died`/`died-dated` have "Hana · Died in 2019".
         * Until T030 this line was the face and the words alone -- which on a three-person page
         * asks a reader to tell three unlabelled 24-point faces apart to know whose year failed
         * to load, and tells a screen reader (which sees no face at all) nothing but the words.
         * </p>
         *
         * <p>
         * The name is its own `Text` beside the words rather than concatenated into them, so the
         * words stay exactly `gapWording`'s -- the same split `SameYearList`'s month heading
         * already keeps between its own dot and `timelineWording.js`'s phrase, and the reason
         * the retry words keep their own testID whether or not a retry is wired to them.
         * </p>
         */
        const named = (text, testID) => (
          <>
            <Avatar src={who.avatar} name={who.name} size={GAP_FACE_SIZE} />
            <Text style={styles.gapName} numberOfLines={1}>{who.label}</Text>
            <Text style={styles.gapText} numberOfLines={2} testID={testID}>
              {text}
            </Text>
          </>
        );

        // "Died in {year}" is `gapWording`'s `diedNote` for a person who *has* something that
        // year (the approved `died-dated` state) and its `text` for one who has not (`died`).
        // The two are drawn by one line, so that a death is said the same way either side of
        // that boundary -- before T030 the note alone was drawn, with no face and no name.
        const note = who.gap.text || who.gap.diedNote;
        const noteTestID = who.gap.text
          ? `same-year-list-words-${who.column}`
          : `same-year-list-died-${who.column}`;

        return (
          <View key={`same-year-list-person-${who.column}`} style={styles.gapRow}>
            {failed && typeof onRetryPerson === 'function' ? (
              <TouchableOpacity
                style={styles.gap}
                onPress={() => onRetryPerson(who.column)}
                accessibilityRole="button"
                accessibilityLabel={[who.label, who.gap.text].filter(Boolean).join(', ')}
                hitSlop={HIT_SLOP}
                testID={`same-year-list-retry-${who.column}`}
              >
                {named(note, noteTestID)}
              </TouchableOpacity>
            ) : (
              <View style={styles.gap} testID={`same-year-list-gap-${who.column}`}>
                {named(note, noteTestID)}
              </View>
            )}
          </View>
        );
      })}

      {groups.map((group) => (
        <View
          key={`same-year-list-group-${group.key}`}
          style={styles.group}
          testID={`same-year-list-group-${group.key}`}
          // FR-023's "MUST scroll the list to it": where this group actually sits is only knowable
          // once it is laid out, and only the page can scroll (this component has no scroller of
          // its own -- see its header). So each group reports its own top and nothing more; the
          // page holds them and does the scrolling. `y` is relative to this list's own root, which
          // is the page scroller's only content child, so it is already the offset to scroll to.
          onLayout={onMonthLayout
            ? (event) => onMonthLayout(group.key, event?.nativeEvent?.layout?.y ?? 0)
            : undefined}
        >
          <MonthHeading
            group={group}
            picked={picked === group.key}
            onTap={onTapMonthHeading}
            sometimeLabel={sometimeLabel}
          />

          {group.items.map((item) => {
            const who = whoAt(item.column);

            // FR-014: a group in which this person has memories and no highlight of their own.
            // Tapping it opens their full list *there* -- `listGroups`' own `monthKey`, which is
            // the very group key `personFullList`/`ShowAllList` open at.
            if (item.type === 'count') {
              // 041 T004: the caller's own words for this line, in place of `listGroups`' own
              // `item.text` -- see this component's own `countLineTextOf` doc. Falling back to
              // `item.text` when the caller gives nothing (or gives a count line this particular
              // item back `undefined` for) is every 036 caller's own case today, unchanged.
              const lineText = countLineTextOf?.(item) ?? item.text;
              return (
                <TouchableOpacity
                  key={item.key}
                  style={styles.countRow}
                  onPress={() => onShowAllForPerson?.(item.column, item.monthKey)}
                  accessibilityRole="button"
                  accessibilityLabel={lineText}
                  testID={`same-year-list-count-${item.column}-${item.monthKey}`}
                >
                  {/* The count line already names the person ("You: 2 memories →", FR-014), so
                      the face beside it takes the recorded name only, for its own initial. */}
                  <Avatar src={who?.avatar} name={who?.name || ''} size={GAP_FACE_SIZE} />
                  <Text style={styles.countText} numberOfLines={1}>{lineText}</Text>
                </TouchableOpacity>
              );
            }

            return (
              <View
                key={item.key}
                style={styles.item}
                testID={`same-year-list-item-${item.key}`}
              >
                <Owner
                  who={who}
                  // T027 (FR-017): the row's own column, so a face in a list of three people's
                  // rows can only ever show the person it is actually beside.
                  column={item.column}
                  onShowOnlyPerson={onShowOnlyPerson}
                  testID={`same-year-list-owner-${item.key}`}
                />
                <View style={styles.itemBody}>{renderRow(item)}</View>
              </View>
            );
          })}
        </View>
      ))}

      {/* T026 (FR-020): the dismissals whose own rows this fetch no longer carries, so that their
          Undo is still on the page. One section, never one per column: a dismissal belongs to the
          pick and to the reader, not to a person (research R7). */}
      {missingDismissed.length > 0 && (
        <View style={styles.group} testID="same-year-list-dismissed">
          {missingDismissed.map((dismissKey) => (
            <View key={`same-year-list-dismissed-${dismissKey}`}>
              {renderDismissed(dismissKey)}
            </View>
          ))}
        </View>
      )}

      {/* FR-016: "<name>: and N more", one per person who has any, in column order. */}
      {offers.map((offer) => (
        <TouchableOpacity
          key={`same-year-list-more-${offer.column}`}
          style={styles.more}
          onPress={() => onShowAllForPerson?.(offer.column)}
          accessibilityRole="button"
          accessibilityLabel={offer.text}
          hitSlop={HIT_SLOP}
          testID={`same-year-list-more-${offer.column}`}
        >
          <Text style={styles.moreText}>{offer.text}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    width: '100%',
    paddingHorizontal: 16,
  },
  // The open-full-list branch only -- see the comment at its own `return`.
  containerFull: {
    flex: 1,
  },
  showAll: {
    flex: 1,
    width: '100%',
  },
  group: {
    width: '100%',
  },
  heading: {
    color: p.timelineHeading,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 2,
  },
  // T022: the month's name on the left and its own "show above" on the right of one line, as the
  // approved `month` state draws every month heading.
  headingRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 6,
  },
  above: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  showAbove: {
    color: p.timelineMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  // The month actually shown above is stated in the link colour, as the current choice elsewhere
  // on this side (`SameYearHeader.js`, the calendar's own picked period).
  shownAbove: {
    color: p.primaryText,
  },
  shownMarker: {
    color: p.primaryText,
    fontSize: 9,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  // 036 T030: the face alone now, no name under it -- so the gutter is the face's own width plus
  // a little, rather than wide enough for a name that is no longer here.
  owner: {
    width: 36,
    alignItems: 'center',
    paddingTop: 12,
  },
  itemBody: {
    flex: 1,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  countText: {
    color: p.primaryText,
    fontSize: 14,
    fontWeight: '600',
  },
  gapRow: {
    width: '100%',
    marginTop: 8,
  },
  gap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  // Whose part of the year this is (036 T030). Not `flex`, so a long name never squeezes the
  // words that say *what* happened down to nothing; `numberOfLines={1}` truncates it instead.
  gapName: {
    color: p.timelineText,
    fontSize: 13,
    fontWeight: '600',
    maxWidth: 120,
    flexShrink: 1,
  },
  gapText: {
    flex: 1,
    color: p.timelineMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  more: {
    paddingVertical: 8,
  },
  moreText: {
    color: p.primaryText,
    fontSize: 14,
    fontWeight: '600',
  },
}));
