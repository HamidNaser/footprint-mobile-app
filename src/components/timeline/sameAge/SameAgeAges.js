/**
 * 041 T007 -- Same age's own list of ages: every age a chosen person has something at, highest
 * first (`sameAgeModel.agesOffered`'s own order), with a card per chosen person under their own
 * column (FR-002, FR-003).
 *
 * <p>
 * The counterpart of `sameYear/SameYearYears.js`, drawn with the very same visual building block,
 * `YearCard` -- FR-034 ("Year circles, picture sizes and empty boxes MUST look the same on
 * Generations and Same year") names only those two, but nothing asks Same age to look different,
 * and the only way three lists stay indistinguishable is for the thing that decides the look not
 * to be written a third time. The one new piece is {@link AgeCircle}: Same age's row names an
 * <i>age</i>, never a calendar year, so the circle carries "Age" over the number rather than the
 * number alone.
 * </p>
 *
 * <p>
 * Everything that decides <i>which</i> ages are listed and what each card says is
 * `sameAge/sameAgeRows.js` (non-React -- exercised today only indirectly, through
 * `screens/__tests__/TimelineScreen.sameAge.test.js`; it has no test file of its own yet) -- this
 * file only draws what it is handed, the same split `SameYearYears.js` keeps with
 * `sameYearModel.js`.
 * </p>
 *
 * <h3>{@link SameAgeRow} is exported</h3>
 * <p>
 * `TimelineScreen.js`'s own minimal "age open" view (until a later task draws the full age page
 * from 036's parts, `tasks.md` T008) reuses this same row -- one age, forced open, narrowed to one
 * column when a card was tapped rather than the row itself -- so the two places a row can be drawn
 * can never draw it two different ways.
 * </p>
 *
 * <h3>Fix round 1 (code review): why this forks `SameYearYears.js` rather than becoming a
 * `cardYearText` caller of it</h3>
 * <p>
 * `SameYearYears.js`'s own `cardOf` feeds `sameYearModel.gapWording` the row's <i>shared</i>
 * `year` directly, which is right only because every column of a Same year row shares one year.
 * Here every column's own real year for a row (an age) differs (`birthYear + N`), so this file is
 * built on `sameAge/sameAgeRows.js`'s own `sameAgeModel.ageGapWording` instead -- see that file's
 * own header for why reading an age as a calendar year would misread every row as "Not born yet"
 * (FR-015). The two files' own card/row-tap <i>logic</i> stays separate for that reason, but the
 * cards' <i>look</i> does not need to: the year badge's style (position, size, colours) is now
 * `YearCard.js`'s own `YEAR_CARD_BADGE_STYLE`/`YEAR_CARD_BADGE_TEXT_STYLE`, shared with
 * `SameYearYears.js`'s identical badge, so the two cannot silently drift apart the way two copied
 * literal style blocks could. `SameYearYears.js`'s own `cardYearText` prop doc states this
 * divergence too, for whoever next touches either file.
 * </p>
 */

