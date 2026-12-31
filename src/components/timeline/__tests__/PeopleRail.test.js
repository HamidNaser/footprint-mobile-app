/**
 * 033 T023 -- `PeopleRail.js` (FR-002): "People MUST be offered across the top, three
 * generations at a time, with the web's choice of father's or mother's line between them,
 * disabled where no such parent is recorded."
 *
 * Mirrors the web's own `LineageRail.jsx`/`LineageSwitch.jsx` behaviour (read with
 * `git show origin/main:src/pages/Timeline/components/LineageRail.jsx` et al, never edited):
 * three generations visible at once, a step to an older/newer generation once there is one, a
 * father/mother switch between every pair of faces with both halves always drawn (dimmed and
 * unpressable rather than removed when a parent is not recorded, or when switching itself is
 * unavailable -- the chain-fallback case `useTimelineData.js`'s `useLifelineChain` degrades to).
 *
 * <p>
 * <b>036 T008 reworks the arrangement</b> (FR-002, FR-003, FR-033, research R4): three equal
 * columns joined by a line, the father/mother switch <i>between</i> two faces rather than after
 * each one, a `chosen` set kept by column (one on Generations, any number on Same year), a ring
 * and a tick on every chosen face and the rest dimmed, the name and life years below the row only
 * when asked for, a window that can be controlled from outside, and the "at least one stays
 * selected" note passed in. Everything above that this rework does not contradict is still
 * asserted here unchanged; the three tests the new arrangement does contradict say so where they
 * stand.
 * </p>
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import PeopleRail, { FATHER, MOTHER } from '../PeopleRail';
import {
  TIMELINE_FACE_OPENS_YEARS_HINT_TEXT,
  TIMELINE_WHOSE_STORY_HEADING_TEXT,
} from '../timelineWording';

/** The rendered `Avatar` instances, in tree order -- found by `displayName` rather than by
 * identity against the imported component, since react-test-renderer reports a memoized
 * component's own `type` as a bare `{ displayName }` object, not the module's own export. */
function avatars(tree) {
  return tree.root.findAll((node) => node.type && node.type.displayName === 'Avatar');
}

