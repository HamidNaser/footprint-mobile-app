/**
 * MyPrivacyScreen (038 T023/T024, FR-021, FR-022, FR-023) -- the real screen behind the root
 * stack's `MyPrivacy` route. T008 registered the route with a "Coming soon" placeholder; T023
 * replaced that placeholder's body with layout and read-only values; this file also covers
 * T024's saving behaviour on top of it.
 *
 * Covers the prototype's `privacy` state
 * (`docs/sskit/038-family-recentre-phone/prototype/phone-privacy.png`): every choice starts at
 * Close family, and the fifth row ("Where you and your family come from") is shown only when
 * the server's `profileVisibility` carries `origins` (037, FR-022).
 *
 * Also covers FR-023 in full: each pick saves at once (family -> `setFamilyVisibility`; a
 * profile section -> `setProfileVisibility` with every key the screen currently holds, not
 * just the one just changed); a failed save says "Couldn't save" and re-reads so the screen
 * shows what is actually stored; a setting that cannot be read -- on the first load, or because
 * the re-read after a failed save itself fails -- shows its choices disabled with none
 * selected, alongside "Couldn't load this setting — try again" (never hidden outright: this
 * matches the shipped web precedent, `foot-print-web`'s `ProfilePage.jsx` `PrivacyChoices`,
 * which renders the disabled row *together with* the message, not instead of it); and a
 * successful profile-section save refreshes the own profile in `AuthContext` (`fetchProfile`)
 * so other screens see the new values. A family-visibility save does not call `fetchProfile`:
 * family visibility is not part of the `user` object `AuthContext` holds (it lives under
 * `settings/family`, not `users/me`), so there is nothing there to refresh -- the same split
 * the web page itself makes (`onSaved` is wired to its section save only, never to its family
 * save).
 *
 * `getFamilyVisibility`/`setFamilyVisibility`/`setProfileVisibility` are stood in; `privacyRows`
 * (T007) is the real function, so the rows and their fixed order asserted here are what the
 * screen actually renders through it, not a second copy of that rule.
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

jest.mock('../../services/PrivacyService', () => ({
  getFamilyVisibility: jest.fn(),
  setFamilyVisibility: jest.fn(),
  setProfileVisibility: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import MyPrivacyScreen from '../MyPrivacyScreen';
import { useAuth } from '../../context/AuthContext';
import {
  getFamilyVisibility,
  setFamilyVisibility,
  setProfileVisibility,
} from '../../services/PrivacyService';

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

const mockFetchProfile = jest.fn();

const userWith = (profileVisibility) => ({ firstName: 'Hamid', profileVisibility });

/** `useAuth()`'s return value for a signed-in user with the given `profileVisibility`. */
const authWith = (profileVisibility, accessToken = 'test-token') => ({
  user: userWith(profileVisibility),
  accessToken,
  fetchProfile: mockFetchProfile,
});

