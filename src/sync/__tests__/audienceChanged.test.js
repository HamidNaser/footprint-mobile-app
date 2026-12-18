/**
 * The phone says when the audience REALLY changed (048 R4, FR-020, US3-AS7).
 *
 * The phone re-sends a memory's `visibility` word on every edit -- a text edit included -- and
 * never sends a list. For a row still holding `family`, `friends` or `family_friends` that is
 * byte for byte what deliberately picking the word looks like, so the server cannot tell them
 * apart, and a blocked person would be removed by an edit of the words. `audienceChanged: true`
 * is how the updated phone says "the person picked a different one", and only then.
 *
 * Real repository, real queue, real engine, real serialiser and real SQLite (Node's engine under
 * production's schema); only the network is substituted, so what is asserted is the request
 * body the server would see.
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
const { ApiClient } = require('../../api/ApiClient');
const { SyncEngine } = require('../SyncEngine');
const { SyncQueue, SyncOperationType } = require('../SyncQueue');
const { DatabaseService } = require('../../services/DatabaseService');
const { JournalRepository } = require('../../repositories');
const { JournalApi } = require('../../api/JournalApi');

const WORDS = [{ type: 'text', content: 'The lake, late on', order: 0 }];
const EDITED = [{ type: 'text', content: 'The lake, late on, still', order: 0 }];

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);

/** A memory the server holds, as a pull leaves it, holding the word `visibility`. */
const heldByTheServer = (visibility = 'family') =>
  JournalRepository.createFromServer({
    id: 'srv-1',
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: WORDS,
    visibility,
    updatedAt: '2026-11-08T17:42:09.123Z',
  });

/** The one pending UPDATE_ENTRY the repository queued last. */
const lastQueuedUpdate = async () => {
  const ops = await SyncQueue.getPendingOperations();
  return ops.filter((o) => o.type === SyncOperationType.UPDATE_ENTRY).pop();
};

/** Push the queue as one batch and return the update item the server was sent. */
async function pushBatchAndReadItem() {
  ApiClient.post.mockImplementation(async (url, body) => ({
    created: [],
    updated: body.updates.map((u) => ({ clientId: u.clientId, serverId: u.serverId })),
    deleted: [],
    conflicts: [],
    unresolvedAudience: [],
  }));
  await SyncEngine._pushLocalChanges();
  const [, body] = ApiClient.post.mock.calls.pop();
  return body.updates[0];
}

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('a text edit', () => {
  it('sends no audienceChanged flag, whatever word the memory holds', async () => {
    for (const word of ['family', 'friends', 'family_friends', 'custom']) {
      __freshDatabase();
      await DatabaseService.initialize();
      const entry = await heldByTheServer(word);

      // The editor re-sends the word it showed, unchanged.
      await JournalRepository.update(entry.localId, { contentBlocks: EDITED, visibility: word });

      const item = await pushBatchAndReadItem();
      if (word === 'custom') {
        // 058 contracts/phone.md: a text edit of a custom memory sends neither the word nor an
        // audience, so the Hub leaves the stored people exactly as they are (FR-011).
        expect(item).not.toHaveProperty('visibility');
        expect(item).not.toHaveProperty('audience');
      } else {
        expect(item.visibility).toBe(word);
      }
      expect(item).not.toHaveProperty('audienceChanged');
      expect(storedRow(entry.localId).audience_changed).toBe(0);
    }
  });

  it('sends none on the single-edit route either', async () => {
    const entry = await heldByTheServer('family');
    await JournalRepository.update(entry.localId, { contentBlocks: EDITED, visibility: 'family' });

    const patch = ApiClient.patch.mockResolvedValue({ id: 'srv-1' });
    await SyncEngine._processSingleOperation(await lastQueuedUpdate());

    const [, body] = patch.mock.calls[0];
    expect(body.visibility).toBe('family');
    expect(body).not.toHaveProperty('audienceChanged');
  });
});

describe('picking a different audience', () => {
  it('sends audienceChanged: true in the batch update item', async () => {
    const entry = await heldByTheServer('family');

    await JournalRepository.update(entry.localId, { visibility: 'friends' });

    expect(storedRow(entry.localId).audience_changed).toBe(1);
    const item = await pushBatchAndReadItem();
    expect(item.visibility).toBe('friends');
    expect(item.audienceChanged).toBe(true);
  });

  it('sends audienceChanged: true on the single-edit route', async () => {
    const entry = await heldByTheServer('family');
    await JournalRepository.update(entry.localId, { visibility: 'family_friends' });

    const patch = ApiClient.patch.mockResolvedValue({ id: 'srv-1' });
    await SyncEngine._processSingleOperation(await lastQueuedUpdate());

    expect(patch.mock.calls[0][1].audienceChanged).toBe(true);
  });

  it('is said once: after that push succeeds the next text edit does not say it', async () => {
    const entry = await heldByTheServer('family');
    await JournalRepository.update(entry.localId, { visibility: 'friends' });

    const first = await pushBatchAndReadItem();
    expect(first.audienceChanged).toBe(true);
    expect(storedRow(entry.localId).audience_changed).toBe(0);

    await JournalRepository.update(entry.localId, { contentBlocks: EDITED, visibility: 'friends' });
    const second = await pushBatchAndReadItem();
    expect(second.visibility).toBe('friends');
    expect(second).not.toHaveProperty('audienceChanged');
  });

  it('keeps the flag when the audience was changed again while the push was in flight', async () => {
    const entry = await heldByTheServer('family');
    await JournalRepository.update(entry.localId, { visibility: 'friends' });
    const operation = await lastQueuedUpdate();

    // The push carried `friends`; before its answer lands, the person picks Family & Friends.
    await JournalRepository.update(entry.localId, { visibility: 'family_friends' });
    await SyncEngine._handleUpdateSuccess(operation, { visibility: 'friends', audienceChanged: true });

    expect(storedRow(entry.localId).audience_changed).toBe(1);
    expect(storedRow(entry.localId).visibility).toBe('family_friends');
  });

  it('keeps the flag when the push fails', async () => {
    const entry = await heldByTheServer('family');
    await JournalRepository.update(entry.localId, { visibility: 'friends' });
    ApiClient.patch.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));

    await expect(SyncEngine._processSingleOperation(await lastQueuedUpdate())).rejects.toBeDefined();

    expect(storedRow(entry.localId).audience_changed).toBe(1);
  });

  it('a memory the server does not hold yet carries no flag (a create sends none)', async () => {
    const entry = await JournalRepository.createEntry({
      journalId: 'journal-1', userId: 'user-1', date: '2026-11-08',
      contentBlocks: WORDS, visibility: 'family',
    });

    await JournalRepository.update(entry.localId, { visibility: 'friends' });

    expect(storedRow(entry.localId).audience_changed).toBe(0);
  });
});

describe('a pull that applies the server\'s word', () => {
  it('clears the flag', async () => {
    const entry = await heldByTheServer('family');
    __rawDb().prepare('UPDATE journal_entries SET audience_changed = 1 WHERE local_id = ?').run(entry.localId);

    await JournalRepository.applyServerUpdate(entry.localId, {
      visibility: 'custom',
      updatedAt: '2026-11-09T09:00:00.000Z',
    });

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedRow(entry.localId).audience_changed).toBe(0);
  });
});

describe('JournalApi', () => {
  it('never puts audienceChanged on a create', () => {
    const body = JournalApi._formatEntryForApi({ localId: 'l', journalId: 'j', visibility: 'friends', audienceChanged: true });
    expect(body).not.toHaveProperty('audienceChanged');
  });
});
