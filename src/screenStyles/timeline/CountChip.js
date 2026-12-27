/**
 * 094 T006 (FR-011, FR-022, FR-025; brief "Row"): the count chip under a year or age. A small line
 * picture and the number: 11px, corners 9, padding 1/7, gap 4, pill colour with the text colour;
 * `chosen` fills it (filled pill, white). A total of 0 (or null, not ready) has no chip.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { useFrameColours } from '../frame/useFrameColours';
import { PictureIcon } from './icons';

const layout = {
  chip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 4,
    borderRadius: 9, paddingVertical: 1, paddingHorizontal: 7,
  },
  label: { fontSize: 11 },
};

export function CountChip({ count, chosen = false }) {
  const { te } = useFrameColours();
  if (!(typeof count === 'number' && count > 0)) return null;
  const fill = chosen ? te.filledPill : te.pill;
  const ink = chosen ? te.onFilledPill : te.text;
  return (
    <View testID="timeline-count-chip" style={[layout.chip, { backgroundColor: fill }]}>
      <PictureIcon color={ink} size={11} />
      <Text testID="timeline-count-chip-label" numberOfLines={1} style={[layout.label, { color: ink }]}>
        {String(count)}
      </Text>
    </View>
  );
}

export default CountChip;
