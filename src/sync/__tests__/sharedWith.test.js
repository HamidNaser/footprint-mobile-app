/**
 * 058 T003: `sharedWith` on the sync side (FR-006, FR-011, data-model `sharedWith`).
 *
 * - A pull takes the list from the server's copy, for a new memory and for one already held.
 * - A conflict the server wins lands the server's word WITH the server's list
 *   (`_acceptServerVersion`); a merge keeps the local word WITH the local list. Never a local
 *   list under a server word, or the other way round.
 * - A push that succeeded clears `audienceChanged` only while the stored list is still the one
 *   it carried.
 *
 * Real repository, real queue, real engine and real SQLite; only the network is substituted.
 */

jest.mock('../../database', () => {
  const { DatabaseSync: Sqlite } = require('node:sqlite');
  const { CREATE_TABLES, CREATE_INDEXES } = require('../../database/schema');
  let raw = null;
  const bind = (params = []) => params.map((p) => (p === undefined ? null : p));
  const connection = {
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, params) => raw.prepare(sql).run(...bind(params)),
    getFirstAsync: async (sql, params) => raw.prepare(sql).get(...bind(params)) ?? null,
    getAllAsync: async (sql, params) => raw.prepare(sql).all(...bind(params)),
    closeAsync: async () => {},
    withTransactionAsync: async (fn) => {
      raw.exec('BEGIN');
      try { await fn(); raw.exec('COMMIT'); } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
  };
  return {
    __rawDb: () => raw,
    __freshDatabase: () => {
      if (raw) raw.close();
      raw = new Sqlite(':memory:');
      for (const create of Object.values(CREATE_TABLES)) raw.exec(create);
      for (const index of CREATE_INDEXES) raw.exec(index);
      return raw;
    },
    getDatabase: async () => connection,
    initializeDatabase: async () => connection,
    clearDatabase: async () => {},
    closeDatabase: async () => {},
    getDatabaseStats: async () => ({}),
  };
});

jest.mock('../../api/ApiClient', () => ({
  ApiClient: {
    post: jest.fn(),
    patch: jest.fn(),
    get: jest.fn(),
    delete: jest.fn(),
  },
  ApiError: class ApiError extends Error {},
}));

jest.mock('../NetworkMonitor', () => ({
  NetworkMonitor: {
    shouldSync: jest.fn(async () => true),
    isOffline: jest.fn(() => false),
    initialize: jest.fn(async () => {}),
    addConnectionListener: jest.fn(),
    destroy: jest.fn(),
    getNetworkStatus: jest.fn(async () => ({ canSync: true })),
  },
  NetworkState: {},
}));

jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    isSyncEnabled: jest.fn(async () => true),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

jest.mock('../../services/JournalService', () => ({
  JournalService: {
    _queueMediaForUpload: jest.fn(async () => {}),
    fileService: { getFileInfo: jest.fn(async () => null) },
  },
}));

const { __freshDatabase, __rawDb } = require('../../database');
const { SyncEngine } = require('../SyncEngine');
const { ConflictResolver, ConflictType, ConflictStrategy } = require('../ConflictResolver');
const { SyncQueue, SyncOperationType } = require('../SyncQueue');
const { DatabaseService } = require('../../services/DatabaseService');
const { JournalRepository } = require('../../repositories');

const WORDS = [{ type: 'text', content: 'The lake, late on', order: 0 }];
const EDITED = [{ type: 'text', content: 'The lake, late on, still', order: 0 }];
const AUNTS = ['user-a', 'user-b'];
const COUSINS = ['user-c'];

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);
const storedList = (localId) => {
  const raw = storedRow(localId).shared_with;
  return raw == null ? null : JSON.parse(raw);
};

const serverCopy = (extra) => ({
  id: 'srv-1',
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-08',
  contentBlocks: WORDS,
  updatedAt: '2026-11-08T17:42:09.123Z',
  ...extra,
});

const lastQueuedUpdate = async () => {
  const ops = await SyncQueue.getPendingOperations();
  return ops.filter((o) => o.type === SyncOperationType.UPDATE_ENTRY).pop();
};

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  ConflictResolver.setDefaultStrategy(ConflictStrategy.LAST_WRITE_WINS);
});