/** Every `Text` under one node, as plain strings. */
function textsIn(instance) {
  if (!instance) return [];
  return instance.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function texts(tree) {
  return textsIn(tree.root);
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

function byTestId(tree, testID) {
  const matches = tree.root.findAllByProps({ testID });
  return matches.length ? matches[0] : null;
}

/** Every column of the row, in column order -- the three equal places 036 T008 draws. */
function columns(tree) {
  const found = [];
  for (let column = 0; ; column += 1) {
    const node = byTestId(tree, `people-rail-column-${column}`);
    if (!node) return found;
    found.push(node);
  }
}

/** Which columns carry the chosen marking (the tick), in column order. */
function tickedColumns(tree) {
  return columns(tree)
    .map((node, column) => (byTestId(tree, `people-rail-tick-${column}`) ? column : null))
    .filter((column) => column !== null);
}

/** A style prop flattened to one object, whether it is one style, an array or a nested array. */
function flatStyle(node) {
  const flatten = (style) => {
    if (Array.isArray(style)) return style.reduce((acc, one) => ({ ...acc, ...flatten(one) }), {});
    return style || {};
  };
  return flatten(node.props.style);
}

const person = (personId, overrides = {}) => ({ personId, name: personId, avatar: null, ...overrides });

/** Five generations: self, father, grandfather, great-grandfather, great-great-grandfather --
 * enough to exercise both the "more recent" and "earlier" steps. Each step's `father`/`mother`
 * describe *that* step's own parents (what the switch between it and the next step offers). */
function fiveGenerationSteps() {
  return [
    { person: person('p1', { isSelf: true, name: 'Maria' }), father: { name: 'Karim' }, mother: { name: 'Lina' } },
    { person: person('p2', { name: 'Karim' }), father: { name: 'Yousef' }, mother: null },
    { person: person('p3', { name: 'Yousef' }), father: null, mother: { name: 'Huda' } },
    { person: person('p4', { name: 'Huda' }), father: { name: 'Sami' }, mother: { name: 'Reem' } },
    { person: person('p5', { name: 'Sami' }), father: null, mother: null },
  ];
}

async function mount(props) {
  let tree;
  await act(async () => {
    tree = create(<PeopleRail {...props} />);
  });
  return tree;
}

describe('rendering nothing', () => {
  it('renders nothing when there are no steps at all', async () => {
    const tree = await mount({ steps: [], selectedPersonId: null });
    expect(tree.toJSON()).toBeNull();
  });
});

describe('FR-002: three generations at a time', () => {
  it('shows the heading and exactly the first three generations by default', async () => {
    const steps = fiveGenerationSteps();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    expect(shows(tree, new RegExp(TIMELINE_WHOSE_STORY_HEADING_TEXT))).toBe(true);
    expect(byTestId(tree, 'people-rail-face-p1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p3')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p4')).toBeNull();
    expect(byTestId(tree, 'people-rail-face-p5')).toBeNull();
  });

  it('offers only "earlier" at the start, both after moving once, and only "more recent" at the end', async () => {
    const steps = fiveGenerationSteps();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    expect(byTestId(tree, 'people-rail-newer')).toBeNull();
    const older = byTestId(tree, 'people-rail-older');
    expect(older).toBeTruthy();

    await act(async () => { older.props.onPress(); });

    expect(byTestId(tree, 'people-rail-newer')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p3')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p4')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p1')).toBeNull();
    expect(byTestId(tree, 'people-rail-face-p5')).toBeNull();

    const olderAgain = byTestId(tree, 'people-rail-older');
    await act(async () => { olderAgain.props.onPress(); });

    // windowStart capped at steps.length - VISIBLE (= 2): shows p3, p4, p5, and no further "older".
    expect(byTestId(tree, 'people-rail-face-p3')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p4')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p5')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-older')).toBeNull();
  });
});

describe('older/newer navigation', () => {
  it('moving older and then newer returns to the original three generations', async () => {
    const steps = fiveGenerationSteps();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    await act(async () => { byTestId(tree, 'people-rail-older').props.onPress(); });
    await act(async () => { byTestId(tree, 'people-rail-newer').props.onPress(); });

    expect(byTestId(tree, 'people-rail-face-p1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p3')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-newer')).toBeNull();
  });
});

describe('FR-002: the father/mother choice between generations', () => {
  it('renders a switch between each visible pair of faces, and none after the last of them', async () => {
    const steps = fiveGenerationSteps();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    expect(byTestId(tree, 'people-rail-switch-0')).toBeTruthy(); // between p1 and p2
    expect(byTestId(tree, 'people-rail-switch-1')).toBeTruthy(); // between p2 and p3
    // 036 T008 (FR-002): the switch is "on it **between** two faces". p3 is the last visible
    // face, so its own switch has no right-hand place on screen to fill and is not drawn -- the
    // one assertion of 033's own version of this test that the new arrangement contradicts
    // (it required a trailing switch, for a generation not shown yet). p4's line is chosen from
    // the switch that appears between p3 and p4 once the window has stepped back to them.
    expect(byTestId(tree, 'people-rail-switch-2')).toBeNull();
  });

  it('never renders a switch below the very last generation in the whole chain', async () => {
    const steps = fiveGenerationSteps(); // p5 (depth 4) is the chain's own end
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    await act(async () => { byTestId(tree, 'people-rail-older').props.onPress(); });
    await act(async () => { byTestId(tree, 'people-rail-older').props.onPress(); });

    expect(byTestId(tree, 'people-rail-face-p5')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-switch-4')).toBeNull();
  });

  it('tapping the father or mother half calls onChoose with the depth and FATHER/MOTHER', async () => {
    const steps = fiveGenerationSteps();
    const onChoose = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1', onChoose });

    await act(async () => { byTestId(tree, 'people-rail-mother-0').props.onPress(); });
    expect(onChoose).toHaveBeenCalledWith(0, MOTHER);

    await act(async () => { byTestId(tree, 'people-rail-father-1').props.onPress(); });
    expect(onChoose).toHaveBeenCalledWith(1, FATHER);
  });

  it('disables the half for a parent that is not recorded, and tapping it does nothing', async () => {
    const steps = fiveGenerationSteps(); // step 1 (p2/Karim) has no mother
    const onChoose = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1', onChoose });

    const motherHalf = byTestId(tree, 'people-rail-mother-1');
    expect(motherHalf.props.disabled).toBe(true);
    expect(motherHalf.props.accessibilityState).toMatchObject({ disabled: true });

    await act(async () => { motherHalf.props.onPress(); });
    expect(onChoose).not.toHaveBeenCalled();

    // The father half of the very same step, which *is* recorded, stays enabled.
    const fatherHalf = byTestId(tree, 'people-rail-father-1');
    expect(fatherHalf.props.disabled).toBe(false);
  });

  it('disables both halves everywhere when switching itself is unavailable (the chain-fallback case)', async () => {
    const steps = fiveGenerationSteps(); // every step here carries at least one real parent
    const onChoose = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: false, selectedPersonId: 'p1', onChoose });

    const father0 = byTestId(tree, 'people-rail-father-0');
    const mother0 = byTestId(tree, 'people-rail-mother-0');
    expect(father0.props.disabled).toBe(true);
    expect(mother0.props.disabled).toBe(true);

    await act(async () => { father0.props.onPress(); });
    await act(async () => { mother0.props.onPress(); });
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('marks the chosen side as selected, defaulting to the father when nothing has been chosen', async () => {
    const steps = fiveGenerationSteps();
    const treeDefault = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });
    expect(byTestId(treeDefault, 'people-rail-father-0').props.accessibilityState).toMatchObject({ selected: true });
    expect(byTestId(treeDefault, 'people-rail-mother-0').props.accessibilityState).toMatchObject({ selected: false });

    const treeMother = await mount({ steps, path: [MOTHER], canSwitch: true, selectedPersonId: 'p1' });
    expect(byTestId(treeMother, 'people-rail-father-0').props.accessibilityState).toMatchObject({ selected: false });
    expect(byTestId(treeMother, 'people-rail-mother-0').props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('selecting a person', () => {
  it('tapping a face calls onSelectPerson with that step\'s own person', async () => {
    const steps = fiveGenerationSteps();
    const onSelectPerson = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1', onSelectPerson });

    await act(async () => { byTestId(tree, 'people-rail-face-p2').props.onPress(); });
    expect(onSelectPerson).toHaveBeenCalledWith(steps[1].person);
  });

  it('names the selected person below the row, "You" for the viewer\'s own step', async () => {
    const steps = fiveGenerationSteps();
    // 036 T008: the line below the row is now asked for (`showLifeYears`) rather than always
    // drawn -- Generations wants it (FR-033), Same year's own prototype states have no such line.
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1', showLifeYears: true });
    expect(textsIn(byTestId(tree, 'people-rail-caption')).join(' ')).toMatch(/^You/);

    const treeOther = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p2', showLifeYears: true });
    expect(textsIn(byTestId(treeOther, 'people-rail-caption')).join(' ')).toMatch(/^Karim/);
  });

  it('gives the viewer\'s own avatar their real initial, not "Y" from the "You" caption', async () => {
    const steps = fiveGenerationSteps(); // p1 is isSelf: true, name: 'Maria'
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    const selfAvatar = avatars(tree)[0];
    expect(selfAvatar.props.name).toBe('Maria');
    expect(selfAvatar.props.name).not.toBe('You');

    // The name under the viewer's own face still says "You".
    expect(shows(tree, /^You$/)).toBe(true);
  });
});

// =================================================================================================
// 036 T008 (FR-002, FR-003, FR-033, research R4): the reworked arrangement.
// =================================================================================================

/** A three-generation line with life years, for the columns and the caption. */
function threeWithYears() {
  return [
    { person: person('p1', { isSelf: true, name: 'Nadia', birthYear: 1992 }), father: { name: 'Karim' }, mother: { name: 'Lina' } },
    { person: person('p2', { name: 'Sami', birthYear: 1940, deathYear: 2019 }), father: { name: 'Yousef' }, mother: { name: 'Hana' } },
    { person: person('p3', { name: 'Yusuf', birthYear: 1910 }), father: null, mother: null },
  ];
}

describe('FR-002: three equal columns joined by a line', () => {
  it('draws one column per visible person, each taking an equal share of the row', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, false, false] });

    const found = columns(tree);
    expect(found).toHaveLength(3);
    found.forEach((column) => expect(flatStyle(column).flex).toBe(1));
  });

  it('joins the faces with a line', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, false, false] });
    expect(byTestId(tree, 'people-rail-line')).toBeTruthy();
  });

  it('puts each switch between two faces, in the gap it belongs to', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, false, false] });

    // One switch per gap between two drawn faces, and nothing beyond the last face.
    expect(byTestId(tree, 'people-rail-switch-0')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-switch-1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-switch-2')).toBeNull();

    // It chooses which parent of the LEFT-hand person takes the right-hand place: the switch in
    // the first gap offers p1's own parents, the one in the second gap offers p2's.
    expect(byTestId(tree, 'people-rail-mother-0').props.accessibilityLabel).toMatch(/Lina/);
    expect(byTestId(tree, 'people-rail-mother-1').props.accessibilityLabel).toMatch(/Hana/);
  });

  it('pads a line shorter than three people out to three places, the places past it empty', async () => {
    const steps = threeWithYears().slice(0, 2);
    const tree = await mount({ steps, path: [], canSwitch: true, chosen: [true, false, false] });

    // Fix (review round 1, Important 1): `useSameYearData` (T006) pads its own `columns` to the
    // window's full width with `null` past the end of a short line, and T011 draws one year-card
    // column per entry of that array -- so a two-person line drawn as two columns would put two
    // faces over three cards. Three places of one size (FR-034), the third one empty.
    expect(columns(tree)).toHaveLength(3);
    expect(byTestId(tree, 'people-rail-face-p1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-empty-2')).toBeTruthy();
    expect(avatars(tree)).toHaveLength(2);

    // A switch still sits between two faces only -- never between the last face and an empty place.
    expect(byTestId(tree, 'people-rail-switch-0')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-switch-1')).toBeNull();
  });

  it('pads a one-person line out to three places too, with no switch at all', async () => {
    const steps = threeWithYears().slice(0, 1);
    const tree = await mount({ steps, path: [], canSwitch: true, chosen: [true, false, false] });

    expect(columns(tree)).toHaveLength(3);
    expect(byTestId(tree, 'people-rail-face-p1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-empty-1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-empty-2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-switch-0')).toBeNull();
  });

  it('pads to whatever width it is asked for, not always three', async () => {
    const steps = threeWithYears().slice(0, 1);
    const tree = await mount({ steps, path: [], canSwitch: true, chosen: [true, false], visible: 2 });

    expect(columns(tree)).toHaveLength(2);
    expect(byTestId(tree, 'people-rail-empty-1')).toBeTruthy();
  });

  it('draws a column with nobody in it as an empty place, with no face and no crash', async () => {
    const steps = threeWithYears();
    steps[2] = { person: null, father: null, mother: null };
    const tree = await mount({ steps, path: [], canSwitch: true, chosen: [true, false, false] });

    expect(columns(tree)).toHaveLength(3);
    expect(byTestId(tree, 'people-rail-empty-2')).toBeTruthy();
    expect(avatars(tree)).toHaveLength(2);
  });
});

