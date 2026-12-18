/**
 * 036 T018 -- the top of Same year's open year page: **‹ Years**, the year with ‹ › over the
 * years the shown people have something in, and the year itself as the button that opens the
 * calendar (FR-008, FR-024, and FR-021's "Tapping the year MUST open the Journal's calendar
 * sheet"). The approved prototype's `year`, `year-two` and `month` states all carry this same
 * header, unchanged by whether a month is picked.
 *
 * <p>
 * It is the Same year counterpart of `tl/YearHeader.js` (033 T007), which heads one person's own
 * year page, and it deliberately follows that file's shape: a back control on the left, the year
 * between two chevrons in the middle, and a balancing space on the right so the year stays
 * centred. The two differ in exactly three ways, each of them a requirement rather than a
 * preference:
 * </p>
 * <ul>
 *   <li><b>The back control says where it goes.</b> FR-008 quotes it as "‹ Years", where 033's is
 *   an icon alone. The word is `timelineWording.js`'s ({@link TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT}),
 *   like every other string on this side of the tab.</li>
 *   <li><b>The years stepped between are everybody's, not one person's</b>, and the step is
 *   `sameYearModel`'s own -- see below.</li>
 *   <li><b>The year opens the calendar</b> (FR-021), where 033's year opens "Jump to a year".</li>
 * </ul>
 *
 * <h3>⚠ The ends are `sameYearModel`'s rule, not `YearHeader.neighboursOf`</h3>
 * <p>
 * The arrows call {@link previousYearWithSomething} / {@link nextYearWithSomething} -- the very
 * two functions `useSameYearPlace.stepYear` (T007) steps by, given the very same `years` array.
 * That is what makes "disabled" mean exactly "stepping would land nowhere": an arrow enabled by
 * one rule and a step taken by another is a button that visibly does nothing, and there is no way
 * to notice it from either file alone.
 * </p>
 * <p>
 * It is also why `YearHeader.neighboursOf` is <b>not</b> reused here, despite doing an
 * almost-identical job. That function finds the open year's index in the list first and answers
 * "no neighbours" when it is not in the list at all -- which is right for Generations, where the
 * open year is always one of the person's own listed years. On Same year it is not: FR-007 makes
 * the choice of people apply to the whole page while leaving the open year open, so leaving a
 * person out can leave the reader on a year nobody shown now has anything in, and FR-024's arrows
 * must still carry them out of it. `previousYearWithSomething` says so in its own comment ("The
 * year stepped from need not itself be listed"), and `__tests__/SameYearHeader.test.js` pins the
 * difference.
 * </p>
 *
 * <h3>Presentational, and `years` rather than a resolved pair -- a judgment call</h3>
 * <p>
 * This component decides nothing about the data and navigates nothing: it reports four taps and
 * draws what it is given, exactly as `YearCard.js` (T009) and `SameYearYears.js` (T011) do. What
 * it does take is the <b>list of years itself</b> (`listedYears`' own answer for the shown people)
 * rather than an already-resolved `previousYear`/`nextYear` pair. Both shapes are defensible, and
 * the list was chosen for three reasons:
 * </p>
 * <ul>
 *   <li>it is the <b>same prop the rest of this feature already passes around</b> -- `stepYear`,
 *   `goToPreviousYear` and `goToNextYear` all take `years`, so the page assembling this header
 *   (T019) has the array in hand and nothing extra to compute;</li>
 *   <li>a resolved pair would be computed by the caller, and a caller that resolved it any other
 *   way (`neighboursOf` is one import away, and is the wrong rule here) would make the arrows
 *   disagree with the step without anything failing;</li>
 *   <li>it is what `tl/YearHeader.js`, the direct precedent, already does, for the reason its own
 *   header gives: the array is the smallest shape that lets the control find the correct year
 *   rather than merely `year ± 1`.</li>
 * </ul>
 * <p>
 * The callbacks are handed <b>the year landed on</b>, never a direction, so the caller never
 * re-derives it: `onPreviousYear(1998)`, not `onPreviousYear(-1)`. A caller wiring T007 can pass
 * either `(landed) => openYear(landed)` or `() => goToPreviousYear(years)` -- both reach the same
 * year, because both are the same rule.
 * </p>
 *
 * <h3>Two small conventions borrowed from the files around it</h3>
 * <ul>
 *   <li><b>The back control and the previous-year arrow answer to different icon names.</b>
 *   `YearHeader.js` is blunt about why ("two controls answering to the same icon name is how a
 *   test, or a screen reader, presses the wrong one and reports success"), so back draws
 *   `arrow-back` and the arrows draw `chevron-back`/`chevron-forward`, as on Generations. The
 *   prototype's "‹ Years" is a chevron, and the app's own back glyph wins: the prototype settles
 *   content and arrangement, never icons, the same convention `019-mobile-family-friends-calendar`'s
 *   research states for its own prototype ("Where the prototype and the app's look disagree, the
 *   app wins").</li>
 *   <li><b>Nothing listening means nothing tappable.</b> Without `onOpenCalendar` the year is a
 *   plain `Text` in a `View`, not a `TouchableOpacity` that swallows the touch -- the same rule
 *   `YearHeader.js`'s own year and `CalendarListHeading`'s month heading follow, and the same trap
 *   `SameYearYears.js` documents for a card whose `onPress` does nothing.</li>
 * </ul>
 *
 * <h3>A header with no year to head</h3>
 * <p>
 * `year` is `useSameYearPlace().year`, which is `null` on the list of years -- where this header
 * is not drawn at all. Given one anyway, it names no year rather than drawing the word "null",
 * disables both arrows (there is nothing to step from) and offers no calendar, while keeping the
 * way back: a header that stranded the reader would be the worse failure of the two.
 * </p>
 *
 * <h3>041 T003: the heading and the line of years are the caller's own words, not this file's</h3>
 * <p>
 * Before this task the centre of the header drew `String(year)` itself -- a reasonable shortcut
 * while every caller shared one year, and wrong the moment a caller does not: Same age's own
 * heading is "Age 30", not a year at all, and the ‹ › still step over <i>ages</i>, the same
 * `years` array by a different name. So the heading is now {@link heading}, a prop, with the old
 * arithmetic kept only as the fallback a caller that passes nothing gets -- which is exactly
 * `SameYear.js`'s own case, byte-identical to before. {@link yearsLine} is new rather than
 * replacing anything: Same year never drew a second line under the heading, so its caller passes
 * none and nothing appears, and it exists for Same age's own "each person's year under the age"
 * line (FR-005) to use once that caller is built.
 * </p>
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT } from '../timelineWording';
import { nextYearWithSomething, previousYearWithSomething } from './sameYearModel';
import { makeStyles } from '../../../theme/makeStyles';
import { useLook } from '../../../theme/LookProvider';



/** An arrow with nowhere to go -- the same dimmed chevron `YearHeader.js` draws at either end. */

