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
 *
 * <h3>036 T030: `ownerName`, for a list of more than one person</h3>
 * <p>
 * On a person's own year page every row is that one person's, so naming them on each would say
 * nothing -- and nothing is what this row draws when no `ownerName` is given, which is the only
 * thing Generations ever passes (FR-031, SC-007: that page is unchanged). Same year's list mixes
 * three people's rows together, and its approved states put the owner's name <b>first on this
 * meta line</b>, after the chip and before the date: "Life event · You · 4 Mar".
 * </p>
 *
 * <h3>036 T030 fix round 1: no place on this row, deliberately</h3>
 * <p>
 * `MomentRow` and `TripRow` gained a second optional prop in that round, `placeName`, drawn last
 * on the meta line ("You · 8 Jan · Amman"). <b>This row did not, and must not.</b> The approved
 * prototype's own row builder excludes a life event's place by an explicit guard --
 * {@code (m.place && !m.life ? ' · ' + PLACES[m.place][0] : '')}, `phone.html`'s `row()` -- and
 * the picture agrees: `phone-relative-actions.png` draws "Life event · You · 4 Mar", with no
 * place, beside "A gathering of 11 · Sami · 9 Mar · Zarqa", which has one. The row is a fact the
 * person entered themselves (FR-011: "no picture and no controls"), and a declared life event
 * carries no resolved `location` on the read to draw even if it were wanted.
 * </p>
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { formatMomentDate } from './timelineModel';
import { TIMELINE_REASON_CHIP_LABELS } from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';

export default function LifeEventRow({ event, ownerName = '' }) {
  const styles = useStyles();
  const safeEvent = event || {};
  const when = formatMomentDate(safeEvent.date, safeEvent.precision);

  return (
    <View style={styles.row} testID="life-event-row">
      <Text style={styles.text}>{safeEvent.title}</Text>
      <View style={styles.meta}>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{TIMELINE_REASON_CHIP_LABELS.lifeEvent}</Text>
        </View>
        {!!ownerName && (
          <Text style={styles.owner} numberOfLines={1} testID="life-event-row-owner">
            {ownerName}
          </Text>
        )}
        {!!when && <Text style={styles.when}>{when}</Text>}
      </View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  row: {
    paddingVertical: 10,
  },
  text: {
    color: p.timelineText,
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
}));
