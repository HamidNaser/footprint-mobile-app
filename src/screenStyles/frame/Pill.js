/**
 * 084 T013: a small label pill (contract section 4). `variant`: `muted` (the soft pill),
 * `filled` (the chosen one: strong, white text) or `empty` (an open slot). Panel and Timeline/Events
 * sets. With `onPress` it is a button whose touch area is at least 44.
 * 102 T015: an optional `accessibilityLabel` for a button that is spoken in more words than it
 * shows ("Show all 1,248 untold stories"); absent, the button is exactly as before.
 * 102 T024 (FR-021): an optional `wrap` lets the label wrap under large system text instead of
 * ending in "…" (the New Journal's "Show all 1,248"); absent, one line as before.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from './useFrameColours';

const SLOP = 10; // 24 + 10 + 10 = 44
const HIT_SLOP = { top: SLOP, bottom: SLOP, left: SLOP, right: SLOP };
const layout = {
  pill: { minHeight: 24, minWidth: 24, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, fontWeight: '600' },
  wrapLabel: { textAlign: 'center', flexShrink: 1 },
};

function pillColours(colours, tone, variant) {
  const { te, panel, transparent } = colours;
  if (tone === 'te') {
    if (variant === 'filled') return { fill: te.filledPill, text: te.onFilledPill };
    if (variant === 'empty') return { fill: te.emptySlot, text: te.quiet };
    return { fill: te.pill, text: te.text };
  }
  if (variant === 'filled') return { fill: panel.strong, text: te.onFilledPill };
  if (variant === 'empty') return { fill: transparent, text: panel.text, border: panel.line };
  return { fill: panel.mutedPill, text: panel.text };
}

export function Pill({ label, variant = 'muted', tone = 'panel', onPress, accessibilityLabel, wrap = false }) {
  const colours = useFrameColours();
  const c = pillColours(colours, tone, variant);
  const style = [
    layout.pill,
    { backgroundColor: c.fill },
    c.border ? { borderWidth: 1, borderColor: c.border } : null,
  ];
  const text = (
    <Text
      testID="frame-pill-label"
      {...(wrap ? null : { numberOfLines: 1 })}
      style={[layout.label, wrap ? layout.wrapLabel : null, { color: c.text }]}
    >
      {label}
    </Text>
  );
  if (onPress) {
    return (
      <Pressable testID="frame-pill" accessibilityRole="button" {...(accessibilityLabel ? { accessibilityLabel } : null)} onPress={onPress} hitSlop={HIT_SLOP} style={style}>
        {text}
      </Pressable>
    );
  }
  return <View testID="frame-pill" style={style}>{text}</View>;
}

export default Pill;
