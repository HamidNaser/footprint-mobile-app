/**
 * 016 T004 -- the calendar sheet, both variants, read as a person uses it.
 *
 * This is User Story 1, the MVP: the control the whole feature hangs off. Until now the
 * Journal's date bar opened the platform's own white picker (`CalendarPickerModal`, which stays
 * for the two other screens that use it, FR-015). This file is about what replaces it on the
 * Journal: a book-style sheet that slides up from the bottom with Date, Month and Year, a month
 * list and a twelve-year list, faded days that cannot be tapped, counts, today ringed in gold,
 * and -- the point of the whole design -- **no Apply and no Done**: a tap takes effect at once.
 *
 * Six things this file is deliberately careful about.
 *
 * 1. **The calendar is swept once, and the two platform entry points are tested for what they
 *    actually decide.** It was swept twice, against `CalendarSheet.js` and `CalendarSheet.web.js`
 *    in turn, while those were a copy of the component each. Fix round 1 measured them: 42 lines
 *    differed and five were code. So the calendar now lives in `CalendarSheetBody.js`, which this
 *    file sweeps once, and the two entry points are ~15-line wrappers passing two platform facts
 *    -- which get two tests of their own at the foot of this file. That is the asymmetry the old
 *    arrangement had backwards: seventy assertions ran twice to prove sameness, and **nothing at
 *    all** covered the two lines that genuinely differed.
 *
 * 2. **The component reports upward exactly twice, and never both at once.** `onPick` when a
 *    day, a month or a year is really chosen; `onClose` when the sheet is dismissed with nothing
 *    chosen. Arrows, switching Date/Month/Year, and opening or closing a drop-down list are
 *    pure browsing: they call neither. Several tests below assert the *absence* of a call,
 *    because the defect that matters here is a sheet that quietly changes the Journal while
 *    somebody is still looking for the month they want.
 *
 * 3. **Who closes the sheet on a pick is stated, not assumed.** The sheet does not close itself:
 *    a pick calls `onPick` alone and `JournalScreen` (T005) is what stops rendering it. Spec
 *    scenario 5 ("a day with memories is tapped, then it closes") is therefore the parent's
 *    half, and the test below pins this side of the contract -- `onPick` yes, `onClose` no -- so
 *    T005 cannot double-close.
 *
 * 4. **A faded tile is tested as a person experiences it**, which is two separate facts: it
 *    looks faded (its own colour, not the ink colour) and a tap on it does nothing at all. A
 *    test that only read `disabled` would pass on a tile that was disabled and still fired.
 *
 * 5. **SC-001's route is read off the calendar rather than written down here.** The tap count
 *    was a tautology in the first draft: four unconditional taps, then an assertion that four is
 *    at most four, under a comment claiming it would catch nine. It now asks the sheet what it is
 *    showing before each step and taps only what is still needed, so the count genuinely varies
 *    -- the month already on screen costs **none** -- and "at most four" is a bound the UI's own
 *    state has to satisfy rather than a sum this file controls.
 *
 * 6. **Nothing here builds a `Date` from a date string.** The sheet is held to it by the grep
 *    guard in `src/utils/__tests__/calendarModel.test.js`, which this file's two subjects switch
 *    on by existing; this file holds itself to the same rule, and uses plain `'YYYY-MM-DD'`
 *    strings and numeric parts throughout.
 */

// Comfortably above the slowest test here (the six-mount SC-001 sweep, well under a second) and
// well below jest's own patience, so a loaded machine does not turn a pass into a flake.
jest.setTimeout(15000);

import React from 'react';
import { Animated, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import CalendarSheetBody, { CALENDAR_SHEET_COLOURS } from '../CalendarSheetBody';
import CalendarSheetNative, { CALENDAR_SHEET_COLOURS as NATIVE_COLOURS } from '../CalendarSheet';
import CalendarSheetWeb, { CALENDAR_SHEET_COLOURS as WEB_COLOURS } from '../CalendarSheet.web';
import { buildIndex, monthKey, windowStartFor } from '../../../utils/calendarModel';
import { monthName } from '../../../utils/periodDate';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/**
 * Spec scenario 1's November: memories on the 5th and the 12th, and **nothing on the 6th**,
 * which is scenario 6's faded day. The month-only row is FR-011's: it counts towards November
 * but must not mark the 1st, because nobody said the 1st.
 */
const NOVEMBER_ROWS = [
  { day: '2026-11-05', precision: 'day', count: 2 },
  { day: '2026-11-12', precision: 'day', count: 1 },
  { day: '2026-11-01', precision: 'month', count: 3 },
  { day: '2026-07-04', precision: 'day', count: 1 },
  { day: '2024-03-09', precision: 'day', count: 5 },
];

const novemberIndex = () => buildIndex(NOVEMBER_ROWS);

/** One day-dated memory in every month of 2020-2031 -- the whole window, for SC-001. */
const fullWindowIndex = () => {
  const rows = [];
  for (let year = 2020; year <= 2031; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      rows.push({ day: `${monthKey(year, month)}-10`, precision: 'day', count: 1 });
    }
  }
  return buildIndex(rows);
};

const PICKED_DAY = { kind: 'day', date: '2026-11-05' };
const TODAY = '2026-11-18';

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const trees = [];

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
  jest.clearAllMocks();
  // The two platform tests spy on `Animated.timing`; without this the next test in the file
  // would inherit the spy.
  jest.restoreAllMocks();
});

/**
 * Awaited, because `@expo/vector-icons` resolves its font asynchronously and sets state when it
 * does -- outside `act` that lands as a warning in this suite's output, the way
 * `JournalEntryCard.map.test.js` describes.
 */
const mount = async (Component, props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <Component
        visible
        picked={PICKED_DAY}
        index={novemberIndex()}
        today={TODAY}
        onPick={props.onPick || jest.fn()}
        onClose={props.onClose || jest.fn()}
        {...props}
      />,
    );
  });
  trees.push(tree);
  return tree;
};

/** The touchable carrying a test id -- the control itself, not the host view it renders. */
const control = (tree, testID) =>
  tree.root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID);

/**
 * Anything carrying a test id, touchable or not: Year view's "2020 - 2031" is a plain label,
 * because that view *is* the twelve years and there is nothing for it to open.
 */
const anyNode = (tree, testID) => tree.root.findAll((node) => node.props?.testID === testID)[0];

const exists = (tree, testID) => control(tree, testID) !== undefined;

