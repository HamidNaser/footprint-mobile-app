/**
 * 036 T018 -- `sy/SameYearHeader.js`: the top of Same year's open year page (FR-008, FR-024,
 * SC-003).
 *
 * What is pinned here, and why each one is a test rather than a reading of the component:
 *   - **‹ Years** is a control of its own, says the word "Years", and reports its tap once --
 *     the way back to the list of years (FR-008). It answers to a different icon name from the
 *     year arrows beside it, the same discipline `YearHeader.js` already keeps ("two controls
 *     answering to the same icon name is how a test, or a screen reader, presses the wrong one
 *     and reports success");
 *   - ‹ › move to the **previous/next year a shown person has something in**, never merely
 *     `year - 1`/`year + 1`, and are **disabled at the ends** -- visually (a dimmer glyph),
 *     functionally (`disabled`, and `accessibilityState` for a screen reader) and in behaviour
 *     (pressing one anyway fires no callback and does not throw) (FR-024);
 *   - the ends are `sameYearModel`'s own {@link previousYearWithSomething} /
 *     {@link nextYearWithSomething}, which is what `useSameYearPlace.stepYear` steps by -- so an
 *     arrow is enabled exactly when stepping would land somewhere. Asserted against those
 *     functions' real answers rather than against a second, hand-written copy of the rule, which
 *     is also what pins the one place they differ from Generations' `neighboursOf`: **the open
 *     year need not itself be listed** (FR-007 leaves a year open when the choice of people
 *     changes under it, and FR-024's arrows must still work from there);
 *   - the **year itself is the calendar's button** (FR-008, FR-021's "Tapping the year MUST open
 *     the Journal's calendar sheet"), and with nothing listening it is not tappable at all --
 *     `YearHeader.js`'s own "nothing listening -> nothing tappable" convention;
 *   - the year is drawn exactly once, and a header with no year to head says no year at all
 *     rather than the word "null", while still offering the way back.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';

import SameYearHeader from '../SameYearHeader';
import { nextYearWithSomething, previousYearWithSomething } from '../sameYearModel';
import { TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT } from '../../timelineWording';

const render = (props) => {
  let tree;
  act(() => {
    tree = create(<SameYearHeader {...props} />);
  });
  return tree;
};

/** Every non-blank word a `Text` draws -- `@expo/vector-icons` draws its glyph as an empty
 * `Text` under jest, so blanks are left out rather than reported as unreadable labels (the same
 * caveat `YearHeader.test.js` documents). */
const textsIn = (node) =>
  node.findAllByType(Text).flatMap((t) => {
    const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
    return children.filter((c) => typeof c === 'string' && c.trim() !== '');
  });

const iconNames = (tree) =>
  tree.root.findAll((n) => typeof n.props?.name === 'string').map((n) => n.props.name);

const byTestID = (tree, testID) => tree.root.findAll((n) => n.props.testID === testID)[0];

/** The colour the arrow's own glyph is drawn in -- what "visually disabled" means here. */
const glyphColor = (node) =>
  node.findAll((n) => typeof n.props?.name === 'string')[0]?.props?.color;

/** `listedYears`' own answer for the three shown people of the examples: Nadia's, Sami's and
 * Yusuf's years together, newest first, with real gaps between them. */
const YEARS = [2022, 2019, 2015, 1998, 1963];

describe('‹ Years, the way back to the list of years (FR-008)', () => {
  it('is a control of its own that says the word "Years"', () => {
    const tree = render({ year: 2019, years: YEARS });

    const back = byTestID(tree, 'same-year-header-back');
    expect(back).toBeTruthy();
    expect(back.props.accessibilityRole).toBe('button');
    expect(textsIn(tree.root)).toContain(TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT);
    expect(TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT).toBe('Years');
  });

  it('reports its tap, once', () => {
    const onBackToYears = jest.fn();
    const tree = render({ year: 2019, years: YEARS, onBackToYears });

    act(() => {
      byTestID(tree, 'same-year-header-back').props.onPress();
    });

    expect(onBackToYears).toHaveBeenCalledTimes(1);
  });

  it('does not throw with nothing listening', () => {
    const tree = render({ year: 2019, years: YEARS });

    expect(() => {
      act(() => {
        byTestID(tree, 'same-year-header-back').props.onPress();
      });
    }).not.toThrow();
  });

  it('answers to a different icon name from the year arrows', () => {
    const tree = render({ year: 2019, years: YEARS });

    const back = byTestID(tree, 'same-year-header-back');
    const previous = byTestID(tree, 'same-year-header-previous');
    const backIcon = back.findAll((n) => typeof n.props?.name === 'string')[0].props.name;
    const previousIcon = previous.findAll((n) => typeof n.props?.name === 'string')[0].props.name;

    expect(backIcon).not.toBe(previousIcon);
    expect(iconNames(tree)).toContain(backIcon);
  });
});

