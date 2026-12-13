/**
 * @jest-environment node
 *
 * Feature 042, question 042-Q1 item 4 (second review fix): a sign-in that simply ran out keeps the
 * phone's data, so the next person to sign in may find the last person's unsent memories in the
 * local store until the account-switch wipe in `startSync` finishes -- or for good, if it fails.
 * `SyncEngine.sync()` is reached from several places that never pass through `startSync`
 * (SyncContext's triggers, SignalR, every save), so the check lives in `sync()` itself: it never
 * pushes or pulls while the store's recorded owner is someone other than the signed-in person.
 */

jest.mock('../NetworkMonitor', () => ({
  NetworkMonitor: { shouldSync: jest.fn(async () => true), addListener: jest.fn(), initialize: jest.fn() },
  NetworkState: {},
}));
jest.mock('../../services/SettingsService', () => ({
  SettingsService: { getUserId: jest.fn(async () => null) },
  StorageMode: {},
}));
jest.mock('../../api/ApiClient', () => ({
  ApiClient: { getAccessToken: jest.fn(() => null) },
  ApiError: class ApiError extends Error {},
}));
jest.mock('../../services/DatabaseService', () => ({ DatabaseService: {} }));
jest.mock('../../repositories', () => ({ JournalRepository: {} }));
jest.mock('../../services/JournalService', () => ({ JournalService: {} }));
jest.mock('../../api/JournalApi', () => ({ JournalApi: {} }));
jest.mock('../../api/MediaApi', () => ({ MediaApi: {} }));

import { SyncEngine, SessionChangedError } from '../SyncEngine';
import { DatabaseService } from '../../services/DatabaseService';
import { JournalApi } from '../../api/JournalApi';
import { storeBelongsToSignedInPerson, subjectOf } from '../storeOwner';
import { SettingsService } from '../../services/SettingsService';
import { ApiClient } from '../../api/ApiClient';

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenFor = (sub) => `${b64url({ alg: 'HS256' })}.${b64url({ sub, exp: 9999999999 })}.sig`;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  SyncEngine._isSyncing = false;
  SyncEngine._performSync = jest.fn(async () => ({ pushed: 0 }));
  SyncEngine._updateState = jest.fn(async () => {});
});

describe('subjectOf', () => {
  it('reads the sub claim of an access token', () => {
    expect(subjectOf(tokenFor('user-b'))).toBe('user-b');
  });
  it.each([[null], [''], ['not-a-jwt'], ['a.@@@.c']])('is null for %p', (token) => {
    expect(subjectOf(token)).toBeNull();
  });
});

describe('storeBelongsToSignedInPerson', () => {
  it('is true when the store has no recorded owner (fresh, or wiped at sign-out)', async () => {
    SettingsService.getUserId.mockResolvedValueOnce(null);
    expect(await storeBelongsToSignedInPerson()).toBe(true);
  });
  it('is true when the owner is the signed-in person', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    ApiClient.getAccessToken.mockReturnValueOnce(tokenFor('user-a'));
    expect(await storeBelongsToSignedInPerson()).toBe(true);
  });
  it('is false when the owner is someone else', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    ApiClient.getAccessToken.mockReturnValueOnce(tokenFor('user-b'));
    expect(await storeBelongsToSignedInPerson()).toBe(false);
  });
  it('is false when the owner cannot be read', async () => {
    SettingsService.getUserId.mockRejectedValueOnce(new Error('unreadable'));
    expect(await storeBelongsToSignedInPerson()).toBe(false);
  });
  it('is false when there is an owner but no readable token', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    ApiClient.getAccessToken.mockReturnValueOnce(null);
    expect(await storeBelongsToSignedInPerson()).toBe(false);
  });
});

describe('SyncEngine.sync and the store owner', () => {
  it("refuses, touching nothing, while the store holds someone else's data", async () => {
    SettingsService.getUserId.mockResolvedValue('user-a');
    ApiClient.getAccessToken.mockReturnValue(tokenFor('user-b'));

    const result = await SyncEngine.sync({ force: true });

    expect(result).toEqual({ success: false, reason: 'store_owner_mismatch' });
    expect(SyncEngine._performSync).not.toHaveBeenCalled();
  });

  it('syncs once the store is the signed-in person\'s', async () => {
    SettingsService.getUserId.mockResolvedValue('user-b');
    ApiClient.getAccessToken.mockReturnValue(tokenFor('user-b'));

    await SyncEngine.sync();

    expect(SyncEngine._performSync).toHaveBeenCalledTimes(1);
  });
});

