/**
 * Feature 042 (T030): when the server refuses a refresh (401/403) the phone runs the full
 * AccountWipe and shows the signed-out screen. The wipe calls logout, and logout must not
 * start another wipe (no loop).
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('../../api/ApiClient', () => {
  const revoked = new Set();
  return {
    ApiClient: {
      setTokens: jest.fn(async () => {}),
      clearTokens: jest.fn(async () => {}),
      onTokensChanged: jest.fn(() => () => {}),
      onSessionRevoked: jest.fn((l) => { revoked.add(l); return () => revoked.delete(l); }),
      __fire: async () => { for (const l of [...revoked]) await l(); },
    },
  };
});
jest.mock('../../sync/SyncBootstrap', () => ({
  startSync: jest.fn(),
  teardownLocalData: jest.fn(async () => {}),
}));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));
jest.mock('../../services/AccountWipe', () => ({
  wipeLocalAccount: jest.fn(async ({ logout }) => { await logout(); return { complete: true, failures: [] }; }),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
import { wipeLocalAccount } from '../../services/AccountWipe';
import { AuthProvider, useAuth } from '../AuthContext';

describe('AuthContext when the session is revoked by the server', () => {
  let renderer;
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => { act(() => { renderer?.unmount(); }); renderer = null; });

  const mount = async () => {
    const ref = {};
    const Probe = () => { ref.auth = useAuth(); return null; };
    await act(async () => { renderer = create(<AuthProvider><Probe /></AuthProvider>); });
    return ref;
  };

  it('runs the wipe once, with logout, and ends signed out', async () => {
    const ref = await mount();
    await act(async () => { await ApiClient.__fire(); });

    expect(wipeLocalAccount).toHaveBeenCalledTimes(1);
    expect(typeof wipeLocalAccount.mock.calls[0][0].logout).toBe('function');
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('@footprint_auth');
    expect(ref.auth.isAuthenticated).toBe(false);
  });

  it('a second revoke while the wipe is running does not start another', async () => {
    let release;
    wipeLocalAccount.mockImplementationOnce(({ logout }) => new Promise((r) => { release = async () => { await logout(); r({ complete: true, failures: [] }); }; }));
    await mount();
    await act(async () => { const a = ApiClient.__fire(); const b = ApiClient.__fire(); await Promise.resolve(); await release(); await a; await b; });
    expect(wipeLocalAccount).toHaveBeenCalledTimes(1);
  });

  it('a normal logout() does not run the wipe', async () => {
    const ref = await mount();
    await act(async () => { await ref.auth.logout(); });
    expect(wipeLocalAccount).not.toHaveBeenCalled();
  });

  // 042 I-2 (FR-010, US1-AS5): the date must stay on screen even if the session-revoked path
  // signs the phone out underneath the done screen.
  it('keeps a scheduled deletion through a session-revoked sign-out, until dismissed', async () => {
    const ref = await mount();
    const info = { dueAt: '2026-12-26T00:00:00Z', dueDateLocal: '26 December 2026', wiped: true };
    await act(async () => { ref.auth.noteDeletionScheduled(info); });
    await act(async () => { await ApiClient.__fire(); });

    expect(ref.auth.isAuthenticated).toBe(false);
    expect(ref.auth.deletionScheduled).toEqual(info);

    await act(async () => { await ref.auth.logout(); });
    expect(ref.auth.deletionScheduled).toEqual(info);

    await act(async () => { ref.auth.dismissDeletionScheduled(); });
    expect(ref.auth.deletionScheduled).toBeNull();
  });
});
