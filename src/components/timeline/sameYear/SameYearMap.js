/**
 * 036 T029: `SameYearMap` -- the Map side of Same year's Photos | Map choice (FR-012), native.
 *
 * <p>
 * FR-012 (binding): "Map MUST take the large photo's place and show one map of the chosen
 * people's places for the shown period. It MUST say whose each place is, keep every person
 * visible where places coincide, show a roughly known place as an area, and show no hidden place.
 * Tapping a face MUST make that person's photo from there the shown one. With no places there
 * MUST be no map to choose."
 * </p>
 *
 * <h3>It decides nothing about which places there are</h3>
 * <p>
 * Every one of those rules about <i>which</i> entries exist is already T028's, in
 * {@link mapPlaces}: one entry per shown person per place, in column order; the real coordinate
 * untouched; a hidden place (a name with no point) absent; `shape` saying whether the viewer may
 * see the point exactly; `offset` saying how far sideways to draw a face where people coincide;
 * `item`/`mediaKey` naming that person's photo from there and `mediaKeys` naming every one of
 * them. This file turns each entry into a face, a name, a circle and a tap, and derives nothing
 * of its own about places -- exactly as `tl/YearMap.js` (033 T021) leaves `mapPinsFromGallery`
 * to say what a pin is.
 * </p>
 *
 * <h3>What it is given, and the one prop that must not be got wrong</h3>
 * <p>
 * <b>`shown` is `shownColumns`' answer -- the <i>collapsed</i> set</b>, never T027's
 * `chosenColumns`. FR-017 settles it in as many words: while one person is shown alone "the other
 * rows MUST be dimmed and <b>the map limited to that person</b>". The photo rows are the one part
 * of the page drawn from the uncollapsed set, because a dimmed row is still a drawn row; the map
 * has nothing to dim. `SameYearPhotos.js` passes `shownList`, and `mapPlaces` iterates `shown` and
 * reads `media` by column, so handing it the page's row-wide `media` cannot leak a dimmed person's
 * place onto the map.
 * </p>
 *
 * <h3>Judgment calls</h3>
 * <ul>
 *   <li><b>The sideways shift moves the marker itself, not its contents.</b> T028's review parked
 *   a note suggesting a transform instead of `centerOffset`, because `MapMarker.tsx` says that
 *   prop is Apple-Maps-only ("@platform Android: Not supported"). Built that way and read back, a
 *   transform is <i>worse</i>, and the reason is the half of the requirement that is not about
 *   seeing: a transform (or padding) moves the face <b>within</b> a marker view that stays
 *   centred on the place, so two people at one place get two views with the <i>very same frame</i>
 *   -- the upper one covers the lower one completely, and one of the two faces cannot be tapped at
 *   all. FR-012 asks for both ("keep every person visible where places coincide" <i>and</i>
 *   "Tapping a face MUST make that person's photo from there the shown one"), which is exactly
 *   T028's own reason for one marker per person: "a marker on iPhone is a single touch target".
 *   So the shift is `centerOffset`, which moves the view and its touch target together, and
 *   `anchor` beside it, which is how the same move is said to Google Maps on Android. `anchor` is
 *   a fraction of the marker's own width, so the content has a <b>fixed width</b> below rather
 *   than one that varies with the place name's length; it is clamped to the view, so an offset
 *   wider than the marker separates fully on Apple Maps and as far as it can on Google Maps.</li>
 *   <li><b>The place name is drawn once per place, not once per face</b> -- which is what the
 *   approved prototype draws (one `span.pl` under each `.pin`, however many faces are in it), and
 *   it is also what keeps the faces tappable: a name is far wider than a face, so a marker
 *   carrying one spans the whole group and would sit over its neighbours. It goes on the most
 *   centred face of the group, and that marker is given the lowest `zIndex`, so the narrow
 *   face-only markers stay above it and every face keeps a region of its own. Nothing is lost for
 *   a reader who cannot see the map: <i>every</i> marker still says its own place in its
 *   accessibility label, which is where SC-001's "a reader can say whose it is" is actually
 *   answered for them.</li>
 *   <li><b>A rough place is a circle drawn on the screen, not a `Circle` on the map.</b> A map
 *   `Circle` takes a radius in metres, and `LifelineLocationResponse` carries no precision --
 *   the server coarsens the point and keeps the grid size to itself (T028's own reasoning). A
 *   radius in metres would therefore be a number this app invented about somebody's privacy, and
 *   drawn to scale it would also claim the person was <i>somewhere within</i> it, which is more
 *   than "roughly here" says. The circle here is a fixed dashed ring round the face: it says
 *   "about here" without claiming how far.</li>
 *   <li><b>`initialRegion`, not `region`.</b> Research R10 asks that "the map can be moved and
 *   zoomed, so faces close together can be pulled apart", and a controlled `region` snaps the map
 *   back on the next render -- including the render caused by tapping a face. The opening view is
 *   fitted to every place once; it is read again only when the set of places itself changes,
 *   which is what the `key` below forces. This is the one place this file knowingly differs from
 *   `YearMap.js`, which takes no gestures and so can hold its region.</li>
 *   <li><b>Faces are drawn only once their pictures are in.</b> A custom marker is rasterised by
 *   the map, and an `Image` that resolves after that moment can leave a marker showing an empty
 *   box on a map that will not redraw it. So each distinct face picture is loaded once, off the
 *   map, and the markers are drawn when every one of them has <i>settled</i> -- loaded or failed.
 *   Failing counts, deliberately: `Avatar` falls back to initials, and a picture that will never
 *   arrive must not leave the map permanently empty. Somebody with no picture at all is nothing
 *   to wait for.</li>
 *   <li><b>Nothing listening means nothing happens</b>, as everywhere else in this feature: a
 *   tapped face with no `onSelectPhoto` is a no-op rather than a crash.</li>
 * </ul>
 */

