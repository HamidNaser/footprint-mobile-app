/**
 * @jest-environment node
 *
 * Feature 042, question 042-Q1 item 4 (review fix): since a sign-in that simply ran out now keeps
 * the phone's data, the account-switch check in `startSync` is the only thing between person A's
 * kept memories and person B's account. It must fail closed: when the previous owner cannot be
 * read, the store is wiped before syncing; when a wipe step fails, sync does not start at all, so
 * A's pending memories are never pushed under B's token.
 */

jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: { initialize: jest.fn(async () => {}), clearLocalData: jest.fn(async () => {}) },
}));
jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getUserId: jest.fn(async () => null),
    setUserId: jest.fn(async () => {}),
    clearSettings: jest.fn(async () => {}),
    setDefaultJournalId: jest.fn(async () => {}),
    getDefaultJournalId: jest.fn(async () => 'j1'),
    getOrCreateDefaultJournal: jest.fn(async () => 'j1'),
  },
}));
jest.mock('../../services/CaptureDraftStore', () => ({ clearAllDrafts: jest.fn(async () => {}) }));
jest.mock('../../api/ApiClient', () => ({ ApiClient: { initialize: jest.fn(async () => {}) } }));
jest.mock('../../api/JournalApi', () => ({ JournalApi: { listJournals: jest.fn(async () => []) } }));
jest.mock('../NetworkMonitor', () => ({ NetworkMonitor: { initialize: jest.fn(async () => {}) } }));
jest.mock('../SyncEngine', () => ({
  SyncEngine: {
    initialize: jest.fn(async () => {}),
    sync: jest.fn(async () => {}),
    startAutoSync: jest.fn(),
    stopAutoSync: jest.fn(),
    settle: jest.fn(async () => {}),
    cancelRunningSync: jest.fn(),
    holdSyncs: jest.fn(),
    releaseSyncs: jest.fn(),
  },
}));

import { startSync, stopSync, teardownLocalData } from '../SyncBootstrap';
import { DatabaseService } from '../../services/DatabaseService';
import { SettingsService } from '../../services/SettingsService';
import { clearAllDrafts } from '../../services/CaptureDraftStore';
import { SyncEngine } from '../SyncEngine';
import { JournalApi } from '../../api/JournalApi';

beforeEach(() => {
  jest.clearAllMocks();
  stopSync(); // _started back to false between tests
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

const syncStarted = () => SyncEngine.sync.mock.calls.length > 0 || SyncEngine.startAutoSync.mock.calls.length > 0;

describe('startSync account-switch check', () => {
  it('keeps the store and syncs when the same person signs in again (their kept memories upload)', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');

    await startSync('user-a');

    expect(DatabaseService.clearLocalData).not.toHaveBeenCalled();
    expect(clearAllDrafts).not.toHaveBeenCalled();
    expect(syncStarted()).toBe(true);
  });

  it('wipes the store before syncing when someone else signs in', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');

    await startSync('user-b');

    expect(clearAllDrafts).toHaveBeenCalled();
    expect(DatabaseService.clearLocalData).toHaveBeenCalled();
    expect(SettingsService.clearSettings).toHaveBeenCalledWith(true);
    expect(SettingsService.setUserId).toHaveBeenCalledWith('user-b');
    expect(syncStarted()).toBe(true);
  });

  it('wipes the store when the previous owner cannot be read, rather than assume it is the same person', async () => {
    SettingsService.getUserId.mockRejectedValueOnce(new Error('storage unreadable'));

    await startSync('user-b');

    expect(clearAllDrafts).toHaveBeenCalled();
    expect(DatabaseService.clearLocalData).toHaveBeenCalled();
    expect(SettingsService.setUserId).toHaveBeenCalledWith('user-b');
    expect(syncStarted()).toBe(true);
  });

  it.each([
    ['the database wipe', () => DatabaseService.clearLocalData.mockRejectedValueOnce(new Error('locked'))],
    ['the drafts wipe', () => clearAllDrafts.mockRejectedValueOnce(new Error('locked'))],
    ['the settings wipe', () => SettingsService.clearSettings.mockRejectedValueOnce(new Error('locked'))],
  ])('does not start syncing when %s fails on an account switch', async (_label, breakIt) => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    breakIt();

    await startSync('user-b');

    expect(syncStarted()).toBe(false);
    expect(SettingsService.setUserId).not.toHaveBeenCalledWith('user-b');
  });

  it('tries again on the next start after a failed wipe', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a').mockResolvedValueOnce('user-a');
    DatabaseService.clearLocalData.mockRejectedValueOnce(new Error('locked'));

    await startSync('user-b');
    expect(syncStarted()).toBe(false);

    await startSync('user-b');
    expect(DatabaseService.clearLocalData).toHaveBeenCalledTimes(2);
    expect(syncStarted()).toBe(true);
  });
});

