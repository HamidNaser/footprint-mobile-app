/**
 * Database Service
 * 
 * Provides high-level database operations for the app.
 * This service wraps the raw SQLite operations with business logic
 * and provides a clean API for repositories to use.
 */

import { Platform } from 'react-native';
import { getDatabase, initializeDatabase, getDatabaseStats, clearDatabase } from '../database';
import { SyncStatus, UploadStatus, EntityType, SyncOperation } from '../database/schema';
import { dayKeyOf, filterRange, isDescending } from '../utils/calendarModel';
import { timeOfDayToWire, timeOfDayFromWire } from '../utils/timeOfDay';
/** Ids written or dropped per batch for the unfinished-import list (080). */
const IMPORT_CONTINUE_BATCH = 500;


class DatabaseServiceClass {
  constructor() {
    this.db = null;
    this.initialized = false;
  }

  /**
   * Initialize the database service
   * Must be called before any other operations
   */
  async initialize() {
    if (this.initialized) {
      return this.db;
    }

    this.db = await initializeDatabase();
    this.initialized = true;
    console.log('[DatabaseService] Initialized');
    return this.db;
  }

  /**
   * Get the database instance
   */
  async getDb() {
    if (!this.initialized) {
      await this.initialize();
    }
    return this.db;
  }

  /**
   * Wipe all locally-stored data (journal entries, media queue, sync cursor,
   * cached users/comments, etc). Used on logout / account switch so no data
   * bleeds across sessions. Works on both the native and web backends.
   */
  async clearLocalData() {
    if (!this.initialized) {
      await this.initialize();
    }
    await clearDatabase();
    console.log('[DatabaseService] Local data cleared');
  }

  // ============================================================
  // Journal Entry Operations
  // ============================================================

  /**
   * Insert a new journal entry
   * @param {object} entry - Entry data
   * @returns {Promise<object>} Inserted entry
   */
  // ---- Photo metadata, kept until the server confirms it (FR-014, research.md #13) ----

