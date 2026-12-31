/**
 * 067 T036 (RED for T037): what SyncEngine itself owes a date/time/place edit, beyond what
 * JournalRepository queues and JournalApi formats (covered by
 * `JournalRepository.dateTimePlace.test.js` and `JournalApi.dateTimePlace.test.js`).
 *
 * Three things pinned here:
 *
 * - **A change made offline is sent later** (spec.md Edge Cases: "No connection on the phone:
 *   changes to a memory are kept on the phone and sent later, as edits are today."). Nothing in
 *   `_enqueueSync` depends on connectivity, so this is really a claim about `sync()` itself: a
 *   sync while offline must touch neither the server nor the operation, and the very next sync
 *   once connectivity returns must send it.
 *
 * - **`clearLocation` survives the single-operation fallback**, not only the batch path.
 *   `_processSingleOperation` rebuilds its payload from a *fresh* read of the row and then adds
 *   back exactly one field from the queued operation's own data -- `baseUpdatedAt` (046) -- with
 *   everything else taken from the row as it now stands. A row with no location looks identical
 *   whether it never had one or was just cleared, so unless `clearLocation` is carried the same
 *   deliberate way `baseUpdatedAt` is, the fallback silently drops it -- exactly the batch path's
 *   `op.data` does NOT do, because the batch path sends the queued snapshot directly
 *   (`_pushLocalChanges`: `updates: updates.map(op => ({ entry: op.data, ... }))`). The gap is
 *   fallback-only, so it needs its own test; `JournalRepository`'s tests cannot reach it, and nor
 *   can a batch-only SyncEngine test.
 *
 * - **The server's answer replaces the local row.** `_handleUpdateSuccess` marks the operation
 *   synced and clears `audienceChanged` and nothing else -- it never looks at what the server
 *   actually returned. data-model.md: "Piece places... Those equal to the old memory place move to
 *   the new place, or are cleared" -- server-side, in the SAME update (research R2) -- so the
 *   single-operation response (`JournalApi.updateEntry`'s `response.data`, "the updated memory, as
 *   today" per contracts/api.md) can differ from what the phone sent, and today nothing applies
 *   that difference back onto the row. A phone that keeps what it sent instead of what the server
 *   actually stored drifts the moment the server's own rule (R2) does anything the phone's own
 *   guess did not.
 */

import { DatabaseSync } from 'node:sqlite';
import { CREATE_TABLES } from '../../database/schema';

let db;
const bind = (params = []) => params.map((p) => (p === undefined ? null : p));
const mockDriver = {
  runAsync: async (sql, params) => db.prepare(sql).run(...bind(params)),
  getAllAsync: async (sql, params) => db.prepare(sql).all(...bind(params)),
  getFirstAsync: async (sql, params) => db.prepare(sql).get(...bind(params)) ?? null,
  execAsync: async (sql) => db.exec(sql),
};
jest.mock('../../database', () => ({ getDatabase: jest.fn(async () => mockDriver) }));

const mockServer = {
  batchSync: jest.fn(),
  createEntry: jest.fn(),
  updateEntry: jest.fn(),
  deleteEntry: jest.fn(),
  getChanges: jest.fn(),
};
jest.mock('../../api/JournalApi', () => ({ JournalApi: mockServer }));
jest.mock('../../api/ApiClient', () => ({ ApiClient: {}, ApiError: class ApiError extends Error {} }));
jest.mock('../../api/MediaApi', () => ({ MediaApi: { uploadMedia: jest.fn() } }));

const mockRepository = {
  getByServerId: jest.fn(async () => null),
  getById: jest.fn(async () => null),
  markSynced: jest.fn(async () => {}),
  markSyncFailed: jest.fn(async () => {}),
  clearAudienceChanged: jest.fn(async () => {}),
  applyServerUpdate: jest.fn(async () => {}),
  createFromServer: jest.fn(async () => {}),
  hardDelete: jest.fn(async () => {}),
};
jest.mock('../../repositories', () => ({ JournalRepository: mockRepository }));

// Connectivity is the thing under test in the first describe block below, so this mock's
// `shouldSync` is controlled per test rather than fixed true like the sibling suites.
const mockNetwork = {
  shouldSync: jest.fn(async () => true),
  isOffline: jest.fn(() => false),
  initialize: jest.fn(async () => {}),
  addConnectionListener: jest.fn(),
  destroy: jest.fn(),
  getNetworkStatus: jest.fn(async () => ({ canSync: true })),
};
jest.mock('../NetworkMonitor', () => ({ NetworkMonitor: mockNetwork, NetworkState: {} }));

jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    getUserId: jest.fn(async () => null), // no recorded owner: the store-owner check lets sync run
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

/** The local rows, by local id, as DatabaseService.getEntryByLocalId would read them. */
const mockRows = new Map();
jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: {
    getPendingSyncEntries: jest.fn(async () => []),
    getMediaQueue: jest.fn(async () => []),
    getSyncMetadata: jest.fn(async () => null),
    setSyncMetadata: jest.fn(async () => {}),
    getEntryByLocalId: jest.fn(async (id) => mockRows.get(id) || null),
    updateEntry: jest.fn(async () => {}),
    updateMediaQueueItem: jest.fn(async () => {}),
  },
}));

