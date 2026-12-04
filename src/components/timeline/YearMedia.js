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
 * This task's brief is explicit that the tap-to-focus wiring (FR-008's second half) is T012's,
 * not this one's, and asks only that this component's props leave room for it. `focus` is that
 * room: an optional `{ moments: Array<object> }`. When given, its `moments` replace the
 * highlight-derived default as the gallery's source; when omitted (the default,
 * `highlights`-only call this task's own tests exercise), the gallery is built from
 * `highlights` via `momentsFromHighlights` exactly as FR-008's "by default" half requires. A
 * bare `{ moments }` rather than a full `{ moments, label, onClear }` is deliberate: this task
 * does not build the "All of &lt;year&gt;" return control (`timelineAllOfYearText` is T012's to
 * call), so adding slots for it here would be building ahead of a brief that says not to.
 * Whoever wires T012 is free to widen this shape -- it is additive, not a breaking change, for
 * a caller that only ever reads `focus.moments`.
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
 * @param {{moments: Array<object>}} [props.focus] overrides the default highlight-sourced
 *   gallery with one built from `focus.moments` instead -- the seam T012's row-tap wiring fills
 *   in. See this file's own header for why the shape is this narrow for now.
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

  if (gallery.length === 0) {
    return (
      <View style={[styles.container, style]} testID="year-media">
        <Text style={styles.empty}>{TIMELINE_MEDIA_EMPTY_TEXT}</Text>
      </View>
    );
  }

  // `index` can briefly point past the end of a gallery that just got shorter, the one render
  // before the reset effect above runs -- bounded here so that render never reads past the array.
  const currentIndex = Math.min(index, gallery.length - 1);
  const current = gallery[currentIndex];

  return (
    <View style={[styles.container, style]} testID="year-media">
      <View style={styles.currentWrap} testID="year-media-current">
        {current.kind === 'video' ? (
          <VideoThumbnail media={current} width={CURRENT_WIDTH} height={CURRENT_HEIGHT} />
        ) : (
          <DerivativeImage media={current} variant="display" style={styles.currentImage} />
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