describe('SC-008: no tap on a face ever removes another face from the row', () => {
  it('keeps every face where it was when one is tapped, and calls back with its column', async () => {
    const steps = threeWithYears();
    const onTapFace = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, chosen: [true, false, false], onTapFace });

    await act(async () => { byTestId(tree, 'people-rail-face-p2').props.onPress(); });

    expect(onTapFace).toHaveBeenCalledWith(1, steps[1].person, 1);
    // The row did not restart from the tapped person: all three faces are still here, in order.
    expect(byTestId(tree, 'people-rail-face-p1')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p3')).toBeTruthy();
    expect(columns(tree)).toHaveLength(3);
  });

  it('reports the column and the depth separately once the window has moved', async () => {
    const steps = fiveGenerationSteps();
    const onTapFace = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, chosen: [true, false, false], onTapFace });

    await act(async () => { byTestId(tree, 'people-rail-older').props.onPress(); }); // p2, p3, p4
    await act(async () => { byTestId(tree, 'people-rail-face-p3').props.onPress(); });

    // Column 1 of the row, depth 2 of the line.
    expect(onTapFace).toHaveBeenCalledWith(1, steps[2].person, 2);
  });
});

describe('FR-003/FR-033: the chosen columns, a ring and a tick, the rest dimmed', () => {
  it('marks exactly the one chosen column on Generations and dims the others', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [false, true, false] });

    expect(tickedColumns(tree)).toEqual([1]);
    expect(byTestId(tree, 'people-rail-face-p2').props.accessibilityState).toMatchObject({ selected: true });
    expect(byTestId(tree, 'people-rail-face-p1').props.accessibilityState).toMatchObject({ selected: false });
    expect(flatStyle(byTestId(tree, 'people-rail-ring-1')).borderColor).not.toBe('transparent');
    expect(flatStyle(byTestId(tree, 'people-rail-ring-0')).opacity).toBeLessThan(1);
  });

  it('marks any subset on Same year -- this component enforces nothing about how many', async () => {
    const steps = threeWithYears();

    const two = await mount({ steps, path: [], canSwitch: true, chosen: [true, false, true] });
    expect(tickedColumns(two)).toEqual([0, 2]);

    const all = await mount({ steps, path: [], canSwitch: true, chosen: [true, true, true] });
    expect(tickedColumns(all)).toEqual([0, 1, 2]);

    const one = await mount({ steps, path: [], canSwitch: true, chosen: [false, false, true] });
    expect(tickedColumns(one)).toEqual([2]);
  });

  it('falls back to the selected person when no chosen set is given (033\'s own caller)', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, selectedPersonId: 'p3' });
    expect(tickedColumns(tree)).toEqual([2]);
  });

  it('dims nobody while nobody at all is chosen', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [false, false, false] });

    expect(tickedColumns(tree)).toEqual([]);
    columns(tree).forEach((_node, column) => {
      expect(flatStyle(byTestId(tree, `people-rail-ring-${column}`)).opacity).toBe(1);
    });
  });
});

