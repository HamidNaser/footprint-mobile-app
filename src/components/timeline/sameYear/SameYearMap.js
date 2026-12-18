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
 *   So the shift moves the marker: `centerOffset` on Apple Maps, `anchor` on Google Maps. How wide
 *   each marker is and how far apart they sit are then <b>one</b> calculation and not two --
 *   {@link faceLayout}, and the width/step rule it keeps.</li>
 *   <li><b>A label is not a touch target.</b> The place name, and the "about here" of a rough
 *   place, are drawn by a <b>marker of their own</b>, below the faces, with no `onPress` and the
 *   lowest `zIndex` of anything at that place. They used to be drawn inside one of the faces' own
 *   markers, and that is what made a face untappable twice over: a label is nearly three times
 *   wider than a face, so the marker carrying it spanned its whole group, and the group's
 *   <i>touch</i> geometry was being set by the longest word in it. Taking the labels out leaves
 *   every touch target the size of the thing a reader is actually aiming at. The place name is
 *   still drawn once per place -- which is what the approved prototype draws, one `span.pl` under
 *   each `.pin` however many faces are in it -- and the rough-place note once per person inside
 *   that same label, so two people sharing a rough place no longer print two notes over each
 *   other. Nothing is lost for a reader who cannot see the map: <i>every</i> face marker still
 *   says its own place in its accessibility label, which is where SC-001's "a reader can say
 *   whose it is" is actually answered for them, and the label marker is hidden from a screen
 *   reader so that it cannot say any of it twice.</li>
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
import { SAME_YEAR_MAP_OFFSET_STEP, SameYearMapShape, mapPlaces } from './sameYearModel';
import {
  TIMELINE_MAP_APPROXIMATE_AREA_TEXT,
  timelineMapApproximateAreaText,
  timelineShortName,
} from '../timelineWording';
import { makeStyles } from '../../../theme/makeStyles';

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
/** The face and the ring of white round it -- how wide and tall one face marker's own content is
 * at a place the viewer may see exactly. */
const FACE_BOX = FACE_SIZE + 4;
/** The dashed ring round a rough place, wide enough to hold the face with room to spare -- and so
 * how wide and tall one face marker's content is at such a place. */
const AREA_SIZE = 54;
/** How wide a place's label is allowed to be. Fixed, not measured, for the same reason the
 * heights below are: this file works out where every marker sits before any of them is drawn. */
const NAME_WIDTH = 92;
/** One line of that label, and the gap between the label and the faces above it. Fixed heights,
 * so the label's own box is arithmetic rather than whatever the font metrics turn out to be. */
const LABEL_LINE = 16;
const LABEL_GAP = 3;

/** `zIndex`: a label sits under every face, and a face's own place in the order is worked out by
 * {@link faceLayout} -- see the width/step rule there for why it is never the reader's choice. */
const LABEL_Z = 1;
const FACE_Z = 2;

/**
 * How wide and tall one face marker's own content is: the face and its white ring, or -- at a
 * place the viewer may see only roughly -- the dashed ring round it. Square, and the <b>same for
 * every person at one place</b>, since the shape belongs to the place and not to the person.
 */
function faceContentOf(place) {
  return place?.shape === SameYearMapShape.AREA ? AREA_SIZE : FACE_BOX;
}

/**
 * <b>The width/step rule.</b> How far apart two neighbouring faces of one place sit, in points:
 * never less than one face is wide.
 *
 * <p>
 * T028 fixes <i>which</i> place in the row each person takes ({@link mapPlaces}' `offsetIndex` of
 * `offsetCount`, symmetric about the real coordinate) and leaves the step itself to this file in
 * as many words: "T029 is the file that knows how wide a face actually is, so it may want a
 * different one". It wants a different one, and the reason is the whole of this round's fix:
 * <b>a step narrower than the thing being stepped puts one face inside another's touch
 * frame.</b> With the step at least a face wide, a group's faces cannot overlap at all, and from
 * that one inequality both platforms' hit-testing comes out right -- see {@link faceLayout}.
 * </p>
 */
function stepOf(place) {
  return Math.max(SAME_YEAR_MAP_OFFSET_STEP, faceContentOf(place));
}

