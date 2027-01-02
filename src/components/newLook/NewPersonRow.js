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
 * 126 T003: `everyone` (optional) draws Family › Everyone's rows, with the sizes the host passes
 * (`useEveryoneSizes()`): `{ circle, inset, name, second, rowStyle, iconColour, iconSize, target, marker }`.
 * The circle is `circle` (today's initials circle); `rowStyle` is added to the tappable main area
 * (which can shrink: `minWidth: 0`); `name` / `second` are text styles over primary / secondary text,
 * with no line limit; the text block's gap is 0; star, dots and chevron each sit in a `target` column
 * with `iconSize` icons in `iconColour` (the starred star in the accent). Selected, the row is filled
 * `panel.selected` with no outline, and a decorative 3-wide `marker` bar sits at logical start 4,
 * 8 from top and bottom, taking no space and no touches. Children are padded `inset` on both sides.
 * The outer row may wrap, so a host can drop the trailing band below (`flexBasis` in `rowStyle`).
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

const everyoneLayout = {
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', minWidth: 0 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  body: { flex: 1, gap: 0, minWidth: 0 },
  marker: { position: 'absolute', start: 4, top: 8, bottom: 8, width: 3, borderRadius: 1.5 },
};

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
  selectedSurface = true, hint, branch = false, everyone,
}) {
  const { panel } = useFrameColours();
  const shown = displayName || name;
  const second = (lines || [])
    .map((part) => (typeof part === 'string' ? part.trim() : part))
    .filter(Boolean)
    .join(' \u00b7 ');
  const label = [you ? `${name} (you)` : name, second].filter(Boolean).join(', ');
  const { secondary, accent } = panel;
  const ev = everyone || null;
  let surface = selected && selectedSurface ? [layout.selected, { backgroundColor: panel.selected, borderColor: panel.strongEdge }] : null;
  if (ev) surface = selected && selectedSurface ? { backgroundColor: panel.selected } : null;

  const target = ev ? ev.target : branchTarget();
  const iconSize = ev ? ev.iconSize : 20;
  const iconColour = ev ? ev.iconColour : secondary;
  const sized = branch || !!ev;
  const mainStyle = ev ? [everyoneLayout.main, ev.rowStyle] : [layout.main, branch && branchLayout.main];
  const nameStyle = ev ? [{ color: panel.text }, ev.name] : [layout.name, branch && branchLayout.name, { color: panel.text }];
  let secondStyle = branch ? [branchLayout.second, { color: secondary }] : [layout.second, { color: panel.text }];
  if (ev) secondStyle = [{ color: secondary }, ev.second];
  const column = { width: target, height: target, alignItems: 'center', justifyContent: 'center' };
  const circle = ev
    ? <NewInitialsCircle name={name} uri={uri} size={ev.circle} />
    : branch
    ? <NewInitialsCircle name={name} uri={uri} size={small ? 34 : 38} solid />
    : <NewInitialsCircle name={name} uri={uri} size={small ? 26 : 32} />;
  const body = (
    <>
      {circle}
      <View style={ev ? everyoneLayout.body : layout.body}>
        {hideName ? null : (
          <Text testID="new-person-name" style={nameStyle}>
            {you ? `${shown} (you)` : shown}
          </Text>
        )}
        {second ? (
          <Text
            testID={lineTestID || 'new-person-lines'}
            numberOfLines={sized ? undefined : 2}
            style={secondStyle}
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
      {ev && selected ? (
        <View
          testID="new-person-marker"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[everyoneLayout.marker, { backgroundColor: ev.marker }]}
        />
      ) : null}
      <View style={ev ? everyoneLayout.row : layout.row}>
        {onPress ? (
          <Pressable
            testID="new-person-press"
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={hint}
            accessibilityState={{ selected: !!selected }}
            onPress={onPress}
            style={mainStyle}
          >
            {body}
          </Pressable>
        ) : (
          <View style={mainStyle}>{body}</View>
        )}
        {sized && star ? (
          <View testID="new-person-star-column" style={{ width: target, minHeight: target, alignItems: 'center', justifyContent: 'center' }}>
            {isValidElement(star)
              ? cloneElement(star, { style: { minWidth: target, minHeight: target }, glyphByState: { off: { fontSize: iconSize, color: iconColour }, on: { fontSize: iconSize, color: accent } } })
              : star}
          </View>
        ) : star}
        {onDots ? (
          <Pressable
            testID="new-person-dots"
            accessibilityRole="button"
            accessibilityLabel={`More options for ${name}`}
            onPress={onDots}
            style={sized ? column : layout.dots}
          >
            {sized ? <VerticalDotsIcon size={iconSize} color={iconColour} /> : <VerticalDotsIcon color={panel.text} />}
          </Pressable>
        ) : null}
        {chevron ? (
          onPress ? (
            <Pressable testID="new-person-chevron" onPress={onPress} importantForAccessibility="no" style={ev ? column : layout.dots}>
              {ev ? <ChevronRightIcon size={iconSize} color={iconColour} /> : <ChevronRightIcon color={panel.text} />}
            </Pressable>
          ) : (
            ev ? <View style={column}><ChevronRightIcon size={iconSize} color={iconColour} /></View> : <ChevronRightIcon color={panel.text} />
          )
        ) : null}
      </View>
      {ev && children ? <View testID="new-person-actions" style={{ paddingHorizontal: ev.inset }}>{children}</View> : null}
      {!ev && branch && children ? <View testID="new-person-actions" style={branchLayout.actions}>{children}</View> : null}
      {!ev && !branch ? children : null}
    </View>
  );
}

export default NewPersonRow;