describe('041 T014 fix round 1 (FR-013): `alwaysDimmed` dims a column unconditionally', () => {
  it('dims a named column even while nobody at all is chosen -- the state `chosen` alone cannot cover', async () => {
    // The exact reachable state the fix closes: nothing chosen at all (`anyChosen` false), so
    // `chosen`'s own "the rest are dimmed" rule dims nobody -- yet column 2 must still read as
    // faded because it is named in `alwaysDimmed`.
    const tree = await mount({
      steps: threeWithYears(), path: [], canSwitch: true, chosen: [false, false, false], alwaysDimmed: [false, false, true],
    });

    expect(tickedColumns(tree)).toEqual([]);
    expect(flatStyle(byTestId(tree, 'people-rail-ring-0')).opacity).toBe(1);
    expect(flatStyle(byTestId(tree, 'people-rail-ring-1')).opacity).toBe(1);
    expect(flatStyle(byTestId(tree, 'people-rail-ring-2')).opacity).toBeLessThan(1);
  });

  it('still dims a named column even if the raw `chosen` array disagrees and marks it chosen -- defence in depth, never reachable through `SameAgeNotices.chosenForRail`, which always forces the two to agree', async () => {
    const tree = await mount({
      steps: threeWithYears(), path: [], canSwitch: true, chosen: [false, false, true], alwaysDimmed: [false, false, true],
    });

    expect(flatStyle(byTestId(tree, 'people-rail-ring-2')).opacity).toBeLessThan(1);
  });

  it('leaves every column exactly as before when omitted -- additive, no caller before 041 is affected', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, false, false] });

    expect(flatStyle(byTestId(tree, 'people-rail-ring-1')).opacity).toBeLessThan(1);
    expect(flatStyle(byTestId(tree, 'people-rail-ring-0')).borderColor).not.toBe('transparent');
  });
});

