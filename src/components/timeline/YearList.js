/**
 * 033 T006 -- the years list, the first thing the Timeline tab shows (FR-003): "each year with
 * at least one memory the viewer may see ... newest first, with up to three pictures and its
 * count. Years without memories MUST NOT be listed."
 *
 * <p>
 * No network call lives here -- `useTimelineOverview` (T005, `useTimelineData.js`) owns the
 * read, and `TimelineScreen` (T011) is the one place that wires the two together and owns
 * navigation. This component's props are deliberately the hook's own `status`/`error` plus the
 * overview's `years` array and two callbacks, so wiring it up is a straight pass-through:
 * </p>
 *
 * <pre>
 *   const { status, overview, error, reload } = useTimelineOverview(personId);
 *   &lt;YearList
 *     status={status}
 *     years={overview?.years}
 *     error={error}
 *     onRetry={reload}
 *     onSelectYear={(year) => navigation.navigate('TimelineYear', { year })}
 *   /&gt;
 * </pre>
 *
 * <p>
 * <b>Judgment call: `status`, not a derived `isLoading`/`error` pair.</b> `EventsList` (013
 * T064) takes `isLoading`/`error` as separate booleans/values; this file instead takes the
 * three-way `status` string `useTimelineData.js` already standardises on
 * (`TimelineLoadStatus.LOADING`/`READY`/`FAILED`), because that is exactly what
 * `useTimelineOverview` returns and there is no derived state to compute at the call site.
 * </p>
 *
 * <p>
 * <b>A year's own fields</b> are the shape `useTimelineOverview`'s `overview.years` (and the
 * backend's `LifelineYearResponse`) actually carries: `year`, `momentCount`, `previewMedia`
 * (up to three media items, `contracts/media-item.md`), `isBirthYear`. This file filters
 * defensively on `momentCount > 0` rather than trusting the server to have already dropped
 * empty years -- FR-003's "MUST NOT be listed" is this component's own responsibility to
 * enforce, not an assumption about the caller.
 * </p>
 *
 * <p>
 * <b>Navigation is not this component's job.</b> Tapping a row calls `onSelectYear(year)` and
 * nothing else -- the screen (T011) decides what that means. This mirrors `EventsList`'s own
 * `onSelect`, and the boundary the task brief asks for.
 * </p>
 *
 * <h3>033 scroll follow-up (FR-022, data-model.md's `scroll.years`): a forwarded ref</h3>
 * <p>
 * `TimelineScreen.js` owns capturing and restoring the years list's own scroll offset (see that
 * file's own header) -- this component only needs to expose the underlying `FlatList`'s
 * `scrollToOffset`, plus forward `onScroll`/`onContentSizeChange`, so the screen can do both
 * without this file knowing anything about persistence itself. No ref exists on the
 * loading/error/empty early returns below, since there is no list to scroll there; the screen
 * guards every call with `?.` for exactly that reason.
 * </p>
 *
 * <h3>036 T009 (FR-034, research R15): three places a row, in the one look both lists wear</h3>
 * <p>
 * The owner settled on 2026-12-04 that Generations and Same year draw a year the same way, and
 * FR-034 binds it: "Each year on Generations MUST have three places of one size, the size of a
 * Same year card. Pictures fill them from the left and never grow; a place with no picture MUST
 * show an empty box. The first place MUST carry the person's face mark and the year's memory
 * count, also when the year has no picture."
 * </p>
 * <p>
 * So a row is no longer "as many tiles as there are pictures, each taking a share of the width".
 * It is always `YEAR_PLACES_PER_ROW` places of the one size (`YearCard.js`), pictures filling
 * them from the left and the rest left as empty boxes. <b>What changed is only what a row looks
 * like.</b> The loading, failed and empty states, the newest-first order, the FR-003 filter and
 * the row tap are all untouched -- this component still calls `onSelectYear(year)` and navigates
 * nothing itself.
 * </p>
 * <p>
 * <b>`person` is new, and optional.</b> The face mark is the person whose years these are, which
 * this component had no reason to know until now; `TimelineScreen` has it as
 * `overview.person`. Where it is not given, the first place is drawn with its count and no mark
 * -- never a mark invented from nothing, which `Avatar.js` would otherwise render as a "?".
 * </p>
 */

import React, { forwardRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import YearCard, {
  YearCircle,
  YEAR_PLACES_PER_ROW,
  YEAR_ROW_GAP,
  YEAR_LIST_SIDE_PADDING,
} from './YearCard';
import { TimelineLoadStatus } from './useTimelineData';
import { useTimelineVariant } from './TimelineVariant';
import {
  TIMELINE_YEARS_EMPTY_TEXT,
  TIMELINE_YEARS_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';



/** Newest first, years with nothing visible dropped (FR-003). A defensive sort/filter, not a
 * trust that the server already did either. */
function visibleYearsNewestFirst(years) {
  return (years || [])
    .filter((row) => Number.isInteger(row?.momentCount) && row.momentCount > 0)
    .slice()
    .sort((a, b) => b.year - a.year);
}

/** The three places of one row: this year's pictures from the left, empty boxes after them
 * (FR-034). Always `YEAR_PLACES_PER_ROW` long, however many pictures there are -- a year with
 * four preview items still shows three, and a year with none still shows three places. */
function placesOf(row) {
  const pictures = row.previewMedia || [];
  return Array.from({ length: YEAR_PLACES_PER_ROW }, (_, index) => pictures[index] || null);
}

const YearRow = React.memo(function YearRow({ row, position, face, onSelectYear }) {
  const styles = useStyles();
  const places = placesOf(row);
  const memoryWord = row.momentCount === 1 ? 'memory' : 'memories';

  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.8}
      onPress={() => onSelectYear?.(row.year)}
      accessibilityRole="button"
      accessibilityLabel={`${row.year}, ${row.momentCount} ${memoryWord}`}
      testID={`year-row-${row.year}`}
    >
      <YearCircle year={row.year} position={position} testID={`year-${row.year}-circle`} />

      <View style={styles.places}>
        {places.map((item, index) => (
          <YearCard
            // Index, not the media id: a place's identity here is its place on the row, and an
            // empty one has no id to key by at all.
            key={`${row.year}-place-${index}`}
            media={item}
            // FR-034: the face mark and the count ride the first place and only the first,
            // with or without a picture there -- a year of text-only memories still says
            // whose it is and how many (FR-003, which this must not quietly undo).
            face={index === 0 ? face : null}
            count={index === 0 ? row.momentCount : null}
            testID={`year-${row.year}-place-${index}`}
            pictureTestID={`year-${row.year}-picture-${index}`}
            countTestID={index === 0 ? `year-${row.year}-count` : undefined}
          />
        ))}
      </View>
    </TouchableOpacity>
  );
});

