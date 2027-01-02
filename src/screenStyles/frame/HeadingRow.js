/**
 * 084 T012: the heading row (contract section 4): the heading in 10.5px bold capitals with
 * letter spacing .16em, an optional note, round icon buttons (`actions` are `RoundIconButton`
 * props) and optional `children`. The row keeps its height with no actions.
 * 110 final review fix 2: zIndex orders siblings only, so the row itself stacks above the content
 * after it; otherwise an action's long-press name (hung below the row) is hidden under it on native.
 * 126 final review fix 1 (FR-003): with `largeTitle` the row wraps. The text block grows and shrinks
 * from a basis of 110 x the system text scale, so on a 320 phone at normal text the buttons stay
 * beside the title, and at large text the cluster moves below it. Without `largeTitle`, unchanged.
 */
import React from 'react';
import { Text, View, useWindowDimensions } from 'react-native';

import { useFrameColours } from './useFrameColours';
import { RoundIconButton } from './RoundIconButton';

const HEADING_SIZE = 10.5;

const layout = {
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingVertical: 4, gap: 9, zIndex: 5 },
  text: { flex: 1 },
  title: { fontSize: HEADING_SIZE, fontWeight: '700', textTransform: 'uppercase', letterSpacing: HEADING_SIZE * 0.16 },
  note: { fontSize: 11, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  // 111 T004: `plain` (the phone's New Family toolbar): sentence case 15/20 semibold, at least 48 high.
  plainRow: { minHeight: 48 },
  plainTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  // 126 T002: with `plain`, the note is a second line under the title, in the secondary colour.
  plainNote: { fontSize: 13, lineHeight: 17, marginTop: 2 },
  // 126 T006: `largeTitle` (the Everyone toolbar, FR-003) draws the plain title at 16/21.
  largeTitle: { fontSize: 16, lineHeight: 21 },
  largeRow: { flexWrap: 'wrap' },
  largeText: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
};
// The title block's basis at normal text (126 final fix 1), scaled by the system text size.
const LARGE_TEXT_BASIS = 110;

export function HeadingRow({ title, note, actions = [], children, plain = false, largeTitle = false }) {
  const { panel } = useFrameColours();
  const { fontScale } = useWindowDimensions();
  const titleStyle = plain ? [layout.plainTitle, largeTitle ? layout.largeTitle : null] : layout.title;
  const rowStyle = [layout.row, plain && layout.plainRow, largeTitle && layout.largeRow].filter(Boolean);
  const textStyle = largeTitle ? [layout.largeText, { flexBasis: LARGE_TEXT_BASIS * (fontScale || 1) }] : layout.text;
  return (
    <View testID="heading-row" style={rowStyle.length === 1 ? layout.row : rowStyle}>
      <View style={textStyle}>
        <Text accessibilityRole="header" testID="heading-row-title" style={[titleStyle, { color: panel.text }]}>
          {title}
        </Text>
        {note ? (
          <Text
            testID="heading-row-note"
            style={plain ? [layout.plainNote, { color: panel.secondary }] : [layout.note, { color: panel.text, opacity: 0.75 }]}
          >
            {note}
          </Text>
        ) : null}
      </View>
      {children}
      {actions.length > 0 ? (
        <View style={layout.actions}>
          {actions.map((action, i) => (
            <RoundIconButton key={action.label} nameAlign={i === actions.length - 1 ? 'end' : undefined} {...action} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default HeadingRow;
