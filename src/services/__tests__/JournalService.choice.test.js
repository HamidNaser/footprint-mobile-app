/**
 * 058 T005: `JournalService.createEntry` and `reshareEntry` take the sheet's choice (FR-005, FR-010).
 *
 * The choice is one of the four words, as before, or `{ visibility: 'custom', sharedWith: [ids] }`.
 * - A list with `custom` is kept and sent; a word keeps no list, even after a list was chosen.
 * - `custom` with an empty or missing list is refused and NOTHING is written (sharing fails closed).
 * - `reshareEntry` writes past the repository, so it sets `sharedWith` itself on every pick, and a
 *   memory the server already holds goes out with `audienceChanged`.
 *
 * Real service, real repository, real queue, real engine and real SQLite; only the network, the
 * file system and the timer-free sync trigger are substituted.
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
  ApiClient: { post: jest.fn(), patch: jest.fn(), get: jest.fn(), delete: jest.fn() },
  ApiError: class ApiError extends Error {},
}));

jest.mock('../../sync/NetworkMonitor', () => ({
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

jest.mock('../SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    isSyncEnabled: jest.fn(async () => true),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

jest.mock('../FileService', () => ({
  FileService: { persist: jest.fn(async (p) => p), getFileInfo: jest.fn(async () => null) },
  MediaType: { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio' },
}));

const { __freshDatabase, __rawDb } = require('../../database');
const { JournalService } = require('../JournalService');
const { SyncEngine } = require('../../sync/SyncEngine');
const { SyncQueue, SyncOperationType } = require('../../sync/SyncQueue');
const { DatabaseService } = require('../DatabaseService');
const { JournalRepository } = require('../../repositories');
const { ApiClient } = require('../../api/ApiClient');
const { ShareState } = require('../../database/schema');

const WORDS = [{ type: 'text', content: 'The lake, late on', order: 0 }];
const AUNTS = ['user-a', 'user-b'];
const COUSINS = ['user-c'];

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);
const storedList = (localId) => {
  const raw = storedRow(localId).shared_with;
  return raw == null ? null : JSON.parse(raw);
};
const entryCount = () => __rawDb().prepare('SELECT COUNT(*) AS n FROM journal_entries').get().n;
const queuedOps = () => SyncQueue.getPendingOperations();

const create = (visibility, extra = {}) =>
  JournalService.createEntry({
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: WORDS,
    visibility,
    ...extra,
  });

const serverCopy = (extra) => ({
  id: 'srv-1',
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-08',
  contentBlocks: WORDS,
  updatedAt: '2026-11-08T17:42:09.123Z',
  ...extra,
});

/** A memory the server holds, whose last share was refused. */
const refusedOnServer = async (extra) => {
  const held = await JournalRepository.createFromServer(serverCopy(extra));
  await JournalRepository.setShareState(held.localId, ShareState.REFUSED);
  return held;
};

const pushBatch = async () => {
  ApiClient.post.mockImplementation(async (url, body) => ({
    created: body.creates.map((c) => ({ clientId: c.clientId, serverId: 'srv-new' })),
    updated: body.updates.map((u) => ({ clientId: u.clientId, serverId: u.serverId })),
    deleted: [],
    conflicts: [],
    unresolvedAudience: [],
  }));
  await SyncEngine._pushLocalChanges();
  const [, body] = ApiClient.post.mock.calls.pop();
  return body;
};