  /**
   * Record what the phone read off a photograph, at the moment it read it.
   *
   * Called at capture rather than at upload, because the two can be days apart: the OS
   * kills the app to reclaim memory and everything read into memory goes with it. Without
   * this the photograph is uploaded later carrying none of what its file knew, and the
   * photographs worst affected are the ones taken somewhere with no signal — the hardest
   * of all to take again.
   */
  async savePhotoMetadata(mediaLocalId, metadata) {
    const db = await this.getDb();

    await db.runAsync(
      `INSERT OR REPLACE INTO photo_metadata (
         local_id, media_local_id, content_hash, capture_route,
         taken_at_local, taken_at_source, taken_at_plausible, taken_at_offset_minutes,
         raw_lat, raw_lng, altitude, lat_lng_source, lat_lng_plausible,
         camera_make, camera_model, lens, orientation, original_file_name,
         raw_metadata, created_at, confirmed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      [
        mediaLocalId,
        mediaLocalId,
        metadata.contentHash ?? null,
        metadata.captureRoute ?? 'manual_upload',
        metadata.takenAtLocal ?? null,
        metadata.takenAtSource ?? null,
        metadata.takenAtPlausible === false ? 0 : 1,
        metadata.takenAtOffsetMinutes ?? null,
        metadata.rawLat ?? null,
        metadata.rawLng ?? null,
        metadata.altitude ?? null,
        metadata.latLngSource ?? null,
        metadata.latLngPlausible === false ? 0 : 1,
        metadata.cameraMake ?? null,
        metadata.cameraModel ?? null,
        metadata.lens ?? null,
        metadata.orientation ?? null,
        metadata.originalFileName ?? null,
        metadata.rawMetadata ? JSON.stringify(metadata.rawMetadata) : null,
        Date.now(),
      ]
    );
  }

  /**
   * Mark a row as held by the server. Only after this is it safe to remove.
   */
  async confirmPhotoMetadata(mediaLocalId) {
    const db = await this.getDb();

    await db.runAsync(
      'UPDATE photo_metadata SET confirmed_at = ? WHERE media_local_id = ?',
      [Date.now(), mediaLocalId]
    );
  }

  /**
   * Rows the server has not acknowledged, oldest first — what the retry path re-sends
   * after a crash or a week without signal.
   */
  async getUnconfirmedPhotoMetadata(limit = 100) {
    const db = await this.getDb();

    return db.getAllAsync(
      `SELECT * FROM photo_metadata
       WHERE confirmed_at IS NULL
       ORDER BY created_at ASC
       LIMIT ?`,
      [limit]
    );
  }

  /**
   * Discard rows the server has confirmed.
   *
   * The predicate is the safety rule of this whole table and is not an optimisation:
   * deleting a row the server has not acknowledged throws away the only durable copy of
   * something that cannot be read again once the app forgets it.
   */
  async purgeConfirmedPhotoMetadata() {
    const db = await this.getDb();

    await db.runAsync('DELETE FROM photo_metadata WHERE confirmed_at IS NOT NULL');
  }

  // ---- The unfinished import, remembered per person (080, FR-021, FR-022, FR-024) ----
  //
  // `import_continue` holds one row per chosen photograph not yet registered; `import_continue_meta`
  // one row per person. Every statement is keyed by `user_id`, so a person never reads or touches
  // another's rows. The statements are single-row inserts and `IN` lists on purpose: the browser
  // backend's SQL (webSql.js) has no multi-row VALUES and no rowid, so the same code runs on both.

  /** Remember a chosen list. Replaces anything this person had, in one transaction. */
  async saveImportContinue(userId, ids, total, journalId) {
    if (!userId) throw new Error('saveImportContinue needs the signed-in person.');
    const db = await this.getDb();
    const unique = [...new Set(ids)];

    const write = async () => {
      await db.runAsync('DELETE FROM import_continue WHERE user_id = ?', [userId]);
      for (let i = 0; i < unique.length; i += IMPORT_CONTINUE_BATCH) {
        for (const assetId of unique.slice(i, i + IMPORT_CONTINUE_BATCH)) {
          if (typeof assetId !== 'string') throw new Error('An import list holds asset ids (text).');
          await db.runAsync(
            'INSERT OR IGNORE INTO import_continue (user_id, asset_id) VALUES (?, ?)',
            [userId, assetId]
          );
        }
      }
      await db.runAsync(
        `INSERT OR REPLACE INTO import_continue_meta (user_id, total, journal_id, started_at)
         VALUES (?, ?, ?, ?)`,
        [userId, total, journalId ?? null, Date.now()]
      );
    };

    if (typeof db.withTransactionAsync === 'function') await db.withTransactionAsync(write);
    else await write();
  }

  /**
   * The person's unfinished import, or null when they have none.
   *
   * `left` is a row count, never a stored number. The record is kept when `left` is 0: that is
   * "everything uploaded, grouping not done", which the screen offers as "Finish your import". Rows
   * with no record are not an import (null). `ids` come back sorted by asset id, not in the order
   * chosen, and no caller re-orders them: a Continue uploads in asset-id order.
   */
  async readImportContinue(userId) {
    if (!userId) return null;
    const db = await this.getDb();
    const meta = await db.getFirstAsync(
      'SELECT total, journal_id FROM import_continue_meta WHERE user_id = ?',
      [userId]
    );
    if (!meta) return null;
    const rows = await db.getAllAsync(
      'SELECT asset_id FROM import_continue WHERE user_id = ? ORDER BY asset_id',
      [userId]
    );
    const count = await db.getFirstAsync(
      'SELECT COUNT(*) AS n FROM import_continue WHERE user_id = ?',
      [userId]
    );
    return {
      left: count.n,
      total: meta.total,
      journalId: meta.journal_id ?? null,
      ids: rows.map((row) => row.asset_id),
    };
  }

  /** Forget photographs the server has registered. Only these ids, only this person's. */
  async dropImportContinued(userId, ids) {
    if (!userId || !ids?.length) return;
    const db = await this.getDb();
    for (let i = 0; i < ids.length; i += IMPORT_CONTINUE_BATCH) {
      const batch = ids.slice(i, i + IMPORT_CONTINUE_BATCH);
      await db.runAsync(
        `DELETE FROM import_continue WHERE user_id = ? AND asset_id IN (${batch.map(() => '?').join(', ')})`,
        [userId, ...batch]
      );
    }
  }

  /** The import is complete: forget the list and the record, for this person only. */
  async clearImportContinue(userId) {
    if (!userId) return;
    const db = await this.getDb();
    await db.runAsync('DELETE FROM import_continue WHERE user_id = ?', [userId]);
    await db.runAsync('DELETE FROM import_continue_meta WHERE user_id = ?', [userId]);
  }

  async insertEntry(entry) {
    const db = await this.getDb();
    const now = Date.now();

    const result = await db.runAsync(
      `INSERT INTO journal_entries (
        local_id, server_id, journal_id, user_id, date, date_precision, time_of_day, content_blocks,
        location_lat, location_lng, location_name, location_city, location_region,
        location_country, location_country_code, location_captured_at, visibility, location_sharing,
        reactions_likes, reactions_liked_by, comments_count,
        sync_status, share_state, server_updated_at, narrator_name, shared_with, pending_audience_kind, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.localId,
        entry.serverId || null,
        entry.journalId,
        entry.userId,
        entry.date,
        // How much of that date is real (FR-013c). Defaulted here as well as in the
        // schema: an entry written by older code has no opinion, and 'day' is what it meant.
        entry.datePrecision || 'day',
        // 067 (FR-008, FR-009): the memory's own time of day, stored in the same "HH:mm" shape
        // it travels the wire in. Null for every create today (CaptureScreen never sends one on
        // a new memory), and for a pull whose server entry carries none.
        entry.time ? timeOfDayToWire(entry.time) : null,
        JSON.stringify(entry.contentBlocks || []),
        entry.location?.lat || null,
        entry.location?.lng || null,
        entry.location?.name || null,
        entry.location?.city || null,
        entry.location?.region || null,
        entry.location?.country || null,
        entry.location?.countryCode || null,
        // 098 (FR-016, storage half): the UTC instant the device's GPS reported this position,
        // exactly as recorded. Null for a location with no captured instant, and for no location.
        entry.location?.capturedAt || null,
        entry.visibility || 'private',
        // Who may see the exact coordinates. Defaulted here as well as in the schema: an entry
        // written by older code, or pulled from a server that does not send the field, has no
        // opinion, and 'private' is the narrowest reading of no opinion.
        entry.locationSharing || 'private',
        entry.reactions?.likes || 0,
        JSON.stringify(entry.reactions?.likedByUserIds || []),
        entry.commentsCount || 0,
        entry.syncStatus || SyncStatus.PENDING,
        // What the server last said about the chosen audience, and the only record of it
        // (research R15). Null for a memory nothing has been said about yet, which is every
        // memory at the moment it is written.
        entry.shareState || null,
        // The server's own `updatedAt` from the copy this row came from, kept as the exact
        // string it sent. A different fact from `updated_at` below, which is when this phone
        // last wrote the row: this one is the reference the read-time piece-ordering rule
        // compares a capture moment against (FR-029, research R2), and null means it has no
        // threshold to apply.
        entry.serverUpdatedAt || null,
        // 053 T024: the narrator's name, as the server's storyOf last sent it. Null for every
        // entry with no narrator, which is every entry written before this column existed.
        entry.narratorName || null,
        // 058 T002: the people a 'custom' memory is shared with, as a JSON array of user ids.
        // Null when there is no list, so a memory written before this column existed, or one
        // with any other audience, reads back as null rather than as an empty list (which
        // would mean "shared with nobody").
        Array.isArray(entry.sharedWith) ? JSON.stringify(entry.sharedWith) : null,
        // 065: the named audience still waiting for the server to turn it into people. Null for
        // every memory but one saved to Close family and not yet sent.
        entry.pendingAudienceKind || null,
        entry.createdAt || now,
        now,
      ]
    );

    return { ...entry, createdAt: entry.createdAt || now, updatedAt: now };
  }

