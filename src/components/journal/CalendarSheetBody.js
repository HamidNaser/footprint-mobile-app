/**
 * CalendarSheetBody -- the calendar sheet itself, shared by both platform entry points.
 *
 * 016 User Story 1: the book-style calendar the Journal's date bar opens, sliding up from the
 * bottom of the screen (FR-001). It replaces the platform's own white date picker on the
 * Journal tab -- `CalendarPickerModal`, which stays exactly as it is for `DateTimeField`
 * (FR-015). ⚠ **`DateTimeField` is now its only caller.** 016 left it on `PersonJournalScreen`
 * as well; 019 FR-012 put this sheet on that screen too, so no journal screen opens the
 * platform picker any more.
 *
 * Date, Month and Year; a month list and a twelve-year list, both reachable from the headers;
 * arrows that move by whatever set is on screen; faded days that cannot be tapped; counts on
 * the month and year tiles; today ringed in gold. **There is no Apply and no Done** -- a tap
 * takes effect at once (design §3), which is the whole reason this replaces a picker that had
 * Cancel and Done.
 *
 * ## It is presentational, and that is load-bearing
 *
 * It owns the sheet's own view state -- which of the three views is showing, which month and
 * year, which drop-down list is open, and where the twelve-year window starts (`data-model.md`
 * calls this the sheet view state, and says it is discarded on close). It reads **no** database
 * and imports no service: the calendar index arrives as a prop, already built by
 * `calendarModel.buildIndex` from `DatabaseService.getCalendarIndexRows` in `JournalScreen`
 * (plan.md item 2). That separation is what lets the whole of this component be tested without
 * a database, and it is why `CalendarSheet.test.js` is as thorough as it is.
 *
 * It reports upward **exactly twice**:
 *
 *   `onPick(period)`  a day, a month or a year was really chosen
 *   `onClose()`       the sheet was dismissed with nothing chosen (FR-003)
 *
 * Everything else -- the arrows, switching Date/Month/Year, opening or closing a drop-down
 * list, choosing a month or a year *inside* a list -- is **pure browsing** and calls neither.
 * Somebody hunting for last March must be able to wander the whole calendar without the Journal
 * changing under them, and a drop-down list exists to move the calendar rather than to choose.
 *
 * ⚠ **It does not close itself on a pick.** A pick calls `onPick` and nothing else; `JournalScreen`
 * stops rendering the sheet, which is what spec scenario 5 ("a day with memories is tapped, then
 * it closes") describes from the outside. Closing here *as well* would be the sheet and the
 * screen both deciding, and the test file pins this side of it so the two cannot disagree.
 *
 * ## One optional line from the caller: `note` (019)
 *
 * The Family and Friends books let a reader narrow the calendar to chosen faces, and a narrowed
 * calendar that says nothing about it reads as "these people recorded almost nothing". So those
 * screens pass one finished string -- "Dots for: Huda and Sami" -- which is drawn under the view
 * switch. **This component words none of it**, and the Journal tab passes nothing and renders
 * nothing new. See the prop's own note below.
 *
 * ## Four optional props that let another feature borrow this calendar (036 T020)
 *
 * Same Year (`036`) wants this calendar rather than a second one, and wants it slightly
 * differently: Month and Year only with no single day to show, opening on Month, a period that
 * is *open* in a chosen person's life pickable even with no memories in it, and a line under
 * the twelve months offering "The whole of 2019" (FR-021, FR-022). Four optional props, each
 * documented at its own default below:
 *
 *   `views`              which of Date/Month/Year the switch offers
 *   `startView`          which view a freshly opened sheet starts on
 *   `isOpen(period)`     a month or year pickable even with no count -- it only ever adds
 *   `monthFooter(year)`  one caller-supplied line under Month view's tiles
 *
 * ⚠ **The acceptance bar for all four is the four callers that pass none of them** -- the
 * Journal tab, a person's journal, Family and Home -- because FR-025 is *"The Journal's own
 * calendar MUST keep working as today."* So every one of them defaults to today's behaviour by
 * construction rather than by coincidence: `viewsOffered` hands back the `VIEWS` array itself,
 * `initialView` returns `openingView`'s own state object untouched, `periodPickable` falls
 * through to `count > 0`, and `renderMonthView` adds no wrapping element when there is no
 * footer to wrap. `CalendarSheet.test.js`'s last 036 case compares the rendered tree on every
 * view, and the four screens' own calendar suites are what prove it from the outside.
 *
 * ## A fifth optional prop that turns the sheet's "year" into an age (041 T010, `ageForm`)
 *
 * Same Age (`041`) wants this same calendar, Month and its twelve-at-a-time Year view carried
 * over almost unchanged -- but reads a "year" as an age (contracts/calendar-sheet-age-form.md),
 * the phone counterpart of 040's web contract (`calendar-age-form.md`), mirrored rather than
 * shared: the two features share no code, only a design.
 *
 * `ageForm = { yearLine(age), wholeLabel(age) }` is the one new prop. Absent, it changes nothing
 * (FR-020, by the same by-construction discipline as the four props above: `ages` below is
 * `Boolean(ageForm)`, and every `ages`-gated branch takes the branch 036 already had when it is
 * false). Given, the sheet's own `year` is simply reused to mean an age everywhere it already
 * was one -- the index lookups, the arrows, the twelve-at-a-time window, the current choice --
 * and only three things are genuinely new: the tabs read Month and Age rather than Month and
 * Year (`VIEWS_AGE`), Date is never offered, and the two boundaries that speak of an age by name
 * rather than by standing in for a year -- `picked` coming in as `{ age, month }` or `{ age }`
 * (`agePickedAsPeriod`) and `onPick` going out the same way. The Month view's own heading and
 * foot ("Age {N}", `yearLine(N)`, `wholeLabel(N)`) and the Age view's own ("Ages {start} –
 * {start + 11}") are new words this file speaks itself, gathered with `STEP_LABELS` as this
 * file's own wording, or come from `ageForm`'s two functions -- never both.
 *
 * ## Civil dates
 *
 * ⚠ **Nothing here hands a date string to `new Date`.** A date-only string parses, per the
 * language's own specification, as midnight **UTC**, so reading the day back west of Greenwich
 * gives the day before -- the defect FR-011 exists to prevent, and the one that has already cost
 * this project production bugs. (The exact spelling is not written out even in this comment: the
 * guard named below greps the file's text, comments included, and it is right to.) Years, months and
 * days are read out of a `'YYYY-MM-DD'` string with a regex, and all the calendar arithmetic
 * belongs to `calendarModel`, which holds itself to the same rule. The one `Date` in the whole
 * feature is built from numeric parts, inside `calendarModel.monthGrid`, which is a local
 * calendar day rather than an instant. `src/utils/__tests__/calendarModel.test.js` greps this
 * file to keep it that way.
 *
 * ## Why this is one file with two parameters, and not two files
 *
 * `CalendarSheet.js` and `CalendarSheet.web.js` both exist and both still resolve by platform --
 * which is the whole of the convention `CalendarPickerModal.js`'s header documents, and the
 * reason **web extensions must not be added to metro's `sourceExts`**. What they no longer do is
 * hold a copy of this component each.
 *
 * They were two copies, briefly, and the measurement is what settled it: 42 lines differed in
 * total and **exactly five of them were code** -- one animation driver and four lines of width on
 * the sheet. The other ~750, the whole component body and the whole stylesheet, were byte for
 * byte the same. For comparison, `CalendarPickerModal`'s two files differ in 73% of their lines
 * (they are two genuinely different implementations, one of them the platform's own control) and
 * `MediaExplorerSheet`'s in 11%. So the convention this repository actually holds is *a `.web.js`
 * where the platforms genuinely diverge*, and this calendar diverges in two facts about the
 * browser rather than in anything about a calendar.
 *
 * The two facts arrive as parameters:
 *
 *   `useNativeDriver`  true on a phone; **false** on the web, where there is no native animated
 *                      module and `react-native-web` runs the animation itself (asking for the
 *                      native driver there warns and falls back to this anyway).
 *   `sheetStyle`       an extra style over `styles.sheet`. The web passes a width cap and a
 *                      centring, because a browser window is far wider than a phone and a
 *                      calendar stretched across a monitor would put a day tile the size of a
 *                      playing card in each corner of it. A phone passes nothing.
 *
 * A thing that looks as though it ought to be a third and is not: **the pointer cursor.**
 * `react-native-web` already gives every `TouchableOpacity` `cursor: 'pointer'` and -- the part
 * worth having -- withholds it from a `disabled` one (`TouchableOpacity/index.js`,
 * `styles.actionable`), so setting it here would be redundant on every control and *wrong* on a
 * faded day, where it would invite a tap that is never going to be answered.
 *
 * Android's back button has no counterpart in a browser, and needs no parameter either:
 * `react-native-web`'s own `Modal` calls `onRequestClose` for the **Escape** key, which is the
 * web's way of dismissing a dialog. So FR-003's third way out is one line of this file for both.
 *
 * Accessibility labels and roles are T009's, deliberately, so that they are written over the
 * finished shape. Two things here are for their benefit: the body is a `ScrollView`, so the
 * sheet scrolls rather than overflowing at the phone's largest text size (FR-014), and no tile's
 * text carries a `numberOfLines` that could cut a label off.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import {
  WEEKDAY_NAMES,
  dayTileWords,
  monthGrid,
  monthKey,
  stepMonth,
  stepWindow,
  stepYear,
  windowStartFor,
} from '../../utils/calendarModel';
import { monthName } from '../../utils/periodDate';
import { toDateKey } from '../../utils/journalDate';
// 067 T025, FR-008: the time stepper beneath the calendar reuses the same hour/minute arithmetic
// that `DateTimeField.js` used for its own time stepper before 100 T005 removed it -- see
// `timeOfDay.js`'s own header for why it is plain `{hour, minute}` numbers and never a `Date`.
import { hour12Of, isPmHour, stepHour, stepMinute, toggleAmPmHour } from '../../utils/timeOfDay';
// T009, FR-014: `memoriesLabel` is the one home of the words a count is said in -- the month
// heading says them, the date bar says them, and a tile's spoken label is the third thing that
// must not drift from the other two.
import { memoriesLabel } from './CalendarListHeading';
import { makeStyles } from '../../theme/makeStyles';
import { PaletteOverride, useLook } from '../../theme/LookProvider';
import { palettes } from '../../theme/palettes';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

/** How far the sheet travels on its way up, and the tallest it is allowed to be. */
const SHEET_MAX_HEIGHT = Math.round(SCREEN_HEIGHT * 0.88);

