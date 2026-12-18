/**
 * 065 T024: once a Close family memory reaches the server the person is told who received it
 * ("Shared with ..."), or that nobody did. A reply that names nobody, or no one at all, never
 * leaves the kind pending on a synced row: it is cleared, the memory stays private (fail closed)
 * and the person is told. A failed send is different: the memory stays unsynced with the kind
 * pending and is retried. Real service, repository, queue, engine and SQLite; only the network.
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
const { Alert } = require('react-native');
const { ConflictResolver } = require('../ConflictResolver');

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


const told = () => Alert.alert.mock.calls.map(([title, message]) => ({ title, message }));

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  __freshDatabase();
  await DatabaseService.initialize();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  SyncEngine._shareOutcomes = [];
  jest.spyOn(SyncEngine, 'sync').mockImplementation(async () => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

const NOT_SHARED = 'Nobody received it \u2014 choose who can see it again';
const person = (n) => ({ userId: `user-${n}`, displayName: `Person ${n}` });

describe('a queued Close family memory keeps its audience through sync', () => {
  it.each([['batch', batchAnswers], ['single-item fallback', singleItemAnswers]])(
    '%s: private with the kind pending until it is sent, then custom with the names', async (_n, answers) => {
      const entry = await create({ audienceKind: KIND });
      expect(storedRow(entry.localId).visibility).toBe('private');
      expect(storedRow(entry.localId).pending_audience_kind).toBe(KIND);
      answers(PEOPLE);

      await push();

      expect(storedRow(entry.localId).visibility).toBe('custom');
      expect(storedList(entry.localId)).toEqual(['user-a', 'user-b']);
      expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
    });
});

describe('the person is told who received it', () => {
  it.each([['batch', batchAnswers], ['single-item fallback', singleItemAnswers]])(
    '%s: says "Shared with" the names', async (_n, answers) => {
      await create({ audienceKind: KIND });
      answers(PEOPLE);

      await push();

      expect(told()).toHaveLength(1);
      expect(told()[0].message).toBe('Shared with Aunt Ada and Brother Ben');
    });

  it.each([
    [1, 'Shared with Person 1'],
    [3, 'Shared with Person 1, Person 2 and Person 3'],
    [4, 'Shared with Person 1, Person 2, Person 3 and 1 other'],
    [6, 'Shared with Person 1, Person 2, Person 3 and 3 others'],
  ])('with %i people it says: %s', async (count, expected) => {
    await create({ audienceKind: KIND });
    batchAnswers(Array.from({ length: count }, (_, i) => person(i + 1)));

    await push();

    expect(told().map((t) => t.message)).toEqual([expected]);
  });

  it('an update (re-share) is told the same way', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    batchAnswers(PEOPLE);

    await push();

    expect(told().map((t) => t.message)).toEqual(['Shared with Aunt Ada and Brother Ben']);
  });

  it('says nobody received it when the server resolved nobody', async () => {
    const entry = await create({ audienceKind: KIND });
    batchAnswers([]);

    await push();

    expect(told().map((t) => t.message)).toEqual([NOT_SHARED]);
    expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
    expect(storedList(entry.localId)).toEqual([]);
  });

  it('a memory with a word, or no kind, says nothing', async () => {
    await create('family');
    await create({ visibility: 'custom', sharedWith: ['user-z'] });
    batchAnswers(PEOPLE);

    await push();

    expect(told()).toEqual([]);
  });

  it('a newer pick made while the push was in flight is not announced', async () => {
    const entry = await create({ audienceKind: KIND });
    ApiClient.post.mockImplementation(async (url, body) => {
      await JournalService.reshareEntry(entry.localId, 'friends');
      return {
        created: body.creates.map((c) => ({ clientId: c.clientId, serverId: 'srv-new', resolvedAudience: PEOPLE })),
        updated: [], deleted: [], conflicts: [], unresolvedAudience: [],
      };
    });

    await push();

    expect(told()).toEqual([]);
    expect(storedRow(entry.localId).visibility).toBe('friends');
  });
});

describe('a reply with no resolvedAudience (ruling: fail closed, not left pending)', () => {
  it.each([['batch', batchAnswers], ['single-item fallback', singleItemAnswers]])(
    '%s: clears the kind, stays private with no list, and says nobody received it', async (_n, answers) => {
      const entry = await create({ audienceKind: KIND });
      answers(null);

      await push();

      const row = storedRow(entry.localId);
      expect(row.sync_status).toBe('synced');
      expect(row.pending_audience_kind).toBeNull();
      expect(row.visibility).toBe('private');
      expect(storedList(entry.localId)).toBeNull();
      expect(told().map((t) => t.message)).toEqual([NOT_SHARED]);
    });

  it('a later edit does not share it with the family (the kind is gone)', async () => {
    const entry = await create({ audienceKind: KIND });
    batchAnswers(null);
    await push();
    jest.clearAllMocks();

    await JournalRepository.update(entry.localId, {
      contentBlocks: [{ type: 'text', content: 'edited', order: 0 }],
    });
    batchAnswers(PEOPLE);
    await push();

    const [, body] = ApiClient.post.mock.calls.pop();
    expect(body.updates[0]).not.toHaveProperty('audience');
    expect(storedRow(entry.localId).visibility).toBe('private');
    expect(told()).toEqual([]);
  });

  it('a person the reply names without an id is not stored, and the person is NOT told nobody received it', async () => {
    const entry = await create({ audienceKind: KIND });
    batchAnswers([{ displayName: 'No Id' }]);

    await push();

    expect(storedRow(entry.localId).pending_audience_kind).toBeNull();
    expect(storedRow(entry.localId).visibility).toBe('private');
    expect(told().map((t) => t.message)).toEqual(['Shared with No Id']);
  });
});

describe('a failed send is different: unsynced, kind pending, retried, nothing said', () => {
  it.each([
    ['network error', Object.assign(new Error('timeout'), { code: 'TIMEOUT' })],
    ['server error', Object.assign(new Error('boom'), { status: 503 })],
  ])('%s', async (_n, error) => {
    const entry = await create({ audienceKind: KIND });
    ApiClient.post.mockRejectedValue(error);

    await push();

    const row = storedRow(entry.localId);
    expect(row.pending_audience_kind).toBe(KIND);
    expect(row.sync_status).not.toBe('synced');
    expect(told()).toEqual([]);
  });

  it('a share the server could not work out yet keeps the kind and says nothing', async () => {
    const entry = await create({ audienceKind: KIND });
    ApiClient.post.mockImplementation(async (url, body) => ({
      created: [], updated: [], deleted: [], conflicts: [],
      unresolvedAudience: body.creates.map((c) => ({ clientId: c.clientId, reason: 'source_unavailable' })),
    }));

    await push();

    expect(storedRow(entry.localId).pending_audience_kind).toBe(KIND);
    expect(told()).toEqual([]);
  });
});

describe("accepting the server's copy in a conflict drops the pending kind", () => {
  it('clears it, keeps the server word, and tells the person it was not shared', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    expect(storedRow(held.localId).pending_audience_kind).toBe(KIND);
    const opId = (await SyncQueue.getPendingOperations()).pop().id;
    jest.spyOn(ConflictResolver, 'resolveConflict').mockImplementation(
      async (conflict) => ConflictResolver._acceptServerVersion(conflict),
    );

    await SyncEngine._handleConflict(
      { id: opId, entityId: held.localId, serverId: 'srv-1' },
      { serverVersion: serverCopy({ visibility: 'friends', updatedAt: '2026-11-09T10:00:00.000Z' }) },
    );
    await SyncEngine._flushShareNotices();

    const row = storedRow(held.localId);
    expect(row.pending_audience_kind).toBeNull();
    expect(row.visibility).toBe('friends');
    expect(told().map((t) => t.message)).toEqual([NOT_SHARED]);
  });

  it('ConflictResolver alone clears the kind when it accepts the server copy', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    const localEntry = await JournalRepository.getByLocalId(held.localId);

    await ConflictResolver._acceptServerVersion({
      localEntry, serverEntry: serverCopy({ visibility: 'family' }),
    });

    expect(storedRow(held.localId).pending_audience_kind).toBeNull();
    expect(storedRow(held.localId).visibility).toBe('family');
  });
});

const pullAnswers = (entries) => {
  ApiClient.get.mockImplementation(async () => ({ entries, deletedIds: [], serverTimestamp: '2026-12-18T10:00:00.000Z' }));
};

describe('a pull never drops a Close family pick that is still waiting', () => {
  it('a re-share made before the pull handles the echo is still sent with its audience', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalRepository.markSynced(held.localId, 'srv-1');
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    expect(storedRow(held.localId).pending_audience_kind).toBe(KIND);
    // The server's copy of what was just pushed: no newer than the last sync, so no conflict.
    pullAnswers([serverCopy({ visibility: 'private', updatedAt: '2020-01-01T00:00:00.000Z' })]);

    await SyncEngine._pullRemoteChanges();

    expect(storedRow(held.localId).pending_audience_kind).toBe(KIND);
    expect(told()).toEqual([]);
    batchAnswers(PEOPLE);
    await push();
    const [, body] = ApiClient.post.mock.calls.pop();
    expect(body.updates[0].audience).toEqual({ kind: KIND });
    expect(told().map((t) => t.message)).toEqual(['Shared with Aunt Ada and Brother Ben']);
  });

  it('a conflict that genuinely accepts the server copy drops the kind and tells the person', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    pullAnswers([serverCopy({ visibility: 'friends', updatedAt: '2099-01-01T00:00:00.000Z' })]);

    await SyncEngine._pullRemoteChanges();

    expect(storedRow(held.localId).pending_audience_kind).toBeNull();
    expect(storedRow(held.localId).visibility).toBe('friends');
    expect(told().map((t) => t.message)).toEqual([NOT_SHARED]);
  });
});

describe('one combined message per push', () => {
  const memory = (words) => create({ audienceKind: KIND }, { contentBlocks: [{ type: 'text', content: words, order: 0 }] });

  it('several memories raise ONE alert, naming each', async () => {
    await memory('Picnic at the lake today');
    await memory('Grandma birthday dinner');
    batchAnswers(PEOPLE);

    await push();

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const message = told()[0].message;
    expect(message).toContain('Picnic at the lake');
    expect(message).toContain('Grandma birthday dinner');
    expect(message.match(/Shared with Aunt Ada and Brother Ben/g)).toHaveLength(2);
  });

  it('a mix of shared and nobody is named per memory in the one alert', async () => {
    await memory('First words here');
    await memory('Second words here');
    let n = 0;
    ApiClient.post.mockImplementation(async (url, body) => ({
      created: body.creates.map((c) => ({ clientId: c.clientId, serverId: `s${n}`, resolvedAudience: n++ === 0 ? PEOPLE : [] })),
      updated: [], deleted: [], conflicts: [], unresolvedAudience: [],
    }));

    await push();

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(told()[0].message).toContain(NOT_SHARED);
    expect(told()[0].message).toContain('Shared with Aunt Ada and Brother Ben');
  });
});

describe('a waiting sharing message never reaches the next account', () => {
  it('a session change (sign-out wipe) clears what was waiting to be shown', async () => {
    await SyncEngine._noteShareOutcome('whoever', PEOPLE);

    SyncEngine.cancelRunningSync();
    await SyncEngine._flushShareNotices();

    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('a sync that started for another person discards instead of showing', async () => {
    const entry = await create({ audienceKind: KIND });
    await SyncEngine._noteShareOutcome(entry.localId, PEOPLE);
    SyncEngine._syncSubject = 'previous-person';
    SyncEngine._syncGeneration = SyncEngine._generation ?? 0;

    try {
      await SyncEngine._flushShareNotices();
    } finally {
      SyncEngine._syncSubject = undefined;
    }

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(SyncEngine._shareOutcomes).toEqual([]);
  });

  it('a pull that fails after recording an outcome leaks nothing into the next push', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    pullAnswers([serverCopy({ visibility: 'friends', updatedAt: '2099-01-01T00:00:00.000Z' })]);
    SyncEngine._syncSubject = null; // the person this sync started for
    SyncEngine._syncGeneration = SyncEngine._generation ?? 0;
    jest.spyOn(DatabaseService, 'setSyncMetadata').mockImplementation(async () => {
      SyncEngine.cancelRunningSync(); // signed out mid-pull
      throw new Error('store wiped');
    });

    try {
      await expect(SyncEngine._pullRemoteChanges()).rejects.toThrow();
    } finally {
      SyncEngine._syncSubject = undefined;
    }

    expect(SyncEngine._shareOutcomes).toEqual([]);
    expect(told()).toEqual([]);
    // The next person's push shows only their own message.
    DatabaseService.setSyncMetadata.mockRestore();
    await create({ audienceKind: KIND });
    batchAnswers(PEOPLE);
    await push();
    expect(told().map((t) => t.message)).toEqual(['Shared with Aunt Ada and Brother Ben']);
  });

  it('a pull that fails for any other reason still says what already happened, once', async () => {
    const held = await JournalRepository.createFromServer(serverCopy({ visibility: 'private' }));
    await JournalService.reshareEntry(held.localId, { audienceKind: KIND });
    pullAnswers([serverCopy({ visibility: 'friends', updatedAt: '2099-01-01T00:00:00.000Z' })]);
    jest.spyOn(DatabaseService, 'setSyncMetadata').mockRejectedValue(new Error('disk full'));

    await expect(SyncEngine._pullRemoteChanges()).rejects.toThrow('disk full');

    expect(told().map((t) => t.message)).toEqual([NOT_SHARED]);
    expect(SyncEngine._shareOutcomes).toEqual([]);
  });
});
