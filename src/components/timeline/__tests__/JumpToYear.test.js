/**
 * 033 T024 -- `JumpToYear.js` (FR-005: "Jump to a year" (grouped by decade) MUST move between
 * listed years).
 *
 * What is pinned down here:
 *   - years are grouped by decade, newest decade and newest year first, each with its own
 *     memory count -- `groupByDecade` (`timelineModel.js`, T003) is the one place that decides
 *     the order, asserted here by comparing against its own real output rather than a second,
 *     hand-written copy of the rule;
 *   - the open year is picked out among the tiles;
 *   - tapping a year tile calls `onSelectYear` with that year, and nothing else -- closing the
 *     sheet is the caller's job (`TimelineScreen.js`), not this component's;
 *   - every dismissal route -- the backdrop, the grab handle, and Android's hardware back button
 *     (`Modal`'s `onRequestClose`) -- calls `onDismiss` and never `onSelectYear`;
 *   - closed (`visible={false}`) means nothing of it exists, the same discipline
 *     `SaveAudienceSheet.js` (013 T028) already follows for a sheet in this app.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import JumpToYear from '../JumpToYear';
import { groupByDecade } from '../timelineModel';
import { TIMELINE_JUMP_TO_A_YEAR_TEXT } from '../timelineWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const YEARS = [
  { year: 2019, momentCount: 337 },
  { year: 2018, momentCount: 10 },
  { year: 2017, momentCount: 10 },
  { year: 2003, momentCount: 3 },
  { year: 1985, momentCount: 1 },
];

let trees = [];
let onSelectYear;
let onDismiss;

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JumpToYear
        visible
        years={YEARS}
        currentYear={2019}
        onSelectYear={onSelectYear}
        onDismiss={onDismiss}
        {...props}
      />,
    );
  });
  trees.push(tree);
  return tree;
};

const nodeAt = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];
const allAt = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID);
const has = (tree, testID) => allAt(tree, testID).length > 0;

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
};

const textIn = (node) => {
  const texts = [];
  node.findAll((n) => typeof n.type === 'string' || typeof n.type === 'function').forEach((n) => {
    const { children } = n.props ?? {};
    if (typeof children === 'string' || typeof children === 'number') texts.push(String(children));
    else if (Array.isArray(children)) {
      children.forEach((c) => {
        if (typeof c === 'string' || typeof c === 'number') texts.push(String(c));
      });
    }
  });
  return texts.join(' ');
};

beforeEach(() => {
  onSelectYear = jest.fn();
  onDismiss = jest.fn();
});

afterEach(() => {
  trees.forEach((tree) => act(() => tree.unmount()));
  trees = [];
});

describe('JumpToYear: closed means nothing of it exists', () => {
  it('renders nothing at all when visible is false', async () => {
    const tree = await render({ visible: false });

    expect(tree.toJSON()).toBeNull();
  });
});

describe('JumpToYear: grouped by decade, with counts (FR-005)', () => {
  it('shows the sheet title', async () => {
    const tree = await render();

    expect(textIn(tree.root)).toContain(TIMELINE_JUMP_TO_A_YEAR_TEXT);
  });

  it('buckets years into decades in exactly the order groupByDecade gives, newest first', async () => {
    const tree = await render();

    const expected = groupByDecade(YEARS);
    const decadeIds = tree.root
      .findAll((n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('jump-to-year-decade-'))
      .map((n) => n.props.testID)
      // Jest's test renderer walks both the composite `View` and its underlying host node, each
      // carrying the same `testID` -- deduplicated the same way `SaveAudienceSheet.test.js`'s own
      // `optionIds` already does for exactly this reason.
      .filter((id, index, all) => all.indexOf(id) === index);

    expect(decadeIds).toEqual(expected.map(({ decade }) => `jump-to-year-decade-${decade}`));
  });

  it('shows every listed year as its own tile, newest first within its decade', async () => {
    const tree = await render();

    const decade2010s = nodeAt(tree, 'jump-to-year-decade-2010');
    const yearOrder = decade2010s
      .findAll((n) => typeof n.props?.testID === 'string' && /^jump-to-year-\d+$/.test(n.props.testID))
      .map((n) => n.props.testID)
      .filter((id, index, all) => all.indexOf(id) === index);

    expect(yearOrder).toEqual(['jump-to-year-2019', 'jump-to-year-2018', 'jump-to-year-2017']);
  });

  it('prints each year\'s own count under it', async () => {
    const tree = await render();

    expect(textIn(nodeAt(tree, 'jump-to-year-2019'))).toContain('337');
    expect(textIn(nodeAt(tree, 'jump-to-year-2003'))).toContain('3');
    expect(textIn(nodeAt(tree, 'jump-to-year-1985'))).toContain('1');
  });

  it('omits the count, rather than showing 0 or undefined, for a row that carries none', async () => {
    const tree = await render({ years: [{ year: 2019 }] });

    expect(textIn(nodeAt(tree, 'jump-to-year-2019'))).not.toMatch(/undefined|NaN/);
    expect(pressable(tree, 'jump-to-year-2019').props.accessibilityLabel).toBe('2019');
  });

  it('picks out the open year among the tiles', async () => {
    const tree = await render({ currentYear: 2003 });

    expect(pressable(tree, 'jump-to-year-2003').props.accessibilityState).toEqual({ selected: true });
    expect(pressable(tree, 'jump-to-year-2019').props.accessibilityState).toEqual({ selected: false });
  });
});

describe('JumpToYear: picking a year (FR-005)', () => {
  it('calls onSelectYear with the tapped year, and does not itself call onDismiss', async () => {
    const tree = await render();

    await tap(tree, 'jump-to-year-2003');

    expect(onSelectYear).toHaveBeenCalledTimes(1);
    expect(onSelectYear).toHaveBeenCalledWith(2003);
    expect(onDismiss).not.toHaveBeenCalled();
  });
});

describe('JumpToYear: every dismissal route calls onDismiss, never onSelectYear', () => {
  it('reports the backdrop as a dismissal', async () => {
    const tree = await render();

    await tap(tree, 'jump-to-year-backdrop');

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onSelectYear).not.toHaveBeenCalled();
  });

  it('reports the grab handle as a dismissal', async () => {
    const tree = await render();

    await tap(tree, 'jump-to-year-handle');

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onSelectYear).not.toHaveBeenCalled();
  });

  it('reports the hardware back button as a dismissal', async () => {
    const tree = await render();

    const modal = nodeAt(tree, 'jump-to-year-modal');
    expect(typeof modal.props.onRequestClose).toBe('function');

    await act(async () => {
      modal.props.onRequestClose();
    });

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onSelectYear).not.toHaveBeenCalled();
  });
});

describe('JumpToYear: answers nothing for nothing', () => {
  it('renders an empty sheet rather than throwing when years is empty or missing', async () => {
    await expect(render({ years: [] })).resolves.toBeDefined();
    await expect(render({ years: undefined })).resolves.toBeDefined();

    expect(has(trees[trees.length - 1], 'jump-to-year-sheet')).toBe(true);
  });
});
