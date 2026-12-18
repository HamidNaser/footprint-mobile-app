/**
 * 036 T012 -- Same year's own screen: the people rail with any one, two or three chosen, and the
 * list of years below it (FR-002, FR-003, FR-004, FR-029).
 *
 * <p>
 * <b>036 T019</b> added the second of its two views: the open year page -- {@link SameYearHeader}
 * (T018), {@link SameYearPhotos} (T014) and {@link SameYearList} (T017), with the list scrolling
 * beneath a header and photos that stay (FR-006, FR-007, FR-008), the way back to everyone chosen,
 * and the year's own scroll offset kept beside the list of years' (FR-029). Still all wiring: the
 * only things this file decides are which of the two views is drawn, which of the list's two modes
 * is drawn ({@link sameYearFullListOpen}), and when a stored scroll offset is re-applied.
 * </p>
 *
 * <p>
 * <b>036 T022</b> added the months and the years to that page, and is wiring again: T021's
 * {@link SameYearCalendar} mounted and taken down (FR-021, FR-022 -- the sheet reports a pick and
 * never closes itself, so this page must), FR-023's <b>See whole year</b> handed to the photo
 * area, which draws it beside the "June 2019" it undoes, the month headings' taps carried through
 * to T007's `tapMonthHeading`, the
 * picked month's own <b>scroll</b> of the list, and FR-024's sideways swipe on the list region,
 * which shares 033's gesture rule through `tl/timelineSwipe.js`. The three things it decides for
 * itself are all mechanism rather than rule: whether the sheet is up, where each month group sits
 * (measured, from the list's own `onMonthLayout`), and that a month whose place is not known yet is
 * owed its scroll until it is. <b>Which month or year a tap means is never decided here</b> --
 * every one of them is one of `useSameYearPlace`'s transitions, called with what was tapped.
 * </p>
 *
 * <p>
 * It is the first file that puts `sy/`'s three non-visual pieces together with its two visual
 * ones. Everything it does is wiring; it decides almost nothing of its own:
 * </p>
 * <ul>
 *   <li>{@link useSameYearData} (T006) -- the line, the overviews, the open year's reads,
 *   `retryPerson` and `refresh`;</li>
 *   <li>{@link useSameYearPlace} (T007) -- what the reader has done: who is chosen, which year is
 *   open, the scroll offsets;</li>
 *   <li>`PeopleRail` (T008, as T010 left it) -- the row of faces, told who is chosen and nothing
 *   about what choosing means;</li>
 *   <li>`SameYearYears` (T011) -- the list of years itself.</li>
 * </ul>
 *
 * <h3>⚠ The two hooks look circular, and this is where T007 said the knot is untied</h3>
 * <p>
 * `useSameYearPlace` takes `columns` and hands out `chosen`/`only`/`year`; `useSameYearData` takes
 * `chosen`/`only`/`openYear` and <i>derives `columns` itself</i>. Neither can be called first and
 * be handed the other's finished answer. `useSameYearPlace.js`'s own header names the resolution
 * and this file follows it to the letter -- <b>the previous render's `columns`, held in a ref that
 * this holder writes after `useSameYearData` has run</b>:
 * </p>
 * <pre>
 *   const columnsRef = useRef([]);
 *   const place = useSameYearPlace({ columns: columnsRef.current }); // last render's columns
 *   const data  = useSameYearData({ window, chosen: place.chosen, only: place.only,
 *                                   openYear: place.year });
 *   columnsRef.current = data.columns;                              // during render, for the next
 * </pre>
 * <p>
 * The one-render lag is benign for the reasons that header gives: `columns` changes only when the
 * line or the window changes, never on a tap, so a tap is always applied against the columns the
 * reader was looking at; `normalizeChosen` re-answers every render, so a column that has just
 * gained or lost a person is corrected on the very next one; and a tap against a stale-empty
 * column does nothing rather than storing a value pointing at nobody. <b>What is deliberately not
 * done is closing the loop with an effect that writes `columns` into state</b> -- that is the
 * reset-while-mounted failure FR-029 forbids.
 * </p>
 *
 * <h3>FR-029: this component is mounted once and then only hidden</h3>
 * <p>
 * Everything the reader has done on this side lives in `useSameYearPlace`'s `useReducer` and in
 * this file's own `windowStart`, so all of it survives exactly as long as this component stays
 * mounted and no longer. `TimelineScreen.js` is what guarantees that (see its own header, "036
 * T012"): it mounts this on first use and from then on only hides it. <b>Nothing here persists
 * anything</b> -- research R11: "Nothing is written to disk."
 * </p>
 * <p>
 * The one thing this file does re-apply is the years list's own <i>native</i> scroll offset, when
 * this pane comes back into view (the `visible` prop, and the effect beside `restoredRef` below).
 * That is not persistence and not a restore of any state: the offset has been in memory all along,
 * in `useSameYearPlace`'s `scrollRef`. It exists because a `display: 'none'` pane is laid out at
 * zero size, and whether the native list keeps its scroll position across that is the one part of
 * FR-029 that cannot be settled without a device -- so it is re-applied either way. See the
 * effect's own comment.
 * </p>
 *
 * <h3>What this file deliberately does not hold</h3>
 * <ul>
 *   <li><b>`mode`</b> (Generations or Same year) is `TimelineScreen`'s, above both sides. Holding
 *   it here would make Same year the thing that decides whether Same year is on screen.</li>
 *   <li><b>`window`</b> <i>is</i> held here, and this is where `data-model.md`'s "Generations and
 *   Same year each keep their own" lands for this side -- `useSameYearPlace`'s header says it
 *   belongs to "whoever mounts this hook", which is this component.</li>
 *   <li><b>The line's own state</b> is `useLifelineChain`'s, reached through `data.line`; a second
 *   copy here could disagree with the line actually read.</li>
 * </ul>
 *
 * <h3>The open year (FR-006): both taps land on the same page</h3>
 * <p>
 * `onOpenYear` and `onOpenCard` were wired to T007's `openYear`/`openCard` by T012, because that
 * is the contract `SameYearYears` was built against, and T019 inherits them unchanged. The
 * difference between the two taps is `only`, and `only` alone: a tapped year opens the page for the
 * chosen people, a tapped card opens the very same page with `only` naming that person, which
 * `shownColumns` collapses `data.shown` to. <b>T012's own cross-task flag was that the second of
 * those had no way back</b>; it is this file's `showEveryoneText` control, below.
 * </p>
 * <p>
 * <b>FR-007 is held by construction, not enforced here.</b> "The choice of people MUST apply to
 * everything on the year page" is true because every piece of the page is given
 * `useSameYearData`'s own `shown`/`byColumn`/`reads` -- each of which is already
 * `shownColumns(columns, chosen, only)`-shaped -- and because `useSameYearData` only <i>reads</i>
 * the open year for shown columns in the first place. Nothing on this page filters anybody a second
 * time, which is what stops two parts of it disagreeing about who is on screen. The one documented
 * exception is T027's dimmed photo rows, which draw from `chosen` with `only` naming the undimmed
 * one (`useSameYearPlace.js`'s own judgment call) -- that is a change inside `SameYearPhotos`, not
 * a different set of people handed to it.
 * </p>
 *
 * <h3>The refresh handle</h3>
 * <p>
 * `useSameYearData().refresh` is research R8's quiet re-read, and T006's own header says T012
 * calls it "when the Timeline tab regains focus". The tab's focus is `TimelineScreen`'s to notice,
 * and `refresh` is this component's to own, so it is handed up through a ref
 * ({@link useImperativeHandle}) rather than by lifting either half to the other side. A ref call
 * on a Same year that has never been mounted is a no-op, which is the right answer: there is
 * nothing cached to re-read.
 * </p>
 */

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { View, Text, PanResponder, ScrollView, StyleSheet, TouchableOpacity } from 'react-native';

