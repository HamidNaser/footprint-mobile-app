/**
 * 065 T033: Close family is kept on the phone as a PENDING AUDIENCE KIND, because the Hub does not
 * take `immediate_family` as a visibility word (research, "Sharing").
 *
 * - The memory stores the kind (`pending_audience_kind`) and, until the server answers, the
 *   narrowest word (`private`) with no list: it never reads as shared before it is.
 * - It is sent as `audience: {kind: 'immediate_family'}` with no `visibility`, in the batch and
 *   in the single-item fallback, on a create and on an update (a re-share).
 * - A text edit or a re-queue keeps it; a newer pick replaces it.
 * - On success the memory becomes `custom` plus the returned people (`resolvedAudience`), and the
 *   kind is cleared -- on the batch path AND the single-item fallback.
 * - On any failure it stays pending; it never silently becomes private or family.
 * - A memory with no pending kind is never re-resolved (FR-014).
 *
 * Real service, repository, queue, engine and SQLite; only the network and files are substituted.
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
const { ShareState } = require('../../database/schema');

const WORDS = [{ type: 'text', content: 'The lake, late on', order: 0 }];
const KIND = 'immediate_family';
const PEOPLE = [
  { userId: 'user-a', displayName: 'Aunt Ada' },
  { userId: 'user-b', displayName: 'Brother Ben' },
];

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);
const storedList = (localId) => {
  const raw = storedRow(localId).shared_with;
  return raw == null ? null : JSON.parse(raw);
};

const create = (choice, extra = {}) =>
  JournalService.createEntry({
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: WORDS,
    visibility: choice,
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

/** The Hub's batch answer: every create and update saved, naming `people` back. */
const batchAnswers = (people) => {
  ApiClient.post.mockImplementation(async (url, body) => ({
    created: body.creates.map((c) => ({
      clientId: c.clientId, serverId: 'srv-new', ...(people ? { resolvedAudience: people } : {}),
    })),
    updated: body.updates.map((u) => ({
      clientId: u.clientId, serverId: u.serverId, ...(people ? { resolvedAudience: people } : {}),
    })),
    deleted: [],
    conflicts: [],
    unresolvedAudience: [],
  }));
};

/** The batch is refused outright (a 4xx), so each operation goes down the single-item routes. */
const singleItemAnswers = (people) => {
  ApiClient.post.mockImplementation(async (url, body) => {
    if (body && body.creates) throw Object.assign(new Error('bad batch'), { status: 400 });
    return { id: 'srv-new', ...(people ? { resolvedAudience: people } : {}) };
  });
  ApiClient.patch.mockImplementation(async () => ({
    id: 'srv-1', ...(people ? { resolvedAudience: people } : {}),
  }));
};

