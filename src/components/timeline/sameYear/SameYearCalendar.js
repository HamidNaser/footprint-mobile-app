/**
 * 036 T021 -- the calendar Same year's open year opens (FR-021, FR-022; prototype states
 * `calendar-month` and `calendar-year`).
 *
 * <p>
 * FR-021 is explicit about what this is: <i>"There MUST be no row of months. Tapping the year MUST
 * open <b>the Journal's calendar sheet</b> with Month and Year views."</i> So this file is not a
 * calendar. It is the four lines of wiring between `sy/`'s own rules and the calendar the Journal
 * already has (`components/journal/CalendarSheet.js`), through the four optional props T020 added
 * to it for exactly this:
 * </p>
 * <ul>
 *   <li><b>`views`</b> -- Month and Year, and no Date view: Same year has no single day to show,
 *   and a day of three people's lives is not a thing this feature knows about.</li>
 *   <li><b>`startView`</b> -- Month, so that a reader who taps the year they are already reading
 *   gets its twelve months rather than twelve years (SC-003 counts the taps).</li>
 *   <li><b>`isOpen(period)`</b> -- {@link calendarPeriodOpen}, which is FR-021's permissive half:
 *   a period holding only life events, a period nothing is known about while somebody is loading
 *   or has failed, and a month of a year nobody has read yet.</li>
 *   <li><b>`monthFooter(year)`</b> -- FR-022's <b>"The whole of <year>"</b>, for the year the
 *   twelve tiles above it belong to, and only when that year has something.</li>
 * </ul>
 * <p>
 * Everything else about the sheet -- the tiles, the arrows, the drop-down lists, the fading, the
 * spoken labels, the slide up, the three ways out -- is 016's and stays 016's. The counts come in
 * through its own `index` prop, built by {@link calendarCounts}; nothing here counts anything.
 * </p>
 *
 * <h3>⚠ It does not close itself on a pick</h3>
 * <p>
 * `CalendarSheetBody`'s own contract, kept rather than quietly broken here: <i>"A pick calls
 * `onPick` and nothing else; `JournalScreen` stops rendering the sheet ... Closing here as well
 * would be the sheet and the screen both deciding."</i> The same split applies to this component:
 * it reports the move and nothing more, and <b>whoever renders it must stop rendering it</b>
 * (T022). `onClose` means what it means in the Journal -- dismissed with nothing chosen -- and
 * `__tests__/SameYearCalendar.test.js` pins both halves, so the two cannot drift.
 * </p>
 *
 * <h3>The two callbacks are T007's own, and the second one is not redundant</h3>
 * <p>
 * `onOpenYear` is {@link useSameYearPlace}'s `openYear(year, opts)`, signature and all, because
 * that is the single route every year change in this feature takes (FR-024: "A different year MUST
 * open on its whole year unless a month of it was picked" -- the `{ month }` <i>is</i> that
 * exception, and is how FR-022's "picking a month of another year MUST open that year and then
 * that month" arrives). Picking a month therefore needs no branch here at all: the same call is
 * right whether the month belongs to the year already open or to another one.
 * </p>
 * <p>
 * <b>`onSeeWholeYear` exists because `openYear` deliberately cannot do it.</b> `openYear(2019)`
 * with 2019 already open keeps whatever month was picked of it -- that is its own rule, and the
 * right one for ‹ › -- so routing "The whole of 2019" through it while June is picked would be a
 * control that visibly does nothing. T007 already has the move that is wanted (`seeWholeYear`,
 * FR-023's own), and this component picks between the two by comparing the years, which is the one
 * decision it makes and the one the caller would otherwise have to remember to make.
 * </p>
 *
 * <h3>Whose calendar it is</h3>
 * <p>
 * The shown people's names, as the sheet's own `note` -- the prototype's "You · Sami · Yusuf".
 * 019 added that line for the same reason it is wanted here: a calendar narrowed to some of the
 * people, saying nothing about it, reads as "these people recorded almost nothing". The names are
 * `PeopleRail`'s own {@link shortName}, so the reader is "You" here exactly as they are under
 * their own face; the sheet words none of it, as it words none of the Journal's.
 * </p>
 */

import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';

import CalendarSheet, { CALENDAR_SHEET_COLOURS } from '../../journal/CalendarSheet';
import { shortName } from '../PeopleRail';
import { timelineWholeOfYearText } from '../timelineWording';
import { calendarCounts, calendarPeriodOpen, pickedMonth } from './sameYearModel';

const C = CALENDAR_SHEET_COLOURS;

/** FR-021: "Month and Year views" -- a frozen constant rather than a fresh array per render,
 * because `CalendarSheetBody` reads this prop while deciding which view to *open* on. */
const VIEWS = Object.freeze(['month', 'year']);
const START_VIEW = 'month';

