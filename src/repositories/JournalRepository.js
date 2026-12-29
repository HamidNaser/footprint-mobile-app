/**
 * Journal Repository
 * 
 * Data access layer for journal entries.
 * Implements local-first CRUD operations using SQLite.
 * All writes go to local database first, then get queued for sync.
 */

import { BaseRepository } from './BaseRepository';
import { DatabaseService } from '../services/DatabaseService';
import { SyncStatus, ContentBlockType } from '../database/schema';
// Direct import (not '../sync') to avoid pulling SyncEngine and creating a cycle.
import { SyncQueue, SyncOperationType } from '../sync/SyncQueue';
import { timeOfDayFromWire } from '../utils/timeOfDay';

/**
 * Journal Entry visibility options
 */
export const EntryVisibility = {
  PRIVATE: 'private',     // Only visible to owner
  FAMILY: 'family',       // Visible to family members
  FRIENDS: 'friends',     // Visible to friends
  PUBLIC: 'public',       // Visible to everyone
};

/**
 * 058: the fifth audience -- a fixed list of people (`sharedWith`). The four words above (and
 * 'family_friends') never carry a list; only this one does.
 */
export const CUSTOM_VISIBILITY = 'custom';

/**
 * The list a memory keeps for an audience: a copy of `sharedWith` when the audience is
 * `custom`, null for every other word. One rule for every write path, so a list can never sit
 * under a word (058 data model). Copied, so a group edited later cannot reach it (FR-006).
 */
export function audienceListFor(visibility, sharedWith) {
  return visibility === CUSTOM_VISIBILITY && Array.isArray(sharedWith) ? [...sharedWith] : null;
}

/** The same people, whatever the order. Null and an absent list are the same thing. */
export function sameAudienceList(a, b) {
  const left = Array.isArray(a) ? [...a].sort() : null;
  const right = Array.isArray(b) ? [...b].sort() : null;
  if (left === null || right === null) return left === right;
  return left.length === right.length && left.every((id, i) => id === right[i]);
}

/**
 * Who may see a memory's EXACT coordinates. Separate from visibility, which decides who sees
 * the memory at all: anybody below this level is shown a coarsened (~1km) position instead.
 * Mirrors the backend's LocationSharingLevels and the compose screen's own picker.
 */
export const LocationSharing = {
  PRIVATE: 'private',     // Only the owner sees the exact spot
  FAMILY: 'family',       // Family see the exact spot
  EVERYONE: 'everyone',   // Anybody who can see the memory sees the exact spot
};

/**
 * Query options for fetching entries
 */
export const SortOrder = {
  NEWEST_FIRST: 'DESC',
  OLDEST_FIRST: 'ASC',
};

class JournalRepositoryClass extends BaseRepository {
  constructor() {
    super();
  }

  // ============================================================
  // Create Operations
  // ============================================================

  /**
   * Create a new journal entry (local-first)
   * @param {object} entryData - Entry data
   * @returns {Promise<object>} Created entry with local ID
   */
  async createEntry(entryData) {
    this.validateRequired(entryData, ['journalId', 'userId']);

    const localId = this.generateLocalId();
    const now = this.now();
    const syncStatus = await this.getInitialSyncStatus();

    const entry = {
      localId,
      serverId: null,
      journalId: entryData.journalId,
      userId: entryData.userId,
      // Normalised, never passed through. A caller handing over a Date object used to be
      // coerced somewhere between here and SQLite; expo-sqlite 57 rejects it outright with
      // InvalidConvertibleException, which surfaced as "entry did not save" with no clue
      // why. formatDate delegates to toDateKey, so an already-formatted YYYY-MM-DD passes
      // through untouched rather than being re-parsed as UTC midnight and losing a day.
      date: this.formatDate(entryData.date ?? new Date()),
      // 067 (FR-008, FR-009): a civil time of day, when the caller gives one. CaptureScreen
      // never sends one on a brand new memory today, so this is null in practice -- kept for
      // symmetry with `update()` and so a future caller that does have one is not dropped here.
      time: entryData.time || null,
      contentBlocks: entryData.contentBlocks || [],
      location: entryData.location || null,
      visibility: entryData.visibility || EntryVisibility.PRIVATE,
      // 058: the chosen people, fixed as they are at this save (FR-006). Only with `custom`.
      sharedWith: audienceListFor(entryData.visibility, entryData.sharedWith),
      // 065: a named audience (Close family) the server resolves when the memory is sent. Held with
      // the narrowest word until then, so the memory never reads as shared before it is.
      pendingAudienceKind: entryData.pendingAudienceKind || null,
      // Who may see the exact coordinates, as picked per memory in the compose screen. The
      // same default the picker shows, and the narrowest, so a caller that says nothing
      // cannot accidentally share a position more widely than the person expected.
      locationSharing: entryData.locationSharing || LocationSharing.PRIVATE,
      reactions: { likes: 0, likedByUserIds: [] },
      commentsCount: 0,
      syncStatus,
      createdAt: now,
      updatedAt: now,
    };

    await this.dbService.insertEntry(entry);

    this.log('createEntry', { localId, date: entry.date });

    // Queue for push to the server. The local write above is authoritative;
    // this is best-effort bookkeeping and must never break local journaling.
    await this._enqueueSync(SyncOperationType.CREATE_ENTRY, localId, {
      ...entry,
      local_id: localId,
    });

    return entry;
  }

