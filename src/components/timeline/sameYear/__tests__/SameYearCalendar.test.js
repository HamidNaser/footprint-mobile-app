/**
 * 036 T021 -- `sy/SameYearCalendar.js`: the Journal's own calendar sheet, borrowed by Same year
 * through T020's four optional props (FR-021, FR-022, FR-027; prototype states `calendar-month`
 * and `calendar-year`).
 *
 * What this file pins, and why each is a test rather than a reading of the component:
 *
 *   - **Month and Year only, opening on Month of the open year.** FR-021 says "Month and Year
 *     views" and the prototype's `calendar-month` is what a tapped year shows; a sheet that
 *     opened on Year view would make the twelve months of the year somebody is already reading
 *     cost an extra tap, which is what SC-003 measures.
 *   - **Whose calendar it is, said on the sheet.** The shown people's names (prototype:
 *     "You · Sami · Yusuf"). A calendar narrowed to two people that says nothing about it reads
 *     as "these people recorded almost nothing" -- the same reason 019 gave the sheet its `note`.
 *   - **The counts are the model's, and the fading is the model's.** This component computes
 *     neither: it hands `sameYearModel.calendarCounts` and `calendarPeriodOpen` to the sheet.
 *     The cases themselves are pinned in `sameYearModel.calendar.test.js`; what is pinned here is
 *     that a person actually sees them -- a faded month that cannot be tapped, an unknown month
 *     that can be tapped and shows no number.
 *   - **"The whole of <year>" is the year on screen's**, not the open year's: it moves with the
 *     arrows, and it is absent for a year with nothing in it (FR-022).
 *   - **Picking a month of another year opens that year and then that month** -- one call to
 *     T007's `openYear(year, { month })`, which is the single route every year change takes.
 *   - ⚠ **A pick does not close the sheet.** `CalendarSheetBody`'s own contract: "a pick calls
 *     `onPick` and nothing else", and the screen stops rendering it. Pinned here so that T022's
 *     wiring cannot double-close, and so the two halves cannot drift.
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import SameYearCalendar from '../SameYearCalendar';
import { SameYearStatus } from '../sameYearModel';
import { CALENDAR_SHEET_COLOURS } from '../../../journal/CalendarSheet';
import { monthKey } from '../../../../utils/calendarModel';
import { timelineWholeOfYearText } from '../../timelineWording';

// ---------------------------------------------------------------------------------------------
// Fixtures -- the spec's own family, and the prototype's own 2019.
// ---------------------------------------------------------------------------------------------

const NADIA = { personId: 'p-nadia', name: 'Nadia', isSelf: true, birthYear: 2010 };
const SAMI = { personId: 'p-sami', name: 'Sami', birthYear: 1980 };
const YUSUF = { personId: 'p-yusuf', name: 'Yusuf', birthYear: 1940 };

const SHOWN = [
  { column: 0, person: NADIA },
  { column: 1, person: SAMI },
  { column: 2, person: YUSUF },
];

const monthCounts = (byMonth) => {
  const counts = new Array(12).fill(0);
  Object.entries(byMonth).forEach(([month, count]) => {
    counts[Number(month) - 1] = count;
  });
  return counts;
};

const ready = (years) => ({ status: SameYearStatus.READY, overview: { years } });

/** Everybody's overview with `035` deployed: the prototype's own 2019, where January, March,
 * June, August, October and December have something and the rest have nothing. */
const WITH_MONTH_COUNTS = {
  0: ready([
    { year: 2019, momentCount: 6, monthCounts: monthCounts({ 1: 3, 3: 3 }) },
    { year: 2015, momentCount: 2, monthCounts: monthCounts({ 4: 2 }) },
  ]),
  1: ready([{ year: 2019, momentCount: 5, monthCounts: monthCounts({ 6: 3, 8: 2 }) }]),
  2: ready([{ year: 2019, momentCount: 6, monthCounts: monthCounts({ 10: 4, 12: 2 }) }]),
};

/** The same family against today's server, which sends no `monthCounts` at all (035 unshipped). */
const WITHOUT_MONTH_COUNTS = {
  0: ready([{ year: 2019, momentCount: 6 }, { year: 2015, momentCount: 2 }]),
  1: ready([{ year: 2019, momentCount: 5 }]),
  2: ready([{ year: 2019, momentCount: 6 }]),
};

