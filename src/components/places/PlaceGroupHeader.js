/**
 * PlaceGroupHeader -- a country / state / city heading row in the Places tree.
 * Shows an open/closed marker, the name and the memory count; tapping toggles it.
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { PRIMARY_COLOR, TEXT_COLOR, BORDER_COLOR, placesStyles } from './placesTheme';

const LEVEL_STYLES = [
  { fontSize: 18, fontWeight: '700', inset: 0 }, // country
  { fontSize: 16, fontWeight: '600', inset: 6 }, // state
  { fontSize: 15, fontWeight: '500', inset: 12 }, // city
];

export default function PlaceGroupHeader({ name, count, level = 0, expanded = false, onPress, testID }) {
  const lv = LEVEL_STYLES[Math.min(Math.max(level, 0), LEVEL_STYLES.length - 1)];
  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`${name}, ${count} ${count === 1 ? 'memory' : 'memories'}`}
      style={[styles.row, { paddingLeft: lv.inset }]}
    >
      <Text style={styles.marker}>{expanded ? '▼' : '▶'}</Text>
      <Text style={[styles.name, { fontSize: lv.fontSize, fontWeight: lv.fontWeight }]} numberOfLines={1}>
        {name}
      </Text>
      <View style={placesStyles.memoryBadge}>
        <Text style={placesStyles.memoryBadgeText}>{count}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingRight: 4,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
  },
  marker: { width: 22, fontSize: 12, color: PRIMARY_COLOR },
  name: { flex: 1, color: TEXT_COLOR },
});