  /**
   * Create an entry with text content
   * Convenience method for simple text entries
   * @param {object} params - { journalId, userId, text, date?, visibility? }
   * @returns {Promise<object>} Created entry
   */
  async createTextEntry({ journalId, userId, text, date, visibility }) {
    const contentBlocks = [{
      type: ContentBlockType.TEXT,
      content: text,
      order: 0,
    }];

    return this.createEntry({
      journalId,
      userId,
      date,
      visibility,
      contentBlocks,
    });
  }

  /**
   * Create an entry from server data (during sync)
   * @param {object} serverEntry - Entry from server API
   * @returns {Promise<object>} Created local entry
   */
  async createFromServer(serverEntry) {
    const localId = this.generateLocalId();
    const now = this.now();

    const entry = {
      localId,
      serverId: serverEntry.id || serverEntry._id,
      journalId: serverEntry.journalId,
      userId: serverEntry.userId,
      date: serverEntry.date,
      contentBlocks: serverEntry.contentBlocks || [],
      location: serverEntry.location || null,
      visibility: serverEntry.visibility || EntryVisibility.PRIVATE,
      // 058: the server's own list, kept only with its `custom` (data model `sharedWith`).
      sharedWith: audienceListFor(serverEntry.visibility, serverEntry.sharedWith),
      // Kept rather than re-derived, so a level set on another device is not lost on the way
      // in and then pushed back narrower on the next edit. A server that sends nothing falls
      // to 'private' in insertEntry, which under-shares rather than over-shares.
      locationSharing: serverEntry.locationSharing || null,
      // Kept for the same reason, and it is the step the holding-area journey turns on: a
      // person dates a box of scans "sometime in 1998", the server stores year precision, and
      // this is where it comes back down. Dropped here, the entry lands as an exact day and
      // every later read -- the detail screen and the next upload -- reports a day the person
      // never gave. A server that sends nothing falls to 'day' in insertEntry, as before.
      // Kept for the same reason, and it is the step the holding-area journey turns on: a
      // person dates a box of scans "sometime in 1998", the server stores year precision, and
      // this is where it comes back down. Dropped here, the entry lands as an exact day and
      // every later read -- the detail screen and the next upload -- reports a day the person
      // never gave. A server that sends nothing falls to 'day' in insertEntry, as before.
      datePrecision: serverEntry.datePrecision || null,
      // 067 (FR-008, FR-009): the server's own time of day, "HH:mm", read back into the civil
      // `{hour, minute}` shape every local reader uses. Null when the server sent none, which is
      // every memory until somebody picks one -- the same gap this round-trip exists to close
      // (Task 36: an edit that never touches the time must not resend a stale NULL later).
      time: serverEntry.timeOfDay ? timeOfDayFromWire(serverEntry.timeOfDay) : null,
      reactions: serverEntry.reactions || { likes: 0, likedByUserIds: [] },
      commentsCount: serverEntry.commentsCount || 0,
      // The server's own `updatedAt`, kept exactly as it sent it. This is the last save the
      // server knows about, and the reference a capture moment is judged against at read time
      // (FR-029, research R2) -- a moment later than this, beyond a small tolerance for clock
      // differences, cannot be true and must not order anything. `updatedAt` below is a
      // different fact: when this phone last wrote the row, which says nothing about the
      // server. Absent, this stays null, which means no threshold rather than a threshold of
      // now.
      serverUpdatedAt: serverEntry.updatedAt || null,
      // 053 T024 (contracts/screens.md): the narrator's current name, off the server entry's
      // `storyOf`. The Hub sends `storyOf` only to the recorder and the narrator themselves,
      // and `GetChangedSinceAsync` -- what this pull reads through -- only ever returns
      // entries THIS account owns, so on this phone `storyOf` can only ever describe an entry
      // this account recorded about someone else; null means no narrator at all, or a name
      // the Hub could not resolve. Used by JournalComposeModal's locked "<name> can always see
      // it." line.
      narratorName: serverEntry.storyOf?.name ?? null,
      syncStatus: SyncStatus.SYNCED,
      createdAt: serverEntry.createdAt ? new Date(serverEntry.createdAt).getTime() : now,
      updatedAt: now,
      syncedAt: now,
    };

    await this.dbService.insertEntry(entry);

    this.log('createFromServer', { localId, serverId: entry.serverId });

    return entry;
  }

