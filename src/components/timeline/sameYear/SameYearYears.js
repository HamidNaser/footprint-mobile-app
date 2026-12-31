/**
 * 036 T011 -- Same year's own list of years: every year a chosen person has something in, newest
 * first, with a card for each chosen person under their own column (FR-004, FR-005, FR-006,
 * FR-026, FR-027, FR-034).
 *
 * <p>
 * It is the counterpart of `tl/YearList.js` (033 T006, reworked by T009) on the Same year side,
 * and the two deliberately draw a year with the <i>same</i> component: `tl/YearCard.js`, which
 * owns the one card size, the year circle and the empty box. The owner settled on 2026-12-04 that
 * "Year circles, picture sizes and empty boxes MUST look the same on Generations and Same year"
 * (FR-034), and the only way two lists stay identical is for the thing that decides the look not
 * to be written twice.
 * </p>
 *
 * <h3>The one difference from Generations' row, and it is the whole feature</h3>
 * <p>
 * Generations draws <b>three places of one person's year</b>: that year's pictures, filling the
 * places from the left. Same year draws <b>one card per person</b>: the first column's card is the
 * first person's year, the second column's the second person's, and so on. So a card here is
 * always somebody's, which is why every card carries its own face mark and its own count, where
 * Generations puts both on the first place alone.
 * </p>
 *
 * <h3>FR-004's "cards MUST NOT grow or move when others are left out"</h3>
 * <p>
 * A row is always one slot per column -- `columns.length` of them, capped at
 * {@link YEAR_PLACES_PER_ROW} -- and every slot is {@link YEAR_CARD_WIDTH} by
 * {@link YEAR_CARD_HEIGHT}, whether it holds a card or nothing at all. A column that is not shown
 * keeps its slot and draws nothing in it (the approved `years-two` prototype state: Sami's column
 * is blank, and Yusuf's cards stay exactly where they were). Nothing on the row has `flex`, for
 * the reason `YearCard.js` explains at length: a width from `flex: 1` grows to fill the room the
 * others leave, which is precisely what FR-004 forbids.
 * </p>
 * <p>
 * <b>An empty slot is not an empty box.</b> They look different and mean different things: an
 * empty box (a dashed card) says "this person has nothing saved that year"; an empty slot says
 * "this person is not being shown at all". `__tests__/SameYearYears.test.js` pins both.
 * </p>
 *
 * <h3>What decides each card: `gapWording`, and nothing of this file's own</h3>
 * <p>
 * `sameYearModel.gapWording` (T003) is `data-model.md`'s six-step cascade, and it is the only
 * thing that decides what a card says. This file translates its `kind` into the two things
 * `YearCard` takes -- a media item, or words -- and adds no second check of its own. In
 * particular <b>FR-005 is already in that order</b>: "has something" is step 3 and "died" is step
 * 5, so a card holding something shows even for a year after that person's death, and a second
 * death check here would undo it.
 * </p>
 * <ul>
 *   <li><b>content</b> -- the year's first preview picture (or an empty card where that year was
 *   all text), the person's face mark and the year's count. The `diedNote` rides along as the
 *   card's words, which `YearCard` shows only where there is no picture to show instead -- "Died
 *   in {year}" <i>beside</i> the content, never instead of it.</li>
 *   <li><b>"Not born yet" / "Died in {year}" / the loading word / "Couldn't load · Try
 *   again"</b> -- the gap's own `text`, in an empty box, with no face mark and no count: there is
 *   no year of theirs to mark or count (and the approved `years-gaps` state draws them bare).</li>
 *   <li><b>nothing saved</b> -- an empty box with <b>no words at all</b>. FR-026 as the owner
 *   settled it on 2026-12-04: "where they simply have nothing saved it is an empty box with no
 *   words". `gapWording` still returns "Nothing saved for 2022" for that case, because a
 *   <i>row</i> on the year page says it; a card does not.</li>
 * </ul>
 *
 * <h3>Which of T006's reads this takes, and why it is the overview and not `byColumn`</h3>
 * <p>
 * `data-model.md`'s "Per person" table assigns the reads: the <b>overview</b> is what the "list of
 * years, cards, calendar, birth and death year" are drawn from, and the open year's two views
 * (`highlights`, `all`) are what the year page is drawn from. This component is the list of years,
 * so it takes `useSameYearData().overviewByColumn` and nothing else -- never `byColumn`, which
 * holds the open year's content, and never `statusByColumn`, which folds the open year's two
 * statuses into the person's where a year is open. Folding those in here would hold a card
 * "loading" because of a year page that is not on screen.
 * </p>
 * <p>
 * <b>Two different failures, said two different ways</b>, and telling them apart is FR-027's own
 * point:
 * </p>
 * <ul>
 *   <li><b>one person failed</b> -- `overviewByColumn[column].status` is `failed`. Their card says
 *   "Couldn't load · Try again" and everybody else's year list is untouched;</li>
 *   <li><b>the reader's own line failed</b> -- `readerStatus`, which is
 *   `useSameYearData().readerOverview.status`. Research R3: "If the reader's own overview fails,
 *   the line cannot be determined: the screen says so with 'Try again'." There is then no line to
 *   draw columns from, so the <i>whole list</i> says it, with the same words and the same button
 *   `YearList` already uses for a Timeline that could not load.</li>
 * </ul>
 *
 * <h3>"There is nothing yet", and the one case neither it nor a spinner fits</h3>
 * <p>
 * FR-027: "'There is nothing yet' MUST be said only when every chosen person has loaded."
 * {@link shouldSayNothingYet} is that rule, and it is given the shown people's reads alone -- a
 * person who is left out cannot hold the message back. With no years to list and that rule not
 * met, there are two ways to be not-yet-nothing, and they get different answers: somebody still
 * loading is a spinner, and somebody <i>failed</i> is the whole-list failure with "Try again". The
 * second is a judgment call -- the spec names no state for "nothing listed because a read failed"
 * -- taken because a spinner that will never resolve is the worse of the two, and because an empty
 * list after a failure is exactly what SC-004 forbids.
 * </p>
 *
 * <h3>Taps: two callbacks, and this file navigates nothing (FR-006)</h3>
 * <p>
 * The row is one tap and each card another, exactly as `YearList` reports its row tap and leaves
 * navigation to its screen. T007's `useSameYearPlace` already has both transitions, and these
 * callbacks are shaped to be handed to them unchanged: `onOpenYear(year)` is `openYear`, and
 * `onOpenCard(year, column)` is `openCard` -- which opens that year and sets `only` to that
 * column, with `showEveryoneChosen` as FR-006's "way back to everyone chosen".
 * </p>
 * <ul>
 *   <li><b>A failed card's tap is a retry</b>, not an open: its only words are "Couldn't load ·
 *   Try again", and opening a year for a person whose reads failed would contradict them. It calls
 *   `onRetryPerson(column)`, shaped for T006's `retryPerson`, which takes a column index. <b>Only
 *   where that callback was actually given</b>: with no retry to run, the card is drawn bare like a
 *   loading one, because a `Touchable` whose `onPress` does nothing still <i>swallows</i> the
 *   touch -- which would leave a card saying "Try again" that neither retries nor opens nor falls
 *   through to the year. Nothing at all is the one answer worse than the wrong one.</li>
 *   <li><b>A loading card has no tap of its own</b> -- nothing is known about that person yet --
 *   so a tap on it falls through to the row and opens the year for the chosen people, which is
 *   FR-006's other half rather than nothing at all.</li>
 *   <li><b>Every other card of a ready person is tappable</b>, including an empty box: FR-006 says
 *   "tapping a card" without qualification, and that person's year page says plainly what they
 *   have (or that they have nothing) once it opens.</li>
 * </ul>
 */

