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
 *
 * <h3>033 T018: "Not for me" / Undo, any OTHER viewer (FR-014, `029` FR-027)</h3>
 * <p>
 * A trip highlight is always a guess -- unlike `MomentRow.js`'s own `dismissEligible`, this
 * carries no `reason.kind` check: any trip row shown to a viewer who is not the owner
 * (`!isOwnTimeline`) carries "Not for me", full stop. Ported from the web's own, released
 * `TripRow.jsx` (`029`, `git show origin/main:src/pages/Timeline/components/TripRow.jsx`, never
 * edited), which carries no such check either.
 * </p>
 * <p>
 * <b>Dismissed is always the full placeholder, never the row with Undo beside other
 * controls.</b> A trip highlight has no "picked under another reason" fallback the way a memory
 * can (`MomentRow.js`'s own `showInlineUndo`) -- `029`'s own contract
 * (`contracts/lifeline-trips-and-dismissal.md`) is explicit that a dismissed trip "leaves their
 * highlights" outright -- so once `dismissCandidate` succeeds this row always shows the "Not for
 * me" placeholder with Undo in its place, the same two-layer FR-027 behaviour `MomentRow.js`'s
 * own header describes: this row holds it while the trip is still in the re-fetched list (which
 * in practice it rarely still is, trips having no other reason to be kept under), and
 * `HighlightList.js` is the layer that holds it once the trip has left the list entirely.
 * </p>
 * <p>
 * `onDismissed(dismissKey, null)`/`onRestored(dismissKey)` tell `HighlightList.js` a dismiss/
 * Undo landed -- `null` always, a trip having no `entryId` of its own to report (the same
 * `null` the web's own row reports). `personId`, forwarded unchanged, is "the Timeline's own
 * personId" the dismiss call's own body requires (`contracts/lifeline-trips-and-dismissal.md`).
 * </p>
 */

import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import { hideTrip, dismissCandidate, restoreCandidate } from '../../api/LifelineApi';
import { formatMomentDate, galleryItemsFromMoments } from './timelineModel';
import {
  timelineTripToText,
  TIMELINE_REASON_CHIP_LABELS,
  TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT,
  TIMELINE_CAPTION_SAVE_ERROR_TEXT,
  TIMELINE_NOT_FOR_ME_TEXT,
  TIMELINE_UNDO_TEXT,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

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
  // 036 T030 (FR-013, SC-001): whose row this is, drawn on the meta line after the "Trip" chip
  // and before the date -- "Trip · You · 9 Jun" -- for a list that mixes several people's rows.
  // Same year passes it; a person's own year page passes nothing and the row is exactly what it
  // was (FR-031, SC-007). See `MomentRow.js`, which takes the same prop for the same reason.
  ownerName = '',
  // 036 T030 fix round 1 (FR-013, SC-001): where the trip was, last on the meta line, after the
  // date -- "Trip · You · 9 Jun · Lisbon", the approved `month` state's own order. The caller
  // supplies it (a trip has no place of its own on the read -- `SameYearList.js` takes the first
  // of its member memories that has one, the same way this file's own `firstTripPhoto` takes the
  // first member photo). Omitted on a person's own year page, and then nothing is drawn (FR-031,
  // SC-007). See `MomentRow.js`, which takes the same prop for the same reason.
  placeName = '',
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
  // 033 T018 (FR-014): "the Timeline's own personId" the dismiss call needs (contracts/
  // lifeline-trips-and-dismissal.md, 029).
  personId = null,
  // 033 T018: told once a dismiss/Undo actually lands, so `HighlightList.js`'s own tracking
  // (which survives this row vanishing entirely on a refetch) stays in step. See this file's
  // own header.
  onDismissed = null,
  onRestored = null,
}) {
  const styles = useStyles();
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

  // 033 T018 (FR-014): "Not for me" / Undo, any OTHER viewer -- a trip is always a guess, so
  // (unlike `MomentRow.js`'s own `dismissEligible`) this carries no `reason.kind` check. See
  // this file's own header for why a dismissed trip is always the full placeholder.
  const [isDismissed, setIsDismissed] = useState(false);
  const [dismissBusy, setDismissBusy] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const [dismissFailed, setDismissFailed] = useState(false);

  const handleDismiss = useCallback(async () => {
    if (dismissBusy || !tripKey) return;
    setDismissBusy(true);
    setDismissFailed(false);
    try {
      await dismissCandidate(tripKey, personId);
      setIsDismissed(true);
      // A trip highlight has no entryId of its own -- `null`, always (see this file's own
      // header for why `HighlightList.js` can only ever find it back by `tripKey`).
      onDismissed?.(tripKey, null);
      onAfterWrite?.();
    } catch {
      setDismissFailed(true);
    } finally {
      setDismissBusy(false);
    }
  }, [dismissBusy, tripKey, personId, onDismissed, onAfterWrite]);

  const handleUndo = useCallback(async () => {
    if (undoBusy || !tripKey) return;
    setUndoBusy(true);
    setDismissFailed(false);
    try {
      await restoreCandidate(tripKey);
      setIsDismissed(false);
      onRestored?.(tripKey);
      onAfterWrite?.();
    } catch {
      setDismissFailed(true);
    } finally {
      setUndoBusy(false);
    }
  }, [undoBusy, tripKey, onRestored, onAfterWrite]);

  // 029 FR-027 (see this file's own header): a trip's dismissal is always the full
  // placeholder -- there is no "picked under another reason" fallback a trip can keep its
  // normal row under the way a memory can (`MomentRow.js`'s own `showInlineUndo`).
  if (isDismissed) {
    return (
      <View testID="trip-row-dismissed-placeholder">
        <View style={styles.dismissedRow} testID="trip-row-dismissed">
          <Text style={styles.dismissedText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
          <TouchableOpacity
            onPress={handleUndo}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_UNDO_TEXT}
            accessibilityState={{ disabled: undoBusy }}
            disabled={undoBusy}
            testID="trip-row-undo"
          >
            <Text style={styles.undoText}>{TIMELINE_UNDO_TEXT}</Text>
          </TouchableOpacity>
        </View>
        {dismissFailed && (
          <Text style={styles.hideError} testID="trip-row-dismiss-error">
            {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
          </Text>
        )}
      </View>
    );
  }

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
          {!!ownerName && (
            <Text style={styles.owner} numberOfLines={1} testID="trip-row-owner">
              {ownerName}
            </Text>
          )}
          {!!when && <Text style={styles.when}>{when}</Text>}
          {!!placeName && (
            <Text style={styles.place} numberOfLines={1} testID="trip-row-place">
              {placeName}
            </Text>
          )}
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
  // cannot nest inside another). Carried on one's own Timeline only.
  //
  // 033 T018 (FR-014): "Not for me" is the other viewer's own equivalent, on the row the same
  // way -- never both at once, since `isOwnTimeline` tells the two apart exactly as it already
  // does for Hide (`showOwnControls`'s own distinction on `MomentRow.js`, here with no
  // authorship question at all: a trip has several members and no single author to ask).
  return (
    <View testID="trip-row-wrapper">
      {row}

      <View style={styles.controlsRow}>
        {isOwnTimeline ? (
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
        ) : (
          <TouchableOpacity
            onPress={handleDismiss}
            accessibilityRole="button"
            accessibilityLabel={TIMELINE_NOT_FOR_ME_TEXT}
            accessibilityState={{ disabled: dismissBusy }}
            disabled={dismissBusy}
            style={styles.hideButton}
            testID="trip-row-not-for-me"
          >
            <Text style={styles.hideText}>{TIMELINE_NOT_FOR_ME_TEXT}</Text>
          </TouchableOpacity>
        )}
      </View>

      {hideFailed && (
        <Text style={styles.hideError} testID="trip-row-hide-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
      {dismissFailed && (
        <Text style={styles.hideError} testID="trip-row-dismiss-error">
          {TIMELINE_CAPTION_SAVE_ERROR_TEXT}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  dismissedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  dismissedText: {
    color: p.timelineMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  undoText: {
    color: p.primaryText,
    fontSize: 13,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  rowFocused: {
    backgroundColor: p.timelinePrimaryWashSoft,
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
    backgroundColor: p.timelineSurface,
  },
  body: {
    flex: 1,
  },
  text: {
    color: p.timelineText,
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
    backgroundColor: p.timelinePrimaryWash,
  },
  chipText: {
    color: p.timelineLink,
    fontSize: 11,
    fontWeight: '600',
  },
  when: {
    color: p.timelineMuted,
    fontSize: 12,
  },
  // 036 T030: whose row this is, on a list that mixes several people's. Not `flex`, and truncated
  // rather than wrapping, so the date beside it keeps its room however long a name is.
  owner: {
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 120,
    flexShrink: 1,
  },
  // 036 T030 fix round 1: where it was, last on the line -- same rule as `MomentRow.js`'s own.
  place: {
    color: p.timelineMuted,
    fontSize: 12,
    maxWidth: 140,
    flexShrink: 1,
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
    color: p.timelineMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  hideError: {
    color: p.timelineDanger,
    fontSize: 12,
    marginTop: -2,
    marginBottom: 6,
  },
}));
