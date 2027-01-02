/**
 * 084 T013: the card (contract section 4; brief "Exact look").
 *
 * `tone='panel'` (Home, Journal, Family, Friends): 1px line border, 8px corners, the 5% shadow,
 * vertical gradient from the card colours. `tone='te'` (Timeline, Events): 1.5px border, 11px
 * corners, the Timeline/Events shadow (plus `elevation` so Android draws one). `open` uses the
 * open gradient and the strong edge; `selected` the selected fill and the strong edge. With
 * `onPress` the card is a button of at least 44. On Dark every colour is a dark one.
 */
import React from 'react';
import { Pressable, View } from 'react-native';

import { useFrameColours } from './useFrameColours';
import { Gradient } from './Gradient';

const SHAPE = {
  panel: { borderWidth: 1, borderRadius: 8 },
  te: { borderWidth: 1.5, borderRadius: 11, elevation: 1 },
};

export function Card({ tone = 'panel', open = false, selected = false, onPress, style, radius, children }) {
  const colours = useFrameColours();
  const isTe = tone === 'te';
  const set = isTe ? colours.te : colours.panel;
  // 110 T011: an optional `radius` (Home's rows use 14); the gradient follows it.
  const baseShape = SHAPE[isTe ? 'te' : 'panel'];
  const shape = radius === undefined ? baseShape : { ...baseShape, borderRadius: radius };
  const edge = isTe ? set.chosenEdge : set.strongEdge;
  const line = isTe ? set.border : set.line;

  const look = {
    ...shape,
    ...(isTe ? set.shadow : colours.shadow),
    borderColor: open || selected ? edge : line,
    ...(selected ? { backgroundColor: set.selected } : null),
  };
  const gradient = selected ? null : (
    <Gradient colors={open && !isTe ? set.openCard : set.card} radius={shape.borderRadius - shape.borderWidth} />
  );

  if (onPress) {
    return (
      <Pressable
        testID="frame-card"
        accessibilityRole="button"
        onPress={onPress}
        style={[look, { minHeight: 44 }, style]}
      >
        {gradient}
        {children}
      </Pressable>
    );
  }
  return (
    <View testID="frame-card" style={[look, style]}>
      {gradient}
      {children}
    </View>
  );
}

export default Card;