const push = () => SyncEngine._pushLocalChanges();

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(SyncEngine, 'sync').mockImplementation(async () => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('saving to Close family', () => {
  it('keeps the kind on the memory, private with no list until the server answers', async () => {
    const entry = await create({ audienceKind: KIND });

    const row = storedRow(entry.localId);
    expect(row.pending_audience_kind).toBe(KIND);
    expect(row.visibility).toBe('private');
    expect(storedList(entry.localId)).toBeNull();
    expect((await JournalRepository.getByLocalId(entry.localId)).pendingAudienceKind).toBe(KIND);
  });

  it('also takes the kind spread beside the word (the save handler passes ...audience)', async () => {
    const entry = await JournalService.createEntry({
      journalId: 'journal-1', userId: 'user-1', contentBlocks: WORDS, audienceKind: KIND,
    });
    expect(storedRow(entry.localId).pending_audience_kind).toBe(KIND);
  });

  it('refuses a kind the phone does not know, and writes nothing', async () => {
    await expect(create({ audienceKind: 'everyone_ever' })).rejects.toMatchObject({
      code: 'unknown_audience_kind',
    });
    expect(__rawDb().prepare('SELECT COUNT(*) AS n FROM journal_entries').get().n).toBe(0);
  });

  it('a memory saved with a word has no pending kind', async () => {
    const entry = await create('family');
    expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
  });

  it('sends audience {kind} and no visibility in the batch', async () => {
    await create({ audienceKind: KIND });
    batchAnswers(PEOPLE);

    await push();

    const [, body] = ApiClient.post.mock.calls.pop();
    expect(body.creates[0].audience).toEqual({ kind: KIND });
    expect(body.creates[0]).not.toHaveProperty('visibility');
  });

  it('sends audience {kind} and no visibility from the single-item fallback', async () => {
    await create({ audienceKind: KIND });
    singleItemAnswers(PEOPLE);

    await push();

    const single = ApiClient.post.mock.calls.map(([, b]) => b).find((b) => !b.creates);
    expect(single.audience).toEqual({ kind: KIND });
    expect(single).not.toHaveProperty('visibility');
  });
});

describe('on success', () => {
  it.each([
    ['batch', batchAnswers],
    ['single-item fallback', singleItemAnswers],
  ])('%s: stores custom with the returned people and clears the kind', async (_name, answers) => {
    const entry = await create({ audienceKind: KIND });
    answers(PEOPLE);

    await push();

    const row = storedRow(entry.localId);
    expect(row.visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(['user-a', 'user-b']);
    expect(row.pending_audience_kind).toBeNull();
    expect(row.sync_status).toBe('synced');
  });

  it.each([
    ['batch', batchAnswers],
    ['single-item fallback', singleItemAnswers],
  ])('%s: the names stay reachable for the message (T025)', async (_name, answers) => {
    const entry = await create({ audienceKind: KIND });
    answers(PEOPLE);
    const events = [];
    const off = SyncEngine.on('entry_synced', (payload) => events.push(payload));

    await push();

    off();
    const mine = events.find((e) => e.localId === entry.localId);
    expect(mine.resolvedAudience).toEqual(PEOPLE);
  });

  it.each([
    ['batch', batchAnswers],
    ['single-item fallback', singleItemAnswers],
  ])('%s: an update (re-share) lands the same way', async (_name, answers) => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    answers(PEOPLE);

    await push();

    const row = storedRow(held.localId);
    expect(row.visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(['user-a', 'user-b']);
    expect(row.pending_audience_kind).toBeNull();
    expect(row.audience_changed).toBe(0);
  });

  it('a re-share sends audience {kind} and audienceChanged, with no visibility', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'family' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    batchAnswers(PEOPLE);

    await push();

    const [, body] = ApiClient.post.mock.calls.pop();
    expect(body.updates[0].audience).toEqual({ kind: KIND });
    expect(body.updates[0].audienceChanged).toBe(true);
    expect(body.updates[0]).not.toHaveProperty('visibility');
  });

  it('an empty answer is stored as nobody, still custom, and the kind is cleared', async () => {
    const entry = await create({ audienceKind: KIND });
    batchAnswers([]);

    await push();

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual([]);
    expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
  });

  it('a reply with no resolvedAudience at all drops the kind and stays private (never guessed)', async () => {
    const entry = await create({ audienceKind: KIND });
    batchAnswers(null);

    await push();

    const row = storedRow(entry.localId);
    expect(row.pending_audience_kind).toBeNull();
    expect(row.visibility).toBe('private');
    expect(storedList(entry.localId)).toBeNull();
  });

  it('a newer pick made while the push was in flight is not overwritten', async () => {
    const entry = await create({ audienceKind: KIND });
    ApiClient.post.mockImplementation(async (url, body) => {
      await JournalService.reshareEntry(entry.localId, 'friends');
      return {
        created: body.creates.map((c) => ({ clientId: c.clientId, serverId: 'srv-new', resolvedAudience: PEOPLE })),
        updated: [], deleted: [], conflicts: [], unresolvedAudience: [],
      };
    });

    await push();

    const row = storedRow(entry.localId);
    expect(row.visibility).toBe('friends');
    expect(storedList(entry.localId)).toBeNull();
    expect(row.pending_audience_kind).toBeNull();
  });

  it('a memory with no pending kind keeps its people even if a reply names others (FR-014)', async () => {
    const entry = await create({ visibility: 'custom', sharedWith: ['user-z'] });
    batchAnswers(PEOPLE);

    await push();

    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(['user-z']);
  });

  it('a memory with a word keeps its word', async () => {
    const entry = await create('family');
    batchAnswers(PEOPLE);

    await push();

    expect(storedRow(entry.localId).visibility).toBe('family');
    expect(storedList(entry.localId)).toBeNull();
  });
});

describe('on failure', () => {
  it('a batch that fails to arrive leaves the kind pending and private', async () => {
    const entry = await create({ audienceKind: KIND });
    ApiClient.post.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'TIMEOUT' }));

    await push();

    const row = storedRow(entry.localId);
    expect(row.pending_audience_kind).toBe(KIND);
    expect(row.visibility).toBe('private');
    expect(row.sync_status).not.toBe('synced');
  });

  it('a share the server could not work out yet keeps the kind for the next send', async () => {
    const entry = await create({ audienceKind: KIND });
    ApiClient.post.mockImplementation(async (url, body) => ({
      created: [], updated: [], deleted: [], conflicts: [],
      unresolvedAudience: body.creates.map((c) => ({ clientId: c.clientId, reason: 'source_unavailable' })),
    }));

    await push();

    const row = storedRow(entry.localId);
    expect(row.pending_audience_kind).toBe(KIND);
    expect(row.visibility).toBe('private');
  });
});

describe('kept through re-queue and re-share', () => {
  it('a text edit before it is sent keeps the kind', async () => {
    const entry = await create({ audienceKind: KIND });

    await JournalRepository.update(entry.localId, {
      contentBlocks: [{ type: 'text', content: 'edited', order: 0 }],
    });

    expect(storedRow(entry.localId).pending_audience_kind).toBe(KIND);
    expect(storedRow(entry.localId).visibility).toBe('private');
  });

  it('a text edit of a held memory still pending its kind sends the kind again', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    await JournalRepository.update(held.localId, {
      contentBlocks: [{ type: 'text', content: 'edited', order: 0 }],
    });
    batchAnswers(PEOPLE);

    await push();

    const [, body] = ApiClient.post.mock.calls.pop();
    expect(body.updates.every((u) => u.audience && u.audience.kind === KIND)).toBe(true);
  });

  it('a refused share re-shared to Close family queues the kind again', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'family' }));
    await JournalRepository.setShareState(held.localId, 'refused');

    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });

    const row = storedRow(held.localId);
    expect(row.pending_audience_kind).toBe(KIND);
    expect(row.share_state).toBeNull();
    const ops = await SyncQueue.getPendingOperations();
    expect(ops.pop().data.pendingAudienceKind).toBe(KIND);
  });

  it('picking a word afterwards replaces the pending kind', async () => {
    const entry = await create({ audienceKind: KIND });

    await JournalService.reshareEntry(entry.localId, 'family');

    const row = storedRow(entry.localId);
    expect(row.pending_audience_kind).toBeNull();
    expect(row.visibility).toBe('family');
  });

  it('picking chosen people afterwards replaces the pending kind', async () => {
    const entry = await create({ audienceKind: KIND });

    await JournalRepository.update(entry.localId, { visibility: 'custom', sharedWith: ['user-q'] });

    expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
    expect(storedList(entry.localId)).toEqual(['user-q']);
  });
});