/**
 * 041 T010: how far ‹ › in the age form's Month view look for the next age with something
 * before giving up and staying put (`nextAgeWithSomething`) -- the web contract's own bound
 * (`calendar-age-form.md`'s implementation), kept the same here so the two forms agree on how
 * far "browsing still works" reaches.
 */
const AGE_SEARCH_LIMIT = 150;

/**
 * The parchment palette of the approved prototype (`docs/prototypes/journal-calendar-prototype.html`,
 * "Phone app" mode), which is also the web calendar's: the same calendar in both apps, as the
 * design says, without sharing a line of code.
 *
 * Exported so that the test file can assert the colours a person sees against the names they
 * are kept under here, rather than carrying a second copy of the hex values; both platform entry
 * points re-export it, so a caller gets the same object whichever it imports. Blue is reserved
 * for the current choice and gold for today; nothing else in the sheet may use either.
 */
export function calendarSheetColours(palette) {
  return {
    paper: palette.calendarPaper,
    paperShade: palette.calendarPaperShade,
    tile: palette.calendarTile,
    tileEmpty: palette.calendarTileEmpty,
    rule: palette.calendarRule,
    ink: palette.calendarInk,
    inkSoft: palette.calendarInkSoft,
    faded: palette.calendarFaded,
    picked: palette.calendarPicked,
    pickedSoft: palette.calendarPickedSoft,
    pickedInk: palette.onPrimary,
    today: palette.calendarToday,
    backdrop: palette.overlaySoft,
    grab: palette.calendarGrab,
  };
}

/** The White values, as the tests and the platform entry points have always read them. */
export const CALENDAR_SHEET_COLOURS = calendarSheetColours(palettes.white);

/** The three views, in the order the switch draws them. */
const VIEWS = [
  ['date', 'Date'],
  ['month', 'Month'],
  ['year', 'Year'],
];

/**
 * 102 T017 (FR-008): the New Journal's calendar offers a fourth view, "All time". It is a switch
 * entry and not a view: choosing it picks `{kind: 'all'}` and the screen closes the sheet, so
 * `state.view` is never `'all'`. Only `allowAll` adds it.
 */
const VIEWS_WITH_ALL = [...VIEWS, ['all', 'All time']];

/**
 * 102 T024 (FR-021): a view tab is about 31 high (14 text, 7 above and below); on the New
 * Journal's sheet (`allowAll`) 7 more above and below take it to 44. Classic's tabs are unchanged.
 */
const ALL_VIEW_TAB_SLOP = { top: 7, bottom: 7 };

/**
 * 102 T017: the Journal's own colours (`screenStyleColours(...).calendar`) read as the palette keys
 * this sheet's styles are built from. Surfaces, text and borders are the Journal's; the look's
 * accent marks the chosen tab, the chosen day/month/year and today's ring.
 */
function palettedWith(palette, colours) {
  return {
    ...palette,
    calendarPaper: colours.sheet,
    calendarPaperShade: colours.line,
    calendarTile: colours.soft,
    calendarTileEmpty: colours.sheet,
    calendarRule: colours.line,
    calendarInk: colours.text,
    calendarInkSoft: colours.quiet,
    calendarFaded: colours.quiet,
    calendarPicked: colours.accent,
    calendarPickedSoft: colours.soft,
    onPrimary: colours.onAccent,
    calendarToday: colours.accent,
    calendarGrab: colours.line,
  };
}

/**
 * 041 T010: the same three slots with the Year tab reading "Age" -- `ageForm`'s own tabs
 * (contracts/calendar-sheet-age-form.md: "Tabs read Month and Age"). `viewsOffered` below also
 * drops Date from this one unconditionally: there is no single day in anybody's age, so it is
 * never offered under `ageForm`, whatever the caller's own `views` says.
 */
const VIEWS_AGE = [
  ['date', 'Date'],
  ['month', 'Month'],
  ['year', 'Age'],
];

/**
 * Which views a caller has asked for, in **this** list's order rather than the caller's (036
 * T020, `views`; 041 T010, `ages`).
 *
 * ⚠ It returns `VIEWS` *itself* when `ages` is false and the prop says nothing, so the unset
 * path is not merely equivalent to today's but identical to it -- same array, same order, same
 * objects, and therefore the same rendered switch down to the key order. That is what FR-025/
 * FR-020 ("the Journal's own calendar MUST keep working as today") asks of this prop, and it is
 * cheaper to guarantee by identity than to prove by comparison.
 *
 * An empty list, or anything that is not a list, is read as *the caller said nothing useful*
 * and not as *offer no views at all*: a sheet with no view switch is one somebody could enter
 * and never leave, and a malformed prop is not a reason to build one.
 */
function viewsOffered(views, ages, allowAll = false) {
  const source = ages ? VIEWS_AGE.filter(([view]) => view !== 'date') : (allowAll ? VIEWS_WITH_ALL : VIEWS);
  if (!Array.isArray(views)) return source;
  const wanted = source.filter(([view]) => views.includes(view));
  return wanted.length ? wanted : source;
}

/**
 * What ◄ ► would move, given the current list and view -- the open list first, then the view,
 * exactly as `step` below reads them. `step` is built on this rather than beside it, so the
 * sheet's own ◄ ► can never be labelled one thing and do another: the same branching decides
 * both the action and, through `STEP_LABELS`, the word spoken for it.
 *
 * T009 fix round 1 (item 2): the owner ruled these two buttons in, over FR-014's opening clause
 * ("usable with screen readers") rather than its enumerated list -- they are the only way to
 * move the sheet's own month, year or twelve-year window at all, and leaving them silent would
 * leave a screen-reader user unable to navigate the sheet.
 */
function stepTarget(state) {
  if (state.list === 'month') return 'year';
  if (state.list === 'year') return 'window';
  if (state.view === 'date') return 'month';
  if (state.view === 'month') return 'year';
  return 'window'; // view === 'year'
}

/** The owner's own wording for each of `stepTarget`'s three answers, ◄ then ►. */
const STEP_LABELS = {
  month: ['Previous month', 'Next month'],
  year: ['Previous year', 'Next year'],
  window: ['Earlier years', 'Later years'],
};

/**
 * 041 T010: the age form's own words for ◄ ► -- `stepTarget`'s `'year'` answer is really "the
 * previous/next age with something" there (Month view), and its `'window'` answer is the Age
 * view's twelve-at-a-time page. `'month'` never arises under `ageForm` (Date view is never
 * offered), so it is not a key here.
 */
const AGE_STEP_LABELS = {
  year: ['Previous age', 'Next age'],
  window: ['Earlier ages', 'Later ages'],
};

/**
 * 041 T010: the sheet's own words for the age form -- gathered here with `STEP_LABELS` above,
 * which is this file's one home for the words it speaks itself, as opposed to `ageForm`'s own
 * `yearLine`/`wholeLabel` (contracts/calendar-sheet-age-form.md: "Words come from the sheet's
 * wording module or from `ageForm`").
 */

/** The Month view's heading, and the base of an Age-view tile's spoken name: "Age 30". */
function ageHeaderText(age) {
  return `Age ${age}`;
}

/** The Age view's own heading for the twelve ages from `start`: "Ages 24 – 35". */
function agesHeaderText(start) {
  return `Ages ${start} – ${start + 11}`;
}

/** A month tile's spoken name under the age form -- "June, age 30" rather than "June 30", which
 * reads as a year. */
