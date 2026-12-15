/**
 * Feature 042 (FR-031, question 042-Q1 item 6): the phone's sign-up screen carries the same
 * Terms of Use and Data & Privacy Policy links as the web's, opening the published pages.
 * They are a sign-up agreement, so the sign-in side does not show them.
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-auth-session/providers/google', () => ({ useAuthRequest: () => [{}, null, jest.fn()] }));
jest.mock('expo-auth-session/providers/facebook', () => ({ useAuthRequest: () => [null, null, jest.fn()] }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: {}, isGoogleOAuthConfigured: () => true, GOOGLE_SCOPES: [],
}));
jest.mock('../../config/web.config', () => ({
  privacyPolicyUrl: () => 'https://web.test/privacy.html',
  termsUrl: () => 'https://web.test/terms.html',
}));
jest.mock('../../components/auth/ForgotPasswordModal', () => () => null);
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Linking, Text } from 'react-native';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';

const textOf = (tree) => JSON.stringify(tree.toJSON());

async function setup() {
  useAuth.mockReturnValue({ login: jest.fn(), register: jest.fn() });
  let tree;
  await act(async () => { tree = renderer.create(<LoginScreen />); });
  return tree;
}

const pressable = (tree, label) => tree.root.findAll((n) =>
  typeof n.props.onPress === 'function'
  && n.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === label))[0];

describe('LoginScreen legal links', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Linking, 'openURL').mockImplementation(async () => true);
  });

  it('shows the agreement with both links on the sign-up side', async () => {
    const tree = await setup();
    expect(textOf(tree)).toContain('By signing up you agree to the');
    expect(pressable(tree, 'Terms of Use')).toBeTruthy();
    expect(pressable(tree, 'Data & Privacy Policy')).toBeTruthy();
  });

  it('opens the published Terms of Use page', async () => {
    const tree = await setup();
    await act(async () => { pressable(tree, 'Terms of Use').props.onPress(); });
    expect(Linking.openURL).toHaveBeenCalledWith('https://web.test/terms.html');
  });

  it('opens the published Data & Privacy Policy page', async () => {
    const tree = await setup();
    await act(async () => { pressable(tree, 'Data & Privacy Policy').props.onPress(); });
    expect(Linking.openURL).toHaveBeenCalledWith('https://web.test/privacy.html');
  });

  it('does not show the agreement on the sign-in side', async () => {
    const tree = await setup();
    await act(async () => { pressable(tree, 'Log in').props.onPress(); });
    expect(textOf(tree)).not.toContain('By signing up you agree to the');
    expect(pressable(tree, 'Terms of Use')).toBeUndefined();
  });
});
