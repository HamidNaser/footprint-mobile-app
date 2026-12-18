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
const mockNote = jest.fn();
const mockDismiss = jest.fn();
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { email: 'a@b.c' }, accessToken: 'tok', logout: mockLogout,
    noteDeletionScheduled: mockNote, dismissDeletionScheduled: mockDismiss,
  }),
}));
const mockTriggerSync = jest.fn(async () => ({ success: true }));
jest.mock('../../context', () => ({ useSync: () => ({ triggerSync: mockTriggerSync }) }));

const mockCounts = { journal: 3, media: 0, queue: 0, drafts: 2 };
let mockCountFails = false;
const mockSql = [];
jest.mock('../../database', () => ({
  getDatabase: async () => ({
    getFirstAsync: async (sql) => {
      mockSql.push(sql);
      if (mockCountFails) throw new Error('db locked');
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
  getDeletionProofOptions: (...a) => mockProofOptions(...a),
  AccountDeletionResult: { PENDING: 'pending', PROOF_FAILED: 'ProofFailed', HIDE_FAILED: 'HideFailed', NETWORK: 'network' },
}));
const mockProofOptions = jest.fn();
let mockWipeImpl;
const mockWipe = jest.fn((...a) => mockWipeImpl(...a));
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

let mockNav;
async function mount() {
  let r;
  mockNav = { goBack: jest.fn(), setOptions: jest.fn() };
  await act(async () => {
    r = TestRenderer.create(<DeleteAccountScreen navigation={mockNav} />);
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
  mockCountFails = false;
  mockSql.length = 0;
  mockProofOptions.mockResolvedValue({ ok: false });
  mockWipeImpl = async () => ({ complete: true, failures: [] });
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

async function submitPassword(r) {
  await toProof(r);
  await act(async () => { byId(r, 'password').props.onChangeText('pw'); });
  await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
  await act(async () => { await byId(r, 'confirm').props.onPress(); });
}

test('success wipes the phone at once, shows the date, and signs out only on Go to sign in', async () => {
  mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: '26 December 2026' });
  const r = await mount();
  await submitPassword(r);
  expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({
    accessToken: 'tok', proof: { password: 'pw' },
  }));
  expect(mockWipe).toHaveBeenCalledTimes(1);
  expect(mockWipe.mock.calls[0][0].logout).not.toBe(mockLogout);
  expect(mockLogout).not.toHaveBeenCalled();
  expect(texts(r)).toMatch(/26 December 2026/);
  expect(texts(r)).toMatch(/This phone has been wiped/);
  await act(async () => { await byId(r, 'finish').props.onPress(); });
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

test('the wipe deferred logout step does nothing; the real one runs on finish', async () => {
  mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: 'd' });
  const r = await mount();
  await submitPassword(r);
  await mockWipe.mock.calls[0][0].logout();
  expect(mockLogout).not.toHaveBeenCalled();
});

test.each([
  ['an incomplete wipe', async () => ({ complete: false, failures: ['clearAllMedia'] })],
  ['a wipe that throws', async () => { throw new Error('boom'); }],
])('%s does not claim the phone is wiped, still shows the date and still signs out', async (_n, impl) => {
  mockWipeImpl = impl;
  mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: '26 December 2026' });
  const r = await mount();
  await submitPassword(r);
  expect(texts(r)).toMatch(/26 December 2026/);
  expect(texts(r)).not.toMatch(/has been wiped/);
  await act(async () => { await byId(r, 'finish').props.onPress(); });
  expect(mockLogout).toHaveBeenCalledTimes(1);
});

test('a sign-out that throws does not leave the person stuck', async () => {
  mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: 'd' });
  mockLogout.mockRejectedValueOnce(new Error('x'));
  const r = await mount();
  await submitPassword(r);
  await act(async () => { await byId(r, 'finish').props.onPress(); });
  expect(mockLogout).toHaveBeenCalledTimes(1);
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

test('unsaved means any journal entry that is not synced', async () => {
  await mount();
  const q = mockSql.find((x) => x.includes('journal_entries'));
  expect(q).toMatch(/sync_status/);
  expect(q).toMatch(/!=\s*'synced'/);
});

test('a failed count query says it could not check, never 0', async () => {
  mockCountFails = true;
  const r = await mount();
  expect(texts(r)).toMatch(/could not check/i);
  expect(texts(r)).toMatch(/sync first to be safe/i);
  expect(texts(r)).not.toMatch(/0 memories/);
  expect(r.root.findAllByProps({ testID: 'sync-now' }).length).toBeGreaterThan(0);
});

test.each([
  ['HideFailed', /could not complete the request/],
  ['network', /No connection/],
])('%s shows its own message and changes nothing', async (code, re) => {
  mockRequest.mockResolvedValue({ ok: false, result: code });
  const r = await mount();
  await submitPassword(r);
  expect(texts(r)).toMatch(re);
  expect(mockWipe).not.toHaveBeenCalled();
});

test('a rejected Google token is cleared, so it cannot be sent again', async () => {
  mockRequest.mockResolvedValue({ ok: false, result: 'ProofFailed' });
  mockGoogleResponse = { type: 'success', authentication: { accessToken: 'gtok' } };
  const r = await mount();
  await toProof(r);
  await act(async () => { byId(r, 'use-google').props.onPress(); });
  await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
  await act(async () => { await byId(r, 'confirm').props.onPress(); });
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(byId(r, 'confirm').props.disabled).toBe(true);
});

test('a Google error response shows a message and sends nothing', async () => {
  const r = await mount();
  await toProof(r);
  await act(async () => { byId(r, 'use-google').props.onPress(); });
  mockGoogleResponse = { type: 'error' }; // Google answers after the person taps
  await act(async () => {
    r.update(<DeleteAccountScreen navigation={{ goBack: jest.fn() }} />);
  });
  expect(texts(r)).toMatch(/Google sign-in did not work/);
  expect(mockRequest).not.toHaveBeenCalled();
});

test('the switch moves between password and Google', async () => {
  const r = await mount();
  await toProof(r);
  await act(async () => { byId(r, 'use-google').props.onPress(); });
  expect(r.root.findAllByProps({ testID: 'password' }).length).toBe(0);
  expect(byId(r, 'google-signin')).toBeTruthy();
  await act(async () => { byId(r, 'use-password').props.onPress(); });
  expect(byId(r, 'password')).toBeTruthy();
});

describe('proof options from Auth', () => {
  test('a person with a password and Google gets the password field and the switch', async () => {
    mockProofOptions.mockResolvedValue({ ok: true, password: true, providers: ['google'] });
    const r = await mount();
    await toProof(r);
    await flush();
    expect(byId(r, 'password')).toBeTruthy();
    expect(byId(r, 'use-google')).toBeTruthy();
  });

  test('a person with only a password gets no Google switch', async () => {
    mockProofOptions.mockResolvedValue({ ok: true, password: true, providers: [] });
    const r = await mount();
    await toProof(r);
    await flush();
    expect(byId(r, 'password')).toBeTruthy();
    expect(r.root.findAllByProps({ testID: 'use-google' }).length).toBe(0);
  });

  test('a person with no password is never asked for one, and cannot switch to it', async () => {
    mockProofOptions.mockResolvedValue({ ok: true, password: false, providers: ['google'] });
    const r = await mount();
    await toProof(r);
    await flush();
    expect(r.root.findAllByProps({ testID: 'password' }).length).toBe(0);
    expect(r.root.findAllByProps({ testID: 'use-password' }).length).toBe(0);
    expect(byId(r, 'google-signin')).toBeTruthy();
  });

  test('a Google-only person on Android is told to sign in on the web', async () => {
    Platform.OS = 'android';
    mockProofOptions.mockResolvedValue({ ok: true, password: false, providers: ['google'] });
    const r = await mount();
    await toProof(r);
    await flush();
    expect(r.root.findAllByProps({ testID: 'password' }).length).toBe(0);
    expect(r.root.findAllByProps({ testID: 'google-signin' }).length).toBe(0);
    expect(texts(r)).toMatch(/sign in on the web to delete/i);
    expect(texts(r)).not.toMatch(/Use your password/);
    expect(byId(r, 'confirm').props.disabled).toBe(true);
  });

  test('asks Auth with the access token when the proof step opens', async () => {
    const r = await mount();
    await toProof(r);
    await flush();
    expect(mockProofOptions).toHaveBeenCalledWith({ accessToken: 'tok' });
  });
});


describe('final review fixes', () => {
  test('I-2: success records the date above the navigator, so a sign-out cannot take it away', async () => {
    mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueAt: '2026-12-26T00:00:00Z', dueDateLocal: '26 December 2026' });
    const r = await mount();
    await submitPassword(r);
    expect(mockNote).toHaveBeenCalledWith({ dueAt: '2026-12-26T00:00:00Z', dueDateLocal: '26 December 2026', wiped: true });
    expect(texts(r)).toMatch(/26 December 2026/);
  });

  test('I-2: an incomplete wipe is recorded as such', async () => {
    mockWipeImpl = async () => ({ complete: false, failures: ['x'] });
    mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueAt: 'a', dueDateLocal: 'b' });
    const r = await mount();
    await submitPassword(r);
    expect(mockNote).toHaveBeenCalledWith({ dueAt: 'a', dueDateLocal: 'b', wiped: false });
  });

  test('I-2: Go to sign in dismisses the recorded date and signs out', async () => {
    mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: 'd' });
    const r = await mount();
    await submitPassword(r);
    await act(async () => { await byId(r, 'finish').props.onPress(); });
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  test('M-4: the done step turns the back gesture off', async () => {
    mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: 'd' });
    const r = await mount();
    await submitPassword(r);
    expect(mockNav.setOptions).toHaveBeenCalledWith(expect.objectContaining({ gestureEnabled: false }));
  });

  test('M-2: the done step does not claim the email was sent', async () => {
    mockRequest.mockResolvedValue({ ok: true, result: 'pending', dueDateLocal: 'd' });
    const r = await mount();
    await submitPassword(r);
    expect(texts(r)).not.toMatch(/we have emailed you/);
    expect(texts(r)).toMatch(/emailing you this date/);
  });

  test('M-1: the warning says the phone is wiped straight away, not after 14 days', async () => {
    const r = await mount();
    const t = texts(r);
    expect(t).toMatch(/Straight away[^.]*this phone is wiped/);
    expect(t).not.toMatch(/After 14 days[^.]*this phone is wiped/);
  });

  test('M-3: Back on the proof step returns to the warning, not out of the flow', async () => {
    const r = await mount();
    await toProof(r);
    await act(async () => { byId(r, 'back').props.onPress(); });
    expect(mockNav.goBack).not.toHaveBeenCalled();
    expect(byId(r, 'continue')).toBeTruthy();
    await act(async () => { byId(r, 'back').props.onPress(); });
    expect(mockNav.goBack).toHaveBeenCalledTimes(1);
  });

  test('prototype (b)2: a wrong proof is shown in the proof step, under the password', async () => {
    mockRequest.mockResolvedValue({ ok: false, result: 'ProofFailed' });
    const r = await mount();
    await submitPassword(r);
    const t = texts(r);
    expect(t.indexOf('did not match')).toBeGreaterThan(-1);
    expect(t.indexOf('did not match')).toBeLessThan(t.indexOf('2 · TYPE DELETE'));
  });

  test('M-6: inputs are labelled, Confirm reports disabled, placeholders use the app colour', async () => {
    const r = await mount();
    await toProof(r);
    expect(byId(r, 'password').props.accessibilityLabel).toBeTruthy();
    expect(byId(r, 'typed').props.accessibilityLabel).toBeTruthy();
    expect(byId(r, 'password').props.placeholderTextColor).toBe('#999999'); // 059: the same colour, spelled as the palette spells it
    expect(byId(r, 'typed').props.placeholderTextColor).toBe('#999999'); // 059: the same colour, spelled as the palette spells it
    expect(byId(r, 'confirm').props.accessibilityState).toEqual({ disabled: true });
    await act(async () => { byId(r, 'password').props.onChangeText('pw'); });
    await act(async () => { byId(r, 'typed').props.onChangeText('DELETE'); });
    expect(byId(r, 'confirm').props.accessibilityState).toEqual({ disabled: false });
  });

  test('I-6: the unsaved warning uses the app warning colour, nothing copied from the prototype', async () => {
    const { StyleSheet, Text } = require('react-native');
    const r = await mount();
    const title = r.root.findAll((n) => n.type === Text && leaves(n.props.children).join('') === 'Not saved to FootPrint yet')[0];
    expect(StyleSheet.flatten(title.props.style).color).toBe('#ff9500'); // 059: same colour, palette spelling
    const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'DeleteAccountScreen.js'), 'utf8');
    ['#8A5A00', '#FFF8E6', '#FFE2A3', '#FFF8E1', '#FFE082', '#5D4037'].forEach((c) => expect(src).not.toContain(c));
  });
});
