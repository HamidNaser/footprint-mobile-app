/**
 * MemoryRouteMap (013 T048) -- the "Where this happened" map under a saved memory.
 *
 * It arranges what `toNumberedPieces` (T046) decided and decides nothing of its own about
 * numbering or merging: one `NumberedPin` per group in number order, a dashed `Polyline`
 * through them once there are two groups, a heading, and a line counting the pieces with no
 * place (FR-022 to FR-026). The card above it draws the matching number badges from the same
 * function, which is what makes a pin and a badge agree (FR-023).
 *
 * Four decisions worth stating:
 *
 * 1. **It renders its own `MapView`** (research R10, round-3 M2), and `JournalMapView` is left
 *    untouched and unused by this feature. That component has no numbered marker, no slot for
 *    an ordered line, and a cluster press that only zooms -- and it asks for the user's
 *    location on mount (`:233-237`). **This map never asks.** It shows where a memory
 *    happened, which needs no permission, and asking for one to draw a saved place would be a
 *    prompt a viewer cannot make sense of.
 * 2. **It takes the entry, not the groups.** `toNumberedPieces` is pure and cheap, and giving
 *    this component the same two inputs the card gives it means a caller cannot hand the map
 *    groups that disagree with the badges on the pieces.
 * 3. **The subtitle counts the pieces on the map.** They are numbered 1…n with no gaps, so n
 *    is also the highest number a viewer can see on it, which makes the subtitle checkable
 *    against the map. The pieces with no place are counted on their own line (FR-026), so
 *    neither line counts a piece the other one counts.
 * 4. **A coordinate is passed through exactly as it arrived.** The server has already reduced
 *    every location to the precision this particular viewer may see
 *    (`JournalsController.cs:2565-2569`), so the only safe thing to draw is the value itself;
 *    the rounded key that decided the grouping is never drawn (FR-026).
 *
 * The map is **not pannable**, as `PlaceMapPreview` already is not: a one-finger drag inside a
 * scrolling list must keep scrolling the list, and this map sits in the middle of a Journal
 * card. It **does zoom**: a two-finger pinch, plus + and - buttons at the frame's top-right.
 * Pin presses are unaffected.
 */

import React, { memo, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform, TouchableOpacity } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import NumberedPin, { pinColour } from './NumberedPin';
import { toNumberedPieces, wholeMemoryPlace } from '../../utils/memoryPieces';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';
import { NIGHT_MAP_STYLE } from '../../theme/nightMapStyle';

/**
 * The height of the map itself. Exported because `JournalEntryCard` mounts this component only
 * while the card is visible in the list and shows a placeholder of the same height otherwise
 * (T050, research R10 *Lazy rendering*), and the two must not drift apart.
 */
export const MEMORY_ROUTE_MAP_HEIGHT = 180;

/**
 * The heights this component lays itself out with, so a card can reserve exactly the space it
 * takes (round-1 item 1).
 *
 * `JournalEntryCard` mounts this component only while the card is on screen and shows a
 * placeholder otherwise. The first version of that reserved `MEMORY_ROUTE_MAP_HEIGHT` alone --
 * the **frame**, not the slot -- which is 48 points short of the heading, and 26 more short
 * when the "without a place" line is there. With `itemVisiblePercentThreshold: 1` the swap
 * happens the instant a row stops being viewable, so a card above the viewport shrank by that
 * much with the scroll position unchanged, pulling everything below it up mid-scroll and
 * possibly flipping the row's viewability straight back.
 *
 * Every line therefore carries an **explicit `lineHeight`**: without one, a line's height is
 * whatever the platform's font metrics make it, which no constant can predict and no caller can
 * reserve. The numbers below are the arithmetic a card needs and the arithmetic Yoga does.
 */
const TITLE_LINE_HEIGHT = 20;
const SUBTITLE_GAP = 2;
const SUBTITLE_LINE_HEIGHT = 18;
const FRAME_GAP = 8;
const WITHOUT_PLACE_GAP = 8;
const WITHOUT_PLACE_LINE_HEIGHT = 18;

/** The gap above the whole slot. Outside the slot's own height, as a margin is. */
export const MEMORY_ROUTE_MAP_GAP = 12;

/**
 * The height of the whole slot -- heading, frame and, when there is one, the line counting the
 * pieces with no place. Excludes `MEMORY_ROUTE_MAP_GAP`, which a caller repeats as its own
 * margin rather than folding in.
 *
 * @param {{withoutPlace?: boolean, premium?: boolean}} [options] `withoutPlace` when the map will
 *   also show the "k pieces without a place" line (FR-026) -- the slot is taller then, so a
 *   placeholder has to be conditional on the same thing. 102 T019: `premium` when the map is
 *   given `premium`, which has no heading and no count, so the frame starts the slot.
 */
export function memoryRouteMapSlotHeight({ withoutPlace = false, premium = false } = {}) {
  return (
    (premium ? 0 : TITLE_LINE_HEIGHT + SUBTITLE_GAP + SUBTITLE_LINE_HEIGHT + FRAME_GAP) +
    MEMORY_ROUTE_MAP_HEIGHT +
    (withoutPlace ? WITHOUT_PLACE_GAP + WITHOUT_PLACE_LINE_HEIGHT : 0)
  );
}