/** A real tap: what a finger does, which a disabled control does not answer. */
const tap = (tree, testID) => {
  const node = control(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  if (node.props.disabled) throw new Error(`"${testID}" is disabled and cannot be tapped`);
  act(() => node.props.onPress());
};

/** A tap pressed home regardless, so that "nothing happens" is proved rather than assumed. */
const tapAnyway = (tree, testID) => {
  const node = control(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  act(() => node.props.onPress && node.props.onPress());
};

/** Every string a person reads inside a node, in render order. */
const textsIn = (node) =>
  node
    .findAllByType(Text)
    .map((element) =>
      Array.isArray(element.props.children)
        ? element.props.children.filter((child) => typeof child === 'string' || typeof child === 'number').join('')
        : element.props.children,
    )
    .filter((value) => typeof value === 'string' || typeof value === 'number')
    .map(String);

const textOf = (tree, testID) => textsIn(anyNode(tree, testID)).join(' ');

/** The flattened style of a control's own host view -- the colours a person sees. */
const styleOf = (tree, testID) => StyleSheet.flatten(control(tree, testID).props.style);

/**
 * The same, for anything that is not a control: the sheet itself is an `Animated.View`, and its
 * style is where the slide's `translateY` and the web's width cap both land.
 */
const styleOfAny = (tree, testID) => StyleSheet.flatten(anyNode(tree, testID).props.style);

/**
 * The style of the text *inside* a tile, which is where a faded day's colour lives: the tile
 * keeps its shape and its number goes pale, rather than the whole circle washing out.
 */
const textStyleIn = (node) => node.findAllByType(Text)[0].props.style;

const dayId = (key) => `calendar-day-${key}`;
const monthTileId = (year, month) => `calendar-month-tile-${monthKey(year, month)}`;
const yearTileId = (year) => `calendar-year-tile-${year}`;

const dayTileIds = (tree) =>
  tree.root
    .findAllByType(TouchableOpacity)
    .map((node) => node.props.testID)
    .filter((id) => typeof id === 'string' && id.startsWith('calendar-day-'));

// ---------------------------------------------------------------------------
// The calendar itself
// ---------------------------------------------------------------------------

const Sheet = CalendarSheetBody;
const COLOURS = CALENDAR_SHEET_COLOURS;

describe('CalendarSheet', () => {
  // -------------------------------------------------------------------------
  // Opening -- spec scenario 1, FR-001
  // -------------------------------------------------------------------------

  describe('opening', () => {
    it('renders nothing at all while it is not visible', async () => {
      const tree = await mount(Sheet, { visible: false });

      expect(tree.toJSON()).toBeNull();
    });

    it('opens in Date view on the picked day\'s month, with that day marked', async () => {
      const tree = await mount(Sheet);

      // Scenario 1: the Journal shows 5 November 2026, so the sheet opens on November 2026.
      expect(textOf(tree, 'calendar-month-header')).toContain('November');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');

      // Its thirty days, and nobody else's: a grid never borrows a neighbouring month's days.
      expect(dayTileIds(tree)).toHaveLength(30);
      expect(exists(tree, dayId('2026-11-30'))).toBe(true);
      expect(exists(tree, dayId('2026-12-01'))).toBe(false);

      // ...with the 5th marked, and its neighbour with memories not marked.
      expect(control(tree, dayId('2026-11-05')).props.accessibilityState.selected).toBe(true);
      expect(control(tree, dayId('2026-11-12')).props.accessibilityState.selected).toBe(false);
      expect(styleOf(tree, dayId('2026-11-05')).backgroundColor).toBe(COLOURS.picked);
      expect(styleOf(tree, dayId('2026-11-12')).backgroundColor)
        .not.toBe(COLOURS.picked);
    });

    it('opens in Month view on a picked month, and in Year view on a picked year', async () => {
      const onMonth = await mount(Sheet, { picked: { kind: 'month', year: 2024, month: 3 } });

      expect(exists(onMonth, monthTileId(2024, 3))).toBe(true);
      expect(control(onMonth, monthTileId(2024, 3)).props.accessibilityState.selected).toBe(true);
      expect(dayTileIds(onMonth)).toHaveLength(0);

      const onYear = await mount(Sheet, { picked: { kind: 'year', year: 2024 } });

      expect(exists(onYear, yearTileId(2024))).toBe(true);
      expect(control(onYear, yearTileId(2024)).props.accessibilityState.selected).toBe(true);
    });

    it('opens on today\'s month when nothing is picked yet', async () => {
      const tree = await mount(Sheet, { picked: null });

      expect(textOf(tree, 'calendar-month-header')).toContain('November');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');
    });

    it('marks today with a ring, on a day that is not the picked one', async () => {
      const tree = await mount(Sheet);

      // 18 November is `TODAY`; 5 November is the picked day. Two different marks, so that a
      // person can see where they are *and* where today is.
      expect(styleOf(tree, dayId('2026-11-18')).borderColor).toBe(COLOURS.today);
      expect(styleOf(tree, dayId('2026-11-05')).borderColor).not.toBe(COLOURS.today);
    });

    it('marks the right day and today when either date carries a time', async () => {
      // A stored date may carry a time -- an older row, or a value that came from the server.
      // Only the day part says which day it was, and a sheet that opened on the right month
      // with nothing marked on it would be the quietest possible version of this defect.
      const tree = await mount(Sheet, {
        picked: { kind: 'day', date: '2026-11-05T23:30:00Z' },
        today: '2026-11-18T01:15:00Z',
      });

      expect(textOf(tree, 'calendar-month-header')).toContain('November');
      expect(control(tree, dayId('2026-11-05')).props.accessibilityState.selected).toBe(true);
      expect(styleOf(tree, dayId('2026-11-18')).borderColor).toBe(COLOURS.today);
    });

    it('arrives as a sheet from the bottom of the screen (FR-001)', async () => {
      // The headline requirement of the whole task, and the one nothing asserted in the first
      // round. `Animated.timing` is stubbed rather than left to run, so that the sheet is caught
      // at the start of its travel and the assertion is the same on every machine.
      const start = jest.fn();
      const timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start });

      const tree = await mount(Sheet);

      // The modal is see-through and does none of its own animating, so what is behind it still
      // shows through the dim and the sheet is free to travel on its own.
      const modal = tree.root.findByType(Modal);
      expect(modal.props.transparent).toBe(true);
      expect(modal.props.animationType).toBe('none');

      // Its contents are held against the bottom edge of the screen.
      const bottomed = tree.root.findAllByType(View).filter((node) => {
        const flat = StyleSheet.flatten(node.props.style) || {};
        return flat.justifyContent === 'flex-end' && flat.flex === 1;
      });
      expect(bottomed.length).toBeGreaterThan(0);

      // And it travels up to that edge rather than appearing there: at the start of the
      // animation it sits a whole sheet-height below where it comes to rest.
      expect(start).toHaveBeenCalledTimes(1);
      expect(timing.mock.calls[0][1]).toMatchObject({ toValue: 1 });

      const sheet = styleOfAny(tree, 'calendar-sheet');
      expect(sheet.maxHeight).toBeGreaterThan(0);
      expect(sheet.transform[0].translateY.__getValue()).toBe(sheet.maxHeight);
    });

    it('puts the body in a ScrollView, so it still scrolls at the largest text size', async () => {
      const tree = await mount(Sheet);

      expect(tree.root.findAllByType(ScrollView).length).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------------------------
  // `note` -- the one line 019 added, and the Journal tab's guarantee about it
  // -------------------------------------------------------------------------

  /**
   * 019 review fix round 1. On a group book the Family and Friends screens narrow this calendar
   * to the faces the reader chose, and the sheet said nothing about it: two of four people chosen
   * opened on to a sparse grid that reads as "the family recorded almost nothing" rather than
   * "you filtered to two people". `note` is where that line goes.
   *
   * ⚠ **It is one already-composed string, and this component composes nothing.** No names are
   * joined here, no "everyone" is worded here, and there is no `chosen`, `people` or `isGroup`
   * prop: the screen that knows who was chosen knows how to say it. That is what keeps the
   * Journal tab -- which passes no `note` at all -- rendering exactly what it rendered before,
   * which the second case below is the whole point of.
   */
  describe('the note under the view switch (019)', () => {
    it('draws the line it is given, between the view switch and the arrows', async () => {
      const tree = await mount(Sheet, { note: 'Dots for: Huda and Sami' });

      expect(textOf(tree, 'calendar-sheet-note')).toBe('Dots for: Huda and Sami');

      // Where it sits is half of what it is for: under the Date / Month / Year switch, above the
      // month the arrows move. Read off the order the words really render in.
      const said = textsIn(tree.root);
      const at = (word) => said.findIndex((line) => line.includes(word));
      expect(at('Dots for')).toBeGreaterThan(at('Year'));
      expect(at('Dots for')).toBeLessThan(at('November'));
    });

    it('renders nothing new when no note is given -- the Journal tab is untouched', async () => {
      // The same two callbacks for all three, so the trees can be compared whole: a fresh
      // `jest.fn()` per mount would differ by function identity alone.
      const handlers = { onPick: jest.fn(), onClose: jest.fn() };
      const without = await mount(Sheet, { ...handlers });
      const withNull = await mount(Sheet, { ...handlers, note: null });
      const withEmpty = await mount(Sheet, { ...handlers, note: '' });

      expect(anyNode(without, 'calendar-sheet-note')).toBeUndefined();
      expect(anyNode(withNull, 'calendar-sheet-note')).toBeUndefined();
      expect(anyNode(withEmpty, 'calendar-sheet-note')).toBeUndefined();

      // Not merely "no note": the sheet is the same shape it was, so no empty row, no spacing
      // and no stray container arrives with the prop unset. An empty string is nothing to say,
      // and a sheet that drew a blank line for it would push the calendar down for no words.
      //
      // Compared by shape rather than by `toJSON()` whole: every render makes its own `onPress`
      // closures, so two identical trees are never deeply equal -- jest says as much, "serializes
      // to the same string". The words, the node counts and the rows inside the sheet are the
      // part a reader would notice, and they are compared exactly.
      const shape = (tree) => ({
        words: textsIn(tree.root),
        views: tree.root.findAllByType(View).length,
        texts: tree.root.findAllByType(Text).length,
      });

      expect(shape(withNull)).toEqual(shape(without));
      expect(shape(withEmpty)).toEqual(shape(without));
      // And the shape really is sensitive to the note, so the two above are not vacuous.
      const withNote = await mount(Sheet, { ...handlers, note: 'Dots for: Huda' });
      expect(shape(withNote)).not.toEqual(shape(without));
    });
  });

  // -------------------------------------------------------------------------
  // Faded days -- spec scenario 6, FR-002, FR-011
  // -------------------------------------------------------------------------

  describe('days with no memories', () => {
    it('fades 6 November and answers no tap on it', async () => {
      const onPick = jest.fn();
      const tree = await mount(Sheet, { onPick });

      const faded = control(tree, dayId('2026-11-06'));
      expect(faded.props.disabled).toBe(true);
      expect(StyleSheet.flatten(textStyleIn(faded)).color).toBe(COLOURS.faded);

      tapAnyway(tree, dayId('2026-11-06'));
      expect(onPick).not.toHaveBeenCalled();
    });

    it('does not mark the 1st for a memory known only to its month (FR-011)', async () => {
      const onPick = jest.fn();
      const tree = await mount(Sheet, { onPick });

      // November holds three month-only memories. The 1st is still a day with nothing on it.
      expect(control(tree, dayId('2026-11-01')).props.disabled).toBe(true);
      tapAnyway(tree, dayId('2026-11-01'));
      expect(onPick).not.toHaveBeenCalled();
    });

    it('fades every day when the journal holds nothing at all', async () => {
      const tree = await mount(Sheet, { index: buildIndex([]) });

      expect(dayTileIds(tree)).toHaveLength(30);
      dayTileIds(tree).forEach((id) => {
        expect(control(tree, id).props.disabled).toBe(true);
      });
    });

    it('fades every day when no index has arrived at all', async () => {
      const tree = await mount(Sheet, { index: null });

      dayTileIds(tree).forEach((id) => {
        expect(control(tree, id).props.disabled).toBe(true);
      });
    });
  });

  // -------------------------------------------------------------------------
  // Picking -- spec scenario 5, FR-002's "no Apply or Done"
  // -------------------------------------------------------------------------

  describe('picking', () => {
    it('reports a tapped day at once, and leaves the closing to the Journal', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, dayId('2026-11-12'));

      expect(onPick).toHaveBeenCalledTimes(1);
      expect(onPick).toHaveBeenCalledWith({ kind: 'day', date: '2026-11-12' });
      // The other half of the contract, pinned so T005 does not close it twice.
      expect(onClose).not.toHaveBeenCalled();
    });

    it('reports a month tapped in Month view', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-view-month');
      tap(tree, monthTileId(2026, 11));

      expect(onPick).toHaveBeenCalledWith({ kind: 'month', year: 2026, month: 11 });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('reports a year tapped in Year view', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-view-year');
      tap(tree, yearTileId(2026));

      expect(onPick).toHaveBeenCalledWith({ kind: 'year', year: 2026 });
      expect(onClose).not.toHaveBeenCalled();
    });

    it('answers no tap on a month or a year with no memories', async () => {
      const onPick = jest.fn();
      const tree = await mount(Sheet, { onPick });

      tap(tree, 'calendar-view-month');
      // Nothing was ever recorded in February 2026.
      expect(control(tree, monthTileId(2026, 2)).props.disabled).toBe(true);
      tapAnyway(tree, monthTileId(2026, 2));

      tap(tree, 'calendar-view-year');
      expect(control(tree, yearTileId(2021)).props.disabled).toBe(true);
      tapAnyway(tree, yearTileId(2021));

      expect(onPick).not.toHaveBeenCalled();
    });

    it('offers no Apply, Done, OK or Cancel -- a tap is the whole of it', async () => {
      const tree = await mount(Sheet);

      const words = textsIn(tree.root).map((text) => text.trim().toLowerCase());
      expect(words).not.toContain('apply');
      expect(words).not.toContain('done');
      expect(words).not.toContain('ok');
      expect(words).not.toContain('cancel');
      expect(words).not.toContain('save');
    });
  });

  // -------------------------------------------------------------------------
  // Counts -- FR-002
  // -------------------------------------------------------------------------

  describe('counts', () => {
    it('shows a month\'s count on its tile, and none on a month with nothing', async () => {
      const tree = await mount(Sheet);
      tap(tree, 'calendar-view-month');

      // Two memories on the 5th, one on the 12th, three known only to the month: six.
      expect(textOf(tree, monthTileId(2026, 11))).toContain('6');
      expect(textOf(tree, monthTileId(2026, 7))).toContain('1');
      expect(textOf(tree, monthTileId(2026, 2))).toBe('Feb');
    });

    it('shows a year\'s count on its tile', async () => {
      const tree = await mount(Sheet);
      tap(tree, 'calendar-view-year');

      expect(textOf(tree, yearTileId(2026))).toContain('7'); // six in November, one in July
      expect(textOf(tree, yearTileId(2024))).toContain('5');
      expect(textOf(tree, yearTileId(2021))).toBe('2021');
    });

    it('shows no count on a tile inside a drop-down list, as the web calendar does not', async () => {
      // FR-002 binds this sheet to behave as the web journal calendar does, and the web's rule
      // is deliberate and documented: `JournalCalendar.jsx` L452-464, *"A tile in a drop-down
      // list never shows a count"*. A list is for moving the calendar, and a number on a month
      // somebody is only passing through answers a question they have not asked. Both halves are
      // pinned here, because nothing pinned either of them before.
      const tree = await mount(Sheet);

      tap(tree, 'calendar-month-header');
      expect(textOf(tree, monthTileId(2026, 11))).toBe('Nov'); // six memories, and no "6"
      expect(textOf(tree, monthTileId(2026, 7))).toBe('Jul');

      tap(tree, 'calendar-month-header'); // close it again
      tap(tree, 'calendar-year-header');
      expect(textOf(tree, yearTileId(2026))).toBe('2026');
      expect(textOf(tree, yearTileId(2024))).toBe('2024');

      // ...and the counts are still on the tiles of the views that own them.
      tap(tree, 'calendar-year-header');
      tap(tree, 'calendar-view-month');
      expect(textOf(tree, monthTileId(2026, 11))).toContain('6');
    });
  });

  // -------------------------------------------------------------------------
  // The two drop-down lists -- spec scenarios 2 and 3, FR-002, design §3
  // -------------------------------------------------------------------------

  describe('the month and year lists', () => {
    it('opens the twelve months from the month header, and closes them on a second tap', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-month-header');

      for (let month = 1; month <= 12; month += 1) {
        expect(exists(tree, monthTileId(2026, month))).toBe(true);
      }
      expect(dayTileIds(tree)).toHaveLength(0);

      // Design §3: tapping the open header again closes its list, with nothing chosen.
      tap(tree, 'calendar-month-header');
      expect(dayTileIds(tree)).toHaveLength(30);
      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('opens 2020-2031 from the year header, and closes them on a second tap', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose, index: fullWindowIndex() });

      tap(tree, 'calendar-year-header');

      // windowStartFor(2026) is 2020, so the picked year sits in the middle of the twelve.
      expect(windowStartFor(2026)).toBe(2020);
      for (let year = 2020; year <= 2031; year += 1) {
        expect(exists(tree, yearTileId(year))).toBe(true);
      }
      expect(exists(tree, yearTileId(2019))).toBe(false);
      expect(exists(tree, yearTileId(2032))).toBe(false);

      tap(tree, 'calendar-year-header');
      expect(dayTileIds(tree)).toHaveLength(30);
      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('returns to the days on a month chosen from the list, telling the Journal nothing', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-month-header');
      tap(tree, monthTileId(2026, 7));

      // Scenario 2: "picking returns to the days" -- July's 31 of them.
      expect(textOf(tree, 'calendar-month-header')).toContain('July');
      expect(dayTileIds(tree)).toHaveLength(31);
      expect(exists(tree, dayId('2026-07-04'))).toBe(true);
      // Browsing, not choosing: the Journal has not been told anything.
      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('returns to the days on a year chosen from the list, telling the Journal nothing', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose, index: fullWindowIndex() });

      tap(tree, 'calendar-year-header');
      tap(tree, yearTileId(2023));

      expect(textOf(tree, 'calendar-year-header')).toContain('2023');
      expect(textOf(tree, 'calendar-month-header')).toContain('November');
      expect(exists(tree, dayId('2023-11-10'))).toBe(true);
      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('opens the year list from Month view too (scenario 3)', async () => {
      const tree = await mount(Sheet, { index: fullWindowIndex() });

      tap(tree, 'calendar-view-month');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');

      tap(tree, 'calendar-year-header');
      for (let year = 2020; year <= 2031; year += 1) {
        expect(exists(tree, yearTileId(year))).toBe(true);
      }

      // And choosing one leaves Month view on that year, still having told nobody.
      tap(tree, yearTileId(2029));
      expect(textOf(tree, 'calendar-year-header')).toContain('2029');
      expect(exists(tree, monthTileId(2029, 1))).toBe(true);
    });

    it('offers no month header in Year view, which is already the twelve years', async () => {
      const tree = await mount(Sheet);

      tap(tree, 'calendar-view-year');
      expect(exists(tree, 'calendar-month-header')).toBe(false);
      expect(exists(tree, 'calendar-year-header')).toBe(false);
      expect(textOf(tree, 'calendar-window-label')).toBe('2020 - 2031');
    });

    it('keeps the month on screen tappable in the list, so an empty one can still be left', async () => {
      // An empty journal: every tile is faded (the spec's own edge case). The list must still
      // have a way out other than giving up on the sheet, so the month the calendar is
      // *showing* stays tappable and choosing it again closes the list.
      const tree = await mount(Sheet, { index: buildIndex([]) });

      tap(tree, 'calendar-month-header');
      expect(control(tree, monthTileId(2026, 11)).props.disabled).toBe(false);
      expect(control(tree, monthTileId(2026, 2)).props.disabled).toBe(true);

      tap(tree, monthTileId(2026, 11));
      expect(dayTileIds(tree)).toHaveLength(30);
    });
  });

  // -------------------------------------------------------------------------
  // The arrows -- FR-002 ("arrows by the next set"), FR-008
  // -------------------------------------------------------------------------

  describe('the arrows', () => {
    it('moves a month at a time in Date view, over the turn of the year', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-month-header')).toContain('December');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');

      // FR-008: next is always later in time, December to January and not back eleven months.
      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-month-header')).toContain('January');
      expect(textOf(tree, 'calendar-year-header')).toContain('2027');

      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-month-header')).toContain('December');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');

      // Pure browsing throughout.
      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('moves a year at a time with the month list open, and in Month view', async () => {
      const tree = await mount(Sheet, { index: fullWindowIndex() });

      tap(tree, 'calendar-month-header');
      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-year-header')).toContain('2027');
      expect(exists(tree, monthTileId(2027, 5))).toBe(true);

      tap(tree, 'calendar-month-header'); // close the list again
      tap(tree, 'calendar-view-month');
      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');
    });

    it('moves twelve years at a time with the year list open, and in Year view', async () => {
      const tree = await mount(Sheet, { index: fullWindowIndex() });

      tap(tree, 'calendar-year-header');
      tap(tree, 'calendar-next');
      for (let year = 2032; year <= 2043; year += 1) {
        expect(exists(tree, yearTileId(year))).toBe(true);
      }
      expect(exists(tree, yearTileId(2031))).toBe(false);

      tap(tree, 'calendar-year-header'); // close the list
      tap(tree, 'calendar-view-year');
      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-window-label')).toBe('2008 - 2019');
    });
  });

  // -------------------------------------------------------------------------
  // Switching views -- FR-002's Date, Month, Year
  // -------------------------------------------------------------------------

  describe('Date, Month and Year', () => {
    it('switches between the three without telling the Journal anything', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-view-month');
      expect(exists(tree, monthTileId(2026, 1))).toBe(true);
      expect(dayTileIds(tree)).toHaveLength(0);

      tap(tree, 'calendar-view-year');
      expect(exists(tree, yearTileId(2026))).toBe(true);

      tap(tree, 'calendar-view-date');
      expect(dayTileIds(tree)).toHaveLength(30);

      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------------
  // Closing -- spec scenario 4, FR-003
  // -------------------------------------------------------------------------

  describe('closing with nothing chosen', () => {
    it('closes on the cross', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-sheet-close');

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onPick).not.toHaveBeenCalled();
    });

    it('closes on a tap outside the sheet', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-sheet-backdrop');

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onPick).not.toHaveBeenCalled();
    });

    it('closes on Android back, through the modal\'s own onRequestClose', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      act(() => tree.root.findByType(Modal).props.onRequestClose());

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onPick).not.toHaveBeenCalled();
    });

    it('closes from a drop-down list too, having chosen nothing', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, { onPick, onClose });

      tap(tree, 'calendar-month-header');
      tap(tree, 'calendar-next'); // browse to another year, then give up
      tap(tree, 'calendar-sheet-close');

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onPick).not.toHaveBeenCalled();
    });

    it('forgets where it had browsed to, and opens again on the picked day', async () => {
      // The sheet's view state is discarded on close (data-model.md), so a reader who wandered
      // off to 2029 last time is not dropped back there.
      let tree;
      const props = {
        visible: true,
        picked: PICKED_DAY,
        index: novemberIndex(),
        today: TODAY,
        onPick: jest.fn(),
        onClose: jest.fn(),
      };

      await act(async () => {
        tree = renderer.create(<Sheet {...props} />);
      });
      trees.push(tree);

      tap(tree, 'calendar-next');
      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-month-header')).toContain('January');

      await act(async () => tree.update(<Sheet {...props} visible={false} />));
      await act(async () => tree.update(<Sheet {...props} visible />));

      expect(textOf(tree, 'calendar-month-header')).toContain('November');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');
    });
  });

  // -------------------------------------------------------------------------
  // SC-001 -- counted, not assumed
  // -------------------------------------------------------------------------

  describe('SC-001: at most four taps to any month in the window', () => {
    /**
     * "Any month in the twelve-year window is reachable in at most four taps after opening the
     * sheet."
     *
     * The route is **read off the calendar** rather than written down here: before each step the
     * helper asks what the headers are showing, and taps only what is still needed. So the count
     * genuinely varies -- a month already on screen costs none, a different month of the same
     * year costs two, a month of another year costs four -- and the assertion is a bound the
     * sheet's own state has to satisfy rather than a sum this file controls. (The first draft of
     * this test made four unconditional taps and then asserted that four is at most four, under
     * a comment claiming it would catch nine; it would not have.)
     *
     * Six pairs rather than all 144: both ends of the window, its centre, and both ends of a
     * year. The route is structurally the same for every pair, and what varies between them is
     * `windowStartFor`, `monthKey` and `stepMonth` arithmetic that `calendarModel.test.js`
     * already covers directly. The centre year is the one that exercises the "already there"
     * branches, which is the only way the count can come out below four.
     *
     * The index gives every one of those months a memory, which is the only reading of SC-001
     * consistent with FR-002: an empty tile is deliberately faded and untappable, so a month
     * with nothing in it is unreachable **by design**, and counting taps to it would be counting
     * taps to a control the feature says must not answer.
     */
    const routeTo = (tree, year, month) => {
      let taps = 0;
      const countedTap = (testID) => {
        // `tap` refuses a disabled control, as a finger cannot press one -- so a route that
        // needs a tile the calendar has faded fails here rather than quietly costing nothing.
        tap(tree, testID);
        taps += 1;
      };

      if (!textOf(tree, 'calendar-year-header').includes(String(year))) {
        countedTap('calendar-year-header');
        countedTap(yearTileId(year));
      }
      if (!textOf(tree, 'calendar-month-header').includes(monthName(month))) {
        countedTap('calendar-month-header');
        countedTap(monthTileId(year, month));
      }
      return taps;
    };

    it('reaches both ends of the window, its centre, and both ends of a year, in four taps or fewer', async () => {
      const onPick = jest.fn();
      const onClose = jest.fn();
      const index = fullWindowIndex();

      for (const year of [2020, 2026, 2031]) {
        for (const month of [1, 12]) {
          /* eslint-disable no-await-in-loop */
          const tree = await mount(Sheet, { onPick, onClose, index });

          const taps = routeTo(tree, year, month);

          expect(taps).toBeLessThanOrEqual(4);
          // Arrived, and showing that month's own days rather than merely saying so.
          expect(textOf(tree, 'calendar-month-header')).toContain(monthName(month));
          expect(textOf(tree, 'calendar-year-header')).toContain(String(year));
          expect(exists(tree, dayId(`${monthKey(year, month)}-10`))).toBe(true);

          // Browsing throughout, and the Journal still untouched until a day is chosen.
          expect(onPick).not.toHaveBeenCalled();
          expect(onClose).not.toHaveBeenCalled();
          /* eslint-enable no-await-in-loop */
        }
      }
    });

    it('costs no taps at all for the month the sheet opens on, and two for its neighbour', async () => {
      // The other half of "at most four": the count has to be able to come out lower, or the
      // bound above is being satisfied by arithmetic rather than by the calendar.
      const index = fullWindowIndex();

      const already = await mount(Sheet, { index });
      expect(routeTo(already, 2026, 11)).toBe(0);

      const sameYear = await mount(Sheet, { index });
      expect(routeTo(sameYear, 2026, 3)).toBe(2);

      const otherYear = await mount(Sheet, { index });
      expect(routeTo(otherYear, 2029, 3)).toBe(4);
    });
  });
});

