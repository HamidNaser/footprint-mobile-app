/**
 * "Added later": a small dot and the words, beside a typed or spoken piece written more than
 * 2 calendar days after the memory's day (046 FR-013). The wording is the spec's.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export const ADDED_LATER_TEXT = 'Added later';
const DEFAULT_COLOR = '#8E8E93';

export default function AddedLaterMark({ color = DEFAULT_COLOR, style }) {
  return (
    <View
      testID="added-later-mark"
      style={[styles.row, style]}
      accessible
      accessibilityLabel={ADDED_LATER_TEXT}
    >
      <View testID="added-later-dot" style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{ADDED_LATER_TEXT}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 2, marginBottom: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  text: { fontSize: 12 },
});
