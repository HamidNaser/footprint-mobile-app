/**
 * Feature 074 (T055, US2, fix round 1). Pins `LoginScreen.js`'s wiring of the two-step
 * sign-in challenge -- the gap a Critical review finding caught: `login()` already returned
 * `{ twoStepRequired, challenge }` (T054/T055's `AuthContext.js` work) and
 * `SecondStepSignInScreen.js` already existed (T055's own new file), but nothing in
 * `LoginScreen.js` ever showed it, so a two-step account's owner typing a correct password saw
 * nothing happen at all.
 *
 * Follows `LoginScreen.deletion.test.js`'s own conventions for this screen: mock
 * `../../context/AuthContext` wholesale (`useAuth: jest.fn()`), mock out the native/Google/
 * Facebook plumbing LoginScreen also pulls in, and drive the form with `react-test-renderer`'s
 * `onChangeText`/`onPress` directly rather than a label-matching library. `SecondStepSignInScreen`
 * is NOT mocked here -- it is rendered for real, because the point of this suite is the wiring
 * between the two screens, not either screen's own internals (those are
 * `SecondStepSignInScreen.test.js`'s job, T054, and are left unmodified by this task). Both
 * screens read `useAuth()` from the same mocked module, so one `useAuth.mockReturnValue` covers
 * `login` and `loginSecondStep` alike.
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-auth-session/providers/google', () => ({ useAuthRequest: jest.fn() }));
jest.mock('expo-auth-session/providers/facebook', () => ({ useAuthRequest: () => [null, null, jest.fn()] }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: {}, isGoogleOAuthConfigured: () => true, GOOGLE_SCOPES: [],
}));
jest.mock('../../components/auth/ForgotPasswordModal', () => () => null);
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';

async function setup(auth) {
  useAuth.mockReturnValue(auth);
  Google.useAuthRequest.mockReturnValue([{}, null, jest.fn()]);
  let tree;
  await act(async () => { tree = renderer.create(<LoginScreen />); });
  return tree;
}
const press = async (tree, label) => {
  const node = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => [].concat(t.props.children).join('').includes(label)))[0];
  await act(async () => { await node.props.onPress(); });
};
const pressId = async (tree, testID) => {
  const node = tree.root.findByProps({ testID });
  await act(async () => { await node.props.onPress(); });
};
const typeId = async (tree, testID, value) => {
  const node = tree.root.findByProps({ testID });
  await act(async () => { node.props.onChangeText(value); });
};
const fillLoginForm = async (tree) => {
  const inputs = tree.root.findAllByType(TextInput);
  await act(async () => {
    inputs.forEach((i) => {
      const p = i.props.placeholder || '';
      if (/email/i.test(p)) i.props.onChangeText('sami@example.com');
      else if (/pass/i.test(p)) i.props.onChangeText('secret-pass-1');
    });
  });
};
const textOf = (tree) => JSON.stringify(tree.toJSON());
const tryFindByTestId = (tree, testID) => {
  try { return tree.root.findByProps({ testID }); } catch { return null; }
};

describe('LoginScreen: wiring a two-step challenge to SecondStepSignInScreen (074 T055)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the code step instead of proceeding when login() returns a challenge', async () => {
    const login = jest.fn(async () => ({ twoStepRequired: true, challenge: 'chal-1' }));
    const tree = await setup({ login, register: jest.fn(), loginSecondStep: jest.fn() });

    await press(tree, 'Log in'); // switch to sign-in
    await fillLoginForm(tree);
    await press(tree, 'Log In');

    expect(login).toHaveBeenCalledWith('sami@example.com', 'secret-pass-1');
    // The code step is up, not an error and not the password form.
    expect(textOf(tree)).toContain('Enter the 6-digit code from your app');
    expect(tryFindByTestId(tree, 'second-step-code')).not.toBeNull();
    expect(tree.root.findAllByType(TextInput).some((i) => /email/i.test(i.props.placeholder || ''))).toBe(false);
  });

  it('a successful second step clears the challenge (the hand-off back to the normal sign-in flow)', async () => {
    const login = jest.fn(async () => ({ twoStepRequired: true, challenge: 'chal-9' }));
    const session = { accessToken: 'new-access', refreshToken: 'new-refresh', user: { id: 'u1' } };
    const loginSecondStep = jest.fn().mockResolvedValue(session);
    const tree = await setup({ login, register: jest.fn(), loginSecondStep });

    await press(tree, 'Log in');
    await fillLoginForm(tree);
    await press(tree, 'Log In');

    await typeId(tree, 'second-step-code', '123456');
    await pressId(tree, 'second-step-continue');

    expect(loginSecondStep).toHaveBeenCalledWith('chal-9', { code: '123456' });
    // The challenge is cleared: the code step is gone (asserting the local hand-off this screen
    // owns -- in the real app `isAuthenticated` flipping, driven by `loginSecondStep`'s own
    // `saveAuth` call, is what then swaps the navigator over to `MainTabs`).
    expect(tryFindByTestId(tree, 'second-step-code')).toBeNull();
  });

  it('"Back to log in" returns to the ordinary login screen', async () => {
    const login = jest.fn(async () => ({ twoStepRequired: true, challenge: 'chal-2' }));
    const tree = await setup({ login, register: jest.fn(), loginSecondStep: jest.fn() });

    await press(tree, 'Log in');
    await fillLoginForm(tree);
    await press(tree, 'Log In');
    expect(tryFindByTestId(tree, 'second-step-back')).not.toBeNull();

    await pressId(tree, 'second-step-back');

    expect(tryFindByTestId(tree, 'second-step-code')).toBeNull();
    expect(tree.root.findAllByType(TextInput).some((i) => /email/i.test(i.props.placeholder || ''))).toBe(true);
  });

  it('an ordinary (non-challenge) login proceeds exactly as before', async () => {
    const login = jest.fn(async () => ({ accessToken: 'x' }));
    const tree = await setup({ login, register: jest.fn(), loginSecondStep: jest.fn() });

    await press(tree, 'Log in');
    await fillLoginForm(tree);
    await press(tree, 'Log In');

    expect(tryFindByTestId(tree, 'second-step-code')).toBeNull();
    expect(tree.root.findAllByType(TextInput).some((i) => /email/i.test(i.props.placeholder || ''))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Whole-branch review fix (Important 7, FR-012 / US5 Acceptance Scenario 3): "it asks the person
// to sign in each time **and says why**." The "does not fall back to ordinary storage" half was
// built (`SecureTokenStore.js`); the "says why" half was not -- `isMemoryOnly()` had no consumer
// anywhere in `src/` outside test mocks, so the person was simply signed out on every launch
// with no explanation.
//
// Said here, on the sign-in screen, because that is the only place the consequence is actually
// met: this is the screen they are sent back to each time, and the explanation belongs next to
// the thing it explains. Read off `useAuth()` as `protectedStorageUnavailable`, settled by
// `AuthContext`'s own `loadStoredAuth` after `SecureTokenStore.migrate()` (see
// `AuthContext.secureStore.test.js`'s own block for that half).
// ---------------------------------------------------------------------------

describe('LoginScreen: says why a fresh sign-in is being asked for each time (review fix, FR-012)', () => {
  beforeEach(() => jest.clearAllMocks());

  const baseAuth = { login: jest.fn(), register: jest.fn(), loginSecondStep: jest.fn() };

  it('explains, in plain words, when protected storage could not be used', async () => {
    const tree = await setup({ ...baseAuth, protectedStorageUnavailable: true });

    const notice = tryFindByTestId(tree, 'sign-in-not-kept-notice');
    expect(notice).not.toBeNull();
    const text = textOf(tree);
    // Says both halves: that sign-in will be asked for each time, and why.
    expect(text).toMatch(/sign in each time/i);
    expect(text).toMatch(/would not let|cannot|could not/i);
    // Never the mechanism -- no "Keychain", "Keystore", "secure storage", "token".
    expect(text).not.toMatch(/keychain|keystore|token|SecureStore/i);
  });

  it('says nothing of the sort on a phone whose protected storage works', async () => {
    const tree = await setup({ ...baseAuth, protectedStorageUnavailable: false });

    expect(tryFindByTestId(tree, 'sign-in-not-kept-notice')).toBeNull();
    expect(textOf(tree)).not.toMatch(/sign in each time/i);
  });

  it('says nothing when the context does not carry the flag at all', async () => {
    const tree = await setup({ ...baseAuth });

    expect(tryFindByTestId(tree, 'sign-in-not-kept-notice')).toBeNull();
  });

  it('shows it on the sign-in side of the same screen too -- the same phone, the same consequence', async () => {
    // This screen opens on "Create an account" (`isSignUp` starts true), so the tests above
    // cover the sign-up side; "Log in" is the switch to the sign-in side, the same one the
    // two-step tests above use.
    const tree = await setup({ ...baseAuth, protectedStorageUnavailable: true });
    expect(tryFindByTestId(tree, 'sign-in-not-kept-notice')).not.toBeNull();

    await press(tree, 'Log in');

    expect(textOf(tree)).toContain('Welcome back');
    expect(tryFindByTestId(tree, 'sign-in-not-kept-notice')).not.toBeNull();
  });
});
