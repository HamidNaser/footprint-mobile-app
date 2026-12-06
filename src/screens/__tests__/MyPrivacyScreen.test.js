/**
 * MyPrivacyScreen (038 T023, FR-021, FR-022, FR-023) -- the real screen behind the root stack's
 * `MyPrivacy` route. T008 registered the route with a "Coming soon" placeholder; this is the
 * screen that replaces it.
 *
 * Scoped to layout and reading current values only -- T024 wires the actual save. Covers the
 * prototype's `privacy` state (`docs/sskit/038-family-recentre-phone/prototype/phone-privacy.png`):
 * every choice starts at Close family, and the fifth row ("Where you and your family come from")
 * is shown only when the server's `profileVisibility` carries `origins` (037, FR-022). Also
 * covers "Who can open my family?" failing closed (FR-023) -- a `cannotRead` read shows no
 * choice pressed, never a guessed Close family.
 *
 * `getFamilyVisibility` is stood in; `privacyRows` (T007) is the real function, so the rows and
 * their fixed order asserted here are what the screen actually renders through it, not a second
 * copy of that rule.
 */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

jest.mock('../../services/PrivacyService', () => ({ getFamilyVisibility: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import MyPrivacyScreen from '../MyPrivacyScreen';
import { useAuth } from '../../context/AuthContext';
import { getFamilyVisibility } from '../../services/PrivacyService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

/** Every Text element's content, in tree order. */
const allText = (tree) => tree.root.findAllByType(Text).map(textOf);

/** True when some Text on the screen says `content` (exact, or contains it when `partial`). */
const saysSomething = (tree, content, partial = false) =>
  allText(tree).some((t) => (partial ? t.includes(content) : t === content));

const byTestId = (tree, testID) => tree.root.findAll((n) => n.props.testID === testID, { deep: false });

const navigation = { goBack: jest.fn() };

const FOUR_CLOSE_FAMILY = {
  livesIn: 'CloseFamily',
  birthday: 'CloseFamily',
  education: 'CloseFamily',
  work: 'CloseFamily',
};

const userWith = (profileVisibility) => ({ firstName: 'Hamid', profileVisibility });

beforeEach(() => {
  jest.clearAllMocks();
  navigation.goBack.mockClear();
});

async function mount() {
  let tree;
  await act(async () => {
    tree = renderer.create(<MyPrivacyScreen navigation={navigation} />);
  });
  return tree;
}

describe('privacy -- four rows, every choice starts at Close family (FR-021)', () => {
  let tree;

  beforeEach(async () => {
    useAuth.mockReturnValue({ user: userWith(FOUR_CLOSE_FAMILY), accessToken: 'test-token' });
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });
    tree = await mount();
  });

  it('shows the title and the Close family explanation', () => {
    expect(saysSomething(tree, 'My privacy')).toBe(true);
    expect(saysSomething(
      tree,
      'Close family means your husband or wife, parents, brothers and sisters (including '
        + 'half-brothers and half-sisters) and children.',
      true,
    )).toBe(true);
  });

  it('asks PrivacyService for the stored family visibility, with the token', () => {
    expect(getFamilyVisibility).toHaveBeenCalledWith('test-token');
  });

  it('"Who can open my family?" shows the help line naming the signed-in person', () => {
    expect(saysSomething(tree, 'Who can open my family?')).toBe(true);
    expect(saysSomething(
      tree,
      'Lets them use “Show Hamid’s family” on you and see your family as you recorded it.',
    )).toBe(true);
  });

  it('"Who can open my family?" offers all three choices, Close family pressed', () => {
    expect(saysSomething(tree, 'Only me')).toBe(true);
    expect(saysSomething(tree, 'All my confirmed family')).toBe(true);

    const close = byTestId(tree, 'my-privacy-family-CloseFamily')[0];
    expect(close.props.accessibilityState.selected).toBe(true);
    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    expect(onlyMe.props.accessibilityState.selected).toBe(false);
    const all = byTestId(tree, 'my-privacy-family-AllConfirmedFamily')[0];
    expect(all.props.accessibilityState.selected).toBe(false);
  });

  it('shows exactly four profile rows, each at Close family, and no fifth row', () => {
    expect(saysSomething(tree, 'Who can see each part of my profile?')).toBe(true);
    for (const label of ['Lives in', 'Birthday', 'Education', 'Work']) {
      expect(saysSomething(tree, label)).toBe(true);
    }
    expect(saysSomething(tree, 'Where you and your family come from')).toBe(false);

    for (const key of ['livesIn', 'birthday', 'education', 'work']) {
      const closeChip = byTestId(tree, `my-privacy-${key}-CloseFamily`)[0];
      expect(closeChip.props.accessibilityState.selected).toBe(true);
    }
    expect(byTestId(tree, 'my-privacy-origins-CloseFamily')).toHaveLength(0);
  });

  it('each profile row offers Only me / Close family / Family and friends', () => {
    expect(byTestId(tree, 'my-privacy-livesIn-OnlyMe')).toHaveLength(1);
    expect(byTestId(tree, 'my-privacy-livesIn-CloseFamily')).toHaveLength(1);
    expect(byTestId(tree, 'my-privacy-livesIn-FamilyAndFriends')).toHaveLength(1);
  });

  it('a tap on a choice does nothing yet -- T024 wires the save', async () => {
    const onlyMe = byTestId(tree, 'my-privacy-livesIn-OnlyMe')[0];
    await act(async () => onlyMe.props.onPress());

    // Still Close family: the tap was a no-op.
    const close = byTestId(tree, 'my-privacy-livesIn-CloseFamily')[0];
    expect(close.props.accessibilityState.selected).toBe(true);
    const onlyMeAfter = byTestId(tree, 'my-privacy-livesIn-OnlyMe')[0];
    expect(onlyMeAfter.props.accessibilityState.selected).toBe(false);
  });

  it('← Back calls navigation.goBack()', async () => {
    const back = byTestId(tree, 'my-privacy-back')[0];
    await act(async () => back.props.onPress());
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('privacy -- fifth row shown only when the server reports origins (FR-022)', () => {
  it('adds "Where you and your family come from" when profileVisibility carries origins', async () => {
    useAuth.mockReturnValue({
      user: userWith({ ...FOUR_CLOSE_FAMILY, origins: 'CloseFamily' }),
      accessToken: 'test-token',
    });
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

    const tree = await mount();

    expect(saysSomething(tree, 'Where you and your family come from')).toBe(true);
    const chip = byTestId(tree, 'my-privacy-origins-CloseFamily')[0];
    expect(chip.props.accessibilityState.selected).toBe(true);
  });

  it('keeps the fixed row order with origins last', async () => {
    useAuth.mockReturnValue({
      user: userWith({ ...FOUR_CLOSE_FAMILY, origins: 'OnlyMe' }),
      accessToken: 'test-token',
    });
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

    const tree = await mount();
    const labels = ['Lives in', 'Birthday', 'Education', 'Work', 'Where you and your family come from'];
    const positions = labels.map((label) => allText(tree).indexOf(label));

    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe('"Who can open my family?" fails closed when the setting cannot be read (FR-023)', () => {
  it('shows no choice pressed and Try again, never a guessed Close family', async () => {
    useAuth.mockReturnValue({ user: userWith(FOUR_CLOSE_FAMILY), accessToken: 'test-token' });
    getFamilyVisibility.mockResolvedValue({ status: 'cannotRead' });

    const tree = await mount();

    expect(saysSomething(tree, "Couldn't load this setting", true)).toBe(true);
    expect(byTestId(tree, 'my-privacy-family-CloseFamily')).toHaveLength(0);
    expect(byTestId(tree, 'my-privacy-family-OnlyMe')).toHaveLength(0);

    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'OnlyMe' });
    const retry = byTestId(tree, 'my-privacy-family-retry')[0];
    await act(async () => retry.props.onPress());

    expect(getFamilyVisibility).toHaveBeenCalledTimes(2);
    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    expect(onlyMe.props.accessibilityState.selected).toBe(true);
  });

  it('the profile-visibility rows are unaffected by a family-visibility read failure', async () => {
    useAuth.mockReturnValue({ user: userWith(FOUR_CLOSE_FAMILY), accessToken: 'test-token' });
    getFamilyVisibility.mockResolvedValue({ status: 'cannotRead' });

    const tree = await mount();

    for (const label of ['Lives in', 'Birthday', 'Education', 'Work']) {
      expect(saysSomething(tree, label)).toBe(true);
    }
    const closeChip = byTestId(tree, 'my-privacy-livesIn-CloseFamily')[0];
    expect(closeChip.props.accessibilityState.selected).toBe(true);
  });
});
