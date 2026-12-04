/**
 * 033 T009: `LifeEventRow` -- a declared life event, as a row in the year page's Highlights
 * list. FR-011: "A life event has no picture and no controls."
 *
 * <p>
 * A fact the person entered themselves, never a guess dressed up as one -- unlike `MomentRow`
 * and `TripRow`, it carries no thumbnail and no interactive element at all (no `Touchable*`),
 * matching the web's own declared-life-event row in `LifelineYearPage.jsx`, which renders a
 * plain, unpressable `<div>`. Its reason chip is always "Life event", never computed from
 * `highlight.reason` the way `MomentRow`'s own is -- a declared life event has no other reason
 * to report, the same way the web's inline row hardcodes
 * `TIMELINE_REASON_CHIP_LABELS.lifeEvent` rather than calling `reasonChipText`.
 * </p>
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { formatMomentDate } from './timelineModel';
import { TIMELINE_REASON_CHIP_LABELS } from './timelineWording';

export default function LifeEventRow({ event }) {
  const safeEvent = event || {};
  const when = formatMomentDate(safeEvent.date, safeEvent.precision);

  return (
    <View style={styles.row} testID="life-event-row">
      <Text style={styles.text}>{safeEvent.title}</Text>
      <View style={styles.meta}>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{TIMELINE_REASON_CHIP_LABELS.lifeEvent}</Text>
        </View>
        {!!when && <Text style={styles.when}>{when}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 10,
  },
  text: {
    color: '#E8EEF7',
    fontSize: 14,
    fontWeight: '600',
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