beforeEach(() => {
  jest.clearAllMocks();
  navigation.goBack.mockClear();
  mockFetchProfile.mockResolvedValue(undefined);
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
    useAuth.mockReturnValue(authWith(FOUR_CLOSE_FAMILY));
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

  it('← Back calls navigation.goBack()', async () => {
    const back = byTestId(tree, 'my-privacy-back')[0];
    await act(async () => back.props.onPress());
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('privacy -- fifth row shown only when the server reports origins (FR-022)', () => {
  it('adds "Where you and your family come from" when profileVisibility carries origins', async () => {
    useAuth.mockReturnValue(authWith({ ...FOUR_CLOSE_FAMILY, origins: 'CloseFamily' }));
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

    const tree = await mount();

    expect(saysSomething(tree, 'Where you and your family come from')).toBe(true);
    const chip = byTestId(tree, 'my-privacy-origins-CloseFamily')[0];
    expect(chip.props.accessibilityState.selected).toBe(true);
  });

  it('keeps the fixed row order with origins last', async () => {
    useAuth.mockReturnValue(authWith({ ...FOUR_CLOSE_FAMILY, origins: 'OnlyMe' }));
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

    const tree = await mount();
    const labels = ['Lives in', 'Birthday', 'Education', 'Work', 'Where you and your family come from'];
    const positions = labels.map((label) => allText(tree).indexOf(label));

    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe('"Who can open my family?" fails closed when the setting cannot be read (FR-023)', () => {
  it('shows the choices disabled with none selected, alongside Try again -- never a guessed Close family', async () => {
    useAuth.mockReturnValue(authWith(FOUR_CLOSE_FAMILY));
    getFamilyVisibility.mockResolvedValue({ status: 'cannotRead' });

    const tree = await mount();

    expect(saysSomething(tree, "Couldn't load this setting — try again")).toBe(true);

    // Disabled-but-visible (matching web's `ProfilePage.jsx` `PrivacyChoices`): the choices
    // are still rendered, none selected, none pressable -- not hidden outright.
    const close = byTestId(tree, 'my-privacy-family-CloseFamily')[0];
    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    const all = byTestId(tree, 'my-privacy-family-AllConfirmedFamily')[0];
    for (const chip of [close, onlyMe, all]) {
      expect(chip.props.accessibilityState.selected).toBe(false);
      expect(chip.props.accessibilityState.disabled).toBe(true);
      expect(chip.props.disabled).toBe(true);
    }

    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'OnlyMe' });
    const retry = byTestId(tree, 'my-privacy-family-retry')[0];
    await act(async () => retry.props.onPress());

    expect(getFamilyVisibility).toHaveBeenCalledTimes(2);
    const onlyMeAfter = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    expect(onlyMeAfter.props.accessibilityState.selected).toBe(true);
    expect(onlyMeAfter.props.disabled).toBe(false);
  });

  it('a disabled family choice does not save when pressed', async () => {
    useAuth.mockReturnValue(authWith(FOUR_CLOSE_FAMILY));
    getFamilyVisibility.mockResolvedValue({ status: 'cannotRead' });

    const tree = await mount();
    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    await act(async () => onlyMe.props.onPress());

    expect(setFamilyVisibility).not.toHaveBeenCalled();
  });

  it('the profile-visibility rows are unaffected by a family-visibility read failure', async () => {
    useAuth.mockReturnValue(authWith(FOUR_CLOSE_FAMILY));
    getFamilyVisibility.mockResolvedValue({ status: 'cannotRead' });

    const tree = await mount();

    for (const label of ['Lives in', 'Birthday', 'Education', 'Work']) {
      expect(saysSomething(tree, label)).toBe(true);
    }
    const closeChip = byTestId(tree, 'my-privacy-livesIn-CloseFamily')[0];
    expect(closeChip.props.accessibilityState.selected).toBe(true);
    expect(closeChip.props.disabled).toBe(false);
  });
});

describe(
  '"Who can see each part of my profile?" fails closed when profileVisibility has not loaded '
    + 'on first mount (final review finding, FR-023)',
  () => {
    it(
      'shows the four known rows disabled with none selected, alongside Try again -- never '
        + 'silently empty',
      async () => {
        useAuth.mockReturnValue(authWith(undefined));
        getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

        const tree = await mount();

        expect(saysSomething(tree, 'Who can see each part of my profile?')).toBe(true);
        expect(saysSomething(tree, "Couldn't load this setting — try again")).toBe(true);

        for (const key of ['livesIn', 'birthday', 'education', 'work']) {
          const closeChip = byTestId(tree, `my-privacy-${key}-CloseFamily`)[0];
          expect(closeChip).toBeDefined();
          expect(closeChip.props.accessibilityState.selected).toBe(false);
          expect(closeChip.props.accessibilityState.disabled).toBe(true);
          expect(closeChip.props.disabled).toBe(true);
        }
        // Never guessed at: origins only ever appears once the server actually reports it.
        expect(byTestId(tree, 'my-privacy-origins-CloseFamily')).toHaveLength(0);
      },
    );

    it('a disabled row does not save when pressed', async () => {
      useAuth.mockReturnValue(authWith(undefined));
      getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

      const tree = await mount();
      const livesInOnlyMe = byTestId(tree, 'my-privacy-livesIn-OnlyMe')[0];
      await act(async () => livesInOnlyMe.props.onPress());

      expect(setProfileVisibility).not.toHaveBeenCalled();
    });

    it(
      'Try again re-reads via AuthContext.fetchProfile and clears the cannot-read state on '
        + 'success',
      async () => {
        useAuth.mockReturnValue(authWith(undefined));
        getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });
        mockFetchProfile.mockResolvedValue({ profileVisibility: FOUR_CLOSE_FAMILY });

        const tree = await mount();
        const retry = byTestId(tree, 'my-privacy-sections-retry')[0];
        await act(async () => retry.props.onPress());

        expect(mockFetchProfile).toHaveBeenCalledTimes(1);
        const closeAfterRetry = byTestId(tree, 'my-privacy-livesIn-CloseFamily')[0];
        expect(closeAfterRetry.props.accessibilityState.selected).toBe(true);
        expect(closeAfterRetry.props.disabled).toBe(false);
      },
    );

    it('the family group and the rest of the screen are unaffected', async () => {
      useAuth.mockReturnValue(authWith(undefined));
      getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

      const tree = await mount();

      expect(saysSomething(tree, 'Who can open my family?')).toBe(true);
      const close = byTestId(tree, 'my-privacy-family-CloseFamily')[0];
      expect(close.props.accessibilityState.selected).toBe(true);
      expect(close.props.disabled).toBe(false);
    });
  },
);

describe('picking "Who can open my family?" saves at once (FR-023, US3-2)', () => {
  beforeEach(() => {
    useAuth.mockReturnValue(authWith(FOUR_CLOSE_FAMILY));
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });
  });

  it('saves the picked value with the token, and shows what the server stored', async () => {
    setFamilyVisibility.mockResolvedValue({ status: 'saved', value: 'OnlyMe' });

    const tree = await mount();
    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    await act(async () => onlyMe.props.onPress());

    expect(setFamilyVisibility).toHaveBeenCalledWith('test-token', 'OnlyMe');
    const onlyMeAfter = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    const closeAfter = byTestId(tree, 'my-privacy-family-CloseFamily')[0];
    expect(onlyMeAfter.props.accessibilityState.selected).toBe(true);
    expect(closeAfter.props.accessibilityState.selected).toBe(false);
  });

  it('does not refresh the own profile in AuthContext after a family-visibility save', async () => {
    // Family visibility is not part of the `user` object AuthContext holds -- it lives under
    // `settings/family`, not `users/me` -- so there is nothing there for `fetchProfile` to
    // refresh (the same split the web page makes: `onSaved` is wired to its section save only).
    setFamilyVisibility.mockResolvedValue({ status: 'saved', value: 'OnlyMe' });

    const tree = await mount();
    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    await act(async () => onlyMe.props.onPress());

    expect(mockFetchProfile).not.toHaveBeenCalled();
  });

  it('on failure, says "Couldn\'t save" and re-reads so the screen shows what is actually stored', async () => {
    setFamilyVisibility.mockResolvedValue({ status: 'failed' });

    const tree = await mount();
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });

    const onlyMe = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    await act(async () => onlyMe.props.onPress());

    expect(saysSomething(tree, "Couldn't save")).toBe(true);
    // Re-read: a second call after the one on mount.
    expect(getFamilyVisibility).toHaveBeenCalledTimes(2);
    // What is ACTUALLY stored (Close family, from the re-read), not the optimistic pick.
    const closeAfter = byTestId(tree, 'my-privacy-family-CloseFamily')[0];
    const onlyMeAfter = byTestId(tree, 'my-privacy-family-OnlyMe')[0];
    expect(closeAfter.props.accessibilityState.selected).toBe(true);
    expect(onlyMeAfter.props.accessibilityState.selected).toBe(false);
  });
});