  // ============================================================
  // Read Operations
  // ============================================================

  /**
   * Get an entry by local ID
   * @param {string} localId - Local UUID
   * @returns {Promise<object|null>} Entry or null
   */
  async getByLocalId(localId) {
    return this.dbService.getEntryByLocalId(localId);
  }

  /**
   * Get an entry by server ID
   * @param {string} serverId - Server ID
   * @returns {Promise<object|null>} Entry or null
   */
  async getByServerId(serverId) {
    return this.dbService.getEntryByServerId(serverId);
  }

  /**
   * Get all entries for a journal
   * @param {string} journalId - Journal ID
   * @param {object} options - Query options { limit, offset, order }
   * @returns {Promise<Array>} List of entries
   */
  async getByJournalId(journalId, options = {}) {
    const { limit = 50, offset = 0, order = SortOrder.NEWEST_FIRST } = options;

    return this.dbService.getEntriesByJournalId(journalId, {
      limit,
      offset,
      orderBy: 'date',
      order,
    });
  }

  /**
   * Get entries for a specific date
   * @param {string|Date} date - Date to query
   * @param {string} userId - Optional user ID filter
   * @returns {Promise<Array>} List of entries for that date
   */
  async getByDate(date, userId = null) {
    const dateStr = this.formatDate(date);
    return this.dbService.getEntriesByDate(dateStr, userId);
  }

  /**
   * Get entries within a date range
   * @param {string|Date} startDate - Start date (inclusive)
   * @param {string|Date} endDate - End date (inclusive)
   * @param {string} journalId - Journal ID
   * @returns {Promise<Array>} List of entries
   */
  async getByDateRange(startDate, endDate, journalId) {
    const start = this.formatDate(startDate);
    const end = this.formatDate(endDate);

    const allEntries = await this.dbService.executeRaw(
      `SELECT * FROM journal_entries 
       WHERE journal_id = ? 
         AND date >= ? 
         AND date <= ? 
         AND deleted_at IS NULL
       ORDER BY date DESC, created_at DESC`,
      [journalId, start, end]
    );

    return allEntries.map(row => this._mapRow(row));
  }

  /**
   * Get recent entries (for feed/home screen)
   * @param {string} journalId - Journal ID
   * @param {number} limit - Number of entries to fetch
   * @returns {Promise<Array>} Recent entries
   */
  async getRecent(journalId, limit = 20) {
    return this.getByJournalId(journalId, { limit, order: SortOrder.NEWEST_FIRST });
  }

  /**
   * Get entries pending sync
   * @returns {Promise<Array>} Entries that need to be synced
   */
  async getPendingSync() {
    return this.dbService.getPendingSyncEntries();
  }

  /**
   * Check if an entry exists by server ID
   * @param {string} serverId - Server ID
   * @returns {Promise<boolean>} True if exists
   */
  async existsByServerId(serverId) {
    const entry = await this.getByServerId(serverId);
    return entry !== null;
  }

  /**
   * Get total count of entries for a journal
   * @param {string} journalId - Journal ID
   * @returns {Promise<number>} Count of entries
   */
  async getCount(journalId) {
    const result = await this.dbService.executeRaw(
      `SELECT COUNT(*) as count FROM journal_entries 
       WHERE journal_id = ? AND deleted_at IS NULL`,
      [journalId]
    );
    return result[0]?.count || 0;
  }

  /**
   * Get entries grouped by date
   * @param {string} journalId - Journal ID
   * @param {number} limit - Max number of entries
   * @returns {Promise<object>} Entries grouped by date { 'YYYY-MM-DD': entries[] }
   */
  async getGroupedByDate(journalId, limit = 100) {
    const entries = await this.getByJournalId(journalId, { limit });
    return this.groupBy(entries, 'date');
  }

  // ============================================================
  // Update Operations
  // ============================================================