describe('‹ › over the years a shown person has something in (FR-024)', () => {
  it('both arrows are live in the middle of the list', () => {
    const tree = render({ year: 2015, years: YEARS });

    const previous = byTestID(tree, 'same-year-header-previous');
    const next = byTestID(tree, 'same-year-header-next');
    expect(previous.props.disabled).toBe(false);
    expect(previous.props.accessibilityState).toEqual({ disabled: false });
    expect(next.props.disabled).toBe(false);
    expect(next.props.accessibilityState).toEqual({ disabled: false });
  });

  it('steps over the gaps, never merely year - 1 or year + 1', () => {
    const onPreviousYear = jest.fn();
    const onNextYear = jest.fn();
    const tree = render({ year: 2015, years: YEARS, onPreviousYear, onNextYear });

    act(() => {
      byTestID(tree, 'same-year-header-previous').props.onPress();
    });
    act(() => {
      byTestID(tree, 'same-year-header-next').props.onPress();
    });

    // The model's own answers, not a second copy of the rule -- these are the very functions
    // `useSameYearPlace.stepYear` steps by.
    expect(previousYearWithSomething(YEARS, 2015)).toBe(1998);
    expect(nextYearWithSomething(YEARS, 2015)).toBe(2019);
    expect(onPreviousYear).toHaveBeenCalledWith(1998);
    expect(onNextYear).toHaveBeenCalledWith(2019);
  });

  it('disables ‹ at the earliest year with something', () => {
    const tree = render({ year: 1963, years: YEARS });

    expect(previousYearWithSomething(YEARS, 1963)).toBeNull();
    const previous = byTestID(tree, 'same-year-header-previous');
    expect(previous.props.disabled).toBe(true);
    expect(previous.props.accessibilityState).toEqual({ disabled: true });
    expect(byTestID(tree, 'same-year-header-next').props.disabled).toBe(false);
  });

  it('disables › at the latest year with something', () => {
    const tree = render({ year: 2022, years: YEARS });

    expect(nextYearWithSomething(YEARS, 2022)).toBeNull();
    const next = byTestID(tree, 'same-year-header-next');
    expect(next.props.disabled).toBe(true);
    expect(next.props.accessibilityState).toEqual({ disabled: true });
    expect(byTestID(tree, 'same-year-header-previous').props.disabled).toBe(false);
  });

  it('disables both when the open year is the only year with anything', () => {
    const tree = render({ year: 2019, years: [2019] });

    expect(byTestID(tree, 'same-year-header-previous').props.disabled).toBe(true);
    expect(byTestID(tree, 'same-year-header-next').props.disabled).toBe(true);
  });

  it('disables both when no shown person has anything at all', () => {
    const tree = render({ year: 2019, years: [] });

    expect(byTestID(tree, 'same-year-header-previous').props.disabled).toBe(true);
    expect(byTestID(tree, 'same-year-header-next').props.disabled).toBe(true);
  });

  it('a disabled arrow pressed anyway fires nothing and does not throw', () => {
    const onPreviousYear = jest.fn();
    const onNextYear = jest.fn();
    const tree = render({ year: 1963, years: YEARS, onPreviousYear, onNextYear });

    expect(() => {
      act(() => {
        byTestID(tree, 'same-year-header-previous').props.onPress();
      });
    }).not.toThrow();
    expect(onPreviousYear).not.toHaveBeenCalled();
    expect(onNextYear).not.toHaveBeenCalled();
  });

  it('draws a disabled arrow differently from a live one', () => {
    const atTheEnd = render({ year: 1963, years: YEARS });
    const inTheMiddle = render({ year: 2015, years: YEARS });

    const dim = glyphColor(byTestID(atTheEnd, 'same-year-header-previous'));
    const live = glyphColor(byTestID(inTheMiddle, 'same-year-header-previous'));
    expect(dim).toBeTruthy();
    expect(live).toBeTruthy();
    expect(dim).not.toBe(live);
  });

  it('still steps from an open year that is not itself listed (FR-007, FR-024)', () => {
    // The choice of people changed under an open year, so 2019 is nobody's listed year any
    // more -- and the arrows must still work from there. Generations' own `neighboursOf`
    // disables both in this case; Same year's rule is deliberately the other one.
    const years = [2022, 2015];
    const onPreviousYear = jest.fn();
    const onNextYear = jest.fn();
    const tree = render({ year: 2019, years, onPreviousYear, onNextYear });

    expect(byTestID(tree, 'same-year-header-previous').props.disabled).toBe(false);
    expect(byTestID(tree, 'same-year-header-next').props.disabled).toBe(false);

    act(() => {
      byTestID(tree, 'same-year-header-previous').props.onPress();
    });
    act(() => {
      byTestID(tree, 'same-year-header-next').props.onPress();
    });

    expect(onPreviousYear).toHaveBeenCalledWith(2015);
    expect(onNextYear).toHaveBeenCalledWith(2022);
  });
});