describe('picking a profile section saves every key held, not just the one changed (FR-023, US3-2)', () => {
  beforeEach(() => {
    useAuth.mockReturnValue(authWith(FOUR_CLOSE_FAMILY));
    getFamilyVisibility.mockResolvedValue({ status: 'ok', value: 'CloseFamily' });
  });

  it('calls setProfileVisibility with every key the screen currently holds', async () => {
    setProfileVisibility.mockResolvedValue({
      status: 'saved',
      values: { ...FOUR_CLOSE_FAMILY, livesIn: 'OnlyMe' },
    });

    const tree = await mount();
    const livesInOnlyMe = byTestId(tree, 'my-privacy-livesIn-OnlyMe')[0];
    await act(async () => livesInOnlyMe.props.onPress());

    expect(setProfileVisibility).toHaveBeenCalledWith('test-token', {
      livesIn: 'OnlyMe',
      birthday: 'CloseFamily',
      education: 'CloseFamily',
      work: 'CloseFamily',
    });
  });

  it('includes origins in the full set once the server reports it', async () => {
    useAuth.mockReturnValue(authWith({ ...FOUR_CLOSE_FAMILY, origins: 'CloseFamily' }));
    setProfileVisibility.mockResolvedValue({
      status: 'saved',
      values: { ...FOUR_CLOSE_FAMILY, origins: 'FamilyAndFriends' },
    });

    const tree = await mount();
    const originsPick = byTestId(tree, 'my-privacy-origins-FamilyAndFriends')[0];
    await act(async () => originsPick.props.onPress());

    expect(setProfileVisibility).toHaveBeenCalledWith('test-token', {
      livesIn: 'CloseFamily',
      birthday: 'CloseFamily',
      education: 'CloseFamily',
      work: 'CloseFamily',
      origins: 'FamilyAndFriends',
    });
  });

  it('shows what the server stored, and refreshes the own profile in AuthContext', async () => {
    setProfileVisibility.mockResolvedValue({
      status: 'saved',
      values: { ...FOUR_CLOSE_FAMILY, work: 'OnlyMe' },
    });

    const tree = await mount();
    const workOnlyMe = byTestId(tree, 'my-privacy-work-OnlyMe')[0];
    await act(async () => workOnlyMe.props.onPress());

    const workOnlyMeAfter = byTestId(tree, 'my-privacy-work-OnlyMe')[0];
    const workCloseAfter = byTestId(tree, 'my-privacy-work-CloseFamily')[0];
    expect(workOnlyMeAfter.props.accessibilityState.selected).toBe(true);
    expect(workCloseAfter.props.accessibilityState.selected).toBe(false);
    expect(mockFetchProfile).toHaveBeenCalledTimes(1);
  });

  it('on failure, says "Couldn\'t save" and re-reads via AuthContext so the screen shows what is actually stored', async () => {
    setProfileVisibility.mockResolvedValue({ status: 'failed' });
    mockFetchProfile.mockResolvedValue({
      profileVisibility: { ...FOUR_CLOSE_FAMILY, education: 'FamilyAndFriends' },
    });

    const tree = await mount();
    const educationOnlyMe = byTestId(tree, 'my-privacy-education-OnlyMe')[0];
    await act(async () => educationOnlyMe.props.onPress());

    expect(saysSomething(tree, "Couldn't save")).toBe(true);
    expect(mockFetchProfile).toHaveBeenCalledTimes(1);
    // What is ACTUALLY stored (the re-read's FamilyAndFriends), not the optimistic OnlyMe pick.
    const educationFamilyAndFriends = byTestId(tree, 'my-privacy-education-FamilyAndFriends')[0];
    const educationOnlyMeAfter = byTestId(tree, 'my-privacy-education-OnlyMe')[0];
    expect(educationFamilyAndFriends.props.accessibilityState.selected).toBe(true);
    expect(educationOnlyMeAfter.props.accessibilityState.selected).toBe(false);
  });

  it(
    'when the re-read after a failed save also fails, the group shows disabled with none '
      + 'selected and "Couldn\'t load this setting"',
    async () => {
      setProfileVisibility.mockResolvedValue({ status: 'failed' });
      mockFetchProfile.mockRejectedValue(new Error('offline'));

      const tree = await mount();
      const livesInOnlyMe = byTestId(tree, 'my-privacy-livesIn-OnlyMe')[0];
      await act(async () => livesInOnlyMe.props.onPress());

      expect(saysSomething(tree, "Couldn't load this setting — try again")).toBe(true);
      for (const key of ['livesIn', 'birthday', 'education', 'work']) {
        const closeChip = byTestId(tree, `my-privacy-${key}-CloseFamily`)[0];
        const onlyMeChip = byTestId(tree, `my-privacy-${key}-OnlyMe`)[0];
        expect(closeChip.props.accessibilityState.selected).toBe(false);
        expect(closeChip.props.disabled).toBe(true);
        expect(onlyMeChip.props.disabled).toBe(true);
      }

      // Retry re-reads and, on success, clears the cannot-read state.
      mockFetchProfile.mockResolvedValue({ profileVisibility: FOUR_CLOSE_FAMILY });
      const retry = byTestId(tree, 'my-privacy-sections-retry')[0];
      await act(async () => retry.props.onPress());

      const closeAfterRetry = byTestId(tree, 'my-privacy-livesIn-CloseFamily')[0];
      expect(closeAfterRetry.props.accessibilityState.selected).toBe(true);
      expect(closeAfterRetry.props.disabled).toBe(false);
    },
  );

  it('a disabled profile-section choice does not save when pressed', async () => {
    setProfileVisibility.mockResolvedValue({ status: 'failed' });
    mockFetchProfile.mockRejectedValue(new Error('offline'));

    const tree = await mount();
    const livesInOnlyMe = byTestId(tree, 'my-privacy-livesIn-OnlyMe')[0];
    await act(async () => livesInOnlyMe.props.onPress());
    setProfileVisibility.mockClear();

    const birthdayOnlyMe = byTestId(tree, 'my-privacy-birthday-OnlyMe')[0];
    await act(async () => birthdayOnlyMe.props.onPress());

    expect(setProfileVisibility).not.toHaveBeenCalled();
  });
});