  /**
   * Update an entry's content
   * @param {string} localId - Local ID of entry to update
   * @param {object} updates - Fields to update
   * @returns {Promise<object>} Updated entry
   */
  async update(localId, updates) {
    if (!localId) {
      throw new Error('JournalRepository.update requires a localId');
    }

    const entry = await this.getByLocalId(localId);
    if (!entry) {
      throw new Error(`Entry not found: ${localId}`);
    }

    // Prepare update data
    const updateData = {};

    if (updates.contentBlocks !== undefined) {
      updateData.contentBlocks = updates.contentBlocks;
    }
    // 067 (FR-008, FR-009): a revised date, date precision or time of day -- all three silently
    // dropped before this (CLAUDE.md's own flag). The day and the time of day travel together on
    // the edit screen, but there is no reason to require that here: each is written only when the
    // caller actually sends it, exactly like every other field in this method.
    if (updates.date !== undefined) {
      updateData.date = updates.date;
    }
    if (updates.datePrecision !== undefined) {
      updateData.datePrecision = updates.datePrecision;
    }
    if (updates.time !== undefined) {
      updateData.time = updates.time;
    }
    // 067 (FR-010, FR-012; research R1): `clearLocation` is a fact of its own, not derivable from
    // a `location` of `null` once the row is reread -- a cleared place and a never-set one look
    // identical. Checked first (as an `if`, not `else if`) so that `clearLocation` wins over a
    // `location` sent on the SAME edit, per contracts/api.md ("clearLocation... wins over location
    // if both are sent") -- not the other way round.
    if (updates.clearLocation) {
      updateData.location = null;
    } else if (updates.location !== undefined) {
      updateData.location = updates.location;
    }
    // 058: a list handed over with no word is a pick of those people, so it is `custom` -- the
    // list never sits under one of the four words.
    const pickedList = Array.isArray(updates.sharedWith);
    const visibility = updates.visibility !== undefined
      ? updates.visibility
      : (pickedList ? CUSTOM_VISIBILITY : undefined);
    if (visibility !== undefined) {
      updateData.visibility = visibility;
      // 048 R4: the word is re-sent on every edit, so the server cannot tell a deliberate pick
      // from a text edit. Say so only when the person really picked a different one, and only for
      // a memory the server already holds -- a create sends no flag and has nobody to remove.
      // Never set back to false here: an earlier pick not yet pushed still has to be said.
      let changed = visibility !== entry.visibility;
      if (visibility !== CUSTOM_VISIBILITY) {
        // Any of the four words: no list.
        updateData.sharedWith = null;
      } else if (pickedList) {
        // A new list, fixed as it is now (FR-006). The same people again is not a change.
        updateData.sharedWith = audienceListFor(visibility, updates.sharedWith);
        if (!sameAudienceList(updateData.sharedWith, entry.sharedWith)) changed = true;
      }
      // `custom` re-sent with no list (an editor re-sending the word it showed) keeps the
      // stored list: editing must not change who can see it (FR-011).
      if (entry.serverId && changed) {
        updateData.audienceChanged = true;
      }
      // 065: a newer pick -- a word or a list -- replaces a named audience still waiting for
      // the server, so it can never be resolved over the person's later choice. An edit that
      // names no audience leaves the pending kind alone.
      updateData.pendingAudienceKind = null;
    }
    if (updates.locationSharing !== undefined) {
      updateData.locationSharing = updates.locationSharing;
    }

    // Mark as pending sync (unless local-only)
    const syncEnabled = await this.isSyncEnabled();
    if (syncEnabled && entry.syncStatus === SyncStatus.SYNCED) {
      updateData.syncStatus = SyncStatus.PENDING;
    }

    await this.dbService.updateEntry(localId, updateData);

    this.log('update', { localId, fields: Object.keys(updateData) });

    let updated = await this.getByLocalId(localId);

    // ⚠ Everything below decides from `updated`, the row as it stands AFTER the write, never
    // from the `entry` read at the top of this method.
    //
    // A push finishing inside this method's own awaits calls
    // `SyncEngine._handleCreateSuccess` -> `markSynced`, which stamps the server id and marks
    // the row synced through a direct write that enqueues nothing. The read at the top then
    // describes a memory that no longer exists, and both decisions made from it are wrong in
    // the same direction: nothing is queued, and the row is left reading `synced` over an edit
    // the server has never seen. Nothing heals that -- over `src/sync` only
    // `_backfillMediaQueue` and `reconcileDefaultJournal` re-enqueue anything, and neither
    // looks for a dirty row with an empty queue -- so the edit returns only if the person
    // happens to edit the memory again.
    //
    // The sync status first: the edit's own write could only carry PENDING if the stale read
    // already said SYNCED, so a stamp that landed in between leaves it to be corrected here. A
    // row reading `synced` over an unsent edit is not cosmetic: it is what tells
    // `ConflictResolver.detectConflict` there is nothing local to protect, so an incoming
    // server copy overwrites the edit with no conflict raised.
    if (syncEnabled && updated?.syncStatus === SyncStatus.SYNCED) {
      await this.dbService.updateEntry(localId, { syncStatus: SyncStatus.PENDING });
      updated = await this.getByLocalId(localId);
    }

    // The server id the queued operation is for. `updated` is the authority -- it is the later
    // read, and nothing in this codebase ever clears a server id, so it can only have gained
    // one -- with `entry.serverId` kept as a fallback for the single case `updated` cannot
    // speak to: a row deleted from under us, where `getByLocalId` answers null. It is also what
    // keeps the `server_id` column and the `{...updated}` payload describing the same memory;
    // they were read from different snapshots before this.
    const serverId = updated?.serverId || entry.serverId || null;

    // Queue the update for push -- but only for a memory the server already holds.
    //
    // Without a server id there is nothing there to update, and an UPDATE_ENTRY carrying none
    // is worse than useless: `UpdateSyncEntry.ServerId` is a required string, so a batch
    // containing one is most likely refused whole with 400, taking the memories that were fine
    // down with it, and the single-operation path drops it as completed
    // (`SyncEngine.js:1062-1071`). What carries the change instead is the memory's own pending
    // CREATE, which the push re-reads the row for rather than sending its queued snapshot --
    // or, for a memory whose share the server refused for good and whose create was therefore
    // removed, the next `JournalService.reshareEntry`. This applies to every edit of a
    // not-yet-uploaded memory, not only a refused one (research R15, analyze round-4 U1).
    if (serverId) {
      await this._enqueueSync(
        SyncOperationType.UPDATE_ENTRY,
        localId,
        {
          ...updated,
          local_id: localId,
          // 046 stale-save rule: the server `updatedAt` of the copy this edit's blocks were
          // read from, as the editor took it. Carried on the operation only -- never stored on
          // the row, and never filled in from the row's `serverUpdatedAt`, which a later pull
          // moves forward. Absent when the edit had none, so the Hub keeps every block changed
          // on the server since.
          ...(updates.baseUpdatedAt ? { baseUpdatedAt: updates.baseUpdatedAt } : {}),
          // 067 (research R1): carried on the operation only, the same deliberate way
          // `baseUpdatedAt` is just above -- never derivable from `updated` alone, because a row
          // with no location looks identical whether it never had one or was just cleared.
          ...(updates.clearLocation ? { clearLocation: true } : {}),
        },
        serverId,
      );
    }

    return updated;
  }

