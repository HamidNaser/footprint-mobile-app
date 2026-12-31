/**
 * Signing out forgets the Home caches (feature 028, T004), so the next person on this
 * phone never sees the previous person's favourites.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('../../api/ApiClient', () => ({
  ApiClient: {
    setTokens: jest.fn(async () => {}),
    clearTokens: jest.fn(async () => {}),
    onTokensChanged: jest.fn(() => () => {}),
  },
}));
jest.mock('../../sync/SyncBootstrap', () => ({
  startSync: jest.fn(),
  teardownLocalData: jest.fn(async () => {}),
}));
jest.mock('../../services/HomeService', () => ({
  clearHomeCaches: jest.fn(),
}));

jest.mock('../../data/pendingAnswers', () => ({
  clearPendingAnswers: jest.fn(),
  setAnswerOwner: jest.fn(),
}));
jest.mock('../../services/storyBacklogSession', () => ({
  __esModule: true,
  storyBacklogSession: { reset: jest.fn() },
  default: { reset: jest.fn() },
}));

jest.mock('../ImportRunContext', () => ({ abandonImportRun: jest.fn() }));

import { abandonImportRun } from '../ImportRunContext';
import { storyBacklogSession } from '../../services/storyBacklogSession';
import { AuthProvider, useAuth } from '../AuthContext';
import { clearPendingAnswers } from '../../data/pendingAnswers';
import { clearHomeCaches } from '../../services/HomeService';
import { teardownLocalData } from '../../sync/SyncBootstrap';

describe('AuthContext logout and the Home caches', () => {
  beforeEach(() => jest.clearAllMocks());

  it('calls clearHomeCaches once after logout()', async () => {
    let auth;
    const Probe = () => { auth = useAuth(); return null; };
    await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });

    await act(async () => { await auth.logout(); });

    expect(teardownLocalData).toHaveBeenCalledTimes(1);
    expect(clearHomeCaches).toHaveBeenCalledTimes(1);
  });

  it('resets the writing session on logout(), so the next person starts with no list', async () => {
    let auth;
    const Probe = () => { auth = useAuth(); return null; };
    await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });

    await act(async () => { await auth.logout(); });

    expect(storyBacklogSession.reset).toHaveBeenCalledTimes(1);
  });

  it('clears unsent invitation answers on logout()', async () => {
    let auth;
    const Probe = () => { auth = useAuth(); return null; };
    await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });

    await act(async () => { await auth.logout(); });

    expect(clearPendingAnswers).toHaveBeenCalledTimes(1);
  });

  it('abandons a running import on logout(), before anything else is torn down (080, FR-020)', async () => {
    let auth;
    const Probe = () => { auth = useAuth(); return null; };
    await act(async () => { create(<AuthProvider><Probe /></AuthProvider>); });

    let abandonedBeforeTeardown = null;
    abandonImportRun.mockImplementation(() => {
      abandonedBeforeTeardown = teardownLocalData.mock.calls.length === 0;
    });
    await act(async () => { await auth.logout(); });

    expect(abandonImportRun).toHaveBeenCalledTimes(1);
    expect(abandonedBeforeTeardown).toBe(true);
  });
});