  /**
   * Update a journal entry
   *
   * `updated_at` is stamped with every call, because almost every call is a change the person
   * made and that column is what says when they last made one. The one exception is
   * bookkeeping about a push that has already happened -- `share_state` -- where stamping it
   * is not merely redundant but can decide a conflict: `ConflictResolver._resolveLastWriteWins`
   * compares this column against the server copy's `updatedAt`, so a write here on a memory
   * still PENDING can tip an already-detected UPDATE_UPDATE toward the client and discard a
   * newer server copy, including a narrower audience chosen on another device. Hence the
   * opt-out, which defaults to today's behaviour so no existing caller changes.
   *
   * @param {string} localId - Local ID of the entry
   * @param {object} updates - Fields to update
   * @param {object} [options]
   * @param {boolean} [options.touchUpdatedAt=true] - False to leave `updated_at` as it stands
   */
  async updateEntry(localId, updates, { touchUpdatedAt = true } = {}) {
    const db = await this.getDb();
    const now = Date.now();

    const fields = [];
    const values = [];

    if (updates.serverId !== undefined) {
      fields.push('server_id = ?');
      values.push(updates.serverId);
    }
    if (updates.contentBlocks !== undefined) {
      fields.push('content_blocks = ?');
      values.push(JSON.stringify(updates.contentBlocks));
    }
    if (updates.location !== undefined) {
      fields.push(
        'location_lat = ?', 'location_lng = ?', 'location_name = ?',
        'location_city = ?', 'location_region = ?', 'location_country = ?', 'location_country_code = ?',
        'location_captured_at = ?'
      );
      // `?? null`, not `?.lat` alone: 067's `clearLocation` (JournalRepository.update) writes
      // `location: null` to mean "remove the place", and an `undefined` parameter here is not
      // the same thing as SQLite's NULL on every driver -- it must bind as one explicitly. The
      // same applies to `capturedAt` (098, FR-016): a location rewritten with no capture instant
      // must clear a stale one, not leave an earlier position's instant attached to a new spot.
      values.push(
        updates.location?.lat ?? null, updates.location?.lng ?? null, updates.location?.name ?? null,
        updates.location?.city ?? null, updates.location?.region ?? null,
        updates.location?.country ?? null, updates.location?.countryCode ?? null,
        updates.location?.capturedAt ?? null
      );
    }
    // 067 (FR-008, FR-009): a revised civil date and how much of it is real. Neither was
    // recognised here at all before this -- CaptureScreen (T033) already sends both on a
    // changed date, and both were silently dropped.
    if (updates.date !== undefined) {
      fields.push('date = ?');
      values.push(updates.date);
    }
    if (updates.datePrecision !== undefined) {
      fields.push('date_precision = ?');
      values.push(updates.datePrecision);
    }
    // 067: the memory's own time of day. `!== undefined`, not truthiness -- `null` is a real
    // value here too (clearing a previously-picked time), and `timeOfDayToWire` already turns a
    // falsy time into `null` rather than a guessed "00:00".
    if (updates.time !== undefined) {
      fields.push('time_of_day = ?');
      values.push(timeOfDayToWire(updates.time));
    }
    if (updates.visibility !== undefined) {
      fields.push('visibility = ?');
      values.push(updates.visibility);
    }
    // 048 R4: whether the person picked a different audience that the server has not heard yet.
    // Stored as 0/1; read back as a boolean by _mapEntryRow.
    if (updates.audienceChanged !== undefined) {
      fields.push('audience_changed = ?');
      values.push(updates.audienceChanged ? 1 : 0);
    }
    // Editing a memory can change who sees its exact position, so the edit has to be able to
    // write it. Without this an entry could only ever carry the level it was created with.
    if (updates.locationSharing !== undefined) {
      fields.push('location_sharing = ?');
      values.push(updates.locationSharing);
    }
    if (updates.syncStatus !== undefined) {
      fields.push('sync_status = ?');
      values.push(updates.syncStatus);
    }
    // `!== undefined`, not a truthiness test: null is the value that clears a refusal once
    // the server has accepted the memory, or once the person has chosen an audience again.
    // Written here rather than by whoever holds the state in memory, because the card reads
    // the stored row -- the same gap that left date_precision stored and never read back.
    if (updates.shareState !== undefined) {
      fields.push('share_state = ?');
      values.push(updates.shareState);
    }
    if (updates.serverUpdatedAt !== undefined) {
      fields.push('server_updated_at = ?');
      values.push(updates.serverUpdatedAt);
    }
    // 053 T024: `!== undefined`, not a truthiness test, as with shareState above -- null is a
    // real value here (an entry that turns out to carry no narrator), not "nothing to write".
    if (updates.narratorName !== undefined) {
      fields.push('narrator_name = ?');
      values.push(updates.narratorName);
    }
    // 058 T002: `!== undefined`, so null clears the list; absent leaves it untouched.
    if (updates.sharedWith !== undefined) {
      fields.push('shared_with = ?');
      values.push(Array.isArray(updates.sharedWith) ? JSON.stringify(updates.sharedWith) : null);
    }
    // 065: `!== undefined`, so null clears the pending kind; absent leaves it untouched.
    if (updates.pendingAudienceKind !== undefined) {
      fields.push('pending_audience_kind = ?');
      values.push(updates.pendingAudienceKind || null);
    }
    if (updates.syncedAt !== undefined) {
      fields.push('synced_at = ?');
      values.push(updates.syncedAt);
    }
    if (updates.reactions !== undefined) {
      fields.push('reactions_likes = ?', 'reactions_liked_by = ?');
      values.push(updates.reactions.likes, JSON.stringify(updates.reactions.likedByUserIds || []));
    }
    if (updates.commentsCount !== undefined) {
      fields.push('comments_count = ?');
      values.push(updates.commentsCount);
    }

    if (touchUpdatedAt) {
      fields.push('updated_at = ?');
      values.push(now);
    }

    // Nothing recognised and no timestamp to stamp: there is no statement to run, and
    // `SET  WHERE local_id = ?` is not valid SQL.
    if (fields.length === 0) return;

    values.push(localId);

    await db.runAsync(
      `UPDATE journal_entries SET ${fields.join(', ')} WHERE local_id = ?`,
      values
    );
  }

