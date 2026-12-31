/**
 * Feature 042 (T034): a sign-in that cancels a pending deletion says so; a registration
 * for an address whose deletion is pending shows the 409 in words.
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
import { Alert, Text, TextInput } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';

const CANCELLED = 'Your account deletion was cancelled';
const textOf = (tree) => JSON.stringify(tree.toJSON());

async function setup(auth, googleResponse = null) {
  useAuth.mockReturnValue(auth);
  Google.useAuthRequest.mockReturnValue([{}, googleResponse, jest.fn()]);
  let tree;
  await act(async () => { tree = renderer.create(<LoginScreen />); });
  return tree;
}
const press = async (tree, label) => {
  const node = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => [].concat(t.props.children).join('').includes(label)))[0];
  await act(async () => { await node.props.onPress(); });
};
const fill = async (tree) => {
  const inputs = tree.root.findAllByType(TextInput);
  await act(async () => {
    inputs.forEach((i) => {
      const p = i.props.placeholder || '';
      if (/email/i.test(p)) i.props.onChangeText('sami@example.com');
      else if (/pass/i.test(p)) i.props.onChangeText('secret-pass-1');
      else if (/name/i.test(p)) i.props.onChangeText('Sami');
    });
  });
};

describe('LoginScreen and a pending deletion', () => {
  beforeEach(() => { jest.clearAllMocks(); jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });

  it('says the deletion was cancelled after a password sign-in that cancelled it', async () => {
    const login = jest.fn(async () => ({ deletionCancelled: true }));
    const tree = await setup({ login, register: jest.fn() });
    await press(tree, 'Log in'); // switch to sign-in
    await fill(tree);
    await press(tree, 'Log In');
    expect(login).toHaveBeenCalled();
    // 074 T055a fix round 2: showAlert now also passes { cancelable: false } on native (lower-
    // severity item a) -- same notice, same function, one more argument.
    expect(Alert.alert).toHaveBeenCalledWith(
      CANCELLED, expect.any(String), undefined, { cancelable: false },
    );
  });

  it('says nothing special for an ordinary sign-in', async () => {
    const login = jest.fn(async () => ({ accessToken: 'x' }));
    const tree = await setup({ login, register: jest.fn() });
    await press(tree, 'Log in');
    await fill(tree);
    await press(tree, 'Log In');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('says it after a Google sign-in that cancelled the deletion', async () => {
    const loginWithGoogle = jest.fn(async () => ({ deletionCancelled: true }));
    await setup({ login: jest.fn(), register: jest.fn(), loginWithGoogle },
      { type: 'success', authentication: { accessToken: 'g' } });
    expect(loginWithGoogle).toHaveBeenCalledWith('g');
    expect(Alert.alert).toHaveBeenCalledWith(
      CANCELLED, expect.any(String), undefined, { cancelable: false },
    );
  });

  it('shows the pending-deletion answer from registration in words', async () => {
    const msg = 'This address belongs to an account whose deletion can be cancelled by signing in.';
    const register = jest.fn(async () => { throw Object.assign(new Error(msg), { code: 'AccountDeletionPending' }); });
    const tree = await setup({ login: jest.fn(), register });
    await fill(tree);
    await press(tree, 'Create Account');
    expect(textOf(tree)).toContain('cancelled by signing in');
  });
});
