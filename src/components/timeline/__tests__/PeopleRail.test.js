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
 */

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import PeopleRail, { FATHER, MOTHER } from '../PeopleRail';
import { TIMELINE_WHOSE_STORY_HEADING_TEXT } from '../timelineWording';

/** The rendered `Avatar` instances, in tree order -- found by `displayName` rather than by
 * identity against the imported component, since react-test-renderer reports a memoized
 * component's own `type` as a bare `{ displayName }` object, not the module's own export. */
function avatars(tree) {
  return tree.root.findAll((node) => node.type && node.type.displayName === 'Avatar');
}

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

function byTestId(tree, testID) {
  const matches = tree.root.findAllByProps({ testID });
  return matches.length ? matches[0] : null;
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
  it('renders a switch between each visible pair, including one more generation back than is shown yet', async () => {
    const steps = fiveGenerationSteps();
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    expect(byTestId(tree, 'people-rail-switch-0')).toBeTruthy(); // between p1 and p2
    expect(byTestId(tree, 'people-rail-switch-1')).toBeTruthy(); // between p2 and p3
    // p3 is the last visible face, but there IS a generation above it (p4) in the chain, so its
    // own switch is still offered -- the web's own `hasNext` reads the full chain, not the
    // visible window, so a line can be chosen before paging "older" ever reveals it.
    expect(byTestId(tree, 'people-rail-switch-2')).toBeTruthy();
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
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });
    expect(shows(tree, /^You$/)).toBe(true);

    const treeOther = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p2' });
    expect(shows(treeOther, /^Karim$/)).toBe(true);
  });

  it('gives the viewer\'s own avatar their real initial, not "Y" from the "You" caption', async () => {
    const steps = fiveGenerationSteps(); // p1 is isSelf: true, name: 'Maria'
    const tree = await mount({ steps, path: [], canSwitch: true, selectedPersonId: 'p1' });

    const selfAvatar = avatars(tree)[0];
    expect(selfAvatar.props.name).toBe('Maria');
    expect(selfAvatar.props.name).not.toBe('You');

    // The caption below the row still says "You" for the viewer's own step.
    expect(shows(tree, /^You$/)).toBe(true);
  });
});
