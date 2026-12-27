/**
 * 033 T008: `YearMedia` -- the Timeline year page's own photo area (FR-007, FR-008's "by
 * default" half).
 *
 * <p>
 * FR-007 says the photo area must hold three things while the list below it scrolls: the
 * current photo or video (large), a strip of every current photo and video, and a choice of
 * Photos or Map. This task builds the first two, plus the position line ("2 of 7") FR-007
 * implies and `tasks.md` names outright, and the empty text for a year with nothing
 * photographed. <b>The Photos|Map choice and the full-screen tap were built in T022</b> -- see
 * this file's own "033 T022" section below for what that task added on top of what follows here.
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
 * <h3>033 T022: the Photos|Map toggle and the full-screen tap (FR-007, FR-010)</h3>
 * <p>
 * This task adds the third thing FR-007 asks the photo area to hold -- a choice of Photos or
 * Map -- and wires FR-010's full-screen tap. <b>Resolving `YearMap`'s (T021) own seam:</b> that
 * file's header left open whether `gallery`/`currentIndex` would be hoisted to a shared parent or
 * mirrored through an `onCurrentChange` callback, because at the time `YearMap` did not know
 * which component would end up holding both values. It turns out neither lift is needed: `YearMap`
 * is rendered from inside this very component, which already holds `gallery` (via
 * `galleryItemsFromMoments`) and `currentIndex` (`index`, bounded) in its own render -- so `mode
 * === 'map'` simply passes this component's own `gallery`/`currentIndex` straight to `<YearMap
 * gallery={gallery} currentIndex={currentIndex} />`, the same two values the strip below already
 * reads from. Stepping the strip updates `index` exactly as it always did; `YearMap` re-renders off
 * the very same state, so the strip and the map can never disagree about which item is current --
 * there is nothing to keep "in sync" because there was never a second copy.
 * </p>
 * <p>
 * <b>Full screen (FR-010).</b> `FullScreenMediaViewer` takes one media type at a time (plan.md's
 * own Risks section), so tapping the current photo/video adapts to it rather than changing it:
 * tapping a video opens the viewer with just that one video (`media: [current]`, `mediaType:
 * 'video'`, `initialIndex: 0`); tapping a photo opens it with <i>every current photo</i> -- the
 * gallery filtered down to its non-video items, `photoItems` -- at that photo's own position
 * within that filtered list, not within the full gallery (a video sitting between two photos
 * would otherwise throw the starting index off). The Map side of the toggle has no large tile to
 * tap, so the full-screen viewer is reachable only from Photos mode, which is exactly what FR-010
 * asks for ("the large photo or video").
 * </p>
 * <p>
 * <b>Judgment call: toggle placement.</b> The prototype (`phone-map.png`) puts the Photos|Map
 * control beside the strip, in the same row, rather than below the position line -- this file
 * follows that arrangement; the row's own styling is this app's, not copied from the prototype.
 * </p>
 * <p>
 * <b>Fix (post-T022 review): Map mode shrinks too, while a memory is open.</b> FR-019 says "the
 * photo area" MUST shrink -- FR-007's whole area (current item, strip, and the Photos|Map
 * toggle), not narrowly "the current photo/video" -- and Map mode occupies that same slot when
 * toggled on. `YearMap`/`YearMap.web.js` now take an optional `small` prop (mirroring
 * `focus.small` exactly) and shrink to `YEAR_MAP_HEIGHT_SMALL`, half of `YEAR_MAP_HEIGHT`, the
 * same ratio `CURRENT_HEIGHT_SMALL` already uses for the photo tile. This component passes
 * `small={isSmall}` straight through, so toggling to Map while a memory is expanded -- or
 * expanding a memory while already in Map mode -- shrinks the map exactly as the photo tile
 * already did.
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
import { FullScreenMediaViewer } from '../journal/FullScreenMediaViewer';
import { galleryItemsFromMoments, momentsFromHighlights } from './timelineModel';
import { TIMELINE_MEDIA_EMPTY_TEXT } from './timelineWording';
import YearMap from './YearMap';
import { makeStyles } from '../../theme/makeStyles';
import { useTimelineVariant } from './TimelineVariant';

// 094 T018: the New switch's tabs (ids are the modes), same words as today's buttons.
const MEDIA_TABS = [
  { id: 'photos', label: 'Photos' },
  { id: 'map', label: 'Map' },
];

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
  const styles = useStyles();
  const variant = useTimelineVariant();
  const gallery = useMemo(
    () => galleryItemsFromMoments(momentsFor(highlights, focus), authorOf),
    [highlights, authorOf, focus],
  );
  // Full screen (FR-010) opens "all current photos" when the tapped item is a photo -- this is
  // that filtered list, built once per `gallery` so the starting index below reads a stable
  // array. See this file's own header, "033 T022", for why a video sitting between two photos
  // must not shift a photo's own position within it.
  const photoItems = useMemo(() => gallery.filter((item) => item.kind !== 'video'), [gallery]);

  const [index, setIndex] = useState(0);
  const key = galleryKey(gallery);
  const prevKeyRef = useRef(key);
  useEffect(() => {
    if (prevKeyRef.current !== key) {
      prevKeyRef.current = key;
      setIndex(0);
    }
  }, [key]);

  // FR-007's Photos|Map choice. Defaults to Photos, matching the prototype's own base state.
  const [mode, setMode] = useState('photos');
  // FR-010's full-screen tap.
  const [viewerVisible, setViewerVisible] = useState(false);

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

  // 033 T022 (FR-010): the large tile opens full screen. A video opens on its own; a photo opens
  // alongside every other current photo, at its own position within that filtered list -- see
  // this file's own header for why.
  const openFullScreen = () => setViewerVisible(true);
  const closeFullScreen = () => setViewerVisible(false);
  const viewerMediaType = current.kind === 'video' ? 'video' : 'photo';
  // 036 T013 (research.md R5, FR-032): `FullScreenMediaViewer`'s `VideoItem` plays
  // `localPath || serverUrl`, but a lifeline video item carries `url`, never `serverUrl` --
  // so without this, the viewer gets no playable address and the video opened full screen
  // never plays. Fixed by passing the video's own `url` through as `serverUrl` alongside
  // everything else the item already carries.
  const viewerMedia =
    current.kind === 'video' ? [{ ...current, serverUrl: current.url }] : photoItems;
  const viewerInitialIndex =
    current.kind === 'video' ? 0 : Math.max(photoItems.indexOf(current), 0);

  // Review fix (prototype comparison): the approved prototype's full-screen state shows a place
  // line ("Lisbon, day one · 1 / 7") under the photo -- this component's own viewer only ever
  // showed the bare "N / M" counter. `FullScreenMediaViewer` is a shared Journal component with
  // other callers, so the fix is the new, optional `captionOf` prop (see that file's own
  // comment) rather than a change to its default rendering. Every gallery item here already
  // carries its own resolved `location` (`galleryItemsFromMoments`, `timelineModel.js`) -- the
  // same field `YearMap`'s pins already read -- so this reuses it rather than inventing a
  // second lookup. An item with no location (private to this viewer, or simply unresolved)
  // yields `null`, and the viewer renders nothing extra for it, consistent with this feature's
  // "nothing invented" discipline elsewhere.
  const captionOf = (item) => (item && item.location && item.location.name) || null;

  return (
    <View style={[styles.container, style]} testID="year-media">
      {allOfYearControl}

      {mode === 'map' ? (
        <YearMap gallery={gallery} currentIndex={currentIndex} small={isSmall} />
      ) : (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={openFullScreen}
          style={[styles.currentWrap, isSmall && styles.currentWrapSmall]}
          testID="year-media-current"
          accessibilityRole="button"
          accessibilityLabel="Open full screen"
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
        </TouchableOpacity>
      )}

      <View style={styles.stripRow}>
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

        {/* FR-007's Photos|Map choice -- beside the strip, per the prototype's own arrangement. */}
        {variant && variant.MediaTabs ? (
          <View style={styles.newTabs}>
            <variant.MediaTabs
              tabs={MEDIA_TABS}
              activeId={mode}
              onChange={setMode}
              testID="year-media-mode-toggle"
            />
          </View>
        ) : (
          <View style={styles.modeToggle} testID="year-media-mode-toggle">
            <TouchableOpacity
              onPress={() => setMode('photos')}
              style={[styles.modeButton, mode === 'photos' && styles.modeButtonActive]}
              accessibilityRole="button"
              accessibilityLabel="Photos"
              testID="year-media-mode-photos"
            >
              <Text style={[styles.modeButtonText, mode === 'photos' && styles.modeButtonTextActive]}>
                Photos
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMode('map')}
              style={[styles.modeButton, mode === 'map' && styles.modeButtonActive]}
              accessibilityRole="button"
              accessibilityLabel="Map"
              testID="year-media-mode-map"
            >
              <Text style={[styles.modeButtonText, mode === 'map' && styles.modeButtonTextActive]}>
                Map
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <Text style={styles.position} testID="year-media-position">
        {`${currentIndex + 1} of ${gallery.length}`}
      </Text>

      <FullScreenMediaViewer
        visible={viewerVisible}
        media={viewerMedia}
        initialIndex={viewerInitialIndex}
        mediaType={viewerMediaType}
        onClose={closeFullScreen}
        captionOf={captionOf}
      />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    width: '100%',
  },
  allOfYear: {
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  allOfYearText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '700',
  },
  currentWrap: {
    width: CURRENT_WIDTH,
    height: CURRENT_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.timelineMedia,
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
    color: p.timelineMuted,
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  strip: {
    flex: 1,
  },
  newTabs: {
    marginLeft: 8,
  },
  modeToggle: {
    flexDirection: 'row',
    marginLeft: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  modeButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: p.timelineMediaPanel,
  },
  modeButtonActive: {
    backgroundColor: p.primary,
  },
  modeButtonText: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  modeButtonTextActive: {
    color: p.onPrimary,
  },
  stripItem: {
    width: STRIP_ITEM_SIZE,
    height: STRIP_ITEM_SIZE,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: 8,
    borderWidth: 2,
    borderColor: p.transparent,
  },
  stripItemActive: {
    borderColor: p.primary,
  },
  stripImage: {
    width: STRIP_ITEM_SIZE,
    height: STRIP_ITEM_SIZE,
  },
  empty: {
    color: p.timelineMuted,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 24,
  },
}));
