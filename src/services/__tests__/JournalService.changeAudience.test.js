/**
 * 071 T004: `JournalService.changeAudience(localId, choice)` (FR-002, FR-005, SC-003, research R3).
 *
 * - A memory the server holds: needs a connection, sends ONLY the audience (T003), and writes the
 *   phone's copy only after the server answers -- never marking the memory as waiting to be sent.
 * - Offline, a refusal or any failure: nothing written, a coded error, the old audience stays.
 * - A memory the server does not have yet: the existing `reshareEntry` path.
 *
 * Real service, real repository, real queue and real SQLite; only the network is substituted.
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
const { NetworkMonitor } = require('../../sync/NetworkMonitor');
const { OperationStatus } = require('../../sync/SyncQueue');

const WORDS = [{ type: 'text', content: 'The lake, late on', order: 0 }];
const AUNTS = ['user-a', 'user-b'];
const COUSINS = ['user-c'];

const storedRow = (localId) =>
  __rawDb().prepare('SELECT * FROM journal_entries WHERE local_id = ?').get(localId);
const storedList = (localId) => {
  const raw = storedRow(localId).shared_with;
  return raw == null ? null : JSON.parse(raw);
};
const queuedOps = () => SyncQueue.getPendingOperations();

const serverCopy = (extra) => ({
  id: 'srv-1',
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-08',
  contentBlocks: WORDS,
  updatedAt: '2026-11-08T17:42:09.123Z',
  ...extra,
});

/** A memory the server holds, stored on the phone as synced. */
const heldOnServer = (extra) => JournalRepository.createFromServer(serverCopy(extra));

/** The server's answer to the PATCH: its copy as stored, plus who it resolved to. */
const answer = (extra) => serverCopy({ updatedAt: '2026-12-21T10:00:00.000Z', ...extra });
const people = (ids) => ids.map((userId) => ({ userId, displayName: `Name ${userId}` }));

const patchBody = () => {
  expect(ApiClient.patch).toHaveBeenCalledTimes(1);
  return ApiClient.patch.mock.calls[0][1];
};