// ---------------------------------------------------------------------------
// The two platform entry points, and the two facts they exist to decide
// ---------------------------------------------------------------------------

/**
 * `CalendarSheet.js` and `CalendarSheet.web.js` are ~15-line wrappers over the body swept above.
 * Each passes two platform facts and re-exports the palette, and **those are the only lines in
 * the whole feature that differ between the platforms** -- so they are what is worth asserting
 * here, rather than sweeping the whole calendar a second and a third time through them.
 *
 * `npm test` runs one platform, so both files are imported by their own path; metro's own
 * `.web.js` resolution is untouched and is not this file's business.
 */
describe('the two platform entry points', () => {
  /**
   * Which driver a wrapper's slide actually runs on, read off the real `Animated.timing` call.
   *
   * It restores the spy before returning, so that two wrappers can be asked in one test: a
   * second `jest.spyOn` of the same method hands back the *existing* spy rather than a fresh
   * one, so without the restore the second answer would be read out of the first wrapper's call
   * -- which is how this helper first reported the web wrapper using the native driver.
   */
  const driverOf = async (Wrapper) => {
    const start = jest.fn();
    const timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start });
    try {
      await mount(Wrapper);
      expect(start).toHaveBeenCalledTimes(1);
      return timing.mock.calls[0][1].useNativeDriver;
    } finally {
      timing.mockRestore();
    }
  };

  it('runs the slide on the native driver on a phone, and on the JavaScript one on the web', async () => {
    // There is no native animated module in a browser; asking for it there warns and falls back
    // to the JavaScript driver anyway, so the web entry point asks for the one it can have.
    expect(await driverOf(CalendarSheetNative)).toBe(true);
    expect(await driverOf(CalendarSheetWeb)).toBe(false);
  });

  it('caps the width and centres the sheet on the web, and lets a phone have its screen', async () => {
    // A browser window is far wider than a phone, and a calendar stretched across a monitor
    // would put a day tile the size of a playing card in each corner of it.
    const web = styleOfAny(await mount(CalendarSheetWeb), 'calendar-sheet');
    expect(web.maxWidth).toBe(420);
    expect(web.alignSelf).toBe('center');

    const native = styleOfAny(await mount(CalendarSheetNative), 'calendar-sheet');
    expect(native.maxWidth).toBeUndefined();
    expect(native.alignSelf).toBeUndefined();
  });

  it('each hands the calendar through, and each offers the one palette', async () => {
    // A wrapper that dropped `{...props}` would render a calendar on today's month with nothing
    // marked and no memories on it, which would look almost right.
    const web = await mount(CalendarSheetWeb);
    expect(control(web, dayId('2026-11-05')).props.accessibilityState.selected).toBe(true);

    const native = await mount(CalendarSheetNative);
    expect(control(native, dayId('2026-11-05')).props.accessibilityState.selected).toBe(true);

    expect(NATIVE_COLOURS).toBe(CALENDAR_SHEET_COLOURS);
    expect(WEB_COLOURS).toBe(CALENDAR_SHEET_COLOURS);
  });
});

