/**
 * Feature 043 (T014): the phone's "Continue with Facebook" button signs in through
 * expo-auth-session's Facebook provider and the shared social route.
 */
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-auth-session/providers/google', () => ({ useAuthRequest: jest.fn() }));
jest.mock('expo-auth-session/providers/facebook', () => ({ useAuthRequest: jest.fn() }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: {}, isGoogleOAuthConfigured: () => true, GOOGLE_SCOPES: [],
}));
jest.mock('../../components/auth/ForgotPasswordModal', () => () => null);
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import Constants from 'expo-constants';
import * as Google from 'expo-auth-session/providers/google';
import * as Facebook from 'expo-auth-session/providers/facebook';
import LoginScreen from '../LoginScreen';
import { useAuth } from '../../context/AuthContext';

const FAKE_APP_ID = '000000000000000';
const FAKE_TOKEN = 'fake-facebook-token';
const NOT_AVAILABLE = 'Facebook sign-in is not available yet.';
const NO_EMAIL = 'FootPrint needs an email address. Please use email and password, or Google, instead.';
const INVALID = 'Facebook sign-in did not work. Please try again.';

const textOf = (tree) => JSON.stringify(tree.toJSON());
const codeError = (errorCode, status) => Object.assign(new Error(`Facebook login failed (${status})`), { errorCode, status });

let promptAsync;
async function setup({ appId = FAKE_APP_ID, fbResponse = null, loginWithFacebook = jest.fn(async () => ({})) } = {}) {
  Constants.expoConfig.extra = appId ? { facebookAppId: appId } : {};
  promptAsync = jest.fn(async () => {});
  useAuth.mockReturnValue({ login: jest.fn(), register: jest.fn(), loginWithGoogle: jest.fn(), loginWithFacebook });
  Google.useAuthRequest.mockReturnValue([{}, null, jest.fn()]);
  Facebook.useAuthRequest.mockReturnValue([{}, fbResponse, promptAsync]);
  let tree;
  await act(async () => { tree = renderer.create(<LoginScreen />); });
  return { tree, loginWithFacebook };
}
const press = async (tree, label) => {
  const node = tree.root.findAll((n) => n.props.onPress && n.findAllByType(Text).some((t) => [].concat(t.props.children).join('').includes(label)))[0];
  await act(async () => { await node.props.onPress(); });
};

