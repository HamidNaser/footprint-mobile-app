/**
 * 084 T012: the round icon button of the heading row (contract section 4).
 *
 * A 32px circle with a 1px line border on the card colour, holding a plain line icon (stroke 1.8)
 * in strong (Dark: the text colour). A hit slop lifts the touch area to 44. `label` is the
 * accessible name, so a count belongs in it ("Requests, 2 waiting"). `badge` draws a count at the
 * top right. Colours depend on the look, so they are inline style objects.
 */
import React, { useCallback } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useLook } from '../../theme/LookProvider';
import { useFrameColours } from './useFrameColours';
import { IconName, useIconName } from './IconName';

const SIZE = 32;
const SLOP = 6; // 32 + 6 + 6 = 44
const HIT_SLOP = { top: SLOP, bottom: SLOP, left: SLOP, right: SLOP };
const ICON_SIZE = 18;
const STROKE = 1.8;

const layout = {
  button: {
    width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  badge: {
    position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9,
    paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center',
  },
  // 110 T009: the name hangs below the button, so the wrapper sits above later siblings.
  wrap: { position: 'relative', zIndex: 20 },
  badgeText: { fontSize: 10, fontWeight: '700', lineHeight: 12 },
};

// 111 T004: `platformTarget` lifts the hit area to 44 on iOS and 48 on Android; `iconSize` sets the glyph.
const PLATFORM_TARGET = { ios: 44, android: 48 };

export function RoundIconButton({ label, renderIcon, onPress, badge, onLongPress, nameAlign = 'center', iconSize = ICON_SIZE, platformTarget = false }) {
  const colours = useFrameColours();
  const { look } = useLook();
  const { panel, te } = colours;
  const iconColour = look === 'dark' ? panel.text : panel.strong;
  const { visible, handlers } = useIconName();
  const longPress = useCallback((e) => { handlers.onLongPress(); if (onLongPress) onLongPress(e); }, [handlers, onLongPress]);
  const target = platformTarget ? (PLATFORM_TARGET[Platform.OS] ?? PLATFORM_TARGET.android) : null;
  const hitSlop = target ? (() => { const s = (target - SIZE) / 2; return { top: s, bottom: s, left: s, right: s }; })() : HIT_SLOP;
  const showBadge = badge !== undefined && badge !== null && badge !== false && badge !== 0;

  return (
    <View style={layout.wrap}>
    <Pressable
      testID="round-icon-button"
      onPress={onPress}
      onLongPress={longPress}
      onPressOut={handlers.onPressOut}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[layout.button, { borderColor: panel.line, backgroundColor: panel.card[0] }]}
    >
      {renderIcon({ color: iconColour, size: iconSize, strokeWidth: STROKE })}
      {showBadge ? (
        <View
          testID="round-icon-button-badge"
          style={[layout.badge, { backgroundColor: panel.strong }]}
        >
          <Text style={[layout.badgeText, { color: te.onFilledPill }]}>{String(badge)}</Text>
        </View>
      ) : null}
    </Pressable>
    <IconName visible={visible} label={label} align={nameAlign} />
    </View>
  );
}

export default RoundIconButton;
