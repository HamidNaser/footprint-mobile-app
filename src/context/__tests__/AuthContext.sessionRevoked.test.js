/**
 * Feature 042 (T030, question 042-Q1 item 4): when the server refuses a refresh (401/403)
 * because the account is being deleted, the phone runs the full AccountWipe and shows the
 * signed-out screen. The wipe calls logout, and logout must not start another wipe (no loop).
 * Any other refusal (a sign-in that simply ran out, say after 7 days unopened) signs out but
 * keeps the phone's data, so memories not yet uploaded are sent once the person signs in again.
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
      __fire: async (event) => { for (const l of [...revoked]) await l(event); },
    },
  };
});
jest.mock('../../sync/SyncBootstrap', () => ({
  startSync: jest.fn(),
  stopSync: jest.fn(),
  teardownLocalData: jest.fn(async () => {}),
}));
jest.mock('../../services/HomeService', () => ({ clearHomeCaches: jest.fn() }));
jest.mock('../../services/AccountWipe', () => ({
  wipeLocalAccount: jest.fn(async ({ logout }) => { await logout(); return { complete: true, failures: [] }; }),
}));

jest.mock('../ImportRunContext', () => ({ abandonImportRun: jest.fn() }));

import { abandonImportRun } from '../ImportRunContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../../api/ApiClient';
import { wipeLocalAccount } from '../../services/AccountWipe';
import { stopSync, teardownLocalData } from '../../sync/SyncBootstrap';
import { AuthProvider, useAuth } from '../AuthContext';

const DELETED = { reason: 'accountDeleted' };
const EXPIRED = { reason: 'expired' };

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
    await act(async () => { await ApiClient.__fire(DELETED); });

    expect(wipeLocalAccount).toHaveBeenCalledTimes(1);
    expect(typeof wipeLocalAccount.mock.calls[0][0].logout).toBe('function');
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('@footprint_auth');
    expect(ref.auth.isAuthenticated).toBe(false);
  });

  it('a second revoke while the wipe is running does not start another', async () => {
    let release;
    wipeLocalAccount.mockImplementationOnce(({ logout }) => new Promise((r) => { release = async () => { await logout(); r({ complete: true, failures: [] }); }; }));
    await mount();
    await act(async () => { const a = ApiClient.__fire(DELETED); const b = ApiClient.__fire(DELETED); await Promise.resolve(); await release(); await a; await b; });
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
    await act(async () => { await ApiClient.__fire(DELETED); });

    expect(ref.auth.isAuthenticated).toBe(false);
    expect(ref.auth.deletionScheduled).toEqual(info);

    await act(async () => { await ref.auth.logout(); });
    expect(ref.auth.deletionScheduled).toEqual(info);

    await act(async () => { ref.auth.dismissDeletionScheduled(); });
    expect(ref.auth.deletionScheduled).toBeNull();
  });

  // 042-Q1 item 4: a sign-in that simply ran out is not a deletion.
  it.each([
    ['expired', EXPIRED],
    ['no reason given', undefined],
    ['an unknown reason', { reason: 'something-new' }],
  ])('signs out but keeps the local data when the refusal is %s', async (_label, event) => {
    const ref = await mount();
    await act(async () => { await ApiClient.__fire(event); });

    expect(wipeLocalAccount).not.toHaveBeenCalled();
    expect(teardownLocalData).not.toHaveBeenCalled();
    expect(stopSync).toHaveBeenCalled();
    expect(ApiClient.clearTokens).toHaveBeenCalled();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('@footprint_auth');
    expect(ref.auth.isAuthenticated).toBe(false);
  });

  it('abandons a running import when the session simply ran out (080, FR-020)', async () => {
    await mount();
    await act(async () => { await ApiClient.__fire(EXPIRED); });
    expect(abandonImportRun).toHaveBeenCalledTimes(1);
  });
});