/**
 * Where the centre of this person's face sits, sideways from the real coordinate, in points.
 * T028's own symmetric arithmetic, at this file's own step -- scaled rather than restated, so
 * there is still exactly one place that decides who stands where in the row.
 */
function faceOffsetXOf(place) {
  const given = place?.offset?.x || 0;
  // Divided back into steps *first*, and only then multiplied: the model's own offsets are whole
  // halves of its step, so `given / step` is exact, where scaling by a ratio of two whole numbers
  // is not -- and a face half a thousandth of a point off its box would make the frame arithmetic
  // below true only to within a rounding error.
  return (given / SAME_YEAR_MAP_OFFSET_STEP) * stepOf(place);
}

/**
 * One axis of one marker's box: where the view's own edges fall, where the coordinate sits inside
 * it, and how much empty room is left on each side of the content.
 *
 * <p>
 * `reach` is the whole difference between the two map engines. Google Maps places a marker by
 * `anchor` -- "the continuous space [0, 1] x [0, 1]" of the marker's own image -- so <b>the
 * coordinate must lie within the view</b>, and a view whose content sits away from the
 * coordinate has to stretch back to it with empty space. Apple Maps places it by `centerOffset`,
 * in points, with no such limit, so its box is exactly its content.
 * </p>
 */
function spanOf(centre, size, reach) {
  const from = centre - size / 2;
  const to = centre + size / 2;
  const lo = reach ? Math.min(0, from) : from;
  const hi = reach ? Math.max(0, to) : to;
  const span = hi - lo;

  return {
    lo,
    hi,
    span,
    before: from - lo,
    after: hi - to,
    anchor: span === 0 ? 0.5 : -lo / span,
    offset: (lo + hi) / 2,
  };
}

/**
 * <b>One person's face at one place: the view's size, where it is pinned, and where it stands in
 * the touch order.</b> Widths and steps worked out together, which is the rule this round of the
 * review asked for -- "for any group of N people sharing a place, compute marker widths and
 * offset steps together so that no two markers' frames can overlap in a way that puts one face
 * entirely inside another's frame".
 *
 * <p>
 * <b>The two platforms fail differently, so they are given different boxes.</b> A marker's touch
 * frame is its whole view, transparent room included, and which marker a tap reaches is decided
 * by `zIndex` on Google Maps and by nothing this file can set on Apple Maps -- UIKit hit-tests an
 * annotation view by the order its subviews happen to be in. So:
 * </p>
 * <ul>
 *   <li><b>Apple Maps (`reach: false`)</b> gets boxes exactly the size of their content. With the
 *   step at least a face wide, two neighbouring boxes cannot overlap <i>at all</i> -- and when no
 *   two frames overlap, an order this file cannot set cannot matter.</li>
 *   <li><b>Google Maps (`reach: true`)</b> cannot have that: every box must stretch back to the
 *   coordinate, so every marker of a place overlaps the empty room of the ones further out.
 *   `zIndex` is honoured there, so the order is set to the only one that works -- <b>the nearer a
 *   face is to the real point, the higher it sits.</b> A box only ever reaches <i>inward</i>, so
 *   the marker whose empty room covers its neighbour is always the outer one, and must be the
 *   lower one. With the step at least a face wide, the outermost higher box stops exactly where
 *   the next face's content begins, so <b>every face is tappable over the whole of itself</b>.</li>
 * </ul>
 *
 * <p>
 * What this replaces: the first build drew the place name inside the most centred face's marker
 * and put that marker <i>lowest</i>, which is backwards in both directions. The named marker was
 * 92 points wide where its neighbours were 34, so at three people its face ended up inside the
 * union of its two higher neighbours' frames and could not be tapped at all; and at a rough place
 * every marker was 92 wide against a 28-point step, which put the first person's face wholly
 * inside the second's frame. Both were the same defect -- a frame set by a label rather than by
 * the thing being touched, and an order set by what a marker contains rather than by where it is.
 * </p>
 *
 * @param {object} place one of {@link mapPlaces}' entries
 * @param {boolean} reach whether the box must stretch to the coordinate (Google Maps; see
 *   {@link spanOf})
 */
