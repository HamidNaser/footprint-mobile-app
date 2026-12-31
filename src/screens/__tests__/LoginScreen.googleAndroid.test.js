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
jest.mock('expo-auth-session/providers/facebook', () => ({ useAuthRequest: () => [null, null, jest.fn()] }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: { androidClientId: 'fake-android-client-id' },
  isGoogleOAuthConfigured: jest.fn(() => true),
  GOOGLE_SCOPES: [],
}));
jest.mock('../../components/auth/ForgotPasswordModal', () => () => null);
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: jest.fn() } }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Platform, Text } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import NetInfo from '@react-native-community/netinfo';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';
import { isGoogleOAuthConfigured } from '../../config/oauth.config';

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
    NetInfo.fetch.mockResolvedValue({ isConnected: true });
    isGoogleOAuthConfigured.mockReturnValue(true);
    originalOS = Platform.OS;
    Platform.OS = 'android';
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { Platform.OS = originalOS; jest.restoreAllMocks(); });

  it('gives Google the Android client id from the config', async () => {
    await renderLogin({ login: jest.fn(), register: jest.fn(), loginWithGoogle: jest.fn() });
    expect(Google.useAuthRequest).toHaveBeenCalledWith(expect.objectContaining({ androidClientId: 'fake-android-client-id' }));
  });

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
    // 074 T055a fix round 2: showAlert now also passes { cancelable: false } on native (lower-
    // severity item a) -- same notice, same function, one more argument.
    expect(Alert.alert).toHaveBeenCalledWith(
      CANCELLED, expect.any(String), undefined, { cancelable: false },
    );
  });
});