/** The tab's own link colour (`ShowAllList.js`, `HighlightList.js`). */


const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };

/**
 * Same year's open-year header.
 *
 * @param {object} props
 * @param {number|null} [props.year] the open year -- `useSameYearPlace().year`. Still what the
 *   ‹ › step over and what `onOpenCalendar` is handed; only what is *drawn* in the middle has
 *   moved to {@link heading} (041 T003).
 * @param {Array<number>} [props.years] every year a shown person has something in --
 *   `sameYearModel.listedYears`' own answer, in any order, and the same array T007's `stepYear`
 *   is given (FR-004, FR-024).
 * @param {string} [props.heading] 041 T003 -- the word drawn in the middle, in place of this
 *   file's own `String(year)`: the caller's to word, since Same age's own is "Age 30" rather
 *   than a year. Omitted (the only thing every 036 caller does today) falls back to
 *   `String(year)`, so nothing here changes for a caller that passes nothing.
 * @param {string} [props.yearsLine] 041 T003 -- a second line under the heading, for FR-005's
 *   "the line of years under the age": each shown person's own year, already worded by the
 *   caller. New, not a replacement -- Same year draws no such line and so its own caller passes
 *   nothing, and nothing is drawn.
 * @param {string} [props.backText] 041 T008 -- the word on the back control, in place of this
 *   file's own `TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT` ("Years"). T003's own pass over this file
 *   generalised the heading and the line of years but left this one word hardcoded -- Same age's
 *   own back control reads "Ages", never "Years". Added as the same caller-supplied-prop
 *   treatment rather than forking a second header file for one word. Omitted falls back to
 *   "Years", which is every 036 caller's own case today, unchanged.
 * @param {Function} [props.onBackToYears] ‹ Years -- T007's `closeYear` (FR-008). This component
 *   performs no transition of its own.
 * @param {(year: number) => void} [props.onPreviousYear] ‹ -- handed the year landed on.
 * @param {(year: number) => void} [props.onNextYear] › -- handed the year landed on.
 * @param {(year: number) => void} [props.onOpenCalendar] the year itself, tapped (FR-021). Absent
 *   means the year is not tappable at all.
 */