describe('SyncEngine.sync and a sign-in that changes mid-sync', () => {
  const realPerformSync = Object.getPrototypeOf(SyncEngine)._performSync;

  beforeEach(() => {
    SyncEngine._performSync = realPerformSync;
    SettingsService.getUserId.mockResolvedValue(null);
  });
  afterEach(() => {
    delete SyncEngine._uploadPendingMedia;
    delete SyncEngine._pushLocalChanges;
    delete SyncEngine._pullRemoteChanges;
  });

  it("stops before the next step when the token changes to another person's", async () => {
    let token = tokenFor('user-a');
    ApiClient.getAccessToken.mockImplementation(() => token);
    SyncEngine._uploadPendingMedia = jest.fn(async () => {
      token = tokenFor('user-b'); // A's session ended and B signed in while media uploaded
      return { uploaded: 1, failed: 0 };
    });
    SyncEngine._pushLocalChanges = jest.fn(async () => ({ succeeded: 0, failed: 0, conflicts: 0, conflictDetails: [] }));
    SyncEngine._pullRemoteChanges = jest.fn(async () => ({ count: 0, conflicts: 0 }));

    const result = await SyncEngine.sync();

    expect(result).toEqual(expect.objectContaining({ success: false, reason: 'session_changed' }));
    expect(SyncEngine._pushLocalChanges).not.toHaveBeenCalled();
    expect(SyncEngine._pullRemoteChanges).not.toHaveBeenCalled();
    expect(SyncEngine._syncSubject).toBeUndefined();
  });

  it('runs every step while the same person stays signed in', async () => {
    ApiClient.getAccessToken.mockImplementation(() => tokenFor('user-a'));
    SyncEngine._uploadPendingMedia = jest.fn(async () => ({ uploaded: 0, failed: 0 }));
    SyncEngine._pushLocalChanges = jest.fn(async () => ({ succeeded: 1, failed: 0, conflicts: 0, conflictDetails: [] }));
    SyncEngine._pullRemoteChanges = jest.fn(async () => ({ count: 2, conflicts: 0 }));

    const result = await SyncEngine.sync();

    expect(result).toEqual(expect.objectContaining({ success: true, pushed: 1, pulled: 2 }));
  });

  it('a step driven on its own (no full sync running) is never stopped by the check', () => {
    SyncEngine._syncSubject = undefined;
    ApiClient.getAccessToken.mockImplementation(() => tokenFor('user-b'));
    expect(() => SyncEngine._assertSameSession()).not.toThrow();
  });
});

describe('SyncEngine.sync gate ordering', () => {
  it("refuses a mismatched caller even while a sync is in flight, rather than handing it that sync's promise", async () => {
    SettingsService.getUserId.mockResolvedValue('user-a');
    ApiClient.getAccessToken.mockReturnValue(tokenFor('user-b'));
    SyncEngine._isSyncing = true;
    SyncEngine._syncPromise = Promise.resolve({ pushed: 5 });

    const result = await SyncEngine.sync();

    expect(result).toEqual({ success: false, reason: 'store_owner_mismatch' });
    SyncEngine._isSyncing = false;
  });
});

describe('an answer that arrives after the signed-in person changed', () => {
  afterEach(() => { SyncEngine._syncSubject = undefined; delete SyncEngine._processServerEntry; });

  it("is never written into the store: the pull stops before applying the previous person's changes", async () => {
    let token = tokenFor('user-a');
    ApiClient.getAccessToken.mockImplementation(() => token);
    DatabaseService.getSyncMetadata = jest.fn(async () => null);
    DatabaseService.setSyncMetadata = jest.fn(async () => {});
    JournalApi.getChanges = jest.fn(async () => {
      token = tokenFor('user-b'); // B signed in while A's pull was in flight
      return { entries: [{ id: 'a-entry' }], deletedIds: [], serverTimestamp: 't1' };
    });
    SyncEngine._processServerEntry = jest.fn(async () => {});
    SyncEngine._syncSubject = 'user-a';

    await expect(SyncEngine._pullRemoteChanges()).rejects.toBeInstanceOf(SessionChangedError);
    expect(SyncEngine._processServerEntry).not.toHaveBeenCalled();
    expect(DatabaseService.setSyncMetadata).not.toHaveBeenCalled();
  });
});

describe('SyncEngine.settle', () => {
  afterEach(() => { SyncEngine._isSyncing = false; SyncEngine._syncPromise = null; });

  it('waits for the sync in flight to finish', async () => {
    let finish;
    SyncEngine._isSyncing = true;
    SyncEngine._syncPromise = new Promise((r) => { finish = r; });
    let settled = false;
    const waiting = SyncEngine.settle(5000).then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    finish({});
    await waiting;
    expect(settled).toBe(true);
  });

  it('gives up after its limit rather than hang a sign-out', async () => {
    SyncEngine._isSyncing = true;
    SyncEngine._syncPromise = new Promise(() => {});
    await expect(SyncEngine.settle(10)).resolves.toBeUndefined();
  });

  it('returns at once, and never throws, when nothing is running or the sync failed', async () => {
    await expect(SyncEngine.settle(10)).resolves.toBeUndefined();
    SyncEngine._isSyncing = true;
    SyncEngine._syncPromise = Promise.reject(new Error('boom'));
    await expect(SyncEngine.settle(10)).resolves.toBeUndefined();
  });
});

