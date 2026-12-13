/**
 * 046 T012 -- opening an imported memory to write on, by its SERVER id.
 *
 * The backlog lists server ids; the editor edits a local row. Three cases:
 *   1. not on the phone yet  -> fetch it and store it (as a pull would), then open the stored row;
 *   2. stored, nothing unsent -> refresh it from the server first, so the editor starts from the
 *      newest copy; if the refresh cannot happen (offline), the stored copy is used;
 *   3. stored with unsent changes -> the local copy, untouched and unfetched.
 * A memory that cannot be had at all is a thrown error, for the caller to show (FR-016).
 */

jest.mock('../../repositories', () => ({
  __esModule: true,
  JournalRepository: { getByServerId: jest.fn() },
}));
jest.mock('../../api/JournalApi', () => ({
  __esModule: true,
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../sync/SyncEngine', () => ({
  __esModule: true,
  SyncEngine: { storeServerEntry: jest.fn() },
}));

import { JournalRepository } from '../../repositories';
import { JournalApi } from '../../api/JournalApi';
import { SyncEngine } from '../../sync/SyncEngine';
import openMemoryToWrite from '../openMemoryToWrite';

const serverCopy = { id: 'srv-1', journalId: 'j', contentBlocks: [], updatedAt: '2026-12-10T08:00:00Z' };
const row = (extra = {}) => ({ localId: 'loc-1', serverId: 'srv-1', syncStatus: 'synced', ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe('openMemoryToWrite', () => {
  it('fetches and stores a memory the phone does not have, then opens the stored row', async () => {
    JournalRepository.getByServerId.mockResolvedValueOnce(null).mockResolvedValueOnce(row());
    JournalApi.getEntry.mockResolvedValue(serverCopy);

    const entry = await openMemoryToWrite('srv-1');

    expect(JournalApi.getEntry).toHaveBeenCalledWith('srv-1');
    expect(SyncEngine.storeServerEntry).toHaveBeenCalledWith(serverCopy);
    expect(entry.localId).toBe('loc-1');
  });

  it('throws when a memory not on the phone cannot be fetched (offline)', async () => {
    JournalRepository.getByServerId.mockResolvedValue(null);
    JournalApi.getEntry.mockRejectedValue(new Error('No internet connection'));

    await expect(openMemoryToWrite('srv-1')).rejects.toThrow('No internet connection');
    expect(SyncEngine.storeServerEntry).not.toHaveBeenCalled();
  });

  it('refreshes a stored memory with nothing unsent before opening it', async () => {
    const refreshed = row({ serverUpdatedAt: '2026-12-10T08:00:00Z' });
    JournalRepository.getByServerId.mockResolvedValueOnce(row()).mockResolvedValueOnce(refreshed);
    JournalApi.getEntry.mockResolvedValue(serverCopy);

    const entry = await openMemoryToWrite('srv-1');

    expect(SyncEngine.storeServerEntry).toHaveBeenCalledWith(serverCopy);
    expect(entry).toBe(refreshed);
  });

  it('opens the stored copy when the refresh cannot happen (offline)', async () => {
    const stored = row();
    JournalRepository.getByServerId.mockResolvedValue(stored);
    JournalApi.getEntry.mockRejectedValue(new Error('No internet connection'));

    const entry = await openMemoryToWrite('srv-1');

    expect(entry).toBe(stored);
    expect(SyncEngine.storeServerEntry).not.toHaveBeenCalled();
  });

  it('uses the local copy, unfetched, when it has unsent changes', async () => {
    const pending = row({ syncStatus: 'pending' });
    JournalRepository.getByServerId.mockResolvedValue(pending);

    const entry = await openMemoryToWrite('srv-1');

    expect(entry).toBe(pending);
    expect(JournalApi.getEntry).not.toHaveBeenCalled();
    expect(SyncEngine.storeServerEntry).not.toHaveBeenCalled();
  });

  it('throws when the stored row cannot be found after storing it', async () => {
    JournalRepository.getByServerId.mockResolvedValue(null);
    JournalApi.getEntry.mockResolvedValue(serverCopy);

    await expect(openMemoryToWrite('srv-1')).rejects.toThrow(/could not be stored/i);
  });

  it('throws without an id', async () => {
    await expect(openMemoryToWrite('')).rejects.toThrow();
  });
});