  /**
   * Map a database row to an entry object
   *
   * Placed ahead of `getEntryByLocalId` below (its first caller), not down with
   * `_normalizeContentBlocks` where it reads most naturally -- a call site textually earlier
   * than the definition would otherwise be the first match for anything locating this method by
   * name (`journalEntryTimeOfDaySchema.test.js`). Order-free in JS either way: `this.` reaches a
   * sibling method regardless of where it is declared in the class body.
   */
  _mapEntryRow(row) {
    return {
      // 067 (FR-008, FR-009): the push path and every screen read the row back through here, so
      // a column that is written and never mapped here never reaches either -- this file's own
      // most repeated failure (see the locationSharing note below). Null, never undefined, for a
      // memory with no time picked.
      time: row.time_of_day ? timeOfDayFromWire(row.time_of_day) : null,
      localId: row.local_id,
      serverId: row.server_id,
      journalId: row.journal_id,
      userId: row.user_id,
      date: row.date,
      // How much of that date is real (FR-013c). Written since schema v5 and never read back,
      // so the serialiser's own fallback turned every "sometime in 1998" into 1 January --
      // see the locationSharing note below for why a read-back gap reaches the wire.
      datePrecision: row.date_precision,
      contentBlocks: this._normalizeContentBlocks(JSON.parse(row.content_blocks || '[]')),
      location: row.location_lat ? {
        lat: row.location_lat,
        lng: row.location_lng,
        name: row.location_name,
        // Only when present, so the shape is unchanged for entries without them (030 FR-012).
        ...(row.location_city && { city: row.location_city }),
        ...(row.location_region && { region: row.location_region }),
        ...(row.location_country && { country: row.location_country }),
        ...(row.location_country_code && { countryCode: row.location_country_code }),
        // 098 (FR-016, storage half): the push path and every screen read the row back through
        // here, so a column that is written and never mapped never reaches either -- the same
        // repeated failure every comment in this method warns about. Only when present, as with
        // the geography fields above, so an entry without one is unchanged.
        ...(row.location_captured_at && { capturedAt: row.location_captured_at }),
      } : null,
      visibility: row.visibility,
      // 048 R4: true only while a different audience the person picked has not reached the
      // server. The push reads the row back through here, so an unmapped column never gets sent.
      audienceChanged: row.audience_changed === 1,
      // The push path reads the row back through here rather than from the queued snapshot
      // (see SyncEngine._processSingleOperation), so a column that is written but not mapped
      // never reaches the wire at all. The compose screen also pre-fills the picker from this.
      locationSharing: row.location_sharing,
      reactions: {
        likes: row.reactions_likes,
        likedByUserIds: JSON.parse(row.reactions_liked_by || '[]'),
      },
      commentsCount: row.comments_count,
      syncStatus: row.sync_status,
      // The two columns schema v8 added, under the camelCase names the app uses for every
      // other column (`serverId`, `syncStatus`). Mapped as well as written: a column that is
      // stored and never read back is this file's most repeated failure -- date_precision
      // was, so every "sometime in 1998" came back out as 1 January, and the push path reads
      // rows back through here, so an unmapped column never reaches the wire either.
      //
      // `shareState` is what the memory's card shows instead of an audience label while the
      // server cannot apply the one that was chosen; `serverUpdatedAt` is the ordering
      // reference. Both are null when the row has nothing to say, never undefined.
      shareState: row.share_state ?? null,
      serverUpdatedAt: row.server_updated_at ?? null,
      // 053 T024: the narrator's name, read back for the same reason every column in this
      // method is -- a column that is written and never mapped never reaches a screen, which
      // is this file's most repeated failure. Null means no narrator, never undefined.
      narratorName: row.narrator_name ?? null,
      // 058 T002: read back for the same reason as every column here -- the push path reads the
      // row, so an unmapped list never reaches the server. Null when there is none.
      sharedWith: row.shared_with ? JSON.parse(row.shared_with) : null,
      // 065: read back for the same reason as every column here. Null when nothing is pending.
      pendingAudienceKind: row.pending_audience_kind ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      syncedAt: row.synced_at,
      deletedAt: row.deleted_at,
    };
  }

  /**
   * Get a journal entry by local ID
   * @param {string} localId - Local ID
   * @returns {Promise<object|null>} Entry or null
   */
  async getEntryByLocalId(localId) {
    const db = await this.getDb();
    const row = await db.getFirstAsync(
      'SELECT * FROM journal_entries WHERE local_id = ? AND deleted_at IS NULL',
      [localId]
    );
    return row ? this._mapEntryRow(row) : null;
  }

  /**
   * Get a journal entry by server ID
   * @param {string} serverId - Server ID
   * @returns {Promise<object|null>} Entry or null
   */
  async getEntryByServerId(serverId) {
    const db = await this.getDb();
    const row = await db.getFirstAsync(
      'SELECT * FROM journal_entries WHERE server_id = ? AND deleted_at IS NULL',
      [serverId]
    );
    return row ? this._mapEntryRow(row) : null;
  }

  /**
   * Get entries for a journal
   * @param {string} journalId - Journal ID
   * @param {object} options - Query options
   * @returns {Promise<Array>} List of entries
   */
  async getEntriesByJournalId(journalId, options = {}) {
    const db = await this.getDb();
    const { limit = 50, offset = 0, orderBy = 'date', order = 'DESC' } = options;

    const rows = await db.getAllAsync(
      `SELECT * FROM journal_entries 
       WHERE journal_id = ? AND deleted_at IS NULL 
       ORDER BY ${orderBy} ${order}, created_at ${order}
       LIMIT ? OFFSET ?`,
      [journalId, limit, offset]
    );

    return rows.map(row => this._mapEntryRow(row));
  }

  /**
   * Get entries by date
   * @param {string} date - Date in ISO format (YYYY-MM-DD)
   * @param {string} userId - User ID (optional filter)
   * @returns {Promise<Array>} List of entries
   */
  async getEntriesByDate(date, userId = null) {
    const db = await this.getDb();
    
    let query = 'SELECT * FROM journal_entries WHERE date = ? AND deleted_at IS NULL';
    const params = [date];
    
    if (userId) {
      query += ' AND user_id = ?';
      params.push(userId);
    }
    
    query += ' ORDER BY created_at DESC';
    
    const rows = await db.getAllAsync(query, params);
    return rows.map(row => this._mapEntryRow(row));
  }

