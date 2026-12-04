/**
 * 033 T009: `TripRow` -- a detected trip, as a row in the year page's Highlights list (FR-011).
 *
 * <p>
 * Built alongside `MomentRow.js` rather than folded into it, mirroring the web's own
 * `TripRow.jsx`: a trip highlight has no `moment` of its own (`event.type === 'trip'`); its
 * thumbnail comes from the first photo among its member memories (`tripMembers`) instead of a
 * single moment's own, and -- unlike a starred moment -- its reason chip is always "Trip",
 * never computed from `reason.kind` (the web's own row hardcodes
 * `TIMELINE_REASON_CHIP_LABELS.trip` the same way; a trip's own `reason` here actually carries
 * `{ kind: 'life_event', lifeEventType: 'trip', ... }`, which is not a chip `MomentRow`'s own
 * `reasonChipText` would even recognise).
 * </p>
 *
 * <p>
 * <b>033 T017: the owner's one-click Hide is now built here (FR-013); "Not for me" (FR-014) is
 * still not -- that is Task 18's.</b> See this file's own header, below, for Hide's own rules.
 * </p>
 *
 * <p>
 * <b>033 T012: `onPress`/`focused`</b> -- the same row-tap wiring `MomentRow.js` carries, for the
 * same reason (FR-008): `HighlightList.js` wires `onPress` to focus the year page's photo area
 * on this trip's own `tripMembers`, and `focused` marks the row once it is. See `MomentRow.js`'s
 * own header for the full rule.
 * </p>
 *
 * <h3>033 T017: Hide, for every viewer, gated on whose Timeline this is (FR-013)</h3>
 * <p>
 * <b>This is the other half of the distinction `MomentRow.js`'s own header works through for
 * FR-012.</b> A trip highlight has several member memories and no single author to ask "is this
 * yours", so FR-013 gates Hide differently from a memory row's star/Hide: on whether the
 * Timeline being viewed is the viewer's own, not on authorship. The web's own, released
 * `TripRow.jsx` (`029`, `git show origin/main:src/pages/Timeline/components/TripRow.jsx`, never
 * edited) confirms it: `{isOwnTimeline && <button>Hide</button>}`, where `isOwnTimeline =
 * Boolean(person?.isSelf)` is computed once by `LifelineYearPage.jsx` from whose Timeline the
 * page is showing, never from who is in any particular highlight. This row takes the same
 * `isOwnTimeline` as a plain boolean prop rather than re-deriving it -- the caller (a later
 * task's `HighlightList.js`/`TimelineScreen.js` wiring) is where "whose Timeline" is actually
 * known.
 * </p>
 * <p>
 * Hide calls `LifelineApi.hideTrip(tripKey)` -- `029` FR-026's "applies for every viewer" --
 * never the per-entry mark API a memory's own Hide uses; the trip's own key is
 * `highlight.reason.dismissKey` (the same field a future "Not for me" would read, `029`'s own
 * `CandidateKey.ForTrip`). Failure (FR-027) says "Couldn't save. Try again" under the row and
 * leaves it exactly as it was -- there is no optimistic local state to revert here the way a
 * memory row's star/Hide has, because Hide only ever removes a trip from view once a refetch
 * confirms it; until then (or on failure) the row is simply what it already was.
 * </p>
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import { hideTrip } from '../../api/LifelineApi';
import { formatMomentDate, galleryItemsFromMoments } from './timelineModel';
import {
  timelineTripToText,
  TIMELINE_REASON_CHIP_LABELS,
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
} from './timelineWording';

const THUMB_SIZE = 48;

/** The first photo among the trip's own member memories, as a gallery item ready for
 * `DerivativeImage`; `null` when none. Reuses `galleryItemsFromMoments` (T003) rather than a
 * second thumbnail helper -- a trip member is itself a moment, and that function already knows
 * how to pick one photo off a moment (its own `media`, falling back to `photos`). */
export function firstTripPhoto(tripMembers) {
  return galleryItemsFromMoments(tripMembers)[0] || null;
}