jest.mock('../../services/JournalService', () => ({
  JournalService: {
    _queueMediaForUpload: jest.fn(async () => {}),
    fileService: { getFileInfo: jest.fn(async () => ({ exists: true })) },
  },
}));

const { SyncEngine } = require('../SyncEngine');
const { SyncQueue, SyncOperationType, OperationStatus } = require('../SyncQueue');

const clean = () => ({ created: [], updated: [], deleted: [], conflicts: [], serverTimestamp: null });

/** A memory the server already holds, with no unuploaded media to hold the push back. */
const row = (localId, extra = {}) => ({
  localId,
  syncStatus: 'pending',
  serverId: `S-${localId}`,
  contentBlocks: [{ type: 'text', content: 'the quay at dusk' }],
  location: null,
  ...extra,
});

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(CREATE_TABLES.sync_queue);
  mockRows.clear();
  jest.clearAllMocks();
  mockServer.batchSync.mockImplementation(async () => clean());
  mockServer.getChanges.mockImplementation(async () => ({ entries: [], deletedIds: [], serverTimestamp: null }));
  mockNetwork.shouldSync.mockImplementation(async () => true);
});

afterEach(() => db.close());

describe('a date/time/place edit queued while offline (spec.md Edge Cases)', () => {
  // ⚠ This one already passes: `sync()`'s connectivity gate and the batch path's pass-through
  // of `op.data` are both pre-existing and correct, and nothing about THIS file's fix touches
  // either. It is kept, deliberately, as the other half of bullet 3 -- the half
  // `JournalRepository.dateTimePlace.test.js` cannot show: that once a date/time/place edit is
  // queued at all (today it is not -- see that file's RED tests), the existing offline/online
  // machinery already carries it through untouched. Delete this and a future change that starts
  // filtering `op.data` before a resend would pass every other test here and still drop a
  // change made offline on the floor.
  it('is not sent while offline, and is sent on the very next sync once connectivity returns', async () => {
    mockRows.set('L1', row('L1', { date: '2026-12-25', time: { hour: 15, minute: 40 } }));
    const opId = await SyncQueue.enqueue({
      type: SyncOperationType.UPDATE_ENTRY,
      entityId: 'L1',
      serverId: 'S-L1',
      data: { local_id: 'L1', date: '2026-12-25', time: { hour: 15, minute: 40 } },
    });

    mockNetwork.shouldSync.mockImplementation(async () => false);

    const offlineResult = await SyncEngine.sync();

    expect(offlineResult.success).toBe(false);
    expect(mockServer.batchSync).not.toHaveBeenCalled();
    expect(mockServer.updateEntry).not.toHaveBeenCalled();
    expect((await SyncQueue.getOperation(opId)).status).toBe(OperationStatus.PENDING);

    // Connectivity returns.
    mockNetwork.shouldSync.mockImplementation(async () => true);
    mockServer.batchSync.mockImplementationOnce(async () => ({
      ...clean(),
      updated: [{ clientId: 'L1', serverId: 'S-L1', serverTimestamp: '2026-12-25T10:00:00Z' }],
    }));

    const onlineResult = await SyncEngine.sync();

    expect(onlineResult.success).toBe(true);
    expect(mockServer.batchSync).toHaveBeenCalledTimes(1);
    const [sentBody] = mockServer.batchSync.mock.calls[0];
    expect(sentBody.updates[0].entry).toEqual(
      expect.objectContaining({ date: '2026-12-25', time: { hour: 15, minute: 40 } }),
    );
    expect((await SyncQueue.getOperation(opId)).status).toBe(OperationStatus.COMPLETED);
  });
});

describe('location.capturedAt surviving the push from the queue to the batch sync call (098 T006/T010)', () => {
  // `_pushLocalChangesInner` sends a create's and an update's queued `data` straight through
  // to `JournalApi.batchSync` (`creates: creates.map(op => op.data)`, `updates: updates.map(op
  // => ({ entry: op.data, ... }))`) -- it never rebuilds `location` itself. The actual wire
  // shaping (`capturedAt` alongside `lat`/`lng`/`name`) happens one layer down, inside
  // `JournalApi._formatEntryForApi` (`JournalApi.capturedAt.test.js`), which this file mocks
  // out entirely. What belongs here is the guarantee that SyncEngine itself does not drop the
  // field somewhere between the queue and that call -- exactly the same shape as the
  // `timeOfDay`/`clearLocation` pass-through tests above, for the newer field.
  it('is on both a queued create and a queued update by the time batchSync is called', async () => {
    await SyncQueue.enqueue({
      type: SyncOperationType.CREATE_ENTRY,
      entityId: 'C1',
      data: {
        local_id: 'C1',
        location: { lat: 1, lng: 2, capturedAt: '2026-12-20T10:00:00.000Z' },
      },
    });
    await SyncQueue.enqueue({
      type: SyncOperationType.UPDATE_ENTRY,
      entityId: 'U4',
      serverId: 'S-U4',
      data: {
        local_id: 'U4',
        location: { lat: 3, lng: 4, capturedAt: '2026-12-21T08:00:00.000Z' },
      },
    });

    await SyncEngine.sync();

    expect(mockServer.batchSync).toHaveBeenCalledTimes(1);
    const [sentBody] = mockServer.batchSync.mock.calls[0];
    expect(sentBody.creates[0].location.capturedAt).toBe('2026-12-20T10:00:00.000Z');
    expect(sentBody.updates[0].entry.location.capturedAt).toBe('2026-12-21T08:00:00.000Z');
  });
});