describe('a pull', () => {
  it('stores a new memory with the server list', async () => {
    await SyncEngine._processServerEntry(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));

    const entry = await JournalRepository.getByServerId('srv-1');
    expect(entry.visibility).toBe('custom');
    expect(entry.sharedWith).toEqual(AUNTS);
  });

  it('hands the server list to applyServerUpdate for a memory already held', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));

    await SyncEngine._processServerEntry(serverCopy({
      visibility: 'custom',
      sharedWith: COUSINS,
      updatedAt: '2026-11-09T09:00:00.000Z',
    }));

    expect(storedList(held.localId)).toEqual(COUSINS);
  });

  it('a later server word clears the held list', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));

    await SyncEngine._processServerEntry(serverCopy({ visibility: 'family', updatedAt: '2026-11-09T09:00:00.000Z' }));

    expect(storedRow(held.localId).visibility).toBe('family');
    expect(storedList(held.localId)).toBeNull();
  });
});

describe('ConflictResolver', () => {
  const conflictOver = async (localEntry, server) => ({
    type: ConflictType.UPDATE_UPDATE,
    localEntry,
    serverEntry: server,
    localModified: localEntry.updatedAt,
    serverModified: server.updatedAt,
  });

  it('accepting the server copy lands its word with its list', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'family' }));
    const local = await JournalRepository.update(held.localId, { visibility: 'custom', sharedWith: AUNTS });

    await ConflictResolver.resolveConflict(
      await conflictOver(local, serverCopy({ visibility: 'custom', sharedWith: COUSINS, updatedAt: '2030-01-01T00:00:00.000Z' })),
      ConflictStrategy.SERVER_WINS,
    );

    expect(storedRow(held.localId).visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(COUSINS);
  });

  it('accepting a server word drops the local list', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'family' }));
    const local = await JournalRepository.update(held.localId, { visibility: 'custom', sharedWith: AUNTS });

    await ConflictResolver.resolveConflict(
      await conflictOver(local, serverCopy({ visibility: 'friends', sharedWith: null, updatedAt: '2030-01-01T00:00:00.000Z' })),
      ConflictStrategy.SERVER_WINS,
    );

    expect(storedRow(held.localId).visibility).toBe('friends');
    expect(storedList(held.localId)).toBeNull();
  });

  it('a merge keeps the local word with the local list, not the server one', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'family' }));
    const local = await JournalRepository.update(held.localId, { visibility: 'custom', sharedWith: AUNTS });

    await ConflictResolver.resolveConflict(
      await conflictOver(local, serverCopy({ visibility: 'custom', sharedWith: COUSINS, updatedAt: '2030-01-01T00:00:00.000Z' })),
      ConflictStrategy.MERGE,
    );

    expect(storedRow(held.localId).visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(AUNTS);
  });
});

describe('a push that succeeded', () => {
  it('keeps audienceChanged when a different list was picked while it was in flight', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));
    await JournalRepository.update(held.localId, { visibility: 'custom', sharedWith: COUSINS });
    const operation = await lastQueuedUpdate();

    await JournalRepository.update(held.localId, { visibility: 'custom', sharedWith: AUNTS });
    await SyncEngine._handleUpdateSuccess(operation, operation.data);

    expect(storedRow(held.localId).audience_changed).toBe(1);
    expect(storedList(held.localId)).toEqual(AUNTS);
  });

  it('clears it when the list stored is the one sent', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));
    await JournalRepository.update(held.localId, { visibility: 'custom', sharedWith: COUSINS });
    const operation = await lastQueuedUpdate();

    await SyncEngine._handleUpdateSuccess(operation, operation.data);

    expect(storedRow(held.localId).audience_changed).toBe(0);
  });

  it('a text edit leaves the list on the queued update as it was (FR-011)', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));
    await JournalRepository.update(held.localId, { contentBlocks: EDITED });

    const operation = await lastQueuedUpdate();
    expect(operation.data.visibility).toBe('custom');
    expect(operation.data.sharedWith).toEqual(AUNTS);
  });
});