  /**
   * Get all entries pending sync
   * @returns {Promise<Array>} List of entries needing sync
   */
  async getPendingSyncEntries() {
    const db = await this.getDb();
    const rows = await db.getAllAsync(
      `SELECT * FROM journal_entries 
       WHERE sync_status IN (?, ?) AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [SyncStatus.PENDING, SyncStatus.FAILED]
    );
    return rows.map(row => this._mapEntryRow(row));
  }

  /**
   * Soft delete an entry
   * @param {string} localId - Local ID of the entry
   */
  async deleteEntry(localId) {
    const db = await this.getDb();
    await db.runAsync(
      'UPDATE journal_entries SET deleted_at = ?, sync_status = ? WHERE local_id = ?',
      [Date.now(), SyncStatus.PENDING, localId]
    );
  }

  // ============================================================
  // Calendar Queries (016)
  //
  // The Journal's feed is paged -- `useJournal` asks for 20 and asks for 20 more at the end
  // of the list -- so it can answer "the newest twenty" and nothing else. The calendar has to
  // answer "which days of March hold memories" and "every memory of March", over everything
  // the phone holds (FR-010, SC-003), which is why these two read the database directly and
  // why no screen may answer either question by filtering `allEntries`.
  //
  // Both are local. There is no server call anywhere in feature 016: the phone already holds
  // every synced memory, and the only thing it lacked was a way to ask about all of them.
  //
  // Both have two implementations, and the web build is the reason. `src/database/index.web.js`
  // is a shim, not a database: its `getAllAsync` recognises `journal_id = ?` and `local_id = ?`
  // and ignores everything else -- a `BETWEEN`, a `substr(...)` comparison, a `GROUP BY`, an
  // `ORDER BY`, even `deleted_at IS NULL`. A range query sent there would come back as the
  // whole journal in the shim's own order, which is not a wrong-looking screen but a
  // plausible-looking wrong one. So on web the journal's rows are selected whole and the same
  // work is done in JS by `calendarModel`, which exists partly for this (research R2, F4).
  // `calendarModel.filterRange` is the written contract for the order and the precision
  // filter, and the SQL below follows it rather than the other way round.
  // ============================================================

  /**
   * One row per civil day and precision a journal's memories are dated to, and how many there
   * are of each -- the whole journal, never a page of it.
   *
   * These are the rows `calendarModel.buildIndex` turns into the counts behind the calendar's
   * faded days and a period's "4 memories", so they are returned in the shape it accepts
   * (`day`, `date_precision`, `count`) and are not interpreted here.
   *
   * The day is `substr(date, 1, 10)`, the leading `YYYY-MM-DD` of the stored date and nothing
   * more. A stored date may carry a full instant -- a server pull can leave one -- and reading
   * such a row as a moment in time would move it a day either way depending on where the
   * reader is standing (FR-011). This is the same answer `calendarModel.dayKeyOf` gives, which
   * is what keeps the two paths below from placing one memory on two different days.
   *
   * A precision is grouped as it is stored and is not defaulted here: `buildIndex` reads a
   * missing one as a day, as the rest of the app does, and a second opinion about that in two
   * places is a second thing to keep in step.
   *
   * `deleted_at IS NULL` as everywhere else in this file: a deleted memory counted in the
   * index is a calendar day that offers a memory and then shows none.
   *
   * **Every row returned names a usable day.** A row whose stored date is empty or malformed
   * (`'2026-3-5'`) is left out, on both paths. `buildIndex` would drop such a group anyway, so
   * no screen depended on this -- but `substr` would still have produced a group, and the two
   * paths then disagreed about the one thing nothing else checks: a caller that sums `count`
   * for a total ("how many memories this year") would have got one number on a phone and
   * another on the web build. Dropping it is the fail-closed answer `buildIndex` already
   * documents -- a memory whose date cannot be read is reachable from nowhere in the calendar,
   * rather than placed on a day of this file's choosing.
   */
  async getCalendarIndexRows(journalId) {
    if (Platform.OS === 'web') {
      return this._calendarIndexRowsOnWeb(journalId);
    }

    const db = await this.getDb();

    // Ordered by day and then precision so the rows come back the same way every time, and the
    // same way the web path below returns them -- the one thing that makes the two comparable.
    const rows = await db.getAllAsync(
      `SELECT substr(date, 1, 10) AS day, date_precision, COUNT(*) AS count
       FROM journal_entries
       WHERE journal_id = ? AND deleted_at IS NULL
       GROUP BY day, date_precision
       ORDER BY day ASC, date_precision ASC`,
      [journalId]
    );

    // `substr` takes the first ten characters of whatever is stored, which for a malformed date
    // is not a day. `dayKeyOf` is the one judge of that, and the web path drops the same rows.
    return rows.filter(row => dayKeyOf(row.day));
  }

  /**
   * The memories of a civil-date range, mapped exactly as the feed maps them.
   *
   * @param {string} journalId - The journal to read
   * @param {string} fromKey - First day of the range, inclusive, as `YYYY-MM-DD`
   * @param {string} toKey - Last day of the range, inclusive, as `YYYY-MM-DD`
   * @param {string[]|null} [precisions] - The precisions to keep; no list means every one
   * @param {string} [order] - `'DESC'` for newest first; anything else is calendar order
   * @returns {Promise<Array>} The entries, mapped by `_mapEntryRow`
   *
   * Mapped through `_mapEntryRow`, deliberately and not through
   * `JournalRepository.getByDateRange`, whose own `_mapRow` skips the content-block media
   * normalisation (finding F3). The calendar shows the Journal's own card unchanged, so it has
   * to be handed the entry the Journal's own feed would hand it, field for field.
   *
   * **Both ends are inclusive**, and the comparison is on the day the stored date names
   * (`substr(date, 1, 10)`), so a row holding a full ISO instant lands on the day its key names
   * in every time zone (FR-011, SC-004). The bounds themselves are read through
   * `calendarModel.dayKeyOf`, so a caller handing in an instant is answered about the same day
   * as a caller handing in a key, and a range that names no day at all is answered with
   * nothing rather than with a query built on undefined.
   *
   * **`precisions`** is the list of precisions to keep. No list means every precision, which is
   * how a whole day is asked for (FR-016: a day shows what is known to be that day). An empty
   * list means none -- the same as SQL's own `IN ()`, which matches nothing, and which SQLite
   * will not parse, so it is answered here instead of being sent.
   *
   * **`order`** is `'DESC'` for a single day, which keeps the Journal's own newest-first order
   * (FR-004), and anything else -- a month, a year -- for calendar order, oldest first and
   * oldest first within a day too (FR-005, FR-006). `'DESC'` reverses the created time as well
   * as the day, because `calendarModel.filterRange` does, and the two must not disagree.
   * `local_id` breaks a remaining tie so that two memories stored on the same day at the same
   * moment keep one order between reads rather than shuffling under the list.
   */
  async getEntriesInRange(journalId, fromKey, toKey, precisions = null, order = 'ASC') {
    // Read as `filterRange` reads them, so an instant or a malformed bound means the same thing
    // on both paths rather than reaching SQLite as a parameter nobody checked.
    const from = dayKeyOf(fromKey);
    const to = dayKeyOf(toKey);
    if (!from || !to) return [];

    // Asked for no precision at all: there is nothing to look for. Answered rather than sent,
    // because `date_precision IN ()` is a syntax error in SQLite, not an empty result.
    if (Array.isArray(precisions) && precisions.length === 0) return [];

    if (Platform.OS === 'web') {
      return this._entriesInRangeOnWeb(journalId, from, to, precisions, order);
    }

    const db = await this.getDb();
    const direction = this._rangeDirection(order);

    const params = [journalId, from, to];
    let precisionClause = '';
    if (Array.isArray(precisions)) {
      precisionClause = ` AND date_precision IN (${precisions.map(() => '?').join(', ')})`;
      params.push(...precisions);
    }

    const rows = await db.getAllAsync(
      `SELECT * FROM journal_entries
       WHERE journal_id = ? AND deleted_at IS NULL
         AND substr(date, 1, 10) BETWEEN ? AND ?${precisionClause}
       ORDER BY substr(date, 1, 10) ${direction}, created_at ${direction}, local_id ASC`,
      params
    );

    return rows.map(row => this._mapEntryRow(row));
  }

  /**
   * Which way round a range is ordered, as one of the two words SQL understands.
   *
   * The reading of `order` itself is `calendarModel.isDescending` and is asked rather than
   * repeated: the web path answers the same question through `filterRange`, which asks the
   * same function, so the rule cannot be changed on one path alone. All this adds is the
   * spelling -- and the narrowing, which matters, because the direction is interpolated into
   * the SQL rather than bound (as `getEntriesByJournalId` does with its own order) and so may
   * never be a caller's string.
   */
  _rangeDirection(order) {
    return isDescending(order) ? 'DESC' : 'ASC';
  }

  /**
   * A journal's rows, whole, for the web build to work over in JS.
   *
   * The select is cut down to the one predicate the web shim understands (`journal_id = ?`,
   * and that parameter must be the first one it is given). `deleted_at IS NULL` is still here
   * because it is right on any real engine and because this file's every entry query has it --
   * the shim used to ignore it, so the rows are filtered again in JS. Since 076's review the shim
   * honours it (src/database/webSql.js); the second filter is kept as a guard.
   */
  async _allJournalRowsOnWeb(journalId) {
    const db = await this.getDb();

    const rows = await db.getAllAsync(
      'SELECT * FROM journal_entries WHERE journal_id = ? AND deleted_at IS NULL',
      [journalId]
    );

    return rows.filter(row => row && row.deleted_at == null);
  }

  /**
   * `getCalendarIndexRows` for the web build: the same grouping and the same order, counted in
   * JS because the shim ignores a `GROUP BY` entirely.
   *
   * The day comes from `calendarModel.dayKeyOf` of the stored date -- the same leading
   * `YYYY-MM-DD` the SQL takes with `substr`. The date *string* is passed rather than the whole
   * row on purpose: handed an entry, `dayKeyOf` falls back to the day it was created, and SQL
   * has no such fallback, so taking it here would make the two paths disagree about a row whose
   * date is empty. A row that names no day is left out, exactly as the SQL's own `''` group is
   * left out by `buildIndex`.
   */
  async _calendarIndexRowsOnWeb(journalId) {
    const rows = await this._allJournalRowsOnWeb(journalId);

    const counts = new Map();
    rows.forEach((row) => {
      const day = dayKeyOf(row.date);
      if (!day) return;

      // Not defaulted, as in the SQL: `buildIndex` is the one place that reads a missing
      // precision as a day.
      const precision = row.date_precision;
      const key = `${day} ${precision}`;

      const seen = counts.get(key);
      if (seen) {
        seen.count += 1;
        return;
      }
      counts.set(key, { day, date_precision: precision, count: 1 });
    });

    return [...counts.values()].sort((a, b) => {
      if (a.day !== b.day) return a.day < b.day ? -1 : 1;
      if (a.date_precision === b.date_precision) return 0;
      return a.date_precision < b.date_precision ? -1 : 1;
    });
  }

  /**
   * `getEntriesInRange` for the web build: the same range, the same precisions and the same
   * order, done by `calendarModel.filterRange` because the shim honours none of them.
   *
   * The rows are sorted by `local_id` before they are mapped, because `filterRange` settles a
   * memory that cannot otherwise be told apart by the order it was handed in -- and the order
   * the shim hands them in is its own. The SQL path breaks the same tie with `local_id ASC`,
   * so the two paths agree even there.
   *
   * The whole journal is mapped and then filtered, rather than filtered and then mapped, which
   * is more work than the SQL path does for the same answer. That is the deliberate price of
   * one answer: deciding what is in range here as well as in `filterRange` would be two
   * filters to keep in step, and the one that drifted would be the one only the web build runs.
   */
  async _entriesInRangeOnWeb(journalId, fromKey, toKey, precisions, order) {
    const rows = await this._allJournalRowsOnWeb(journalId);

    const entries = [...rows]
      .sort((a, b) => {
        if (a.local_id === b.local_id) return 0;
        return a.local_id < b.local_id ? -1 : 1;
      })
      .map(row => this._mapEntryRow(row));

    return filterRange(entries, fromKey, toKey, precisions, order);
  }

  /**
   * Normalize media fields inside content blocks so the UI has a consistent
   * shape regardless of origin. Locally-created media use { localPath, serverUrl,
   * thumbnailUri }; server-pulled media (from /journals/changes) arrive as
   * { url, thumbnailUrl }. The rendering components read `localPath || serverUrl`
   * for the source and `thumbnailUri`/`thumbnailUrl` for previews, so mirror the
   * remote fields onto those keys here.
   */
  _normalizeContentBlocks(blocks) {
    if (!Array.isArray(blocks)) return [];
    return blocks.map((block) => {
      if (!block || !Array.isArray(block.media)) return block;
      const media = block.media.map((m) => {
        if (!m || typeof m !== 'object') return m;
        const serverUrl = m.serverUrl || m.url || null;
        // An item with a media id never previews its original (007 FR-023): no thumbnail means
        // none yet, so the tile shows "Preparing photo…" and watches for the grid copy. Only an
        // id-less legacy item, which has no copies to wait for, keeps the old fallback.
        const hasMediaId = !!(m.id || m.mediaId);
        const thumbnail = m.thumbnailUri || m.thumbnailUrl || m.localPath || (hasMediaId ? null : serverUrl);
        // The full-size copy (007 R10). Mirrored both ways but never defaulted to the original
        // or the thumbnail: absent means "not generated yet", and the UI shows a placeholder.
        const display = m.displayUrl || m.displayUri || null;
        return {
          ...m,
          displayUrl: display,
          displayUri: display,
          serverUrl,
          url: m.url || serverUrl,
          thumbnailUrl: m.thumbnailUrl || thumbnail,
          thumbnailUri: thumbnail,
        };
      });
      return { ...block, media };
    });
  }

  // ============================================================
  // Media Queue Operations
  // ============================================================

  /**
   * Add media to upload queue
   * @param {object} media - Media data
   */
  async queueMedia(media) {
    const db = await this.getDb();
    
    await db.runAsync(
      // OR IGNORE so re-queueing the same media is a no-op rather than a constraint
      // error. The backfill below re-walks every entry on each sync, and without this the
      // first already-queued item would throw and abandon the rest of the scan.
      `INSERT OR IGNORE INTO media_queue (
        local_id, entry_local_id, file_path, media_type, file_size,
        width, height, duration, thumbnail_path, upload_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        media.localId,
        media.entryLocalId,
        media.filePath,
        media.mediaType,
        media.fileSize,
        media.width || null,
        media.height || null,
        media.duration || null,
        media.thumbnailPath || null,
        UploadStatus.PENDING,
        Date.now(),
      ]
    );
  }