beforeEach(async () => {
  jest.clearAllMocks();
  ApiClient.get.mockReset();
  ApiClient.patch.mockReset();
  ApiClient.post.mockReset();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  __freshDatabase();
  await DatabaseService.initialize();
  NetworkMonitor.isOffline.mockReturnValue(false);
  jest.spyOn(SyncEngine, 'sync').mockImplementation(async () => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('changeAudience on a memory the server holds', () => {
  it('sends only the audience, then writes the server answer, with nothing queued', async () => {
    const held = await heldOnServer({ visibility: 'private' });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'friends', resolvedAudience: people(COUSINS) }));

    const result = await JournalService.changeAudience(held.localId, 'friends');

    const [url, body] = ApiClient.patch.mock.calls[0];
    expect(url).toContain('srv-1');
    expect(body).toEqual({ visibility: 'friends', audienceChanged: true });
    const row = storedRow(held.localId);
    expect(row.visibility).toBe('friends');
    expect(row.shared_with).toBeNull();
    expect(row.pending_audience_kind).toBeNull();
    expect(row.sync_status).toBe('synced');
    expect(row.audience_changed).toBe(0);
    expect(await queuedOps()).toEqual([]);
    expect(result.entry.visibility).toBe('friends');
    expect(result.peopleCount).toBe(1);
  });

  it('writes nothing before the server answers', async () => {
    const held = await heldOnServer({ visibility: 'private' });
    let release;
    ApiClient.patch.mockReturnValue(new Promise((r) => { release = r; }));

    const pending = JournalService.changeAudience(held.localId, 'family');
    await new Promise((r) => setImmediate(r));
    expect(storedRow(held.localId).visibility).toBe('private');

    release(answer({ visibility: 'family', resolvedAudience: people(AUNTS) }));
    await pending;
    expect(storedRow(held.localId).visibility).toBe('family');
  });

  it('chosen people: sends audience {people} and stores exactly the people the server resolved', async () => {
    const held = await heldOnServer({ visibility: 'family' });
    ApiClient.patch.mockResolvedValue(
      answer({ visibility: 'custom', sharedWith: AUNTS, resolvedAudience: people(AUNTS) }),
    );

    const result = await JournalService.changeAudience(held.localId, { visibility: 'custom', sharedWith: AUNTS });

    expect(patchBody()).toEqual({ audience: { kind: 'people', userIds: AUNTS }, audienceChanged: true });
    expect(storedRow(held.localId).visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(AUNTS);
    expect(result.peopleCount).toBe(2);
  });

  it("the server's resolvedAudience sets the stored people, and so the count shown", async () => {
    const held = await heldOnServer({ visibility: 'private' });
    // The server dropped someone it would not share with: its answer, not the pick, is the truth.
    ApiClient.patch.mockResolvedValue(
      answer({ visibility: 'custom', sharedWith: ['user-a'], resolvedAudience: people(['user-a']) }),
    );

    const result = await JournalService.changeAudience(held.localId, { visibility: 'custom', sharedWith: AUNTS });

    expect(storedList(held.localId)).toEqual(['user-a']);
    expect(result.peopleCount).toBe(1);
  });

  it('Close family: sends immediate_family and stores the resolved people as chosen people, no pending kind', async () => {
    const held = await heldOnServer({ visibility: 'private' });
    ApiClient.patch.mockResolvedValue(
      answer({ visibility: 'custom', sharedWith: AUNTS, resolvedAudience: people(AUNTS) }),
    );

    const result = await JournalService.changeAudience(held.localId, { audienceKind: 'immediate_family' });

    expect(patchBody()).toEqual({ audience: { kind: 'immediate_family' }, audienceChanged: true });
    const row = storedRow(held.localId);
    expect(row.visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(AUNTS);
    expect(row.pending_audience_kind).toBeNull();
    expect(result.peopleCount).toBe(2);
  });

  it('a Close-family memory changed to Friends sends friends, never the stale immediate_family', async () => {
    const held = await heldOnServer({ visibility: 'private' });
    await DatabaseService.updateEntry(held.localId, { pendingAudienceKind: 'immediate_family' });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'friends', resolvedAudience: people(COUSINS) }));

    await JournalService.changeAudience(held.localId, 'friends');

    expect(patchBody()).toEqual({ visibility: 'friends', audienceChanged: true });
    expect(storedRow(held.localId).pending_audience_kind).toBeNull();
    expect(storedRow(held.localId).visibility).toBe('friends');
  });

  it('Family chosen after a list leaves no list', async () => {
    const held = await heldOnServer({ visibility: 'custom', sharedWith: AUNTS });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'family', sharedWith: null, resolvedAudience: people(COUSINS) }));

    await JournalService.changeAudience(held.localId, 'family');

    expect(patchBody()).toEqual({ visibility: 'family', audienceChanged: true });
    expect(storedRow(held.localId).visibility).toBe('family');
    expect(storedList(held.localId)).toBeNull();
  });

  it('Only me: the server names nobody back, so the count is unknown (null), never a guess', async () => {
    const held = await heldOnServer({ visibility: 'friends' });
    // The Hub names nobody back for a write that set no audience.
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'private' }));

    const result = await JournalService.changeAudience(held.localId, 'private');

    expect(storedRow(held.localId).visibility).toBe('private');
    expect(result.peopleCount).toBeNull();
  });

  it('records the server copy time from its answer', async () => {
    const held = await heldOnServer({ visibility: 'private' });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'friends' }));

    await JournalService.changeAudience(held.localId, 'friends');

    expect(storedRow(held.localId).server_updated_at).toBe('2026-12-21T10:00:00.000Z');
  });

  it('announces the stored memory so the card updates', async () => {
    const held = await heldOnServer({ visibility: 'private' });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'friends' }));
    const heard = jest.fn();
    const stop = JournalService.on('entryUpdated', heard);

    await JournalService.changeAudience(held.localId, 'friends');
    stop();

    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ localId: held.localId, visibility: 'friends' }));
  });
});