describe('the year, and the calendar it opens (FR-008, FR-021)', () => {
  it('shows the open year exactly once', () => {
    const tree = render({ year: 2019, years: YEARS });

    expect(textsIn(tree.root).filter((w) => w === '2019')).toHaveLength(1);
  });

  it('makes the year a button that opens the calendar', () => {
    const onOpenCalendar = jest.fn();
    const tree = render({ year: 2019, years: YEARS, onOpenCalendar });

    const control = byTestID(tree, 'same-year-header-year');
    expect(control.props.accessibilityRole).toBe('button');
    expect(control.props.onPress).toBeInstanceOf(Function);

    act(() => {
      control.props.onPress();
    });

    expect(onOpenCalendar).toHaveBeenCalledTimes(1);
    expect(onOpenCalendar).toHaveBeenCalledWith(2019);
  });

  it('is not tappable at all when nothing is listening', () => {
    const tree = render({ year: 2019, years: YEARS });

    const control = byTestID(tree, 'same-year-header-year');
    expect(control.type).not.toBe(TouchableOpacity);
    expect(control.props.onPress).toBeUndefined();
  });

  it('does not open the calendar on a header with no year to open it for', () => {
    const onOpenCalendar = jest.fn();
    const tree = render({ year: null, years: YEARS, onOpenCalendar });

    const control = byTestID(tree, 'same-year-header-year');
    expect(control.type).not.toBe(TouchableOpacity);
    expect(onOpenCalendar).not.toHaveBeenCalled();
  });
});

describe('041 T003: the heading and the line of years come from the caller', () => {
  it('draws the caller\'s own heading instead of the raw year', () => {
    const tree = render({ year: 30, years: [30], heading: 'Age 30' });

    expect(textsIn(tree.root)).toContain('Age 30');
    expect(textsIn(tree.root)).not.toContain('30');
  });

  it('falls back to the plain year when no heading is given, unchanged from before', () => {
    const tree = render({ year: 2019, years: YEARS });

    expect(textsIn(tree.root)).toContain('2019');
  });

  it('still opens the calendar with the numeric year, whatever the heading says', () => {
    const onOpenCalendar = jest.fn();
    const tree = render({ year: 2019, years: YEARS, heading: 'Age 30', onOpenCalendar });

    act(() => {
      byTestID(tree, 'same-year-header-year').props.onPress();
    });

    expect(onOpenCalendar).toHaveBeenCalledWith(2019);
  });

  it('draws no line of years when none is given -- Same year\'s own case', () => {
    const tree = render({ year: 2019, years: YEARS });

    expect(() => byTestID(tree, 'same-year-header-years-line')).not.toThrow();
    expect(byTestID(tree, 'same-year-header-years-line')).toBeUndefined();
  });

  it('draws the caller\'s own line of years when given, per person, under the heading', () => {
    // The capability this task adds: each shown person's own year, not one shared one -- Same
    // age's own caller, next, hands this three different years for three different people.
    const tree = render({
      year: 30,
      years: [30],
      heading: 'Age 30',
      yearsLine: 'You · 2022  Sami · 1993  Yusuf · 1966',
    });

    const line = byTestID(tree, 'same-year-header-years-line');
    expect(line).toBeDefined();
    expect(textsIn(tree.root)).toContain('You · 2022  Sami · 1993  Yusuf · 1966');
  });
});

describe('a header with no year to head', () => {
  it('names no year, keeps the way back, and offers no step', () => {
    const onBackToYears = jest.fn();
    const onPreviousYear = jest.fn();
    const tree = render({ year: null, years: YEARS, onBackToYears, onPreviousYear });

    // Nothing numeric where the year would go -- never the word "null".
    const words = textsIn(tree.root);
    expect(words).toContain(TIMELINE_SAME_YEAR_BACK_TO_YEARS_TEXT);
    expect(words.some((w) => /\d/.test(w))).toBe(false);

    expect(byTestID(tree, 'same-year-header-previous').props.disabled).toBe(true);
    expect(byTestID(tree, 'same-year-header-next').props.disabled).toBe(true);

    act(() => {
      byTestID(tree, 'same-year-header-back').props.onPress();
    });
    expect(onBackToYears).toHaveBeenCalledTimes(1);
    expect(onPreviousYear).not.toHaveBeenCalled();
  });
});
