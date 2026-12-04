/**
 * 033 T008: `YearMedia` -- the Timeline year page's own photo area (FR-007, FR-008's "by
 * default" half).
 *
 * <p>
 * FR-007 says the photo area must hold three things while the list below it scrolls: the
 * current photo or video (large), a strip of every current photo and video, and a choice of
 * Photos or Map. This task builds the first two, plus the position line ("2 of 7") FR-007
 * implies and `tasks.md` names outright, and the empty text for a year with nothing
 * photographed. <b>The Photos|Map choice and the full-screen tap are built in T022</b> -- this
 * component is the Photos side of that choice, not the choice itself, so it renders only the
 * gallery, never a toggle.
 * </p>
 *
 * <p>
 * FR-008 is two behaviours: by default the area holds the year's highlight photos (memory
 * highlights and trip rows) in highlight order, and after a row is tapped it holds that row's
 * own photos instead, with "All of &lt;year&gt;" to return. Only the first half is this task's
 * -- the second is T012's wiring, named explicitly in this task's brief as deferred. What this
 * file does for T012 is leave the seam: see <b>Judgment call: `focus`</b> below.
 * </p>
 *
 * <p>
 * <b>FR-007 ("stays in view while the list below it scrolls") is a layout concern, not this
 * component's.</b> Pinning it is the screen container's job (T011) -- this file renders a plain
 * `View`, with no outer scroller of its own, so a sticky parent is free to pin it without
 * fighting a second scroll surface. The only scrolling in here is the strip's own horizontal
 * `ScrollView`, which never competes with a vertical sticky parent.
 * </p>
 *
 * <h3>Judgment call: `focus`</h3>
 * <p>
 * This task's brief left `focus` as a seam -- an optional `{ moments: Array<object> }` -- for
 * T012's row-tap wiring to widen. T012 does exactly that: `focus` is now
 * `{ moments: Array<object>, label?: string, onClear?: () => void }`. `moments` still replaces
 * the highlight-derived default as the gallery's source when given; when `focus` is omitted (the
 * default, `highlights`-only call this task's own tests exercise), the gallery is built from
 * `highlights` via `momentsFromHighlights` exactly as FR-008's "by default" half requires.
 * `label`/`onClear`, given together, render the "All of &lt;year&gt;" control (FR-008's second
 * half) above the gallery -- `TimelineScreen.js` (T012) is the caller that supplies them, built
 * from `timelineAllOfYearText(year)` and the handler that clears `focus` back to `null`. A caller
 * that only ever reads `focus.moments` (this task's own tests) is unaffected -- the widening is
 * additive, not a breaking change.
 * </p>
 *
 * <h3>033 T014: `focus.small` -- shrinking the photo area while a memory is open (FR-019)</h3>
 * <p>
 * `focus`'s own shape widens again, additively: `small`, given true alongside `moments`, halves
 * the current photo/video's own height (and its width follows, since a photo tile's own ratio is
 * fixed) rather than the normal FR-007 size. <b>Judgment call:</b> neither FR-019 nor the
 * prototype gives a pixel spec for "shrink", only the word itself -- half of
 * {@link CURRENT_HEIGHT} ({@link CURRENT_HEIGHT_SMALL}) is a reasonable middle ground: small
 * enough that the expanded memory panel below clearly has room of its own, not so small the
 * current photo stops being recognisable. The strip and the position line are left at their
 * normal size -- neither is named by FR-019, and shrinking everything risks the strip's own
 * items becoming too small to tap. `TimelineScreen.js` is the only caller that ever sets `small`
 * (while `openEntryId` is set); the T012 row-tap `focus` never does.
 * </p>
 *
 * <h3>Other judgment calls</h3>
 * <ul>
 *   <li><b>Tapping a strip item sets the current item.</b> Not named in FR-007/FR-008, and not
 *   one of the three things this task's brief defers (the Photos|Map toggle, the full-screen
 *   tap, and T012's row-to-gallery wiring) -- it is the ordinary way a "current item" and "a
 *   strip of every item" relate to each other, so leaving the strip inert felt like the wrong
 *   default rather than a cautious one.</li>
 *   <li><b>The current index resets to 0 whenever the gallery's own identity changes</b> (a
 *   different `highlights`/`focus` produces a different list of item ids/urls) -- so T012
 *   handing in a new `focus` lands on that row's first photo rather than silently reusing
 *   whatever index the previous gallery happened to be sitting on.</li>
 *   <li><b>Video and photo items both go through the existing media tiles</b>
 *   (`DerivativeImage`, `VideoThumbnail`) rather than a bare `Image` -- they already carry the
 *   007 display-copy lifecycle (pending/ready/failed/unavailable), and a gallery item built by
 *   `galleryItemsFromMoments` is already shaped exactly like the `media` object those two
 *   expect.</li>
 * </ul>
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import { VideoThumbnail } from '../media/VideoThumbnail';
import { galleryItemsFromMoments, momentsFromHighlights } from './timelineModel';
import { TIMELINE_MEDIA_EMPTY_TEXT } from './timelineWording';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CURRENT_HEIGHT = 240;
/** Half of {@link CURRENT_HEIGHT} -- see this file's own header, "033 T014: `focus.small`". */
const CURRENT_HEIGHT_SMALL = 120;
const CURRENT_WIDTH = SCREEN_WIDTH - 32;
const STRIP_ITEM_SIZE = 56;

/** The moments the gallery is built from: `focus.moments` when given, else the year's own
 * highlights in highlight order (FR-008's "by default" half). */
function momentsFor(highlights, focus) {
  if (focus && Array.isArray(focus.moments)) return focus.moments;
  return momentsFromHighlights(highlights);
}

