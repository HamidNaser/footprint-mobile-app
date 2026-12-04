/**
 * 033 T007 -- the year page's own back-to-years control, previous/next arrows and header line
 * (FR-004, FR-005's arrows only -- "Jump to a year" itself is T024's `JumpToYear.js`).
 *
 * `YearHeader` draws:
 *   - the way back to the list of years;
 *   - previous/next arrows that move between `listedYears`, disabled at either end;
 *   - the open year, shown exactly once;
 *   - the header line (`timelineModel.yearHeaderLine`): name, age (omitted when the birth year
 *     is unknown or `year` is the birth year itself), and the relationship on a relative's
 *     Timeline (never on the viewer's own).
 *
 * "Jump to a year" (T024, `JumpToYear.js`) is not built here, and still is not -- only an
 * optional `onTapYear` hook on the year text, asserted below as present when wired (now by
 * `TimelineScreen.js`, to open `JumpToYear`'s sheet) and absent (no touchable at all) when it is
 * not, the same "nothing listening -> nothing tappable" convention `CalendarListHeading`'s month
 * heading already follows.
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';

import YearHeader from '../YearHeader';
import { yearHeaderLine } from '../timelineModel';

const render = (props) => {
  let tree;
  act(() => {
    tree = create(<YearHeader {...props} />);
  });
  return tree;
};

/** Every non-blank word a `Text` draws, flattened the way `CalendarListHeading.test.js` does --
 * `@expo/vector-icons` draws its glyph as an empty `Text` under jest, so blanks are left out
 * rather than reported as unreadable labels. */
const textsIn = (node) =>
  node.findAllByType(Text).flatMap((t) => {
    const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
    return children.filter((c) => typeof c === 'string' && c.trim() !== '');
  });

const iconNames = (tree) =>
  tree.root.findAll((n) => typeof n.props?.name === 'string').map((n) => n.props.name);

const findByTestID = (tree, testID) => tree.root.findAll((n) => n.props.testID === testID)[0];

const PERSON = { name: 'Lina', birthYear: 1990, isSelf: true };
const LISTED_YEARS = [1990, 1995, 2003, 2019, 2024];

