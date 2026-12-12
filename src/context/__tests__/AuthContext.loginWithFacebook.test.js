/** Feature 043 (T013): loginWithFacebook posts the social route and carries the server's code. */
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
import { AuthProvider, useAuth } from '../AuthContext';

const reply = (status, body) => {
  global.fetch = jest.fn(async () => ({ ok: status < 400, status, text: async () => JSON.stringify(body) }));
};

async function getAuth() {
  let auth; const Probe = () => { auth = useAuth(); return null; };
  await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
  return () => auth;
}

describe('loginWithFacebook', () => {
  beforeEach(() => { jest.spyOn(console, 'error').mockImplementation(() => {}); AsyncStorage.setItem.mockClear(); });
  afterEach(() => jest.restoreAllMocks());

  it('posts { provider, token } to the social route and saves the sign-in', async () => {
    const auth = await getAuth();
    const body = { user: { id: 'u1', email: 'a@b.co' }, accessToken: 'at', refreshToken: 'rt', expiresIn: 900 };
    reply(200, body);
    let result;
    await act(async () => { result = await auth().loginWithFacebook('fake-fb-token'); });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/v1\/auth\/social\/facebook$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ provider: 'facebook', token: 'fake-fb-token' });
    expect(result).toEqual(body);
    expect(AsyncStorage.setItem).toHaveBeenCalled();
    expect(auth().isAuthenticated).toBe(true);
  });

  it('carries SOCIAL_EMAIL_REQUIRED on a 422', async () => {
    const auth = await getAuth();
    reply(422, { code: 'SOCIAL_EMAIL_REQUIRED', message: 'Facebook gave no email' });
    await expect(auth().loginWithFacebook('fake-fb-token')).rejects.toMatchObject({
      errorCode: 'SOCIAL_EMAIL_REQUIRED', status: 422, message: 'Facebook gave no email',
    });
  });

  it('carries PROVIDER_NOT_CONFIGURED on a 503', async () => {
    const auth = await getAuth();
    reply(503, { code: 'PROVIDER_NOT_CONFIGURED', message: 'not configured' });
    await expect(auth().loginWithFacebook('fake-fb-token')).rejects.toMatchObject({
      errorCode: 'PROVIDER_NOT_CONFIGURED', status: 503,
    });
  });

  it('also reads the code under errorCode', async () => {
    const auth = await getAuth();
    reply(422, { errorCode: 'SOCIAL_EMAIL_REQUIRED', message: 'm' });
    await expect(auth().loginWithFacebook('fake-fb-token')).rejects.toMatchObject({ errorCode: 'SOCIAL_EMAIL_REQUIRED' });
  });

  it('never fetches with an empty token', async () => {
    const auth = await getAuth();
    reply(200, {});
    await expect(auth().loginWithFacebook('')).rejects.toThrow();
    await expect(auth().loginWithFacebook(undefined)).rejects.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