const TODAY = '2026-11-18';

// ---------------------------------------------------------------------------------------------
// Harness -- the same shape as `CalendarSheet.test.js`'s, for the same reasons.
// ---------------------------------------------------------------------------------------------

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
});

/** Awaited, because `@expo/vector-icons` resolves its font asynchronously and sets state when it
 * does -- outside `act` that lands as a warning in this suite's output. */
const mount = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <SameYearCalendar
        visible
        shown={SHOWN}
        overviewByColumn={WITH_MONTH_COUNTS}
        byColumn={{}}
        year={2019}
        month={null}
        today={TODAY}
        onOpenYear={props.onOpenYear || jest.fn()}
        onSeeWholeYear={props.onSeeWholeYear || jest.fn()}
        onClose={props.onClose || jest.fn()}
        {...props}
      />,
    );
  });
  trees.push(tree);
  return tree;
};

const control = (tree, testID) =>
  tree.root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID);

const anyNode = (tree, testID) => tree.root.findAll((node) => node.props?.testID === testID)[0];

const exists = (tree, testID) => control(tree, testID) !== undefined;

const tap = (tree, testID) => {
  const node = control(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  if (node.props.disabled) throw new Error(`"${testID}" is disabled and cannot be tapped`);
  act(() => node.props.onPress());
};

const tapAnyway = (tree, testID) => {
  const node = control(tree, testID);
  if (!node) throw new Error(`no control with testID "${testID}"`);
  act(() => node.props.onPress && node.props.onPress());
};

const textsIn = (node) =>
  node
    .findAllByType(Text)
    .map((element) =>
      (Array.isArray(element.props.children)
        ? element.props.children
          .filter((child) => typeof child === 'string' || typeof child === 'number')
          .join('')
        : element.props.children))
    .filter((value) => typeof value === 'string' || typeof value === 'number')
    .map(String);

const textOf = (tree, testID) => textsIn(anyNode(tree, testID)).join(' ');

const monthTileId = (year, month) => `calendar-month-tile-${monthKey(year, month)}`;
const yearTileId = (year) => `calendar-year-tile-${year}`;

/** What a month tile shows: its three letters, and its count where it has one. */
const monthTileTexts = (tree, year, month) => textsIn(control(tree, monthTileId(year, month)));

const isFaded = (tree, testID) => {
  const tile = control(tree, testID);
  const textStyle = StyleSheet.flatten(tile.findAllByType(Text)[0].props.style);
  return tile.props.disabled === true && textStyle.color === CALENDAR_SHEET_COLOURS.faded;
};

// ---------------------------------------------------------------------------------------------

describe('which views, and where it opens (FR-021)', () => {
  it('offers Month and Year and no Date view', async () => {
    const tree = await mount();

    expect(exists(tree, 'calendar-view-month')).toBe(true);
    expect(exists(tree, 'calendar-view-year')).toBe(true);
    expect(exists(tree, 'calendar-view-date')).toBe(false);
  });

  it('opens on the Month view of the open year', async () => {
    const tree = await mount();

    expect(exists(tree, monthTileId(2019, 6))).toBe(true);
    expect(exists(tree, yearTileId(2019))).toBe(false);
    expect(textOf(tree, 'calendar-year-header')).toContain('2019');
  });

  it('opens on the Month view of the open year with a month already picked, and marks it', async () => {
    const tree = await mount({ month: 6 });

    const june = control(tree, monthTileId(2019, 6));
    expect(june.props.accessibilityState.selected).toBe(true);
    expect(control(tree, monthTileId(2019, 8)).props.accessibilityState.selected).toBe(false);
  });

  it('marks the open year on the Year view', async () => {
    const tree = await mount();
    tap(tree, 'calendar-view-year');

    expect(control(tree, yearTileId(2019)).props.accessibilityState.selected).toBe(true);
  });

  it('draws nothing at all without a year to open on', async () => {
    const tree = await mount({ year: null });
    expect(tree.toJSON()).toBeNull();
  });

  it('draws nothing at all while it is not visible', async () => {
    const tree = await mount({ visible: false });
    expect(tree.toJSON()).toBeNull();
  });
});

describe('whose calendar it is (the sheet\'s note)', () => {
  it('names the shown people, the reader as "You"', async () => {
    const tree = await mount();
    expect(textOf(tree, 'calendar-sheet-note')).toBe('You · Sami · Yusuf');
  });

  it('names only the people who are shown', async () => {
    const tree = await mount({ shown: [{ column: 1, person: SAMI }, { column: 2, person: YUSUF }] });
    expect(textOf(tree, 'calendar-sheet-note')).toBe('Sami · Yusuf');
  });

  it('says nothing rather than drawing a blank line when there is nobody to name', async () => {
    const tree = await mount({ shown: [] });
    expect(anyNode(tree, 'calendar-sheet-note')).toBeUndefined();
  });
});

describe('counts and fading (FR-021, FR-027)', () => {
  it('shows each month\'s memories summed over the shown people', async () => {
    const tree = await mount();

    expect(monthTileTexts(tree, 2019, 1)).toEqual(['Jan', '3']);
    expect(monthTileTexts(tree, 2019, 6)).toEqual(['Jun', '3']);
    expect(monthTileTexts(tree, 2019, 10)).toEqual(['Oct', '4']);
  });

  it('fades a month nobody has anything in, and refuses its tap', async () => {
    const onOpenYear = jest.fn();
    const tree = await mount({ onOpenYear });

    expect(isFaded(tree, monthTileId(2019, 2))).toBe(true);
    expect(monthTileTexts(tree, 2019, 2)).toEqual(['Feb']);
    tapAnyway(tree, monthTileId(2019, 2));
    expect(onOpenYear).not.toHaveBeenCalled();
  });

  it('shows the year counts, and fades a year nobody has anything in', async () => {
    const tree = await mount();
    tap(tree, 'calendar-view-year');

    expect(textsIn(control(tree, yearTileId(2019)))).toEqual(['2019', '17']);
    expect(textsIn(control(tree, yearTileId(2015)))).toEqual(['2015', '2']);
    expect(isFaded(tree, yearTileId(2016))).toBe(true);
  });

  it('leaves an unknown month unfaded and countless while 035 has not shipped', async () => {
    const onOpenYear = jest.fn();
    const tree = await mount({ overviewByColumn: WITHOUT_MONTH_COUNTS, onOpenYear });

    // Every month of 2019 is unknown, not empty: the year holds memories and nothing says which
    // months they are in (`contracts/server-reads.md`).
    expect(isFaded(tree, monthTileId(2019, 2))).toBe(false);
    expect(monthTileTexts(tree, 2019, 2)).toEqual(['Feb']);
    tap(tree, monthTileId(2019, 2));
    expect(onOpenYear).toHaveBeenCalledWith(2019, { month: 2 });
  });

  it('fades nothing while one of the shown people is still loading', async () => {
    const tree = await mount({
      overviewByColumn: {
        ...WITH_MONTH_COUNTS,
        1: { status: SameYearStatus.LOADING, overview: null },
      },
    });

    expect(isFaded(tree, monthTileId(2019, 2))).toBe(false);
    tap(tree, 'calendar-view-year');
    expect(isFaded(tree, yearTileId(2016))).toBe(false);
  });
});

describe('"The whole of <year>" (FR-022)', () => {
  it('offers the year the Month view is showing', async () => {
    const tree = await mount();

    expect(exists(tree, 'same-year-calendar-whole-year')).toBe(true);
    expect(textOf(tree, 'calendar-month-footer')).toBe(timelineWholeOfYearText(2019));
    expect(timelineWholeOfYearText(2019)).toBe('The whole of 2019');
  });

  it('moves with the arrows, and is absent for a year with nothing in it', async () => {
    const tree = await mount();

    tap(tree, 'calendar-prev'); // Month view's arrows step the year: 2019 -> 2018
    expect(textOf(tree, 'calendar-year-header')).toContain('2018');
    expect(exists(tree, 'same-year-calendar-whole-year')).toBe(false);
    expect(anyNode(tree, 'calendar-month-footer')).toBeUndefined();
  });

  it('is not offered inside a drop-down list, which chooses nothing', async () => {
    const tree = await mount();
    // The year header is Month view's own list opener, and a list is a browsing device: it moves
    // the calendar rather than choosing, so the whole-year offer has no business inside one.
    tap(tree, 'calendar-year-header');
    expect(exists(tree, 'same-year-calendar-whole-year')).toBe(false);
  });

  it('restores the whole of the open year, rather than opening it again', async () => {
    const onOpenYear = jest.fn();
    const onSeeWholeYear = jest.fn();
    const tree = await mount({ month: 6, onOpenYear, onSeeWholeYear });

    tap(tree, 'same-year-calendar-whole-year');
    expect(onSeeWholeYear).toHaveBeenCalledTimes(1);
    expect(onOpenYear).not.toHaveBeenCalled();
  });

  it('opens another year whole', async () => {
    const onOpenYear = jest.fn();
    const onSeeWholeYear = jest.fn();
    const tree = await mount({ onOpenYear, onSeeWholeYear });

    tap(tree, 'calendar-year-header');
    tap(tree, yearTileId(2015)); // browse to 2015's months
    tap(tree, 'same-year-calendar-whole-year');

    expect(onOpenYear).toHaveBeenCalledWith(2015);
    expect(onSeeWholeYear).not.toHaveBeenCalled();
  });
});

describe('what a pick does (FR-022, FR-024)', () => {
  it('picks a month of the open year', async () => {
    const onOpenYear = jest.fn();
    const tree = await mount({ onOpenYear });

    tap(tree, monthTileId(2019, 6));
    expect(onOpenYear).toHaveBeenCalledWith(2019, { month: 6 });
  });

  it('opens another year and then that month, in one move', async () => {
    const onOpenYear = jest.fn();
    const tree = await mount({ onOpenYear });

    tap(tree, 'calendar-year-header');
    tap(tree, yearTileId(2015)); // browsing: nothing is reported
    expect(onOpenYear).not.toHaveBeenCalled();

    tap(tree, monthTileId(2015, 4));
    // One call, carrying both halves -- `openYear`'s own `{ month }` is FR-024's named exception
    // to "a different year opens on its whole year".
    expect(onOpenYear).toHaveBeenCalledTimes(1);
    expect(onOpenYear).toHaveBeenCalledWith(2015, { month: 4 });
  });

  it('opens a picked year whole from the Year view', async () => {
    const onOpenYear = jest.fn();
    const onSeeWholeYear = jest.fn();
    const tree = await mount({ onOpenYear, onSeeWholeYear });

    tap(tree, 'calendar-view-year');
    tap(tree, yearTileId(2015));
    expect(onOpenYear).toHaveBeenCalledWith(2015);

    tap(tree, yearTileId(2019)); // the open year itself: the whole of it, not a re-open
    expect(onSeeWholeYear).toHaveBeenCalledTimes(1);
  });

  it('reports nothing at all for pure browsing', async () => {
    const onOpenYear = jest.fn();
    const onSeeWholeYear = jest.fn();
    const onClose = jest.fn();
    const tree = await mount({ onOpenYear, onSeeWholeYear, onClose });

    tap(tree, 'calendar-view-year');
    tap(tree, 'calendar-next');
    tap(tree, 'calendar-view-month');
    tap(tree, 'calendar-prev');

    expect(onOpenYear).not.toHaveBeenCalled();
    expect(onSeeWholeYear).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not close itself on a pick -- the screen that opened it stops rendering it', async () => {
    const onClose = jest.fn();
    const onOpenYear = jest.fn();
    const tree = await mount({ onClose, onOpenYear });

    tap(tree, monthTileId(2019, 6));
    expect(onOpenYear).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes with nothing picked from the ✕', async () => {
    const onClose = jest.fn();
    const onOpenYear = jest.fn();
    const onSeeWholeYear = jest.fn();
    const tree = await mount({ onClose, onOpenYear, onSeeWholeYear });

    tap(tree, 'calendar-sheet-close');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenYear).not.toHaveBeenCalled();
    expect(onSeeWholeYear).not.toHaveBeenCalled();
  });

  it('survives having nothing listening', async () => {
    const tree = await mount({
      onOpenYear: undefined, onSeeWholeYear: undefined, onClose: undefined,
    });

    expect(() => tap(tree, monthTileId(2019, 6))).not.toThrow();
    expect(() => tapAnyway(tree, 'same-year-calendar-whole-year')).not.toThrow();
    expect(() => tap(tree, 'calendar-sheet-close')).not.toThrow();
  });
});
