/**
 * Feature 055 (T009, FR-003): `GET /auth/password` and `POST /auth/password/change`.
 *
 * A successful change gives this device a brand-new sign-in, in the same answer -- so it
 * replaces the session exactly as login does (saveAuth): stored auth, React state, and the
 * bridge into ApiClient. A failure (400/429/409/503) must never touch the stored session --
 * only a 200 changes what's stored. 400 INVALID_CREDENTIALS is deliberately not 401, so it
 * must never be treated as an expired sign-in either.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}),
}));
jest.mock('../../api/ApiClient', () => ({
  ApiClient: { setTokens: jest.fn(async () => {}), clearTokens: jest.fn(async () => {}), onTokensChanged: jest.fn(() => () => {}) },
}));
jest.mock('../../sync/SyncBootstrap', () => ({ startSync: jest.fn(), teardownLocalData: jest.fn(async () => {}) }));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
import { AuthProvider, useAuth } from '../AuthContext';

const reply = (status, body) => {
  global.fetch = jest.fn(async () => ({
    ok: status < 400,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  }));
};

async function getAuth() {
  let auth; const Probe = () => { auth = useAuth(); return null; };
  await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
  return () => auth;
}

// Pre-load a signed-in session (the device already has a sign-in before changing its password).
async function signedInAuth() {
  AsyncStorage.getItem.mockImplementationOnce(async () => JSON.stringify({
    user: { id: 'u1', email: 'a@b.co' },
    accessToken: 'old-access',
    refreshToken: 'old-refresh',
  }));
  return getAuth();
}

describe('getPasswordState', () => {
  beforeEach(() => { jest.spyOn(console, 'error').mockImplementation(() => {}); jest.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => jest.restoreAllMocks());

  it('GETs the password route with the bearer token and returns the body', async () => {
    const auth = await signedInAuth();
    reply(200, { hasPassword: true, signInWith: ['google'] });

    const result = await auth().getPasswordState();

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/auth\/password$/);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer old-access');
    expect(result).toEqual({ hasPassword: true, signInWith: ['google'] });
  });

  it('surfaces a 503 read failure rather than guessing a default', async () => {
    const auth = await signedInAuth();
    reply(503, { message: 'unreadable' });

    await expect(auth().getPasswordState()).rejects.toMatchObject({ status: 503 });
  });
});

describe('changePassword', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    AsyncStorage.setItem.mockClear();
    AsyncStorage.removeItem.mockClear();
    ApiClient.setTokens.mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  const tokenResponse = {
    user: { id: 'u1', email: 'a@b.co' },
    accessToken: 'new-access',
    refreshToken: 'new-refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
  };

  it('POSTs current and new password, and replaces the session on 200 -- exactly as login does', async () => {
    const auth = await signedInAuth();
    reply(200, tokenResponse);

    let result;
    await act(async () => { result = await auth().changePassword('oldpw1234', 'newpw5678'); });

    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/auth\/password\/change$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer old-access');
    expect(JSON.parse(init.body)).toEqual({ currentPassword: 'oldpw1234', newPassword: 'newpw5678' });
    expect(result).toEqual(tokenResponse);

    // Both holders replaced, exactly like login's saveAuth.
    expect(auth().accessToken).toBe('new-access');
    expect(auth().isAuthenticated).toBe(true);
    expect(ApiClient.setTokens).toHaveBeenCalledWith(expect.objectContaining({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    }));
    const stored = JSON.parse(AsyncStorage.setItem.mock.calls.find(([k]) => k === '@footprint_auth').at(-1));
    expect(stored.accessToken).toBe('new-access');
    expect(stored.refreshToken).toBe('new-refresh');
  });

  it.each([
    [400, { code: 'INVALID_CREDENTIALS', message: 'Current password is wrong' }],
    [400, { code: 'NO_PASSWORD', message: 'No password set' }],
    [429, { code: 'RATE_LIMITED', message: 'Too many attempts' }],
    [409, { code: 'ACCOUNT_DELETION_PENDING', message: 'Deletion pending' }],
    [503, { message: 'unreadable' }],
  ])('a %s never touches the stored session', async (status, body) => {
    const auth = await signedInAuth();
    reply(status, body);
    AsyncStorage.setItem.mockClear();
    ApiClient.setTokens.mockClear();

    await expect(auth().changePassword('wrong', 'newpw5678')).rejects.toMatchObject({ status });

    expect(ApiClient.setTokens).not.toHaveBeenCalled();
    expect(ApiClient.clearTokens).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(auth().accessToken).toBe('old-access');
    expect(auth().isAuthenticated).toBe(true);
  });

  it('carries INVALID_CREDENTIALS as a 400, never as a 401 (so it is never read as an expired sign-in)', async () => {
    const auth = await signedInAuth();
    reply(400, { code: 'INVALID_CREDENTIALS', message: 'Current password is wrong' });

    await expect(auth().changePassword('wrong', 'newpw5678')).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('never logs either password', async () => {
    const auth = await signedInAuth();
    reply(200, tokenResponse);
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    await act(async () => { await auth().changePassword('super-secret-current', 'super-secret-new'); });

    const allLogged = [...logSpy.mock.calls, ...console.error.mock.calls, ...console.warn.mock.calls]
      .flat().map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ');
    expect(allLogged).not.toMatch(/super-secret-current/);
    expect(allLogged).not.toMatch(/super-secret-new/);
  });
});
