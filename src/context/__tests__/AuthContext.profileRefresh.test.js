/**
 * 049 T020 (FR-007, quickstart device check 7): the person's own profile picture
 * (`user.avatarUrl`, kept in AsyncStorage and read by many screens) is refreshed from the server,
 * so it never shows a dead link.
 *
 * - On every signed-in launch, after the stored user is restored (screens show it at once).
 * - On becoming active, when the stored copy (`profileFetchedAt`) is older than 20 hours.
 * - Through ApiClient, so an expired access token is refreshed and the call retried.
 * - Offline or failed: the stored copy stays, `profileFetchedAt` does not move, and the next
 *   activation tries again.
 * - Never over a newer sign-in: an answer that arrives after a sign-out or an account switch
 *   is dropped.
 *
 * Mocked at the ApiClient boundary: `ApiClient.get` stands for the whole refresh-and-retry path.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { AppState } from 'react-native';

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
}));
jest.mock('../../api/ApiClient', () => {
  const tokenListeners = new Set();
  return {
    ApiClient: {
      get: jest.fn(),
      setTokens: jest.fn(async () => {}),
      clearTokens: jest.fn(async () => {}),
      onTokensChanged: jest.fn((l) => { tokenListeners.add(l); return () => tokenListeners.delete(l); }),
      onSessionRevoked: jest.fn(() => () => {}),
      __emitTokens: async (tokens) => { for (const l of [...tokenListeners]) await l(tokens); },
    },
  };
});
jest.mock('../../sync/SyncBootstrap', () => ({
  startSync: jest.fn(),
  stopSync: jest.fn(),
  teardownLocalData: jest.fn(async () => {}),
}));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));
jest.mock('../../services/AccountWipe', () => ({ wipeLocalAccount: jest.fn(async () => {}) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
// Not mocked here: feature 074 US5 moved the sign-in off this file's own AsyncStorage blob and
// onto SecureTokenStore (FR-012), so the two assertions below that used to read the tokens back
// out of `stored()` now read them from here instead -- the real module, backed by the global
// `expo-secure-store` mock in jest.setup.js, exercising the real migrate()/setTokens() path.
import { SecureTokenStore } from '../../storage/SecureTokenStore';
import { AuthProvider, useAuth } from '../AuthContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const KEY = '@footprint_auth';
const HOUR = 60 * 60 * 1000;
const T0 = 1_800_000_000_000;

const OLD_AVATAR = 'https://media.example/avatars/ann.jpg?exp=old';
const NEW_AVATAR = 'https://media.example/avatars/ann.jpg?exp=new';

const ann = { id: 'user-ann', email: 'ann@example.com', name: 'Ann', avatarUrl: OLD_AVATAR, _etag: '"7"' };

function seed({ user = ann, fetchedAt } = {}) {
  mockStore.set(KEY, JSON.stringify({
    user,
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    ...(fetchedAt !== undefined ? { profileFetchedAt: fetchedAt } : {}),
  }));
}
const stored = () => JSON.parse(mockStore.get(KEY) ?? 'null');

function deferred() {
  let resolve; let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

describe('AuthContext refreshes the person\'s own profile picture', () => {
  let renderer;
  let now;
  let appStateListeners;

  beforeEach(() => {
    jest.clearAllMocks();
    mockStore.clear();
    now = T0;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    appStateListeners = new Set();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, fn) => {
      if (event === 'change') appStateListeners.add(fn);
      return { remove: () => appStateListeners.delete(fn) };
    });
    global.fetch = jest.fn(async () => { throw new Error('raw fetch must not be used'); });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    act(() => { renderer?.unmount(); });
    renderer = null;
    jest.restoreAllMocks();
  });

  const mount = async () => {
    const ref = {};
    const Probe = () => { ref.auth = useAuth(); return null; };
    await act(async () => { renderer = create(<AuthProvider><Probe /></AuthProvider>); });
    await act(flush);
    return ref;
  };

  const becomeActive = async () => {
    await act(async () => {
      for (const l of [...appStateListeners]) l('background');
      for (const l of [...appStateListeners]) l('active');
      await flush();
    });
  };

  it('on a signed-in launch, shows the stored user at once and then refreshes the picture through ApiClient', async () => {
    seed({ fetchedAt: T0 - HOUR }); // fresh, yet a launch refreshes anyway
    const answer = deferred();
    ApiClient.get.mockReturnValueOnce(answer.promise);

    const ref = await mount();
    expect(ref.auth.user.avatarUrl).toBe(OLD_AVATAR); // stored copy first
    expect(ApiClient.get).toHaveBeenCalledTimes(1);
    expect(ApiClient.get.mock.calls[0][0]).toMatch(/\/users\/me$/);
    expect(global.fetch).not.toHaveBeenCalled();

    await act(async () => { answer.resolve({ id: 'user-ann', avatarUrl: NEW_AVATAR, name: 'Ann B' }); await flush(); });

    expect(ref.auth.user.avatarUrl).toBe(NEW_AVATAR);
    expect(ref.auth.user.name).toBe('Ann B');
    expect(ref.auth.user.email).toBe('ann@example.com'); // fields the server did not return are kept
    expect(stored().user.avatarUrl).toBe(NEW_AVATAR);
    expect(stored().profileFetchedAt).toBe(T0);
    // FR-012: the sign-in itself is never in this blob -- it moved to SecureTokenStore, which
    // migrate() has already carried the seeded pair into by the time the launch finishes.
    expect(await SecureTokenStore.getAccessToken()).toBe('access-1');
    expect(await SecureTokenStore.getRefreshToken()).toBe('refresh-1');
  });

  it('does not ask while signed out', async () => {
    await mount();
    await becomeActive();
    expect(ApiClient.get).not.toHaveBeenCalled();
  });

  it('on becoming active with a copy older than 20 hours, refreshes it', async () => {
    seed({ fetchedAt: T0 });
    ApiClient.get.mockResolvedValueOnce({ id: 'user-ann', avatarUrl: OLD_AVATAR }); // the launch
    const ref = await mount();
    expect(stored().profileFetchedAt).toBe(T0);

    now = T0 + 20 * HOUR + 1;
    ApiClient.get.mockResolvedValueOnce({ id: 'user-ann', avatarUrl: NEW_AVATAR });
    await becomeActive();

    expect(ApiClient.get).toHaveBeenCalledTimes(2);
    expect(ref.auth.user.avatarUrl).toBe(NEW_AVATAR);
    expect(stored().user.avatarUrl).toBe(NEW_AVATAR);
    expect(stored().profileFetchedAt).toBe(T0 + 20 * HOUR + 1);
  });

  it('on becoming active with a copy 20 hours old or newer, does not ask', async () => {
    seed({ fetchedAt: T0 });
    ApiClient.get.mockResolvedValueOnce({ id: 'user-ann', avatarUrl: OLD_AVATAR }); // the launch
    await mount();

    now = T0 + 20 * HOUR; // exactly 20 hours: not older than 20 hours
    await becomeActive();

    expect(ApiClient.get).toHaveBeenCalledTimes(1);
  });

  it('offline: keeps the stored copy, leaves profileFetchedAt alone, and tries again on the next activation', async () => {
    seed({ fetchedAt: T0 - 30 * HOUR });
    const offline = Object.assign(new Error('No internet connection'), { code: 'OFFLINE', isNetworkError: true });
    ApiClient.get.mockRejectedValueOnce(offline); // the launch
    const ref = await mount();

    expect(ref.auth.user.avatarUrl).toBe(OLD_AVATAR);
    expect(ref.auth.isAuthenticated).toBe(true);
    expect(stored().user.avatarUrl).toBe(OLD_AVATAR);
    expect(stored().profileFetchedAt).toBe(T0 - 30 * HOUR);

    ApiClient.get.mockRejectedValueOnce(offline); // still offline on the first return
    now = T0 + 1000;
    await becomeActive();
    expect(ApiClient.get).toHaveBeenCalledTimes(2);
    expect(stored().profileFetchedAt).toBe(T0 - 30 * HOUR);

    ApiClient.get.mockResolvedValueOnce({ id: 'user-ann', avatarUrl: NEW_AVATAR }); // back online
    now = T0 + 2000;
    await becomeActive();
    expect(ApiClient.get).toHaveBeenCalledTimes(3);
    expect(ref.auth.user.avatarUrl).toBe(NEW_AVATAR);
    expect(stored().profileFetchedAt).toBe(T0 + 2000);
  });

  it('an expired token: ApiClient refreshes it during the call, and both the new tokens and the new picture are kept', async () => {
    seed({ fetchedAt: T0 - 30 * HOUR });
    // ApiClient.get's own refresh-and-retry: the refreshed pair is announced (and persisted by
    // ApiClient's own setTokens(), through SecureTokenStore -- FR-012, pinned separately in
    // api/__tests__/ApiClient.secureStore.test.js) before the profile answer arrives. ApiClient
    // is mocked here, so only the state side of AuthContext's bridge is exercised.
    ApiClient.get.mockImplementationOnce(async () => {
      await ApiClient.__emitTokens({ accessToken: 'access-2', refreshToken: 'refresh-2' });
      return { id: 'user-ann', avatarUrl: NEW_AVATAR };
    });

    const ref = await mount();

    expect(global.fetch).not.toHaveBeenCalled();
    expect(ref.auth.user.avatarUrl).toBe(NEW_AVATAR);
    expect(ref.auth.accessToken).toBe('access-2');
    expect(stored().user.avatarUrl).toBe(NEW_AVATAR);
    // FR-012: the profile write must not put a token value into this blob, undoing the refresh
    // or otherwise -- this blob never carries one at all any more.
    expect(stored().accessToken).toBeUndefined();
    expect(stored().refreshToken).toBeUndefined();
  });

  it('a sign-out while the request is in flight: the answer is dropped', async () => {
    seed({ fetchedAt: T0 - 30 * HOUR });
    const answer = deferred();
    ApiClient.get.mockReturnValueOnce(answer.promise);
    const ref = await mount();

    await act(async () => { await ref.auth.logout(); });
    expect(mockStore.has(KEY)).toBe(false);

    await act(async () => { answer.resolve({ id: 'user-ann', avatarUrl: NEW_AVATAR }); await flush(); });

    expect(ref.auth.user).toBeNull();
    expect(ref.auth.isAuthenticated).toBe(false);
    expect(mockStore.has(KEY)).toBe(false); // not resurrected
  });

  it('a sign-out that has started but not finished: the answer is not written', async () => {
    seed({ fetchedAt: T0 - 30 * HOUR });
    const answer = deferred();
    ApiClient.get.mockReturnValueOnce(answer.promise);
    const ref = await mount();

    // The logout call to the server is still waiting when the profile answer arrives.
    const logoutCall = deferred();
    global.fetch = jest.fn(() => logoutCall.promise);
    let loggingOut;
    await act(async () => { loggingOut = ref.auth.logout(); await flush(); });
    AsyncStorage.setItem.mockClear();

    await act(async () => { answer.resolve({ id: 'user-ann', avatarUrl: NEW_AVATAR }); await flush(); });
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();

    await act(async () => { logoutCall.resolve({ ok: true }); await loggingOut; });
    expect(ref.auth.user).toBeNull();
    expect(mockStore.has(KEY)).toBe(false);
  });

  it('an account switch while the request is in flight: the answer is dropped', async () => {
    seed({ fetchedAt: T0 - 30 * HOUR });
    const answer = deferred();
    ApiClient.get.mockReturnValueOnce(answer.promise);
    const ref = await mount();

    const ben = { id: 'user-ben', email: 'ben@example.com', avatarUrl: 'https://media.example/ben.jpg' };
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ user: ben, accessToken: 'access-ben', refreshToken: 'refresh-ben' }),
    }));
    await act(async () => { await ref.auth.login('ben@example.com', 'pw'); });
    expect(ref.auth.user.id).toBe('user-ben');

    // An answer that does not say whose profile it is: only the sign-in generation can tell.
    await act(async () => { answer.resolve({ avatarUrl: NEW_AVATAR }); await flush(); });

    expect(ref.auth.user).toEqual(ben);
    expect(stored().user).toEqual(ben);
    // FR-012: login's saveAuth put the new pair in SecureTokenStore, not in this blob.
    expect(await SecureTokenStore.getAccessToken()).toBe('access-ben');
  });

  it('only one request at a time: activations while one is in flight do not start another', async () => {
    seed({ fetchedAt: T0 - 30 * HOUR });
    const answer = deferred();
    ApiClient.get.mockReturnValueOnce(answer.promise);
    await mount();

    await becomeActive();
    await becomeActive();
    expect(ApiClient.get).toHaveBeenCalledTimes(1);

    await act(async () => { answer.resolve({ id: 'user-ann', avatarUrl: NEW_AVATAR }); await flush(); });
    expect(AsyncStorage.setItem).toHaveBeenCalled();
  });
});