/**
 * The smallest span the map opens on, in degrees -- about 440 m north to south. A memory that
 * happened in one spot has no span to fit, and a region of zero degrees is not a view of
 * anywhere; a route narrower than this is padded out to it for the same reason.
 */
const MIN_SPAN_DEGREES = 0.004;

/** How much wider than the route itself the opening view is, so no pin sits on the edge. */
const SPAN_PADDING = 1.8;

/** The app's primary blue, as `PlaceMapPreview` uses it. */

/** Dashed, in the same pattern as the journal map's trail (`JournalMapView.js:373`). */
const ROUTE_DASH_PATTERN = [5, 5];

/** How far the + and - buttons may take the view from the opening one, as a zoom (each press is x2 or /2). */
const HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };
const MIN_ZOOM = 1 / 8;
const MAX_ZOOM = 64;

/**
 * The region that shows every group, from the coordinates themselves rather than by calling
 * `fitToCoordinates` on a ref: the map takes no gestures, so the region is always the one that
 * fits the pins, and arithmetic needs no map instance and no `onMapReady`. (Pinch and the
 * buttons then move the view away from it; the opening region is only where it starts.)
 */
function regionFor(groups) {
  const lats = groups.map((group) => group.lat);
  const lngs = groups.map((group) => group.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * SPAN_PADDING, MIN_SPAN_DEGREES),
    longitudeDelta: Math.max((maxLng - minLng) * SPAN_PADDING, MIN_SPAN_DEGREES),
  };
}

/** "1 piece", "4 pieces" -- a count a person reads, rather than "1 pieces". */
const pieceCount = (count) => `${count} ${count === 1 ? 'piece' : 'pieces'}`;

/**
 * @param {object} props
 * @param {object} props.entry The saved memory, as the card has it: `{ contentBlocks }`.
 * @param {string|null} [props.serverUpdatedAt] The server's record of the memory's last save,
 *   which the ordering rule needs. Absent means the device does not have it yet, and then no
 *   capture time is treated as impossible (FR-029).
 * @param {(numbers: number[]) => void} [props.onPinPress] Given every number the pressed pin
 *   holds. The card highlights them all and brings the first into view (FR-025).
 * @param {boolean} [props.premium] 102 T019 (FR-016): the New Journal's map -- no heading and no
 *   piece count, premium pins. Absent, today's map exactly.
 * @param {{photo?: string, text?: string, audio?: string, video?: string}} [props.kindColours]
 *   102 T019: the New look's kind colours, which the card's number markers wear too, so a single
 *   pin and its piece's marker match. A kind it lacks takes today's pin colour.
 * @param {boolean} [props.dark] 102 T019: the app is in Dark -- iOS draws its dark map, Android's
 *   Google map takes the night style.
 * @param {'right'|'left'} [props.zoomSide] 103 T013 (FR-015): which top corner the + and - buttons
 *   sit in. `'right'` (default) is today's; New screens pass `'left'`. Size and behaviour never change.
 */