import PeopleRail from '../PeopleRail';
import { announceTimelineChange } from '../timelineChanges';
import { useTravelHeadingStyle } from '../timelineStyles';
import { yearSwipePanConfig } from '../timelineSwipe';
import {
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_TRAVEL_TO_A_YEAR_TEXT,
  TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT,
  timelineShowAllChosenText,
  timelineSometimeInYearText,
} from '../timelineWording';
import SameYearCalendar from './SameYearCalendar';
import SameYearHeader from './SameYearHeader';
import SameYearList, { sameYearFullListOpen, sameYearOpenMemoryShown } from './SameYearList';
import SameYearPhotos from './SameYearPhotos';
import SameYearYears from './SameYearYears';
import { ageText, knownYear, listedYears } from './sameYearModel';
import { useSameYearData } from './useSameYearData';
import { SAME_YEAR_SCROLLS, SAME_YEAR_VIEW, useSameYearPlace } from './useSameYearPlace';
import { makeStyles } from '../../../theme/makeStyles';

/** One shared empty array for the very first render's `columns`, so the ref's initial value is a
 * stable identity rather than a fresh array per mount. */
const NO_COLUMNS = Object.freeze([]);

/** The tab's own link colour, as `SameYearHeader.js`, `ShowAllList.js` and `HighlightList.js`
 * already write it. */