beforeEach(async () => {
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  // The service pushes straight after a write; these tests push by hand, when they choose to.
  jest.spyOn(SyncEngine, 'sync').mockImplementation(async () => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('createEntry with a choice', () => {
  it('keeps a word as before, with no list', async () => {
    const entry = await create('family');

    expect(entry.visibility).toBe('family');
    expect(storedRow(entry.localId).visibility).toBe('family');
    expect(storedList(entry.localId)).toBeNull();
  });

  it('keeps the chosen people for {visibility:custom, sharedWith}', async () => {
    const entry = await create({ visibility: 'custom', sharedWith: AUNTS });

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(AUNTS);
    const [op] = await queuedOps();
    expect(op.type).toBe(SyncOperationType.CREATE_ENTRY);
    expect(op.data.sharedWith).toEqual(AUNTS);
  });

  it('also takes the choice spread out: visibility custom with sharedWith beside it', async () => {
    const entry = await create('custom', { sharedWith: COUSINS });

    expect(storedList(entry.localId)).toEqual(COUSINS);
  });

  it('sends the chosen people as audience {people} with no visibility', async () => {
    await create({ visibility: 'custom', sharedWith: AUNTS });

    const [item] = (await pushBatch()).creates;
    expect(item.audience).toEqual({ kind: 'people', userIds: AUNTS });
    expect(item).not.toHaveProperty('visibility');
  });

  it('holds its own copy: a later change to the caller array reaches nothing (FR-006)', async () => {
    const chosen = [...AUNTS];
    const entry = await create({ visibility: 'custom', sharedWith: chosen });
    chosen.push('user-z');

    expect(storedList(entry.localId)).toEqual(AUNTS);
  });

  it.each([
    ['an empty list', { visibility: 'custom', sharedWith: [] }],
    ['no list', { visibility: 'custom' }],
    ['a null list', { visibility: 'custom', sharedWith: null }],
    ['the bare word custom', 'custom'],
  ])('refuses custom with %s, and writes nothing (FR-005)', async (_label, choice) => {
    await expect(create(choice)).rejects.toMatchObject({ code: 'no_people_chosen' });

    expect(entryCount()).toBe(0);
    expect(await queuedOps()).toHaveLength(0);
    expect(SyncEngine.sync).not.toHaveBeenCalled();
  });

  it('a word chosen with a stale list beside it keeps no list', async () => {
    const entry = await create('friends', { sharedWith: AUNTS });

    expect(storedRow(entry.localId).visibility).toBe('friends');
    expect(storedList(entry.localId)).toBeNull();
  });

  it('defaults to private when no choice is given, as before', async () => {
    const entry = await JournalService.createEntry({ journalId: 'journal-1', userId: 'user-1', contentBlocks: WORDS });

    expect(entry.visibility).toBe('private');
    expect(storedList(entry.localId)).toBeNull();
  });
});

describe('reshareEntry with a choice', () => {
  it('Family chosen after a list leaves no list', async () => {
    const held = await refusedOnServer({ visibility: 'custom', sharedWith: AUNTS });
    expect(storedList(held.localId)).toEqual(AUNTS);

    const updated = await JournalService.reshareEntry(held.localId, 'family');

    expect(updated.visibility).toBe('family');
    expect(storedList(held.localId)).toBeNull();
    const [op] = (await queuedOps()).filter((o) => o.type === SyncOperationType.UPDATE_ENTRY);
    expect(op.data.visibility).toBe('family');
    expect(op.data.sharedWith).toBeNull();
    expect(op.data.audienceChanged).toBe(true);
  });

  it('a list reshared on a memory with a server id is queued and sent with audienceChanged (FR-010)', async () => {
    const held = await refusedOnServer({ visibility: 'family' });

    const updated = await JournalService.reshareEntry(held.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(updated.visibility).toBe('custom');
    expect(updated.sharedWith).toEqual(COUSINS);
    expect(updated.shareState ?? null).toBeNull();
    expect(storedList(held.localId)).toEqual(COUSINS);

    const ops = await queuedOps();
    expect(ops).toHaveLength(1);
    expect(ops[0].type).toBe(SyncOperationType.UPDATE_ENTRY);
    expect(ops[0].data.sharedWith).toEqual(COUSINS);
    expect(ops[0].data.audienceChanged).toBe(true);

    const items = (await pushBatch()).updates;
    expect(items).toHaveLength(1);
    expect(items[0].audience).toEqual({ kind: 'people', userIds: COUSINS });
    expect(items[0].audienceChanged).toBe(true);
    expect(items[0]).not.toHaveProperty('visibility');
  });

  it('the same list again, on a memory with a server id, still goes with audienceChanged', async () => {
    // A retry of a refused share is an explicit pick: the 048 rule for reshare does not compare.
    const held = await refusedOnServer({ visibility: 'custom', sharedWith: AUNTS });

    await JournalService.reshareEntry(held.localId, { visibility: 'custom', sharedWith: [...AUNTS].reverse() });

    const [item] = (await pushBatch()).updates;
    expect(item.audience).toEqual({ kind: 'people', userIds: [...AUNTS].reverse() });
    expect(item.audienceChanged).toBe(true);
  });

  it('a list reshared on a memory the server never held is queued as a create with that list, and no flag', async () => {
    const entry = await create('friends');
    // As a final refusal leaves it: the create taken off the queue.
    __rawDb().exec('DELETE FROM sync_queue');
    await JournalRepository.setShareState(entry.localId, ShareState.REFUSED);

    await JournalService.reshareEntry(entry.localId, { visibility: 'custom', sharedWith: AUNTS });

    const ops = await queuedOps();
    expect(ops).toHaveLength(1);
    expect(ops[0].type).toBe(SyncOperationType.CREATE_ENTRY);
    expect(ops[0].data.sharedWith).toEqual(AUNTS);
    expect(ops[0].data.audienceChanged).not.toBe(true);

    const [item] = (await pushBatch()).creates;
    expect(item.audience).toEqual({ kind: 'people', userIds: AUNTS });
  });

  it.each([
    ['an empty list', { visibility: 'custom', sharedWith: [] }],
    ['no list', { visibility: 'custom' }],
    ['the bare word custom', 'custom'],
  ])('refuses custom with %s and changes nothing, refusal kept (FR-005)', async (_label, choice) => {
    const held = await refusedOnServer({ visibility: 'custom', sharedWith: AUNTS });
    const before = storedRow(held.localId);

    await expect(JournalService.reshareEntry(held.localId, choice)).rejects.toMatchObject({
      code: 'no_people_chosen',
    });

    expect(storedRow(held.localId)).toEqual(before);
    expect(await queuedOps()).toHaveLength(0);
  });

  it('a word stays accepted as before', async () => {
    const held = await refusedOnServer({ visibility: 'private' });

    const updated = await JournalService.reshareEntry(held.localId, 'friends');

    expect(updated.visibility).toBe('friends');
    expect(storedList(held.localId)).toBeNull();
  });
});
