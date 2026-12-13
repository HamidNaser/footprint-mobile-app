/**
 * openMemoryToWrite (046) -- the local row to write on, for a memory known by its SERVER id.
 *
 * The story backlog lists server ids; the editor edits a local row (`entryLocalId`).
 *
 *   - **Not on the phone yet:** fetch it and store it exactly as a pull would
 *     (`SyncEngine.storeServerEntry`), then open the stored row.
 *   - **Stored, nothing unsent:** refresh it from the server first, so the editor starts from the
 *     newest copy (and its `serverUpdatedAt` is the base a save is judged against). If the refresh
 *     cannot happen -- offline, a server error -- the stored copy is opened: writing works offline.
 *   - **Stored with unsent changes:** the local copy, unfetched. A server copy must never be laid
 *     over words this phone has not sent yet.
 *
 * A memory that cannot be had at all throws, for the caller to show (FR-016).
 *
 * @param {string} serverId
 * @returns {Promise<object>} the local entry row
 */

import { JournalRepository } from '../repositories';
import { JournalApi } from '../api/JournalApi';
import { SyncEngine } from '../sync/SyncEngine';
import { SyncStatus } from '../database/schema';

export async function openMemoryToWrite(serverId) {
  if (!serverId) throw new Error('openMemoryToWrite needs the memory’s server id');

  const stored = await JournalRepository.getByServerId(serverId);
  if (stored && stored.syncStatus !== SyncStatus.SYNCED) return stored;

  let serverCopy;
  try {
    serverCopy = await JournalApi.getEntry(serverId);
  } catch (error) {
    if (stored) {
      console.warn('[openMemoryToWrite] could not refresh the memory; opening the stored copy', error);
      return stored;
    }
    throw error;
  }
  if (!serverCopy) {
    if (stored) return stored;
    throw new Error(`The memory ${serverId} could not be loaded`);
  }

  await SyncEngine.storeServerEntry(serverCopy);

  const opened = await JournalRepository.getByServerId(serverId);
  if (!opened) throw new Error(`The memory ${serverId} could not be stored on this phone`);
  return opened;
}

export default openMemoryToWrite;