  /**
   * Get pending media uploads
   * @returns {Promise<Array>} List of media needing upload
   */
  async getPendingMediaUploads() {
    const db = await this.getDb();
    const rows = await db.getAllAsync(
      `SELECT * FROM media_queue 
       WHERE upload_status IN (?, ?)
       ORDER BY created_at ASC`,
      [UploadStatus.PENDING, UploadStatus.FAILED]
    );
    return rows.map(row => this._mapMediaRow(row));
  }

  /**
   * Update media upload status
   * @param {string} localId - Local ID of the media
   * @param {object} updates - Status updates
   */
  async updateMediaStatus(localId, updates) {
    const db = await this.getDb();
    
    const fields = [];
    const values = [];

    if (updates.uploadStatus !== undefined) {
      fields.push('upload_status = ?');
      values.push(updates.uploadStatus);
    }
    if (updates.serverUrl !== undefined) {
      fields.push('server_url = ?');
      values.push(updates.serverUrl);
    }
    if (updates.thumbnailServerUrl !== undefined) {
      fields.push('thumbnail_server_url = ?');
      values.push(updates.thumbnailServerUrl);
    }
    if (updates.displayServerUrl !== undefined) {
      fields.push('display_server_url = ?');
      values.push(updates.displayServerUrl);
    }
    if (updates.retryCount !== undefined) {
      fields.push('retry_count = ?');
      values.push(updates.retryCount);
    }
    if (updates.errorMessage !== undefined) {
      fields.push('error_message = ?');
      values.push(updates.errorMessage);
    }

    if (fields.length === 0) return;

    values.push(localId);

    await db.runAsync(
      `UPDATE media_queue SET ${fields.join(', ')} WHERE local_id = ?`,
      values
    );
  }

