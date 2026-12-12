/**
 * Feature 045 (T003): Continue with Google on Android, the success path.
 * The screen only hands Google's access token to loginWithGoogle; the server decides
 * whether that creates an account or signs in to an existing one.
 * T004 extends this file: drive the mocked `response` with renderLogin(auth, response).
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-auth-session/providers/google', () => ({ useAuthRequest: jest.fn() }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: { androidClientId: 'fake-android-client-id' },
  isGoogleOAuthConfigured: () => true,
  GOOGLE_SCOPES: [],
}));
jest.mock('../../components/auth/ForgotPasswordModal', () => () => null);
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Platform, Text } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';

const TOKEN = 'fake-google-access-token';
const CANCELLED = 'Your account deletion was cancelled';

// Renders the screen on Android with the given auth context and Google response.
async function renderLogin(auth, googleResponse = null, promptAsync = jest.fn(async () => {})) {
  useAuth.mockReturnValue(auth);
  Google.useAuthRequest.mockReturnValue([{}, googleResponse, promptAsync]);
  let tree;
  await act(async () => { tree = renderer.create(<LoginScreen />); });
  return { tree, promptAsync };
}
const press = async (tree, label) => {
  const node = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => [].concat(t.props.children).join('').includes(label)))[0];
  await act(async () => { await node.props.onPress(); });
};
const success = { type: 'success', authentication: { accessToken: TOKEN } };

describe('LoginScreen: Continue with Google on Android (success path)', () => {
  let originalOS;
  beforeEach(() => {
    jest.clearAllMocks();
    originalOS = Platform.OS;
    Platform.OS = 'android';
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { Platform.OS = originalOS; jest.restoreAllMocks(); });

  it('opens the Google prompt when Continue with Google is tapped', async () => {
    const { tree, promptAsync } = await renderLogin({ login: jest.fn(), register: jest.fn(), loginWithGoogle: jest.fn() });
    await press(tree, 'Continue with Google');
    expect(promptAsync).toHaveBeenCalledTimes(1);
  });

  it('signs in with exactly the access token Google returned', async () => {
    const loginWithGoogle = jest.fn(async () => ({ accessToken: 'ours' }));
    await renderLogin({ login: jest.fn(), register: jest.fn(), loginWithGoogle }, success);
    expect(loginWithGoogle).toHaveBeenCalledTimes(1);
    expect(loginWithGoogle).toHaveBeenCalledWith(TOKEN);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('a new account and an existing account are the same single call: the server decides', async () => {
    const login = jest.fn();
    const register = jest.fn();
    const loginWithGoogle = jest.fn(async () => ({ accessToken: 'ours' }));
    await renderLogin({ login, register, loginWithGoogle }, success);
    expect(loginWithGoogle).toHaveBeenCalledWith(TOKEN);
    expect(register).not.toHaveBeenCalled();
    expect(login).not.toHaveBeenCalled();
  });

  it('says the deletion was cancelled when the Google sign-in cancelled a pending deletion (FR-009)', async () => {
    const loginWithGoogle = jest.fn(async () => ({ deletionCancelled: true }));
    await renderLogin({ login: jest.fn(), register: jest.fn(), loginWithGoogle }, success);
    expect(Alert.alert).toHaveBeenCalledWith(CANCELLED, expect.any(String));
  });
});