  /**
   * Add a content block to an entry
   * @param {string} localId - Entry local ID
   * @param {object} block - Content block to add
   * @returns {Promise<object>} Updated entry
   */
  async addContentBlock(localId, block) {
    const entry = await this.getByLocalId(localId);
    if (!entry) {
      throw new Error(`Entry not found: ${localId}`);
    }

    const contentBlocks = [...entry.contentBlocks];
    const newBlock = {
      ...block,
      order: contentBlocks.length,
    };
    contentBlocks.push(newBlock);

    return this.update(localId, { contentBlocks });
  }

  /**
   * Update sync status after successful sync
   * @param {string} localId - Local ID
   * @param {string} serverId - Server ID (if new)
   */
  async markSynced(localId, serverId = null) {
    const updates = {
      syncStatus: SyncStatus.SYNCED,
      syncedAt: this.now(),
      // The server has accepted the memory, audience and all, so whatever it last said about
      // that audience is no longer true. Cleared here rather than at each call site because
      // this is the one place both a successful create and a successful update pass through,
      // on the batch route and on the single-operation one alike -- and a card still saying
      // "Not shared" over a memory that is shared is the same silent lie as the original
      // defect, pointing the other way (research R15).
      shareState: null,
    };

    if (serverId) {
      updates.serverId = serverId;
    }

    await this.dbService.updateEntry(localId, updates);

    this.log('markSynced', { localId, serverId });
  }