export function faceLayout(place, reach) {
  const content = faceContentOf(place);
  const x = faceOffsetXOf(place);
  const across = spanOf(x, content, reach);
  // The face is centred on the real point vertically, so its own box already holds the
  // coordinate: nothing to reach back to, on either engine.
  const down = spanOf(0, content, reach);

  const count = place?.offsetCount || 1;
  const index = place?.offsetIndex || 0;
  // How far out of the middle of its group this face stands, in steps. Whole numbers after
  // doubling, because `2 * index - count + 1` is a whole number however even the group is.
  const outward = Math.abs(index - (count - 1) / 2);

  return {
    width: across.span,
    height: down.span,
    paddingLeft: across.before,
    paddingRight: across.after,
    content,
    anchor: { x: across.anchor, y: down.anchor },
    centerOffset: { x: across.offset, y: down.offset },
    zIndex: FACE_Z + (count - 1 - 2 * outward),
    // Where the view's own edges fall, and where the face inside it falls, both measured from the
    // real coordinate -- what the suite's own overlap arithmetic is asserted on.
    frame: { left: across.lo, right: across.hi, top: down.lo, bottom: down.hi },
    face: { left: x - content / 2, right: x + content / 2, top: -content / 2, bottom: content / 2 },
  };
}

/**
 * <b>One place's label: its name, and whose rough area it is.</b> A marker of its own, so that no
 * face's touch frame is ever as wide as a word -- see this file's judgment calls.
 *
 * <p>
 * It is pinned <i>below</i> every face of its place, by the widest face the place has. On Apple
 * Maps that puts it clear of them entirely; on Google Maps its box has to reach back up to the
 * coordinate, so it does lie under the lower half of the faces -- and it is given the lowest
 * `zIndex` at the place for exactly that reason. Its own lines are below them all either way.
 * </p>
 *
 * @param {object} place any one of the place's entries -- the shape is the place's, not the
 *   person's, so any of them gives the same answer
 * @param {number} lines how many lines the label draws
 * @param {boolean} reach see {@link spanOf}
 */
export function labelLayout(place, lines, reach) {
  const height = Math.max(0, lines) * LABEL_LINE;
  const top = faceContentOf(place) / 2 + LABEL_GAP;
  const across = spanOf(0, NAME_WIDTH, reach);
  const down = spanOf(top + height / 2, height, reach);

  return {
    width: across.span,
    height: down.span,
    paddingTop: down.before,
    anchor: { x: across.anchor, y: down.anchor },
    centerOffset: { x: across.offset, y: down.offset },
    zIndex: LABEL_Z,
    frame: { left: across.lo, right: across.hi, top: down.lo, bottom: down.hi },
    label: { left: -NAME_WIDTH / 2, right: NAME_WIDTH / 2, top, bottom: top + height },
  };
}

/** Which box each engine is given. Apple Maps on iOS is this file's own choice of provider (see
 * `provider` below), and is the reason the two differ at all. */
export const MARKER_BOX_REACHES = Platform.OS === 'android';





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

/** One entry's face, and -- at a rough place -- the dashed ring round it. Nothing else: the words
 * belong to {@link PlaceLabel}, so that this view is never wider than the thing a reader is
 * aiming at. Pure presentation; `SameYearMap` keeps the identity, the tap, the mark and the
 * shift, exactly as `YearMap`/`YearMapPin` divide the same work. */
function PlaceMarker({ place, current, layout }) {
  const styles = useStyles();
  const area = place.shape === SameYearMapShape.AREA;
  const size = layout.content;

  return (
    <View
      style={[styles.marker, {
        width: layout.width,
        height: layout.height,
        paddingLeft: layout.paddingLeft,
        paddingRight: layout.paddingRight,
      }]}
    >
      <View
        testID={area ? 'same-year-map-area' : undefined}
        style={[styles.faceWrap, { width: size, height: size }, area && styles.areaRing]}
      >
        <View
          testID={current ? 'same-year-map-face-current' : 'same-year-map-face'}
          style={[styles.face, current && styles.faceCurrent]}
        >
          <Avatar src={place.person?.avatar} name={place.person?.name || ''} size={FACE_SIZE} />
        </View>
      </View>
    </View>
  );
}

/** One place's words, under its faces: its name, and -- when the viewer may see it only roughly
 * -- whose area it is, one line per person there. Every line is a fixed height, so
 * {@link labelLayout} knows the whole block's size before the font does.
 *
 * <p>
 * 041 T003 (FR-005's "each map place"): a further line per person carrying a non-empty
 * {@link who.year} -- the caller's own `yearOf`, see this file's own `SameYearMap` doc. Nothing
 * is drawn here when no person at this place has one, which is Same year's own case today.
 * </p>
 */