  /**
   * Get media for an entry
   * @param {string} entryLocalId - Entry local ID
   * @returns {Promise<Array>} List of media
   */
  async getMediaForEntry(entryLocalId) {
    const db = await this.getDb();
    const rows = await db.getAllAsync(
      'SELECT * FROM media_queue WHERE entry_local_id = ?',
      [entryLocalId]
    );
    return rows.map(row => this._mapMediaRow(row));
  }

  /**
   * Map a database row to a media object
   */
  _mapMediaRow(row) {
    return {
      localId: row.local_id,
      entryLocalId: row.entry_local_id,
      filePath: row.file_path,
      mediaType: row.media_type,
      fileSize: row.file_size,
      width: row.width,
      height: row.height,
      duration: row.duration,
      serverUrl: row.server_url,
      thumbnailPath: row.thumbnail_path,
      thumbnailServerUrl: row.thumbnail_server_url,
      displayServerUrl: row.display_server_url,
      uploadStatus: row.upload_status,
      retryCount: row.retry_count,
      errorMessage: row.error_message,
      createdAt: row.created_at,
    };
  }

  // ============================================================
  // Sync Metadata Operations
  // ============================================================

  /**
   * Get sync metadata value
   * @param {string} key - Metadata key
   * @returns {Promise<string|null>} Value or null
   */
  async getSyncMetadata(key) {
    const db = await this.getDb();
    const row = await db.getFirstAsync(
      'SELECT value FROM sync_metadata WHERE key = ?',
      [key]
    );
    return row?.value || null;
  }