describe('changeAudience fails closed', () => {
  it('offline: makes no call, writes nothing, and says there is no connection', async () => {
    const held = await heldOnServer({ visibility: 'custom', sharedWith: AUNTS });
    NetworkMonitor.isOffline.mockReturnValue(true);

    await expect(JournalService.changeAudience(held.localId, 'friends')).rejects.toMatchObject({ code: 'offline' });

    expect(ApiClient.patch).not.toHaveBeenCalled();
    expect(storedRow(held.localId).visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(AUNTS);
    expect(await queuedOps()).toEqual([]);
  });

  it.each([
    ['a refusal', Object.assign(new Error('Forbidden'), { status: 403 })],
    ['a conflict', Object.assign(new Error('Conflict'), { status: 409 })],
    ['a network failure', new Error('Network request failed')],
  ])('%s: the old audience stays, nothing is queued, and the failure is coded', async (_label, failure) => {
    const held = await heldOnServer({ visibility: 'custom', sharedWith: AUNTS });
    ApiClient.patch.mockRejectedValue(failure);

    const error = await JournalService.changeAudience(held.localId, 'family_friends').catch((e) => e);

    expect(error).toMatchObject({ code: 'change_failed' });
    expect(error.cause).toBe(failure);
    const row = storedRow(held.localId);
    expect(row.visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(AUNTS);
    expect(row.sync_status).toBe('synced');
    expect(await queuedOps()).toEqual([]);
  });

  it('custom with no people: refused before any call, nothing written', async () => {
    const held = await heldOnServer({ visibility: 'friends' });

    await expect(
      JournalService.changeAudience(held.localId, { visibility: 'custom', sharedWith: [] }),
    ).rejects.toMatchObject({ code: 'no_people_chosen' });

    expect(ApiClient.patch).not.toHaveBeenCalled();
    expect(storedRow(held.localId).visibility).toBe('friends');
  });

  it('Close family answered with no usable people: reads the stored list once and keeps exactly it', async () => {
    const held = await heldOnServer({ visibility: 'friends' });
    ApiClient.patch.mockResolvedValue({ id: 'srv-1', resolvedAudience: [{ displayName: 'No id' }] });
    ApiClient.get.mockResolvedValue(serverCopy({ visibility: 'custom', sharedWith: AUNTS }));

    const result = await JournalService.changeAudience(held.localId, { audienceKind: 'immediate_family' });

    expect(ApiClient.get).toHaveBeenCalledTimes(1);
    expect(ApiClient.get.mock.calls[0][0]).toContain('srv-1');
    const row = storedRow(held.localId);
    expect(row.visibility).toBe('custom');
    expect(storedList(held.localId)).toEqual(AUNTS);
    expect(row.pending_audience_kind).toBeNull();
    expect(result).toMatchObject({ peopleCount: null, countUnknown: true });
    expect(await queuedOps()).toEqual([]);
  });

  it.each([
    ['the read fails', () => ApiClient.get.mockRejectedValue(new Error('Network request failed'))],
    ['the read has no list', () => ApiClient.get.mockResolvedValue(serverCopy({ visibility: 'custom', sharedWith: [] }))],
  ])('Close family with no people back and %s: stored as Only me with no kind, and a sync asked for', async (_label, arrange) => {
    const held = await heldOnServer({ visibility: 'friends' });
    ApiClient.patch.mockResolvedValue({ id: 'srv-1', updatedAt: '2026-12-21T10:00:00.000Z' });
    arrange();

    const result = await JournalService.changeAudience(held.localId, { audienceKind: 'immediate_family' });

    const row = storedRow(held.localId);
    expect(row.visibility).toBe('private');
    expect(row.shared_with).toBeNull();
    expect(row.pending_audience_kind).toBeNull();
    expect(row.sync_status).toBe('synced');
    // Not recorded, so the next pull overwrites the row with the server's word and list.
    expect(row.server_updated_at).toBe('2026-11-08T17:42:09.123Z');
    expect(SyncEngine.sync).toHaveBeenCalled();
    expect(result).toMatchObject({ peopleCount: null, countUnknown: true });
    expect(await queuedOps()).toEqual([]);
  });

  it('after that fallback, a later content-only edit sends no named kind and nothing wider than private', async () => {
    const held = await heldOnServer({ visibility: 'friends' });
    ApiClient.patch.mockResolvedValue({ id: 'srv-1' });
    ApiClient.get.mockRejectedValue(new Error('Network request failed'));
    await JournalService.changeAudience(held.localId, { audienceKind: 'immediate_family' });

    await JournalService.updateEntry(held.localId, {
      contentBlocks: [{ type: 'text', content: 'Later words', order: 0 }],
    });
    const [item] = (await pushBatch()).updates;

    expect(item).not.toHaveProperty('audience');
    expect(item.visibility).toBe('private');
  });

  it("a custom answer with an empty list is not taken as the people: the pick's list is kept", async () => {
    const held = await heldOnServer({ visibility: 'private' });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'custom', sharedWith: [] }));

    await JournalService.changeAudience(held.localId, { visibility: 'custom', sharedWith: AUNTS });

    expect(storedList(held.localId)).toEqual(AUNTS);
  });

  it('an unknown memory is refused with no call', async () => {
    await expect(JournalService.changeAudience('nope', 'friends')).rejects.toThrow(/not found/i);
    expect(ApiClient.patch).not.toHaveBeenCalled();
  });
});

