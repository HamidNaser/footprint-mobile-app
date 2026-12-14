/**
 * Feature 055 (T009): end-to-end -- a refresh racing a password change must not sign the
 * phone out or restore the old token in *either* holder (AuthContext or ApiClient).
 *
 * Unlike the other AuthContext tests, ApiClient here is the real module, not a mock: this is
 * the one test that exercises both token holders together, the way they actually run.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}),
}));
jest.mock('../../sync/SyncBootstrap', () => ({ startSync: jest.fn(), stopSync: jest.fn(), teardownLocalData: jest.fn(async () => {}) }));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, initialize: jest.fn(async () => {}) },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
import { AuthProvider, useAuth } from '../AuthContext';

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

async function signedInAuth() {
  AsyncStorage.getItem.mockImplementationOnce(async () => JSON.stringify({
    user: { id: 'u1', email: 'a@b.co' },
    accessToken: 'old-access',
    refreshToken: 'old-refresh',
  }));
  let auth; const Probe = () => { auth = useAuth(); return null; };
  await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
  return () => auth;
}

describe('a refresh racing a password change (real ApiClient)', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    ApiClient._accessToken = null;
    ApiClient._refreshToken = null;
    ApiClient._tokenExpiry = null;
    ApiClient._tokenVersion = 0;
    ApiClient._isRefreshing = false;
    ApiClient._refreshPromise = null;
    ApiClient._tokenListeners = new Set();
    ApiClient._sessionRevokedListeners = new Set();
    // 049 T020: a signed-in launch now asks for the own profile through ApiClient. On a phone,
    // ApiClient's initialize() reads back the tokens the launch just bridged into it; this
    // AsyncStorage mock stores nothing, so mark it initialized rather than let it read nulls.
    // The launch's profile request then fails like an offline one and keeps the stored user.
    ApiClient._initialized = true;
    global.fetch = jest.fn(async () => { throw new Error('Network request failed'); });
  });
  afterEach(() => jest.restoreAllMocks());

  it('keeps the new session in both holders when the stale refresh is refused afterwards', async () => {
    const auth = await signedInAuth();
    expect(ApiClient.getAccessToken()).toBe('old-access'); // bridged on load, as login does

    // A refresh starts on the old refresh token and hangs mid-flight.
    const refreshPending = deferred();
    const changePending = deferred();
    global.fetch = jest.fn((url) => {
      if (String(url).includes('/auth/refresh')) return refreshPending.promise;
      return changePending.promise;
    });

    const refreshDone = ApiClient.refreshAccessToken();

    // The password change completes while that refresh is still in flight.
    const changeDone = auth().changePassword('oldpw1234', 'newpw5678');
    await act(async () => {
      changePending.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          user: { id: 'u1', email: 'a@b.co' },
          accessToken: 'new-access',
          refreshToken: 'new-refresh',
          expiresIn: 900,
        }),
      });
      await changeDone;
    });

    expect(auth().accessToken).toBe('new-access');
    expect(ApiClient.getAccessToken()).toBe('new-access');

    // Now the stale refresh is refused -- the old refresh token it carried was revoked by the
    // password change.
    await act(async () => {
      refreshPending.resolve({ ok: false, status: 401, json: async () => ({ code: 'TOKEN_EXPIRED' }) });
      await refreshDone;
    });

    // Neither holder was signed out or reverted.
    expect(auth().isAuthenticated).toBe(true);
    expect(auth().accessToken).toBe('new-access');
    expect(ApiClient.getAccessToken()).toBe('new-access');
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
  });
});
