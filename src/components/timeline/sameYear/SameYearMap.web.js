/**
 * 036 T029: `SameYearMap` -- web sibling.
 *
 * `react-native-maps` is native-only, so this file exists for the same reason
 * `tl/YearMap.web.js`, `MemoryRouteMap.web.js`, `JournalMapView.web.js` and
 * `PlaceMapPreview.web.js` do, and follows `YearMap.web.js` exactly: where the native file puts
 * a map, this one puts a frame of the same height saying where the map is available. The three
 * rules that survive the platform are kept:
 *
 * - **"With no places there MUST be no map to choose"** (FR-012) holds here too -- nothing to
 *   plot draws nothing at all, not a frame over an empty map, so a caller asking this file
 *   whether to offer **Map** gets the same answer either way;
 * - **the shown photo's place is still named**, in text -- FR-012's "that place is marked" does
 *   not stop being true because this platform cannot draw a face on a map;
 * - **it still says whose it is** (SC-001), which is the one thing a bare place name would lose.
 *
 * No coordinate, and no count of places, is printed. `YearMap.web.js` and `MemoryRouteMap.web.js`
 * already made that call for the same reason: FR-012 is about showing a viewer no more than they
 * may see, and text is a poor place to be casual about that. The one place named is the one the
 * reader is already looking at a photo of.
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { SameYearMapShape, mapPlaces } from './sameYearModel';
import { timelineMapApproximateAreaText, timelineShortName } from '../timelineWording';
import { makeStyles } from '../../../theme/makeStyles';
import { useLook } from '../../../theme/LookProvider';

/** The same height the native map takes, so a caller reserves the same room either way --
 * compared with the native file's own constant by a test. */
export const SAME_YEAR_MAP_HEIGHT = 190;

/**
 * Same year's shared map (FR-012), web sibling.
 *
 * @param {object} props every prop the native file takes; see its own JSDoc. `shown` is
 *   `shownColumns`' collapsed answer here too (FR-017). 041 T003: this file draws only the
 *   <i>shown</i> photo's own place (never every place, which it has no map to put them on), so
 *   `yearOf` is read for that one place's person only -- the native file's own `yearOf` is read
 *   for every place it draws.
 */
export default function SameYearMap({
  shown,
  media,
  byColumn,
  month,
  authorOf,
  currentColumn = null,
  currentKey = null,
  height = SAME_YEAR_MAP_HEIGHT,
  yearOf,
  style,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const places = useMemo(
    () => mapPlaces({ shown, media, byColumn, month, authorOf }),
    [shown, media, byColumn, month, authorOf],
  );

  // "No places, no map" holds on web too, as it does for `YearMap`/`MemoryRouteMap`.
  if (places.length === 0) return null;

  // The mark belongs to a person at a place, never to the place -- the same test the native file
  // makes, so two people at one place name only one of them here as well.
  const current = places.find(
    (place) => place.column === currentColumn
      && currentKey !== null
      && place.mediaKeys.includes(currentKey),
  ) || null;

  // Fix round 1 (final review, Minor 3): whose it is, said the way T030 says it everywhere else --
  // "You" for the reader, their recorded name for anybody else. Both lines here are read by a
  // person, and this file draws no `Avatar`, so there is no place in it for the raw name at all.
  const currentLine = current
    ? [timelineShortName(current.person), current.name].filter(Boolean).join(' · ')
    : '';
  const currentArea = current && current.shape === SameYearMapShape.AREA
    ? timelineMapApproximateAreaText(timelineShortName(current.person))
    : '';
  // 041 T003, FR-005's "each map place": the one place this file names gets a year line too, in
  // the caller's own words -- omitted (Same year's own case, today) draws nothing extra at all.
  const currentYear = current && typeof yearOf === 'function' ? (yearOf(current.person) || '') : '';

  return (
    <View style={[styles.container, style]} testID="same-year-map">
      <View testID="same-year-map-frame" style={[styles.frame, { height }]}>
        <Ionicons name="map-outline" size={40} color={palette.iconFaint} />
        <Text testID="same-year-map-unsupported" style={styles.unsupported}>
          The map is only available on iOS and Android.
        </Text>
        {!!currentLine && (
          <Text testID="same-year-map-current-label" style={styles.currentLabel} numberOfLines={1}>
            {currentLine}
          </Text>
        )}
        {!!currentArea && (
          <Text testID="same-year-map-area-note" style={styles.areaNote} numberOfLines={1}>
            {currentArea}
          </Text>
        )}
        {!!currentYear && (
          <Text testID="same-year-map-year" style={styles.yearNote} numberOfLines={1}>
            {currentYear}
          </Text>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    width: '100%',
  },
  frame: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.timelineMapPanel,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  unsupported: {
    fontSize: 13,
    color: p.textMuted,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  currentLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: p.timelineText,
    paddingHorizontal: 16,
  },
  areaNote: {
    fontSize: 11,
    color: p.timelineArea,
    paddingHorizontal: 16,
  },
  // 041 T003: the caller's own `yearOf` line.
  yearNote: {
    fontSize: 11,
    color: p.timelineText,
    paddingHorizontal: 16,
  },
}));
