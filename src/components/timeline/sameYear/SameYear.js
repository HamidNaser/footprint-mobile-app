/**
 * 036 T012 -- Same year's own screen: the people rail with any one, two or three chosen, and the
 * list of years below it (FR-002, FR-003, FR-004, FR-029).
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
 * <h3>⚠ The open year (FR-006) is wired, but T019 is what draws it</h3>
 * <p>
 * `onOpenYear` and `onOpenCard` are wired to T007's `openYear`/`openCard` now, because that is the
 * contract `SameYearYears` was built against and T019 inherits it unchanged. Until T019 lands
 * there is <b>no year page to draw</b>, so the list of years stays on screen while a year is open
 * -- and `openCard`'s `only` collapses that list to the tapped person, with nothing yet offering
 * the way back (`closeYear`, which clears `only`, is the ‹ Years control the year page carries).
 * That is this task's one visible intermediate state, named here rather than papered over: the
 * alternative, passing `only={null}` to the list, would make this file disagree with the rest of
 * the screen about who is shown -- which is precisely what T011's own `only` prop exists to stop.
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
import { View, Text, StyleSheet } from 'react-native';

import PeopleRail from '../PeopleRail';
import { TIMELINE_TRAVEL_HEADING_STYLE } from '../timelineStyles';
import {
  TIMELINE_AT_LEAST_ONE_CHOSEN_TEXT,
  TIMELINE_FACE_CHOOSES_PERSON_HINT_TEXT,
  TIMELINE_TRAVEL_TO_A_YEAR_TEXT,
  TIMELINE_WHOSE_STORY_CHOOSE_HEADING_TEXT,
} from '../timelineWording';
import SameYearYears from './SameYearYears';
import { useSameYearData } from './useSameYearData';
import { SAME_YEAR_SCROLLS, useSameYearPlace } from './useSameYearPlace';

/** One shared empty array for the very first render's `columns`, so the ref's initial value is a
 * stable identity rather than a fresh array per mount. */
const NO_COLUMNS = Object.freeze([]);

/**
 * @param {object} props
 * @param {boolean} [props.visible] whether this side is the one on screen -- `TimelineScreen.js`'s
 * own `tabMode`, handed down rather than decided here (see this file's header, "What this file
 * deliberately does not hold"). It changes nothing about what is drawn; its only use is the scroll
 * restore below, which has to know when this pane comes back into view. Defaults to `true`, so a
 * caller that never passes it behaves exactly as before.
 */
const SameYear = forwardRef(function SameYear({ visible = true }, ref) {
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
  useEffect(() => {
    if (!visible) {
      restoredRef.current = false;
      return;
    }
    const offset = scrollRef.current.years;
    if (offset > 0) yearsListRef.current?.scrollToOffset({ offset, animated: false });
  }, [visible, scrollRef]);

  return (
    <View style={styles.root} testID="same-year">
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
      <Text style={TIMELINE_TRAVEL_HEADING_STYLE}>{TIMELINE_TRAVEL_TO_A_YEAR_TEXT}</Text>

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
    </View>
  );
});

export default SameYear;

const styles = StyleSheet.create({
  root: { flex: 1 },
});
