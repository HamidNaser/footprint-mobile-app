/**
 * 033 T021: `YearMap` -- the Map side of the year page's Photos|Map choice (FR-007), native.
 *
 * <p>
 * FR-009 (binding): "The map MUST show one pin per place among the current photos and mark the
 * current photo's own place, or its memory's place when the photo has none, no more precisely
 * than the author lets this viewer see it."
 * </p>
 *
 * <p>
 * This component draws exactly that and nothing it was not asked for. It takes the same
 * "current photos" gallery `YearMedia` (T008) already builds -- one array, each item already
 * carrying its own resolved `location` (the item's own place, or its memory's when the item has
 * none -- `galleryItemsFromMoments`, T003, has already done that fallback, so this file does not
 * repeat it) -- and the index of whichever one is current within it. One pin per distinct
 * coordinate comes straight from `mapPinsFromGallery` (T003): this file derives nothing of its
 * own about merging or precision, and draws every coordinate exactly as it arrived (never a
 * rounded or re-geocoded point), which is what keeps it from ever showing a viewer a place more
 * precisely than the server already decided they may see.
 * </p>
 *
 * <p>
 * <b>Centred on the current photo's place, without changing zoom when the current photo
 * changes.</b> The zoom -- the region's `latitudeDelta`/`longitudeDelta` -- is fitted once to
 * the whole set of pins among the current photos and is memoised on that set's own identity
 * (every pin's key, sorted), so stepping through the strip, which changes only which photo is
 * current, recomputes the region's centre but reuses the very same zoom. Only a different
 * gallery -- a different focus, or a different year -- changes the zoom.
 * </p>
 *
 * <p>
 * <b>Judgment call: the map is not pannable or pinchable.</b> Neither FR-009 nor this task's
 * brief asks for gesture controls, and `PlaceMapPreview` already establishes the pattern for a
 * small, non-interactive overview map in this app. Keeping it non-interactive also keeps the
 * "centred without changing zoom" rule simple: there is no user-held zoom to disturb and no
 * `onRegionChangeComplete` bookkeeping like `MemoryRouteMap`'s needed for its own pinch/zoom
 * buttons. A later task is free to add gestures if the design calls for them.
 * </p>
 *
 * <p>
 * <b>Judgment call: the prop shape, for T022 to adapt to.</b> `YearMedia` already holds exactly
 * this pair of values internally -- its own `gallery` (via `galleryItemsFromMoments`) and its
 * own `currentIndex` state -- but keeps both private today. T022, which wires the Photos|Map
 * toggle into `YearMedia.js`, will need to lift one or the other out so both components can
 * share it: either hoist `gallery`/`index` up to the parent and pass `YearMedia` its gallery
 * instead of letting it build its own, or have `YearMedia` call an `onCurrentChange`-style prop
 * so a sibling `YearMap` can keep its own mirrored `currentIndex`. Either shape is compatible
 * with the props below; this file does not need to know which T022 picks.
 * </p>
 *
 * <p>
 * <b>No pins at all draws nothing</b> -- not a heading over an empty map -- the same "nothing to
 * show, show nothing" rule `MemoryRouteMap` and `PlaceMapPreview` already follow for a memory
 * with no places.
 * </p>
 */

import React, { useMemo } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { mapPinsFromGallery } from './timelineModel';
import YearMapPin from './YearMapPin';
import { makeStyles } from '../../theme/makeStyles';

/** The frame's own height -- `YEAR_MAP_HEIGHT` on both platform files, compared by a test, so a
 * caller (T022) reserves the same space for either. No spec gives a pixel figure for this; it is
 * chosen to roughly match `YearMedia`'s own current-photo height (`CURRENT_HEIGHT`, 240). */
export const YEAR_MAP_HEIGHT = 240;

/** Half of {@link YEAR_MAP_HEIGHT} -- the fix for the review finding on T022: FR-019's "the photo
 * area" is FR-007's whole area (current item, strip, and the Photos|Map toggle), not narrowly
 * "the current photo/video", so Map mode has to shrink while a memory is open exactly as the
 * photo tile already does (`YearMedia`'s own `CURRENT_HEIGHT_SMALL`, also a half). */
export const YEAR_MAP_HEIGHT_SMALL = 120;