describe('LoginScreen: Continue with Facebook', () => {
  beforeEach(() => { jest.clearAllMocks(); jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });

  it('asks Facebook only for public_profile and email, with the configured app id', async () => {
    await setup();
    const config = Facebook.useAuthRequest.mock.calls[0][0];
    expect(config.clientId).toBe(FAKE_APP_ID);
    expect(config.scopes).toEqual(['public_profile', 'email']);
  });

  it('re-asks for the email permission a person once declined (auth_type rerequest)', async () => {
    await setup();
    const config = Facebook.useAuthRequest.mock.calls[0][0];
    expect(config.extraParams).toEqual({ auth_type: 'rerequest' });
    expect(config.scopes).toEqual(['public_profile', 'email']);
  });

  it('keeps the button in place and opens Facebook when tapped', async () => {
    const { tree } = await setup();
    expect(textOf(tree)).toContain('Continue with Facebook');
    await press(tree, 'Continue with Facebook');
    expect(promptAsync).toHaveBeenCalledTimes(1);
    expect(textOf(tree)).not.toContain('coming soon');
  });

  it('signs in with the access token Facebook returns', async () => {
    const { loginWithFacebook } = await setup({
      fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN }, params: { access_token: FAKE_TOKEN } },
    });
    expect(loginWithFacebook).toHaveBeenCalledWith(FAKE_TOKEN);
  });

  it('takes the token from params when authentication is absent', async () => {
    const { loginWithFacebook } = await setup({ fbResponse: { type: 'success', params: { access_token: FAKE_TOKEN } } });
    expect(loginWithFacebook).toHaveBeenCalledWith(FAKE_TOKEN);
  });

  it.each(['cancel', 'dismiss'])('on %s sends nothing and shows a short friendly message, no alarm', async (type) => {
    const { tree, loginWithFacebook } = await setup({ fbResponse: { type } });
    expect(loginWithFacebook).not.toHaveBeenCalled();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(textOf(tree)).toContain('Facebook sign-in was cancelled.');
  });

  it('declining at Facebook (error access_denied) shows the grey cancelled notice and sends nothing', async () => {
    const { tree, loginWithFacebook } = await setup({
      fbResponse: { type: 'error', params: { error: 'access_denied' }, error: { code: 'access_denied' } },
    });
    expect(loginWithFacebook).not.toHaveBeenCalled();
    expect(textOf(tree)).toContain('Facebook sign-in was cancelled.');
    expect(textOf(tree)).not.toContain('did not work');
  });

  it('other error responses keep the generic message', async () => {
    const { tree, loginWithFacebook } = await setup({
      fbResponse: { type: 'error', params: { error: 'server_error' }, error: { code: 'server_error' } },
    });
    expect(loginWithFacebook).not.toHaveBeenCalled();
    expect(textOf(tree)).toContain('Facebook sign-in did not work. Please try again.');
  });

  it('a TypeError that is not a network failure is not shown as offline', async () => {
    const loginWithFacebook = jest.fn(async () => { throw new TypeError("Cannot read properties of undefined (reading 'x')"); });
    const { tree } = await setup({ fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN } }, loginWithFacebook });
    expect(textOf(tree)).toContain('Facebook sign-in did not work. Please try again.');
    expect(textOf(tree)).not.toContain('check your connection');
  });

  it('says plainly that an email address is needed when Facebook gave none', async () => {
    const loginWithFacebook = jest.fn(async () => { throw codeError('SOCIAL_EMAIL_REQUIRED', 422); });
    const { tree } = await setup({ fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN } }, loginWithFacebook });
    expect(textOf(tree)).toContain(NO_EMAIL);
    expect(textOf(tree)).not.toContain('422');
  });

  it('says it did not work when the server refuses the token', async () => {
    const loginWithFacebook = jest.fn(async () => { throw codeError('INVALID_TOKEN', 401); });
    const { tree } = await setup({ fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN } }, loginWithFacebook });
    expect(textOf(tree)).toContain(INVALID);
    expect(textOf(tree)).not.toContain('401');
  });

  it('says not available when the server is not configured', async () => {
    const loginWithFacebook = jest.fn(async () => { throw codeError('PROVIDER_NOT_CONFIGURED', 503); });
    const { tree } = await setup({ fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN } }, loginWithFacebook });
    expect(textOf(tree)).toContain(NOT_AVAILABLE);
    expect(textOf(tree)).not.toContain('503');
  });

  it('shows no raw error or status code for an unknown failure', async () => {
    const loginWithFacebook = jest.fn(async () => { throw codeError(undefined, 500); });
    const { tree } = await setup({ fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN } }, loginWithFacebook });
    expect(textOf(tree)).toContain(INVALID);
    // '500' itself appears in the tree as a font weight, so check the raw message instead.
    expect(textOf(tree)).not.toContain('Facebook login failed');
  });

  it('shows the offline message, not the raw error, when there is no network', async () => {
    const loginWithFacebook = jest.fn(async () => { throw new TypeError('Network request failed'); });
    const { tree } = await setup({ fbResponse: { type: 'success', authentication: { accessToken: FAKE_TOKEN } }, loginWithFacebook });
    expect(textOf(tree)).not.toContain('Network request failed');
    expect(textOf(tree)).toContain('check your connection');
  });

  it('without an app id: the button still shows, a tap says not available and sends no request', async () => {
    const { tree, loginWithFacebook } = await setup({ appId: null });
    expect(() => Facebook.useAuthRequest.mock.calls[0][0]).not.toThrow();
    expect(textOf(tree)).toContain('Continue with Facebook');
    await press(tree, 'Continue with Facebook');
    expect(promptAsync).not.toHaveBeenCalled();
    expect(loginWithFacebook).not.toHaveBeenCalled();
    expect(textOf(tree)).toContain(NOT_AVAILABLE);
  });
});
