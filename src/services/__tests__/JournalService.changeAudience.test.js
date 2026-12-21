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

  it('Close family answered with no usable people: nothing written, and says the audience is unknown', async () => {
    const held = await heldOnServer({ visibility: 'friends' });
    ApiClient.patch.mockResolvedValue({ id: 'srv-1', resolvedAudience: [{ displayName: 'No id' }] });

    await expect(
      JournalService.changeAudience(held.localId, { audienceKind: 'immediate_family' }),
    ).rejects.toMatchObject({ code: 'audience_unknown' });

    expect(storedRow(held.localId).visibility).toBe('friends');
    expect(storedList(held.localId)).toBeNull();
  });

  it('an unknown memory is refused with no call', async () => {
    await expect(JournalService.changeAudience('nope', 'friends')).rejects.toThrow(/not found/i);
    expect(ApiClient.patch).not.toHaveBeenCalled();
  });
});

describe('changeAudience on a memory the server does not have yet', () => {
  it('goes through reshareEntry: stored and queued as a create, with no server call', async () => {
    const entry = await JournalService.createEntry({
      journalId: 'journal-1',
      userId: 'user-1',
      date: '2026-11-08',
      contentBlocks: WORDS,
      visibility: 'private',
    });
    const reshare = jest.spyOn(JournalService, 'reshareEntry');
    NetworkMonitor.isOffline.mockReturnValue(true); // no connection needed for the local path

    const result = await JournalService.changeAudience(entry.localId, { visibility: 'custom', sharedWith: COUSINS });

    expect(reshare).toHaveBeenCalledWith(entry.localId, { visibility: 'custom', sharedWith: COUSINS });
    expect(ApiClient.patch).not.toHaveBeenCalled();
    expect(storedRow(entry.localId).visibility).toBe('custom');
    expect(storedList(entry.localId)).toEqual(COUSINS);
    expect((await queuedOps()).some((op) => op.type === SyncOperationType.CREATE_ENTRY)).toBe(true);
    expect(result.entry.localId).toBe(entry.localId);
    expect(result.peopleCount).toBeNull();
  });
});
