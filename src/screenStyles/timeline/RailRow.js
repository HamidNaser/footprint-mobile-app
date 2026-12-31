/**
 * 094 T006 (FR-010, FR-022, FR-025, FR-027; brief "Row"): one row of the New Timeline lists
 * (Generations, Same year, Same age).
 *
 * Columns 12 | 46 | rest, gap 4, 8 below, flex widths:
 * - rail: a dot (8, cover colour, left 2, top 14) on one continuous 1.5px rail at x 5 in the
 *   chosen edge at 45%. The rail starts at the first row's dot (18) and ends at the last row's dot
 *   (18): `isFirst` / `isLast` choose which half segments this row draws (an only row has none).
 * - period: a pill with the year or age number alone (13px 700, padding 3/6, corners 8) and the
 *   count chip under it.
 * - card: the frame's `Card tone="te"` (1.5 border, 11 corners, soft shadow), padding 4, holding
 *   `children` (GenerationRow's pictures, CompareRow's cells).
 * `chosen` (the year or age last opened): selected card, chosen edge, shadow 0 3 10 cover at 24%,
 * filled pill and chip. With `onPress` the whole row is one button carrying the given label.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { CountChip } from './CountChip';

const DOT_CENTRE = 18;

/** The row's column widths, gap and card padding -- exported so the choose face row
 * (`FaceRow`, 094 T016) stands its faces over the card columns from these same numbers. */
export const RAIL_ROW = Object.freeze({ rail: 12, period: 46, gap: 4, cardPadding: 4 });

const layout = {
  row: { flexDirection: 'row', alignItems: 'stretch', gap: RAIL_ROW.gap },
  railColumn: { width: RAIL_ROW.rail, alignSelf: 'stretch' },
  rail: { position: 'absolute', left: 5, width: 1.5, opacity: 0.45 },
  dot: { position: 'absolute', left: 2, top: 14, width: 8, height: 8, borderRadius: 4 },
  periodColumn: { width: RAIL_ROW.period, alignItems: 'center', paddingTop: 7, gap: 4 },
  pill: { alignSelf: 'stretch', alignItems: 'center', borderRadius: 8, paddingVertical: 3, paddingHorizontal: 6 },
  pillLabel: { fontSize: 13, fontWeight: '700' },
  cardColumn: { flex: 1, minWidth: 0, paddingBottom: 8 },
  card: { padding: RAIL_ROW.cardPadding },
  chosenShadow: { shadowOpacity: 0.24, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
};

function railSpan(isFirst, isLast) {
  if (isFirst && isLast) return null;
  if (isFirst) return { top: DOT_CENTRE, bottom: 0 };
  if (isLast) return { top: 0, height: DOT_CENTRE };
  return { top: 0, bottom: 0 };
}

export function RailRow({
  period,
  count,
  chosen = false,
  isFirst = false,
  isLast = false,
  onPress,
  disabled,
  testID = 'timeline-rail-row',
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  children,
}) {
  const { te } = useFrameColours();
  const cover = te.shadow.shadowColor; // the cover colour, as the frame cleaned it
  const span = railSpan(isFirst, isLast);

  const content = (
    <>
      <View testID="timeline-rail-column" style={layout.railColumn}>
        {span ? (
          <View testID="timeline-rail-segment" style={[layout.rail, span, { backgroundColor: te.chosenEdge }]} />
        ) : null}
        <View testID="timeline-rail-dot" style={[layout.dot, { backgroundColor: cover }]} />
      </View>
      <View testID="timeline-period-column" style={layout.periodColumn}>
        <View testID="timeline-period-pill" style={[layout.pill, { backgroundColor: chosen ? te.filledPill : te.pill }]}>
          <Text
            testID="timeline-period-label"
            numberOfLines={1}
            style={[layout.pillLabel, { color: chosen ? te.onFilledPill : te.text }]}
          >
            {String(period)}
          </Text>
        </View>
        <CountChip count={count} chosen={chosen} />
      </View>
      <View testID="timeline-card-column" style={layout.cardColumn}>
        <Card tone="te" selected={chosen} style={[layout.card, chosen ? layout.chosenShadow : null]}>
          {children}
        </Card>
      </View>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={accessibilityState}
        disabled={disabled}
        onPress={onPress}
        style={layout.row}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
      style={layout.row}
    >
      {content}
    </View>
  );
}

export default RailRow;
