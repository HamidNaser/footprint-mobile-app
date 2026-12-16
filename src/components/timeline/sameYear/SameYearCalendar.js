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
 *
 * <h3>041 T011: Same age's own call, additive rather than a fork</h3>
 * <p>
 * Same age (`041`) wants this exact file too -- its own open <b>age</b> in place of Same year's
 * open year, through the `age` prop (never both `year` and `age` at once; a caller passes one).
 * `ageMode` below (`Number.isInteger(age)`) is the one flag everything that follows reads off,
 * mirroring `CalendarSheetBody`'s own `ages` flag (041 T010) one level up: absent, nothing here
 * changes for Same year's own caller (FR-008, FR-020), and every `ageMode`-gated branch below
 * takes the branch 036 already had.
 * </p>
 * <ul>
 *   <li><b>`birthYearFor`</b> -- the caller's own resolved birth year per person
 *   (`sameAgeModel.personBirthYear`, applied once by the caller, the same shape
 *   `sameAgeModel.js`/`sameAgeRows.js` already take it in) -- needed because, unlike a year, an
 *   age has no one meaning shared by every shown person: each one's own year for it is
 *   `birthYear + age`.</li>
 *   <li><b>`now`</b> -- the current calendar year, read once by the caller (never here, the same
 *   discipline `sameAgeModel.js`'s own header asks of every reader of it) -- for `yearLine`'s own
 *   "not reached yet" dash, below.</li>
 *   <li><b>`index`/`isOpen`</b> -- `sameAgeModel.ageCalendarCounts`/`ageCalendarPeriodOpen` in
 *   place of `sameYearModel.calendarCounts`/`calendarPeriodOpen`, the model's own age-keyed
 *   counterparts (041 T005). `isOpen` is asked with the sheet's own `{kind, year, month}` object
 *   (`year` standing in for the age, exactly as everywhere else in this file), translated to the
 *   model's own `{kind, age, month}` at this one boundary.</li>
 *   <li><b>`ageForm`</b> -- built here, the same way `monthFooter` below is built here rather than
 *   handed in finished: `yearLine(atAge)` is each shown person's own year for `atAge` (`—` for one
 *   not reached yet or already dead by it, `sameAgeModel.yearForAge`'s own arithmetic plus `now`
 *   and the person's own `deathYear`), and `wholeLabel(atAge)` is
 *   `timelineWording.timelineSameAgeWholeOfAgeText`. Both are plain strings
 *   (`contracts/calendar-sheet-age-form.md`), never a node -- `CalendarSheetBody` wraps each in
 *   its own `Text`.</li>
 *   <li><b>`onOpenAge`/`onSeeWholeAge`</b> -- the age counterparts of `onOpenYear`/`onSeeWholeYear`,
 *   read by {@link handlePick} exactly the same way: a month pick is one call to
 *   `onOpenAge(age, {month})`, which needs no branch for the reason this file's header already
 *   gives for a year; an age-only pick is `pickAge`'s own choice between the two, the mirror of
 *   `pickYear` below -- the open age picked again (from the Age view, or from the foot's own
 *   "The whole of age N") must still reach `onSeeWholeAge`, since `openYear`-shaped state
 *   (`useSameYearPlace`, reused for an age by `sameAge/SameAge.js`) keeps whatever month was
 *   picked when the age handed to it is the one already open.</li>
 * </ul>
 * <p>
 * What stays Same year's alone: `onSeeWholeYear`/`monthFooter`/the Year-view "today" ring are
 * never asked for under `ageForm` -- `CalendarSheetBody`'s own `ages` branch does not read them,
 * so this file simply does not build them in age mode rather than building and discarding them.
 * </p>
 */

import React, { useCallback, useMemo } from 'react';
import { Text, TouchableOpacity } from 'react-native';

import CalendarSheet from '../../journal/CalendarSheet';
import { calendarSheetColours } from '../../journal/CalendarSheetBody';
import { makeStyles } from '../../../theme/makeStyles';
import { shortName } from '../PeopleRail';
import { timelineSameAgeWholeOfAgeText, timelineWholeOfYearText } from '../timelineWording';
import { calendarCounts, calendarPeriodOpen, pickedMonth } from './sameYearModel';
import { ageCalendarCounts, ageCalendarPeriodOpen, knownYear, yearForAge } from '../sameAge/sameAgeModel';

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
 * @param {number|null} [props.age] 041 T011 -- Same age's own open age, in place of `year`. A
 *   caller gives one or the other, never both; giving `age` is what switches this whole component
 *   into the age form (see this file's header).
 * @param {(person: object) => number|null} [props.birthYearFor] 041 T011 -- required with `age`:
 *   each shown person's own resolved birth year, `sameAgeModel.personBirthYear`'s own answer.
 * @param {number} [props.now] 041 T011 -- the current calendar year, read once by the caller, for
 *   `ageForm.yearLine`'s own "not reached yet" dash.
 * @param {(age: number, opts?: {month?: number}) => void} [props.onOpenAge] 041 T011 -- the age
 *   counterpart of `onOpenYear`.
 * @param {() => void} [props.onSeeWholeAge] 041 T011 -- the age counterpart of `onSeeWholeYear`.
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
  age = null,
  birthYearFor,
  now,
  onOpenAge,
  onSeeWholeAge,
}) {
  const styles = useStyles();
  const openYear = Number.isInteger(year) ? year : null;

  // 041 T011: the one flag everything below reads off -- see this file's header.
  const ageMode = Number.isInteger(age);
  const openAge = ageMode ? age : null;
  const openPeriod = ageMode ? openAge : openYear;

  /** Everything both calendar rules read, as one object, so the counts and the fading can never
   * be asked about different people. In age mode this is `sameAgeModel.agePeople`'s own input
   * shape (plus `byColumn`/`openAge`, read only by `ageCalendarPeriodOpen`'s month branch); in
   * year mode it is unchanged from before T011. */
  const rules = useMemo(
    () => (ageMode
      ? { shown, overviewByColumn, byColumn, birthYearFor, openAge }
      : { shown, overviewByColumn, byColumn, year: openYear }),
    [ageMode, shown, overviewByColumn, byColumn, birthYearFor, openAge, openYear],
  );

  const index = useMemo(
    () => (ageMode ? ageCalendarCounts(rules) : calendarCounts(rules)),
    [ageMode, rules],
  );

  const note = useMemo(() => {
    const names = (Array.isArray(shown) ? shown : [])
      .map((entry) => shortName(entry?.person))
      .filter(Boolean);
    // Empty is "nothing to say", which the sheet draws as nothing at all rather than a blank line.
    return names.join(' · ');
  }, [shown]);

  /** 041 T011: the sheet always asks `isOpen` with `{kind, year, month}` -- `year` standing in
   * for the age under `ageForm`, exactly as every other "year" in this file's own props does --
   * so this is the one place that object is translated into `ageCalendarPeriodOpen`'s own
   * `{kind, age, month}`. */
  const isOpen = useCallback((period) => (ageMode
    ? ageCalendarPeriodOpen(rules, { ...period, age: period?.year })
    : calendarPeriodOpen(rules, period)
  ), [ageMode, rules]);

  const openMonth = pickedMonth(month);
  const picked = openPeriod === null
    ? null
    : (ageMode
      ? (openMonth === null ? { age: openAge } : { age: openAge, month: openMonth })
      : (openMonth === null
        ? { kind: 'year', year: openYear }
        : { kind: 'month', year: openYear, month: openMonth }));

  /** FR-022's own pick, and the one decision this component makes -- see this file's header. */
  const pickYear = useCallback((picked) => {
    if (!Number.isInteger(picked)) return;
    if (picked === openYear) onSeeWholeYear?.();
    else onOpenYear?.(picked);
  }, [openYear, onOpenYear, onSeeWholeYear]);

  /** 041 T011: {@link pickYear}'s own mirror for an age -- see this file's header. */
  const pickAge = useCallback((picked) => {
    if (!Number.isInteger(picked)) return;
    if (picked === openAge) onSeeWholeAge?.();
    else onOpenAge?.(picked);
  }, [openAge, onOpenAge, onSeeWholeAge]);

  /** 041 T011: `ageForm.yearLine` -- each shown person's own year for `atAge`, `—` for one not
   * reached yet (`atAge`'s year is after `now`) or already dead by it (`sameAgeModel.yearForAge`
   * plus the person's own `deathYear`, read directly off the node the same way `isDropped` does
   * elsewhere in this feature -- there is no richer, overview-sourced death year available here,
   * unlike `sameAgeRows.buildAgePageColumns`, which this is deliberately not reused through: that
   * function also wants `columns`/`chosen`/`now` this component is never given). */
  const ageYearLine = useCallback((atAge) => {
    if (!Number.isInteger(atAge)) return '';
    const parts = (Array.isArray(shown) ? shown : [])
      .map((entry) => {
        const person = entry?.person;
        if (!person) return null;
        const birth = knownYear(typeof birthYearFor === 'function' ? birthYearFor(person) : null);
        if (birth === null) return null;
        const label = shortName(person);
        const atYear = yearForAge(birth, atAge);
        const death = knownYear(person.deathYear);
        const notYetReached = Number.isInteger(now) && Number.isInteger(atYear) && atYear > now;
        const afterDeath = death !== null && Number.isInteger(atYear) && atYear > death;
        const yearText = (notYetReached || afterDeath || atYear === null) ? '—' : String(atYear);
        return label ? `${label} ${yearText}` : yearText;
      })
      .filter(Boolean);
    return parts.join('   ·   ');
  }, [shown, birthYearFor, now]);

  /** 041 T011: `ageForm.wholeLabel` -- "The whole of age N", the sheet's own foot
   * (`CalendarSheetBody.renderAgeWhole`), words from `timelineWording.js` like every other string
   * in this feature. */
  const ageWholeLabel = useCallback((atAge) => (
    Number.isInteger(atAge) ? timelineSameAgeWholeOfAgeText(atAge) : ''
  ), []);

  const ageForm = useMemo(
    () => (ageMode ? { yearLine: ageYearLine, wholeLabel: ageWholeLabel } : null),
    [ageMode, ageYearLine, ageWholeLabel],
  );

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
  }, [isOpen, pickYear, styles]);

  /**
   * The sheet's one upward report of a choice. A month goes straight to `openYear(year, {month})`,
   * which is right for the year already open and for any other; a year goes through
   * {@link pickYear}. A day cannot arrive -- Date view is not offered -- and is ignored rather
   * than guessed into a month.
   *
   * 041 T011: under `ageForm`, `CalendarSheetBody` reports `{age, month}` or `{age}` instead --
   * never `{kind, ...}`, which only the plain sheet's own onPick ever carries -- so this branches
   * on `ageMode` first, read before anything in the period is. A month is one call to
   * `onOpenAge(age, {month})`, which needs no branch for the exact reason this file's header
   * already gives for a year; an age alone (the Age view's own tile, or the Month view's foot) is
   * {@link pickAge}'s own choice.
   */
  const handlePick = useCallback((period) => {
    if (ageMode) {
      if (!Number.isInteger(period?.age)) return;
      if (Number.isInteger(period.month)) {
        onOpenAge?.(period.age, { month: period.month });
        return;
      }
      pickAge(period.age);
      return;
    }
    if (period?.kind === 'month' && Number.isInteger(period.year) && Number.isInteger(period.month)) {
      onOpenYear?.(period.year, { month: period.month });
      return;
    }
    if (period?.kind === 'year') pickYear(period.year);
  }, [ageMode, onOpenYear, onOpenAge, pickYear, pickAge]);

  if (!visible || openPeriod === null) return null;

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
      // 041 T011: `CalendarSheetBody` never reads `monthFooter` once `ageForm` is given (its own
      // `ages` branch skips straight to `renderAgeWhole`), so this is simply not built in age mode
      // rather than built and discarded -- see this file's header.
      monthFooter={ageMode ? null : monthFooter}
      ageForm={ageForm}
      today={today}
      onPick={handlePick}
      onClose={() => onClose?.()}
    />
  );
}

const useStyles = makeStyles((p) => {
  const C = calendarSheetColours(p);
  return {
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
};
});