/** The smallest span the map opens on, in degrees -- about 440 m north to south, the same figure
 * `MemoryRouteMap` opens a single pin on. A single place has no span to fit, and a region of zero
 * degrees is not a view of anywhere. */
const MIN_SPAN_DEGREES = 0.004;

/** How much wider than the pins themselves the opening view is, so no pin sits on the edge --
 * the same padding `MemoryRouteMap` uses. */
const SPAN_PADDING = 1.8;

/** The region's zoom -- `latitudeDelta`/`longitudeDelta` -- fitted to every pin among the
 * current photos. Arithmetic only, like `MemoryRouteMap`'s own `regionFor`: this map takes no
 * gestures, so there is no on-screen view to read back from a ref. */
function deltaFor(pins) {
  const lats = pins.map((pin) => pin.lat);
  const lngs = pins.map((pin) => pin.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  return {
    latitudeDelta: Math.max((maxLat - minLat) * SPAN_PADDING, MIN_SPAN_DEGREES),
    longitudeDelta: Math.max((maxLng - minLng) * SPAN_PADDING, MIN_SPAN_DEGREES),
  };
}

/** A stable identity for a set of pins, so the zoom is recomputed exactly when the set of places
 * actually changes, never merely because the current photo moved within it. */
function pinsKeyOf(pins) {
  return pins
    .map((pin) => pin.key)
    .sort()
    .join('|');
}

/**
 * The Map side of the year page's photo area (FR-009).
 *
 * @param {object} props
 * @param {Array<object>} props.gallery the current photos, exactly as `YearMedia` builds them
 *   (`galleryItemsFromMoments`, T003) -- each item's own `location`, already resolved to its
 *   memory's place when the item has none of its own.
 * @param {number} [props.currentIndex] the index, within `gallery`, of whichever photo is
 *   current -- `YearMedia`'s own `currentIndex`/strip position. Defaults to `0`.
 * @param {boolean} [props.small] shrinks the map to {@link YEAR_MAP_HEIGHT_SMALL} -- `YearMedia`
 *   sets this while a memory is open (FR-019), the same `focus.small` that shrinks the photo tile.
 * @returns {React.ReactElement|null} `null` when nothing in `gallery` has a place to plot.
 */
export default function YearMap({ gallery, currentIndex = 0, small = false }) {
  const styles = useStyles();
  const pins = useMemo(() => mapPinsFromGallery(gallery), [gallery]);
  const pinsKey = pinsKeyOf(pins);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const delta = useMemo(() => (pins.length === 0 ? null : deltaFor(pins)), [pinsKey]);

  if (pins.length === 0 || !delta) return null;

  const currentLocation = gallery?.[currentIndex]?.location;
  const hasCurrentLocation =
    !!currentLocation &&
    typeof currentLocation.lat === 'number' &&
    typeof currentLocation.lng === 'number';
  const currentKey = hasCurrentLocation ? `${currentLocation.lat},${currentLocation.lng}` : null;

  // FR-009: centred on the current photo's own place. A current photo with no place at all
  // (neither its own nor its memory's -- `galleryItemsFromMoments` already tried both) has
  // nothing to centre on, so the view falls back to the first pin rather than jumping nowhere.
  const center = hasCurrentLocation
    ? { latitude: currentLocation.lat, longitude: currentLocation.lng }
    : { latitude: pins[0].lat, longitude: pins[0].lng };

  const region = { ...center, ...delta };

  return (
    <View style={[styles.container, small && styles.containerSmall]} testID="year-map">
      <MapView
        testID="year-map-view"
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        region={region}
        showsUserLocation={false}
        showsMyLocationButton={false}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {pins.map((pin) => {
          const isCurrent = pin.key === currentKey;
          return (
            <Marker
              key={pin.key}
              testID={isCurrent ? 'year-map-pin-current' : 'year-map-pin'}
              coordinate={{ latitude: pin.lat, longitude: pin.lng }}
              anchor={{ x: 0.5, y: 1 }}
            >
              <YearMapPin name={pin.name} current={isCurrent} />
            </Marker>
          );
        })}
      </MapView>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    width: '100%',
    height: YEAR_MAP_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.primaryTint,
  },
  containerSmall: {
    height: YEAR_MAP_HEIGHT_SMALL,
  },
}));