  /**
   * Apply an update that originated from the server (pull/merge). Writes the
   * fields directly and marks the entry SYNCED WITHOUT re-enqueuing a push,
   * so reconciliation never triggers a sync feedback loop.
   * @param {string} localId - Local ID
   * @param {object} updates - Server fields { contentBlocks, location, visibility, sharedWith, updatedAt }
   */
  async applyServerUpdate(localId, updates = {}) {
    if (!localId) {
      throw new Error('JournalRepository.applyServerUpdate requires a localId');
    }

    const updateData = {};
    if (updates.contentBlocks !== undefined) updateData.contentBlocks = updates.contentBlocks;
    if (updates.location !== undefined) updateData.location = updates.location;
    // 067: a revised date or date precision from the server's own answer. Set only when the
    // caller actually carries one, same as every other field here -- a partial copy must not
    // invent a date change nobody sent.
    if (updates.date !== undefined) updateData.date = updates.date;
    if (updates.datePrecision !== undefined) updateData.datePrecision = updates.datePrecision;
    // 067 (Task 36's erasure-risk concern): the server's own time of day, round-tripped here the
    // same way date_precision already is on `createFromServer` -- without this, a pull or a
    // pushed update's own answer never reaches the row, and a later LOCAL edit that does not
    // touch the time would re-send whatever stale value sits here, erasing a time set elsewhere.
    // `time` (not `timeOfDay`): this method's own field names are entry-shaped throughout
    // (`location`, `sharedWith`), so the caller converts the wire string before calling this.
    if (updates.time !== undefined) updateData.time = updates.time;
    if (updates.visibility !== undefined) {
      updateData.visibility = updates.visibility;
      // 058: the server's list lands with the server's word, never a local one under it -- a
      // copy whose `custom` carries no list stores none rather than keeping this phone's.
      updateData.sharedWith = audienceListFor(updates.visibility, updates.sharedWith);
      // The server's word is now the stored one, so there is no unsent pick left to say (048 R4).
      updateData.audienceChanged = false;
    }
    // The server copy's own `updatedAt`, the same ordering reference `createFromServer`
    // records (FR-029, research R2). Set only when the copy carried one, so a caller that
    // applies a partial update cannot erase a threshold that is still valid -- and in
    // particular cannot replace it with this phone's clock.
    // 065: only a conflict that genuinely accepts the server's copy drops a Close family pick still
    // waiting to be resolved (ConflictResolver passes this). An ordinary pull never does: it would
    // silently lose a pick made after the push and before the echo was handled.
    if (updates.dropPendingAudienceKind === true) updateData.pendingAudienceKind = null;
    if (updates.updatedAt !== undefined) updateData.serverUpdatedAt = updates.updatedAt;
    // 053 T024: as above -- the narrator's name, kept in step with whatever the server's
    // storyOf last said on a later copy of an entry this phone already holds.
    if (updates.narratorName !== undefined) updateData.narratorName = updates.narratorName;
    updateData.syncStatus = SyncStatus.SYNCED;
    updateData.syncedAt = this.now();

    await this.dbService.updateEntry(localId, updateData);

    this.log('applyServerUpdate', { localId, fields: Object.keys(updateData) });
  }

  /**
   * Clear the "the person picked a different audience" flag once a push carrying it succeeded
   * (048 R4) -- but only if the stored audience is still the one that was sent. A second pick
   * made while the push was in flight is a different audience the server has not heard, and its
   * flag must survive.
   * @param {string} localId - Local ID
   * @param {string} sentVisibility - The visibility the successful push carried
   * @param {string[]|null} [sentSharedWith] - 058: the list it carried. A different list
   *   picked in the meantime is a different audience too. Omitted, only the word is compared.
   */
  async clearAudienceChanged(localId, sentVisibility, sentSharedWith) {
    const row = await this.dbService.getEntryByLocalId(localId);
    if (!row || !row.audienceChanged || row.visibility !== sentVisibility) return;
    if (sentSharedWith !== undefined && !sameAudienceList(row.sharedWith, sentSharedWith)) return;
    await this.dbService.updateEntry(localId, { audienceChanged: false }, { touchUpdatedAt: false });
    this.log('clearAudienceChanged', { localId });
  }

  /**
   * 065: the server has turned a named audience (Close family) into people. The memory becomes
   * `custom` with exactly those people and the pending kind is cleared -- but only while the
   * stored kind is still the one that was sent: a pick made while the push was in flight is a
   * different audience, and the server's answer does not belong to it. A memory with no pending
   * kind is never touched (FR-014: people already saved are kept).
   *
   * Written directly, with nothing queued: this is the server's own answer being recorded, not a
   * change to push.
   *
   * @param {string} localId - Local ID
   * @param {string} sentKind - The pending kind the successful push carried
   * @param {Array<{userId: string}>} people - The server's `resolvedAudience`
   * @returns {Promise<boolean>} whether the memory was updated
   */
  async applyResolvedAudience(localId, sentKind, people) {
    if (!localId || !sentKind || !Array.isArray(people)) return false;
    const row = await this.dbService.getEntryByLocalId(localId);
    if (!row || row.pendingAudienceKind !== sentKind) return false;
    const ids = people.map((p) => p?.userId).filter(Boolean);
    // Fails closed: a person the reply names without an id cannot be stored, and storing a
    // shorter list than the server resolved would be a partial audience. Returns false; the sync engine then drops the pending kind
    // (clearPendingAudienceKind) so the memory stays private rather than half-shared.
    if (ids.length !== people.length) return false;
    await this.dbService.updateEntry(
      localId,
      {
        visibility: CUSTOM_VISIBILITY,
        sharedWith: ids,
        pendingAudienceKind: null,
        audienceChanged: false,
      },
      { touchUpdatedAt: false },
    );
    this.log('applyResolvedAudience', { localId, count: ids.length });
    return true;
  }