import React, { forwardRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';

import YearCard, {
  YearCircle,
  YEAR_CARD_WIDTH,
  YEAR_CARD_HEIGHT,
  YEAR_PLACES_PER_ROW,
  YEAR_ROW_GAP,
  YEAR_LIST_SIDE_PADDING,
  yearCardBadgeStyle,
  yearCardBadgeTextStyle,
} from '../YearCard';
import {
  TIMELINE_RETRY_BUTTON_TEXT,
  TIMELINE_SAME_YEAR_NOTHING_YET_TEXT,
  TIMELINE_YEARS_LOAD_ERROR_TEXT,
  timelineRealName,
  timelineShortName,
} from '../timelineWording';
import {
  SameYearGapKind,
  SameYearStatus,
  gapWording,
  listedYears,
  shouldSayNothingYet,
  shownColumns,
  yearHasSomething,
} from './sameYearModel';
import { useTimelineVariant } from '../TimelineVariant';
import { rowTotal } from '../rowTotals';
import { makeStyles } from '../../../theme/makeStyles';
import { useLook } from '../../../theme/LookProvider';



/** A read nobody has started, for a shown column with no entry at all: loading, never an empty
 * ready one (FR-027, and the same default `useSameYearData` itself applies). */
const LOADING_READ = Object.freeze({ status: SameYearStatus.LOADING, overview: null });

/** The overview's year rows out of either read shape -- `{ years }` or `{ overview: { years } }`,
 * the two `sameYearModel` reads (its own `yearRowsOf` is private to that module). */
function yearRowsOf(read) {
  if (Array.isArray(read?.years)) return read.years;
  if (Array.isArray(read?.overview?.years)) return read.overview.years;
  return [];
}

/** The first of two values that is a real year the backend knows -- its `0` means "unknown", the
 * same sentinel `sameYearModel.knownYear` and `PeopleRail.js` already read that way. */
function firstKnownYear(...values) {
  for (const value of values) {
    if (Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

/**
 * Everything the cards of one shown person need, gathered once for the whole list: who they are,
 * the two years `gapWording` asks about, their overview's status, and their year rows by year.
 */
function personInfo(entry, overviewByColumn) {
  const { column, person } = entry;
  const read = (overviewByColumn && overviewByColumn[column]) || LOADING_READ;
  // The overview's own person first -- `data-model.md` makes the overview the source of the birth
  // and death year -- then the column's person, who is the line's own step and is all there is
  // while the overview is still in flight.
  const fromOverview = read.overview?.person || null;

  const rowsByYear = new Map();
  for (const row of yearRowsOf(read)) {
    if (Number.isInteger(row?.year)) rowsByYear.set(row.year, row);
  }

  // 036 T030: the same two names every Same year surface now keeps apart -- `label` is what a
  // reader (or a screen reader) is told, so the reader's own cards announce "You"; the face takes
  // the recorded name, which is where its initial comes from. See `timelineWording.js`.
  const whose = { isSelf: person?.isSelf ?? fromOverview?.isSelf, name: person?.name || fromOverview?.name || '' };

  return {
    column,
    person,
    read,
    status: read.status || SameYearStatus.LOADING,
    name: timelineRealName(whose),
    label: timelineShortName(whose),
    face: {
      name: timelineRealName(whose),
      avatar: person?.avatar ?? fromOverview?.avatar ?? null,
    },
    birthYear: firstKnownYear(fromOverview?.birthYear, person?.birthYear),
    deathYear: firstKnownYear(fromOverview?.deathYear, person?.deathYear),
    rowsByYear,
  };
}

/**
 * One card's whole description, from `gapWording` and nothing else. `shown: false` is a column
 * that is not on screen: its slot is kept and left empty (FR-004).
 *
 * <p>
 * <b>041 T004:</b> this file decides nothing extra about *which* year a card's content comes
 * from -- that is still `info.rowsByYear.get(year)`, exactly as before, because resolving a
 * shared row key to a person's own year (Same age's "age N" row, one real year per column) is a
 * question for whatever assembles `overviewByColumn` in the first place (`useSameYearData`/a
 * future `useSameAgeData`, the same layer T001/T002 already made per-person for the rest of this
 * feature), never for a presentational card. What this file adds is purely visual, and FR-005's
 * own half of the requirement: `options.cardYearText`, the caller's own words for the badge every
 * card wears with its own year on it (or "—" for one, per FR-005, who has not reached it or died
 * before it -- Acceptance Scenarios 3 and 4 pair that "—" with the gap words on the very same
 * card, never with a content card alone). So the callback is asked for *every* card, content or
 * gap, given this card's own person and the row's own `year`; a content-only reading was tried
 * and dropped in review -- it left no way for a caller to put "—" on a card at all, short of
 * coming back to change this function. Omitted, or answering nothing, draws no badge at all --
 * every 036 caller's own case today, where every card on a row already shares the one year the
 * row's own circle names, so a second copy of it on each card would say nothing new.
 * </p>
 */
function cardOf(info, year, options) {
  const { cardYearText } = options || {};
  const yearRow = info.rowsByYear.get(year) || null;
  const gap = gapWording({
    status: info.status,
    hasSomething: yearHasSomething(yearRow),
    birthYear: info.birthYear,
    deathYear: info.deathYear,
    year,
    period: year,
  });

  const isContent = gap.kind === SameYearGapKind.CONTENT;
  const pictures = Array.isArray(yearRow?.previewMedia) ? yearRow.previewMedia : [];
  const count = Number.isInteger(yearRow?.momentCount) ? yearRow.momentCount : null;

  return {
    column: info.column,
    shown: true,
    kind: gap.kind,
    name: info.name,
    label: info.label,
    // A picture, a face mark and a count belong to a card that holds something. A gap card is a
    // bare box: there is no year of theirs to mark or to count (prototype state `years-gaps`).
    media: isContent ? (pictures[0] || null) : null,
    face: isContent ? info.face : null,
    count: isContent ? count : null,
    // FR-026, as the owner settled it: a person who simply has nothing saved gets an empty box
    // with no words. For content, the words are the "Died in {year}" note that goes *beside* it --
    // which `YearCard` shows only where there is no picture in the way.
    words: (() => {
      if (isContent) return gap.diedNote || '';
      if (gap.kind === SameYearGapKind.NOTHING_SAVED) return '';
      return gap.text || '';
    })(),
    // 041 T004 (FR-005): the caller's own badge for this card's own year -- asked for every card,
    // content or gap, so a caller can put "—" on a gap card (Acceptance Scenarios 3, 4) without
    // this file inventing that word itself. Same year's own caller passes nothing, so every card
    // still draws no badge at all.
    yearText: cardYearText?.(info.person, year) || '',
  };
}

/** An empty slot for a column that is not shown -- the same size as a card, holding nothing. */
function emptyCard(column) {
  return { column, shown: false };
}

/** What a card says to a screen reader: whose it is, which year, and its own state. */
// 094 T014: exported (only) so the New look's CompareRow reads cards exactly as today.
export function cardLabel(card, year) {
  // 036 T030: whose it is, as the reader is told it everywhere else on this side -- "You, 2019,
  // 7 memories" for their own card, never their own recorded name read back at them.
  const parts = [card.label, String(year)];
  // 041 T004: this card's own real year, when the row's own key is not that year itself (Same
  // age's own case) and the caller gave one to say so -- never a second copy of the same number.
  if (card.yearText && card.yearText !== String(year)) parts.push(card.yearText);
  if (card.words) parts.push(card.words);
  else if (Number.isInteger(card.count) && card.count > 0) {
    parts.push(`${card.count} ${card.count === 1 ? 'memory' : 'memories'}`);
  }
  return parts.filter(Boolean).join(', ');
}

const SameYearRow = React.memo(function SameYearRow({
  year,
  position,
  cards,
  onOpenYear,
  onOpenCard,
  onRetryPerson,
}) {
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.8}
      onPress={() => onOpenYear?.(year)}
      accessibilityRole="button"
      accessibilityLabel={String(year)}
      testID={`same-year-row-${year}`}
    >
      <YearCircle year={year} position={position} testID={`same-year-${year}-circle`} />

      <View style={styles.slots}>
        {cards.map((card) => {
          // One card, written once: a tapped card and an untappable one must be the same card,
          // and two copies of this prop list would be two cards to keep in step.
          const drawn = card.shown ? (
            <YearCard
              media={card.media}
              face={card.face}
              count={card.count}
              words={card.words}
              testID={`same-year-${year}-card-${card.column}`}
              pictureTestID={`same-year-${year}-picture-${card.column}`}
              countTestID={`same-year-${year}-count-${card.column}`}
            />
          ) : null;

          // What a tap on this card does -- or `null`, in which case the card is drawn *bare*
          // and the tap falls through to the row's own `onOpenYear`. A `Touchable` whose
          // `onPress` does nothing is not the same as no `Touchable`: it swallows the touch, so
          // the row never sees it either, and the card becomes inert.
          //   - a loading card: nothing is known about that person yet, so there is nothing of
          //     theirs to open -- falling through to the year for the chosen people is FR-006's
          //     other half rather than nothing at all;
          //   - a failed card with no `onRetryPerson` given: there is no retry to run, and a
          //     wrapper that swallows the tap would leave a card reading "Couldn't load · Try
          //     again" that does literally nothing. Falling through to the year is the better
          //     of the two.
          const onTap = (() => {
            if (card.kind === SameYearGapKind.LOADING) return null;
            if (card.kind === SameYearGapKind.FAILED) {
              return typeof onRetryPerson === 'function'
                ? () => onRetryPerson(card.column)
                : null;
            }
            return () => onOpenCard?.(year, card.column);
          })();

          return (
            <View
              // The slot, always drawn and always the one size, is what keeps the other cards
              // where they were when somebody is left out (FR-004).
              key={`${year}-slot-${card.column}`}
              style={styles.slot}
              testID={`same-year-${year}-slot-${card.column}`}
            >
              {drawn && !onTap && drawn}
              {drawn && !!onTap && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={onTap}
                  accessibilityRole="button"
                  accessibilityLabel={cardLabel(card, year)}
                  testID={`same-year-${year}-tap-${card.column}`}
                >
                  {drawn}
                </TouchableOpacity>
              )}
              {/* 041 T004 (FR-005): this card's own real year, or "—" for one who has not
                  reached it or died before it (Acceptance Scenarios 3, 4) -- the caller's own
                  words, asked for on every card, content or gap alike (see `cardOf`).
                  `pointerEvents="none"` so the badge never steals the tap the card or the row
                  itself is drawn to receive. */}
              {!!card.yearText && (
                <View
                  style={styles.cardYear}
                  pointerEvents="none"
                  testID={`same-year-${year}-year-${card.column}`}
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
 * Same year's list of years.
 *
 * @param {object} props
 * @param {Array<object|null>} [props.columns] `useSameYearData().columns` -- the window of the
 *   line now on screen, a person or `null` per column.
 * @param {Array<boolean>} [props.chosen] `useSameYearPlace().chosen` (FR-003).
 * @param {number|null} [props.only] `useSameYearPlace().only`. Normally `null` here -- `closeYear`
 *   clears it so that the list of years is always the chosen people's -- and read anyway, through
 *   `shownColumns`, so this component can never disagree with the rest of the screen about who is
 *   shown.
 * @param {Object<number, object>} [props.overviewByColumn] `useSameYearData().overviewByColumn`:
 *   one overview read per column, `{ status, overview, error, ... }`.
 * @param {string} [props.readerStatus] `useSameYearData().readerOverview.status`. `failed` is the
 *   whole-list failure (R3); anything else does not gate the list.
 * @param {Function} [props.onRetry] the whole list's "Try again" -- `refresh`, or
 *   `() => retryPerson(null)`.
 * @param {(column: number) => void} [props.onRetryPerson] one failed card's "Try again" --
 *   T006's `retryPerson`, which takes a column index.
 * @param {(year: number) => void} [props.onOpenYear] T007's `openYear` (FR-006).
 * @param {(year: number, column: number) => void} [props.onOpenCard] T007's `openCard` (FR-006).
 * @param {Function} [props.onScroll] forwarded, with the list's own ref, so the screen can keep
 *   and restore this list's place (FR-029) exactly as `TimelineScreen` does for `YearList`.
 * @param {Function} [props.onContentSizeChange]
 * @param {(person: object, year: number) => string|null|undefined} [props.cardYearText] 041 T004,
 *   FR-005's "a card per chosen person carrying ... that person's year" -- the caller's own words
 *   for the small badge every card wears with its own year on it, content or gap alike, since
 *   FR-005 also asks for "—" on a card for a person who has not reached it or died before it
 *   (Acceptance Scenarios 3, 4 pair that "—" with the gap words on the same card). Given this
 *   card's own person and the row's own `year`; which real year that is for each column is still
 *   this file's own `info.rowsByYear.get(year)`, unchanged -- a shared row key resolving to
 *   different people's different real years is a question for whoever assembles
 *   `overviewByColumn`, never for this presentational badge. Omitted, or answering nothing, draws
 *   no badge at all, which is every 036 caller's own case today: there, every card on a row
 *   already shares the one year the row's own circle names, so a second copy of it would say
 *   nothing new.
 *
 *   <b>041 T007 fix round 1 (code review): Same age's own list (`sameAge/SameAgeAges.js`)
 *   deliberately does not become a caller of this prop, on purpose, not by oversight.</b> This
 *   component's own `cardOf` (above) feeds `sameYearModel.gapWording` the row's <i>shared</i>
 *   `year` directly -- right for Same year, where every column shares one year, but wrong for Same
 *   age, where each column's own real year for a row (an age) differs (`birthYear + N`): asking
 *   this file to read an age as if it were a calendar year would run `gapWording`'s own birth-year
 *   comparison against the wrong kind of number and misread every row as "Not born yet", which
 *   FR-015 forbids Same age from ever showing. So Same age has its own `sameAge/sameAgeRows.js`,
 *   built on `sameAgeModel.ageGapWording` instead, and its own presentational list rather than a
 *   `cardYearText` caller of this one -- only the two badges' <i>look</i> is shared, moved into
 *   `YearCard.js`'s own `YEAR_CARD_BADGE_STYLE`/`YEAR_CARD_BADGE_TEXT_STYLE` so the two cannot
 *   silently drift apart. See `sameAge/sameAgeRows.js`'s own header for the fuller account, and
 *   `SameAgeAges.js`'s for why the row-tap routing below is a second, independent copy too (a
 *   `SameAgeGapKind`/`SameYearGapKind` pair are different enums from different models, so there is
 *   no third shared thing to factor the routing's `if` out to without merging the two models
 *   themselves, which this task deliberately does not do).
 */
const SameYearYears = forwardRef(function SameYearYears({
  columns,
  chosen,
  only = null,
  overviewByColumn,
  readerStatus,
  onRetry,
  onRetryPerson,
  onOpenYear,
  onOpenCard,
  onScroll,
  onContentSizeChange,
  cardYearText,
}, ref) {
  const styles = useStyles();
  const { palette } = useLook();
  const width = Math.min(
    Array.isArray(columns) ? columns.length : 0,
    YEAR_PLACES_PER_ROW,
  );

  const shown = useMemo(
    () => shownColumns(columns, chosen, only).filter((entry) => entry.column < width),
    [columns, chosen, only, width],
  );

  const infos = useMemo(
    () => shown.map((entry) => personInfo(entry, overviewByColumn)),
    [shown, overviewByColumn],
  );

  // `listedYears` and `shouldSayNothingYet` both take one read per *shown* person: a person who is
  // left out contributes no year (FR-004's "a year in which only Sami had something is not
  // listed") and cannot hold "There is nothing yet" back (FR-027).
  const reads = useMemo(() => infos.map((info) => info.read), [infos]);
  const years = useMemo(() => listedYears(reads), [reads]);

  const rows = useMemo(() => years.map((year) => ({
    year,
    cards: Array.from({ length: width }, (_, column) => {
      const info = infos.find((candidate) => candidate.column === column);
      return info ? cardOf(info, year, { cardYearText }) : emptyCard(column);
    }),
  })), [years, infos, width, cardYearText]);

  // 094 T014: the New look draws each row through the variant; null (Classic) = today's tree.
  // The row's total counts the shown (chosen, not dropped) people only, and none while any of
  // them is loading or failed (FR-011, FR-012, `rowTotals.js`).
  const variant = useTimelineVariant();
  const statuses = useMemo(() => infos.map((info) => info.status), [infos]);
  // The line's key is the window's people, not who is chosen: leaving a person out keeps the
  // mark, a different line or different people shown clears it (FR-015).
  const lineKey = useMemo(
    () => (Array.isArray(columns) ? columns.slice(0, width) : [])
      .map((who) => who?.personId ?? '')
      .join('|'),
    [columns, width],
  );
  const lineReady = readerStatus === SameYearStatus.READY;
  const syncLine = variant?.syncLine;
  useEffect(() => {
    if (lineReady && syncLine) syncLine('sameYear', lineKey);
  }, [lineReady, syncLine, lineKey]);
  const markOpened = variant?.markOpened;
  const openAndMark = useCallback((year) => {
    markOpened?.('sameYear', year);
    onOpenYear?.(year);
  }, [markOpened, onOpenYear]);
  const openCardAndMark = useCallback((year, column) => {
    markOpened?.('sameYear', year);
    onOpenCard?.(year, column);
  }, [markOpened, onOpenCard]);
  const chosenYear = variant ? variant.lastOpened('sameYear') : null;
  const VariantRow = variant?.CompareRow;

  const anyFailed = reads.some((read) => read?.status === SameYearStatus.FAILED);

  const failure = (
    <View style={styles.message} testID="same-year-years-error">
      <Text style={styles.messageText}>{TIMELINE_YEARS_LOAD_ERROR_TEXT}</Text>
      {!!onRetry && (
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel={TIMELINE_RETRY_BUTTON_TEXT}
          testID="same-year-years-retry"
        >
          <Text style={styles.retryText}>{TIMELINE_RETRY_BUTTON_TEXT}</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  // R3: the reader's own overview failing means the line itself cannot be determined, so there is
  // no list to half-draw. Before everything else, including anything already listed.
  if (readerStatus === SameYearStatus.FAILED) return failure;

  if (rows.length > 0) {
    return (
      <FlatList
        ref={ref}
        data={rows}
        keyExtractor={(row) => String(row.year)}
        extraData={chosenYear}
        renderItem={({ item, index }) => (VariantRow ? (
          <VariantRow
            mode="sameYear"
            period={item.year}
            cards={item.cards}
            total={rowTotal(item.cards, { statuses, readerPending: false })}
            chosen={chosenYear === item.year}
            labelFor={cardLabel}
            onOpen={openAndMark}
            onOpenCard={openCardAndMark}
            onRetryPerson={onRetryPerson}
            isFirst={index === 0}
            isLast={index === rows.length - 1}
          />
        ) : (
          <SameYearRow
            year={item.year}
            // The row's place in the list, newest first -- what the year circle's colour comes
            // from, the same as on Generations (FR-034).
            position={index}
            cards={item.cards}
            onOpenYear={onOpenYear}
            onOpenCard={onOpenCard}
            onRetryPerson={onRetryPerson}
          />
        ))}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={onContentSizeChange}
        testID="same-year-years"
      />
    );
  }

  // Nothing to list. Which of the three things that can mean is FR-027's own question.
  if (shouldSayNothingYet(reads)) {
    return (
      <View style={styles.message} testID="same-year-years-empty">
        <Text style={styles.messageText}>{TIMELINE_SAME_YEAR_NOTHING_YET_TEXT}</Text>
      </View>
    );
  }

  if (anyFailed) return failure;

  return (
    <View style={styles.message} testID="same-year-years-loading">
      <ActivityIndicator size="large" color={palette.primaryText} />
    </View>
  );
});

export default SameYearYears;

const useStyles = makeStyles((p) => ({
  list: {
    // From `YearCard.js`, never a literal: the card size is measured from this very number, and
    // the two must not drift apart (FR-034's "never grow").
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
  // Width and height, never `flex`: this is FR-004's "cards MUST NOT grow or move when others are
  // left out", and an empty slot holds its person's place at exactly the size their card would be.
  slot: {
    width: YEAR_CARD_WIDTH,
    height: YEAR_CARD_HEIGHT,
  },
  // 041 T004: a card's own year badge, top-right -- `YearCard.js`'s own face mark sits top-left
  // and its own count sits bottom-left (content cards only), so this is the one corner free on
  // every card this file draws, content or gap alike.
  // 041 T007 fix round 1 (code review): the look itself now lives in `YearCard.js`, shared with
  // `sameAge/SameAgeAges.js`'s own identical badge, so the two cannot silently drift apart -- see
  // that constant's own header for why only the *look* is shared, never the two files' different
  // gapWording logic.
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