  /**
   * Set sync metadata value
   * @param {string} key - Metadata key
   * @param {string} value - Value to store
   */
  async setSyncMetadata(key, value) {
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO sync_metadata (key, value, updated_at) VALUES (?, ?, ?)',
      [key, value, Date.now()]
    );
  }

  // ============================================================
  // Sync Queue Operations
  // ============================================================

  /**
   * Add operation to sync queue
   * @param {object} operation - Operation data
   */
  async queueSyncOperation(operation) {
    const db = await this.getDb();
    
    await db.runAsync(
      `INSERT INTO sync_queue (
        operation_type, entity_type, entity_local_id, payload, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        operation.operationType,
        operation.entityType,
        operation.entityLocalId,
        JSON.stringify(operation.payload),
        'pending',
        Date.now(),
      ]
    );
  }

  /**
   * Get pending sync operations
   * @returns {Promise<Array>} List of pending operations
   */
  async getPendingSyncOperations() {
    const db = await this.getDb();
    const rows = await db.getAllAsync(
      `SELECT * FROM sync_queue 
       WHERE status = 'pending' 
       ORDER BY created_at ASC`
    );
    return rows.map(row => ({
      id: row.id,
      operationType: row.operation_type,
      entityType: row.entity_type,
      entityLocalId: row.entity_local_id,
      payload: JSON.parse(row.payload || '{}'),
      status: row.status,
      retryCount: row.retry_count,
      lastError: row.last_error,
      createdAt: row.created_at,
      lastAttemptAt: row.last_attempt_at,
    }));
  }

  /**
   * Update sync operation status
   * @param {number} id - Operation ID
   * @param {object} updates - Status updates
   */
  async updateSyncOperation(id, updates) {
    const db = await this.getDb();
    
    const fields = [];
    const values = [];

    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
    }
    if (updates.retryCount !== undefined) {
      fields.push('retry_count = ?');
      values.push(updates.retryCount);
    }
    if (updates.lastError !== undefined) {
      fields.push('last_error = ?');
      values.push(updates.lastError);
    }
    if (updates.lastAttemptAt !== undefined) {
      fields.push('last_attempt_at = ?');
      values.push(updates.lastAttemptAt);
    }

    if (fields.length === 0) return;

    values.push(id);

    await db.runAsync(
      `UPDATE sync_queue SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
  }

  /**
   * Remove completed sync operation
   * @param {number} id - Operation ID
   */
  async removeSyncOperation(id) {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM sync_queue WHERE id = ?', [id]);
  }

  // ============================================================
  // Cached Users Operations
  // ============================================================

  /**
   * Cache user data for offline access
   * @param {object} user - User data
   */
  async cacheUser(user) {
    const db = await this.getDb();
    
    await db.runAsync(
      `INSERT OR REPLACE INTO cached_users (
        user_id, name, handle, email, avatar_url, avatar_local_path,
        relationship, location_lat, location_lng, location_name,
        location_updated_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.userId,
        user.name,
        user.handle,
        user.email,
        user.avatarUrl,
        user.avatarLocalPath,
        user.relationship,
        user.location?.lat,
        user.location?.lng,
        user.location?.name,
        user.location?.updatedAt,
        Date.now(),
      ]
    );
  }

  /**
   * Get cached user
   * @param {string} userId - User ID
   * @returns {Promise<object|null>} User or null
   */
  async getCachedUser(userId) {
    const db = await this.getDb();
    const row = await db.getFirstAsync(
      'SELECT * FROM cached_users WHERE user_id = ?',
      [userId]
    );
    
    if (!row) return null;
    
    return {
      userId: row.user_id,
      name: row.name,
      handle: row.handle,
      email: row.email,
      avatarUrl: row.avatar_url,
      avatarLocalPath: row.avatar_local_path,
      relationship: row.relationship,
      location: row.location_lat ? {
        lat: row.location_lat,
        lng: row.location_lng,
        name: row.location_name,
        updatedAt: row.location_updated_at,
      } : null,
      updatedAt: row.updated_at,
    };
  }

  /**
   * Get all cached users by relationship
   * @param {string} relationship - Relationship type (family, friend, etc.)
   * @returns {Promise<Array>} List of users
   */
  async getCachedUsersByRelationship(relationship) {
    const db = await this.getDb();
    const rows = await db.getAllAsync(
      'SELECT * FROM cached_users WHERE relationship = ?',
      [relationship]
    );
    
    return rows.map(row => ({
      userId: row.user_id,
      name: row.name,
      handle: row.handle,
      avatarUrl: row.avatar_url,
      avatarLocalPath: row.avatar_local_path,
      relationship: row.relationship,
      location: row.location_lat ? {
        lat: row.location_lat,
        lng: row.location_lng,
        name: row.location_name,
        updatedAt: row.location_updated_at,
      } : null,
    }));
  }

  // ============================================================
  // Utility Methods
  // ============================================================

  /**
   * Get database statistics
   */
  async getStats() {
    return getDatabaseStats();
  }

  /**
   * Execute raw SQL (for advanced queries)
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   */
  async executeRaw(sql, params = []) {
    const db = await this.getDb();
    return db.getAllAsync(sql, params);
  }

  // ============================================================
  // SyncEngine Adapter Methods
  // (Maps SyncEngine's expected interface to existing methods)
  // ============================================================

  /**
   * Get all media in the upload queue (for SyncEngine)
   * @returns {Promise<Array>} Media queue items with SyncEngine-expected field names
   */
  async getMediaQueue() {
    const db = await this.getDb();
    const rows = await db.getAllAsync(
      `SELECT * FROM media_queue ORDER BY created_at ASC`
    );
    
    // Map to SyncEngine's expected format
    return rows.map(row => ({
      id: row.local_id,
      local_uri: row.file_path,
      media_type: row.media_type,
      entry_id: row.entry_local_id,
      filename: row.file_path?.split('/').pop() || 'unknown',
      status: row.upload_status,
      server_url: row.server_url,
      error: row.error_message,
    }));
  }

  /**
   * Update media queue item (for SyncEngine)
   * @param {string} id - Local ID of the media
   * @param {object} updates - Updates with SyncEngine field names
   */
  async updateMediaQueueItem(id, updates) {
    const db = await this.getDb();
    
    const fields = [];
    const values = [];

    if (updates.status !== undefined) {
      fields.push('upload_status = ?');
      values.push(updates.status);
    }
    if (updates.server_url !== undefined) {
      fields.push('server_url = ?');
      values.push(updates.server_url);
    }
    // Note: server_id not in schema, storing in server_url is sufficient
    if (updates.error !== undefined) {
      fields.push('error_message = ?');
      values.push(updates.error);
    }

    if (fields.length === 0) return;

    values.push(id);
    await db.runAsync(
      `UPDATE media_queue SET ${fields.join(', ')} WHERE local_id = ?`,
      values
    );
  }
}

// Export singleton instance
export const DatabaseService = new DatabaseServiceClass();
export default DatabaseService;