function ageMonthLabel(age, month) {
  return `${monthName(month)}, age ${age}`;
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * `{year, month, day, key}` read out of a `'YYYY-MM-DD'` string, or null for anything else.
 *
 * The leading date part and nothing else, which is `calendarModel.dayKeyOf`'s answer by
 * construction -- the same regex over the same three groups -- so this file and the model place
 * a memory on the same day. It exists alongside `dayKeyOf` rather than instead of it because the
 * grid needs the three *numbers* (which month to draw, which year to window around) and
 * `dayKeyOf` answers only with the key.
 *
 * ⚠ `key` is the normalised form, and the comparisons below use it rather than the raw prop: a
 * stored date may carry a time (`'2026-11-05T23:30:00Z'`), and a raw-string comparison would
 * silently mark no day at all while the month and the year drawn around it were right -- a sheet
 * that opens on the correct month with nothing marked on it.
 */
function civilDay(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(DAY_KEY);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    key: `${match[1]}-${match[2]}-${match[3]}`,
  };
}

/**
 * 041 T010: the age form's picked period -- `{ age, month }` or `{ age }` -- read as the sheet's
 * own `{ kind, year, month }` shape, in which an age takes the year's place exactly as the index
 * does (contracts/calendar-sheet-age-form.md). It is the mirror, at this one boundary, of what
 * `onPick` hands back below: everywhere *inside* the state machinery an age is simply the
 * sheet's `year`, and only `picked` coming in and `onPick` going out speak of an age at all.
 *
 * Anything else -- absent, not an object, an `age` that is not a whole number -- is read as
 * nothing picked, which is `openingView`'s own fallback once `startView` (036 T020) carries the
 * sheet onto an offered view.
 */
function agePickedAsPeriod(picked) {
  if (!picked || !Number.isInteger(picked.age)) return null;
  return Number.isInteger(picked.month)
    ? { kind: 'month', year: picked.age, month: picked.month }
    : { kind: 'year', year: picked.age };
}

/**
 * FR-014's spoken label for a tile: its own words, then its count -- or "unavailable" for a
 * faded one, which is what a faded tile says instead of a count it does not have. `showCount`
 * is false inside a drop-down list, matching what the tile shows there: the comment above this
 * file's tile renderers already rules that a list is for moving the calendar, not for answering
 * how many memories a month passed through holds, and the spoken label follows the same rule
 * rather than saying more than the tile shows.
 *
 * T009 fix round 1: the day tile's own words (the weekday, day, month and year) come from
 * `calendarModel.dayTileWords`, not from a copy kept here -- `calendarModel.js` is already the
 * one place a civil date in this feature becomes words, for exactly the reason `WEEKDAY_NAMES`
 * lives there and not in this component.
 */
function tileAccessibilityLabel(words, empty, count, showCount) {
  if (empty) return `${words}, unavailable`;
  return showCount ? `${words}, ${memoriesLabel(count)}` : words;
}

/**
 * The view state a freshly opened sheet starts in.
 *
 * A picked month opens Month view and a picked year opens Year view, so that reopening the sheet
 * puts somebody back where the Journal already is rather than making them find it again. A
 * picked day -- and nothing picked at all -- opens Date view on that day's month (spec
 * scenario 1), falling back to today's month and, if even that is unreadable, to a month that at
 * least exists. The window always starts six years back, so the year on screen sits in the
 * middle of the twelve rather than in a corner of them.
 */
function openingView(picked, today) {
  if (picked && picked.kind === 'month'
    && Number.isInteger(picked.year) && Number.isInteger(picked.month)) {
    return {
      view: 'month', year: picked.year, month: picked.month, list: null,
      windowStart: windowStartFor(picked.year),
    };
  }

  if (picked && picked.kind === 'year' && Number.isInteger(picked.year)) {
    return {
      view: 'year', year: picked.year, month: 1, list: null,
      windowStart: windowStartFor(picked.year),
    };
  }

  const day = (picked && picked.kind === 'day' ? civilDay(picked.date) : null)
    || civilDay(today)
    || { year: 1970, month: 1 };

  return {
    view: 'date', year: day.year, month: day.month, list: null,
    windowStart: windowStartFor(day.year),
  };
}

/**
 * The same, with the two 036 T020 props applied: `startView` wins over what the picked period
 * would have chosen, and whichever view is left must be one the switch is actually offering.
 *
 * Both halves are about the same failure. `openingView` answers Date view for a picked day, and
 * a caller passing `views={['month', 'year']}` has removed the only tab that would have got
 * somebody off it -- a sheet opened on a view it does not admit to having, with no way out but
 * the ✕. So an unoffered view falls back to the first one that *is* offered, keeping the year
 * and month `openingView` worked out: Same Year's Month view of the open year, rather than some
 * default month.
 *
 * `startView` is deliberately part of **opening** and nothing else -- it is read by the effect
 * that resets the view state when the sheet is reopened, so somebody who browsed off to Year
 * view and closed the sheet is back on Month next time, exactly as somebody who browsed off to
 * 2029 is back on the picked year. A caller cannot drive the current view with it.
 */
function initialView(picked, today, offered = VIEWS, startView = null) {
  const state = openingView(picked, today);
  const keys = offered.map(([view]) => view);

  if (startView && keys.includes(startView)) return { ...state, view: startView };
  if (!keys.includes(state.view)) return { ...state, view: keys[0] };
  return state;
}

/** How many memories the index holds for a key: a number, and 0 for a period with none. */
function countFor(map, key) {
  if (!map || typeof map.get !== 'function') return 0;
  const held = map.get(key);
  return typeof held === 'number' ? held : 0;
}

