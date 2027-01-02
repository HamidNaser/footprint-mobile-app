/**
 * 110 T007 (FR-015): the small name label shown while an icon is held. The parent spreads
 * `handlers` on the icon's Pressable (`onLongPress` shows, `onPressOut` hides; a short tap is
 * untouched) and draws `<IconName visible label={accessibilityLabel} />` beside it. The icon
 * already carries its name for screen readers, so the label is hidden from accessibility.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useFrameColours } from './useFrameColours';

const layout = {
  box: { position: 'absolute', top: '100%', alignSelf: 'center', marginTop: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, zIndex: 10 },
  text: { fontSize: 12, fontWeight: '600' },
};

export function useIconName() {
  const [visible, setVisible] = useState(false);
  const show = useCallback(() => setVisible(true), []);
  const hide = useCallback(() => setVisible(false), []);
  const handlers = useMemo(() => ({ onLongPress: show, onPressOut: hide }), [show, hide]);
  return { visible, handlers };
}

export function IconName({ visible, label }) {
  const { panel } = useFrameColours();
  if (!visible || !label) return null;
  return (
    <View
      testID="frame-icon-name"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[layout.box, { backgroundColor: panel.solid, borderColor: panel.line }]}
    >
      <Text numberOfLines={1} style={[layout.text, { color: panel.text }]}>{label}</Text>
    </View>
  );
}

export default IconName;
