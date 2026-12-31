/**
 * 094 T013 (FR-010, FR-011, FR-014, FR-025, US2-3; brief "Row" and "Cells"): one Same year or Same
 * age row in the New Timeline.
 *
 * T006's `RailRow` draws the rail, the pill (the year or the age number alone), the chip (`total`,
 * which the list computes with `rowTotals`; this row only draws it) and the card. This file fills
 * the card with today's three cards -- the objects `SameYearYears`' `cardOf` and `sameAgeRows`'
 * `cardOf` already build -- as three cells, 64 high, corners 8, gap 4:
 *
 * | card                                   | drawn as                                  | tap              |
 * |----------------------------------------|-------------------------------------------|------------------|
 * | content, `media`                       | picture, count bottom left                | `onOpenCard`     |
 * | content, no `media`, count > 0         | plain box, quill and count                | `onOpenCard`     |
 * | content, no `media`, no count          | plain box, quill (a life event only)      | `onOpenCard`     |
 * | `notBorn` / `notYet`                   | dashed outline, no fill, today's words    | `onOpenCard`     |
 * | `nothingSaved`                         | plain empty box                           | `onOpenCard`     |
 * | `died`                                 | plain box, today's words                  | `onOpenCard`     |
 * | `loading`                              | plain box, "Loading…"                     | none (the row's) |
 * | `failed`                               | plain box, "Couldn't load · Try again"    | `onRetryPerson`  |
 * | `shown: false` (left out), `dropped`   | blank space, no box                       | the row's        |
 *
 * The words are the card's own `words` (today's wording, unchanged), so a picture-less content
 * cell after the person's death keeps "Died in Y"; with a picture they are hidden, as `YearCard`
 * does today. `yearText` (Same age's real year, "—" included) sits top right. No face marks.
 * The tap routing, testIDs (`same-year-…` / `same-age-…`) and labels are today's rows'.
 * The kind strings of `SameYearGapKind` and `SameAgeGapKind` are the same except `notBorn` /
 * `notYet`, so both are read here without importing either model.
 */
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import DerivativeImage from '../../components/media/DerivativeImage';
import { NEW_TIMELINE_BADGE } from '../../theme/newTimelinePalette';
import { useFrameColours } from '../frame/useFrameColours';
import { RailRow } from './RailRow';
import { PictureIcon, QuillIcon } from './icons';

const CELL_HEIGHT = 64;
/** The gap between the three cells -- exported for the choose face row (`FaceRow`, 094 T016). */
export const CELL_GAP = 4;
const NOT_YET_KINDS = new Set(['notBorn', 'notYet']);
const BLANK_KINDS = new Set(['dropped']);

const layout = {
  cells: { flexDirection: 'row', gap: CELL_GAP },
  slot: { flex: 1, minWidth: 0, height: CELL_HEIGHT },
  cell: { flex: 1, borderRadius: 8, overflow: 'hidden' },
  box: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, paddingHorizontal: 4, gap: 2 },
  picture: { width: '100%', height: '100%' },
  quillLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  count: { fontSize: 11, fontWeight: '700' },
  words: { fontSize: 11, textAlign: 'center' },
};

// The brief's badge (white at 87%, #222 text, 10px 700, corners 7, padding 0 6 / year 0 5) from
// the theme's `NEW_TIMELINE_BADGE`; today's media roles stay for photo overlays (FR-019).
const badgeBase = {
  position: 'absolute', minWidth: 18, alignItems: 'center', justifyContent: 'center',
  paddingVertical: 0, borderRadius: 7, backgroundColor: NEW_TIMELINE_BADGE.fill,
};
const badge = {
  count: { ...badgeBase, left: 4, bottom: 4, flexDirection: 'row', gap: 3, paddingHorizontal: 6 },
  year: { ...badgeBase, right: 4, top: 4, paddingHorizontal: 5 },
  text: { color: NEW_TIMELINE_BADGE.text, fontSize: 10, fontWeight: '700' },
};