export default function TripRow({
  highlight,
  focused = false,
  onPress,
  // 033 T017 (FR-013): whose Timeline this is -- see this file's own header for why Hide is
  // gated on this, never on authorship the way a memory row's star/Hide is (FR-012).
  isOwnTimeline = false,
  // 033 T017: called with no arguments once Hide succeeds -- the same "caller closes over
  // dropAndRefetchYear, or leaves it unwired" contract `MomentRow.js`'s own `onAfterWrite`
  // documents; see that file's own header for why this row has no `personId`/`year` to call it
  // with itself.
  onAfterWrite,
}) {
  const safeHighlight = highlight || {};
  const event = safeHighlight.event || {};
  const tripMembers = safeHighlight.tripMembers || [];
  const tripKey = safeHighlight.reason?.dismissKey || null;
  const thumb = firstTripPhoto(tripMembers);
  const title = timelineTripToText(event.title);
  const when = formatMomentDate(event.date, event.precision);

  const [hideBusy, setHideBusy] = useState(false);
  const [hideFailed, setHideFailed] = useState(false);

  // 033 T017 (FR-013, FR-027): the owner's one-click Hide, for every viewer -- the trip-hide
  // API, never the per-entry mark API. No optimistic local state: see this file's own header
  // for why "leave the row as it was" needs none here.
  const handleHide = useCallback(async () => {
    if (hideBusy || !tripKey) return;
    setHideBusy(true);
    setHideFailed(false);
    try {
      await hideTrip(tripKey);
      onAfterWrite?.();
    } catch {
      setHideFailed(true);
    } finally {
      setHideBusy(false);
    }
  }, [hideBusy, tripKey, onAfterWrite]);

  const content = (
    <>
      <View style={styles.thumbWrap}>
        {thumb ? (
          <DerivativeImage media={thumb} variant="grid" style={styles.thumb} />
        ) : (
          <View style={[styles.thumb, styles.thumbPlaceholder]} />
        )}
      </View>

      <View style={styles.body}>
        <Text style={styles.text} numberOfLines={2}>{title}</Text>
        <View style={styles.meta}>
          <View style={styles.chip}>
            <Text style={styles.chipText}>{TIMELINE_REASON_CHIP_LABELS.trip}</Text>
          </View>
          {!!when && <Text style={styles.when}>{when}</Text>}
        </View>
      </View>
    </>
  );

  const row = onPress ? (
    <TouchableOpacity
      style={[styles.row, focused && styles.rowFocused]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: focused }}
      testID="trip-row"
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={[styles.row, focused && styles.rowFocused]} testID="trip-row">
      {content}
    </View>
  );

  // 033 T017 (FR-013): Hide is a sibling of the pressable row above, never nested inside it --
  // the same boundary `MomentRow.js`'s own controls draw, and for the same reason (a button
  // cannot nest inside another). Carried on one's own Timeline only; a relative's Timeline
  // carries neither this nor any other control on a trip row.
  return (
    <View testID="trip-row-wrapper">
      {row}

      {isOwnTimeline && (
        <View style={styles.controlsRow}>
          <TouchableOpacity
            onPress={handleHide}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT}
            accessibilityState={{ disabled: hideBusy }}
            disabled={hideBusy}
            style={styles.hideButton}
            testID="trip-row-hide"
          >
            <Text style={styles.hideText}>{TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT}</Text>
          </TouchableOpacity>
        </View>
      )}

      {hideFailed && (
        <Text style={styles.hideError} testID="trip-row-hide-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  rowFocused: {
    backgroundColor: 'rgba(67, 97, 238, 0.14)',
    borderRadius: 10,
  },
  thumbWrap: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 8,
  },
  thumbPlaceholder: {
    backgroundColor: '#1b2638',
  },
  body: {
    flex: 1,
  },
  text: {
    color: '#E8EEF7',
    fontSize: 14,
    fontWeight: '500',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: 'rgba(67, 97, 238, 0.18)',
  },
  chipText: {
    color: '#9fb4e8',
    fontSize: 11,
    fontWeight: '600',
  },
  when: {
    color: '#8AA0BC',
    fontSize: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingBottom: 6,
  },
  hideButton: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  hideText: {
    color: '#8AA0BC',
    fontSize: 12,
    fontWeight: '600',
  },
  hideError: {
    color: '#e05656',
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
});
