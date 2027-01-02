/**
 * 110 T007 (FR-015): the small name label shown while an icon is held. The parent spreads
 * `handlers` on the icon's Pressable (`onLongPress` shows, `onPressOut` hides; a short tap is
 * untouched) and draws `<IconName visible label={accessibilityLabel} />` beside it. The icon
 * already carries its name for screen readers, so the label is hidden from accessibility.
 * 110 T008: `align="end"` holds the label to the icon's right edge instead of centring it, for a
 * right-hand header item whose centred label would run off the screen.
 * 110 final review fix 1: on iOS and Android an absolutely placed child with no width is held to
 * its parent's width, and the parents here are 32pt icon columns, so a one-line "Notifications"
 * was cut to "N…". The label therefore sits in a wide, see-through band (BAND_WIDTH) hung below
 * the icon: centred under it, or with `align="end"` held to its right edge. The visible box inside
 * the band is only as wide as its text.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useFrameColours } from './useFrameColours';

const BAND_WIDTH = 160;

const layout = {
  band: { position: 'absolute', top: '100%', marginTop: 4, width: BAND_WIDTH, zIndex: 10 },
  box: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, maxWidth: BAND_WIDTH },
  text: { fontSize: 12, fontWeight: '600' },
  centre: { alignSelf: 'center', alignItems: 'center' },
  end: { right: 0, alignItems: 'flex-end' },
};

export function useIconName() {
  const [visible, setVisible] = useState(false);
  const show = useCallback(() => setVisible(true), []);
  const hide = useCallback(() => setVisible(false), []);
  const handlers = useMemo(() => ({ onLongPress: show, onPressOut: hide }), [show, hide]);
  return { visible, handlers };
}

export function IconName({ visible, label, align = 'center' }) {
  const { panel } = useFrameColours();
  if (!visible || !label) return null;
  return (
    <View
      testID="frame-icon-name"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[layout.band, align === 'end' ? layout.end : layout.centre]}
    >
      <View testID="frame-icon-name-box" style={[layout.box, { backgroundColor: panel.solid, borderColor: panel.line }]}>
        <Text numberOfLines={1} style={[layout.text, { color: panel.text }]}>{label}</Text>
      </View>
    </View>
  );
}

export default IconName;