/** Today's card label (`SameYearYears` / `SameAgeAges` `cardLabel`). */
function defaultLabel(mode, card, period) {
  const parts = mode === 'sameAge'
    ? [card.label, `age ${period}`]
    : [card.label, String(period)];
  if (card.yearText && (mode === 'sameAge' || card.yearText !== String(period))) parts.push(card.yearText);
  if (card.words) parts.push(card.words);
  else if (Number.isInteger(card.count) && card.count > 0) {
    parts.push(`${card.count} ${card.count === 1 ? 'memory' : 'memories'}`);
  }
  return parts.filter(Boolean).join(', ');
}

function Cell({ card, prefix, te }) {
  const { column } = card;
  const hasCount = Number.isInteger(card.count) && card.count > 0;
  const wordStyle = [layout.words, { color: te.quiet }];

  if (card.kind === 'content' && card.media) {
    return (
      <View testID={`${prefix}-card-${column}`} style={layout.cell}>
        <DerivativeImage media={card.media} style={layout.picture} testID={`${prefix}-picture-${column}`} />
        {hasCount && (
          <View testID={`${prefix}-count-${column}`} style={badge.count} pointerEvents="none">
            <PictureIcon color={NEW_TIMELINE_BADGE.text} size={10} />
            <Text style={[badge.text, { color: NEW_TIMELINE_BADGE.text }]}>{card.count}</Text>
          </View>
        )}
      </View>
    );
  }

  const notYet = NOT_YET_KINDS.has(card.kind);
  const boxColours = notYet
    ? { borderStyle: 'dashed', borderColor: te.border }
    : { backgroundColor: te.emptySlot, borderColor: te.border };

  return (
    <View testID={`${prefix}-card-${column}`} style={[layout.cell, layout.box, boxColours]}>
      {card.kind === 'content' && (
        <View style={layout.quillLine}>
          <QuillIcon color={te.quiet} size={16} />
          {hasCount && (
            <Text testID={`${prefix}-quill-count-${column}`} style={[layout.count, { color: te.quiet }]}>
              {card.count}
            </Text>
          )}
        </View>
      )}
      {!!card.words && <Text style={wordStyle} numberOfLines={3}>{card.words}</Text>}
    </View>
  );
}

export function CompareRow({
  mode = 'sameYear',
  period,
  cards,
  total,
  chosen = false,
  labelFor,
  onOpen,
  onOpenCard,
  onRetryPerson,
  isFirst = false,
  isLast = false,
}) {
  const { te } = useFrameColours();
  const base = mode === 'sameAge' ? 'same-age' : 'same-year';
  const prefix = `${base}-${period}`;

  return (
    <RailRow
      period={period}
      count={total}
      chosen={chosen}
      isFirst={isFirst}
      isLast={isLast}
      onPress={() => onOpen?.(period)}
      testID={`${base}-row-${period}`}
      accessibilityLabel={mode === 'sameAge' ? `Age ${period}` : String(period)}
    >
      <View testID={`${prefix}-cells`} style={layout.cells}>
        {(cards || []).map((card) => {
          const drawn = card.shown && !BLANK_KINDS.has(card.kind);

          // Today's routing: loading has no tap (falls to the row); failed retries only where a
          // retry was given (a Touchable doing nothing would swallow the tap); every other drawn
          // card opens that person.
          const onTap = (() => {
            if (!drawn || card.kind === 'loading') return null;
            if (card.kind === 'failed') {
              return typeof onRetryPerson === 'function' ? () => onRetryPerson(card.column) : null;
            }
            return () => onOpenCard?.(period, card.column);
          })();

          const cell = drawn ? <Cell card={card} prefix={prefix} te={te} /> : null;
          const label = drawn
            ? (typeof labelFor === 'function' ? labelFor(card, period) : defaultLabel(mode, card, period))
            : undefined;

          return (
            <View key={`${period}-slot-${card.column}`} testID={`${prefix}-slot-${card.column}`} style={layout.slot}>
              {cell && !onTap && cell}
              {cell && !!onTap && (
                <TouchableOpacity
                  style={layout.cell}
                  activeOpacity={0.8}
                  onPress={onTap}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  testID={`${prefix}-tap-${card.column}`}
                >
                  {cell}
                </TouchableOpacity>
              )}
              {drawn && !!card.yearText && (
                <View testID={`${prefix}-year-${card.column}`} style={badge.year} pointerEvents="none">
                  <Text style={[badge.text, { color: NEW_TIMELINE_BADGE.text }]}>{card.yearText}</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </RailRow>
  );
}

export default CompareRow;