describe('FR-033/R12: the name and life years below the row, only when asked for', () => {
  it('says nothing below the row unless it is asked for', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, true, true] });
    expect(byTestId(tree, 'people-rail-caption')).toBeNull();
  });

  it('names the chosen person and their life years when it is', async () => {
    const tree = await mount({
      steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, false, false], showLifeYears: true,
    });
    expect(textsIn(byTestId(tree, 'people-rail-caption')).join(' ')).toMatch(/You\s+1992 – present/);
  });

  it('shows "1940 – 2019" for a person with a death year (research R12)', async () => {
    const tree = await mount({
      steps: threeWithYears(), path: [], canSwitch: true, chosen: [false, true, false], showLifeYears: true,
    });
    expect(textsIn(byTestId(tree, 'people-rail-caption')).join(' ')).toMatch(/Sami\s+1940 – 2019/);
  });

  // 036 T010 fix round 1 (code review, Important 3): a caller holding the window can name somebody
  // this component cannot see. The defect: a generation arrow can scroll the chosen column off the
  // row (which it must -- an arrow never changes whose years are shown), and the caption then fell
  // back to naming the first face on the row while the years listed underneath still belonged to
  // the person actually chosen. Nobody ringed is honest; the wrong name is not.
  it('names the caption person it is given, even with nobody on the row chosen', async () => {
    const offTheRow = person('p9', { name: 'Amina', birthYear: 1915, deathYear: 1998 });
    const tree = await mount({
      steps: threeWithYears(),
      path: [],
      canSwitch: true,
      chosen: [false, false, false], // the chosen column is not in the window at all
      showLifeYears: true,
      captionPerson: offTheRow,
    });
    expect(tickedColumns(tree)).toEqual([]);
    expect(textsIn(byTestId(tree, 'people-rail-caption')).join(' ')).toMatch(/Amina\s+1915 – 1998/);
  });

  it('takes an explicit null caption person as "nobody", not as "work it out yourself"', async () => {
    const tree = await mount({
      steps: threeWithYears(),
      path: [],
      canSwitch: true,
      chosen: [true, false, false],
      showLifeYears: true,
      captionPerson: null,
    });
    expect(byTestId(tree, 'people-rail-caption')).toBeNull();
  });
});