/**
 * Same year's calendar.
 *
 * @param {object} props
 * @param {boolean} [props.visible] whether the sheet is up. Nothing is drawn while it is not, and
 *   nothing is drawn without a `year` either -- the calendar belongs to an open year.
 * @param {Array<{column: number, person: object}>} [props.shown] {@link shownColumns}' own answer:
 *   who is on screen (FR-007). Their names are the sheet's note and their overviews its counts.
 * @param {Object<number, object>} [props.overviewByColumn] `useSameYearData().overviewByColumn`.
 * @param {Array<object>|object} [props.byColumn] `useSameYearData().byColumn` -- the open year's
 *   memories, which are what a server without `035`'s `monthCounts` knows a month by.
 * @param {number|null} [props.year] the open year (`useSameYearPlace().year`).
 * @param {number|null} [props.month] the picked month 1-12, or `null` for the whole year -- which
 *   period the sheet marks as the current one.
 * @param {(year: number, opts?: {month?: number}) => void} [props.onOpenYear] T007's `openYear`.
 * @param {() => void} [props.onSeeWholeYear] T007's `seeWholeYear`, for the open year picked whole.
 * @param {() => void} [props.onClose] dismissed with nothing chosen (FR-003's three ways out).
 * @param {string} [props.today] the device's civil day; the sheet's own default otherwise.
 */
export default function SameYearCalendar({
  visible = true,
  shown,
  overviewByColumn,
  byColumn,
  year,
  month = null,
  onOpenYear,
  onSeeWholeYear,
  onClose,
  today,
}) {
  const openYear = Number.isInteger(year) ? year : null;

  /** Everything both calendar rules read, as one object, so the counts and the fading can never
   * be asked about different people. */
  const rules = useMemo(
    () => ({ shown, overviewByColumn, byColumn, year: openYear }),
    [shown, overviewByColumn, byColumn, openYear],
  );

  const index = useMemo(() => calendarCounts(rules), [rules]);

  const note = useMemo(() => {
    const names = (Array.isArray(shown) ? shown : [])
      .map((entry) => shortName(entry?.person))
      .filter(Boolean);
    // Empty is "nothing to say", which the sheet draws as nothing at all rather than a blank line.
    return names.join(' · ');
  }, [shown]);

  const isOpen = useCallback((period) => calendarPeriodOpen(rules, period), [rules]);

  const openMonth = pickedMonth(month);
  const picked = openYear === null
    ? null
    : (openMonth === null
      ? { kind: 'year', year: openYear }
      : { kind: 'month', year: openYear, month: openMonth });

  /** FR-022's own pick, and the one decision this component makes -- see this file's header. */
  const pickYear = useCallback((picked) => {
    if (!Number.isInteger(picked)) return;
    if (picked === openYear) onSeeWholeYear?.();
    else onOpenYear?.(picked);
  }, [openYear, onOpenYear, onSeeWholeYear]);

  /**
   * FR-022: "The Month view MUST offer 'The whole of <year>' for the year it is showing, when that
   * year has something."
   *
   * <p>
   * "Has something" is asked of {@link calendarPeriodOpen} rather than of {@link listedYears},
   * deliberately: it is the very question the Year view's own tile for that year is answered by,
   * so the whole-year offer and the year tile can never disagree about the same year -- including
   * while somebody is loading, when FR-027 unfades both rather than neither.
   * </p>
   */
  const monthFooter = useCallback((shownYear) => {
    const text = timelineWholeOfYearText(shownYear);
    if (!text) return null;
    if (!isOpen({ kind: 'year', year: shownYear })) return null;

    return (
      <TouchableOpacity
        testID="same-year-calendar-whole-year"
        style={styles.wholeYear}
        onPress={() => pickYear(shownYear)}
        accessibilityRole="button"
        accessibilityLabel={text}
      >
        <Text style={styles.wholeYearText}>{text}</Text>
      </TouchableOpacity>
    );
  }, [isOpen, pickYear]);

  /**
   * The sheet's one upward report of a choice. A month goes straight to `openYear(year, {month})`,
   * which is right for the year already open and for any other; a year goes through
   * {@link pickYear}. A day cannot arrive -- Date view is not offered -- and is ignored rather
   * than guessed into a month.
   */
  const handlePick = useCallback((period) => {
    if (period?.kind === 'month' && Number.isInteger(period.year) && Number.isInteger(period.month)) {
      onOpenYear?.(period.year, { month: period.month });
      return;
    }
    if (period?.kind === 'year') pickYear(period.year);
  }, [onOpenYear, pickYear]);

  if (!visible || openYear === null) return null;

  return (
    <CalendarSheet
      visible
      views={VIEWS}
      startView={START_VIEW}
      // The period the page is actually showing, so the sheet opens on it and marks it: the picked
      // month where there is one (FR-023), the year itself otherwise. `startView` is what keeps
      // both of those on the Month view, where a picked year would otherwise open the Year view.
      // What counts as a month is `pickedMonth`'s answer, never a truthiness test, so this and
      // T007's own held `month` are the same twelve values.
      picked={picked}
      index={index}
      note={note}
      isOpen={isOpen}
      monthFooter={monthFooter}
      today={today}
      onPick={handlePick}
      onClose={() => onClose?.()}
    />
  );
}

const styles = StyleSheet.create({
  // The approved prototype's own outlined pill, in the sheet's own palette: blue is reserved
  // there for the current choice, and this is the choice the Month view is offering.
  wholeYear: {
    alignSelf: 'center',
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: C.picked,
    backgroundColor: C.tile,
  },
  wholeYearText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.picked,
  },
});
