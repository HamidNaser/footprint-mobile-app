/**
 * 084 T013: a row inside a card (contract section 4): optional leading node, a 13px semibold
 * title, an optional 11px subtitle at 75%, optional trailing node; padding 6x8, gap 9. At least
 * 44 high and a button when it has `onPress`.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from './useFrameColours';

const layout = {
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 8, gap: 9 },
  body: { flex: 1 },
  title: { fontSize: 13, fontWeight: '600' },
  subtitle: { fontSize: 11 },
};

export function Row({ leading, title, subtitle, trailing, tone = 'panel', onPress }) {
  const colours = useFrameColours();
  const isTe = tone === 'te';
  const set = isTe ? colours.te : colours.panel;
  const subtitleStyle = isTe ? { color: set.quiet } : { color: set.text, opacity: 0.75 };

  const content = (
    <>
      {leading}
      <View style={layout.body}>
        <Text testID="frame-row-title" numberOfLines={1} style={[layout.title, { color: set.text }]}>{title}</Text>
        {subtitle ? (
          <Text testID="frame-row-subtitle" numberOfLines={1} style={[layout.subtitle, subtitleStyle]}>{subtitle}</Text>
        ) : null}
      </View>
      {trailing}
    </>
  );

  if (onPress) {
    return (
      <Pressable testID="frame-row" accessibilityRole="button" onPress={onPress} style={[layout.row, { minHeight: 44 }]}>
        {content}
      </Pressable>
    );
  }
  return <View testID="frame-row" style={layout.row}>{content}</View>;
}

export default Row;
