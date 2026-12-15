/** Feature 042 (T034): register's 409 AccountDeletionPending becomes words, with its code. */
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

import { AuthProvider, useAuth } from '../AuthContext';

const reply = (status, body) => { global.fetch = jest.fn(async () => ({ ok: status < 400, status, text: async () => JSON.stringify(body) })); };

async function getAuth() {
  let auth; const Probe = () => { auth = useAuth(); return null; };
  await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });
  return () => auth;
}

describe('register and a pending deletion', () => {
  it('turns 409 AccountDeletionPending into the plain sentence, with the code', async () => {
    const auth = await getAuth();
    reply(409, { code: 'AccountDeletionPending', message: 'x' });
    await expect(auth().register('a@b.co', 'pw', 'A')).rejects.toMatchObject({
      code: 'AccountDeletionPending',
      message: expect.stringMatching(/deletion can be cancelled by signing in/),
    });
  });

  it('also recognises the code under errorCode', async () => {
    const auth = await getAuth();
    reply(409, { errorCode: 'AccountDeletionPending' });
    await expect(auth().register('a@b.co', 'pw', 'A')).rejects.toMatchObject({ code: 'AccountDeletionPending' });
  });

  it('leaves other 409s as they were', async () => {
    const auth = await getAuth();
    reply(409, { message: 'Email already registered' });
    await expect(auth().register('a@b.co', 'pw', 'A')).rejects.toThrow('Email already registered');
  });
});
