/**
 * 033 T010: `ShowAllList` -- Show all's read part (FR-016): "Back to highlights" first, the
 * "<name> · all N memories" heading, then every visible memory of the year grouped into month
 * headings from January, with a last "Sometime in &lt;year&gt;" group for anything known only to
 * the year. The grouping itself is `groupByMonthWithSometime` (`timelineModel.js`, T003) --
 * nothing here re-sorts or re-groups what that function already decided.
 *
 * <p>
 * <b>Display only, and read only.</b> This task's own brief draws the same boundary
 * `HighlightList.js` (T009) draws for the highlights list: the owner's "Hidden trips" section
 * (Task 19, FR-016's hidden-trips half) and star/Hide/the "hidden from highlights" badge on an
 * individual row (Task 17) are not built here. Both are later work on this same file -- see
 * `tasks.md`'s T014/T017/T019, each of which names `ShowAllList.js` as a file it extends.
 * </p>
 *
 * <p>
 * <b>The photo area staying on top, with the caption hidden</b> (the other half of FR-16) is not
 * this component's job either: it is a layout decision between `YearMedia` and this list, owned
 * by the screen that composes them (`TimelineScreen.js`, T011), the same boundary `YearMedia.js`
 * draws for FR-007's own "stays in view while the list below it scrolls".
 * </p>
 *
 * <h3>Judgment call: one flat, virtualised `FlatList`, never a `SectionList`</h3>
 * <p>
 * This repo already has exactly this choice on record, for the same reason: `JournalScreen.js`'s
 * own calendar list is deliberately "One flat list, never a `SectionList`" because a row's own
 * controls need to scroll it into view by index, and only a `FlatList` has `scrollToIndex` at
 * all -- a `SectionList` has none. Task 14 (FR-019) gives a memory row here the very same need
 * ("the opened row is scrolled into view"), so this file follows that same precedent rather than
 * reaching for `SectionList`'s native section headers: each month's heading is flattened into the
 * same row array as the memories under it, as one more row with its own stable key, so Task 14 is
 * free to add `ref`/`scrollToIndex` later without first having to undo a `SectionList`.
 * </p>
 *
 * <h3>033 T014: the expand control, and scrolling the opened row into view (FR-018, FR-019)</h3>
 * <p>
 * `MomentRow` now always carries its own expand control (see that file's own header), so this
 * list's rows get it for free, with `reason={null}` exactly as before. `expandedEntryId`/
 * `onToggleExpand`/`currentUserId`/`onOpenInJournal` are forwarded straight through.
 * </p>
 *
 * <h3>033 T017: star, Hide/"Show in highlights" and the "hidden from highlights" badge
 * (FR-012, FR-016, FR-027)</h3>
 * <p>
 * No change to this file's own logic at all -- `MomentRow` already decides, from the
 * `currentUserId` this list was already forwarding before this task, whether a given memory is
 * the viewer's own (see `MomentRow.js`'s own header for why that is per-memory authorship, not
 * "is this my own Timeline"). FR-016's own "the owner's 'hidden from highlights' badge" is in
 * practice reachable only here: a hidden memory is never one of the server's own highlight
 * picks, so Show all -- "every visible memory of the year" -- is the one place it can still be
 * seen. `onAfterWrite`, new, is forwarded the same way: optional, called once a row's own
 * star/Hide write succeeds, a no-op until some caller wires it to
 * `useTimelineData.js`'s own `dropAndRefetchYear` (see `MomentRow.js`'s own header for why this
 * list has no `personId`/`year` to call it with directly).
 * </p>
 * <p>
 * <b>Scrolling the expanded row into view is this file's own job, not the screen's</b> -- unlike
 * the highlights list (a plain `ScrollView` the screen owns and scrolls by a measured offset),
 * this list is already the `FlatList` this file's own header names as chosen partly for exactly
 * this: `scrollToIndex`, the only scroll-by-row-identity method a `FlatList` has, which a
 * `SectionList` has none of. An effect watches `expandedEntryId` and scrolls to the row whose
 * `moment.entryId` matches it, the moment it changes to a non-null value; `onScrollToIndexFailed`
 * is the same safety net `JournalScreen.js`'s own list carries for the same reason (no
 * `getItemLayout` here either, and `VirtualizedList` throws an invariant for an index it never
 * laid out rather than silently skipping the scroll).
 * </p>
 *
 * <h3>Judgment call: rows reuse `MomentRow` unmodified, with `reason={null}`</h3>
 * <p>
 * Reading the web's own `ShowAllList.jsx` (`029` T018/T040, read with `git show
 * origin/main:...`, never edited) settles what "every visible memory" actually is: `view=all`'s
 * own `moments` array -- ordinary memories, already flattened out of any trip they belong to --
 * never the `kind`/`event`/`tripMembers` highlight-wrapper shape `HighlightList.js` dispatches on.
 * So each one renders through this app's own `MomentRow` (T009) directly, the same component
 * `HighlightList.js` uses for a moment highlight, called with `reason={null}` exactly as the web's
 * row does ("Show all" names no reason a memory was picked -- it was not picked, it is simply
 * there). Neither `TripRow` nor `LifeEventRow` has a place here: the web's own `ShowAllList.jsx`
 * never imports either, and nothing in `detail.moments` carries their shape. A trip's own row
 * appears in Show all only once hidden (this file's own "Hidden trips" section, below).
 * </p>
 *
 * <h3>033 T019: the owner's "Hidden trips" section (FR-016, `029` FR-009/FR-010/FR-026)</h3>
 * <p>
 * To the owner only (`isOwnTimeline`), below every visible memory: a "Hidden trips" heading and
 * one row per entry of `hiddenTrips` -- `view=all`'s own array, the owner only, documented in
 * `029`'s own `contracts/lifeline-trips-and-dismissal.md`:
 * <code>{ tripKey, forEveryone, event: { title, date, precision } }</code>. Each row shows the
 * trip's own "Trip to &lt;title&gt;" and date, with "Show in highlights" to bring it back.
 * </p>
 * <p>
 * <b>`forEveryone` is what tells the two hidden-trip kinds apart</b> -- read straight off the
 * same contract, and off the web's own, released `HiddenTripRow` (`git show
 * origin/main:src/pages/Timeline/components/ShowAllList.jsx`, never edited):
 * </p>
 * <ul>
 *   <li><b>`forEveryone: true`</b> -- the owner hid this trip through Task 17's own one-click
 *   Hide (FR-013), which removed it from the highlights and caption for every viewer. "Show in
 *   highlights" calls {@link unhideTrip} (Task 17's own API, `DELETE trip-hides/{tripKey}`)
 *   <em>and</em> {@link restoreCandidate} -- a trip can be in both sets at once, so the contract
 *   calls for both, unconditionally.</li>
 *   <li><b>`forEveryone: false`</b> -- the owner dismissed this trip for themselves only, through
 *   the older per-viewer dismissal the phone still uses for "Not for me" (Task 18, `029` FR-027)
 *   -- here it is the owner's own view of their own trip, not another viewer's. Marked
 *   {@link TIMELINE_HIDDEN_FOR_YOU_ONLY_TEXT} ("hidden for you only"), distinct from a
 *   globally-hidden one. "Show in highlights" calls only {@link restoreCandidate} -- never
 *   {@link unhideTrip}, since nothing in the trip hides ever hid it.</li>
 * </ul>
 * <p>
 * <b>Reused, never duplicated:</b> both calls are Task 4's own `LifelineApi.js` functions --
 * {@link unhideTrip} is the exact function Task 17 wired into `TripRow.js`'s own Hide/"Show in
 * highlights", and {@link restoreCandidate} is the exact function Task 18 wired into
 * `TripRow.js`'s own Undo. Nothing here re-implements either call; this file's own `HiddenTripRow`
 * is a different row shape (no thumbnail, no focus, a badge instead) for a different list, over
 * the same two writes. `onAfterWrite` (unchanged) is called once a show succeeds, the same
 * "caller closes over `dropAndRefetchYear`, or leaves it unwired" contract every other row in
 * this feature already follows.
 * </p>
 * <p>
 * A failure (FR-027) says {@link TIMELINE_CAPTION_SAVE_ERROR_TEXT} under the row and leaves it
 * exactly where it was -- there is no optimistic local removal here either, for the same reason
 * `TripRow.js`'s own Hide has none: the row only ever leaves the list once a refetch confirms it.
 * </p>
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import Avatar from '../Avatar';
import MomentRow from './MomentRow';
import { unhideTrip, restoreCandidate } from '../../api/LifelineApi';
import { groupByMonthWithSometime, formatMomentDate } from './timelineModel';
import {
  TIMELINE_BACK_TO_HIGHLIGHTS_TEXT,
  timelineAllMemoriesHeadingText,
  timelineTripToText,
  timelineRealName,
  timelineShortName,
  TIMELINE_HIDDEN_TRIPS_HEADING_TEXT,
  TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT,
  TIMELINE_HIDDEN_FOR_YOU_ONLY_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

/** `groupByMonthWithSometime`'s own `{ key, label, items }` groups, flattened into one row per
 * month heading and one row per memory under it -- see this file's own header for why a flat
 * `FlatList` is used rather than a `SectionList`. Each row carries a stable `rowKey`: a memory's
 * own `entryId` where it has one, the group's key plus its position in that group otherwise (a
 * memory with no `entryId` yet, e.g. one still syncing, is never expected in practice but must
 * still render rather than collide on key). */