const CalendarSheetInner = ({
  visible,
  picked = null,
  index = null,
  today,
  onPick,
  onClose,
  /**
   * One line under the view switch, saying whose memories this calendar is marking -- or
   * nothing at all, which is what the Journal tab passes (019 review fix round 1).
   *
   * ⚠ **It is an already-composed string, and this component composes nothing.** No names are
   * joined here and no "everyone" is worded here: the screen that knows who was chosen is the
   * screen that says it, as it already words its own empty message and its faces row. That is
   * what keeps 016's sheet 016's -- there is no `chosen`, `people` or `isGroup` prop, and a
   * caller that passes nothing renders exactly what it rendered before this prop existed.
   *
   * Empty or null is "nothing to say", and draws nothing -- not a blank line, which would push
   * the calendar down for no words.
   */
  note = null,
  /**
   * 028: `yyyy-MM-dd` days that hold only an event (no memory). On Date view those day tiles are
   * pickable and not faded, without adding to any count; Month and Year are untouched, so a month
   * or year holding only extra days stays faded there. Absent or empty: exactly as before.
   */
  extraDays = null,
  /**
   * 036 T020: which of Date, Month and Year the switch offers, as a list of their keys --
   * `['month', 'year']` for Same Year, which has no single day to show (FR-021). Order does not
   * matter; the switch draws them in its own. Absent, empty or malformed: all three, exactly as
   * before. An unoffered view is also one the sheet will not *open* on -- see `initialView`.
   *
   * ⚠ **It is one caller's constant, not something to change while the sheet is open.** Which
   * view is *showing* is this component's own state, settled at opening; the switch is drawn
   * from this prop on every render. So taking away the view somebody is currently on would
   * leave them on a view with no tab, and there is deliberately no re-coercion for it: a
   * never-exercised correction is a code path nothing could keep honest. Every caller passes a
   * literal.
   */
  views = null,
  /**
   * 036 T020: which view a freshly opened sheet starts on, overriding what the picked period
   * would have chosen -- `'month'` for Same Year, which taps a whole year and wants its twelve
   * months rather than twelve years (FR-021). Ignored unless it is one of the offered views.
   * Absent: whatever the picked period chooses, exactly as before.
   */
  startView = null,
  /**
   * 036 T020: whether a **month or year** period is pickable, asked with the same object
   * `onPick` would be given -- `{kind: 'month', year, month}` or `{kind: 'year', year}`.
   *
   * It exists for FR-021: *"a period holding only life events can be picked and shows no
   * count"*, and *"while a chosen person is loading or has failed, a period with nothing known
   * is not faded"*. Both are periods the index has no memories for and which must still not
   * look dead, and the same must hold **in the year drop-down list**, which is a second
   * renderer and the half that would otherwise be missed.
   *
   * ⚠ **It widens the emptiness test and never narrows it**: a tile is pickable if it already
   * has a count **or** this answers true, so `isOpen` can open an empty period and can never
   * close a period the index has memories in. Every clause this prop exists for is permissive,
   * and nothing in FR-021 asks for the other direction -- a caller that wrote `isOpen` from a
   * life-event or loading index alone (the natural reading) would otherwise fade and disable
   * every month that does have memories, which is FR-021's first clause inverted. It is also
   * what keeps the tile self-consistent: were a counted period closable, it would render faded
   * and disabled while still drawing its count, and speak "unavailable" with no count at all.
   * The count itself is untouched either way -- an open period with none shows none and speaks
   * none, exactly as 028's `extraDays` day does.
   *
   * ⚠ **It is not asked about a day.** `extraDays` is already the day-level version of this
   * question, and two props deciding one tile is how they come to disagree; Date view is also
   * the one view Same Year does not offer. Absent or not a function: the count decides, exactly
   * as before.
   */
  isOpen = null,
  /**
   * 036 T020: one caller-supplied line under Month view's own twelve tiles, given the year on
   * screen -- Same Year's "The whole of 2019" (FR-022). It moves with the arrows, because the
   * year it is given is the year the tiles above it belong to.
   *
   * ⚠ **This component words none of it**, as it words none of `note`: FR-022 offers the whole
   * year *"when that year has something"*, which only the caller can answer, so returning
   * nothing for a year is how it says no -- and nothing is drawn, not a blank row. It is not
   * drawn inside the month drop-down list either, which shows the same twelve tiles but is a
   * browsing device that chooses nothing. Absent or not a function: no footer, exactly as
   * before.
   */
  monthFooter = null,
  /**
   * 041 T010: with it, the sheet's "year" is an age (contracts/calendar-sheet-age-form.md) --
   * `{ yearLine(age), wholeLabel(age) }`, both returning a plain string (or nothing, which draws
   * nothing, exactly as `note` and `monthFooter` already do):
   *
   *   `yearLine(age)`    the line under the Month view's "Age {age}" heading -- each person's
   *                      year for that age, "—" where the caller says nobody has reached it yet
   *                      or has died by it. This component words none of it, as it words none
   *                      of `note`.
   *   `wholeLabel(age)`  "The whole of age {age}", spoken on the foot this component draws and
   *                      taps itself (see `renderMonthView`) -- unlike `monthFooter` above, whose
   *                      caller builds and taps its own node, `ageForm` supplies only the words
   *                      and the sheet decides when to show them and what a tap on them does.
   *
   * Absent, `null`, or anything else falsy: the sheet is exactly as 036 leaves it (FR-020) --
   * `views`/`startView`/`isOpen`/`monthFooter` above still work as they always have, Date is
   * still offered, the index is still read as years, and a pick is still `{kind, year, month}`.
   * `ages` below is the one flag everything that follows reads off.
   */
  ageForm = null,
  /**
   * 067 T025, FR-008: Date view only. `true` replaces a day tile's emptiness test (`count === 0`)
   * with "this day is after `today`" -- every day on or before today becomes pickable whatever
   * its count, and every day after today stays unpickable even with a memory already on it. The
   * caller editing a memory's date wants exactly this: any day up to and including today, never
   * one that has not happened yet. It touches nothing outside `renderDayTile`: not Month view,
   * not Year view, not `extraDays`, not the picked mark, not `onPick`'s own shape -- a pick is
   * still `{kind: 'day', date}` and the caller is still the only thing that decides what a pick
   * does next (see this file's header: "it reports upward exactly twice").
   *
   * Absent or false: the day grid is exactly as before, by construction -- `renderDayTile`'s own
   * `empty` falls through to the same `count === 0 && !extraOnly` it already had.
   */
  anyPastDay = false,
  /**
   * 067 T025, FR-008: "time underneath" -- a plain `{hour, minute}` civil time of day (24-hour
   * `hour` 0-23, `minute` 0-59), drawn as a stepper under Date view's own grid, directly below
   * the day it opened on. **Never a `Date`** -- see `utils/timeOfDay.js`'s header for why a time
   * of day has no timezone to begin with, and so nothing is gained and a drift is risked by
   * wrapping it in an instant the way `extraDays`' caller or `picked`'s `'day'` kind never do for
   * a date. The caller owns the value, exactly as it owns `picked`: this component only steps it
   * and reports the result through `onTimeChange`, the same "reports upward and does not decide"
   * shape as `onPick`/`onClose` (see this file's header).
   *
   * Drawn only in Date view, and only together with `onTimeChange`: either absent, or `hour`/
   * `minute` not both whole numbers, or `onTimeChange` not a function, and nothing is drawn --
   * exactly as before this prop existed, the same by-construction default every optional prop
   * above it holds to.
   */
  time = null,
  /** 067 T025: `({hour, minute}) => void`, called with the stepped time whenever a stepper
   * button is pressed. See `time` above for the shape and for why this exists alongside `onPick`
   * rather than folded into it: a time of day is not part of *which* day is picked, and a caller
   * reads this independently of when, or whether, a day is ever tapped. */
  onTimeChange = null,
  /**
   * 067 T033: one caller-supplied node, pinned below the scrolling body, Date view only --
   * `CaptureScreen`'s own "Done" for its `anyPastDay` full screen (its header: "there is no
   * Apply and no Done -- a tap takes effect at once", which is still true of this sheet's own
   * controls; `dateFooter` is the *caller's* control, not a second one of this component's own).
   *
   * ⚠ **It has to be drawn here, inside this component's own `Modal`, and not by the caller as a
   * sibling.** This sheet wraps itself in a real native `Modal` unconditionally (see this file's
   * own `<Modal>` below), which on both platforms presents in its own native layer outside the
   * normal view hierarchy -- a sibling `View` the caller renders next to this component, however
   * it is styled (`zIndex`, `elevation`), is a no-op against that: those only order views within
   * one native hierarchy, and a `Modal`'s is not it. A control the caller needs to be reachable
   * while this sheet is open has nowhere else to go.
   *
   * Absent: nothing extra is drawn, exactly as before this prop existed -- the four callers that
   * pass nothing are untouched by construction, the same discipline `monthFooter`/`note`/`ageForm`
   * above hold to. Scoped to Date view only because that is the one view a caller of `anyPastDay`
   * has any use for it in; a caller wanting it on Month or Year view as well is not this task's.
   */
  dateFooter = null,
  /**
   * 102 T017 (FR-008): the Journal's own colours for this sheet -- `{sheet, text, quiet, line,
   * soft, accent, onAccent}` -- replacing the parchment palette. Only the New Journal passes it;
   * absent, the sheet is Classic's, byte for byte.
   */
  colours = null,
  /**
   * 102 T017 (FR-008): adds a fourth tab "All time", which calls `onPick({kind: 'all'})` (the
   * screen closes the sheet, as for any pick). Only the New Journal passes it.
   */
  allowAll = false,
  // The two platform facts, defaulting to a phone's answers -- see this file's header.
  useNativeDriver = true,
  sheetStyle = null,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const C = calendarSheetColours(palette);
  // `today` is the device's civil day unless the caller says otherwise, through the one helper
  // that answers "which day is this instant on" for this app. A `Date` is an instant and reading
  // its local parts is the right thing to do with one; a date *string* is not, which is why the
  // prop itself is a `'YYYY-MM-DD'` key and is never parsed here.
  const todayKey = today || toDateKey(new Date());

  // 041 T010: whether the age form is on. Every "year" below -- the index lookups, the arrows,
  // the window, the current choice -- is reused unmodified to mean an age; only the few things
  // this comment's neighbours call out (the tabs' own words, the header, the foot, the picked
  // shape at the two boundaries, and "no today") read `ages` at all. That is what makes FR-020's
  // bar -- every existing caller, unchanged -- true by construction rather than by a parallel
  // implementation: an absent `ageForm` makes `ages` false, and every `ages`-gated branch below
  // then takes the branch 036 already had.
  const ages = Boolean(ageForm);

  // Derived from props alone, and `VIEWS` itself when `views` says nothing and `ageForm` is
  // absent -- see `viewsOffered`.
  const offered = viewsOffered(views, ages, allowAll);

  // 041 T010: the twelve-at-a-time window is the sheet's own (`windowStartFor`/`stepWindow`); the
  // age form only additionally never starts or steps it below 0 -- there is no age -1.
  const windowFor = (year) => (ages ? Math.max(0, windowStartFor(year)) : windowStartFor(year));

  // 041 T010: `picked` read as an age under the age form -- see `agePickedAsPeriod`. A missing
  // or unresolvable age (nothing yet, or the old `{kind, year, month}` shape passed by mistake)
  // falls back to age 0 rather than to `null` -- which `openingView` would otherwise read as
  // "nothing picked at all" and answer with *today's calendar year*, the one fallback that
  // exists for the plain sheet and makes no sense here: a reader would see "Age 2026" rather
  // than a neutral or merely-not-yet-ready sheet. Fix round 1 (Important): found by review
  // before any real caller existed to trigger it, but Task 11 opening the sheet while an age is
  // still loading would have hit it immediately.
  const effectivePicked = ages ? (agePickedAsPeriod(picked) || { kind: 'year', year: 0 }) : picked;

  const [state, setState] = useState(() => {
    const initial = initialView(effectivePicked, todayKey, offered, startView);
    return { ...initial, windowStart: windowFor(initial.year) };
  });

  // ---------------------------------------------------------------------------------------------
  // Opening: the slide up (FR-001), and the view state discarded on close (`data-model.md`).
  //
  // One `Animated.Value` and one `useEffect`, rather than `MediaExplorerSheet`'s pan responder
  // and three snap points: that sheet can be dragged between a collapsed and an expanded height,
  // and this one has a single position, so the gesture handling it needs is none. The approved
  // prototype's grab bar is decorative there too (`.grab` is a plain element with no handler),
  // and inventing a drag the design does not ask for would be a gesture nobody specified.
  //
  // The same effect resets the view state whenever the sheet is reopened, which is what
  // "discarded on close" means in practice: somebody who browsed off to 2029 and gave up is not
  // dropped back in 2029 next time. It follows `CalendarPickerModal`'s own
  // `useEffect(..., [visible])` for this, for the same reason and in the same shape.
  // ---------------------------------------------------------------------------------------------
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) {
      slide.setValue(0);
      return;
    }
    const initial = initialView(effectivePicked, todayKey, offered, startView);
    setState({ ...initial, windowStart: windowFor(initial.year) });
    Animated.timing(slide, { toValue: 1, duration: 220, useNativeDriver }).start();
    // `picked`, `todayKey` and `useNativeDriver` are deliberately not dependencies: this is
    // about *opening*, and re-running it because the Journal's own date changed would throw away
    // where somebody had browsed to while the sheet was open in front of them. `offered` and
    // `startView` (036 T020) are out for the same reason and more sharply: they are what
    // *opening* decides, so re-reading them mid-browse would snap a reader back to the starting
    // view while they were still looking at the sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // ---------------------------------------------------------------------------------------------
  // Browsing. Not one of these tells the Journal anything.
  //
  // `step` and `switchView` are plain functions rather than `useCallback`s (041 T010): both now
  // close over `ages` and, through `nextAgeWithSomething`, over `index` and `isOpen`, none of
  // which a `useCallback([])` memoised once at mount would ever re-read. 036's own two,
  // `toggleMonthList`/`toggleYearList` below, close over nothing that can change and are left as
  // they were.
  // ---------------------------------------------------------------------------------------------

  /**
   * ◄ ► move by whatever set is on screen -- the open list first, then the view, read through
   * `stepTarget` so this and the buttons' own spoken labels read the same branching rather than
   * two copies of it (T009 fix round 1, item 2).
   *
   * 041 T010: under the age form, Month view's ◄ ► (`stepTarget`'s `'year'` answer) move to the
   * previous or next age *with something* rather than the next number (`nextAgeWithSomething`,
   * FR-010), and the Age view's own page (`'window'`) never starts below 0 (`windowFor`).
   */
  const step = (delta) => {
    setState((s) => {
      const target = stepTarget(s);
      if (ages && target === 'year') return { ...s, year: nextAgeWithSomething(s.year, delta) };
      if (target === 'month') {
        const next = stepMonth(s.year, s.month, delta);
        return { ...s, year: next.year, month: next.month };
      }
      if (target === 'year') return { ...s, year: stepYear(s.year, delta) };
      const nextStart = stepWindow(s.windowStart, delta);
      return { ...s, windowStart: ages ? Math.max(0, nextStart) : nextStart }; // target === 'window'
    });
  };

  const switchView = (view) => {
    setState((s) => ({ ...s, view, list: null, windowStart: windowFor(s.year) }));
  };

  /** Design §3: a second tap of the open header closes its own list, having chosen nothing. */
  const toggleMonthList = useCallback(() => {
    setState((s) => ({ ...s, list: s.list === 'month' ? null : 'month' }));
  }, []);

  // Opening the year list rebuilds the window around the year on screen *now*, not the year the
  // sheet was opened on: after ◄ ► have moved the year, the twelve offered must be the twelve
  // around where somebody has got to.
  const toggleYearList = useCallback(() => {
    setState((s) => (s.list === 'year'
      ? { ...s, list: null }
      : { ...s, list: 'year', windowStart: windowStartFor(s.year) }));
  }, []);

  // ---------------------------------------------------------------------------------------------
  // What the index says, and the current choice.
  //
  // There is no "not loaded yet" state here, and that is a deliberate difference from the web's
  // 014 calendar, which has one because its index comes over the network and can fail. This one
  // is read from the phone's own database (plan.md: no server change), and the spec's own edge
  // case says what an absent index looks like -- *"An empty journal: the calendar opens with
  // everything faded"*. So a missing index is drawn as a journal with nothing in it, which is
  // both the honest reading and the fail-closed one: nothing can be picked that is not there.
  // ---------------------------------------------------------------------------------------------

  const dayCount = (key) => countFor(index && index.days, key);
  const monthCount = (year, month) => countFor(index && index.months, monthKey(year, month));
  const yearCount = (year) => countFor(index && index.years, String(year));

  // The month and the year the current choice falls in. A picked day names a definite month and
  // year -- the ones its own date falls in -- so the mark follows it onto Month and Year view
  // too. A picked year names no particular month, so no month tile ever matches it.
  //
  // 041 T010: read off `effectivePicked`, not the raw `picked` prop -- under the age form it is
  // `picked` already translated from `{ age, month }` into this same shape (`agePickedAsPeriod`),
  // so the mark follows an age onto the Month and Age views exactly as it follows a year today.
  const pickedIn = (() => {
    if (effectivePicked && effectivePicked.kind === 'day') {
      const day = civilDay(effectivePicked.date);
      return day ? { year: day.year, month: day.month, key: day.key } : {};
    }
    if (effectivePicked && effectivePicked.kind === 'month') {
      return { year: effectivePicked.year, month: effectivePicked.month };
    }
    if (effectivePicked && effectivePicked.kind === 'year') return { year: effectivePicked.year };
    return {};
  })();

  const todayCivil = civilDay(todayKey) || {};

  const extraDaySet = new Set(Array.isArray(extraDays) ? extraDays : []);

  /**
   * 036 T020: whether a month or year period is pickable -- a count, **or** the caller's `isOpen`
   * saying the period is open anyway. See the prop's own note: `isOpen` only ever *adds*
   * pickability, so a period the index has memories in stays pickable whatever it answers, and
   * the count is consulted first on every branch.
   */
  const periodPickable = (period, count) => count > 0
    || (typeof isOpen === 'function' && !!isOpen(period));

  /**
   * 041 T010: whether an age holds something to show -- a count above 0, or `isOpen` keeping it
   * open anyway. The same permissive test every month and year tile already asks through
   * `periodPickable`, asked here of the age as a whole (`{kind: 'year', year: age}`, exactly the
   * object `isOpen` would be asked about a year tile) -- which is also what the Month view's
   * foot and ◄ ► below both read "has something" as, so neither can disagree with the other.
   */
  const ageHasSomething = (age) => periodPickable({ kind: 'year', year: age }, yearCount(age));

  /**
   * 041 T010: the previous or next age *with something*, one age at a time, bounded by
   * `AGE_SEARCH_LIMIT` so a journal with nothing past some age does not search forever; stays
   * put past the last one (FR-010's ‹ › "to the previous or next age with something").
   */
  const nextAgeWithSomething = (from, delta) => {
    for (let age = from + delta; age >= 0 && age <= AGE_SEARCH_LIMIT; age += delta) {
      if (ageHasSomething(age)) return age;
    }
    return from;
  };

  // ---------------------------------------------------------------------------------------------
  // The tiles.
  //
  // ⚠ **A tile inside a drop-down list carries no count**, and a tile in Month view's or Year
  // view's own grid does. FR-002 binds this sheet to behave as the web calendar does, and the
  // web's rule is `mode !== 'list' && ... count > 0` (`JournalCalendar.jsx` L452-464: *"A tile in
  // a drop-down list never shows a count"*). A list is for moving the calendar, and a count on a
  // month somebody is only passing through is a number answering a question they have not asked.
  // `CalendarSheet.test.js` pins both halves.
  //
  // `disabled` is the fade and the inertness in one: a period the index has looked up and found
  // empty cannot be tapped (FR-002's "faded, untappable empty tiles"), and leaving it tappable
  // would lead to a Journal page with nothing on it. The one exception is the month or year a
  // **drop-down list's own header names right now**: it stays tappable even when it holds
  // nothing, because choosing it again is how the list is closed, and an empty journal would
  // otherwise open a list with no way out of it (the spec's empty-journal edge case).
  // ---------------------------------------------------------------------------------------------

  const renderDayTile = (cell) => {
    const count = dayCount(cell.key);
    const isPicked = pickedIn.key === cell.key;
    const extraOnly = count === 0 && extraDaySet.has(cell.key);
    // 067 T025, FR-008: under `anyPastDay` a day's own count never decides this -- only whether
    // it is after `today`. The comparison is between two `'YYYY-MM-DD'` strings, never a `Date`:
    // that format sorts lexicographically exactly as it sorts chronologically, so this reads
    // "after today" the same way west of Greenwich as it does anywhere else, with no instant and
    // no `new Date(string)` anywhere near it (this file's own civil-date rule, above).
    const empty = anyPastDay ? cell.key > todayCivil.key : count === 0 && !extraOnly;
    // Always with its count, never dropped the way a drop-down list's tile drops it: a day is
    // never offered inside a list, so there is no "just browsing" reading to match.
    const label = tileAccessibilityLabel(
      dayTileWords(state.year, state.month, cell.day), empty, count, !extraOnly,
    );

    return (
      <TouchableOpacity
        key={cell.key}
        testID={`calendar-day-${cell.key}`}
        style={[
          styles.dayTile,
          cell.key === todayCivil.key && styles.dayTileToday,
          isPicked && styles.dayTilePicked,
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: isPicked, disabled: empty }}
        disabled={empty}
        onPress={empty ? undefined : () => onPick({ kind: 'day', date: cell.key })}
      >
        {/* No count on a day tile: a number inside a circle a few millimetres across would be
            the size of the day number itself. Counts belong to the month and year tiles, which
            have room for them -- the same division the web calendar made. */}
        <Text
          style={[
            styles.dayNumber,
            empty && styles.textFaded,
            isPicked && styles.textPicked,
          ]}
        >
          {cell.day}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderDayGrid = () => (
    <View>
      <View style={styles.weekdayRow}>
        {WEEKDAY_NAMES.map((name) => (
          <Text key={name} style={styles.weekday}>{name}</Text>
        ))}
      </View>
      {monthGrid(state.year, state.month).map((row, rowIndex) => (
        // eslint-disable-next-line react/no-array-index-key
        <View key={`row-${rowIndex}`} style={styles.dayRow}>
          {row.map((cell, cellIndex) => (cell
            ? renderDayTile(cell)
            // A blank is a spacer and nothing else: never a neighbouring month's day, so
            // nothing outside the month on screen can be counted, marked or tapped.
            // eslint-disable-next-line react/no-array-index-key
            : <View key={`blank-${rowIndex}-${cellIndex}`} style={styles.dayTile} />))}
        </View>
      ))}
    </View>
  );

  /**
   * 067 T025, FR-008: whether `time`/`onTimeChange` are both usable -- the one test every branch
   * below reads, so a malformed `time` (missing, not both whole numbers) or a missing
   * `onTimeChange` draws nothing at all, by the same discipline as every other optional prop in
   * this file (see `time`'s own note).
   */
  const timeReady = time != null
    && Number.isInteger(time.hour) && time.hour >= 0 && time.hour <= 23
    && Number.isInteger(time.minute) && time.minute >= 0 && time.minute <= 59
    && typeof onTimeChange === 'function';

  /**
   * 067 T025: the stepper itself -- two steppers (Hour, Min) and an AM/PM toggle, styled in this
   * sheet's own palette (never the time field `DateTimeField.js` used to have before 100 T005
   * removed it -- this sheet only ever reused that field's `{hour, minute}` arithmetic via
   * `timeOfDay.js`, never its visuals). Every control reports through `onTimeChange` alone and
   * never calls `onPick`: a time of day is not a day, month or year, and stepping it must not
   * read as one being chosen.
   */
  const renderTimeStepper = () => {
    const { hour, minute } = time;
    const changeHour = (delta) => onTimeChange({ hour: stepHour(hour, delta), minute });
    const changeMinute = (delta) => onTimeChange(stepMinute(hour, minute, delta));
    const flipAmPm = () => onTimeChange({ hour: toggleAmPmHour(hour), minute });
    const pm = isPmHour(hour);

    return (
      <View testID="calendar-time-stepper" style={styles.timeStepper}>
        <View style={styles.timeRule} />
        <View style={styles.timeRow}>
          <View style={styles.timeField}>
            <TouchableOpacity
              testID="calendar-time-hour-up"
              style={styles.timeStepBtn}
              onPress={() => changeHour(1)}
              accessibilityRole="button"
              accessibilityLabel="Next hour"
            >
              <Ionicons name="chevron-up" size={18} color={C.ink} />
            </TouchableOpacity>
            <Text style={styles.timeValue}>{String(hour12Of(hour)).padStart(2, '0')}</Text>
            <TouchableOpacity
              testID="calendar-time-hour-down"
              style={styles.timeStepBtn}
              onPress={() => changeHour(-1)}
              accessibilityRole="button"
              accessibilityLabel="Previous hour"
            >
              <Ionicons name="chevron-down" size={18} color={C.ink} />
            </TouchableOpacity>
            <Text style={styles.timeFieldLabel}>Hour</Text>
          </View>

          <Text style={styles.timeColon}>:</Text>

          <View style={styles.timeField}>
            <TouchableOpacity
              testID="calendar-time-minute-up"
              style={styles.timeStepBtn}
              onPress={() => changeMinute(1)}
              accessibilityRole="button"
              accessibilityLabel="Five minutes later"
            >
              <Ionicons name="chevron-up" size={18} color={C.ink} />
            </TouchableOpacity>
            <Text style={styles.timeValue}>{String(minute).padStart(2, '0')}</Text>
            <TouchableOpacity
              testID="calendar-time-minute-down"
              style={styles.timeStepBtn}
              onPress={() => changeMinute(-1)}
              accessibilityRole="button"
              accessibilityLabel="Five minutes earlier"
            >
              <Ionicons name="chevron-down" size={18} color={C.ink} />
            </TouchableOpacity>
            <Text style={styles.timeFieldLabel}>Min</Text>
          </View>

          <TouchableOpacity
            testID="calendar-time-ampm"
            style={styles.timeAmPm}
            onPress={flipAmPm}
            accessibilityRole="button"
            accessibilityLabel={pm ? 'Switch to morning' : 'Switch to afternoon'}
          >
            <Text style={styles.timeAmPmText}>{pm ? 'PM' : 'AM'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderMonthTiles = (inList) => (
    <View style={styles.tileGrid}>
      {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
        const count = monthCount(state.year, month);
        const isPicked = pickedIn.year === state.year && pickedIn.month === month;
        const onScreenNow = inList && month === state.month;
        const empty = !periodPickable({ kind: 'month', year: state.year, month }, count)
          && !onScreenNow;
        // No count inside a drop-down list, matching the visible tile beside it (the comment
        // above these two renderers' own rule) -- and none on a tile that has none to show,
        // which is 036's open-but-empty period: the one condition for both the drawn number
        // below and the spoken one, so the two cannot drift.
        const showsCount = !inList && count > 0;
        // 041 T010: "June, age 30" rather than "June 30", which reads as a year.
        const label = tileAccessibilityLabel(
          ages ? ageMonthLabel(state.year, month) : `${monthName(month)} ${state.year}`,
          empty, count, showsCount,
        );

        return (
          <TouchableOpacity
            key={monthKey(state.year, month)}
            testID={`calendar-month-tile-${monthKey(state.year, month)}`}
            style={[
              styles.monthTile,
              empty && styles.tileEmpty,
              // 041 T010: an age is not a calendar year, so the age form rings no "today" at all.
              !ages && todayCivil.year === state.year && todayCivil.month === month
                && styles.tileToday,
              isPicked && styles.tilePicked,
            ]}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: isPicked, disabled: empty }}
            disabled={empty}
            onPress={empty ? undefined : () => {
              // In a list a tap browses: it moves the calendar to that month and closes the
              // list. In Month view's own grid it chooses.
              if (inList) setState((s) => ({ ...s, month, list: null }));
              else onPick(ages ? { age: state.year, month } : { kind: 'month', year: state.year, month });
            }}
          >
            {/* Three letters of the one home of the twelve month words, rather than a second
                array of abbreviations -- the approved prototype abbreviates the same way, by
                slicing the full names. "Nov" is a prefix of "November", so T009's spoken label
                can name the month in full without the visible text disagreeing with it. */}
            <Text style={[styles.tileName, empty && styles.textFaded]}>
              {monthName(month).slice(0, 3)}
            </Text>
            {showsCount && (
              <Text style={styles.tileCount}>{count}</Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderYearTiles = (inList) => (
    <View style={styles.tileGrid}>
      {Array.from({ length: 12 }, (_, i) => state.windowStart + i).map((year) => {
        const count = yearCount(year);
        const isPicked = pickedIn.year === year;
        const onScreenNow = inList && year === state.year;
        const empty = !periodPickable({ kind: 'year', year }, count) && !onScreenNow;
        const showsCount = !inList && count > 0;
        const label = tileAccessibilityLabel(
          ages ? ageHeaderText(year) : String(year), empty, count, showsCount,
        );

        return (
          <TouchableOpacity
            key={year}
            testID={`calendar-year-tile-${year}`}
            style={[
              styles.yearTile,
              empty && styles.tileEmpty,
              // 041 T010: an age is not a calendar year, so the age form rings no "today" at all.
              !ages && todayCivil.year === year && styles.tileToday,
              isPicked && styles.tilePicked,
            ]}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: isPicked, disabled: empty }}
            disabled={empty}
            onPress={empty ? undefined : () => {
              if (inList) setState((s) => ({ ...s, year, list: null }));
              else onPick(ages ? { age: year } : { kind: 'year', year });
            }}
          >
            <Text style={[styles.tileName, empty && styles.textFaded]}>{year}</Text>
            {showsCount && (
              <Text style={styles.tileCount}>{count}</Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  /**
   * 041 T010: the age form's own foot -- `ageForm.wholeLabel(age)`, offered only when the age
   * has something (FR-010), and tapped here rather than left to the caller: unlike `monthFooter`
   * below, whose caller builds and taps its own node, `ageForm` supplies only the words
   * (contracts/calendar-sheet-age-form.md: "Words come from the sheet's wording module or from
   * `ageForm`"), and this component decides when to draw them and calls `onPick({ age })` on a
   * tap -- 036's own contract for a whole period picked this way.
   */
  const renderAgeWhole = () => {
    if (!ageHasSomething(state.year)) return null;
    const label = typeof ageForm?.wholeLabel === 'function' ? ageForm.wholeLabel(state.year) : null;
    if (!label) return null;

    return (
      <TouchableOpacity
        testID="calendar-age-whole"
        style={styles.ageWhole}
        onPress={() => onPick({ age: state.year })}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Text style={styles.ageWholeText}>{label}</Text>
      </TouchableOpacity>
    );
  };

  /**
   * Month view's own twelve tiles, and under them the caller's line if it gave one (036 T020,
   * `monthFooter`) -- or, under the age form, `renderAgeWhole` above (041 T010).
   *
   * ⚠ **With no footer this returns `renderMonthTiles(false)` and nothing else** -- no wrapping
   * `View`. The four callers that pass no `monthFooter` must get the tree they got before, and
   * an extra element around the grid would be a new node in every one of their snapshots and a
   * new layout box in every one of their sheets. So the wrapper exists only when there is a
   * second child for it to hold.
   */
  const renderMonthView = () => {
    if (ages) {
      const whole = renderAgeWhole();
      if (!whole) return renderMonthTiles(false);
      return (
        <View>
          {renderMonthTiles(false)}
          {whole}
        </View>
      );
    }

    const footer = typeof monthFooter === 'function' ? monthFooter(state.year) : null;
    if (!footer) return renderMonthTiles(false);

    return (
      <View>
        {renderMonthTiles(false)}
        <View testID="calendar-month-footer" style={styles.monthFooter}>{footer}</View>
      </View>
    );
  };

  const renderBody = () => {
    if (state.list === 'month') return renderMonthTiles(true);
    if (state.list === 'year') return renderYearTiles(true);
    if (state.view === 'date') {
      // 067 T025: the stepper sits directly under the day grid, Date view only -- never inside a
      // drop-down list (`state.list` above already returns first) and never on Month or Year,
      // which have no single day for a time to belong to. With no usable `time` this is exactly
      // `renderDayGrid()` alone, same as every caller that passes neither prop today.
      const grid = renderDayGrid();
      if (!timeReady) return grid;
      return (
        <View>
          {grid}
          {renderTimeStepper()}
        </View>
      );
    }
    if (state.view === 'month') return renderMonthView();
    return renderYearTiles(false); // view === 'year'
  };

  /**
   * 041 T010: the age form's own header -- contracts/calendar-sheet-age-form.md. Month view:
   * "Age {N}", which switches straight to the Age view on a tap (there is no drop-down list
   * here at all, unlike the plain sheet's year header -- an age is chosen by paging, never
   * browsed a twelve-year window at a time from inside Month view), with `ageForm.yearLine(N)`
   * under it. Age view: "Ages {start} – {start + 11}", through `agesHeaderText`.
   */
  const renderAgeHeader = () => {
    if (state.view === 'year') {
      return (
        <Text testID="calendar-window-label" style={styles.windowLabel}>
          {agesHeaderText(state.windowStart)}
        </Text>
      );
    }

    const yearLine = typeof ageForm?.yearLine === 'function' ? ageForm.yearLine(state.year) : null;

    return (
      <View>
        <View style={styles.headerRow}>
          <TouchableOpacity
            testID="calendar-age-header"
            style={styles.headerToggle}
            onPress={() => switchView('year')}
            accessibilityRole="button"
            accessibilityLabel={`${ageHeaderText(state.year)}, change age`}
          >
            <Text style={styles.headerToggleText}>{ageHeaderText(state.year)}</Text>
            <Ionicons name="chevron-down" size={14} color={C.ink} />
          </TouchableOpacity>
        </View>
        {yearLine ? (
          <Text testID="calendar-age-year-line" style={styles.ageYearLine}>{yearLine}</Text>
        ) : null}
      </View>
    );
  };

  /**
   * What sits between ◄ and ►.
   *
   * Date view offers both headers; Month view offers the year alone, because the year list opens
   * from there too (FR-002, spec scenario 3); Year view offers neither -- it already *is* the
   * twelve years, so there is nothing for a header to open, and the range is a plain label.
   *
   * 041 T010: under the age form this is `renderAgeHeader` instead, in both its views.
   */
  const renderHeader = () => {
    if (ages) return renderAgeHeader();

    if (state.view === 'year') {
      return (
        <Text testID="calendar-window-label" style={styles.windowLabel}>
          {`${state.windowStart} - ${state.windowStart + 11}`}
        </Text>
      );
    }

    return (
      <View style={styles.headerRow}>
        {state.view === 'date' && (
          <TouchableOpacity
            testID="calendar-month-header"
            style={[styles.headerToggle, state.list === 'month' && styles.headerToggleOpen]}
            onPress={toggleMonthList}
            accessibilityRole="button"
            accessibilityLabel={`${monthName(state.month)} list, ${state.list === 'month' ? 'open' : 'closed'}`}
            accessibilityState={{ expanded: state.list === 'month' }}
          >
            <Text style={styles.headerToggleText}>{monthName(state.month)}</Text>
            <Ionicons
              name={state.list === 'month' ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={C.ink}
            />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          testID="calendar-year-header"
          style={[styles.headerToggle, state.list === 'year' && styles.headerToggleOpen]}
          onPress={toggleYearList}
          accessibilityRole="button"
          accessibilityLabel={`${state.year} list, ${state.list === 'year' ? 'open' : 'closed'}`}
          accessibilityState={{ expanded: state.list === 'year' }}
        >
          <Text style={styles.headerToggleText}>{state.year}</Text>
          <Ionicons
            name={state.list === 'year' ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={C.ink}
          />
        </TouchableOpacity>
      </View>
    );
  };

  // T009 fix round 1 (item 2): the two words ◄ and ► carry, named by what `step` would actually
  // move them by -- "Previous month" / "Next month" in Date view, "Previous year" / "Next year"
  // in Month view and inside the month drop-down list, "Earlier years" / "Later years" in Year
  // view and inside the year drop-down list. Neither arrow has an end this component itself
  // ever refuses: unlike a tile, which the index can find empty, stepping the sheet's own month,
  // year or twelve-year window always succeeds, so `disabled` is honestly `false` on both.
  //
  // 041 T010: under the age form `AGE_STEP_LABELS` reads the same two answers (`stepTarget`
  // never returns `'month'` there, since Date view is never offered) as "Previous/Next age" and
  // "Earlier/Later ages".
  const [navPreviousLabel, navNextLabel] = (ages ? AGE_STEP_LABELS : STEP_LABELS)[stepTarget(state)];

  if (!visible) return null;

  return (
    <Modal
      // No `visible` prop: the early `return null` above is the one gate, and both platforms'
      // `Modal` default `visible` to true. Passing it as well would be a second code path to
      // the same decision, which a later reader would go looking for and not find.
      transparent
      animationType="none"
      // FR-003's third way out: Android's own back button, which is what this prop is.
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        {/* FR-003's second: a tap outside the sheet. `activeOpacity={1}` so the dim does not
            flash on the way to closing, as `MediaExplorerSheet`'s backdrop does not. */}
        <TouchableOpacity
          testID="calendar-sheet-backdrop"
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />

        <Animated.View
          testID="calendar-sheet"
          style={[
            styles.sheet,
            sheetStyle,
            {
              transform: [{
                translateY: slide.interpolate({
                  inputRange: [0, 1],
                  outputRange: [SHEET_MAX_HEIGHT, 0],
                }),
              }],
            },
          ]}
        >
          <View style={styles.grab} />

          <View style={styles.toolbar}>
            {/* 067 T025, research.md R5: a switch with one tab on it is a control with nothing
                to switch between -- a single always-current pill saying nothing a person did not
                already know from the headers below it. So one offered view draws no tab strip at
                all, here and for every caller this way (not only `anyPastDay`'s), while the
                month/year headers it would have sat above are a separate row and stay exactly as
                they are -- `renderHeader` below reads `offered`/`state.view`, neither of which
                this changes. */}
            {offered.length > 1 && (
              <View style={styles.viewSwitch}>
                {offered.map(([view, label]) => (
                  <TouchableOpacity
                    key={view}
                    testID={`calendar-view-${view}`}
                    style={[styles.viewTab, state.view === view && styles.viewTabCurrent]}
                    onPress={view === 'all' ? () => onPick({ kind: 'all' }) : () => switchView(view)}
                    {...(allowAll ? { hitSlop: ALL_VIEW_TAB_SLOP } : null)}
                    accessibilityRole="button"
                    accessibilityLabel={view === 'all' ? label : `${label} view`}
                    accessibilityState={{ selected: state.view === view }}
                  >
                    <Text
                      style={[
                        styles.viewTabText,
                        state.view === view && styles.viewTabTextCurrent,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {/* FR-003's first way out. */}
            <TouchableOpacity
              testID="calendar-sheet-close"
              style={styles.close}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close the calendar"
            >
              <Ionicons name="close" size={20} color={C.ink} />
            </TouchableOpacity>
          </View>

          {/* Whose dots these are, when the caller has something to say about it -- under the
              switch, above the month the arrows move, as the approved prototype places it. */}
          {note ? (
            <Text testID="calendar-sheet-note" style={styles.note}>{note}</Text>
          ) : null}

          <View style={styles.nav}>
            <TouchableOpacity
              testID="calendar-prev"
              style={styles.navButton}
              onPress={() => step(-1)}
              accessibilityRole="button"
              accessibilityLabel={navPreviousLabel}
              accessibilityState={{ disabled: false }}
            >
              <Ionicons name="chevron-back" size={20} color={C.picked} />
            </TouchableOpacity>
            <View style={styles.navMiddle}>{renderHeader()}</View>
            <TouchableOpacity
              testID="calendar-next"
              style={styles.navButton}
              onPress={() => step(1)}
              accessibilityRole="button"
              accessibilityLabel={navNextLabel}
              accessibilityState={{ disabled: false }}
            >
              <Ionicons name="chevron-forward" size={20} color={C.picked} />
            </TouchableOpacity>
          </View>

          {/* A `ScrollView` rather than a plain `View`, so that at the phone's largest text size
              the sheet scrolls instead of overflowing (FR-014, SC-006 -- T009's requirement,
              made possible here). */}
          <ScrollView
            testID="calendar-sheet-scroll"
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
          >
            {renderBody()}
          </ScrollView>

          {/* 067 T033: pinned below the scroll, not inside it, so it stays reachable at any
              scroll position -- see `dateFooter`'s own comment for why it has to be drawn here
              at all. */}
          {dateFooter && state.view === 'date' ? (
            <View testID="calendar-sheet-date-footer">{dateFooter}</View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
};

const useStyles = makeStyles((p) => {
  const C = calendarSheetColours(p);
  return {
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: C.backdrop,
  },
  sheet: {
    maxHeight: SHEET_MAX_HEIGHT,
    backgroundColor: C.paper,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 26,
    borderTopWidth: 1,
    borderTopColor: C.paperShade,
  },
  grab: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: C.grab,
    alignSelf: 'center',
    marginBottom: 10,
  },

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewSwitch: {
    flexDirection: 'row',
    flex: 1,
    backgroundColor: C.tile,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.rule,
    padding: 4,
  },
  viewTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 999,
  },
  viewTabCurrent: {
    backgroundColor: C.pickedSoft,
    borderWidth: 1.5,
    borderColor: C.picked,
  },
  viewTabText: {
    fontSize: 14,
    color: C.ink,
  },
  viewTabTextCurrent: {
    fontWeight: '600',
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  // The sheet's own quiet voice, the one the weekday letters are set in: `inkSoft` at 12, from
  // `CALENDAR_SHEET_COLOURS`. Nothing here comes from the prototype's stylesheet.
  note: {
    marginTop: 10,
    textAlign: 'center',
    fontSize: 12,
    color: C.inkSoft,
  },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  navButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navMiddle: {
    flex: 1,
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    marginHorizontal: 3,
  },
  headerToggleOpen: {
    backgroundColor: C.pickedSoft,
    borderWidth: 1.5,
    borderColor: C.picked,
  },
  headerToggleText: {
    fontSize: 20,
    fontWeight: '700',
    color: C.ink,
    marginRight: 4,
  },
  windowLabel: {
    fontSize: 20,
    fontWeight: '700',
    color: C.ink,
  },

  body: {
    marginTop: 8,
  },
  bodyContent: {
    paddingBottom: 6,
  },

  weekdayRow: {
    flexDirection: 'row',
    paddingBottom: 4,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: C.inkSoft,
  },
  dayRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  dayTile: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    marginHorizontal: 2,
    // A transparent border on every tile, so that today's gold ring and the blue mark do not
    // shift the grid by a pixel and a half when they appear.
    borderWidth: 1.5,
    borderColor: p.transparent,
  },
  dayTileToday: {
    borderColor: C.today,
  },
  dayTilePicked: {
    backgroundColor: C.picked,
  },
  dayNumber: {
    fontSize: 16,
    fontWeight: '600',
    color: C.ink,
  },
  textFaded: {
    color: C.faded,
    fontWeight: '400',
  },
  textPicked: {
    color: C.pickedInk,
  },

  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  monthTile: {
    width: '31.5%',
    alignItems: 'center',
    paddingVertical: 13,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: C.tile,
    borderWidth: 1.5,
    borderColor: C.rule,
  },
  yearTile: {
    width: '23%',
    alignItems: 'center',
    paddingVertical: 13,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: C.tile,
    borderWidth: 1.5,
    borderColor: C.rule,
  },
  tileEmpty: {
    backgroundColor: C.tileEmpty,
  },
  tileToday: {
    borderColor: C.today,
  },
  tilePicked: {
    backgroundColor: C.pickedSoft,
    borderColor: C.picked,
  },
  tileName: {
    fontSize: 16,
    fontWeight: '700',
    color: C.ink,
  },
  tileCount: {
    fontSize: 11,
    color: C.inkSoft,
    marginTop: 2,
  },

  // 036 T020: spacing only. The caller's own line decides how it reads; this holds it off the
  // bottom row of tiles, which already carries its own `marginBottom`.
  monthFooter: {
    marginTop: 2,
  },

  // 041 T010: the age form's own two new lines -- `yearLine`, under the "Age {N}" heading, in
  // the sheet's quiet voice (`note` above uses the same colour and size); and `wholeLabel`'s own
  // foot, the sheet's own outlined pill in its own reserved "current choice" colour, the shape
  // `SameYearCalendar.js`'s `monthFooter` already draws for Same Year's "The whole of <year>" --
  // kept here rather than imported from there, since this is the sheet's own button now, not a
  // caller-supplied node.
  ageYearLine: {
    marginTop: 4,
    textAlign: 'center',
    fontSize: 12,
    color: C.inkSoft,
  },
  ageWhole: {
    alignSelf: 'center',
    marginTop: 10,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: C.picked,
    backgroundColor: C.tile,
  },
  ageWholeText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.picked,
  },

  // 067 T025, FR-008: the time stepper under Date view's own grid. Every colour here is one this
  // file already reads through `calendarSheetColours` for something else -- `C.rule` (already the
  // view switch's and every tile's own border), `C.ink`/`C.inkSoft` (already the headers and the
  // weekday row), `C.tile` (already the view switch's and every tile's own fill), `C.picked`/
  // `C.pickedSoft` (already the current choice) -- so this control introduces no colour of its
  // own, the same restraint `ageWhole` above already shows by reusing `C.picked`/`C.tile` rather
  // than a new pair for its own pill.
  timeStepper: {
    marginTop: 14,
  },
  timeRule: {
    height: 1,
    backgroundColor: C.rule,
    marginBottom: 14,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeField: {
    alignItems: 'center',
    marginHorizontal: 10,
  },
  timeStepBtn: {
    padding: 4,
  },
  timeValue: {
    fontSize: 22,
    fontWeight: '700',
    color: C.ink,
    fontVariant: ['tabular-nums'],
  },
  timeFieldLabel: {
    fontSize: 11,
    color: C.inkSoft,
    marginTop: 2,
  },
  timeColon: {
    fontSize: 22,
    fontWeight: '700',
    color: C.ink,
    marginBottom: 14,
  },
  timeAmPm: {
    marginLeft: 10,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: C.pickedSoft,
    borderWidth: 1.5,
    borderColor: C.picked,
  },
  timeAmPmText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.picked,
  },
};
});

/**
 * 102 T017: with `colours`, the sheet is drawn under a palette carrying the Journal's own colours
 * (`PaletteOverride`), so every style and icon below reads them through the one path it already
 * uses; without it, this is the inner component alone -- Classic, unchanged.
 */
function ThemedInner(props) {
  const { palette } = useLook();
  const themed = useMemo(() => palettedWith(palette, props.colours), [palette, props.colours]);
  return (
    <PaletteOverride palette={themed}>
      <CalendarSheetInner {...props} />
    </PaletteOverride>
  );
}

export const CalendarSheetBody = (props) => (
  props.colours ? <ThemedInner {...props} /> : <CalendarSheetInner {...props} />
);

export default CalendarSheetBody;
