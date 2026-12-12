/**
 * 045 T007 -- account deletion's "Sign in with Google again" on Android follows
 * isGoogleOAuthConfigured() instead of being hard-off on Android (FR-008, US3).
 */
jest.setTimeout(30000);

import React from 'react';
import { Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => ReactLib.createElement(Text, null, name ?? '') };
});
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { email: 'a@b.c' }, accessToken: 'tok', logout: jest.fn(),
    noteDeletionScheduled: jest.fn(), dismissDeletionScheduled: jest.fn(),
  }),
}));
jest.mock('../../context', () => ({ useSync: () => ({ triggerSync: jest.fn() }) }));
jest.mock('../../database', () => ({
  getDatabase: async () => ({ getFirstAsync: async () => ({ count: 0 }) }),
}));
const mockProofOptions = jest.fn();
jest.mock('../../api/AccountApi', () => ({
  __esModule: true,
  requestAccountDeletion: jest.fn(),
  getDeletionProofOptions: (...a) => mockProofOptions(...a),
  AccountDeletionResult: { PENDING: 'pending', PROOF_FAILED: 'ProofFailed', HIDE_FAILED: 'HideFailed', NETWORK: 'network' },
}));
jest.mock('../../services/AccountWipe', () => ({ wipeLocalAccount: jest.fn() }));

const mockPrompt = jest.fn(async () => undefined);
jest.mock('expo-auth-session/providers/google', () => ({
  useAuthRequest: () => [{ ready: true }, null, mockPrompt],
}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));

let mockConfigured = true;
jest.mock('../../config/oauth.config', () => ({
  googleAuthConfig: {
    expoClientId: 'fake-expo', iosClientId: 'fake-ios', androidClientId: 'fake-android', webClientId: 'fake-web',
  },
  GOOGLE_SCOPES: ['profile', 'email'],
  isGoogleOAuthConfigured: () => mockConfigured,
}));

import DeleteAccountScreen from '../DeleteAccountScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const none = (r, id) => r.root.findAllByProps({ testID: id }).length === 0;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

async function mountAtProof() {
  let r;
  await act(async () => {
    r = TestRenderer.create(<DeleteAccountScreen navigation={{ goBack: jest.fn(), setOptions: jest.fn() }} />);
  });
  await flush();
  await act(async () => { byId(r, 'continue').props.onPress(); });
  await flush();
  return r;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockConfigured = true;
  Platform.OS = 'ios';
});

test('Android with Google configured offers "Sign in with Google again" and uses the same prompt', async () => {
  Platform.OS = 'android';
  mockProofOptions.mockResolvedValue({ ok: true, password: false, providers: ['google'] });
  const r = await mountAtProof();
  expect(texts(r)).toMatch(/Sign in with Google again/);
  expect(texts(r)).not.toMatch(/not available on Android/);
  await act(async () => { byId(r, 'google-signin').props.onPress(); });
  expect(mockPrompt).toHaveBeenCalledTimes(1);
});

test('Android with Google configured, password and Google person gets the Google switch', async () => {
  Platform.OS = 'android';
  mockProofOptions.mockResolvedValue({ ok: true, password: true, providers: ['google'] });
  const r = await mountAtProof();
  expect(byId(r, 'use-google')).toBeTruthy();
});

test('Android with Google not configured still shows it unavailable', async () => {
  Platform.OS = 'android';
  mockConfigured = false;
  mockProofOptions.mockResolvedValue({ ok: true, password: false, providers: ['google'] });
  const r = await mountAtProof();
  expect(none(r, 'google-signin')).toBe(true);
  expect(texts(r)).toMatch(/Google sign-in is not available on Android yet/);
});

test('iPhone keeps offering Google again', async () => {
  mockProofOptions.mockResolvedValue({ ok: true, password: false, providers: ['google'] });
  const r = await mountAtProof();
  expect(byId(r, 'google-signin')).toBeTruthy();
  await act(async () => { byId(r, 'google-signin').props.onPress(); });
  expect(mockPrompt).toHaveBeenCalledTimes(1);
});