export default function SameYearHeader({
  year,
  years,
  heading,
  yearsLine,
  backText,
  onBackToYears,
  onPreviousYear,
  onNextYear,
  onOpenCalendar,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const openYear = Number.isInteger(year) ? year : null;
  const previousYear = previousYearWithSomething(years, openYear);
  const nextYear = nextYearWithSomething(years, openYear);

  // 041 T003: the caller's own word for the middle of the header, falling back to this file's
  // own `String(year)` for a caller that passes nothing -- every 036 caller, today.
  const headingText = heading !== undefined ? heading : (openYear !== null ? String(openYear) : '');

  // 041 T008: the back control's own word, falling back to "Years" for a caller that passes
  // nothing -- every 036 caller, today.
  const backLabel = backText !== undefined ? backText : TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT;

  const opensCalendar = openYear !== null && typeof onOpenCalendar === 'function';
  const YearControl = opensCalendar ? TouchableOpacity : View;
  const yearControlProps = opensCalendar
    ? {
      onPress: () => onOpenCalendar(openYear),
      accessibilityRole: 'button',
      // The same shape as `YearHeader.js`'s own year label: what tapping does, then where it
      // already is, so a screen reader announces both without a second visible string.
      accessibilityLabel: `Open the calendar, currently ${openYear}`,
    }
    : {};

  return (
    <View>
      <View style={styles.container}>
        <View style={styles.side}>
          <TouchableOpacity
            testID="same-year-header-back"
            style={styles.back}
            onPress={() => onBackToYears?.()}
            accessibilityRole="button"
            accessibilityLabel={`Back to ${backLabel}`}
            hitSlop={HIT_SLOP}
          >
            <Ionicons name="arrow-back" size={16} color={palette.primaryText} />
            <Text style={styles.backText}>{backLabel}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.yearRow}>
          <TouchableOpacity
            testID="same-year-header-previous"
            style={styles.arrow}
            // Guarded as well as disabled: `disabled` is what stops the touch, and the guard is
            // what makes a programmatic press (a test, an accessibility action) fire nothing
            // either -- "no previous year with something" must mean the same thing both ways.
            onPress={() => previousYear !== null && onPreviousYear?.(previousYear)}
            disabled={previousYear === null}
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            accessibilityState={{ disabled: previousYear === null }}
            hitSlop={HIT_SLOP}
          >
            <Ionicons
              name="chevron-back"
              size={20}
              color={previousYear === null ? palette.timelineDisabled : palette.timelineMuted}
            />
          </TouchableOpacity>

          <YearControl testID="same-year-header-year" style={styles.yearWrap} {...yearControlProps}>
            {/* 041 T003: the caller's own word (`headingText`), never this file's `String(year)`
                any more -- see this file's header. */}
            {!!headingText && <Text style={styles.year}>{headingText}</Text>}
            {opensCalendar && <Ionicons name="chevron-down" size={14} color={palette.timelineMuted} />}
          </YearControl>

          <TouchableOpacity
            testID="same-year-header-next"
            style={styles.arrow}
            onPress={() => nextYear !== null && onNextYear?.(nextYear)}
            disabled={nextYear === null}
            accessibilityRole="button"
            accessibilityLabel="Next year"
            accessibilityState={{ disabled: nextYear === null }}
            hitSlop={HIT_SLOP}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={nextYear === null ? palette.timelineDisabled : palette.timelineMuted}
            />
          </TouchableOpacity>
        </View>

        {/* Balances the back control so the year stays centred; carries no control of its own. */}
        <View style={styles.side} />
      </View>

      {/* 041 T003, FR-005: "the line of years under the age" -- entirely the caller's words, and
          drawn only when there are any (Same year's own caller passes none). */}
      {!!yearsLine && (
        <Text testID="same-year-header-years-line" style={styles.yearsLine}>{yearsLine}</Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  // 041 T003: centred under the heading, the same width the heading itself sits in.
  yearsLine: {
    color: p.timelineMuted,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  // Equal on both sides, so the year sits in the middle of the header whatever the back
  // control's own width turns out to be.
  side: {
    flex: 1,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 4,
  },
  backText: {
    color: p.primaryText,
    fontSize: 15,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  arrow: {
    padding: 6,
  },
  yearWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 64,
    justifyContent: 'center',
  },
  year: {
    color: p.timelineText,
    fontSize: 22,
    fontWeight: '700',
  },
}));