// ---------------------------------------------------------------------------
// 028 T007 -- extraDays: days that hold only an event
// ---------------------------------------------------------------------------

describe('CalendarSheet extraDays (028)', () => {
  it('makes a day with only an extra day pickable and marked, with no count', async () => {
    const onPick = jest.fn();
    const tree = await mount(Sheet, { extraDays: ['2026-11-20'], onPick });

    const node = control(tree, dayId('2026-11-20'));
    expect(node.props.disabled).toBe(false);
    expect(StyleSheet.flatten(textStyleIn(node)).color).not.toBe(COLOURS.faded);
    expect(node.props.accessibilityLabel).not.toMatch(/memor|unavailable/i);
    tap(tree, dayId('2026-11-20'));
    expect(onPick).toHaveBeenCalledWith({ kind: 'day', date: '2026-11-20' });
    // a day outside extraDays is still faded
    expect(control(tree, dayId('2026-11-21')).props.disabled).toBe(true);
  });

  it('keeps a month with only an extra day faded and not pickable on Month', async () => {
    const tree = await mount(Sheet, {
      picked: { kind: 'month', year: 2026, month: 11 },
      extraDays: ['2026-12-24'],
    });

    const tile = control(tree, monthTileId(2026, 12));
    expect(tile.props.disabled).toBe(true);
    expect(textsIn(tile)).not.toContain('1');
  });

  it('keeps a year with only an extra day faded and not pickable on Year', async () => {
    const tree = await mount(Sheet, {
      picked: { kind: 'year', year: 2026 },
      extraDays: ['2027-01-05'],
    });

    expect(control(tree, yearTileId(2027)).props.disabled).toBe(true);
  });

  it('shows the memory count only on a month with memories and an extra day', async () => {
    const withExtra = await mount(Sheet, {
      picked: { kind: 'month', year: 2026, month: 11 },
      extraDays: ['2026-11-20', '2026-11-21'],
    });
    const without = await mount(Sheet, { picked: { kind: 'month', year: 2026, month: 11 } });

    expect(textsIn(control(withExtra, monthTileId(2026, 11))))
      .toEqual(textsIn(control(without, monthTileId(2026, 11))));
    expect(control(withExtra, monthTileId(2026, 11)).props.accessibilityLabel)
      .toBe(control(without, monthTileId(2026, 11)).props.accessibilityLabel);
  });

  it('rings an empty today although it is faded', async () => {
    const tree = await mount(Sheet, { extraDays: ['2026-11-20'] });

    const node = control(tree, dayId(TODAY));
    expect(node.props.disabled).toBe(true);
    expect(styleOf(tree, dayId(TODAY)).borderColor).toBe(COLOURS.today);
  });

  it('is exactly as before when the prop is absent or empty', async () => {
    const absent = await mount(Sheet);
    const empty = await mount(Sheet, { extraDays: [] });

    expect(control(absent, dayId('2026-11-20')).props.disabled).toBe(true);
    expect(JSON.stringify(empty.toJSON())).toBe(JSON.stringify(absent.toJSON()));
  });
});

// ---------------------------------------------------------------------------
// 036 T020 -- the four optional props Same Year borrows this calendar through
// ---------------------------------------------------------------------------

/**
 * `views`, `startView`, `isOpen(period)` and `monthFooter(year)` (research R9).
 *
 * Same Year wants this calendar rather than a second one, and wants it slightly differently:
 * **Month and Year only** with no Date view (FR-021), **opening on Month** of the year already
 * on screen, a period that is *open* in a chosen person's life treated as pickable **even with
 * no memories in it** -- "neither faded nor disabled, in the year drop-down list too" (FR-021)
 * -- and a line under the Month view offering "The whole of 2019" (FR-022). T021 supplies that
 * line's words; this task adds the slot.
 *
 * ⚠ **The acceptance bar is the four existing callers, not the new one.** FR-025: *"The
 * Journal's own calendar MUST keep working as today."* Journal, a person's journal, Family and
 * Home pass none of these four props, so the whole of this block's job is split in two: the
 * last `describe` below proves the tree is byte-identical with all four unset, on every view,
 * and the four screens' own calendar suites -- `JournalScreen.calendar.test.js` (and its
 * snapshot), `PersonJournalScreen.calendar.test.js`, `FamilySummaryScreen.calendar.test.js`,
 * `HomeScreen.test.js` -- are what prove it from the outside, unchanged.
 *
 * Two decisions worth reading before the cases, because neither is forced by FR-021's wording:
 *
 * 1. **`isOpen` widens the emptiness test and never narrows it.** A tile is pickable if it has a
 *    count **or** `isOpen` says so -- "open *or* has a count", decided here rather than left to
 *    each caller. Every clause the prop exists for is permissive, and a caller writing `isOpen`
 *    from a life-event or loading index alone -- the natural reading -- would otherwise fade and
 *    disable every month that does have memories. The half that is *not* allowed is tested too,
 *    so a later reader cannot reintroduce it: see "never closes a month...".
 * 2. **The drop-down list's own escape hatch outranks it.** The month or year a list is showing
 *    *right now* stays tappable whatever `isOpen` answers, because choosing it again is how the
 *    list is closed -- the same rule the empty-journal edge case already turns on, and an
 *    `isOpen` that returned false for everything would otherwise open a list with no way out.
 */