describe('teardownLocalData and the store owner', () => {
  it('keeps the owner recorded when the database wipe fails, so the next sign-in wipes it again', async () => {
    DatabaseService.clearLocalData.mockRejectedValueOnce(new Error('locked'));

    await teardownLocalData(); // never throws: a sign-out must complete

    expect(SettingsService.clearSettings).not.toHaveBeenCalled();
  });

  it('clears the settings, owner included, once the database is wiped', async () => {
    await teardownLocalData();

    expect(SettingsService.clearSettings).toHaveBeenCalledWith(true);
  });
});

describe('a wipe waits for the sync in flight', () => {
  const order = [];
  beforeEach(() => {
    order.length = 0;
    SyncEngine.settle.mockImplementation(async () => { order.push('settle'); });
    SyncEngine.holdSyncs.mockImplementation(() => { order.push('hold'); });
    DatabaseService.clearLocalData.mockImplementation(async () => { order.push('wipe'); });
  });

  it('on an account switch', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    await startSync('user-b');
    expect(order).toEqual(['hold', 'settle', 'wipe']);
  });

  it('on a sign-out', async () => {
    await teardownLocalData();
    expect(order).toEqual(['hold', 'settle', 'wipe']);
  });
});

describe('the hold a wipe puts on syncing', () => {
  it("is released only once startSync has confirmed the store is the new person's", async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    await startSync('user-b');
    expect(SyncEngine.releaseSyncs).toHaveBeenCalledTimes(1);
  });

  it('stays on when the account-switch wipe fails', async () => {
    SettingsService.getUserId.mockResolvedValueOnce('user-a');
    DatabaseService.clearLocalData.mockRejectedValueOnce(new Error('locked'));
    await startSync('user-b');
    expect(SyncEngine.releaseSyncs).not.toHaveBeenCalled();
  });

  it('is not released by a sign-out', async () => {
    await teardownLocalData();
    expect(SyncEngine.holdSyncs).toHaveBeenCalled();
    expect(SyncEngine.releaseSyncs).not.toHaveBeenCalled();
  });
});

describe('a sign-out while a start is still running', () => {
  it('makes that start stale: it releases no hold and starts no sync, and the next sign-in starts cleanly', async () => {
    let answer;
    JournalApi.listJournals.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    SettingsService.getUserId.mockResolvedValue('user-a');

    const starting = startSync('user-a');
    await new Promise((r) => setImmediate(r)); // the start is now waiting on the network
    await teardownLocalData(); // the person signs out meanwhile
    answer([]);
    await starting;

    expect(SyncEngine.releaseSyncs).not.toHaveBeenCalled();
    expect(SyncEngine.sync).not.toHaveBeenCalled();
    expect(SyncEngine.startAutoSync).not.toHaveBeenCalled();

    await startSync('user-a'); // signs in again
    expect(SyncEngine.releaseSyncs).toHaveBeenCalledTimes(1);
    expect(SyncEngine.sync).toHaveBeenCalledTimes(1);
    SettingsService.getUserId.mockReset();
    SettingsService.getUserId.mockImplementation(async () => null);
  });

  it('a second start while one runs joins it instead of racing it', async () => {
    const a = startSync('user-a');
    const b = startSync('user-a');
    await Promise.all([a, b]);
    expect(SyncEngine.releaseSyncs).toHaveBeenCalledTimes(1);
    expect(SyncEngine.initialize).toHaveBeenCalledTimes(1);
  });
});