function MemoryRouteMap({ entry, serverUpdatedAt, onPinPress, premium, kindColours, dark, zoomSide = 'right' }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { groups, withoutPlaceCount } = useMemo(
    () => toNumberedPieces(entry, serverUpdatedAt),
    [entry, serverUpdatedAt],
  );

  // `region`, not `initialRegion`: `initialRegion` applies once, at mount, and a refetched entry
  // whose places changed re-renders this card without unmounting it, so the opening view has to
  // be able to follow the pins to where they now are.
  //
  // The opening region is memoised on its VALUES, not on `groups` (a new array whenever the entry
  // object is refetched): a refetch with the same places must not reset a viewer's zoom.
  const whole = useMemo(() => wholeMemoryPlace(entry), [entry]);
  const places = whole ? [whole] : groups;
  const fitted = places.length === 0 ? null : regionFor(places);
  const openingKey = fitted
    ? `${fitted.latitude}|${fitted.longitude}|${fitted.latitudeDelta}|${fitted.longitudeDelta}`
    : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const opening = useMemo(() => fitted, [openingKey]);

  // FR-022: a memory with no places shows no map at all (below).
  //
  // `viewRegion` is what the map is told to show. `currentRef` is what it is actually showing,
  // reported by `onRegionChangeComplete` after a pinch or a button, so the buttons act from the
  // on-screen view rather than from the opening one. Reset when the opening region changes (a
  // different memory) -- adjusting state during render, as React documents for this case.
  const [viewRegion, setViewRegion] = useState(opening);
  const [viewBase, setViewBase] = useState(opening);
  const currentRef = useRef(opening);
  if (viewBase !== opening) {
    setViewBase(opening);
    setViewRegion(opening);
    currentRef.current = opening;
  }

  // The state object is only replaced by a button press or a reset, so an ordinary re-render
  // hands the map the same object and a pinch is not undone.
  const zoomBy = (factor) => {
    const shown = currentRef.current || opening;
    if (!opening || !shown) return;
    const clamp = (delta, base) => Math.min(base / MIN_ZOOM, Math.max(base / MAX_ZOOM, delta / factor));
    const next = {
      ...shown,
      latitudeDelta: clamp(shown.latitudeDelta, opening.latitudeDelta),
      longitudeDelta: clamp(shown.longitudeDelta, opening.longitudeDelta),
    };
    currentRef.current = next;
    setViewRegion(next);
  };

  if (places.length === 0) return null;

  // 102 T019 (research R9): the dark map. iOS draws its own; Android's Google map is given the
  // night style as data. Only with `dark`; otherwise the map's own style, as today.
  const darkMapProps =
    Platform.OS === 'android' ? { customMapStyle: NIGHT_MAP_STYLE } : { userInterfaceStyle: 'dark' };
  // 102 T020 follow-up: out of Dark the premium map follows the app's look, not the phone's (an
  // iPhone in dark mode would otherwise draw a dark map on a light card). Classic is left alone.
  const mapStyleProps = dark ? darkMapProps : premium ? { userInterfaceStyle: 'light' } : null;

  const placedCount = groups.reduce((total, group) => total + group.numbers.length, 0);
  const route = groups.map((group) => ({ latitude: group.lat, longitude: group.lng }));

  return (
    <View testID="memory-route-map" style={styles.container}>
      {!premium && (
        <Text testID="memory-route-map-title" style={styles.title}>
          Where this happened
        </Text>
      )}
      {!premium && (
        <Text testID="memory-route-map-subtitle" style={styles.subtitle}>
          {whole ? whole.name || 'Place of this memory' : pieceCount(placedCount)}
        </Text>
      )}

      <View testID="memory-route-map-frame" style={premium ? [styles.frame, styles.frameFirst] : styles.frame}>
        <MapView
          {...mapStyleProps}
          style={StyleSheet.absoluteFill}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          region={viewRegion}
          onRegionChangeComplete={(r) => {
            currentRef.current = r;
          }}
          showsUserLocation={false}
          showsMyLocationButton={false}
          scrollEnabled={false}
          zoomEnabled
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
        >
          {/* FR-024: a line joins two or more places, and is never drawn to a single pin. */}
          {route.length > 1 && (
            <Polyline
              coordinates={route}
              strokeColor={palette.primary}
              strokeWidth={2}
              lineDashPattern={ROUTE_DASH_PATTERN}
            />
          )}

          {/* One plain pin: no piece is at this place, so it carries no number. */}
          {whole && <Marker coordinate={{ latitude: whole.lat, longitude: whole.lng }} />}

          {groups.map((group) => (
            <NumberedPin
              key={group.key}
              numbers={group.numbers}
              kind={group.kind}
              lat={group.lat}
              lng={group.lng}
              onPress={onPinPress}
              {...(premium
                ? { variant: 'premium', colour: kindColours?.[group.kind] || pinColour(group.kind) }
                : null)}
            />
          ))}
        </MapView>

        <View style={zoomSide === 'left' ? styles.zoomButtonsLeft : styles.zoomButtons}>
          <TouchableOpacity
            testID="memory-route-map-zoom-in"
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
            hitSlop={HIT_SLOP}
            style={styles.zoomButton}
            onPress={() => zoomBy(2)}
          >
            <Text style={styles.zoomButtonText}>+</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="memory-route-map-zoom-out"
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
            hitSlop={HIT_SLOP}
            style={[styles.zoomButton, styles.zoomButtonGap]}
            onPress={() => zoomBy(0.5)}
          >
            <Text style={styles.zoomButtonText}>{'−'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {!whole && withoutPlaceCount > 0 && (
        <Text testID="memory-route-map-without-place" style={styles.withoutPlace}>
          {`${pieceCount(withoutPlaceCount)} without a place`}
        </Text>
      )}
    </View>
  );
}

export default memo(MemoryRouteMap);

const useStyles = makeStyles((p) => ({
  container: {
    marginTop: MEMORY_ROUTE_MAP_GAP,
  },
  title: {
    fontSize: 15,
    lineHeight: TITLE_LINE_HEIGHT,
    fontWeight: '600',
    color: p.textLabel,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: SUBTITLE_LINE_HEIGHT,
    color: p.textMuted,
    marginTop: SUBTITLE_GAP,
  },
  frame: {
    height: MEMORY_ROUTE_MAP_HEIGHT,
    marginTop: FRAME_GAP,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.primaryTint,
  },
  // 102 T019: with no heading above it the frame starts the slot.
  frameFirst: {
    marginTop: 0,
  },
  zoomButtons: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  // 103 T013: the New screens' side -- the top-left corner instead of the top-right.
  zoomButtonsLeft: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  zoomButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.mapGlass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomButtonGap: {
    marginTop: 8,
  },
  zoomButtonText: {
    fontSize: 22,
    lineHeight: 24,
    color: p.textLabel,
  },
  withoutPlace: {
    fontSize: 13,
    lineHeight: WITHOUT_PLACE_LINE_HEIGHT,
    color: p.textMuted,
    marginTop: WITHOUT_PLACE_GAP,
  },
}));