function rowsFromGroups(groups) {
  const rows = [];
  for (const group of groups) {
    rows.push({ type: 'heading', rowKey: `heading-${group.key}`, label: group.label });
    group.items.forEach((moment, index) => {
      rows.push({
        type: 'moment',
        rowKey: moment?.entryId || `${group.key}-${index}`,
        moment,
      });
    });
  }
  return rows;
}

/** The owner's face beside a relative's row (036 docsync 036-Q1.3) -- the same size
 * `SameYearList.js`'s own `Owner` gutter uses for a row's face. */
const SHOW_ALL_FACE_SIZE = 28;

/**
 * 033 T019: one of the owner's own hidden trips, in the "Hidden trips" section below the main
 * list -- see this file's own header for exactly what `forEveryone` decides and why both writes
 * below are Task 17/18's own `LifelineApi.js` functions, reused rather than duplicated.
 */
function HiddenTripRow({ trip, onAfterWrite }) {
  const styles = useStyles();
  const safeTrip = trip || {};
  const event = safeTrip.event || {};
  const tripKey = safeTrip.tripKey || null;
  const title = timelineTripToText(event.title);
  const when = formatMomentDate(event.date, event.precision);

  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleShow = useCallback(async () => {
    if (busy || !tripKey) return;
    setBusy(true);
    setFailed(false);
    try {
      if (safeTrip.forEveryone) {
        await unhideTrip(tripKey);
      }
      // A trip can be in both the owner's trip-hides and the older per-viewer dismissal at once
      // (`029` contracts/lifeline-trips-and-dismissal.md) -- safe to call either way, since
      // `forEveryone: false` means only this ever hid it in the first place.
      await restoreCandidate(tripKey);
      onAfterWrite?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, [busy, tripKey, safeTrip.forEveryone, onAfterWrite]);

  return (
    <View style={styles.hiddenTripRow} testID="hidden-trip-row">
      <View style={styles.hiddenTripBody}>
        <Text style={styles.text} numberOfLines={2}>{title}</Text>
        <View style={styles.meta}>
          {safeTrip.forEveryone === false && (
            <View style={styles.hiddenBadge} testID="hidden-trip-for-you-only">
              <Text style={styles.hiddenBadgeText}>{TIMELINE_HIDDEN_FOR_YOU_ONLY_TEXT}</Text>
            </View>
          )}
          {!!when && <Text style={styles.when}>{when}</Text>}
        </View>
        {failed && (
          <Text style={styles.hideError} testID="hidden-trip-error">
            {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
          </Text>
        )}
      </View>
      <TouchableOpacity
        onPress={handleShow}
        accessibilityRole="button"
        accessibilityLabel={TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        style={styles.showButton}
        testID="hidden-trip-show"
      >
        <Text style={styles.showText}>{TIMELINE_SHOW_IN_HIGHLIGHTS_TEXT}</Text>
      </TouchableOpacity>
    </View>
  );
}

function renderRow(
  { item },
  { expandedEntryId, onToggleExpand, currentUserId, onOpenInJournal, onAfterWrite, person, showOwner, styles },
) {
  if (item.type === 'heading') {
    return (
      <Text style={styles.monthHeading} testID={item.rowKey}>
        {item.label}
      </Text>
    );
  }

  // 036 docsync 036-Q1.3: `timelineRealName`/`timelineShortName` -- never the raw recorded
  // name -- the same split `SameYearList.js` keeps between an `Avatar`'s own initial and the
  // words a reader is shown (`timelineWording.js`'s own header: a lineage source's "Generation ·
  // Name" prefix belongs to neither).
  const ownerName = showOwner ? timelineShortName(person) : '';
  const placeName = showOwner ? (item.moment?.location?.name || '') : '';

  const row = (
    <MomentRow
      moment={item.moment}
      reason={null}
      // A relative's full list still says whose row each one is and where it was, the same
      // `ownerName`/`placeName` `SameYearList.js` already gives `MomentRow` for its own
      // month-grouped rows -- the reader's own full list passes neither, exactly as a person's
      // own year page always has (`MomentRow.js`'s own header).
      ownerName={ownerName}
      placeName={placeName}
      expanded={!!item.moment?.entryId && expandedEntryId === item.moment.entryId}
      onToggleExpand={onToggleExpand}
      currentUserId={currentUserId}
      onOpenInJournal={onOpenInJournal}
      onAfterWrite={onAfterWrite}
    />
  );

  if (!showOwner) return row;

  return (
    <View style={styles.relativeRow} testID={`show-all-owner-${item.rowKey}`}>
      <View style={styles.relativeRowFace} accessible accessibilityLabel={ownerName}>
        <Avatar src={person?.avatar} name={timelineRealName(person)} size={SHOW_ALL_FACE_SIZE} />
      </View>
      <View style={styles.relativeRowBody}>{row}</View>
    </View>
  );
}

/**
 * Show all's read part (FR-016).
 *
 * @param {object} props
 * @param {{name: string, avatar?: string, isSelf?: boolean}} [props.person] whose year this is --
 *   the heading reads only `.name`, the same shape `YearHeader.js`'s own `person` prop takes;
 *   `showOwner` below also reads `.avatar` and (through `timelineShortName`/`timelineRealName`)
 *   `.isSelf`.
 * @param {number} props.year the open year, for "Sometime in &lt;year&gt;".
 * @param {Array<object>} [props.moments] every memory of the year the viewer may see -- the
 *   server's own `view=all` `moments` array (`contracts/server-calls.md`), each shaped the way
 *   `groupByMonthWithSometime`/`MomentRow` already expect (`date`, `datePrecision`, `entryId`,
 *   ...). Absent is tolerated the same way an empty array is.
 * @param {() => void} [props.onBack] "Back to highlights".
 * @param {string|null} [props.expandedEntryId] the one memory currently open (FR-018), by its
 *   `entryId` -- `TimelineScreen.js`'s own `openEntryId`, shared across this list and the
 *   highlights one so only one memory is ever open at a time regardless of which is on screen.
 * @param {(entryId: string) => void} [props.onToggleExpand] forwarded to every row's own expand
 *   control.
 * @param {string|null} [props.currentUserId] forwarded to `MemoryPanel` (FR-021) and to each
 *   row's own star/Hide ownership check (FR-012).
 * @param {(entryId: string) => void} [props.onOpenInJournal] forwarded to `MemoryPanel`; left
 *   unwired by `TimelineScreen.js` until T016.
 * @param {() => void} [props.onAfterWrite] forwarded to every row; called once a row's own
 *   star/Hide write succeeds (FR-012, FR-027), and once a "Hidden trips" row's own "Show in
 *   highlights" write succeeds (FR-016). See this file's own header.
 * @param {boolean} [props.isOwnTimeline] whether this is the owner's own Timeline -- gates the
 *   "Hidden trips" section (FR-016) the same way `TripRow.js`'s own Hide is gated (Task 17).
 * @param {boolean} [props.showOwner] 036 docsync 036-Q1.3: whether each row should say whose it
 *   is -- the owner's face, name and place, as `phone-show-more.png` draws Sami's full list.
 *   **Deliberately a different prop from `isOwnTimeline`**, and defaulted off: `isOwnTimeline`
 *   means "this is the viewer's own Timeline" and already has its own job (Hidden trips) on an
 *   ordinary year page reached from Generations, where this list is still one person's and
 *   naming them on every row would say nothing new (FR-031, SC-007) -- `TimelineScreen.js` never
 *   sets this prop. Only `SameYearList.js` does, and only when the open list is *not* the
 *   reader's own: Same Year is the one caller where several people's rows can appear beneath one
 *   heading, so only there does repeating the owner on every row say something a glance at the
 *   heading alone would not.
 * @param {Array<object>} [props.hiddenTrips] the owner's own hidden trips, `view=all`'s own
 *   array (the owner only; `029` `contracts/lifeline-trips-and-dismissal.md`), each
 *   `{ tripKey, forEveryone, event: { title, date, precision } }`. Absent is tolerated the same
 *   way an empty array is -- see this file's own header for what `forEveryone` decides.
 * @param {number|string|null} [props.initialGroupKey] 036 T015: opens the list already
 *   positioned at one month's group, rather than always starting at the top -- `036`'s own
 *   `showAllFor` ("the column whose full list is open ('and N more'), with a starting month",
 *   `data-model.md`). The same group-key shape `groupByMonthWithSometime` (`timelineModel.js`)
 *   already produces for each group here: a calendar month number 1-12, or the `'sometime'`
 *   sentinel for "Sometime in &lt;year&gt;" -- the identical string `sameYearModel.js`'s own
 *   `SOMETIME` constant holds, so a caller already working in that model's terms needs no
 *   translation to pass one here. Optional, and setup only (Task 17 wires a caller to it) --
 *   absent or matching no group, the list opens at the top exactly as it always has. Positions
 *   once, on mount, the same `scrollToIndex`/`onScrollToIndexFailed` mechanism (and the same
 *   safety net) as the opened-row effect above, but un-animated: this is where the list opens,
 *   not a scroll the viewer watches happen.
 */
export default function ShowAllList({
  person,
  year,
  moments,
  onBack,
  expandedEntryId = null,
  onToggleExpand,
  currentUserId,
  onOpenInJournal,
  onAfterWrite,
  isOwnTimeline = false,
  showOwner = false,
  hiddenTrips,
  initialGroupKey = null,
}) {
  const styles = useStyles();
  const list = moments || [];
  const rows = useMemo(() => rowsFromGroups(groupByMonthWithSometime(list, year)), [list, year]);
  const heading = timelineAllMemoriesHeadingText(person?.name, list.length);
  const hiddenTripsList = hiddenTrips || [];
  const showHiddenTrips = isOwnTimeline && hiddenTripsList.length > 0;

  const listRef = useRef(null);

  // 033 T014 (FR-018): the opened row is scrolled into view -- see this file's own header for
  // why `scrollToIndex` on this already-chosen `FlatList` is the mechanism, rather than anything
  // invented here. Only runs when a memory actually opens (`expandedEntryId` non-null); closing
  // leaves the list exactly where it is.
  useEffect(() => {
    if (!expandedEntryId) return;
    const index = rows.findIndex((row) => row.type === 'moment' && row.moment?.entryId === expandedEntryId);
    if (index >= 0) {
      listRef.current?.scrollToIndex({ index, animated: true });
    }
  }, [expandedEntryId, rows]);

  const handleScrollToIndexFailed = useCallback((info) => {
    console.warn('[ShowAllList] could not scroll an expanded memory into view', info);
  }, []);

  // 036 T015: `initialGroupKey` opens the list already positioned at one month's group -- see
  // this file's own `initialGroupKey` doc above for the group-key shape. Runs at most once per
  // mount (the `didInitialScroll` ref), so a later, unrelated change to `rows` (e.g. `moments`
  // refetching after a write elsewhere) never yanks the list back to this starting point; the
  // opened-row effect above is the one that keeps tracking a change after mount. `animated:
  // false` -- this is where the list opens, not a scroll the viewer watches happen.
  const didInitialScroll = useRef(false);
  useEffect(() => {
    if (didInitialScroll.current) return;
    if (initialGroupKey == null) return;
    const index = rows.findIndex((row) => row.type === 'heading' && row.rowKey === `heading-${initialGroupKey}`);
    if (index >= 0) {
      listRef.current?.scrollToIndex({ index, animated: false });
      didInitialScroll.current = true;
    }
  }, [initialGroupKey, rows]);

  // 033 T019 (FR-016): the owner's own "Hidden trips", below every visible memory -- a
  // `ListFooterComponent` rather than a sibling `View` after the `FlatList`, so it scrolls in
  // the same region as the memories above it (the same reason the web's own `ShowAllList.jsx`
  // places it after `.tl-moments` in one scrolling page, never beside it). `null` when there is
  // nothing to show, so the `FlatList` carries no empty footer view either.
  const hiddenTripsFooter = showHiddenTrips ? (
    <View style={styles.hiddenTripsSection} testID="hidden-trips-section">
      <Text style={styles.sectionHeading} testID="hidden-trips-heading">
        {TIMELINE_HIDDEN_TRIPS_HEADING_TEXT}
      </Text>
      {hiddenTripsList.map((trip) => (
        <HiddenTripRow key={trip?.tripKey} trip={trip} onAfterWrite={onAfterWrite} />
      ))}
    </View>
  ) : null;

  return (
    <View style={styles.container} testID="show-all-list">
      <TouchableOpacity
        style={styles.back}
        onPress={onBack}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={TIMELINE_BACK_TO_HIGHLIGHTS_TEXT}
        testID="show-all-back"
      >
        <Text style={styles.backText}>{TIMELINE_BACK_TO_HIGHLIGHTS_TEXT}</Text>
      </TouchableOpacity>

      {!!heading && (
        <Text style={styles.heading} testID="show-all-heading">
          {heading}
        </Text>
      )}

      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.rowKey}
        renderItem={(info) => renderRow(info, {
          styles,
          expandedEntryId, onToggleExpand, currentUserId, onOpenInJournal, onAfterWrite, person, showOwner,
        })}
        onScrollToIndexFailed={handleScrollToIndexFailed}
        ListFooterComponent={hiddenTripsFooter}
        contentContainerStyle={styles.rows}
        showsVerticalScrollIndicator={false}
        testID="show-all-rows"
      />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    width: '100%',
    flex: 1,
  },
  back: {
    paddingVertical: 8,
  },
  backText: {
    color: p.primaryText,
    fontSize: 14,
    fontWeight: '600',
  },
  heading: {
    color: p.timelineText,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 8,
  },
  rows: {
    paddingBottom: 100,
  },
  monthHeading: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 4,
  },
  // 036 docsync 036-Q1.3: a relative's row, the face beside it -- the same `flexDirection: 'row'`
  // gutter `SameYearList.js`'s own `item`/`owner` styles use.
  relativeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  // `SameYearList.js`'s own `owner` gutter: the face's own width plus a little, pushed down to
  // sit beside the thumbnail rather than flush with the top of the row.
  relativeRowFace: {
    width: 36,
    alignItems: 'center',
    paddingTop: 12,
  },
  relativeRowBody: {
    flex: 1,
  },
  // 033 T019: the owner's own "Hidden trips" section (FR-016).
  hiddenTripsSection: {
    marginTop: 24,
  },
  sectionHeading: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  hiddenTripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
  },
  hiddenTripBody: {
    flex: 1,
  },
  text: {
    color: p.timelineText,
    fontSize: 14,
    fontWeight: '500',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  hiddenBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: p.timelineMutedWash,
  },
  hiddenBadgeText: {
    color: p.timelineMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  when: {
    color: p.timelineMuted,
    fontSize: 12,
  },
  showButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  showText: {
    color: p.primaryText,
    fontSize: 12,
    fontWeight: '600',
  },
  hideError: {
    color: p.timelineDanger,
    fontSize: 12,
    marginTop: 2,
  },
}));