describe("clearLocation surviving the single-operation fallback (research R1, R2's pieces don't apply here -- this is the carry-through)", () => {
  it('is still sent when the batch reply is lost and the update falls back to one at a time', async () => {
    mockRows.set('U1', row('U1', { location: null }));
    const opId = await SyncQueue.enqueue({
      type: SyncOperationType.UPDATE_ENTRY,
      entityId: 'U1',
      serverId: 'S-U1',
      data: { local_id: 'U1', clearLocation: true },
    });

    // ApiError.timeoutError(): client-side abort, the server may have committed -- the same
    // trigger `heldEntriesMeetBatchRules.test.js` uses to force the fallback.
    mockServer.batchSync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('Request timed out'), { code: 'TIMEOUT' });
    });
    mockServer.updateEntry.mockResolvedValue({ type: 'success' });

    await SyncEngine.sync();

    expect(mockServer.updateEntry).toHaveBeenCalledTimes(1);
    const [serverId, payload] = mockServer.updateEntry.mock.calls[0];
    expect(serverId).toBe('S-U1');
    expect(payload.clearLocation).toBe(true);
    expect((await SyncQueue.getOperation(opId)).status).toBe(OperationStatus.COMPLETED);
  });
});

describe("the server's answer replaces the local row (data-model.md, research R2)", () => {
  it('writes the response back onto the row, rather than only marking it synced', async () => {
    mockRows.set('U2', row('U2', { location: null, date: '2026-12-25' }));
    await SyncQueue.enqueue({
      type: SyncOperationType.UPDATE_ENTRY,
      entityId: 'U2',
      serverId: 'S-U2',
      data: { local_id: 'U2', clearLocation: true },
    });

    // Forces the single-operation path, whose response carries the server's own fields --
    // notably a piece location the server's R2 rule moved, which the phone could not have
    // computed itself and must take from this response rather than from what it sent.
    mockServer.batchSync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('Request timed out'), { code: 'TIMEOUT' });
    });
    const serverAnswer = {
      id: 'S-U2',
      location: null,
      updatedAt: '2026-12-25T12:00:00.000Z',
      contentBlocks: [{ type: 'text', content: 'the quay at dusk', location: null }],
    };
    mockServer.updateEntry.mockResolvedValue({ type: 'success', data: serverAnswer });

    await SyncEngine.sync();

    expect(mockRepository.applyServerUpdate).toHaveBeenCalledWith(
      'U2',
      expect.objectContaining({ updatedAt: serverAnswer.updatedAt }),
    );
  });

  // Code-review fix: `JournalEntryResponse.location` only ever carries `{lat, lng, name,
  // reported}` -- city/region/country/countryCode live nested under `reported`, never flat --
  // and `applyServerUpdate` -> `DatabaseService.updateEntry` reads those four flat. Passing
  // `server.location` straight through (the first version of this fix) nulled every one of them
  // on this path the moment a response carried a populated location, because none of the four
  // exists at the top level of `JournalEntryResponse.location`.
  it("unwraps the server's reported region rather than nulling city/region/country/countryCode", async () => {
    mockRows.set('U3', row('U3', { location: { lat: 38.7, lng: -9.1, name: 'Alfama' } }));
    await SyncQueue.enqueue({
      type: SyncOperationType.UPDATE_ENTRY,
      entityId: 'U3',
      serverId: 'S-U3',
      data: { local_id: 'U3' },
    });

    // Forces the single-operation fallback, same trigger as the sibling test above.
    mockServer.batchSync.mockImplementationOnce(async () => {
      throw Object.assign(new Error('Request timed out'), { code: 'TIMEOUT' });
    });
    const serverAnswer = {
      id: 'S-U3',
      location: {
        lat: 38.7,
        lng: -9.1,
        name: 'Alfama',
        reported: { city: 'Lisbon', region: 'Lisboa', country: 'Portugal', countryCode: 'PT' },
      },
      updatedAt: '2026-12-25T12:00:00.000Z',
      contentBlocks: [{ type: 'text', content: 'the quay at dusk' }],
    };
    mockServer.updateEntry.mockResolvedValue({ type: 'success', data: serverAnswer });

    await SyncEngine.sync();

    expect(mockRepository.applyServerUpdate).toHaveBeenCalledWith(
      'U3',
      expect.objectContaining({
        location: {
          lat: 38.7,
          lng: -9.1,
          name: 'Alfama',
          city: 'Lisbon',
          region: 'Lisboa',
          country: 'Portugal',
          countryCode: 'PT',
        },
      }),
    );
  });
});
