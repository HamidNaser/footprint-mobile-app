/**
 * @jest-environment jsdom
 */
// Feature 076 review (FR-008): on the phone browser the sync queue is the REAL SyncQueue on the
// REAL web database (`src/database/index.web.js`). The shim used to ignore `WHERE status = ?`
// and never apply `UPDATE sync_queue SET status = ?`, so markCompleted did nothing and every
// sync cycle sent the same operations again. Here the real SyncEngine push runs twice against a
// stand-in Hub; each queued operation must reach the server exactly once.

jest.mock('../../database', () => jest.requireActual('../../database/index.web'));
jest.mock('../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'storage', available: true, message: '' })),
}));
jest.mock('../../api/ApiClient', () => ({
  ApiClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  ApiError: class ApiError extends Error {},
}));
jest.mock('../NetworkMonitor', () => ({
  NetworkMonitor: {
    initialize: jest.fn(),
    isOnline: jest.fn().mockReturnValue(true),
    isOffline: jest.fn().mockReturnValue(false),
    shouldSync: jest.fn().mockResolvedValue(true),
    addConnectionListener: jest.fn(),
    destroy: jest.fn(),
  },
  NetworkState: { ONLINE: 'online', OFFLINE: 'offline', UNKNOWN: 'unknown' },
}));
jest.mock('../ConflictResolver', () => ({
  ConflictResolver: { processServerConflicts: jest.fn().mockResolvedValue([]), resolveConflict: jest.fn() },
  ResolutionResult: { NO_CONFLICT: 'no_conflict', REQUIRES_MANUAL: 'requires_manual' },
}));
jest.mock('../../api/MediaApi', () => ({ MediaApi: {} }));
jest.mock('../../repositories', () => ({
  JournalRepository: {
    markSynced: jest.fn(),
    getById: jest.fn(),
    getByServerId: jest.fn(),
    hardDelete: jest.fn(),
    applyServerUpdate: jest.fn(),
  },
}));
jest.mock('../../services/JournalService', () => ({ JournalService: { on: jest.fn(), emit: jest.fn() } }));
jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn().mockResolvedValue('hybrid'),
    getDefaultJournalId: jest.fn().mockResolvedValue('j1'),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', HYBRID: 'hybrid', CLOUD: 'cloud' },
}));
jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: {
    getEntryByLocalId: jest.fn().mockResolvedValue(null),
    getSyncMetadata: jest.fn().mockResolvedValue(null),
    setSyncMetadata: jest.fn(),
    getPendingMediaUploads: jest.fn().mockResolvedValue([]),
  },
}));

const { SyncEngine } = require('../SyncEngine');
const { SyncQueue, OperationStatus } = require('../SyncQueue');
const { ApiClient } = require('../../api/ApiClient');
const web = require('../../database/index.web');

const SERVER_TIME = '2026-12-24T09:00:00.000Z';

const createOp = (localId, title) => ({
  type: 'create_entry',
  entityId: localId,
  data: {
    local_id: localId,
    journal_id: 'j1',
    date: '2026-12-24',
    title,
    content_blocks: '[]',
    visibility: 'private',
    created_at: SERVER_TIME,
    updated_at: SERVER_TIME,
  },
});

beforeEach(async () => {
  jest.clearAllMocks();
  window.localStorage.clear();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await web.clearDatabase();
  await web.initializeDatabase();
});
afterEach(() => jest.restoreAllMocks());

describe('SyncQueue on the web database', () => {
  it('the pending list leaves out an operation once it is completed', async () => {
    const first = await SyncQueue.enqueue(createOp('entry_a', 'A'));
    const second = await SyncQueue.enqueue(createOp('entry_b', 'B'));
    await SyncQueue.markCompleted(first, { serverId: 'srv-1' });
    const pending = await SyncQueue.getPendingOperations();
    expect(pending.map((op) => op.id)).toEqual([second]);
    expect((await SyncQueue.getOperation(first)).status).toBe(OperationStatus.COMPLETED);
    expect(await SyncQueue.getPendingCount()).toBe(1);
  });

  it('enqueueBatch works on the web (a transaction) and markFailed counts retries', async () => {
    const [a] = await SyncQueue.enqueueBatch([createOp('entry_a', 'A'), createOp('entry_b', 'B')]);
    await SyncQueue.markFailed(a, 'boom');
    await SyncQueue.markFailed(a, 'boom');
    const op = await SyncQueue.getOperation(a);
    expect(op.status).toBe(OperationStatus.FAILED);
    expect(op.retryCount).toBe(2);
    expect(op.lastError).toBe('boom');
    expect((await SyncQueue.getStats()).total).toBe(2);
  });

  it('two sync cycles send each queued operation to the server exactly once', async () => {
    const sent = [];
    ApiClient.post.mockImplementation(async (url, payload) => {
      const body = JSON.parse(JSON.stringify(payload ?? {}));
      const created = (body.creates || []).map((create, i) => {
        sent.push(create.clientId);
        return { clientId: create.clientId, serverId: `srv-${sent.length}-${i}`, serverTimestamp: SERVER_TIME };
      });
      return { created, updated: [], deleted: [], conflicts: [], serverTimestamp: SERVER_TIME };
    });
    await SyncQueue.enqueue(createOp('entry_a', 'A'));
    await SyncQueue.enqueue(createOp('entry_b', 'B'));

    await SyncEngine._pushLocalChanges();
    await SyncEngine._pushLocalChanges();

    expect(sent.sort()).toEqual(['entry_a', 'entry_b']);
    expect(await SyncQueue.getPendingOperations()).toEqual([]);
  });
});