describe('the way back to the years (FR-004)', () => {
  it('offers a back control, distinct from the previous/next arrows', () => {
    const tree = render({ person: PERSON, year: 2019, listedYears: LISTED_YEARS });

    const back = findByTestID(tree, 'year-header-back');
    expect(back).toBeTruthy();
    expect(back.props.accessibilityRole).toBe('button');
    // Named differently from the chevrons below it, the same discipline `JournalDateBar`'s own
    // comment calls for -- two controls answering to the same icon name is how a test presses
    // the wrong one and reports success.
    expect(iconNames(tree)).toContain('arrow-back');
  });

  it('reports a tap on the back control', () => {
    const onBack = jest.fn();
    const tree = render({ person: PERSON, year: 2019, listedYears: LISTED_YEARS, onBack });

    act(() => {
      findByTestID(tree, 'year-header-back').props.onPress();
    });

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('previous/next arrows, disabled at the ends of listedYears (FR-005)', () => {
  it('both arrows work in the middle of the range', () => {
    const tree = render({ person: PERSON, year: 2003, listedYears: LISTED_YEARS });

    const prev = findByTestID(tree, 'year-header-previous');
    const next = findByTestID(tree, 'year-header-next');
    expect(prev.props.accessibilityState).toEqual({ disabled: false });
    expect(next.props.accessibilityState).toEqual({ disabled: false });
  });

  it('disables previous at the earliest listed year', () => {
    const tree = render({ person: PERSON, year: 1990, listedYears: LISTED_YEARS });

    expect(findByTestID(tree, 'year-header-previous').props.accessibilityState).toEqual({ disabled: true });
    expect(findByTestID(tree, 'year-header-next').props.accessibilityState).toEqual({ disabled: false });
  });

  it('disables next at the latest listed year', () => {
    const tree = render({ person: PERSON, year: 2024, listedYears: LISTED_YEARS });

    expect(findByTestID(tree, 'year-header-next').props.accessibilityState).toEqual({ disabled: true });
    expect(findByTestID(tree, 'year-header-previous').props.accessibilityState).toEqual({ disabled: false });
  });

  it('disables both when the open year is not among the listed years', () => {
    // Nothing to step to in either direction from a year this list does not even have.
    const tree = render({ person: PERSON, year: 1977, listedYears: LISTED_YEARS });

    expect(findByTestID(tree, 'year-header-previous').props.accessibilityState).toEqual({ disabled: true });
    expect(findByTestID(tree, 'year-header-next').props.accessibilityState).toEqual({ disabled: true });
  });

  it('disables both for a single-year list', () => {
    const tree = render({ person: PERSON, year: 2019, listedYears: [2019] });

    expect(findByTestID(tree, 'year-header-previous').props.accessibilityState).toEqual({ disabled: true });
    expect(findByTestID(tree, 'year-header-next').props.accessibilityState).toEqual({ disabled: true });
  });

  it('steps to the next listed year, not merely year + 1', () => {
    // 2003 -> 2019 skips the unlisted years between them (FR-003: years with nothing in them are
    // never listed, so the arrow must not stop on one).
    const onNextYear = jest.fn();
    const tree = render({ person: PERSON, year: 2003, listedYears: LISTED_YEARS, onNextYear });

    act(() => {
      findByTestID(tree, 'year-header-next').props.onPress();
    });

    expect(onNextYear).toHaveBeenCalledWith(2019);
  });

  it('steps to the previous listed year', () => {
    const onPrevYear = jest.fn();
    const tree = render({ person: PERSON, year: 2019, listedYears: LISTED_YEARS, onPrevYear });

    act(() => {
      findByTestID(tree, 'year-header-previous').props.onPress();
    });

    expect(onPrevYear).toHaveBeenCalledWith(2003);
  });

  it('does nothing, and does not throw, when a disabled arrow is pressed anyway', () => {
    const onPrevYear = jest.fn();
    const onNextYear = jest.fn();
    const tree = render({
      person: PERSON,
      year: 1990,
      listedYears: LISTED_YEARS,
      onPrevYear,
      onNextYear,
    });

    expect(() => {
      act(() => {
        findByTestID(tree, 'year-header-previous').props.onPress();
      });
    }).not.toThrow();
    expect(onPrevYear).not.toHaveBeenCalled();
  });
});

describe('the year, shown once (FR-004)', () => {
  it('shows the open year exactly one time', () => {
    const tree = render({ person: PERSON, year: 2019, listedYears: LISTED_YEARS });

    expect(textsIn(tree.root).filter((w) => w === '2019')).toHaveLength(1);
  });
});

describe('the header line (FR-004), matching timelineModel.yearHeaderLine', () => {
  it('names and ages the viewer\'s own Timeline', () => {
    const person = { name: 'Lina', birthYear: 1990, isSelf: true };
    const tree = render({ person, year: 2019, listedYears: LISTED_YEARS });

    expect(textsIn(tree.root)).toContain(yearHeaderLine(person, 2019));
    expect(yearHeaderLine(person, 2019)).toBe('Lina · age 29');
  });

  it('omits the age in the birth year itself', () => {
    const person = { name: 'Lina', birthYear: 1990, isSelf: true };
    const tree = render({ person, year: 1990, listedYears: LISTED_YEARS });

    const line = yearHeaderLine(person, 1990);
    expect(line).toBe('Lina');
    expect(textsIn(tree.root)).toContain(line);
    expect(textsIn(tree.root).some((w) => /age/.test(w))).toBe(false);
  });

  it('omits the age when the birth year is unknown', () => {
    const person = { name: 'Lina', isSelf: true };
    const tree = render({ person, year: 2019, listedYears: LISTED_YEARS });

    const line = yearHeaderLine(person, 2019);
    expect(line).toBe('Lina');
    expect(textsIn(tree.root)).toContain(line);
  });

  it("shows the relationship on a relative's Timeline", () => {
    const person = { name: 'Omar', birthYear: 1962, relationship: 'Father', isSelf: false };
    const tree = render({ person, year: 2000, listedYears: LISTED_YEARS });

    const line = yearHeaderLine(person, 2000);
    expect(line).toBe('Omar · age 38 · Father');
    expect(textsIn(tree.root)).toContain(line);
  });

  it('never names a relationship on the viewer\'s own Timeline, even if one is given', () => {
    const person = { name: 'Lina', birthYear: 1990, relationship: 'You', isSelf: true };
    const tree = render({ person, year: 2019, listedYears: LISTED_YEARS });

    const line = yearHeaderLine(person, 2019);
    expect(line).toBe('Lina · age 29');
    expect(textsIn(tree.root)).toContain(line);
    expect(textsIn(tree.root).some((w) => w.includes('You'))).toBe(false);
  });

  it('draws no header line at all when there is no person to show', () => {
    const tree = render({ person: null, year: 2019, listedYears: LISTED_YEARS });

    expect(yearHeaderLine(null, 2019)).toBe('');
    // Just the year -- nothing alphabetic where the name would go. Asserted this way, rather
    // than as an exact list, because an unresolved icon glyph is itself a `Text` under jest and
    // whether it has resolved to its real, blank-looking character depends on which tests ran
    // before this one (the same caveat `CalendarListHeading.test.js` documents).
    const words = textsIn(tree.root);
    expect(words).toContain('2019');
    expect(words.some((w) => /[a-zA-Z]/.test(w))).toBe(false);
  });
});

describe('the "Jump to a year" hook point (wired by TimelineScreen.js, T024)', () => {
  it('makes the year tappable when onTapYear is wired', () => {
    const onTapYear = jest.fn();
    const tree = render({ person: PERSON, year: 2019, listedYears: LISTED_YEARS, onTapYear });

    const yearControl = findByTestID(tree, 'year-header-year');
    expect(yearControl.props.onPress).toBeInstanceOf(Function);

    act(() => {
      yearControl.props.onPress();
    });
    expect(onTapYear).toHaveBeenCalledWith(2019);
  });

  it('is not tappable at all when nothing is listening', () => {
    const tree = render({ person: PERSON, year: 2019, listedYears: LISTED_YEARS });

    // No TouchableOpacity standing in for a tap handler nobody will answer.
    const yearNode = findByTestID(tree, 'year-header-year');
    expect(yearNode.type).not.toBe(TouchableOpacity);
  });
});