describe('FR-003: the at-least-one note is passed in, never decided here', () => {
  it('says nothing when no note is given', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [false, false, true] });
    expect(byTestId(tree, 'people-rail-note')).toBeNull();
  });

  it('shows exactly the note it is given', async () => {
    const tree = await mount({
      steps: threeWithYears(),
      path: [],
      canSwitch: true,
      chosen: [false, false, true],
      note: 'At least one person stays selected.',
    });
    expect(textsIn(byTestId(tree, 'people-rail-note')).join(' ')).toBe('At least one person stays selected.');
  });
});

describe('a window that can be controlled', () => {
  it('shows the window it is given, and never moves it by itself', async () => {
    const steps = fiveGenerationSteps();
    const onWindowChange = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, window: 1, onWindowChange, chosen: [true, false, false] });

    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p3')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p4')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p1')).toBeNull();

    await act(async () => { byTestId(tree, 'people-rail-older').props.onPress(); });

    // The holder is told; the row itself stays exactly where it was told to be.
    expect(onWindowChange).toHaveBeenCalledWith(2);
    expect(byTestId(tree, 'people-rail-face-p2')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p5')).toBeNull();
  });

  it('clamps a window pointing past a line that got shorter, rather than showing nothing', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, window: 9 });

    expect(columns(tree)).toHaveLength(3);
    expect(byTestId(tree, 'people-rail-face-p1')).toBeTruthy();
  });

  it('keeps its own window, and still reports it, when none is given', async () => {
    const steps = fiveGenerationSteps();
    const onWindowChange = jest.fn();
    const tree = await mount({ steps, path: [], canSwitch: true, onWindowChange, selectedPersonId: 'p1' });

    await act(async () => { byTestId(tree, 'people-rail-older').props.onPress(); });

    expect(onWindowChange).toHaveBeenCalledWith(1);
    expect(byTestId(tree, 'people-rail-face-p4')).toBeTruthy();
    expect(byTestId(tree, 'people-rail-face-p1')).toBeNull();
  });
});

describe('a screen reader is told what tapping a face does', () => {
  // Fix (review round 1, Important 2): 033's label said "Show <name>'s timeline", which carried
  // both the name and the consequence of a tap. T008 split them -- the label is the name, the
  // consequence is the `accessibilityHint` -- and nothing filled the hint in, so a face announced
  // only "Nadia, button". These two tests pin that it always says something.
  it('announces the hint it is given, on every face', async () => {
    const tree = await mount({
      steps: threeWithYears(),
      path: [],
      canSwitch: true,
      chosen: [true, false, false],
      faceHint: 'Chooses or leaves out this person',
    });

    ['p1', 'p2', 'p3'].forEach((personId) => {
      expect(byTestId(tree, `people-rail-face-${personId}`).props.accessibilityHint)
        .toBe('Chooses or leaves out this person');
    });
  });

  it('says a tap opens that person\'s years when no hint is given (Generations, the shipping caller)', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true, chosen: [true, false, false] });

    const hint = byTestId(tree, 'people-rail-face-p2').props.accessibilityHint;
    expect(hint).toBe(TIMELINE_FACE_OPENS_YEARS_HINT_TEXT);
    expect(hint.trim().length).toBeGreaterThan(0);
    // The label stays the name alone (plus ", chosen"), which is where the hint's own words must
    // not be repeated.
    expect(byTestId(tree, 'people-rail-face-p2').props.accessibilityLabel).toBe('Sami');
    expect(byTestId(tree, 'people-rail-face-p1').props.accessibilityLabel).toBe('You, chosen');
  });
});