  /**
   * 065: the server accepted a memory sent with a named audience (Close family) but gave no
   * people back (an older server, an unreadable list). The kind is dropped and the memory stays
   * exactly as it is stored -- private, no list -- so it fails closed instead of sitting on a
   * synced row to be re-applied by a later edit. Only while the stored kind is still the one
   * that was sent; a newer pick is left alone.
   *
   * @param {string} localId - Local ID
   * @param {string} sentKind - The kind the successful push carried
   * @returns {Promise<boolean>} whether the kind was cleared
   */
  async clearPendingAudienceKind(localId, sentKind) {
    if (!localId || !sentKind) return false;
    const row = await this.dbService.getEntryByLocalId(localId);
    if (!row || row.pendingAudienceKind !== sentKind) return false;
    await this.dbService.updateEntry(
      localId,
      { pendingAudienceKind: null },
      { touchUpdatedAt: false },
    );
    this.log('clearPendingAudienceKind', { localId });
    return true;
  }

  /**
   * Record what the server last said about this memory's chosen audience.
   *
   * `'waiting'` when it could not work the audience out yet and the phone should send the
   * memory again by itself; `'refused'` when it never will and the phone must stop;
   * `null` when there is nothing to say -- the server has accepted the memory, or the person
   * has chosen an audience again.
   *
   * ⚠ **This never touches `visibility` or `locationSharing`, and nothing here ever may.**
   * It records a fact about a push that already happened; the audience itself is the person's
   * choice and stays exactly as they made it. A partial or substituted audience is the one
   * failure mode with no safe side -- narrower silently withholds the memory, wider shows it
   * to somebody it was never meant for -- so a refusal is shown, never worked around
   * (CLAUDE.md *Sharing fails closed*, FR-011, SC-010).
   *
   * No push is enqueued either, for the same reason: there is nothing new to tell the server,
   * and re-sending a memory it has just refused for good is the loop research R15 closes.
   *
   * ⚠ **And the row's local `updated_at` is left exactly as it stands.** This is bookkeeping
   * about a push that already happened, not a change the person made. It could not CREATE a
   * conflict -- `ConflictResolver.detectConflict` keys on `syncStatus` and `syncedAt` -- but it
   * could DECIDE one: the default strategy is last-write-wins, and
   * `_resolveLastWriteWins` compares this column against the server copy's `updatedAt`, so
   * stamping it on a still-PENDING memory can tip an already-detected UPDATE_UPDATE toward the
   * client and discard a newer server copy -- including a narrower audience chosen on another
   * device. That is a fail-closed concern, not a cosmetic one, so it is not stamped.
   *
   * @param {string} localId - Local ID
   * @param {string|null} state - 'waiting', 'refused', or null to clear
   */
  async setShareState(localId, state) {
    if (!localId) {
      throw new Error('JournalRepository.setShareState requires a localId');
    }

    await this.dbService.updateEntry(
      localId,
      { shareState: state ?? null },
      { touchUpdatedAt: false }
    );

    this.log('setShareState', { localId, state: state ?? null });
  }

  /**
   * Mark sync as failed
   * @param {string} localId - Local ID
   */
  async markSyncFailed(localId) {
    await this.dbService.updateEntry(localId, {
      syncStatus: SyncStatus.FAILED,
    });

    this.log('markSyncFailed', { localId });
  }

  /**
   * Update reactions on an entry
   * @param {string} localId - Entry local ID
   * @param {object} reactions - Reactions data { likes, likedByUserIds }
   */
  async updateReactions(localId, reactions) {
    await this.dbService.updateEntry(localId, { reactions });
  }

  /**
   * Update comments count
   * @param {string} localId - Entry local ID
   * @param {number} count - New comments count
   */
  async updateCommentsCount(localId, count) {
    await this.dbService.updateEntry(localId, { commentsCount: count });
  }

  // ============================================================
  // Delete Operations
  // ============================================================

  /**
   * Soft delete an entry (marks for sync)
   * @param {string} localId - Entry local ID
   */
  async delete(localId) {
    const entry = await this.getByLocalId(localId);
    if (!entry) {
      throw new Error(`Entry not found: ${localId}`);
    }

    await this.dbService.deleteEntry(localId);

    this.log('delete', { localId });

    // Queue the delete for push (only meaningful once the entry has a serverId).
    await this._enqueueSync(
      SyncOperationType.DELETE_ENTRY,
      localId,
      { local_id: localId },
      entry.serverId || null,
    );
  }

  /**
   * Enqueue a sync operation for the push side. Guarded so failures never break
   * the local-first write, and a no-op when sync is disabled (Local Only mode).
   * @private
   */
  async _enqueueSync(type, entityId, data, serverId = null) {
    try {
      if (!entityId) {
        this.log('enqueueSync skipped (missing entityId)', { type });
        return;
      }
      if (!(await this.isSyncEnabled())) return;
      await SyncQueue.enqueue({ type, entityId, serverId, data });
    } catch (error) {
      this.log('enqueueSync failed', { type, entityId, error: error.message });
    }
  }

