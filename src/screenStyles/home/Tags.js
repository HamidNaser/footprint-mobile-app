/**
 * 086 T015 (FR-021, FR-038, FR-044; US2-2): the tags above the New Home list.
 *
 * One tag per restriction, as `filterTags` gives them (`{kind, label}`): the option ("Family ✕")
 * and the chosen people ("Sarah, Priya ✕" / "3 people ✕"). Tapping a tag calls `onRemove(kind)`.
 * Each tag is a button with an accessible name and a 44 touch area (24 high + 10 above and below).
 * No tags: nothing drawn.
 *
 * Look (FR-038): muted fill, 10px corners, 5px 11px padding, 11px semibold. The frame's `Pill` has
 * other corners and padding (12px, 0 10px) and no accessible name, so the tag is drawn here with
 * the same colours (`panel.mutedPill`, `panel.text`).
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../frame/useFrameColours';
import { homeRemoveTag } from './wording';

const HIT_SLOP = { top: 10, bottom: 10, left: 4, right: 4 };

const layout = {
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 8 },
  tag: {
    minHeight: 24, minWidth: 36, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 11,
    alignItems: 'center', justifyContent: 'center',
  },
  label: { fontSize: 11, fontWeight: '600' },
};

export function Tags({ tags, onRemove }) {
  const { panel } = useFrameColours();
  if (!tags || tags.length === 0) return null;
  return (
    <View testID="home-tags" style={layout.row}>
      {tags.map(({ kind, label }) => (
        <Pressable
          key={kind}
          testID={`home-tag-${kind}`}
          onPress={() => onRemove(kind)}
          hitSlop={HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel={homeRemoveTag(label)}
          style={[layout.tag, { backgroundColor: panel.mutedPill }]}
        >
          <Text testID={`home-tag-label-${kind}`} numberOfLines={1} style={[layout.label, { color: panel.text }]}>
            {`${label} ✕`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export default Tags;