describe('the heading', () => {
  it('says "Whose story" by default, and whatever it is given otherwise', async () => {
    const tree = await mount({ steps: threeWithYears(), path: [], canSwitch: true });
    expect(shows(tree, new RegExp(TIMELINE_WHOSE_STORY_HEADING_TEXT))).toBe(true);

    const other = await mount({
      steps: threeWithYears(), path: [], canSwitch: true, heading: 'Whose story · tap to choose',
    });
    expect(shows(other, /^Whose story · tap to choose$/)).toBe(true);
  });
});

describe('094 T010: the Timeline variant draws its own face row', () => {
  // A stand-in for the New face row: records the props it was given and draws one marker.
  const received = [];
  function StubFaceRow(props) {
    received.push(props);
    return <Text testID="stub-face-row">stub</Text>;
  }

  async function mountWith(parts, props) {
    // eslint-disable-next-line global-require
    const { TimelineVariantProvider } = require('../TimelineVariant');
    let tree;
    await act(async () => {
      tree = create(
        <TimelineVariantProvider parts={parts}>
          <PeopleRail {...props} />
        </TimelineVariantProvider>,
      );
    });
    return tree;
  }

  beforeEach(() => { received.length = 0; });

  it('draws variant.FaceRow with exactly PeopleRail\'s props, and none of its own tree', async () => {
    const onTapFace = jest.fn();
    const props = {
      steps: fiveGenerationSteps(), path: [FATHER], canSwitch: true, chosen: [true, false, false],
      onTapFace, showLifeYears: true, note: 'n', window: 1,
    };
    const tree = await mountWith({ FaceRow: StubFaceRow }, props);

    expect(byTestId(tree, 'stub-face-row')).not.toBeNull();
    expect(byTestId(tree, 'people-rail')).toBeNull();
    expect(avatars(tree)).toHaveLength(0);
    expect(received[received.length - 1]).toEqual(props);
    expect(received[received.length - 1].onTapFace).toBe(onTapFace);
  });

  it('hands an empty line to the variant too (it decides to draw nothing)', async () => {
    await mountWith({ FaceRow: StubFaceRow }, { steps: [] });
    expect(received[received.length - 1]).toEqual({ steps: [] });
  });

  it('draws today\'s tree when the variant has no FaceRow', async () => {
    const tree = await mountWith({}, { steps: fiveGenerationSteps(), path: [], canSwitch: true });
    expect(byTestId(tree, 'people-rail')).not.toBeNull();
    expect(byTestId(tree, 'stub-face-row')).toBeNull();
    expect(avatars(tree)).toHaveLength(3);
  });

  it('switches between the variant and today\'s tree without breaking the rules of hooks', async () => {
    // eslint-disable-next-line global-require
    const { TimelineVariantProvider } = require('../TimelineVariant');
    const props = { steps: fiveGenerationSteps(), path: [], canSwitch: true };
    const withFace = { FaceRow: StubFaceRow };
    const without = {};
    let tree;
    await act(async () => {
      tree = create(
        <TimelineVariantProvider parts={without}><PeopleRail {...props} /></TimelineVariantProvider>,
      );
    });
    expect(byTestId(tree, 'people-rail')).not.toBeNull();
    await act(async () => {
      tree.update(
        <TimelineVariantProvider parts={withFace}><PeopleRail {...props} /></TimelineVariantProvider>,
      );
    });
    expect(byTestId(tree, 'stub-face-row')).not.toBeNull();
    await act(async () => {
      tree.update(
        <TimelineVariantProvider parts={without}><PeopleRail {...props} /></TimelineVariantProvider>,
      );
    });
    expect(byTestId(tree, 'people-rail')).not.toBeNull();
    expect(byTestId(tree, 'stub-face-row')).toBeNull();
  });
});
