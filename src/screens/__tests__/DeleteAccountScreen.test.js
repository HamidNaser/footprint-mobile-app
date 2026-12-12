/**
 * 042 T029 -- the phone's Delete my account screen.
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

const mockLogout = jest.fn(async () => undefined);
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'a@b.c' }, accessToken: 'tok', logout: mockLogout }),
}));
const mockTriggerSync = jest.fn(async () => ({ success: true }));
jest.mock('../../context', () => ({ useSync: () => ({ triggerSync: mockTriggerSync }) }));

const mockCounts = { journal: 3, media: 0, queue: 0, drafts: 2 };
jest.mock('../../database', () => ({
  getDatabase: async () => ({
    getFirstAsync: async (sql) => {
      if (sql.includes('journal_entries')) return { count: mockCounts.journal };
      if (sql.includes('media_queue')) return { count: mockCounts.media };
      if (sql.includes('sync_queue')) return { count: mockCounts.queue };
      if (sql.includes('capture_drafts')) return { count: mockCounts.drafts };
      return { count: 0 };
    },
  }),
}));

const mockRequest = jest.fn();
jest.mock('../../api/AccountApi', () => ({
  __esModule: true,
  requestAccountDeletion: (...a) => mockRequest(...a),
  AccountDeletionResult: { PENDING: 'pending', PROOF_FAILED: 'ProofFailed', HIDE_FAILED: 'HideFailed', NETWORK: 'network' },
}));
const mockWipe = jest.fn(async () => ({ complete: true, failures: [] }));
jest.mock('../../services/AccountWipe', () => ({ wipeLocalAccount: (...a) => mockWipe(...a) }));

const mockPrompt = jest.fn(async () => undefined);
let mockGoogleResponse = null;
jest.mock('expo-auth-session/providers/google', () => ({
  useAuthRequest: () => [{ ready: true }, mockGoogleResponse, mockPrompt],
}));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));

import DeleteAccountScreen from '../DeleteAccountScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

async function mount() {
  let r;
  await act(async () => {
    r = TestRenderer.create(<DeleteAccountScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();
  return r;
}
async function toProof(r) {
  await act(async () => { byId(r, 'continue').props.onPress(); });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGoogleResponse = null;
  Object.assign(mockCounts, { journal: 3, media: 0, queue: 0, drafts: 2 });
  Platform.OS = 'ios';
});

test('explains what happens and warns with the counts', async () => {
  const r = await mount();
  const t = texts(r);
  expect(t).toMatch(/signed out/);
  expect(t).toMatch(/14 days/);
  expect(t).toMatch(/erased for good/);
  expect(t).toMatch(/relative who has died/);
  expect(t).toMatch(/3 memories have not uploaded yet/);
  expect(t).toMatch(/2 drafts were never saved/);
});

test('no warning when nothing is unsaved', async () => {
  Object.assign(mockCounts, { journal: 0, drafts: 0 });
  const r = await mount();
  expect(texts(r)).not.toMatch(/have not uploaded/);
});

test('Sync now uses the existing sync action', async () => {
  const r = await mount();
  await act(async () => { await byId(r, 'sync-now').props.onPress(); });
  expect(mockTriggerSync).toHaveBeenCalledWith({ force: true });
});

test('Confirm stays disabled until a password and DELETE are given', async () => {
  const r = await mount();
  await toProof(r);
  expect(byId(r, 'confirm').props.disabled).toBe(true);
  await act(async () => { byId(r, 'password').props.onChangeText('pw'); });
  await act(async () => { byId(r, 'typed').props.onChangeText('delete'); });
  expect(byId(r, 'confirm').props.disabled).toBe(true);
  await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
  expect(byId(r, 'confirm').props.disabled).toBe(false);
});

test('success shows the date, then wipes with the app logout', async () => {
  mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: '26 December 2026' });
  const r = await mount();
  await toProof(r);
  await act(async () => { byId(r, 'password').props.onChangeText('pw'); });
  await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
  await act(async () => { await byId(r, 'confirm').props.onPress(); });
  expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({
    accessToken: 'tok', proof: { password: 'pw' },
  }));
  expect(texts(r)).toMatch(/26 December 2026/);
  expect(mockWipe).not.toHaveBeenCalled();
  await act(async () => { await byId(r, 'finish').props.onPress(); });
  expect(mockWipe).toHaveBeenCalledWith({ logout: mockLogout });
});

test('a wrong password changes nothing and says so', async () => {
  mockRequest.mockResolvedValue({ ok: false, result: 'ProofFailed' });
  const r = await mount();
  await toProof(r);
  await act(async () => { byId(r, 'password').props.onChangeText('bad'); });
  await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
  await act(async () => { await byId(r, 'confirm').props.onPress(); });
  expect(texts(r)).toMatch(/did not match/);
  expect(mockWipe).not.toHaveBeenCalled();
});

test('Google proof on iOS sends the provider token', async () => {
  mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: 'x' });
  mockGoogleResponse = { type: 'success', authentication: { accessToken: 'gtok' } };
  const r = await mount();
  await toProof(r);
  await act(async () => { byId(r, 'use-google').props.onPress(); });
  await flush();
  await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
  await act(async () => { await byId(r, 'confirm').props.onPress(); });
  expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({
    proof: { provider: 'google', providerToken: 'gtok' },
  }));
});

test('on Android the Google proof is unavailable', async () => {
  Platform.OS = 'android';
  const r = await mount();
  await toProof(r);
  expect(r.root.findAllByProps({ testID: 'use-google' }).length).toBe(0);
  expect(texts(r)).toMatch(/Google sign-in is not available on Android yet/);
  expect(texts(r)).toMatch(/password or sign in on the web/);
});