describe('LoginScreen: Continue with Google when it does not work (US2)', () => {
  let originalOS;
  const AUTH = () => ({ login: jest.fn(), register: jest.fn(), loginWithGoogle: jest.fn() });
  const NOT_AVAILABLE = 'Google sign-in is not available yet.';
  const CANCELLED_MSG = 'Google sign-in was cancelled.';
  const DID_NOT_WORK = 'Google sign-in did not work. Please try again.';
  const OFFLINE = 'Cannot connect to the server. Please check your connection and try again.';
  const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
  const shows = (tree, s) => texts(tree).some((t) => t.includes(s));
  beforeEach(() => {
    jest.clearAllMocks();
    NetInfo.fetch.mockResolvedValue({ isConnected: true });
    isGoogleOAuthConfigured.mockReturnValue(true);
    originalOS = Platform.OS;
    Platform.OS = 'android';
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { Platform.OS = originalOS; jest.restoreAllMocks(); });

  it('not configured: plain message only, no alert, no developer text, no spinner, prompt not called', async () => {
    isGoogleOAuthConfigured.mockReturnValue(false);
    const { tree, promptAsync } = await renderLogin(AUTH());
    await press(tree, 'Continue with Google');
    expect(shows(tree, NOT_AVAILABLE)).toBe(true);
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(texts(tree).join('|')).not.toMatch(/Not Configured|Cloud Console|oauth\.config/);
    expect(shows(tree, 'Signing in...')).toBe(false);
    expect(promptAsync).not.toHaveBeenCalled();
  });

  it.each(['dismiss', 'cancel'])('a %s response says cancelled, clears the spinner, signs nobody in', async (type) => {
    const auth = AUTH();
    const { tree } = await renderLogin(auth, { type });
    expect(shows(tree, CANCELLED_MSG)).toBe(true);
    expect(shows(tree, 'Signing in...')).toBe(false);
    expect(auth.loginWithGoogle).not.toHaveBeenCalled();
  });

  it('an error response says did not work and clears the spinner', async () => {
    const { tree } = await renderLogin(AUTH(), { type: 'error', error: new Error('redirect_uri_mismatch') });
    expect(shows(tree, DID_NOT_WORK)).toBe(true);
    expect(shows(tree, 'redirect_uri_mismatch')).toBe(false);
    expect(shows(tree, 'Signing in...')).toBe(false);
  });

  it('a refused sign-in shows the plain sentence, never the server text', async () => {
    const auth = AUTH();
    auth.loginWithGoogle.mockRejectedValue(new Error('Invalid Google token'));
    const { tree } = await renderLogin(auth, success);
    expect(shows(tree, DID_NOT_WORK)).toBe(true);
    expect(shows(tree, 'Invalid Google token')).toBe(false);
    expect(shows(tree, 'Signing in...')).toBe(false);
  });

  it('a missing access token says did not work and clears the spinner', async () => {
    const auth = AUTH();
    const { tree } = await renderLogin(auth, { type: 'success', authentication: {} });
    expect(shows(tree, DID_NOT_WORK)).toBe(true);
    expect(shows(tree, 'No access token')).toBe(false);
    expect(auth.loginWithGoogle).not.toHaveBeenCalled();
    expect(shows(tree, 'Signing in...')).toBe(false);
  });

  it('no network while signing in shows the offline sentence and clears the spinner', async () => {
    const auth = AUTH();
    auth.loginWithGoogle.mockRejectedValue(new Error('Network request failed'));
    const { tree } = await renderLogin(auth, success);
    expect(shows(tree, OFFLINE)).toBe(true);
    expect(shows(tree, 'Signing in...')).toBe(false);
  });

  it('a throw from the prompt says did not work (offline throw says offline) and clears the spinner', async () => {
    const boom = await renderLogin(AUTH(), null, jest.fn(async () => { throw new Error('boom internals'); }));
    await press(boom.tree, 'Continue with Google');
    expect(shows(boom.tree, DID_NOT_WORK)).toBe(true);
    expect(shows(boom.tree, 'boom internals')).toBe(false);
    expect(shows(boom.tree, 'Signing in...')).toBe(false);

    const off = await renderLogin(AUTH(), null, jest.fn(async () => { throw new Error('Network request failed'); }));
    await press(off.tree, 'Continue with Google');
    expect(shows(off.tree, OFFLINE)).toBe(true);
    expect(shows(off.tree, 'Signing in...')).toBe(false);
  });

  it('declining consent (access_denied) says cancelled, not did not work', async () => {
    const viaParams = await renderLogin(AUTH(), { type: 'error', params: { error: 'access_denied' }, error: new Error('x') });
    expect(shows(viaParams.tree, CANCELLED_MSG)).toBe(true);
    expect(shows(viaParams.tree, DID_NOT_WORK)).toBe(false);
    expect(shows(viaParams.tree, 'Signing in...')).toBe(false);
    const viaCode = await renderLogin(AUTH(), { type: 'error', error: { code: 'access_denied' } });
    expect(shows(viaCode.tree, CANCELLED_MSG)).toBe(true);
  });

  it('offline before opening Google: offline sentence, prompt not opened, no spinner', async () => {
    NetInfo.fetch.mockResolvedValue({ isConnected: false });
    const { tree, promptAsync } = await renderLogin(AUTH());
    await press(tree, 'Continue with Google');
    expect(shows(tree, OFFLINE)).toBe(true);
    expect(promptAsync).not.toHaveBeenCalled();
    expect(shows(tree, 'Signing in...')).toBe(false);
  });

  it.each([
    ['unknown (null)', () => NetInfo.fetch.mockResolvedValue({ isConnected: null })],
    ['a failing check', () => NetInfo.fetch.mockRejectedValue(new Error('netinfo broke'))],
  ])('network %s never blocks sign-in', async (_n, arrange) => {
    arrange();
    const { tree, promptAsync } = await renderLogin(AUTH());
    await press(tree, 'Continue with Google');
    expect(promptAsync).toHaveBeenCalledTimes(1);
    expect(shows(tree, OFFLINE)).toBe(false);
  });

  it('on web the offline pre-check is skipped so the pop-up opens inside the click (FR-011)', async () => {
    Platform.OS = 'web';
    NetInfo.fetch.mockResolvedValue({ isConnected: false });
    const { tree, promptAsync } = await renderLogin(AUTH());
    await press(tree, 'Continue with Google');
    expect(NetInfo.fetch).not.toHaveBeenCalled();
    expect(promptAsync).toHaveBeenCalledTimes(1);
  });

  it('a prompt that resolves without success clears the spinner (stuck-button fix)', async () => {
    const { tree } = await renderLogin(AUTH(), null, jest.fn(async () => ({ type: 'error' })));
    await press(tree, 'Continue with Google');
    expect(shows(tree, 'Signing in...')).toBe(false);
  });

  describe('after a successful prompt, while the hook exchanges the code', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('keeps the spinner, then gives up with did not work if no response arrives in 30 seconds', async () => {
      const { tree } = await renderLogin(AUTH(), null, jest.fn(async () => ({ type: 'success' })));
      await press(tree, 'Continue with Google');
      expect(shows(tree, 'Signing in...')).toBe(true);
      await act(async () => { jest.advanceTimersByTime(29000); });
      expect(shows(tree, 'Signing in...')).toBe(true);
      await act(async () => { jest.advanceTimersByTime(2000); });
      expect(shows(tree, 'Signing in...')).toBe(false);
      expect(shows(tree, DID_NOT_WORK)).toBe(true);
    });

    it('a response arriving in time cancels the timer', async () => {
      const auth = AUTH();
      auth.loginWithGoogle.mockResolvedValue({});
      const promptAsync = jest.fn(async () => ({ type: 'success' }));
      const { tree } = await renderLogin(auth, null, promptAsync);
      await press(tree, 'Continue with Google');
      Google.useAuthRequest.mockReturnValue([{}, success, promptAsync]);
      await act(async () => { tree.update(<LoginScreen />); });
      await act(async () => { jest.advanceTimersByTime(60000); });
      expect(shows(tree, DID_NOT_WORK)).toBe(false);
      expect(auth.loginWithGoogle).toHaveBeenCalledWith(TOKEN);
    });
  });
});