/** Push the queue through the real engine's batch route, answering with ids; returns the body sent. */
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

const createUnsent = (visibility = 'private') =>
  JournalService.createEntry({
    journalId: 'journal-1',
    userId: 'user-1',
    date: '2026-11-08',
    contentBlocks: WORDS,
    visibility,
  });

describe('changeAudience on a memory the server does not have yet', () => {
  it('with its create still queued: updates the row, queues no second create, and the push sends the new audience', async () => {
    const entry = await createUnsent('private');
    expect((await queuedOps()).length).toBe(1);
    const reshare = jest.spyOn(JournalService, 'reshareEntry');
    NetworkMonitor.isOffline.mockReturnValue(true); // no connection needed for the local path

    const result = await JournalService.changeAudience(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(reshare).not.toHaveBeenCalled();
    expect(ApiClient.patch).not.toHaveBeenCalled();
    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(COUSINS);
    const ops = await queuedOps();
    expect(ops.map((op) => op.type)).toEqual([SyncOperationType.CREATE_ENTRY]);
    expect(result.entry.localId).toBe(entry.localId);
    expect(result.peopleCount).toBeNull();

    NetworkMonitor.isOffline.mockReturnValue(false);
    const body = await pushBatch();
    expect(body.creates).toHaveLength(1);
    expect(body.creates[0].audience).toEqual({ kind: 'people', userIds: COUSINS });
    expect(body.creates[0]).not.toHaveProperty('visibility');
  });

  it('with its create queued and then changed to a word, the create carries the word and no list or kind', async () => {
    const entry = await createUnsent({ audienceKind: 'immediate_family' });

    await JournalService.changeAudience(entry.localId, 'friends');

    expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
    const body = await pushBatch();
    expect(body.creates).toHaveLength(1);
    expect(body.creates[0].visibility).toBe('friends');
    expect(body.creates[0]).not.toHaveProperty('audience');
  });

  it('while its create is being sent right now: refused, nothing written', async () => {
    const entry = await createUnsent('private');
    const [op] = await queuedOps();
    await SyncQueue.markInProgress(op.id);

    await expect(JournalService.changeAudience(entry.localId, 'friends')).rejects.toMatchObject({ code: 'sending' });

    expect(storedRow(entry.localId).visibility).toBe('private');
  });

  it('with no create queued (a refused memory): goes through reshareEntry', async () => {
    const entry = await createUnsent('private');
    await SyncQueue.removeOperationsForEntity(entry.localId);
    const reshare = jest.spyOn(JournalService, 'reshareEntry');

    const result = await JournalService.changeAudience(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(reshare).toHaveBeenCalledWith(entry.localId, { visibility: 'custom', sharedWith: COUSINS });
    expect(storedList(entry.localId)).toEqual(COUSINS);
    expect((await queuedOps()).map((op) => op.type)).toEqual([SyncOperationType.CREATE_ENTRY]);
    expect(result.peopleCount).toBeNull();
  });
});

describe('a queued edit never puts the old audience back (batch push reads the row)', () => {
  it('Friends memory with a queued edit, changed to Only me: the push carries private', async () => {
    const held = await heldOnServer({ visibility: 'friends' });
    await JournalService.updateEntry(held.localId, {
      contentBlocks: [{ type: 'text', content: 'Later words', order: 0 }],
    });
    expect((await queuedOps()).map((op) => op.type)).toEqual([SyncOperationType.UPDATE_ENTRY]);
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'private' }));

    await JournalService.changeAudience(held.localId, 'private');

    const body = await pushBatch();
    expect(body.updates).toHaveLength(1);
    expect(body.updates[0].visibility).toBe('private');
    expect(body.updates[0]).not.toHaveProperty('audience');
  });

  it('a list memory with a queued edit, changed to Family: the push sends family, never the old list', async () => {
    const held = await heldOnServer({ visibility: 'custom', sharedWith: AUNTS });
    // A pick made earlier on this phone, queued with its flag: the snapshot carries the old list.
    await JournalService.updateEntry(held.localId, { visibility: 'custom', sharedWith: AUNTS, audienceChanged: true });
    ApiClient.patch.mockResolvedValue(answer({ visibility: 'family', resolvedAudience: people(COUSINS) }));

    await JournalService.changeAudience(held.localId, 'family');

    const [item] = (await pushBatch()).updates;
    expect(item.visibility).toBe('family');
    expect(item).not.toHaveProperty('audience');
  });
});