describe('CalendarSheet views / startView / isOpen / monthFooter (036)', () => {
  /** The Date / Month / Year tabs that are actually offered, in the order they are drawn. */
  const offeredViews = (tree) =>
    tree.root
      .findAllByType(TouchableOpacity)
      .map((node) => node.props.testID)
      .filter((id) => typeof id === 'string' && id.startsWith('calendar-view-'));

  // -------------------------------------------------------------------------
  // `views`
  // -------------------------------------------------------------------------

  describe('views -- which of the three are offered at all', () => {
    it('offers only the named views, in the sheet\'s own order', async () => {
      const tree = await mount(Sheet, {
        views: ['year', 'month'], // asked for out of order, drawn in the sheet's order
        picked: { kind: 'month', year: 2026, month: 11 },
      });

      expect(offeredViews(tree)).toEqual(['calendar-view-month', 'calendar-view-year']);
      expect(exists(tree, 'calendar-view-date')).toBe(false);
    });

    it('opens on an offered view when the picked period would have chosen Date', async () => {
      // A picked day opens Date view today. With Date not offered there is no tab to leave it
      // by, so a sheet that still opened there would strand somebody on a view it does not
      // admit to having.
      const tree = await mount(Sheet, { views: ['month', 'year'], picked: PICKED_DAY });

      expect(dayTileIds(tree)).toHaveLength(0);
      expect(exists(tree, monthTileId(2026, 11))).toBe(true);
      // ...and on the picked day's own month and year, not on some default.
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');
    });

    it('offers all three when the prop is unset, an empty list, or not a list at all', async () => {
      const unset = await mount(Sheet);
      const all = await mount(Sheet, { views: ['date', 'month', 'year'] });
      const empty = await mount(Sheet, { views: [] });
      const nonsense = await mount(Sheet, { views: 'month' });

      const three = ['calendar-view-date', 'calendar-view-month', 'calendar-view-year'];
      expect(offeredViews(unset)).toEqual(three);
      expect(offeredViews(all)).toEqual(three);
      // An empty or malformed list is "the caller said nothing useful", not "offer no views at
      // all" -- a sheet with no view switch could never be left.
      expect(offeredViews(empty)).toEqual(three);
      expect(offeredViews(nonsense)).toEqual(three);
    });

    it('still browses years from Month view\'s year header when Date is not offered', async () => {
      // FR-021's "in the year drop-down list too" presupposes the list is still reachable: in
      // Month view the year header is the only way to another year's months.
      const tree = await mount(Sheet, {
        views: ['month', 'year'],
        picked: { kind: 'month', year: 2026, month: 11 },
        index: fullWindowIndex(),
      });

      tap(tree, 'calendar-year-header');
      expect(exists(tree, yearTileId(2029))).toBe(true);
      tap(tree, yearTileId(2029));
      expect(textOf(tree, 'calendar-year-header')).toContain('2029');
      expect(exists(tree, monthTileId(2029, 1))).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // `startView`
  // -------------------------------------------------------------------------

  describe('startView -- which view it opens on', () => {
    it('opens on Month for a picked year, where today it would open on Year', async () => {
      // Same Year's own case: the page is showing a whole year, and tapping that year should
      // put somebody in front of its twelve months rather than in front of twelve years.
      const tree = await mount(Sheet, {
        views: ['month', 'year'],
        startView: 'month',
        picked: { kind: 'year', year: 2026 },
      });

      expect(exists(tree, monthTileId(2026, 11))).toBe(true);
      expect(exists(tree, yearTileId(2026))).toBe(false);
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');

      // ...and without it, the same picked year still opens on Year view.
      const asBefore = await mount(Sheet, { picked: { kind: 'year', year: 2026 } });
      expect(exists(asBefore, yearTileId(2026))).toBe(true);
    });

    it('ignores a startView that is not offered', async () => {
      const tree = await mount(Sheet, {
        views: ['month', 'year'],
        startView: 'date',
        picked: { kind: 'year', year: 2026 },
      });

      expect(dayTileIds(tree)).toHaveLength(0);
      expect(exists(tree, 'calendar-view-date')).toBe(false);
    });

    it('is forgotten and reapplied when the sheet is closed and opened again', async () => {
      // The sheet's view state is discarded on close, and `startView` is part of what opening
      // decides -- so somebody who browsed off to Year view is back on Month next time.
      let tree;
      const props = {
        visible: true,
        views: ['month', 'year'],
        startView: 'month',
        picked: { kind: 'year', year: 2026 },
        index: novemberIndex(),
        today: TODAY,
        onPick: jest.fn(),
        onClose: jest.fn(),
      };

      await act(async () => {
        tree = renderer.create(<Sheet {...props} />);
      });
      trees.push(tree);

      tap(tree, 'calendar-view-year');
      expect(exists(tree, yearTileId(2026))).toBe(true);

      await act(async () => tree.update(<Sheet {...props} visible={false} />));
      await act(async () => tree.update(<Sheet {...props} visible />));

      expect(exists(tree, monthTileId(2026, 11))).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // `isOpen(period)` -- FR-021
  // -------------------------------------------------------------------------

  describe('isOpen -- an open period with no memories is still pickable', () => {
    /** Only February 2026 is open, and it holds nothing at all in `novemberIndex`. */
    const februaryOpen = (period) => period.kind === 'month' && period.month === 2;

    it('leaves an open month with no count unfaded, unlabelled and pickable', async () => {
      const onPick = jest.fn();
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        isOpen: februaryOpen,
        onPick,
      });

      const open = control(tree, monthTileId(2026, 2));
      expect(open.props.disabled).toBe(false);
      expect(open.props.accessibilityState.disabled).toBe(false);
      // Neither faded: not the pale ink, and not the washed-out tile behind it.
      expect(StyleSheet.flatten(textStyleIn(open)).color).toBe(COLOURS.ink);
      expect(styleOf(tree, monthTileId(2026, 2)).backgroundColor).toBe(COLOURS.tile);
      // No count, and no count spoken either -- "a period holding only life events can be
      // picked and shows no count" (FR-021). Nor "unavailable", which it is not.
      expect(textOf(tree, monthTileId(2026, 2))).toBe('Feb');
      expect(open.props.accessibilityLabel).toBe('February 2026');

      tap(tree, monthTileId(2026, 2));
      expect(onPick).toHaveBeenCalledWith({ kind: 'month', year: 2026, month: 2 });
    });

    it('is asked about the same period onPick would be given', async () => {
      const isOpen = jest.fn(() => true);
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        isOpen,
      });

      expect(isOpen).toHaveBeenCalledWith({ kind: 'month', year: 2026, month: 3 });

      tap(tree, 'calendar-view-year');
      expect(isOpen).toHaveBeenCalledWith({ kind: 'year', year: 2021 });
    });

    it('never closes a month the index does have memories in, whatever isOpen says', async () => {
      // The direction FR-021 does not ask for and this prop deliberately refuses: `isOpen`
      // widens the emptiness test and never narrows it. A caller that wrote the predicate from
      // a life-event or loading index alone -- which is the natural reading of the two clauses
      // it exists for -- would otherwise grey out every month holding real memories, inverting
      // FR-021's own first clause and putting FR-023's "pick a month" out of reach.
      const onPick = jest.fn();
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        isOpen: februaryOpen, // says no to July, and to November
        onPick,
      });

      // July holds one memory and November six; neither is open, and both stay pickable.
      const july = control(tree, monthTileId(2026, 7));
      expect(july.props.disabled).toBe(false);
      expect(july.props.accessibilityState.disabled).toBe(false);
      expect(StyleSheet.flatten(textStyleIn(july)).color).toBe(COLOURS.ink);
      // ...and a counted month still draws and speaks its count, as it does with no `isOpen` at
      // all -- the contradiction a closable counted period would have rendered.
      expect(textOf(tree, monthTileId(2026, 7))).toBe('Jul 1');
      expect(july.props.accessibilityLabel).toBe('July 2026, 1 memory');

      tap(tree, monthTileId(2026, 7));
      expect(onPick).toHaveBeenCalledWith({ kind: 'month', year: 2026, month: 7 });
    });

    it('leaves an open year with no count pickable in Year view', async () => {
      const onPick = jest.fn();
      const tree = await mount(Sheet, {
        picked: { kind: 'year', year: 2026 },
        isOpen: (period) => period.kind === 'year' && period.year === 2021,
        onPick,
      });

      const open = control(tree, yearTileId(2021));
      expect(open.props.disabled).toBe(false);
      expect(StyleSheet.flatten(textStyleIn(open)).color).toBe(COLOURS.ink);
      expect(textOf(tree, yearTileId(2021))).toBe('2021');
      expect(open.props.accessibilityLabel).toBe('2021');

      tap(tree, yearTileId(2021));
      expect(onPick).toHaveBeenCalledWith({ kind: 'year', year: 2021 });
    });

    it('leaves an open year with no count pickable in the year drop-down list too', async () => {
      // FR-021 says this in so many words, and it is the half that would be missed: the list is
      // a different renderer, and an empty-looking year there is how somebody gets to the year
      // they want.
      const onPick = jest.fn();
      const onClose = jest.fn();
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        isOpen: (period) => period.kind === 'year' && period.year === 2021,
        onPick,
        onClose,
      });

      tap(tree, 'calendar-year-header');
      expect(control(tree, yearTileId(2021)).props.disabled).toBe(false);
      expect(StyleSheet.flatten(textStyleIn(control(tree, yearTileId(2021)))).color)
        .toBe(COLOURS.ink);

      // A list browses: it moves the calendar to that year and tells the Journal nothing.
      tap(tree, yearTileId(2021));
      expect(textOf(tree, 'calendar-year-header')).toContain('2021');
      expect(onPick).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('keeps the list\'s own month and year tappable however isOpen answers', async () => {
      // The escape hatch outranks the predicate: an `isOpen` that says no to everything would
      // otherwise open a drop-down list with no way out of it. A countless period it says no to
      // is still faded -- which is what "no" means now that it can only ever say yes.
      const tree = await mount(Sheet, { isOpen: () => false });

      tap(tree, 'calendar-month-header');
      expect(control(tree, monthTileId(2026, 11)).props.disabled).toBe(false);
      expect(control(tree, monthTileId(2026, 2)).props.disabled).toBe(true);
      tap(tree, monthTileId(2026, 11));
      expect(dayTileIds(tree)).toHaveLength(30);

      tap(tree, 'calendar-year-header');
      expect(control(tree, yearTileId(2026)).props.disabled).toBe(false);
      // 2025 holds nothing and is not the year on screen, so it is faded; 2024 holds five
      // memories and stays pickable, because "no" cannot take a count away.
      expect(control(tree, yearTileId(2025)).props.disabled).toBe(true);
      expect(control(tree, yearTileId(2024)).props.disabled).toBe(false);
    });

    it('leaves the day grid to extraDays, and does not consult isOpen for a day', async () => {
      // 028's `extraDays` is already the day-level version of exactly this question, and two
      // props deciding one tile is how they come to disagree. Date view is also the one view
      // Same Year does not offer.
      const isOpen = jest.fn(() => true);
      const tree = await mount(Sheet, { isOpen });

      // Date view: 6 November holds nothing and is still faded, and nothing asked `isOpen`.
      expect(control(tree, dayId('2026-11-06')).props.disabled).toBe(true);
      expect(isOpen).not.toHaveBeenCalled();

      // ...and it really is being consulted elsewhere, so the assertion above is not vacuous.
      tap(tree, 'calendar-view-month');
      expect(isOpen).toHaveBeenCalled();
      expect(isOpen.mock.calls.every(([period]) => period.kind !== 'day')).toBe(true);
    });

    it('falls back to the count when the prop is not a function', async () => {
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        isOpen: true,
      });

      expect(control(tree, monthTileId(2026, 11)).props.disabled).toBe(false);
      expect(control(tree, monthTileId(2026, 2)).props.disabled).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // `monthFooter(year)` -- FR-022
  // -------------------------------------------------------------------------

  describe('monthFooter -- a line under the twelve months', () => {
    const footerFor = (year) => <Text>{`The whole of ${year}`}</Text>;

    it('draws the caller\'s line under Month view\'s own tiles, for the year on screen', async () => {
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        monthFooter: footerFor,
        index: fullWindowIndex(),
      });

      expect(textOf(tree, 'calendar-month-footer')).toBe('The whole of 2026');

      // Under the months rather than over them, read off the order the words really render in.
      const said = textsIn(tree.root);
      expect(said.indexOf('The whole of 2026')).toBeGreaterThan(said.indexOf('Dec'));

      // It follows the year the arrows move to, not the year the sheet opened on.
      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-month-footer')).toBe('The whole of 2027');
    });

    it('draws nothing on Date view, on Year view, or inside a drop-down list', async () => {
      const tree = await mount(Sheet, { monthFooter: footerFor, index: fullWindowIndex() });

      // Date view, where the sheet opens on a picked day.
      expect(anyNode(tree, 'calendar-month-footer')).toBeUndefined();

      // The month drop-down list draws the same twelve tiles, and is a browsing device: a
      // whole-year offer there would be a second thing to choose inside a list that chooses
      // nothing.
      tap(tree, 'calendar-month-header');
      expect(anyNode(tree, 'calendar-month-footer')).toBeUndefined();
      tap(tree, 'calendar-month-header');

      tap(tree, 'calendar-view-year');
      expect(anyNode(tree, 'calendar-month-footer')).toBeUndefined();

      // ...and it is really there on Month view, so the three above are not vacuous.
      tap(tree, 'calendar-view-month');
      expect(textOf(tree, 'calendar-month-footer')).toBe('The whole of 2026');
    });

    it('draws nothing when the caller returns nothing for that year', async () => {
      // FR-022 offers the whole year "when that year has something", so the caller answers for
      // a bare year with nothing at all -- and no empty row is left where it would have been.
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        monthFooter: (year) => (year === 2026 ? null : footerFor(year)),
        index: fullWindowIndex(),
      });

      expect(anyNode(tree, 'calendar-month-footer')).toBeUndefined();

      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-month-footer')).toBe('The whole of 2027');
    });

    it('falls back to no footer when the prop is not a function', async () => {
      const tree = await mount(Sheet, {
        picked: { kind: 'month', year: 2026, month: 11 },
        monthFooter: 'The whole of 2026',
      });

      expect(anyNode(tree, 'calendar-month-footer')).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------------
  // The acceptance bar: with none of the four passed, nothing changes
  // -------------------------------------------------------------------------

  describe('with none of the four passed, nothing changes (FR-025)', () => {
    it('renders the identical tree on every view, unset or explicitly undefined', async () => {
      // The same two callbacks for both, so the trees can be compared whole: a fresh
      // `jest.fn()` per mount would differ by function identity alone. `JSON.stringify` rather
      // than `toEqual`, as the 028 case above does, because every render makes its own
      // `onPress` closures and two identical trees are never deeply equal.
      const handlers = { onPick: jest.fn(), onClose: jest.fn() };
      const absent = await mount(Sheet, { ...handlers, index: fullWindowIndex() });
      const undef = await mount(Sheet, {
        ...handlers,
        index: fullWindowIndex(),
        views: undefined,
        startView: undefined,
        isOpen: undefined,
        monthFooter: undefined,
      });

      const same = () =>
        expect(JSON.stringify(undef.toJSON())).toBe(JSON.stringify(absent.toJSON()));

      same(); // Date view, where a picked day opens it
      [absent, undef].forEach((tree) => tap(tree, 'calendar-month-header'));
      same(); // the month drop-down list
      [absent, undef].forEach((tree) => tap(tree, 'calendar-month-header'));
      [absent, undef].forEach((tree) => tap(tree, 'calendar-view-month'));
      same(); // Month view -- the one the footer would land on
      [absent, undef].forEach((tree) => tap(tree, 'calendar-year-header'));
      same(); // the year drop-down list, FR-021's other half
      [absent, undef].forEach((tree) => tap(tree, 'calendar-year-header'));
      [absent, undef].forEach((tree) => tap(tree, 'calendar-view-year'));
      same(); // Year view
    });
  });
});

// ---------------------------------------------------------------------------
// 041 T010 -- ageForm: contracts/calendar-sheet-age-form.md
//
// `CalendarSheet` / `CalendarSheetBody` gain one optional prop, `ageForm`. Without it the sheet
// is exactly as 036 leaves it (FR-020, proved by the last describe block above and by the four
// screens' own calendar suites). With it, the sheet's "year" is an age: the index is keyed by
// age rather than by year, the views read Month and Age rather than Month and Year, and a pick
// is `{ age, month }` rather than `{ kind, year, month }`.
//
// It is the phone counterpart of 040's web contract (`calendar-age-form.md`), mirrored here
// rather than shared with it -- the two features share no code, only a design.
// ---------------------------------------------------------------------------

describe('CalendarSheet ageForm (041 T010)', () => {
  /** Ages 24, 27, 30 and 34 hold something; age 30 holds six counted months of it -- the web
   * counterpart's own fixture (`JournalCalendar.test.jsx`'s `ageIndex`), read the same way here:
   * `years` keyed `"{age}"`, `months` keyed `"{age}-{MM}"`, and no `days` at all. */
  const ageIndex = () => ({
    years: new Map([['24', 1], ['27', 2], ['30', 26], ['34', 3]]),
    months: new Map([
      ['30-02', 2], ['30-03', 1], ['30-04', 1], ['30-05', 3], ['30-06', 10], ['30-10', 8],
    ]),
    days: new Map(),
  });

  const ageForm = (overrides = {}) => ({
    yearLine: jest.fn((age) => `Nadia ${1992 + age} · Sami ${1963 + age}`),
    wholeLabel: jest.fn((age) => `The whole of age ${age}`),
    ...overrides,
  });

  /** Age 30, in Month view, exactly as `JournalCalendar.test.jsx`'s own `renderAges` opens. */
  const mountAges = (overrides = {}) => mount(Sheet, {
    index: ageIndex(),
    picked: { age: 30, month: 6 },
    views: ['month', 'year'],
    startView: 'month',
    ageForm: ageForm(),
    ...overrides,
  });

  /** `anyNode`-based existence, for the non-`TouchableOpacity` ids this block asks about. */
  const hasNode = (tree, testID) => anyNode(tree, testID) !== undefined;

  describe('tabs and close', () => {
    it('offers Month and Age only, not Date, and ✕ closes with nothing picked', async () => {
      const onClose = jest.fn();
      const onPick = jest.fn();
      const tree = await mountAges({ onClose, onPick });

      expect(exists(tree, 'calendar-view-month')).toBe(true);
      expect(exists(tree, 'calendar-view-year')).toBe(true);
      expect(exists(tree, 'calendar-view-date')).toBe(false);
      expect(textOf(tree, 'calendar-view-year')).toBe('Age');

      tap(tree, 'calendar-sheet-close');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onPick).not.toHaveBeenCalled();
    });

    it('excludes Date on its own, even when the caller does not also restrict views', async () => {
      // `ageForm` alone decides this (`viewsOffered`'s own `ages` branch), so a caller is not
      // relying on remembering to pass `views: ['month', 'year']` as well.
      const tree = await mountAges({ views: undefined });

      expect(exists(tree, 'calendar-view-date')).toBe(false);
      expect(exists(tree, 'calendar-view-month')).toBe(true);
      expect(exists(tree, 'calendar-view-year')).toBe(true);
    });
  });

  describe('the Month view', () => {
    it('heads with "Age N", draws yearLine(N) under it, and twelve counted months', async () => {
      const form = ageForm();
      const tree = await mountAges({ ageForm: form });

      expect(textOf(tree, 'calendar-age-header')).toContain('Age 30');
      expect(form.yearLine).toHaveBeenCalledWith(30);
      expect(textOf(tree, 'calendar-age-year-line')).toBe('Nadia 2022 · Sami 1993');

      expect(dayTileIds(tree)).toHaveLength(0);
      expect(textOf(tree, monthTileId(30, 6))).toBe('Jun 10');
      expect(textOf(tree, monthTileId(30, 1))).toBe('Jan'); // nothing in January
    });

    it('fades a month known to hold nothing, and picks a month as { age, month }', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({ onPick });

      expect(control(tree, monthTileId(30, 1)).props.disabled).toBe(true);
      tapAnyway(tree, monthTileId(30, 1));
      expect(onPick).not.toHaveBeenCalled();

      tap(tree, monthTileId(30, 10));
      expect(onPick).toHaveBeenCalledWith({ age: 30, month: 10 });
    });

    it('marks the month in focus', async () => {
      const tree = await mountAges();

      expect(control(tree, monthTileId(30, 6)).props.accessibilityState.selected).toBe(true);
      expect(control(tree, monthTileId(30, 10)).props.accessibilityState.selected).toBe(false);
    });

    it('the heading switches to the Age view', async () => {
      const tree = await mountAges();

      tap(tree, 'calendar-age-header');
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 24 – 35');
      expect(control(tree, 'calendar-view-year').props.accessibilityState.selected).toBe(true);
    });

    it('never rings a month tile as today, even on the device\'s own date', async () => {
      // Age 30, June -- and the device's own date set so that its civil year and month are the
      // same two numbers, which is what would ring August... no, June, as "today" without the
      // age form's own exception (an age is not a calendar year).
      const tree = await mountAges({
        picked: { age: 30, month: 10 }, // so June is not also the picked tile
        today: '0030-06-15',
      });

      expect(styleOf(tree, monthTileId(30, 6)).borderColor).not.toBe(COLOURS.today);
    });
  });

  describe('‹ › in the Month view go to the previous and next age with something', () => {
    it('skips empty ages, and stays put past the last one', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({ onPick });

      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 34');
      tap(tree, 'calendar-next'); // nothing past 34
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 34');

      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 30');
      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 27');
      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 24');
      tap(tree, 'calendar-prev'); // nothing before 24
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 24');

      expect(onPick).not.toHaveBeenCalled();
    });

    it('counts an age whose count is not known (isOpen) as something', async () => {
      const tree = await mountAges({ isOpen: (p) => p.kind === 'year' && p.year === 32 });

      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-age-header')).toContain('Age 32');
    });
  });

  describe('the foot', () => {
    it('offers wholeLabel(N) when the age has something, and picks the whole age', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({ onPick });

      expect(textOf(tree, 'calendar-age-whole')).toBe('The whole of age 30');
      tap(tree, 'calendar-age-whole');
      expect(onPick).toHaveBeenCalledWith({ age: 30 });
    });

    it('is not offered for an age with nothing', async () => {
      const tree = await mountAges({ picked: { age: 25, month: 1 } });

      expect(hasNode(tree, 'calendar-age-whole')).toBe(false);
    });

    it('is offered for an age whose count is not known (isOpen)', async () => {
      const tree = await mountAges({
        picked: { age: 25, month: 1 },
        isOpen: (p) => p.kind === 'year' && p.year === 25,
      });

      expect(textOf(tree, 'calendar-age-whole')).toBe('The whole of age 25');
    });
  });

  describe('the Age view', () => {
    it('heads "Ages {start} – {start + 11}", draws twelve counted ages, the current one marked', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({ picked: { age: 30 }, onPick });

      tap(tree, 'calendar-view-year');
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 24 – 35');
      for (let age = 24; age <= 35; age += 1) {
        expect(exists(tree, yearTileId(age))).toBe(true);
      }
      expect(control(tree, yearTileId(30)).props.accessibilityState.selected).toBe(true);
      expect(control(tree, yearTileId(24)).props.accessibilityState.selected).toBe(false);
      expect(textOf(tree, yearTileId(34))).toBe('34 3');

      tap(tree, yearTileId(34));
      expect(onPick).toHaveBeenCalledWith({ age: 34 });
    });

    it('fades an age known to hold nothing; it cannot be picked', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({ picked: { age: 30 }, onPick });
      tap(tree, 'calendar-view-year');

      expect(control(tree, yearTileId(25)).props.disabled).toBe(true);
      tapAnyway(tree, yearTileId(25));
      expect(onPick).not.toHaveBeenCalled();
    });

    it('draws an age whose count is not known without a count, not faded, and pickable', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({
        picked: { age: 30 },
        isOpen: (p) => p.kind === 'year' && p.year === 31,
        onPick,
      });
      tap(tree, 'calendar-view-year');

      const tile = control(tree, yearTileId(31));
      expect(tile.props.disabled).toBe(false);
      expect(StyleSheet.flatten(textStyleIn(tile)).color).not.toBe(COLOURS.faded);
      expect(textOf(tree, yearTileId(31))).toBe('31'); // no count alongside it

      tap(tree, yearTileId(31));
      expect(onPick).toHaveBeenCalledWith({ age: 31 });
    });

    it('pages by twelve, and draws no age below 0', async () => {
      const tree = await mountAges({ picked: { age: 30 } });
      tap(tree, 'calendar-view-year');

      tap(tree, 'calendar-next');
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 36 – 47');
      tap(tree, 'calendar-prev');
      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 12 – 23');
      tap(tree, 'calendar-prev');
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 0 – 11');
      tap(tree, 'calendar-prev'); // stays at 0, never negative
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 0 – 11');
      expect(exists(tree, yearTileId(0))).toBe(true);
      expect(exists(tree, yearTileId(-1))).toBe(false);
    });

    it('starts at 0 for a young age, never showing a negative one', async () => {
      const tree = await mountAges({ picked: { age: 3 } });
      tap(tree, 'calendar-view-year');

      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 0 – 11');
      expect(exists(tree, yearTileId(-1))).toBe(false);
    });

    it('the Month tab shows the age that was on screen', async () => {
      const tree = await mountAges({ picked: { age: 30 } });
      tap(tree, 'calendar-view-year');
      tap(tree, 'calendar-view-month');

      expect(textOf(tree, 'calendar-age-header')).toContain('Age 30');
    });

    it('never rings an age tile as today either', async () => {
      const tree = await mountAges({ picked: { age: 30 }, today: '0027-01-05' });
      tap(tree, 'calendar-view-year');

      expect(styleOf(tree, yearTileId(27)).borderColor).not.toBe(COLOURS.today);
    });
  });

  describe('a month whose count is not known', () => {
    it('is drawn without a count, not faded, and pickable', async () => {
      const onPick = jest.fn();
      const tree = await mountAges({
        isOpen: (p) => p.kind === 'month' && p.year === 30 && p.month === 7,
        onPick,
      });

      const tile = control(tree, monthTileId(30, 7));
      expect(tile.props.disabled).toBe(false);
      expect(StyleSheet.flatten(textStyleIn(tile)).color).not.toBe(COLOURS.faded);
      expect(textOf(tree, monthTileId(30, 7))).toBe('Jul'); // no count alongside it

      tap(tree, monthTileId(30, 7));
      expect(onPick).toHaveBeenCalledWith({ age: 30, month: 7 });
    });
  });

  describe('ageForm edge cases', () => {
    it('draws no year line when yearLine is absent, not a function, or says nothing', async () => {
      const noFn = await mountAges({ ageForm: { wholeLabel: () => 'x' } });
      expect(hasNode(noFn, 'calendar-age-year-line')).toBe(false);

      const blank = await mountAges({ ageForm: { yearLine: () => '', wholeLabel: () => 'x' } });
      expect(hasNode(blank, 'calendar-age-year-line')).toBe(false);
    });

    it('draws no foot when wholeLabel is absent or not a function, even with something to show', async () => {
      const tree = await mountAges({ ageForm: { yearLine: () => 'x' } });
      expect(hasNode(tree, 'calendar-age-whole')).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // Fix round 1 (Important, found by review before Task 11 existed to trigger it): a missing or
  // unresolvable picked age must never fall through to `openingView`'s "nothing picked at all"
  // answer, which is today's *calendar* year -- a sheet that opened on "Age 2026" because
  // nobody had an age ready yet would read as a nonsense sheet, not a neutral one.
  // -------------------------------------------------------------------------

  describe('a missing or unresolvable picked age falls back to age 0, never today\'s calendar year', () => {
    it('opens on Age 0 when nothing is picked yet', async () => {
      const tree = await mountAges({ picked: undefined });

      expect(textOf(tree, 'calendar-age-header')).toContain('Age 0');
      expect(textOf(tree, 'calendar-age-header')).not.toContain('Age 2026');
    });

    it('opens on Age 0 when picked is given in the old {kind, year, month} shape by mistake', async () => {
      // `agePickedAsPeriod` reads `.age`, which this shape does not have, so it must not be
      // misread as `{ age: 2026, month: 11 }` either.
      const tree = await mountAges({ picked: { kind: 'month', year: 2026, month: 11 } });

      expect(textOf(tree, 'calendar-age-header')).toContain('Age 0');
      expect(textOf(tree, 'calendar-age-header')).not.toContain('Age 2026');
    });

    it('the Age view windows 0 – 11, not a window around today\'s calendar year', async () => {
      const tree = await mountAges({ picked: undefined });

      tap(tree, 'calendar-view-year');
      expect(textOf(tree, 'calendar-window-label')).toBe('Ages 0 – 11');
    });

    it('still falls back exactly as before -- the plain sheet is untouched', async () => {
      // The same "nothing picked" path, without `ageForm`, still opens on today -- proving the
      // fallback above is `ages`-gated and not a change to the plain sheet's own behaviour.
      const tree = await mount(Sheet, { picked: undefined, onPick: jest.fn(), onClose: jest.fn() });

      expect(textOf(tree, 'calendar-month-header')).toContain('November');
      expect(textOf(tree, 'calendar-year-header')).toContain('2026');
    });
  });

  describe('with no ageForm, nothing changes (FR-020)', () => {
    it('renders identically to the same call with ageForm null or absent', async () => {
      const handlers = { onPick: jest.fn(), onClose: jest.fn() };
      const shared = {
        ...handlers,
        views: ['month', 'year'],
        startView: 'month',
        picked: { kind: 'month', year: 2026, month: 11 },
        index: fullWindowIndex(),
      };
      const without = await mount(Sheet, shared);
      const withNullForm = await mount(Sheet, { ...shared, ageForm: null });

      expect(JSON.stringify(withNullForm.toJSON())).toBe(JSON.stringify(without.toJSON()));
    });
  });
});

// ---------------------------------------------------------------------------
// 067 T024 -- anyPastDay: the editing calendar's own mode (FR-008), and the single-view tab
// strip research.md asks for alongside it.
//
// Editing a memory's date reuses this same calendar rather than a second one (plan.md:
// "CalendarSheetBody.js -- date-only, past-only"), but wants it slightly differently from the
// Journal's own Date view: Date view only (`views={['date']}`), **every day up to and including
// today pickable whether or not it already holds a memory**, and **no day after today pickable
// at all** -- today's component disables a day tile purely by its memory count
// (`renderDayTile`'s `empty = count === 0 && !extraOnly`), which has no notion of "after today"
// whatsoever. `anyPastDay` is the one new prop assumed below: absent or false, the day grid is
// exactly as it is today; `true` replaces its emptiness test with "on or before `today`" and
// touches nothing else -- not Month view, not Year view, not `extraDays`, not the picked mark.
// There is no "any past month" asked for (FR-008 names a day), so Task 25 should read this prop
// nowhere outside `renderDayTile`/`renderDayGrid`.
//
// research.md R5's second decision -- *"Picking a day opens that day's memories only because the
// caller does so"* -- is not a new code path here at all: it is this file's own long-standing
// contract (`onPick` reported, exactly once, and nothing else) continuing to hold for a day that,
// under this mode, may hold no memory at all. The second test below is the one case today's
// component can never even reach a tap on, which is why it is the test that pins it.
//
// research.md also decides the tab strip as a fact about **any** caller offering one view, not
// only this one -- *"hide the one-tab strip when only one view is offered"* -- so it is exercised
// on the plain sheet with `views={['date']}` alone, in its own describe block below, rather than
// folded only into `anyPastDay`.
// ---------------------------------------------------------------------------

describe('CalendarSheet anyPastDay mode (067 T024, FR-008)', () => {
  /** November 2026 again, plus one real memory sitting the day *after* `TODAY` (18 November) --
   * the one fixture that can tell "disabled because it is empty" apart from "disabled because it
   * is in the future": 19 November has a count and must still be unpickable under `anyPastDay`,
   * which a count-only reading of "empty" would get wrong. */
  const withFutureMemory = () => buildIndex([
    ...NOVEMBER_ROWS,
    { day: '2026-11-19', precision: 'day', count: 1 },
  ]);

  it('enables every day up to and including today, and disables every day after it even with a memory on it', async () => {
    const onPick = jest.fn();
    const tree = await mount(Sheet, {
      anyPastDay: true,
      views: ['date'],
      index: withFutureMemory(),
      picked: { kind: 'day', date: '2026-11-05' },
      today: TODAY, // 2026-11-18
      onPick,
    });

    // 6 November: no memory at all, squarely in the past -- faded and disabled under the plain
    // sheet (see "days with no memories" above), pickable under this one.
    const sixth = control(tree, dayId('2026-11-06'));
    expect(sixth.props.disabled).toBe(false);
    expect(StyleSheet.flatten(textStyleIn(sixth)).color).not.toBe(COLOURS.faded);

    // Today itself: "up to today" includes it.
    expect(control(tree, dayId(TODAY)).props.disabled).toBe(false);

    // Tomorrow: a real memory sits here, and it must still not be pickable -- proving the count
    // is no longer what decides this tile.
    const nineteenth = control(tree, dayId('2026-11-19'));
    expect(nineteenth.props.disabled).toBe(true);
    expect(StyleSheet.flatten(textStyleIn(nineteenth)).color).toBe(COLOURS.faded);

    tap(tree, dayId('2026-11-06'));
    expect(onPick).toHaveBeenCalledWith({ kind: 'day', date: '2026-11-06' });

    onPick.mockClear();
    tapAnyway(tree, dayId('2026-11-19'));
    expect(onPick).not.toHaveBeenCalled();
  });

  it('runs the caller\'s own pick for a day with nothing on it, and tells it nothing else', async () => {
    // 6 November holds no memory in the default fixture, so the plain sheet fades and disables
    // it -- the one day today's component can never be tapped on at all. Reaching `onPick` here,
    // with `onClose` left untouched, is FR-008's "without opening that day's memories": the sheet
    // still does only the one thing it has ever done on a pick (its own header's contract,
    // "it reports upward exactly twice"), for a day this mode is the only way to reach.
    const onPick = jest.fn();
    const onClose = jest.fn();
    const tree = await mount(Sheet, {
      anyPastDay: true,
      views: ['date'],
      picked: { kind: 'day', date: TODAY },
      onPick,
      onClose,
    });

    tap(tree, dayId('2026-11-06'));

    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith({ kind: 'day', date: '2026-11-06' });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('CalendarSheet: a single offered view hides the tab strip (067 T024, research.md R5)', () => {
  /** Every TouchableOpacity whose testID marks it as one of the view switch's own tabs. */
  const tabIds = (tree) =>
    tree.root
      .findAllByType(TouchableOpacity)
      .map((node) => node.props.testID)
      .filter((id) => typeof id === 'string' && id.startsWith('calendar-view-'));

  it('draws no tab at all with one view offered, and keeps the month and year names', async () => {
    const tree = await mount(Sheet, { views: ['date'] });

    expect(tabIds(tree)).toHaveLength(0);
    expect(exists(tree, 'calendar-view-date')).toBe(false);

    // The headers the switch sits above are a separate row and stay -- scenario 1's own month
    // and year, read the same way the opening tests at the top of this file do.
    expect(textOf(tree, 'calendar-month-header')).toContain('November');
    expect(textOf(tree, 'calendar-year-header')).toContain('2026');
  });
});

// ---------------------------------------------------------------------------
// 067 T025, FR-008 -- the time stepper beneath Date view's own grid. Unlike `anyPastDay` and the
// tab-strip rule above (067 T024's own RED tests), nothing elsewhere pins this control's shape,
// so these tests are this task's own: they exist to prove the stepper reports through
// `onTimeChange` alone (never `onPick`), wraps the way `utils/timeOfDay.js`'s own unit tests
// already prove its arithmetic does, is drawn Date view only, and is absent by construction for
// every one of this file's other tests above, none of which passes `time` or `onTimeChange`.
// ---------------------------------------------------------------------------

describe('CalendarSheet time stepper (067 T025, FR-008)', () => {
  // The stepper's own outer `View` carries the testID, not a `TouchableOpacity` -- `exists`
  // above is `control`-based and only ever finds a touchable, so presence here is read the same
  // way the file's own ageForm tests read a non-touchable node (`anyNode`/`hasNode`, further
  // down this file).
  const hasStepper = (tree) => anyNode(tree, 'calendar-time-stepper') !== undefined;

  it('draws nothing when neither time nor onTimeChange is given -- every test above this one', async () => {
    const tree = await mount(Sheet, {});
    expect(hasStepper(tree)).toBe(false);
  });

  it('draws nothing with only one of the two -- a malformed pair is read as neither', async () => {
    const onlyTime = await mount(Sheet, { time: { hour: 15, minute: 40 } });
    expect(hasStepper(onlyTime)).toBe(false);

    const onlyCallback = await mount(Sheet, { onTimeChange: jest.fn() });
    expect(hasStepper(onlyCallback)).toBe(false);
  });

  it('is not drawn on Month or Year view, only Date -- a time of day belongs to a single day', async () => {
    const onTimeChange = jest.fn();
    const tree = await mount(Sheet, { time: { hour: 15, minute: 40 }, onTimeChange });

    expect(hasStepper(tree)).toBe(true);
    tap(tree, 'calendar-view-month');
    expect(hasStepper(tree)).toBe(false);
    tap(tree, 'calendar-view-year');
    expect(hasStepper(tree)).toBe(false);
  });

  it('shows the given time in 12-hour form, and steps the hour, wrapping the day', async () => {
    const onTimeChange = jest.fn();
    const tree = await mount(Sheet, { time: { hour: 23, minute: 40 }, onTimeChange });

    expect(textOf(tree, 'calendar-time-stepper')).toContain('11');
    expect(textOf(tree, 'calendar-time-stepper')).toContain('40');
    expect(textOf(tree, 'calendar-time-stepper')).toContain('PM');

    tap(tree, 'calendar-time-hour-up');
    expect(onTimeChange).toHaveBeenCalledWith({ hour: 0, minute: 40 });
  });

  it('steps the minute by five, carrying into the next hour', async () => {
    const onTimeChange = jest.fn();
    const tree = await mount(Sheet, { time: { hour: 10, minute: 58 }, onTimeChange });

    tap(tree, 'calendar-time-minute-up');
    expect(onTimeChange).toHaveBeenCalledWith({ hour: 11, minute: 3 });

    onTimeChange.mockClear();
    tap(tree, 'calendar-time-minute-down');
    expect(onTimeChange).toHaveBeenCalledWith({ hour: 10, minute: 53 });
  });

  it('flips AM and PM without moving the minute, and never calls onPick or onClose', async () => {
    const onTimeChange = jest.fn();
    const onPick = jest.fn();
    const onClose = jest.fn();
    const tree = await mount(Sheet, {
      time: { hour: 9, minute: 15 }, onTimeChange, onPick, onClose,
    });

    tap(tree, 'calendar-time-ampm');
    expect(onTimeChange).toHaveBeenCalledWith({ hour: 21, minute: 15 });
    expect(onPick).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

/**
 * 067 T033 (round-2 review fix): a caller-supplied footer, pinned below the scrolling body and
 * drawn *inside* this component's own `Modal` -- `CaptureScreen`'s own Done for its `anyPastDay`
 * full screen has nowhere else to be reachable from on a real device, because this sheet wraps
 * itself in a real native `Modal` unconditionally (its own header: that Modal presents in its own
 * native layer outside the normal view hierarchy, so a caller's sibling `View`, however styled,
 * cannot be reached). See `dateFooter`'s own comment in `CalendarSheetBody.js`.
 */
describe('CalendarSheet dateFooter (067 T033)', () => {
  const FOOTER_TEXT = 'Done choosing the date and time';
  const footer = <Text testID="date-footer-mock">{FOOTER_TEXT}</Text>;

  it('draws nothing extra when absent, exactly as before this prop existed', async () => {
    const tree = await mount(Sheet, {});
    expect(anyNode(tree, 'date-footer-mock')).toBeUndefined();
  });

  it('draws the caller\'s footer on Date view, inside this component\'s own tree', async () => {
    const tree = await mount(Sheet, { dateFooter: footer });

    const node = anyNode(tree, 'date-footer-mock');
    expect(node).toBeDefined();
    expect(node.props.children).toBe(FOOTER_TEXT);
  });

  it('is not drawn on Month or Year view -- it is the Date full screen\'s own control', async () => {
    const tree = await mount(Sheet, { dateFooter: footer });

    expect(anyNode(tree, 'date-footer-mock')).toBeDefined();
    tap(tree, 'calendar-view-month');
    expect(anyNode(tree, 'date-footer-mock')).toBeUndefined();
    tap(tree, 'calendar-view-year');
    expect(anyNode(tree, 'date-footer-mock')).toBeUndefined();
  });
});

describe('CalendarSheet colours and allowAll (102 T017, FR-008)', () => {
  const JOURNAL_COLOURS = {
    sheet: '#111111', text: '#222222', quiet: '#333333', line: '#444444',
    soft: '#555555', accent: '#666666', onAccent: '#777777',
  };
  const flat = (style) => StyleSheet.flatten(style) || {};

  it('without the props it offers three views and the parchment colours', async () => {
    const tree = await mount(Sheet);
    expect(exists(tree, 'calendar-view-all')).toBe(false);
    expect(exists(tree, 'calendar-view-year')).toBe(true);
    expect(flat(anyNode(tree, 'calendar-sheet').props.style).backgroundColor).toBe(COLOURS.paper);
  });

  it('with colours the sheet, text and borders are the Journal\'s, and the chosen item takes the accent', async () => {
    const tree = await mount(Sheet, { colours: JOURNAL_COLOURS });
    expect(flat(anyNode(tree, 'calendar-sheet').props.style).backgroundColor).toBe('#111111');
    expect(styleOf(tree, 'calendar-view-date').backgroundColor).toBe('#555555');
    expect(styleOf(tree, 'calendar-view-date').borderColor).toBe('#666666');
    expect(styleOf(tree, 'calendar-view-month').borderColor).not.toBe('#666666');
    expect(styleOf(tree, dayId('2026-11-05')).backgroundColor).toBe('#666666');
    expect(styleOf(tree, dayId(TODAY)).borderColor).toBe('#666666');
    expect(StyleSheet.flatten(textStyleIn(control(tree, dayId('2026-11-05')))).color).toBe('#777777');
    expect(StyleSheet.flatten(textStyleIn(control(tree, dayId('2026-11-12')))).color).toBe('#222222');
    expect(StyleSheet.flatten(textStyleIn(control(tree, dayId('2026-11-06')))).color).toBe('#333333');
  });

  it('allowAll adds a fourth view, All time, after Year', async () => {
    const tree = await mount(Sheet, { allowAll: true });
    expect(['date', 'month', 'year', 'all'].map((v) => exists(tree, `calendar-view-${v}`)))
      .toEqual([true, true, true, true]);
    expect(textOf(tree, 'calendar-view-all')).toBe('All time');
  });

  it('choosing All time picks {kind:\'all\'} and nothing else, leaving the view where it was', async () => {
    const onPick = jest.fn();
    const onClose = jest.fn();
    const tree = await mount(Sheet, { allowAll: true, onPick, onClose });
    tap(tree, 'calendar-view-all');
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith({ kind: 'all' });
    expect(onClose).not.toHaveBeenCalled(); // the screen closes it on the pick, as for any pick
    expect(styleOf(tree, 'calendar-view-date').borderColor).toBe(COLOURS.picked);
  });
});

describe('CalendarSheet in the real White and Dark Journal colours (102 T017 fix round 1)', () => {
  const { screenStyleColours } = require('../../../theme/screenStyleColours');
  const { contrastRatio } = require('../../../theme/journalLook');

  for (const look of ['white', 'dark']) {
    for (const cover of ['#5a3a26', '#0066ad']) {
      it(`${look} / ${cover}: sheet, text and accent roles are drawn, and faded text reads (>= 4.5:1)`, async () => {
        const c = screenStyleColours(look, cover).calendar;
        const tree = await mount(Sheet, { colours: c });
        expect(StyleSheet.flatten(anyNode(tree, 'calendar-sheet').props.style).backgroundColor).toBe(c.sheet);
        expect(StyleSheet.flatten(textStyleIn(control(tree, dayId('2026-11-12')))).color).toBe(c.text);
        expect(styleOf(tree, dayId('2026-11-05')).backgroundColor).toBe(c.accent);
        expect(StyleSheet.flatten(textStyleIn(control(tree, dayId('2026-11-05')))).color).toBe(c.onAccent);
        expect(styleOf(tree, dayId(TODAY)).borderColor).toBe(c.accent);
        const fadedText = StyleSheet.flatten(textStyleIn(control(tree, dayId('2026-11-06')))).color;
        expect(contrastRatio(fadedText, c.sheet)).toBeGreaterThanOrEqual(4.5);
        // An empty month tile: its fill and its text.
        await act(async () => { control(tree, 'calendar-view-month').props.onPress(); });
        const empty = control(tree, monthTileId(2026, 3));
        const fill = StyleSheet.flatten(empty.props.style).backgroundColor;
        const text = StyleSheet.flatten(textStyleIn(empty)).color;
        expect(contrastRatio(text, fill)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
