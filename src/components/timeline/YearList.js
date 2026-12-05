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
 */

import React, { forwardRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DerivativeImage from '../media/DerivativeImage';
import { TimelineLoadStatus } from './useTimelineData';
import {
  TIMELINE_YEARS_EMPTY_TEXT,
  TIMELINE_YEARS_LOAD_ERROR_TEXT,
  TIMELINE_RETRY_BUTTON_TEXT,
} from './timelineWording';

const PRIMARY = '#4361ee';
const MAX_PICTURES = 3;

/** Newest first, years with nothing visible dropped (FR-003). A defensive sort/filter, not a
 * trust that the server already did either. */
function visibleYearsNewestFirst(years) {
  return (years || [])
    .filter((row) => Number.isInteger(row?.momentCount) && row.momentCount > 0)
    .slice()
    .sort((a, b) => b.year - a.year);
}

const YearRow = React.memo(function YearRow({ row, onSelectYear }) {
  const pictures = (row.previewMedia || []).slice(0, MAX_PICTURES);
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
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{row.year}</Text>
      </View>

      <View style={styles.pictures}>
        {pictures.length === 0 ? (
          <View style={styles.pictureSlot} />
        ) : (
          pictures.map((item, index) => (
            <View key={item?.id || index} style={styles.pictureSlot}>
              <DerivativeImage
                media={item}
                style={styles.picture}
                testID={`year-${row.year}-picture-${index}`}
              />
            </View>
          ))
        )}
        {/* Unconditional: FR-003 requires every listed year to show its count regardless of
            whether it has any preview pictures (e.g. a year of text-only entries has
            momentCount > 0 but an empty previewMedia). Previously this badge was nested inside
            the `pictures.map` branch and tied to `index === 0`, so it silently disappeared
            whenever a year had no pictures at all. */}
        <View style={styles.countBadge} testID={`year-${row.year}-count`}>
          <Ionicons name="images-outline" size={12} color="#fff" />
          <Text style={styles.countText}>{row.momentCount}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const YearList = forwardRef(function YearList({
  status = TimelineLoadStatus.LOADING,
  years,
  error, // eslint-disable-line no-unused-vars -- accepted for callers that want the shape symmetric with the hook; not yet rendered (no per-error detail text drafted for this screen).
  onRetry,
  onSelectYear,
  onScroll,
  onContentSizeChange,
}, ref) {
  const rows = useMemo(() => visibleYearsNewestFirst(years), [years]);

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
        <ActivityIndicator size="large" color={PRIMARY} />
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
      renderItem={({ item }) => <YearRow row={item} onSelectYear={onSelectYear} />}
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

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 100,
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    marginBottom: 12,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY,
  },
  badgeText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  pictures: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    position: 'relative',
  },
  pictureSlot: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1b2638',
  },
  picture: {
    width: '100%',
    height: '100%',
  },
  countBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  countText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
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
    color: '#8AA0BC',
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: PRIMARY,
  },
  retryText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
});
