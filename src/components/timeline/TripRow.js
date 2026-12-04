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
 * <b>Display only</b> -- the owner's one-click Hide (FR-013) and any viewer's "Not for me"
 * (FR-014) are not built here; see `MomentRow.js`'s own header for the same boundary and why.
 * </p>
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import { formatMomentDate, galleryItemsFromMoments } from './timelineModel';
import { timelineTripToText, TIMELINE_REASON_CHIP_LABELS } from './timelineWording';

const THUMB_SIZE = 48;

/** The first photo among the trip's own member memories, as a gallery item ready for
 * `DerivativeImage`; `null` when none. Reuses `galleryItemsFromMoments` (T003) rather than a
 * second thumbnail helper -- a trip member is itself a moment, and that function already knows
 * how to pick one photo off a moment (its own `media`, falling back to `photos`). */
export function firstTripPhoto(tripMembers) {
  return galleryItemsFromMoments(tripMembers)[0] || null;
}

export default function TripRow({ highlight }) {
  const safeHighlight = highlight || {};
  const event = safeHighlight.event || {};
  const tripMembers = safeHighlight.tripMembers || [];
  const thumb = firstTripPhoto(tripMembers);
  const title = timelineTripToText(event.title);
  const when = formatMomentDate(event.date, event.precision);

  return (
    <View style={styles.row} testID="trip-row">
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
});
