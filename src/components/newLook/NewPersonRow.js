/**
 * 088 T007: one person in a New list: circle, name (13px semibold), a second line (11px at 75%),
 * optional extra, star, three dots and chevron; `children` is the inline area under the row.
 * It draws no card surface (the host wraps it in `Card`). `displayName` (default `name`) is the
 * name shown; `name` stays the full name in the row's and the dots' accessible names. The row, the star and the dots each do
 * only their own action. `hint` (092, optional string) is the row button's accessibility hint, for details a host
 * draws under the row. A selected row has the selected fill and the strong edge, unless
 * `selectedSurface={false}` (092: the host's selected `Card` is the highlight, so the row only
 * reports the selected state and draws no second surface inside it).
 * 111 T005: `branch` (optional) draws the Branch tab's sizes: min 56 high; circle 38 (34 when `small`, the
 * existing child signal) as photo or white initials on a solid accent circle, 8 after it; name 15/20
 * semibold and second line 12.5/17 secondary, both wrapping and never cut; star and dots 20 visible,
 * each in its own 44 (iOS) / 48 (Android) column; padded 8 top and bottom (111 T016); inline actions padded 8.
 * Absent, nothing changes.
 */
import React, { cloneElement, isValidElement } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { NewInitialsCircle } from './NewInitialsCircle';
import { ChevronRightIcon, VerticalDotsIcon } from './icons';

const branchLayout = {
  // 111 T016: 8 top and bottom, as the approved pictures (a 3-line child row is 70); without `branch`, today's 6.
  main: { minHeight: 56, gap: 8, paddingVertical: 8 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  second: { fontSize: 12.5, lineHeight: 17 },
  actions: { paddingStart: 8, paddingEnd: 8 },
};
const branchTarget = () => (Platform.OS === 'android' ? 48 : 44);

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
  selectedSurface = true, hint, branch = false,
}) {
  const { panel } = useFrameColours();
  const shown = displayName || name;
  const second = (lines || [])
    .map((part) => (typeof part === 'string' ? part.trim() : part))
    .filter(Boolean)
    .join(' \u00b7 ');
  const label = [you ? `${name} (you)` : name, second].filter(Boolean).join(', ');
  const surface = selected && selectedSurface ? [layout.selected, { backgroundColor: panel.selected, borderColor: panel.strongEdge }] : null;

  const { secondary, accent } = panel;
  const target = branchTarget();
  const circle = branch
    ? <NewInitialsCircle name={name} uri={uri} size={small ? 34 : 38} solid />
    : <NewInitialsCircle name={name} uri={uri} size={small ? 26 : 32} />;
  const body = (
    <>
      {circle}
      <View style={layout.body}>
        {hideName ? null : (
          <Text testID="new-person-name" style={[layout.name, branch && branchLayout.name, { color: panel.text }]}>
            {you ? `${shown} (you)` : shown}
          </Text>
        )}
        {second ? (
          <Text
            testID={lineTestID || 'new-person-lines'}
            numberOfLines={branch ? undefined : 2}
            style={branch ? [branchLayout.second, { color: secondary }] : [layout.second, { color: panel.text }]}
          >
            {second}
          </Text>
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
            style={[layout.main, branch && branchLayout.main]}
          >
            {body}
          </Pressable>
        ) : (
          <View style={[layout.main, branch && branchLayout.main]}>{body}</View>
        )}
        {branch && star ? (
          <View testID="new-person-star-column" style={{ width: target, minHeight: target, alignItems: 'center', justifyContent: 'center' }}>
            {isValidElement(star)
              ? cloneElement(star, { style: { minWidth: target, minHeight: target }, glyphByState: { off: { fontSize: 20, color: secondary }, on: { fontSize: 20, color: accent } } })
              : star}
          </View>
        ) : star}
        {onDots ? (
          <Pressable
            testID="new-person-dots"
            accessibilityRole="button"
            accessibilityLabel={`More options for ${name}`}
            onPress={onDots}
            style={branch ? { width: target, height: target, alignItems: 'center', justifyContent: 'center' } : layout.dots}
          >
            {branch ? <VerticalDotsIcon size={20} color={secondary} /> : <VerticalDotsIcon color={panel.text} />}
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
      {branch && children ? <View testID="new-person-actions" style={branchLayout.actions}>{children}</View> : children}
    </View>
  );
}

export default NewPersonRow;
