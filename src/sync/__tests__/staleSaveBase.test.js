/**
 * 046 stale-save rule: an edit's `baseUpdatedAt` reaches the Hub exactly as the editor took it.
 *
 * `baseUpdatedAt` is the server `updatedAt` of the copy the edit's blocks were READ from. It is
 * carried on the queued operation's `data`; both send paths -- the batch, and the
 * single-operation fallback that re-reads the row -- must send that value and never the row's
 * `serverUpdatedAt`, which a pull between the save and the send moves forward. Sending the later
 * time would tell the Hub this phone had seen the web's words, and the save would erase them.
 */

jest.mock('../../api/ApiClient', () => ({
  ApiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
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

jest.mock('../SyncQueue', () => ({
  SyncOperationType: {
    CREATE_ENTRY: 'create_entry',
    UPDATE_ENTRY: 'update_entry',
    DELETE_ENTRY: 'delete_entry',
    UPLOAD_MEDIA: 'upload_media',
    DELETE_MEDIA: 'delete_media',
  },
  OperationStatus: {
    PENDING: 'pending',
    IN_PROGRESS: 'in_progress',
    COMPLETED: 'completed',
    FAILED: 'failed',
    CONFLICT: 'conflict',
  },
  SyncQueue: {
    getPendingOperations: jest.fn(),
    markInProgress: jest.fn(),
    markCompleted: jest.fn(),
    markFailed: jest.fn(),
    markConflict: jest.fn(),
  },
}));

jest.mock('../ConflictResolver', () => ({
  ConflictResolver: {
    processServerConflicts: jest.fn(),
    resolveConflict: jest.fn(),
    detectConflict: jest.fn().mockReturnValue(null),
  },
  ResolutionResult: {
    NO_CONFLICT: 'no_conflict',
    REQUIRES_MANUAL: 'requires_manual',
    SERVER_REFUSED: 'server_refused',
  },
}));

jest.mock('../../api/MediaApi', () => ({ MediaApi: {} }));

jest.mock('../../repositories', () => ({
  JournalRepository: {
    markSynced: jest.fn(),
    getById: jest.fn(),
    getByServerId: jest.fn(),
    hardDelete: jest.fn(),
    createFromServer: jest.fn(),
    applyServerUpdate: jest.fn(),
  },
}));

jest.mock('../../services/JournalService', () => ({
  JournalService: { on: jest.fn(), emit: jest.fn(), _queueMediaForUpload: jest.fn() },
}));

jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getStorageMode: jest.fn().mockResolvedValue('hybrid'),
    getDefaultJournalId: jest.fn().mockResolvedValue('journal-1'),
  },
  StorageMode: { LOCAL_ONLY: 'local_only', HYBRID: 'hybrid', CLOUD: 'cloud' },
}));

jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: {
    getEntryByLocalId: jest.fn().mockResolvedValue(null),
    getSyncMetadata: jest.fn().mockResolvedValue(null),
    setSyncMetadata: jest.fn(),
    getPendingMediaUploads: jest.fn().mockResolvedValue([]),
    getPendingSyncEntries: jest.fn().mockResolvedValue([]),
    getMediaQueue: jest.fn().mockResolvedValue([]),
    updateMediaQueueItem: jest.fn(),
    updateEntry: jest.fn(),
  },
}));

const { SyncEngine } = require('../SyncEngine');
const { ApiClient } = require('../../api/ApiClient');
const { SyncQueue, SyncOperationType } = require('../SyncQueue');
const { ConflictResolver } = require('../ConflictResolver');
const { DatabaseService } = require('../../services/DatabaseService');

const T1 = '2026-12-10T08:00:00.000Z'; // the copy the editor read
const T2 = '2026-12-11T09:00:00.000Z'; // the copy a later pull wrote into the row

/** The row after a pull brought the web's words in: serverUpdatedAt is T2 now. */
const rowAfterPull = () => ({
  localId: 'local-1',
  serverId: 'srv-1',
  journalId: 'journal-1',
  date: '2019-03-01',
  visibility: 'private',
  serverUpdatedAt: T2,
  syncStatus: 'pending',
  contentBlocks: [
    { id: 'b-web', type: 'text', content: 'words from the web', writtenOn: '2026-12-11' },
    { type: 'text', content: 'words from the phone', writtenOn: '2026-12-12' },
  ],
});

const queuedEdit = (data = {}) => ({
  id: 'op-1',
  type: SyncOperationType.UPDATE_ENTRY,
  entityId: 'local-1',
  serverId: 'srv-1',
  data: {
    local_id: 'local-1',
    localId: 'local-1',
    serverUpdatedAt: T1,
    contentBlocks: [{ type: 'text', content: 'words from the phone', writtenOn: '2026-12-12' }],
    ...data,
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  ConflictResolver.processServerConflicts.mockResolvedValue([]);
  ConflictResolver.detectConflict.mockReturnValue(null);
  DatabaseService.getEntryByLocalId.mockResolvedValue(rowAfterPull());
});

describe('the batch path', () => {
  it('sends the baseUpdatedAt the edit was queued with, not the row\'s later serverUpdatedAt', async () => {
    SyncQueue.getPendingOperations.mockResolvedValue([queuedEdit({ baseUpdatedAt: T1 })]);
    ApiClient.post.mockResolvedValue({
      created: [], updated: [{ clientId: 'local-1', serverId: 'srv-1' }], deleted: [], conflicts: [],
      serverTimestamp: T2,
    });

    await SyncEngine._pushLocalChanges();

    const body = JSON.parse(JSON.stringify(ApiClient.post.mock.calls[0][1]));
    expect(body.updates[0].baseUpdatedAt).toBe(T1);
  });

  it('sends none for an edit queued without one', async () => {
    SyncQueue.getPendingOperations.mockResolvedValue([queuedEdit()]);
    ApiClient.post.mockResolvedValue({
      created: [], updated: [], deleted: [], conflicts: [], serverTimestamp: T2,
    });

    await SyncEngine._pushLocalChanges();

    const body = JSON.parse(JSON.stringify(ApiClient.post.mock.calls[0][1]));
    expect(body.updates[0]).not.toHaveProperty('baseUpdatedAt');
  });
});

describe('the single-operation fallback', () => {
  it('sends the queued baseUpdatedAt although it re-reads the row for everything else', async () => {
    SyncQueue.getPendingOperations.mockResolvedValue([queuedEdit({ baseUpdatedAt: T1 })]);
    ApiClient.post.mockRejectedValue(Object.assign(new Error('bad gateway'), { status: 502 }));
    ApiClient.patch.mockResolvedValue({ id: 'srv-1' });

    await SyncEngine._pushLocalChanges();

    expect(ApiClient.patch).toHaveBeenCalledTimes(1);
    const patched = JSON.parse(JSON.stringify(ApiClient.patch.mock.calls[0][1]));
    expect(patched.baseUpdatedAt).toBe(T1);
  });

  it('sends none when the edit had none, even though the row has a serverUpdatedAt', async () => {
    SyncQueue.getPendingOperations.mockResolvedValue([queuedEdit()]);
    ApiClient.post.mockRejectedValue(Object.assign(new Error('bad gateway'), { status: 502 }));
    ApiClient.patch.mockResolvedValue({ id: 'srv-1' });

    await SyncEngine._pushLocalChanges();

    const patched = JSON.parse(JSON.stringify(ApiClient.patch.mock.calls[0][1]));
    expect(patched).not.toHaveProperty('baseUpdatedAt');
  });
});
