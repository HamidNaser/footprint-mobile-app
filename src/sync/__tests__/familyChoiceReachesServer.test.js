/**
 * 066 T022 (FR-010, US4 scenarios 1-2): each save by the author reaches the server with a word or
 * an audience kind that records the choice -- `immediate_family` is Close family, `family` and
 * `family_friends` are All family -- whether it is sent straight away or was saved offline,
 * queued, and synced later (batch or the single-item fallback), on a create and on an edit.
 *
 * Nothing on the phone resolves Close family or All family to a list of people before sending
 * (research.md, "Recording the choice": phone words and `audience.kind` already carry it), so
 * the server can record the choice. Real service, repository, queue, engine and SQLite; only the
 * network and files are substituted.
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

jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn(async () => 'cloud_sync'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
    isSyncEnabled: jest.fn(async () => true),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', CLOUD_SYNC: 'cloud_sync' },
}));

jest.mock('../../services/FileService', () => ({
  FileService: { persist: jest.fn(async (p) => p), getFileInfo: jest.fn(async () => null) },
  MediaType: { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio' },
}));

const { __freshDatabase, __rawDb } = require('../../database');
const { JournalService } = require('../../services/JournalService');
const { SyncEngine } = require('../SyncEngine');
const { SyncQueue, SyncOperationType } = require('../SyncQueue');
const { DatabaseService } = require('../../services/DatabaseService');
const { JournalRepository } = require('../../repositories');
const { ApiClient } = require('../../api/ApiClient');
const { NetworkMonitor } = require('../NetworkMonitor');

const WORDS = [{ type: 'text', content: 'The lake, late on', order: 0 }];
const PEOPLE = [{ userId: 'user-a', displayName: 'Aunt Ada' }];

// What the phone's save sheet hands the save, and what must reach the server.
const CHOICES = [
  { name: 'Close family', choice: { audienceKind: 'immediate_family' }, onTheWire: { audience: { kind: 'immediate_family' } } },
  { name: 'All family', choice: 'family', onTheWire: { visibility: 'family' } },
  { name: 'Family & Friends', choice: 'family_friends', onTheWire: { visibility: 'family_friends' } },
];

const create = (choice) => JournalService.createEntry({
  journalId: 'journal-1', userId: 'user-1', date: '2026-11-08', contentBlocks: WORDS, visibility: choice,
});

const batchAnswers = () => {
  ApiClient.post.mockImplementation(async (url, body) => ({
    created: body.creates.map((c) => ({ clientId: c.clientId, serverId: 'srv-new', resolvedAudience: PEOPLE })),
    updated: body.updates.map((u) => ({ clientId: u.clientId, serverId: u.serverId, resolvedAudience: PEOPLE })),
    deleted: [], conflicts: [], unresolvedAudience: [],
  }));
};
const singleItemAnswers = () => {
  ApiClient.post.mockImplementation(async (url, body) => {
    if (body && body.creates) throw Object.assign(new Error('bad batch'), { status: 400 });
    return { id: 'srv-new' };
  });
  ApiClient.patch.mockImplementation(async () => ({ id: 'srv-1' }));
};
const push = () => SyncEngine._pushLocalChanges();
const sentBatch = () => ApiClient.post.mock.calls.map(([, b]) => b).find((b) => b && b.creates);
const sentSingle = () => ApiClient.post.mock.calls.map(([, b]) => b).find((b) => b && !b.creates);

/** The choice, and nothing that would stand for people instead of it. */
const expectChoiceOnly = (sent, onTheWire) => {
  expect(sent).toMatchObject(onTheWire);
  expect(sent.audience?.kind).not.toBe('people');
  expect(sent.audience?.userIds).toBeUndefined();
  if (onTheWire.audience) expect(sent).not.toHaveProperty('visibility');
  else expect(sent).not.toHaveProperty('audience');
};

const setOffline = (offline) => {
  NetworkMonitor.shouldSync.mockImplementation(async () => !offline);
  NetworkMonitor.isOffline.mockImplementation(() => offline);
};

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(SyncEngine, 'sync').mockImplementation(async () => {});
  setOffline(false);
});
afterEach(() => { jest.restoreAllMocks(); });

describe.each(CHOICES)('$name', ({ choice, onTheWire }) => {
  it('a create reaches the server with the choice, in the batch', async () => {
    await create(choice);
    batchAnswers();
    await push();
    expectChoiceOnly(sentBatch().creates[0], onTheWire);
  });

  it('a create reaches the server with the choice, from the single-item fallback', async () => {
    await create(choice);
    singleItemAnswers();
    await push();
    expectChoiceOnly(sentSingle(), onTheWire);
  });

  it('saved offline, queued, and synced later, it still carries the choice', async () => {
    setOffline(true);
    const entry = await create(choice);
    expect(ApiClient.post).not.toHaveBeenCalled();
    expect((await SyncQueue.getPendingOperations()).length).toBeGreaterThan(0);

    setOffline(false);
    batchAnswers();
    await push();
    expectChoiceOnly(sentBatch().creates[0], onTheWire);
    expect(entry.localId).toBeTruthy();
  });

  it('a later edit of the memory\'s words, still offline, does not lose the choice', async () => {
    setOffline(true);
    const entry = await create(choice);
    await JournalRepository.update(entry.localId, { contentBlocks: [{ type: 'text', content: 'edited', order: 0 }] });

    setOffline(false);
    batchAnswers();
    await push();
    const batch = sentBatch();
    const sent = batch.creates[0] ?? batch.updates[0];
    expectChoiceOnly(sent, onTheWire);
  });

  it('choosing it on a memory already on the server sends it as an edit, with the choice', async () => {
    const held = await JournalRepository.createFromServer({
      id: 'srv-1', journalId: 'journal-1', userId: 'user-1', date: '2026-11-08',
      contentBlocks: WORDS, updatedAt: '2026-11-08T17:42:09.123Z', visibility: 'private',
    });
    await JournalService.reshareEntry(held.localId, choice);
    batchAnswers();
    await push();
    const sent = sentBatch().updates[0];
    expectChoiceOnly(sent, onTheWire);
    expect(sent.audienceChanged).toBe(true);
  });

  it('the same, queued while offline and synced later', async () => {
    const held = await JournalRepository.createFromServer({
      id: 'srv-1', journalId: 'journal-1', userId: 'user-1', date: '2026-11-08',
      contentBlocks: WORDS, updatedAt: '2026-11-08T17:42:09.123Z', visibility: 'private',
    });
    setOffline(true);
    await JournalService.reshareEntry(held.localId, choice);
    expect(ApiClient.post).not.toHaveBeenCalled();

    setOffline(false);
    singleItemAnswers();
    await push();
    const single = ApiClient.patch.mock.calls.map(([, b]) => b).pop();
    expectChoiceOnly(single, onTheWire);
  });
});
