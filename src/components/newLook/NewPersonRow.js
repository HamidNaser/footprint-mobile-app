/**
 * 088 T007: one person in a New list: circle, name (13px semibold), a second line (11px at 75%),
 * optional extra, star, three dots and chevron; `children` is the inline area under the row.
 * It draws no card surface (the host wraps it in `Card`). `displayName` (default `name`) is the
 * name shown; `name` stays the full name in the row's and the dots' accessible names. The row, the star and the dots each do
 * only their own action. `hint` (092, optional string) is the row button's accessibility hint, for details a host
 * draws under the row. A selected row has the selected fill and the strong edge, unless
 * `selectedSurface={false}` (092: the host's selected `Card` is the highlight, so the row only
 * reports the selected state and draws no second surface inside it).
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { NewInitialsCircle } from './NewInitialsCircle';
import { ChevronRightIcon, VerticalDotsIcon } from './icons';

const layout = {
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, paddingVertical: 6, paddingHorizontal: 8 },
  body: { flex: 1 },
  name: { fontSize: 13, fontWeight: '600' },
  second: { fontSize: 11, opacity: 0.75 },
  dots: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  selected: { borderWidth: 1, borderRadius: 8 },
};

export function NewPersonRow({
  name, displayName, uri, you, lines, extra, star, onDots, selected, onPress, chevron, small, children, hideName, lineTestID,
  selectedSurface = true, hint,
}) {
  const { panel } = useFrameColours();
  const shown = displayName || name;
  const second = (lines || [])
    .map((part) => (typeof part === 'string' ? part.trim() : part))
    .filter(Boolean)
    .join(' \u00b7 ');
  const label = [you ? `${name} (you)` : name, second].filter(Boolean).join(', ');
  const surface = selected && selectedSurface ? [layout.selected, { backgroundColor: panel.selected, borderColor: panel.strongEdge }] : null;

  const body = (
    <>
      <NewInitialsCircle name={name} uri={uri} size={small ? 26 : 32} />
      <View style={layout.body}>
        {hideName ? null : (
          <Text testID="new-person-name" style={[layout.name, { color: panel.text }]}>
            {you ? `${shown} (you)` : shown}
          </Text>
        )}
        {second ? (
          <Text testID={lineTestID || 'new-person-lines'} numberOfLines={2} style={[layout.second, { color: panel.text }]}>{second}</Text>
        ) : null}
        {extra}
      </View>
    </>
  );

  return (
    <View testID="new-person-row" style={surface}>
      <View style={layout.row}>
        {onPress ? (
          <Pressable
            testID="new-person-press"
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={hint}
            accessibilityState={{ selected: !!selected }}
            onPress={onPress}
            style={layout.main}
          >
            {body}
          </Pressable>
        ) : (
          <View style={layout.main}>{body}</View>
        )}
        {star}
        {onDots ? (
          <Pressable
            testID="new-person-dots"
            accessibilityRole="button"
            accessibilityLabel={`More options for ${name}`}
            onPress={onDots}
            style={layout.dots}
          >
            <VerticalDotsIcon color={panel.text} />
          </Pressable>
        ) : null}
        {chevron ? (
          onPress ? (
            <Pressable testID="new-person-chevron" onPress={onPress} importantForAccessibility="no" style={layout.dots}>
              <ChevronRightIcon color={panel.text} />
            </Pressable>
          ) : (
            <ChevronRightIcon color={panel.text} />
          )
        ) : null}
      </View>
      {children}
    </View>
  );
}

export default NewPersonRow;