describe('a wipe cancels the sync in flight, even with the same person still signed in', () => {
  const realPerformSync = Object.getPrototypeOf(SyncEngine)._performSync;
  beforeEach(() => {
    SyncEngine._performSync = realPerformSync;
    SettingsService.getUserId.mockResolvedValue(null);
    ApiClient.getAccessToken.mockImplementation(() => tokenFor('user-a'));
  });
  afterEach(() => {
    delete SyncEngine._uploadPendingMedia;
    delete SyncEngine._pushLocalChanges;
    delete SyncEngine._pullRemoteChanges;
  });

  it('stops before the next step once cancelRunningSync is called (the deletion screen keeps the token)', async () => {
    SyncEngine._uploadPendingMedia = jest.fn(async () => {
      SyncEngine.cancelRunningSync(); // the account wipe began during a long upload
      return { uploaded: 0, failed: 0 };
    });
    SyncEngine._pushLocalChanges = jest.fn(async () => ({ succeeded: 0, failed: 0, conflicts: 0, conflictDetails: [] }));
    SyncEngine._pullRemoteChanges = jest.fn(async () => ({ count: 0, conflicts: 0 }));

    const result = await SyncEngine.sync();

    expect(result).toEqual(expect.objectContaining({ reason: 'session_changed' }));
    expect(SyncEngine._pushLocalChanges).not.toHaveBeenCalled();
  });

  it('does not affect the next sync', async () => {
    SyncEngine.cancelRunningSync();
    SyncEngine._uploadPendingMedia = jest.fn(async () => ({ uploaded: 0, failed: 0 }));
    SyncEngine._pushLocalChanges = jest.fn(async () => ({ succeeded: 0, failed: 0, conflicts: 0, conflictDetails: [] }));
    SyncEngine._pullRemoteChanges = jest.fn(async () => ({ count: 0, conflicts: 0 }));

    const result = await SyncEngine.sync();

    expect(result).toEqual(expect.objectContaining({ success: true }));
  });

  it("treats ApiClient's SESSION_CHANGED error as a session change, not a failed sync", async () => {
    const err = Object.assign(new Error('The signed-in account changed'), { code: 'SESSION_CHANGED', status: 401 });
    SyncEngine._uploadPendingMedia = jest.fn(async () => { throw err; });
    SyncEngine._pushLocalChanges = jest.fn();
    SyncEngine._pullRemoteChanges = jest.fn();

    const result = await SyncEngine.sync();

    expect(result).toEqual(expect.objectContaining({ reason: 'session_changed' }));
  });
});

describe('a cancel while a sync is still starting, and the hold', () => {
  const realPerformSync = Object.getPrototypeOf(SyncEngine)._performSync;
  beforeEach(() => {
    SyncEngine._performSync = realPerformSync;
    SettingsService.getUserId.mockResolvedValue(null);
    ApiClient.getAccessToken.mockImplementation(() => tokenFor('user-a'));
    SyncEngine._uploadPendingMedia = jest.fn(async () => ({ uploaded: 0, failed: 0 }));
    SyncEngine._pushLocalChanges = jest.fn(async () => ({ succeeded: 0, failed: 0, conflicts: 0, conflictDetails: [] }));
    SyncEngine._pullRemoteChanges = jest.fn(async () => ({ count: 0, conflicts: 0 }));
  });
  afterEach(() => {
    SyncEngine.releaseSyncs();
    delete SyncEngine._uploadPendingMedia;
    delete SyncEngine._pushLocalChanges;
    delete SyncEngine._pullRemoteChanges;
  });

  it("honours a cancel that lands during sync()'s own start-up checks", async () => {
    SettingsService.getUserId.mockImplementationOnce(async () => {
      SyncEngine.cancelRunningSync(); // the wipe begins while this sync is checking the owner
      return null;
    });

    const result = await SyncEngine.sync();

    expect(result).toEqual(expect.objectContaining({ reason: 'session_changed' }));
    expect(SyncEngine._uploadPendingMedia).not.toHaveBeenCalled();
  });

  it('starts nothing while held, and syncs again once released', async () => {
    SyncEngine.holdSyncs();
    expect(await SyncEngine.sync()).toEqual({ success: false, reason: 'wiping' });
    expect(SyncEngine._uploadPendingMedia).not.toHaveBeenCalled();

    SyncEngine.releaseSyncs();
    expect(await SyncEngine.sync()).toEqual(expect.objectContaining({ success: true }));
  });

  it('does not take a server error that merely carries the code for a session change', async () => {
    const serverSaid = Object.assign(new Error('odd'), { code: 'SESSION_CHANGED', status: 500 });
    SyncEngine._uploadPendingMedia = jest.fn(async () => { throw serverSaid; });

    await expect(SyncEngine.sync()).rejects.toBe(serverSaid);
  });
});