  /**
   * Hard delete an entry (permanent, after sync confirmed)
   * @param {string} localId - Entry local ID
   */
  async hardDelete(localId) {
    const db = await this.dbService.getDb();
    await db.runAsync('DELETE FROM journal_entries WHERE local_id = ?', [localId]);

    this.log('hardDelete', { localId });
  }

  // ============================================================
  // Search Operations
  // ============================================================

  /**
   * Search entries by text content
   * @param {string} journalId - Journal ID
   * @param {string} query - Search query
   * @returns {Promise<Array>} Matching entries
   */
  async searchByText(journalId, query) {
    if (!query || query.trim().length === 0) {
      return [];
    }

    const searchTerm = `%${query.toLowerCase()}%`;
    
    const results = await this.dbService.executeRaw(
      `SELECT * FROM journal_entries 
       WHERE journal_id = ? 
         AND deleted_at IS NULL
         AND LOWER(content_blocks) LIKE ?
       ORDER BY date DESC, created_at DESC
       LIMIT 50`,
      [journalId, searchTerm]
    );

    return results.map(row => this._mapRow(row));
  }

  /**
   * Get entries with media (photos/videos/audio)
   * @param {string} journalId - Journal ID
   * @returns {Promise<Array>} Entries containing media
   */
  async getEntriesWithMedia(journalId) {
    const results = await this.dbService.executeRaw(
      `SELECT * FROM journal_entries 
       WHERE journal_id = ? 
         AND deleted_at IS NULL
         AND (content_blocks LIKE '%"type":"image"%' 
              OR content_blocks LIKE '%"type":"video"%'
              OR content_blocks LIKE '%"type":"audio"%')
       ORDER BY date DESC, created_at DESC`,
      [journalId]
    );

    return results.map(row => this._mapRow(row));
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  /**
   * Map a raw database row to an entry object
   * @param {object} row - Database row
   * @returns {object} Entry object
   */
  _mapRow(row) {
    return {
      localId: row.local_id,
      serverId: row.server_id,
      journalId: row.journal_id,
      userId: row.user_id,
      date: row.date,
      // How much of that date is real (FR-013c). Mapped here as well as in
      // DatabaseService._mapEntryRow: search, date ranges and entries-with-media read their
      // rows through this one, and the detail screen formats the date from it.
      datePrecision: row.date_precision,
      // 067: as DatabaseService._mapEntryRow -- a column read via the raw-SQL paths below
      // (search, date range, entries-with-media) has to be mapped here too, or those reads
      // silently lose it the way every unmapped column in this file always has.
      time: row.time_of_day ? timeOfDayFromWire(row.time_of_day) : null,
      contentBlocks: JSON.parse(row.content_blocks || '[]'),
      location: row.location_lat ? {
        lat: row.location_lat,
        lng: row.location_lng,
        name: row.location_name,
        // 098 (FR-016, storage half): as DatabaseService._mapEntryRow -- a column read via the
        // raw-SQL paths below (search, date range, entries-with-media) has to be mapped here
        // too, or those reads silently lose it the way every unmapped column in this file
        // always has. Only when present, so the shape is unchanged for a location with none.
        ...(row.location_captured_at && { capturedAt: row.location_captured_at }),
      } : null,
      visibility: row.visibility,
      audienceChanged: row.audience_changed === 1,
      locationSharing: row.location_sharing,
      reactions: {
        likes: row.reactions_likes,
        likedByUserIds: JSON.parse(row.reactions_liked_by || '[]'),
      },
      commentsCount: row.comments_count,
      syncStatus: row.sync_status,
      // 053 T024: as DatabaseService._mapEntryRow -- a column read via the raw-SQL paths
      // below (search, date range, entries-with-media) has to be mapped here too, or those
      // reads silently lose it the way every unmapped column in this file always has.
      narratorName: row.narrator_name ?? null,
      // 058 T002: as DatabaseService._mapEntryRow.
      sharedWith: row.shared_with ? JSON.parse(row.shared_with) : null,
      // 065: as DatabaseService._mapEntryRow.
      pendingAudienceKind: row.pending_audience_kind ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      syncedAt: row.synced_at,
      deletedAt: row.deleted_at,
    };
  }

  /**
   * Convert entry to server API format
   * @param {object} entry - Local entry
   * @returns {object} Server API format
   */
  toServerFormat(entry) {
    return {
      id: entry.serverId,
      journalId: entry.journalId,
      userId: entry.userId,
      date: entry.date,
      contentBlocks: entry.contentBlocks,
      location: entry.location,
      visibility: entry.visibility,
    };
  }
}

// Export singleton instance
export const JournalRepository = new JournalRepositoryClass();
export default JournalRepository;