/** A stable identity for a gallery, so the current index can be reset exactly when the
 * underlying list actually changes rather than on every render. */
function galleryKey(gallery) {
  return gallery.map((item) => item.id || item.url || item.localPath || '').join('|');
}

/**
 * The year page's photo area (FR-007, FR-008).
 *
 * @param {object} props
 * @param {Array<object>} [props.highlights] the year's highlights, in highlight order -- see
 *   `momentsFromHighlights` for the shape each entry carries.
 * @param {(moment: object) => object|null} [props.authorOf] forwarded to
 *   `galleryItemsFromMoments`; only needed where several people's memories are mixed into one
 *   gallery.
 * @param {{moments: Array<object>, label?: string, onClear?: () => void, small?: boolean}} [props.focus]
 *   overrides the default highlight-sourced gallery with one built from `focus.moments` instead
 *   (T012's row-tap wiring); `label` and `onClear`, given together, also render the "All of
 *   &lt;year&gt;" control above the gallery. `small` (T014, FR-019) shrinks the current photo/
 *   video area while a memory is open. See this file's own header for the full shape.
 * @param {object} [props.style] merged onto the component's own root `View`.
 */
export default function YearMedia({ highlights, authorOf, focus, style }) {
  const gallery = useMemo(
    () => galleryItemsFromMoments(momentsFor(highlights, focus), authorOf),
    [highlights, authorOf, focus],
  );

  const [index, setIndex] = useState(0);
  const key = galleryKey(gallery);
  const prevKeyRef = useRef(key);
  useEffect(() => {
    if (prevKeyRef.current !== key) {
      prevKeyRef.current = key;
      setIndex(0);
    }
  }, [key]);

  // FR-008's "All of <year>" return control -- shown only once a caller hands in both a label
  // and a way to clear the focus; T012's own tap-to-focus wiring is the only caller that does.
  const showAllOfYear = !!(focus && typeof focus.onClear === 'function' && focus.label);
  const allOfYearControl = showAllOfYear ? (
    <TouchableOpacity
      onPress={focus.onClear}
      style={styles.allOfYear}
      accessibilityRole="button"
      accessibilityLabel={focus.label}
      testID="year-media-all-of-year"
    >
      <Text style={styles.allOfYearText}>{focus.label}</Text>
    </TouchableOpacity>
  ) : null;

  if (gallery.length === 0) {
    return (
      <View style={[styles.container, style]} testID="year-media">
        {allOfYearControl}
        <Text style={styles.empty}>{TIMELINE_MEDIA_EMPTY_TEXT}</Text>
      </View>
    );
  }

  // `index` can briefly point past the end of a gallery that just got shorter, the one render
  // before the reset effect above runs -- bounded here so that render never reads past the array.
  const currentIndex = Math.min(index, gallery.length - 1);
  const current = gallery[currentIndex];

  // 033 T014 (FR-019): `focus.small` shrinks the current photo/video area while a memory is
  // open -- see this file's own header for why half height, and why nothing else shrinks.
  const isSmall = !!(focus && focus.small);
  const currentHeight = isSmall ? CURRENT_HEIGHT_SMALL : CURRENT_HEIGHT;

  return (
    <View style={[styles.container, style]} testID="year-media">
      {allOfYearControl}
      <View
        style={[styles.currentWrap, isSmall && styles.currentWrapSmall]}
        testID="year-media-current"
      >
        {current.kind === 'video' ? (
          <VideoThumbnail media={current} width={CURRENT_WIDTH} height={currentHeight} />
        ) : (
          <DerivativeImage
            media={current}
            variant="display"
            style={[styles.currentImage, isSmall && styles.currentImageSmall]}
          />
        )}
      </View>

      <Text style={styles.position} testID="year-media-position">
        {`${currentIndex + 1} of ${gallery.length}`}
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.strip}
        testID="year-media-strip"
      >
        {gallery.map((item, i) => (
          <TouchableOpacity
            key={item.id || item.url || item.localPath || i}
            onPress={() => setIndex(i)}
            style={[styles.stripItem, i === currentIndex && styles.stripItemActive]}
            accessibilityRole="button"
            accessibilityLabel={`Photo ${i + 1} of ${gallery.length}`}
            testID={`year-media-strip-item-${i}`}
          >
            {item.kind === 'video' ? (
              <VideoThumbnail
                media={item}
                width={STRIP_ITEM_SIZE}
                height={STRIP_ITEM_SIZE}
                showPlayIcon={false}
              />
            ) : (
              <DerivativeImage media={item} variant="grid" style={styles.stripImage} />
            )}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  allOfYear: {
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  allOfYearText: {
    color: '#4361ee',
    fontSize: 13,
    fontWeight: '700',
  },
  currentWrap: {
    width: CURRENT_WIDTH,
    height: CURRENT_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#11151C',
  },
  currentImage: {
    width: CURRENT_WIDTH,
    height: CURRENT_HEIGHT,
  },
  currentWrapSmall: {
    height: CURRENT_HEIGHT_SMALL,
  },
  currentImageSmall: {
    height: CURRENT_HEIGHT_SMALL,
  },
  position: {
    color: '#8AA0BC',
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  strip: {
    marginTop: 8,
  },
  stripItem: {
    width: STRIP_ITEM_SIZE,
    height: STRIP_ITEM_SIZE,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  stripItemActive: {
    borderColor: '#4361ee',
  },
  stripImage: {
    width: STRIP_ITEM_SIZE,
    height: STRIP_ITEM_SIZE,
  },
  empty: {
    color: '#8AA0BC',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
});