import React, { useCallback, useMemo, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

import Avatar from '../../Avatar';
import { SameYearMapShape, mapPlaces } from './sameYearModel';
import {
  TIMELINE_MAP_APPROXIMATE_AREA_TEXT,
  timelineMapApproximateAreaText,
} from '../timelineWording';

/** A stable empty map, so the first render's state is the same object every time. */
const EMPTY_SETTLED = Object.freeze({});

/** The frame's own height when a caller gives none -- the prototype's own map height. A caller
 * laying the map out in the large photo's place (FR-012) passes that height instead, so the two
 * take exactly the same room. The web sibling carries the same constant, compared by a test. */
export const SAME_YEAR_MAP_HEIGHT = 190;

/** The smallest span the map opens on, in degrees -- about 440 m north to south, the figure
 * `YearMap.js` and `MemoryRouteMap` both open a single place on. */
const MIN_SPAN_DEGREES = 0.004;

/** How much wider than the places themselves the opening view is, so no face sits on the edge --
 * `YearMap.js`'s own padding. */
const SPAN_PADDING = 1.8;

const FACE_SIZE = 30;
/** The face and the ring of white round it -- the marker's own width when it carries no name. */
const FACE_BOX = FACE_SIZE + 4;
/** The dashed ring round a rough place, wide enough to hold the face with room to spare. */
const AREA_SIZE = 54;
/** A marker that also carries its place's name is as wide as the name is allowed to be. Fixed,
 * not measured: `anchor` is a fraction of the marker's own width, so a width that varied with the
 * place name's length would make the sideways shift vary with it too. */
const NAME_WIDTH = 92;

/**
 * How wide one marker is -- known before it is drawn, because {@link anchorFor} needs it.
 *
 * @param {object} place one of {@link mapPlaces}' entries
 * @param {boolean} withName whether this is the one marker of its place that carries the name
 */
function markerWidthOf(place, withName) {
  // A rough place carries words of its own -- whose area it is -- on *every* one of its faces,
  // so it is as wide as a named marker whether or not it is the one carrying the place name.
  if (withName || place.shape === SameYearMapShape.AREA) return NAME_WIDTH;
  return FACE_BOX;
}

/**
 * The same sideways shift as `centerOffset`, said the way Google Maps takes it: the point of the
 * marker that sits on the coordinate, as a fraction of its own size. Moving the marker right by
 * `x` means anchoring it `x` further left within itself, so the fraction goes down as the offset
 * goes up.
 *
 * <p>
 * Clamped to the marker itself: Google Maps' own anchor is documented in the continuous space
 * [0, 1] x [0, 1], and a fraction outside it is not honoured. An offset wider than the marker --
 * three or more people at one place -- therefore separates fully on Apple Maps, which takes
 * `centerOffset` in points and has no such limit, and as far as its own width allows on Google
 * Maps. Both still draw every person, which is FR-012's requirement; only how far apart differs.
 * </p>
 */
function anchorFor(place, width) {
  const x = (place.offset?.x || 0) / width;
  return { x: Math.min(1, Math.max(0, 0.5 - x)), y: 0.5 };
}

const TEXT = '#FFFFFF';
const CURRENT = '#4361ee';
const AREA_LINE = '#5b8fd0';

/**
 * The region the map opens on: centred on the middle of every place, zoomed to hold them all.
 * Arithmetic only, as `YearMap.js`'s own `deltaFor` -- there is no on-screen view to read back
 * before the map is mounted.
 */
function openingRegion(places) {
  const lats = places.map((place) => place.lat);
  const lngs = places.map((place) => place.lng);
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

/** A stable identity for the set of places on the map, so the opening view is refitted exactly
 * when the places themselves change -- a picked month, or a different person -- and never merely
 * because the shown photo moved. */
function placesKeyOf(places) {
  return places.map((place) => place.placeKey).sort().join('|');
}

/** One entry's face, and -- on the one marker of its place that carries it -- the place name;
 * for a rough place, the ring and the words that say so. Pure presentation; `SameYearMap` keeps
 * the identity, the tap, the mark and the shift, exactly as `YearMap`/`YearMapPin` divide the
 * same work. */
function PlaceMarker({ place, current, withName, width }) {
  const name = place.person?.name || '';
  const area = place.shape === SameYearMapShape.AREA;

  return (
    <View style={[styles.marker, { width }]}>
      <View
        testID={area ? 'same-year-map-area' : undefined}
        style={[styles.faceWrap, area && styles.areaRing]}
      >
        <View
          testID={current ? 'same-year-map-face-current' : 'same-year-map-face'}
          style={[styles.face, current && styles.faceCurrent]}
        >
          <Avatar src={place.person?.avatar} name={name} size={FACE_SIZE} />
        </View>
      </View>

      {withName && !!place.name && (
        <Text testID="same-year-map-place" style={styles.placeName} numberOfLines={1}>
          {place.name}
        </Text>
      )}

      {area && (
        <Text testID="same-year-map-area-note" style={styles.areaNote} numberOfLines={1}>
          {timelineMapApproximateAreaText(name)}
        </Text>
      )}
    </View>
  );
}

/**
 * Same year's shared map (FR-012).
 *
 * @param {object} props
 * @param {Array<{column: number, person: object}>} [props.shown] `shownColumns`' own answer --
 *   <b>the collapsed set</b>, never `chosenColumns`' (FR-017; see this file's header).
 * @param {Object<number, Array<object>>} [props.media] `mediaByColumn`'s own answer for the shown
 *   period. The page's row-wide map is safe to pass: {@link mapPlaces} reads it by shown column.
 * @param {Array<object>|object} [props.byColumn] read only when `media` is not given.
 * @param {number|null} [props.month] likewise.
 * @param {(moment: object) => object|null} [props.authorOf] likewise.
 * @param {number|null} [props.currentColumn] whose photo is the large one -- the mark belongs to
 *   a person at a place, never to the place, so two people at one place mark only one face.
 * @param {string|null} [props.currentKey] the shown photo's own `sameYearMediaKey`.
 * @param {number} [props.height] the room the map takes, which a caller sets to the large photo's
 *   own height so that Map takes its place exactly (FR-012).
 * @param {(column: number, key: string) => void} [props.onSelectPhoto] T007's `selectPhoto`, as
 *   a tapped tile already reports it: "Tapping a face MUST make that person's photo from there
 *   the shown one."
 * @param {object} [props.style] merged onto the frame.
 * @returns {React.ReactElement|null} `null` when there is no place to plot -- the same "nothing
 *   to show, show nothing" rule `YearMap` keeps, and the state FR-012's last sentence means a
 *   caller never to offer at all.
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
  onSelectPhoto,
  style,
}) {
  const places = useMemo(
    () => mapPlaces({ shown, media, byColumn, month, authorOf }),
    [shown, media, byColumn, month, authorOf],
  );

  const placesKey = placesKeyOf(places);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const region = useMemo(
    () => (places.length === 0 ? null : openingRegion(places)),
    [placesKey],
  );

  /** Every distinct face picture on this map, in order -- the ones there is anything to wait for;
   * a person with none falls back to `Avatar`'s initials and needs no loading at all. */
  const faceUrls = useMemo(() => {
    const urls = [];
    for (const place of places) {
      const src = place.person?.avatar;
      if (typeof src === 'string' && src !== '' && !urls.includes(src)) urls.push(src);
    }
    return urls;
  }, [places]);

  const [settled, setSettled] = useState(EMPTY_SETTLED);
  const noteSettled = useCallback((url) => {
    setSettled((previous) => (previous[url] ? previous : { ...previous, [url]: true }));
  }, []);

  const facesReady = faceUrls.every((url) => settled[url] === true);

  /** Which one marker of each place carries that place's name -- the most centred face of the
   * group, so the name sits as near the real point as a marker of the group can put it. See this
   * file's judgment calls for why it is one marker and not all of them. */
  const namedKeys = useMemo(() => {
    const chosen = new Map();
    for (const place of places) {
      const middle = Math.floor((place.offsetCount - 1) / 2);
      if (place.offsetIndex === middle) chosen.set(place.placeKey, place.key);
    }
    return chosen;
  }, [places]);

  if (places.length === 0 || !region) return null;

  return (
    <View style={[styles.frame, { height }, style]} testID="same-year-map">
      <MapView
        // A different set of places is a different map: `initialRegion` is read once per mounted
        // view, so refitting it means mounting a new one. The key is the places themselves, never
        // the shown photo, so tapping a face never throws away the reader's own pan and zoom.
        key={placesKey}
        testID="same-year-map-view"
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={region}
        showsUserLocation={false}
        showsMyLocationButton={false}
        // Research R10: "The map can be moved and zoomed, so faces close together can be pulled
        // apart." The sideways shift keeps them tappable; the gestures are how a reader separates
        // what the shift alone cannot.
        scrollEnabled
        zoomEnabled
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
      >
        {facesReady && places.map((place) => {
          const current = place.column === currentColumn
            && currentKey !== null
            && place.mediaKeys.includes(currentKey);
          const withName = namedKeys.get(place.placeKey) === place.key;
          const width = markerWidthOf(place, withName);

          return (
            <Marker
              key={place.key}
              testID={`same-year-map-marker-${place.key}`}
              coordinate={{ latitude: place.lat, longitude: place.lng }}
              // The shift, said twice because the two map engines take it differently -- see this
              // file's judgment calls. Neither touches the coordinate above: no face is ever drawn
              // at a point the data does not claim.
              centerOffset={place.offset}
              anchor={anchorFor(place, width)}
              // The one marker carrying a place name is far wider than a face, so it is kept
              // under its neighbours; the marked face is kept above everything, since it is the
              // one a reader is most likely to be reaching for.
              zIndex={current ? 3 : (withName ? 1 : 2)}
              onPress={() => onSelectPhoto?.(place.column, place.mediaKey)}
              accessibilityRole="button"
              // SC-001: "a reader can say whose it is without tapping" -- which a face cannot do
              // for a screen reader, so the name is said here, with the place and, for a rough
              // one, that it is only an area.
              accessibilityLabel={[
                place.person?.name,
                place.name,
                place.shape === SameYearMapShape.AREA
                  ? TIMELINE_MAP_APPROXIMATE_AREA_TEXT
                  : '',
              ].filter(Boolean).join(' · ')}
              accessibilityState={{ selected: current }}
            >
              <PlaceMarker
                place={place}
                current={current}
                withName={withName}
                width={width}
              />
            </Marker>
          );
        })}
      </MapView>

      {/* Off the map, and effectively invisible: this is the wait, not a picture anybody sees.
          See "Faces are drawn only once their pictures are in" in this file's judgment calls. */}
      {faceUrls.map((url) => (
        <Image
          key={url}
          testID={`same-year-map-preload-${url}`}
          source={{ uri: url }}
          style={styles.preload}
          onLoad={() => noteSettled(url)}
          onError={() => noteSettled(url)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#142a40',
  },
  marker: {
    alignItems: 'center',
  },
  faceWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  areaRing: {
    width: AREA_SIZE,
    height: AREA_SIZE,
    borderRadius: AREA_SIZE / 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: AREA_LINE,
  },
  face: {
    borderRadius: FACE_SIZE / 2,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
  },
  // US5-2: "that place is marked". The same blue this app already means "this one, specifically"
  // by -- `YearMapPin`'s own current colour.
  faceCurrent: {
    borderColor: CURRENT,
    borderWidth: 3,
  },
  placeName: {
    marginTop: 3,
    maxWidth: NAME_WIDTH,
    color: TEXT,
    fontSize: 10,
    fontWeight: '700',
    overflow: 'hidden',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  areaNote: {
    marginTop: 2,
    maxWidth: NAME_WIDTH,
    color: AREA_LINE,
    fontSize: 10,
    fontWeight: '600',
  },
  preload: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
});