import React, {
  forwardRef, useCallback, useEffect, useMemo,
} from 'react';
import {
  ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';

import YearCard, {
  YEAR_CARD_HEIGHT,
  YEAR_CARD_WIDTH,
  YEAR_CIRCLE_SIZE,
  YEAR_LIST_SIDE_PADDING,
  YEAR_PLACES_PER_ROW,
  YEAR_ROW_GAP,
  yearCardBadgeStyle,
  yearCardBadgeTextStyle,
  yearCircleColor,
} from '../YearCard';
import {
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_SAME_AGE_LOAD_ERROR_TEXT,
  TIMELINE_SAME_AGE_NOTHING_YET_TEXT,
} from '../timelineWording';
import { SameAgeGapKind, SameAgeStatus, isDropped } from './sameAgeModel';
import { buildAgeRows } from './sameAgeRows';
import { shownColumns } from '../sameYear/sameYearModel';
import { useTimelineVariant } from '../TimelineVariant';
import { rowTotal } from '../rowTotals';
import { makeStyles } from '../../../theme/makeStyles';
import { useLook } from '../../../theme/LookProvider';



/** One age's own circle, beside its row -- `YearCircle`'s own size and palette (`YearCard.js`),
 * with "Age" over the number since this row names an age, never a calendar year. */
function AgeCircle({ age, position = 0, testID }) {
  const styles = useStyles();
  return (
    <View style={[styles.circle, { backgroundColor: yearCircleColor(position) }]} testID={testID}>
      <Text style={styles.circleLabel}>Age</Text>
      <Text style={styles.circleText}>{age}</Text>
    </View>
  );
}

/** What a card says to a screen reader: whose it is, which age, their own year, and its state. */
// 094 T015: exported (only) so the New look's CompareRow reads cards exactly as today.
export function cardLabel(card, age) {
  const parts = [card.label, `age ${age}`];
  if (card.yearText) parts.push(card.yearText);
  if (card.words) parts.push(card.words);
  else if (Number.isInteger(card.count) && card.count > 0) {
    parts.push(`${card.count} ${card.count === 1 ? 'memory' : 'memories'}`);
  }
  return parts.filter(Boolean).join(', ');
}

/**
 * One row: an age, and a card per column. Exported so `TimelineScreen.js`'s own "age open" view
 * can draw the very same row forced open (see this file's own header).
 */
export const SameAgeRow = React.memo(function SameAgeRow({
  age,
  position,
  cards,
  onOpenAge,
  onOpenCard,
  onRetryPerson,
}) {
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.8}
      onPress={() => onOpenAge?.(age)}
      accessibilityRole="button"
      accessibilityLabel={`Age ${age}`}
      testID={`same-age-row-${age}`}
    >
      <AgeCircle age={age} position={position} testID={`same-age-${age}-circle`} />

      <View style={styles.slots}>
        {(cards || []).map((card) => {
          const drawn = card.shown ? (
            <YearCard
              media={card.media}
              face={card.face}
              count={card.count}
              words={card.words}
              testID={`same-age-${age}-card-${card.column}`}
              pictureTestID={`same-age-${age}-picture-${card.column}`}
              countTestID={`same-age-${age}-count-${card.column}`}
            />
          ) : null;

          // Same tap routing as `SameYearYears.js`'s own row: a loading card has nothing of
          // theirs to open yet, so the tap falls through to the row's own `onOpenAge`; a failed
          // card retries (when a retry callback was actually given) rather than opening; every
          // other card opens that person alone.
          const onTap = (() => {
            if (!card.shown) return null;
            if (card.kind === SameAgeGapKind.LOADING) return null;
            if (card.kind === SameAgeGapKind.FAILED) {
              return typeof onRetryPerson === 'function' ? () => onRetryPerson(card.column) : null;
            }
            return () => onOpenCard?.(age, card.column);
          })();

          return (
            <View
              key={`${age}-slot-${card.column}`}
              style={styles.slot}
              testID={`same-age-${age}-slot-${card.column}`}
            >
              {drawn && !onTap && drawn}
              {drawn && !!onTap && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={onTap}
                  accessibilityRole="button"
                  accessibilityLabel={cardLabel(card, age)}
                  testID={`same-age-${age}-tap-${card.column}`}
                >
                  {drawn}
                </TouchableOpacity>
              )}
              {!!card.shown && !!card.yearText && (
                <View
                  style={styles.cardYear}
                  pointerEvents="none"
                  testID={`same-age-${age}-year-${card.column}`}
                >
                  <Text style={styles.cardYearText}>{card.yearText}</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>
    </TouchableOpacity>
  );
});

/**
 * Same age's list of ages (FR-002, FR-003).
 *
 * @param {object} props
 * @param {Array<object|null>} [props.columns] `useSameYearData().columns`.
 * @param {Array<boolean>} [props.chosen] one boolean per column (FR-002).
 * @param {Object<number, object>} [props.overviewByColumn] `useSameYearData().overviewByColumn`.
 * @param {(person: object) => number|null} [props.birthYearFor] `sameAgeModel.personBirthYear`,
 *   applied by the caller.
 * @param {number} [props.now] the current calendar year, read once by the caller.
 * @param {string} [props.readerStatus] the reader's own overview status -- `failed` is the
 *   whole-list failure, the rule `SameYearYears.js` also keeps (the line cannot be determined).
 * @param {Function} [props.onRetry] the whole list's "Try again".
 * @param {(column: number) => void} [props.onRetryPerson] one failed card's "Try again".
 * @param {(age: number) => void} [props.onOpenAge] FR-003: "tapping the age MUST open the chosen
 *   people".
 * @param {(age: number, column: number) => void} [props.onOpenCard] FR-003: "a card [opens] that
 *   person alone".
 * @param {Function} [props.onScroll]
 * @param {Function} [props.onContentSizeChange]
 * @param {boolean} [props.readerPending] 094 T015 (research R2): the reader is chosen and their own
 *   birth year is still loading or failed -- no row shows a total under the New look. Classic
 *   ignores it.
 *
 * 041 T017 (`contracts/kept-place.md`): forwards its own `ref` straight to the `FlatList` below,
 * the same thing `SameYearYears.js`'s own `forwardRef` does and for the same reason -- so
 * `SameAge.js` can call `scrollToOffset` on it directly to restore the list of ages' own kept
 * scroll position, without this file growing an imperative API of its own.
 */
const SameAgeAges = forwardRef(function SameAgeAges({
  columns,
  chosen,
  overviewByColumn,
  birthYearFor,
  now,
  readerStatus,
  onRetry,
  onRetryPerson,
  onOpenAge,
  onOpenCard,
  onScroll,
  onContentSizeChange,
  readerPending = false,
}, ref) {
  const styles = useStyles();
  const { palette } = useLook();
  const width = Math.min(Array.isArray(columns) ? columns.length : 0, YEAR_PLACES_PER_ROW);

  const { rows, anyFailed, nothingYet } = useMemo(() => buildAgeRows({
    columns, chosen, overviewByColumn, birthYearFor, now, width,
  }), [columns, chosen, overviewByColumn, birthYearFor, now, width]);

  // 094 T015: the New look draws each row through the variant; null (Classic) = today's tree.
  // The total counts the shown (chosen, not dropped) people inside the window, and none while any
  // of them is loading or failed, or while the reader's own birth year is (FR-011, FR-012, R2).
  const variant = useTimelineVariant();
  const statuses = useMemo(
    () => shownColumns(columns, chosen, null)
      .filter((entry) => entry.column < width && !isDropped(entry.person))
      .map((entry) => (overviewByColumn && overviewByColumn[entry.column]?.status)
        || SameAgeStatus.LOADING),
    [columns, chosen, overviewByColumn, width],
  );
  // The line's key is the window's people, not who is chosen (same rule as Same year, FR-015).
  const lineKey = useMemo(
    () => (Array.isArray(columns) ? columns.slice(0, width) : [])
      .map((who) => who?.personId ?? '')
      .join('|'),
    [columns, width],
  );
  const lineReady = readerStatus === SameAgeStatus.READY;
  const syncLine = variant?.syncLine;
  useEffect(() => {
    if (lineReady && syncLine) syncLine('sameAge', lineKey);
  }, [lineReady, syncLine, lineKey]);
  const markOpened = variant?.markOpened;
  const openAndMark = useCallback((age) => {
    markOpened?.('sameAge', age);
    onOpenAge?.(age);
  }, [markOpened, onOpenAge]);
  const openCardAndMark = useCallback((age, column) => {
    markOpened?.('sameAge', age);
    onOpenCard?.(age, column);
  }, [markOpened, onOpenCard]);
  const chosenAge = variant ? variant.lastOpened('sameAge') : null;
  const VariantRow = variant?.CompareRow;

  const failure = (
    <View style={styles.message} testID="same-age-ages-error">
      <Text style={styles.messageText}>{TIMELINE_SAME_AGE_LOAD_ERROR_TEXT}</Text>
      {!!onRetry && (
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_RETRY_BUTTON_TEXT}
          testID="same-age-ages-retry"
        >
          <Text style={styles.retryText}>{TIMELINE_RETRY_BUTTON_TEXT}</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  // The reader's own line cannot be determined -- the same R3 rule Same year's own list follows.
  if (readerStatus === SameAgeStatus.FAILED) return failure;

  if (rows.length > 0) {
    return (
      <FlatList
        ref={ref}
        data={rows}
        keyExtractor={(row) => String(row.age)}
        extraData={chosenAge}
        renderItem={({ item, index }) => (VariantRow ? (
          <VariantRow
            mode="sameAge"
            period={item.age}
            cards={item.cards}
            total={rowTotal(item.cards, { statuses, readerPending })}
            chosen={chosenAge === item.age}
            labelFor={cardLabel}
            onOpen={openAndMark}
            onOpenCard={openCardAndMark}
            onRetryPerson={onRetryPerson}
            isFirst={index === 0}
            isLast={index === rows.length - 1}
          />
        ) : (
          <SameAgeRow
            age={item.age}
            position={index}
            cards={item.cards}
            onOpenAge={onOpenAge}
            onOpenCard={onOpenCard}
            onRetryPerson={onRetryPerson}
          />
        ))}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={onContentSizeChange}
        testID="same-age-ages"
      />
    );
  }

  if (nothingYet) {
    return (
      <View style={styles.message} testID="same-age-ages-empty">
        <Text style={styles.messageText}>{TIMELINE_SAME_AGE_NOTHING_YET_TEXT}</Text>
      </View>
    );
  }

  if (anyFailed) return failure;

  return (
    <View style={styles.message} testID="same-age-ages-loading">
      <ActivityIndicator size="large" color={palette.primaryText} />
    </View>
  );
});

export default SameAgeAges;

const useStyles = makeStyles((p) => ({
  list: {
    paddingHorizontal: YEAR_LIST_SIDE_PADDING,
    paddingTop: 8,
    paddingBottom: 100,
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: YEAR_ROW_GAP,
    marginBottom: 12,
  },
  slots: {
    flexDirection: 'row',
    gap: YEAR_ROW_GAP,
  },
  slot: {
    width: YEAR_CARD_WIDTH,
    height: YEAR_CARD_HEIGHT,
  },
  circle: {
    width: YEAR_CIRCLE_SIZE,
    height: YEAR_CIRCLE_SIZE,
    borderRadius: YEAR_CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleLabel: {
    color: p.onPrimary,
    fontSize: 9,
    fontWeight: '600',
    opacity: 0.85,
  },
  circleText: {
    color: p.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  // Fix round 1 (code review): shared with `SameYearYears.js`'s own identical badge, via
  // `YearCard.js` -- see this file's own header for why only the look is shared, not the logic.
  cardYear: yearCardBadgeStyle(p),
  cardYearText: yearCardBadgeTextStyle(p),
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingTop: 80,
  },
  messageText: {
    fontSize: 14,
    color: p.timelineMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: p.primary,
  },
  retryText: {
    color: p.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
}));