const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * @param {object} props
 * @param {boolean} [props.visible] whether this side is the one on screen -- `TimelineScreen.js`'s
 * own `tabMode`, handed down rather than decided here (see this file's header, "What this file
 * deliberately does not hold"). It changes nothing about what is drawn; its only use is the scroll
 * restore below, which has to know when this pane comes back into view. Defaults to `true`, so a
 * caller that never passes it behaves exactly as before.
 * @param {(view: string) => void} [props.onViewChange] told which of the two views this side is on
 * ({@link SAME_YEAR_VIEW}: `years` or `year`) whenever it changes. T012's own cross-task flag:
 * `TimelineScreen.js` draws the brand and the **Generations · Same year** switch only above a list
 * of years (FR-001), and before T019 it could assume Same year was always on one. It is reported
 * <i>up</i> rather than read down for the reason the header gives about `mode`: which pane is on
 * screen is `TimelineScreen`'s to decide, and which view this pane is on is this side's to decide.
 * @param {string|null} [props.currentUserId] 036 T025: the reader's own id, for the ownership
 * check behind a memory row's star/Hide and "Open in Journal" (FR-020). Handed down from
 * `TimelineScreen.js`'s own `useAuth().user.id`, the same value it gives Generations' own lists,
 * rather than read from the auth context a second time here -- one reader, one answer.
 * @param {(entryId: string) => void} [props.onOpenInJournal] 036 T025, FR-029/SC-005: opening a
 * memory in the Journal. It is `TimelineScreen.js`'s own `openInJournal` handed down <i>by
 * identity</i>, deliberately: FR-029 asks that both sides of the tab come back to the same place,
 * and the surest way for Same year's navigation to match Generations' is for it to be the same
 * call rather than a second one written to look like it. Navigation belongs to whoever holds the
 * `navigation` object, which this component is not.
 */
const SameYear = forwardRef(function SameYear({
  visible = true,
  onViewChange,
  currentUserId = null,
  onOpenInJournal,
}, ref) {
  const styles = useStyles();
  const travelHeadingStyle = useTravelHeadingStyle();
  // `data-model.md`'s `window` row for this side -- see this file's header for why it is held
  // here and not inside either hook.
  const [windowStart, setWindowStart] = useState(0);

  // ---------------------------------------------------------------------------------------------
  // The two hooks, in the order `useSameYearPlace.js`'s own header prescribes (this file's header).
  // ---------------------------------------------------------------------------------------------
  const columnsRef = useRef(NO_COLUMNS);
  const place = useSameYearPlace({ columns: columnsRef.current });
  const data = useSameYearData({
    window: windowStart,
    chosen: place.chosen,
    only: place.only,
    openYear: place.year,
  });
  // During render, for the next one. Never in an effect: an effect would settle a render late and
  // make the pair fight each other.
  columnsRef.current = data.columns;

  // The transitions this file actually drives, named once so the memos below depend on them
  // rather than on the whole `place` object (which is a fresh object every render).
  const { toggleColumn, isLastChosen, setScrollOffset, scrollRef } = place;

  useImperativeHandle(ref, () => ({ refresh: data.refresh }), [data.refresh]);

  /** Which of the two views this side is on, told to whoever mounted it (see `onViewChange`).
   * `place.view` is derived from `place.year`, never held, so this cannot drift from what is
   * actually drawn below. */
  const onYearPage = place.view === SAME_YEAR_VIEW.YEAR;
  useEffect(() => {
    onViewChange?.(place.view);
  }, [place.view, onViewChange]);

  // ---------------------------------------------------------------------------------------------
  // The people rail (FR-002, FR-003).
  // ---------------------------------------------------------------------------------------------

  /** FR-003's face tap: choose, or leave out. `toggleColumn` holds the whole rule (T003's
   * `toggleChosen`), including the refused tap on the last chosen person -- nothing is decided
   * here, and in particular nothing opens. */
  const chooseOrLeaveOut = useCallback((column) => {
    // Only the column: `PeopleRail` also reports the person and the depth, which a choosing rule
    // kept by column (research R3) has no use for.
    toggleColumn(column);
  }, [toggleColumn]);

  /** FR-003's "with a note saying at least one stays selected" -- shown exactly when there is a
   * refused tap to explain, which is `isLastChosenPerson`'s own answer for any column. */
  const note = useMemo(
    () => (data.columns.some((_person, column) => isLastChosen(column))
      ? TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT
      : ''),
    [data.columns, isLastChosen],
  );

  // ---------------------------------------------------------------------------------------------
  // The list of years (FR-004, FR-006), and its own place in the list (FR-029).
  // ---------------------------------------------------------------------------------------------

  const yearsListRef = useRef(null);
  // Whether this list's one restore is still owing -- the same "once per occasion" rule, and for
  // the same reason, as `TimelineScreen.js`'s own `yearsRestoredRef`: `onContentSizeChange` fires
  // every time the content resizes (including while rows are still arriving), and restoring on
  // every one of those would fight a reader already scrolling. `false` means "the next
  // content-size-change should restore from `scrollRef.current`".
  //
  // Two occasions clear it. The list really does remount when it goes to or from one of
  // `SameYearYears`' message states (loading / nothing yet / failed), which is the original one.
  // And since fix round 1 (review Important 1) **this pane being hidden** clears it too -- see
  // the effect below.
  const restoredRef = useRef(false);

  // Fix round 2 (review): **a scroll reported while this pane is hidden is discarded.** Without
  // this guard, this handler is what would defeat the restore below. Yoga lays a `display: 'none'`
  // node out at zero size and does not lay its children out at all, so the hidden list's content
  // size can collapse; a platform that then clamps `contentOffset` to 0 emits an `onScroll` with
  // `y: 0` **while hidden**, and an unconditional write would overwrite the stored offset with
  // zero -- erasing the real value before the hidden-to-visible restore ever got to use it, which
  // would make the whole of fix round 1 a no-op in exactly the case it was built for. The guard
  // costs nothing: while this pane is hidden the reader cannot scroll it, so every report arriving
  // then is the platform's rather than theirs, and none of them is worth keeping.
  const handleScroll = useCallback((event) => {
    if (!visible) return;
    setScrollOffset(SAME_YEAR_SCROLLS.YEARS, event?.nativeEvent?.contentOffset?.y);
  }, [visible, setScrollOffset]);

  const handleContentSizeChange = useCallback(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const offset = scrollRef.current.years;
    // A fresh list with nothing ever scrolled is already at the top: no pointless native call.
    if (offset > 0) yearsListRef.current?.scrollToOffset({ offset, animated: false });
  }, [scrollRef]);

  // ---------------------------------------------------------------------------------------------
  // T019: the open year page (FR-006, FR-007, FR-008).
  // ---------------------------------------------------------------------------------------------

  /** Every year a shown person has something in -- `listedYears`' own answer, over exactly the
   * reads `SameYearYears` builds its own list from (`useSameYearData().reads`, the shown people's,
   * in column order). The header is given the array rather than a resolved previous/next pair
   * because `SameYearHeader.js`'s own header says so: it steps by the very two functions T007's
   * `stepYear` steps by, which is what makes a drawn arrow and a taken step the same rule. */
  const years = listedYears(data.reads);

  /**
   * 041 T003 -- `sy/SameYearHeader.js` and `sy/SameYearPhotos.js` no longer assume one shared
   * `year` for anything they draw; they take the heading and each row's own age segment as
   * props instead, so that Same age's own caller (not this one) can give each person a
   * different year. This caller's own job is the one this task names explicitly: keep passing
   * exactly what was always drawn.
   *
   * <p>
   * `heading` is `String(place.year)`, read here rather than left to `SameYearHeader`'s own
   * fallback, so a caller reading this file has one place to see what the header says. Each
   * row's own age segment is built from `sameYearModel.ageText` and `sameYearModel.knownYear` --
   * both exported since this task for exactly this -- the very function and the very birth-year
   * rule `SameYearPhotos.js` applied by itself before, so passing it down explicitly cannot
   * disagree with what the default would have drawn. The memory count beside it is not part of
   * this: it is not a year display, and `SameYearPhotos.js` still works it out for itself.
   * </p>
   */
  const heading = Number.isInteger(place.year) ? String(place.year) : '';

  /**
   * 041 T004 -- `sy/SameYearList.js`'s own words for the `SOMETIME` group's heading ("Sometime in
   * {year}" on this side, not the literal "Sometime that year" Same age's own caller will word it
   * -- that string is draft prototype wording, settled only for that caller once it exists),
   * explicitly this file's own, for the same reason `heading` above is: `listGroups`' own
   * placeholder for that heading is "the first shown entry's own resolved year", which happens to
   * be right every time Same year calls it (one shared year, so the placeholder can never be
   * anyone else's) but is not a rule this caller should keep leaning on now that the same list
   * takes the words from its caller at all. `timelineSometimeInYearText` is the very function
   * that placeholder itself calls, so this is byte-identical to what was always drawn.
   */
  const sometimeLabel = timelineSometimeInYearText(place.year);

  const rowAgeTextByColumn = useMemo(() => {
    const out = {};
    data.columns.forEach((person, column) => {
      if (!person) return;
      const overviewPerson = data.overviewByColumn?.[column]?.overview?.person;
      const birthYear = knownYear(overviewPerson?.birthYear) ?? knownYear(person.birthYear);
      out[column] = ageText(birthYear, place.year);
    });
    return out;
  }, [data.columns, data.overviewByColumn, place.year]);

  // ---------------------------------------------------------------------------------------------
  // T022: the year's own scroller, and FR-023's "MUST scroll the list to it".
  // ---------------------------------------------------------------------------------------------
  // Declared here, above `listProps`, because the list is handed `handleMonthLayout` and the whole
  // mechanism is one piece. The rest of what this ref is for -- the stored offset, the one-shot
  // restores -- is further down, where T019 left it.
  const yearScrollRef = useRef(null);

  /**
   * Where each of the list's groups sits, as it is laid out -- `SameYearList`'s own
   * `onMonthLayout`, keyed by `listGroups`' group key.
   *
   * <p>
   * The list has no scroller of its own and this page has no idea how tall three people's
   * January is, so neither half can scroll to a month alone: the list reports, this page scrolls.
   * A `Map` in a ref rather than state, for the reason `TimelineScreen.js`'s own `rowTops` is one:
   * a layout report must never cause a render.
   * </p>
   */
  const monthTopsRef = useRef(new Map());
  /** The year `monthTopsRef` was measured in. Another year is another list of groups, so its
   * offsets are not merely stale, they belong to different months. */
  const monthTopsYearRef = useRef(null);
  /** A month whose scroll is owed because its place was not known when it was picked -- paid by
   * the next layout report for it, and `null` once paid.
   *
   * <p>This is what makes FR-022's "picking a month of another year MUST open that year and then
   * that month" land as a <i>scrolled</i> list: that pick changes the year, so the list it must
   * scroll has not been laid out yet at the moment of the pick -- there is nothing to scroll to
   * until its groups report themselves. The same ref also covers the ordinary case of a month far
   * enough down a list that it has never been on screen.</p>
   */
  const monthOwedRef = useRef(null);

  /** Scrolls the list to one group, if its place is known. Never animated away from the reader's
   * own gesture: this only ever runs because they picked that month. */
  const scrollListToMonth = useCallback((key) => {
    const top = monthTopsRef.current.get(key);
    if (typeof top !== 'number') return;
    monthOwedRef.current = null;
    yearScrollRef.current?.scrollTo({ y: Math.max(0, top), animated: true });
  }, []);

  const handleMonthLayout = useCallback((key, y) => {
    monthTopsRef.current.set(key, y);
    // Only ever the month actually waiting for its scroll: every other report is just a
    // measurement being kept for later, and scrolling on one would drag a reader who is already
    // somewhere else in the list.
    if (monthOwedRef.current === key) scrollListToMonth(key);
  }, [scrollListToMonth]);

  /**
   * 036 T025 (T017's own open flag): what a row calls once a star, Hide, trip-Hide, dismissal or
   * Undo write has <b>succeeded</b>, so the page stops showing the state before it.
   *
   * <p>
   * It is `announceTimelineChange()` and nothing else -- the same single call
   * `TimelineScreen.js`'s own `refreshAfterWrite` makes for Generations (T005, research R7), never
   * a second refetch route invented for this side. `useSameYearData` subscribes to that
   * announcement and marks everything it holds stale while keeping what is on screen, so one
   * announcement re-reads all three people's year without a loading flash; and because the channel
   * is shared, a write made here also brings the Generations side's own caches current, and one
   * made there brings this one's. Stable (`[]`), so handing it down changes no memo below.
   * </p>
   */
  const refreshAfterWrite = useCallback(() => {
    announceTimelineChange();
  }, []);

  /**
   * Everything {@link SameYearList} is given, as one object -- and the very same object handed to
   * {@link sameYearFullListOpen}, so the branch below and the component inside it can never
   * disagree about which of the two list modes is open.
   *
   * <p>
   * <b>Why the page has to branch at all</b> (T017's own cross-task flag, and that file's "No
   * scroller of its own"): the month-grouped highlights are plain content of whatever height their
   * rows come to, and the page scrolls them -- but a person's open full list is `ShowAllList`,
   * which brings its own `FlatList`. A `FlatList` inside a `ScrollView` of the same orientation is
   * both a React Native warning and, worse, a silently blank region, because a `flex: 1` child
   * measured inside an auto-height scroll content view comes out zero-height. So the two are
   * <b>sibling branches</b>: a `ScrollView` for the highlights, a plain bounded `View` for the full
   * list -- exactly as `TimelineScreen.js` already splits Generations' own highlights `ScrollView`
   * from its `styles.flexFill` `View` around `ShowAllList`, and for exactly the same reason.
   * </p>
   */
  const listProps = {
    // FR-007: `shownColumns`' own answer, which already has `chosen` and `only` applied -- so the
    // photos, the list and (T021) the calendar are scoped by construction rather than each
    // re-deciding who is on screen. Nothing here filters anything.
    shown: data.shown,
    byColumn: data.byColumn,
    overviewByColumn: data.overviewByColumn,
    statusByColumn: data.statusByColumn,
    year: place.year,
    month: place.month,
    selection: place.selection,
    showAllFor: place.showAllFor,
    onShowAllForPerson: place.showAllForPerson,
    // T027 (FR-017): "Tapping the face beside a listed memory MUST show only that person." The
    // same `only` field a tapped card sets (FR-006), so `showEveryoneText` below is the way back
    // from this route too -- one control for one state, never a second one.
    onShowOnlyPerson: place.showOnlyPerson,
    onBackToHighlights: place.backToHighlights,
    onRowTap: place.applyRowTap,
    onRetryPerson: data.retryPerson,
    // T022 (FR-023): a tapped month heading, and each group reporting its own place so this page
    // can scroll to the picked one. Both are declared below.
    onTapMonthHeading: place.tapMonthHeading,
    onMonthLayout: handleMonthLayout,
    // T025 (FR-019): the one open memory, and the transition that opens or closes it. T007's
    // `toggleMemory` is what holds "one at a time" -- the list only reports which row was tapped.
    openEntryId: place.openEntryId,
    onToggleMemory: place.toggleMemory,
    // T025 (FR-020, FR-029): who is reading, where a memory opens in the Journal, and the re-read
    // a landed write owes the page. The first two are this component's own props (handed down by
    // `TimelineScreen.js`, which holds the reader and the `navigation` object); the third is
    // `refreshAfterWrite` just above.
    currentUserId,
    onOpenInJournal,
    onAfterWrite: refreshAfterWrite,
    // T026 (FR-020): the picks dismissed on this page, by dismiss key, and the two transitions
    // that change them -- all three T007's own. Held here rather than in the list because the
    // requirement is page-wide: "A 'Not for me' or its Undo MUST apply to every row on the page
    // showing the same pick, and change nobody else's view", and this page draws three people's
    // rows (research R7: the server keeps a dismissal by viewer and pick, never by person). A row
    // reports only once its own write has landed, so a failure records nothing here (FR-028).
    dismissed: place.dismissed,
    onDismissed: place.dismiss,
    onRestored: place.restore,
    // No `authorOf`: nothing on this side reads a gallery item's `author` (the owner's face and
    // name come from the column's own person), and `galleryItemsFromMoments` leaves it `null`
    // without one. T029's map is the first thing that might want it.
    // 041 T004: the "Sometime that year" heading, explicitly this file's own -- see `sometimeLabel`
    // above. No `countLineTextOf`: this side's count lines are unchanged from before, so no
    // override is given and `SameYearList.js` keeps drawing its own default (`listGroups`' own
    // `item.text`) for it.
    sometimeLabel,
  };
  const fullListOpen = sameYearFullListOpen(listProps);

  /**
   * FR-019's shrink: whether a memory is open <i>on screen</i>, which is what the large photo's
   * half height must follow.
   *
   * <p>
   * <b>Fix round 1 (review Important 1).</b> This was `place.openEntryId !== null`, and that is a
   * different question: the page holds one open memory id for all three people and clears it only
   * on a year change, so the id can outlive the row it opened. Two routes do that today -- tapping
   * <i>another</i> person's "and N more" (or one of their count lines) replaces the month-grouped
   * rows with that person's own full list, where the held id matches nothing; and
   * {@link refreshAfterWrite}'s re-read can bring the open memory's row back missing (hiding the
   * memory that is open is the plain case). Either way `MomentRow` simply draws no panel, because
   * no row matches -- while the photo above stayed at half height with nothing under it, and
   * nothing but opening and closing a second memory to put it back. <b>T026 adds a third route</b>
   * to the same place, which is why that fix is asked the whole `listProps` object rather than a
   * chosen few of its fields: a row showing a pick the page has dismissed is drawn as
   * `DismissedPlaceholder` and so draws no panel -- and the dismissal can be taken on <i>another
   * person's</i> row, so no transition on this memory's own row could have cleared the id.
   * </p>
   * <p>
   * {@link sameYearOpenMemoryShown} answers it from what the list actually draws, given the very
   * same `listProps` the list is given -- so the photo and the panel cannot disagree, for the same
   * reason {@link sameYearFullListOpen} is asked the same object just above. The held id is
   * deliberately <b>not</b> cleared: `SameYearList.js` keeps one open memory for the page, so
   * coming back to the highlights finds it still open rather than closed behind the reader (that
   * function's own doc states the whole trade, including where Generations' own `showAll` clears
   * its copy instead).
   * </p>
   */
  const memoryOnScreen = sameYearOpenMemoryShown(listProps);

  /**
   * FR-006's "a way back to everyone chosen", which is also FR-017's **Show all three** -- one
   * state (`only`) reached from two places, so one control for both (T007's own judgment call).
   *
   * <p>
   * <b>This is the resolution of T012's cross-task flag.</b> Tapping a card already opened the year
   * showing only that person, and until this page existed nothing offered the way back: the only
   * recovery was to untap and re-tap that person's face on the rail, which no reader would
   * discover. T027 wires the <i>other</i> route into the same state (a tapped face beside a listed
   * memory) and inherits this control unchanged rather than drawing a second one.
   * </p>
   *
   * <p>
   * The words are T002's, by how many people are chosen -- "Show all three", "Show both", and
   * <i>nothing at all</i> for one, which is the right answer: with a single person chosen, showing
   * "everyone chosen" is showing the same one person, so there is no way back to offer.
   * </p>
   */
  const showEveryoneText = place.only === null ? '' : timelineShowAllChosenText(
    data.columns.reduce(
      (count, person, column) => (person && place.chosen[column] ? count + 1 : count),
      0,
    ),
  );

  // The year's own list, and its own place in it -- `data-model.md`'s second scroll offset ("the
  // list of years and the year's list"). Everything below follows, step for step, the pattern T012
  // built and hardened over two fix rounds for the list of years above: a one-shot restore on a
  // content-size change, a scroll report discarded while this pane is hidden, the one-shot flag
  // cleared on the way out and the stored offset re-applied on the way back in.
  const yearRestoredRef = useRef(false);

  const handleYearScroll = useCallback((event) => {
    if (!visible) return;
    setScrollOffset(SAME_YEAR_SCROLLS.YEAR, event?.nativeEvent?.contentOffset?.y);
  }, [visible, setScrollOffset]);

  const handleYearContentSizeChange = useCallback(() => {
    if (yearRestoredRef.current) return;
    yearRestoredRef.current = true;
    const offset = scrollRef.current.year;
    if (offset > 0) yearScrollRef.current?.scrollTo({ y: offset, animated: false });
  }, [scrollRef]);

  // ---------------------------------------------------------------------------------------------
  // Each list is owed its restore again whenever it is not the one on screen.
  // ---------------------------------------------------------------------------------------------
  // The two views are branches, so opening a year really does unmount the list of years, and
  // opening one person's full list really does unmount the year's own scroller. A list that mounts
  // fresh is at the top whatever the stored offset says, and the one-shot flags above were spent
  // on the mount before -- so each is cleared for as long as its own list is away, and the first
  // content-size change after it comes back restores from `scrollRef` again. This is the same
  // signal, for the same reason, as `TimelineScreen.js`'s own effect on `highlightsYear.status`
  // ("`status` leaving `READY` means the `ScrollView` is about to disappear ... so the next time it
  // reappears must restore again") and as its `backToYears`, which clears the years guard by hand.
  const yearsListDrawn = !onYearPage;
  const yearListDrawn = onYearPage && !fullListOpen;

  useEffect(() => {
    if (!yearsListDrawn) restoredRef.current = false;
  }, [yearsListDrawn]);

  useEffect(() => {
    if (!yearListDrawn) yearRestoredRef.current = false;
  }, [yearListDrawn]);

  // FR-024 and FR-029 together: a genuinely different year's list starts at the top, where the one
  // left keeps its place. T007's `noteYearChange` has already zeroed the stored offset by the time
  // this runs -- what is missing is the *native* scroll, because stepping ‹ › changes neither
  // branch and so never unmounts this `ScrollView`, which leaves the reader part-way down a list
  // belonging to the year before. The same direct call, for the same reason, as
  // `TimelineScreen.js`'s own `chooseDepth` ("this call can arrive while it is already on screen").
  // Guarded on the stored offset still being 0, so the one case T007 deliberately keeps -- ‹ Years
  // and straight back into the same year -- is left to the restore above and never dragged to the
  // top. The ref holds the year only for as long as the page is actually drawn, so a year reached
  // by going back to the list of years and opening another one is left alone too: that scroller has
  // just mounted, and a freshly mounted one is at the top already -- no pointless native call, the
  // same rule the restores above follow.
  const drawnYearRef = useRef(null);
  useEffect(() => {
    if (!onYearPage) {
      drawnYearRef.current = null;
      return;
    }
    const previous = drawnYearRef.current;
    drawnYearRef.current = place.year;
    if (previous === null || previous === place.year) return;
    if (scrollRef.current.year === 0) yearScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [onYearPage, place.year, scrollRef]);

  // ---------------------------------------------------------------------------------------------
  // T022, FR-023: "Picking a month ... MUST scroll the list to it."
  // ---------------------------------------------------------------------------------------------
  // Declared *after* the year-change effect above, deliberately, and the order is the requirement:
  // a month of another year picked in the calendar (FR-022) changes both at once, and the year
  // change wants the top of the list while the month wants the month -- the month is the later
  // word, and the one the reader asked for by name. The owed-scroll ref is what actually settles
  // it, since the new year's groups have not been laid out yet at this point: the scroll is paid
  // by the first layout report for that month, long after the scroll-to-top.
  //
  // Keyed on `place.month` rather than driven from the tap handlers, so that every route to a
  // picked month scrolls -- the calendar, a month heading, and FR-018's row tap, which moves the
  // shown month as part of selecting a photo. One place, like `openYear` is one place for a year.
  useEffect(() => {
    if (monthTopsYearRef.current !== place.year) {
      monthTopsYearRef.current = place.year;
      monthTopsRef.current = new Map();
    }
    if (place.month === null) {
      monthOwedRef.current = null;
      return;
    }
    monthOwedRef.current = place.month;
    scrollListToMonth(place.month);
  }, [place.year, place.month, scrollListToMonth]);

  // ---------------------------------------------------------------------------------------------
  // T022, FR-021: the calendar the year opens.
  // ---------------------------------------------------------------------------------------------
  // Whether the sheet is up is this page's own, and nothing else's: `CalendarSheetBody`'s contract
  // is that "a pick calls `onPick` and nothing else", so **whoever renders it must stop rendering
  // it** -- `SameYearCalendar.js`'s own header says so by name, and its tests pin the half that
  // belongs to it. It is plain `useState` and not part of `useSameYearPlace`'s reducer because it
  // is not a place in the data: `data-model.md` has no row for it, and a reader who leaves the
  // Timeline tab with the sheet up has not chosen anything to come back to.
  const [calendarOpen, setCalendarOpen] = useState(false);

  const openCalendar = useCallback(() => setCalendarOpen(true), []);
  const closeCalendar = useCallback(() => setCalendarOpen(false), []);

  // Leaving the year closes it. Without this the flag would survive ‹ Years, and the next year
  // opened would come up with a calendar nobody asked for. (The branch below also simply does not
  // draw it off the year page, so this is about the state, not about what is on screen.)
  useEffect(() => {
    if (!onYearPage) setCalendarOpen(false);
  }, [onYearPage]);

  /** A period picked in the calendar: T007's own `openYear`, which is the single route every year
   * change takes (FR-024), and then the sheet comes down. */
  const openYearFromCalendar = useCallback((year, opts) => {
    place.openYear(year, opts);
    setCalendarOpen(false);
    // `place.openYear` is a stable callback (T007 builds every transition with `[]` deps), so this
    // is stable too -- but it is read off a fresh `place` object each render, hence the dependency.
  }, [place.openYear]);

  /** "The whole of <year>" for the year already open -- `openYear` deliberately cannot do it, for
   * the reason `SameYearCalendar.js`'s header gives, so T007's `seeWholeYear` is handed over
   * beside it and that component picks between the two. */
  const seeWholeYearFromCalendar = useCallback(() => {
    place.seeWholeYear();
    setCalendarOpen(false);
  }, [place.seeWholeYear]);

  // ---------------------------------------------------------------------------------------------
  // T022, FR-024: the sideways swipe on the list.
  // ---------------------------------------------------------------------------------------------
  // The gesture rule is `tl/timelineSwipe.js`'s, shared with Generations' own swipe (033 T025) --
  // moved there by this task so that the two sides of one tab cannot come to feel different. What
  // is this page's own is where it lands: T007's `goToPreviousYear`/`goToNextYear`, which step by
  // `previousYearWithSomething`/`nextYearWithSomething` -- the very two functions the header's ‹ ›
  // step by, which is what makes "the arrow is disabled" and "the swipe does nothing" the same
  // answer. FR-024's "a different year opens on its whole year" needs nothing here either: every
  // route goes through `openYear`, and `stepYear` passes no month.
  //
  // Built **once** and never rebuilt, with its two values read through refs at release time. That
  // is `DateSwipeContainer.js`'s own `guardsRef` technique taken one step further, and the reason
  // is `PanResponder`'s: its handlers are plain closures, so a responder rebuilt on every render
  // would read a stale `years` the moment a sibling state update re-renders this page mid-gesture.
  // Where `TimelineScreen.js` rebuilds on a guard string, here nothing needs rebuilding at all --
  // the transitions are stable by T007's construction and `years` is a ref read.
  const yearsRef = useRef(years);
  yearsRef.current = years;
  const stepRef = useRef(null);
  stepRef.current = place;
  const swipeRef = useRef(null);
  if (swipeRef.current === null) {
    swipeRef.current = PanResponder.create(yearSwipePanConfig({
      onPrevious: () => stepRef.current.goToPreviousYear(yearsRef.current),
      onNext: () => stepRef.current.goToNextYear(yearsRef.current),
    }));
  }

  // ---------------------------------------------------------------------------------------------
  // Fix round 1 (review Important 1, FR-029): the safety net for a pane hidden with
  // `display: 'none'`.
  // ---------------------------------------------------------------------------------------------
  // This component is never unmounted for a switch (that is the whole of the mount-hide design),
  // so React keeps every piece of state and `scrollRef` keeps the offset -- but React Native's own
  // Yoga layout gives a `display: 'none'` node zero size and does not lay its children out at all,
  // and whether the `FlatList` underneath keeps its *native* scroll offset across that cannot be
  // settled without a device. If it does not, the offset is still correctly stored and nothing
  // would ever re-apply it: the one-shot restore above was spent on the first mount, long before
  // the reader switched away.
  //
  // So two cheap things, both exactly no-ops if the native offset survives on its own:
  //  * going hidden clears the one-shot flag, so the first content-size-change after this pane
  //    comes back restores again (a re-layout from zero size is itself a content-size change);
  //  * coming back re-applies the stored offset directly, for the case where coming back changes
  //    no content size at all. The flag is deliberately **not** set by this path: the effect runs
  //    around the commit, which may be before the native list has a size to scroll within, so the
  //    content-size-change restore has to stay available behind it.
  // Restoring to the stored offset can never fight the reader, because `handleScroll` keeps it up
  // to date for as long as this pane is visible -- it is wherever they last were, which while
  // hidden is wherever they left off. And since fix round 2 `handleScroll` ignores anything
  // reported while hidden, so a clamped-to-zero report cannot erase it before this runs.
  //
  // T019 applies the same net to the year's own list, the second of `data-model.md`'s two offsets.
  // Only one of the two lists is mounted at a time, so the other ref is `null` here and its line
  // is a no-op -- which is why both are written out rather than branched on.
  useEffect(() => {
    if (!visible) {
      restoredRef.current = false;
      yearRestoredRef.current = false;
      return;
    }
    const { years: yearsOffset, year: yearOffset } = scrollRef.current;
    if (yearsOffset > 0) yearsListRef.current?.scrollToOffset({ offset: yearsOffset, animated: false });
    if (yearOffset > 0) yearScrollRef.current?.scrollTo({ y: yearOffset, animated: false });
  }, [visible, scrollRef]);

  // ---------------------------------------------------------------------------------------------
  // The two views (FR-004's list of years, FR-008's year page), as branches of one mounted side.
  // ---------------------------------------------------------------------------------------------
  // Branches, not panes: everything the reader has done is in `useSameYearPlace`'s reducer and in
  // this file's own refs, none of which a branch touches -- the mount-once-hide rule FR-029 needs
  // is about this *component*, which `TimelineScreen.js` keeps mounted, not about what it draws.
  // Generations splits its own two views exactly here, the same way (`generationsBody`).

  const body = onYearPage ? (
    <>
      <SameYearHeader
        year={place.year}
        // The raw list, for the reason `SameYearHeader.js` gives -- its arrows resolve the year
        // stepped to with the same two functions `openYear`'s own caller would.
        years={years}
        // 041 T003: the word drawn in the middle, explicitly this file's own -- see `heading`
        // above. No `yearsLine`: this side draws no such line, so none is passed.
        heading={heading}
        onBackToYears={place.closeYear}
        // Handed the year landed on, so nothing is re-derived here: `openYear` is the one route
        // every year change goes through (FR-024's "a different year opens on its whole year").
        onPreviousYear={place.openYear}
        onNextYear={place.openYear}
        // FR-021: "Tapping the year MUST open the Journal's calendar sheet." T019 deliberately
        // left this unwired, because until T021 there was no sheet to open and a handler that did
        // nothing would have left the year drawn as a button that swallows the touch. T022 is
        // where it becomes real; the sheet itself is at the end of this branch.
        onOpenCalendar={openCalendar}
      />

      <SameYearPhotos
        // The same four reads the list below is given, from the same place -- FR-007 holds because
        // both are handed `useSameYearData`'s own already-scoped answer, never a set of people
        // either one worked out for itself.
        shown={data.shown}
        // T027 (FR-017): the rows are the *chosen* people, which `only` does not collapse -- the
        // one place on this page where `only` is read the second way (`chosenColumns`). `shown`
        // above is still what the large photo is limited to. Both come from `useSameYearData`,
        // which computes them from one set of columns, so the two can never name two different
        // families.
        chosen={data.chosenPeople}
        only={place.only}
        byColumn={data.byColumn}
        overviewByColumn={data.overviewByColumn}
        statusByColumn={data.statusByColumn}
        year={place.year}
        month={place.month}
        selection={place.selection}
        // 041 T003: each row's own age segment, explicitly this file's own -- see
        // `rowAgeTextByColumn` above. No `ownerLabelByColumn` and no `captionOf`: this side's
        // owner badge and full-screen caption are unchanged from before, so neither is given an
        // override and `SameYearPhotos.js` keeps drawing its own default for both.
        rowAgeTextByColumn={rowAgeTextByColumn}
        // FR-019's shrink: the large photo is half height while a memory is open. The flag is
        // the photo area's own prop and the open memory is `useSameYearPlace`'s own state, so
        // this page is the one place that knows both -- T019 wired it, and T025 is what finally
        // makes it true, by giving the list below the way to open a memory at all. Fix round 1
        // (review Important 1) made it "open on screen" rather than "an id is held"; see
        // `memoryOnScreen` above for the two states that part the two.
        memoryOpen={memoryOnScreen}
        onStepPhoto={place.stepPhoto}
        onSelectPhoto={place.selectPhoto}
        onFocusColumn={place.focusColumn}
        // Fix round 1 (final review, Important): FR-010's "the selection survives a month change",
        // which until now nothing applied. `useSameYearPlace`'s `reconcilePhotos` and T004's
        // `reconcileSelection` were built, documented and tested and called from no production
        // code at all, so a stored selection key went on naming a photo of the period before --
        // invisible, because every *read* of it falls back on its own, except for the one that
        // steps: the first ‹ or › after a year or month change moved nothing on screen.
        // `SameYearPhotos` is what calls this, with the photos it has already worked out for the
        // period (see its own `onReconcile`), rather than this page computing them a second time.
        onReconcile={place.reconcilePhotos}
        // T027 (FR-017): a tap landing in one of the dimmed rows makes *that* person the one
        // shown alone -- the same `only` and the same transition the face in the list sets, so
        // the undimmed row and the list beneath it can never name two different people.
        onShowOnlyPerson={place.showOnlyPerson}
        onRetryPerson={data.retryPerson}
        // T022, FR-023's **See whole year**. It is drawn in the photo area's own footer, beside
        // the period it undoes ("June 2019"), because that is where the approved `month` state
        // puts it -- and that footer was already the row that period sits in. `SameYearPhotos`
        // draws it only while a month is actually picked. The page's other way back is the picked
        // month's own heading in the list, tapped again, which is `tapMonthHeading` rather than
        // this move because that one heading has to serve as both halves.
        onSeeWholeYear={place.seeWholeYear}
      />

      {/* FR-006's way back to everyone chosen -- see `showEveryoneText` above. */}
      {!!showEveryoneText && (
        <TouchableOpacity
          style={styles.showEveryone}
          onPress={place.showEveryoneChosen}
          accessibilityRole="button"
          accessibilityLabel={showEveryoneText}
          hitSlop={HIT_SLOP}
          testID="same-year-show-everyone"
        >
          <Text style={styles.showEveryoneText}>{showEveryoneText}</Text>
        </TouchableOpacity>
      )}

      {/* FR-008: "the list beneath, which scrolls while the rest stays" -- the header and the
          photos above are outside both branches, so only the list moves. The two branches are
          `sameYearFullListOpen`'s own answer; see `listProps` for why they cannot share one
          scroller. */}
      {/* T022 (FR-024): the sideways swipe's own `PanResponder`, on the list region only -- never
          on the whole page, which also carries the header and the photo area above it. Attached
          here rather than inside either branch so the photo area's own touches (its ‹ ›, its
          tiles, full screen) are structurally siblings of the swipe rather than descendants of
          it, exactly as `TimelineScreen.js` attaches Generations' own. */}
      <View
        style={styles.swipeRegion}
        testID="same-year-swipe-region"
        {...swipeRef.current.panHandlers}
      >
        {fullListOpen ? (
          <View style={styles.yearFill} testID="same-year-year-fill">
            <SameYearList {...listProps} />
          </View>
        ) : (
          <ScrollView
            ref={yearScrollRef}
            style={styles.yearScroll}
            onScroll={handleYearScroll}
            scrollEventThrottle={16}
            onContentSizeChange={handleYearContentSizeChange}
            testID="same-year-year-scroll"
          >
            <SameYearList {...listProps} />
          </ScrollView>
        )}
      </View>

      {/* FR-021, FR-022: the Journal's own calendar sheet, opened by the year above. It reports a
          pick and never closes itself (`CalendarSheetBody`'s contract), so every handler here
          takes it down -- see `openYearFromCalendar` and `seeWholeYearFromCalendar`. It is given
          the same already-scoped reads as the photos and the list, so FR-007 holds by
          construction here too. */}
      <SameYearCalendar
        visible={calendarOpen}
        shown={data.shown}
        overviewByColumn={data.overviewByColumn}
        byColumn={data.byColumn}
        year={place.year}
        month={place.month}
        onOpenYear={openYearFromCalendar}
        onSeeWholeYear={seeWholeYearFromCalendar}
        onClose={closeCalendar}
      />
    </>
  ) : (
    <>
      <PeopleRail
        steps={data.line.steps}
        path={data.line.path}
        canSwitch={data.line.canSwitch}
        // One boolean per column, `normalizeChosen`'s own answer, handed straight in (T008).
        chosen={place.chosen}
        onTapFace={chooseOrLeaveOut}
        onChoose={data.line.choose}
        // The hook's own clamped window, not this file's raw state, so the row and the columns
        // below it can never disagree about which three steps are on screen.
        window={data.windowStart}
        onWindowChange={setWindowStart}
        heading={TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT}
        // T008's own cross-task flag: the rail's default hint is Generations' meaning of a tap
        // ("Opens this person's years"), which is wrong here -- a tap chooses or leaves out.
        faceHint={TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT}
        note={note}
        // No `showLifeYears` and no `captionPerson`: the approved `years` / `years-two` /
        // `years-one` states carry no name-and-life-years line below the row. That line is
        // FR-033's, which is Generations' own rule.
      />

      {/* The same heading `TimelineScreen.js` draws above Generations' own list of years -- the
          approved `years` state carries it on this side too. Shared from `timelineStyles.js`
          rather than copied, so the two sides cannot drift apart (fix round 1, review Minor). */}
      <Text style={travelHeadingStyle}>{TIMELINE_TRAVEL_TO_A_YEAR_TEXT}</Text>

      <SameYearYears
        ref={yearsListRef}
        columns={data.columns}
        chosen={place.chosen}
        only={place.only}
        overviewByColumn={data.overviewByColumn}
        readerStatus={data.readerOverview.status}
        onRetry={data.refresh}
        onRetryPerson={data.retryPerson}
        onOpenYear={place.openYear}
        onOpenCard={place.openCard}
        onScroll={handleScroll}
        onContentSizeChange={handleContentSizeChange}
      />
    </>
  );

  return (
    <View style={styles.root} testID="same-year">
      {body}
    </View>
  );
});

export default SameYear;

const useStyles = makeStyles((p) => ({
  root: { flex: 1 },
  // The year page's own two list branches. `flex: 1` on both, so each fills what is left under the
  // header and the photos -- and, in the full-list branch, so `ShowAllList`'s own `FlatList` has a
  // bounded parent to fill rather than an auto-height one to collapse inside.
  yearScroll: { flex: 1 },
  yearFill: { flex: 1 },
  // T022: the swipe region wraps whichever of the two list branches is drawn, and must therefore
  // fill what is left under the header and the photos for either of them -- the `flex: 1` the
  // branches themselves carry would otherwise be measured inside a content-height parent.
  swipeRegion: { flex: 1 },
  // FR-006's way back, between the photo rows it undoes the collapsing of and the list below.
  showEveryone: { alignSelf: 'flex-start', paddingHorizontal: 16, paddingVertical: 8 },
  showEveryoneText: { color: p.primaryText, fontSize: 14, fontWeight: '600' },
}));