const YearList = forwardRef(function YearList({
  status = TimelineLoadStatus.LOADING,
  years,
  person,
  // 094-Q1 (FR-015): the generation line's switch choices (`chain.path`); optional. Any change
  // to it, like a different person, clears the New look's Generations mark. `null` means the
  // line is not loaded yet: nothing is synced, so its first arrival is not taken as a change.
  line,
  error, // eslint-disable-line no-unused-vars -- accepted for callers that want the shape symmetric with the hook; not yet rendered (no per-error detail text drafted for this screen).
  onRetry,
  onSelectYear,
  onScroll,
  onContentSizeChange,
}, ref) {
  const styles = useStyles();
  const { palette } = useLook();
  const rows = useMemo(() => visibleYearsNewestFirst(years), [years]);
  // One object for the whole list rather than one per row, so `YearRow`'s own `React.memo` is
  // not defeated by a fresh `face` on every render.
  const face = useMemo(
    () => (person ? { name: person.name, avatar: person.avatar } : null),
    [person],
  );

  // 094 T008: the New look draws each row through the variant; null (Classic) = today's tree.
  const variant = useTimelineVariant();
  // The person whose years are shown: every lifeline person, the reader included, has a personId.
  const lineKey = person?.personId == null || line === null
    ? null
    : `${person.personId}|${Array.isArray(line) ? line.join(',') : ''}`;
  const ready = status === TimelineLoadStatus.READY;
  const syncLine = variant?.syncLine;
  useEffect(() => {
    if (ready && syncLine) syncLine('generations', lineKey);
  }, [ready, syncLine, lineKey]);
  const markOpened = variant?.markOpened;
  const selectAndMark = useCallback(
    (year) => {
      markOpened?.('generations', year);
      onSelectYear?.(year);
    },
    [markOpened, onSelectYear],
  );
  const chosenYear = variant ? variant.lastOpened('generations') : null;
  const VariantRow = variant?.GenerationRow;

  if (status === TimelineLoadStatus.FAILED) {
    return (
      <View style={styles.message} testID="year-list-error">
        <Text style={styles.messageText}>{TIMELINE_YEARS_LOAD_ERROR_TEXT}</Text>
        {!!onRetry && (
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_RETRY_BUTTON_TEXT}
          >
            <Text style={styles.retryText}>{TIMELINE_RETRY_BUTTON_TEXT}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  if (status === TimelineLoadStatus.LOADING) {
    return (
      <View style={styles.message} testID="year-list-loading">
        <ActivityIndicator size="large" color={palette.primaryText} />
      </View>
    );
  }

  if (rows.length === 0) {
    return (
      <View style={styles.message} testID="year-list-empty">
        <Text style={styles.messageText}>{TIMELINE_YEARS_EMPTY_TEXT}</Text>
      </View>
    );
  }

  return (
    <FlatList
      ref={ref}
      data={rows}
      keyExtractor={(row) => String(row.year)}
      extraData={chosenYear}
      renderItem={({ item, index }) =>
        VariantRow ? (
          <VariantRow
            row={item}
            chosen={chosenYear === item.year}
            onSelectYear={selectAndMark}
            isFirst={index === 0}
            isLast={index === rows.length - 1}
          />
        ) : (
        // `index` is the row's place in the list, newest first -- which is what the year
        // circle takes its colour from (FR-034, "in several circle colours as pictured").
        <YearRow row={item} position={index} face={face} onSelectYear={onSelectYear} />
        )
      }
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onContentSizeChange={onContentSizeChange}
      testID="year-list"
    />
  );
});

export default YearList;

const useStyles = makeStyles((p) => ({
  list: {
    // From `YearCard.js`, not a literal 16: the card size is measured from this same number, so
    // the two cannot be allowed to drift apart (FR-034's "never grow").
    paddingHorizontal: YEAR_LIST_SIDE_PADDING,
    paddingTop: 8,
    paddingBottom: 100,
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: YEAR_ROW_GAP,
    marginBottom: 12,
  },
  // The three places sit side by side at their own size; nothing here stretches them, which is
  // the whole of FR-034's "never grow".
  places: {
    flexDirection: 'row',
    gap: YEAR_ROW_GAP,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  messageText: {
    fontSize: 14,
    color: p.timelineMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: p.primary,
  },
  retryText: {
    color: p.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
}));