function PlaceLabel({ place, people, layout }) {
  const styles = useStyles();
  const area = place.shape === SameYearMapShape.AREA;

  return (
    <View
      style={[styles.label, {
        width: layout.width,
        height: layout.height,
        paddingTop: layout.paddingTop,
      }]}
    >
      {!!place.name && (
        <View style={styles.labelLine}>
          <Text testID="same-year-map-place" style={styles.placeName} numberOfLines={1}>
            {place.name}
          </Text>
        </View>
      )}

      {area && people.map((who) => (
        <View key={who.key} style={styles.labelLine}>
          <Text testID="same-year-map-area-note" style={styles.areaNote} numberOfLines={1}>
            {timelineMapApproximateAreaText(who.name)}
          </Text>
        </View>
      ))}

      {people.filter((who) => !!who.year).map((who) => (
        <View key={`${who.key}-year`} style={styles.labelLine}>
          <Text testID="same-year-map-place-year" style={styles.yearNote} numberOfLines={1}>
            {who.year}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** How many lines one place's label draws -- the place's name, when it has one, a line each for
 * the people whose rough area it is, and (041 T003) a line each for the people carrying a
 * non-empty `yearOf` year. Zero means there is no label to draw at all. */
function labelLinesOf(group) {
  const named = group.place.name ? 1 : 0;
  const notes = group.place.shape === SameYearMapShape.AREA ? group.people.length : 0;
  const years = group.people.filter((who) => !!who.year).length;
  return named + notes + years;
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
 * @param {(person: object) => string|null|undefined} [props.yearOf] 041 T003, FR-005's "each map
 *   place": a further line under a place's name (or its own label, for a place with no name),
 *   one per person there, in whatever words the caller gives for them. Omitted -- Same year's own
 *   case, today -- draws no such line at all, unchanged from before; a later caller (Same age's
 *   own) is expected to answer with that person's own year for the place's period.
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
  yearOf,
  style,
}) {
  const styles = useStyles();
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

  /** One label per place, in the order the places themselves arrive, carrying the people at that
   * place in column order -- which is the order their lines are read in. A place with nothing to
   * say (no name, and seen exactly) gets no label marker at all rather than an empty one.
   *
   * <p>
   * Fix round 1 (final review, Minor 3): `name` here is what a <b>reader is shown</b>, so it is
   * {@link timelineShortName}'s answer -- "You" for the reader, their recorded name for anybody
   * else -- and not the raw `person.name`. T029 built this map immediately before T030's sweep
   * moved every other surface of the feature onto that convention, and the sweep did not reach it,
   * which left the reader's own rough place reading "Nadia · about here" on a page whose every
   * other line already said "You". The one `person.name` this file keeps is the `Avatar`'s own
   * prop, which takes its initial from the string it is handed.
   * </p> */
  const labels = useMemo(() => {
    const byPlace = new Map();
    for (const place of places) {
      // 041 T003: `year`, read from the caller's own `yearOf` -- `''` where it is not given, or
      // where the caller answers nothing for this person, so `labelLinesOf`'s own `!!who.year`
      // test and `PlaceLabel`'s stay the one rule between them.
      const year = typeof yearOf === 'function' ? (yearOf(place.person) || '') : '';
      const who = { key: place.key, name: timelineShortName(place.person), year };
      const found = byPlace.get(place.placeKey);
      if (found) {
        found.people.push(who);
        continue;
      }
      byPlace.set(place.placeKey, { place, people: [who] });
    }
    return Array.from(byPlace.values()).filter((group) => labelLinesOf(group) > 0);
  }, [places, yearOf]);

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
        {/* The words first, so that even where a map engine decides for itself which marker a tap
            reaches, the faces are the later views and the label the earlier one. */}
        {facesReady && labels.map((group) => {
          const layout = labelLayout(group.place, labelLinesOf(group), MARKER_BOX_REACHES);

          return (
            <Marker
              key={`label-${group.place.placeKey}`}
              testID={`same-year-map-label-${group.place.placeKey}`}
              coordinate={{ latitude: group.place.lat, longitude: group.place.lng }}
              centerOffset={layout.centerOffset}
              anchor={layout.anchor}
              zIndex={layout.zIndex}
              // No `onPress`: a label is not a touch target, and `tappable` would not help -- the
              // prop is Google-Maps-on-iOS only, which is neither engine this file uses. What
              // keeps it out of the faces' way is its `zIndex` and where it is pinned.
              // Hidden from a screen reader, which hears all of this from the faces themselves.
              accessible={false}
              importantForAccessibility="no-hide-descendants"
            >
              <PlaceLabel place={group.place} people={group.people} layout={layout} />
            </Marker>
          );
        })}

        {facesReady && places.map((place) => {
          const current = place.column === currentColumn
            && currentKey !== null
            && place.mediaKeys.includes(currentKey);
          const layout = faceLayout(place, MARKER_BOX_REACHES);

          return (
            <Marker
              key={place.key}
              testID={`same-year-map-marker-${place.key}`}
              coordinate={{ latitude: place.lat, longitude: place.lng }}
              // The shift, said twice because the two map engines take it differently -- see
              // {@link faceLayout}. Neither touches the coordinate above: no face is ever drawn
              // at a point the data does not claim.
              centerOffset={layout.centerOffset}
              anchor={layout.anchor}
              // Where it stands in the touch order is geometry and never preference: the nearer
              // the real point, the higher. The shown photo's own face is *not* lifted above the
              // rest -- that was in the first build, and lifting an outer face would bury an
              // inner one's touch frame. Its blue ring is how it is marked; see `faceCurrent`.
              zIndex={layout.zIndex}
              onPress={() => onSelectPhoto?.(place.column, place.mediaKey)}
              accessibilityRole="button"
              // SC-001: "a reader can say whose it is without tapping" -- which a face cannot do
              // for a screen reader, so the name is said here, with the place and, for a rough
              // one, that it is only an area.
              //
              // Fix round 1 (final review, Minor 3): `timelineShortName`, as every other thing a
              // screen reader is told on this feature already is -- a reader hearing their own
              // recorded name read out on their own face was the one surface T030's sweep missed.
              accessibilityLabel={[
                timelineShortName(place.person),
                place.name,
                place.shape === SameYearMapShape.AREA
                  ? TIMELINE_MAP_APPROXIMATE_AREA_TEXT
                  : '',
              ].filter(Boolean).join(' · ')}
              accessibilityState={{ selected: current }}
            >
              <PlaceMarker place={place} current={current} layout={layout} />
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

const useStyles = makeStyles((p) => ({
  frame: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.timelineMapPanel,
  },
  // Width, height and side padding all come from `faceLayout`, never from here: what the view
  // measures is what the map hit-tests, so the file that works out the frames owns them.
  marker: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  areaRing: {
    borderRadius: AREA_SIZE / 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: p.timelineArea,
  },
  face: {
    borderRadius: FACE_SIZE / 2,
    borderWidth: 2,
    borderColor: p.onMedia,
    overflow: 'hidden',
  },
  // US5-2: "that place is marked". The same blue this app already means "this one, specifically"
  // by -- `YearMapPin`'s own current colour.
  faceCurrent: {
    borderColor: p.primary,
    borderWidth: 3,
  },
  // Likewise `labelLayout`'s, and the one thing this block must not do is let a line decide its
  // own height: a label whose block were taller than the arithmetic says would creep up over the
  // faces it is pinned below. So every line is `LABEL_LINE` tall and the text is centred in it.
  label: {
    alignItems: 'center',
  },
  labelLine: {
    height: LABEL_LINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeName: {
    maxWidth: NAME_WIDTH,
    color: p.onMedia,
    fontSize: 10,
    fontWeight: '700',
    overflow: 'hidden',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    backgroundColor: p.scrim,
  },
  areaNote: {
    maxWidth: NAME_WIDTH,
    color: p.timelineArea,
    fontSize: 10,
    fontWeight: '600',
  },
  // 041 T003: the caller's own `yearOf` line, styled like the place name rather than the area
  // note -- it is not about precision, it is the year itself.
  yearNote: {
    maxWidth: NAME_WIDTH,
    color: p.onMedia,
    fontSize: 10,
    fontWeight: '600',
  },
  preload: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
}));
