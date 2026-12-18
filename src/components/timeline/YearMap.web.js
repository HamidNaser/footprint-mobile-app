/**
 * 033 T021: `YearMap` -- web sibling.
 *
 * `react-native-maps` is native-only, so this file exists for the same reason
 * `MemoryRouteMap.web.js`, `JournalMapView.web.js` and `PlaceMapPreview.web.js` do, and follows
 * them: where the native file puts a map, this one puts a frame of the same height saying where
 * the map is available. The "nothing to show, show nothing" rule holds here too -- no pins among
 * the current photos draws nothing at all, not a frame over an empty map -- and the current
 * photo's own place is still named, in text, since FR-009's "mark the current photo's own place"
 * does not stop being true just because this platform cannot draw a pin.
 *
 * No coordinate, and no count of places, is printed here. `MemoryRouteMap.web.js` already made
 * this call for the same reason: FR-009 is about showing a viewer no more than they may see, and
 * text is a poor place to be casual about that -- the one piece of text this file does show, the
 * current place's own name, is exactly what the native pin's own label already shows.
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { mapPinsFromGallery } from './timelineModel';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/** The same height the native map takes, so a caller (T022) reserves the same space either way
 * -- compared with the native file's own constant by a test. */
export const YEAR_MAP_HEIGHT = 240;

/** The same shrunk height the native file's own `YEAR_MAP_HEIGHT_SMALL` takes -- see that file's
 * header for why: FR-019's shrink (while a memory is open) applies to the whole photo area,
 * including Map mode, not only the current photo/video tile. */
export const YEAR_MAP_HEIGHT_SMALL = 120;

/**
 * The Map side of the year page's photo area (FR-009), web sibling.
 *
 * @param {object} props
 * @param {Array<object>} props.gallery as the native file's.
 * @param {number} [props.currentIndex] as the native file's. Defaults to `0`.
 * @param {boolean} [props.small] as the native file's -- shrinks the frame to
 *   {@link YEAR_MAP_HEIGHT_SMALL}.
 */
export default function YearMap({ gallery, currentIndex = 0, small = false }) {
  const styles = useStyles();
  const { palette } = useLook();
  const pins = useMemo(() => mapPinsFromGallery(gallery), [gallery]);

  // "No places, no map" holds on web too, as it does for `MemoryRouteMap`/`PlaceMapPreview`.
  if (pins.length === 0) return null;

  const currentLocation = gallery?.[currentIndex]?.location;
  const hasCurrentLocation =
    !!currentLocation &&
    typeof currentLocation.lat === 'number' &&
    typeof currentLocation.lng === 'number';
  const currentName = hasCurrentLocation ? currentLocation.name : '';

  return (
    <View style={styles.container} testID="year-map">
      <View testID="year-map-frame" style={[styles.frame, small && styles.frameSmall]}>
        <Ionicons name="map-outline" size={40} color={palette.iconFaint} />
        <Text testID="year-map-unsupported" style={styles.unsupported}>
          The map is only available on iOS and Android.
        </Text>
        {!!currentName && (
          <Text testID="year-map-current-label" style={styles.currentLabel} numberOfLines={1}>
            {currentName}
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
    height: YEAR_MAP_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  frameSmall: {
    height: YEAR_MAP_HEIGHT_SMALL,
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
    color: p.textLabel,
    paddingHorizontal: 16,
  },
}));
