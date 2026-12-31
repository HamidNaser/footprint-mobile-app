/**
 * Journal API
 * 
 * API client for journal entry operations.
 * Handles CRUD operations and sync with the backend.
 */

import { ApiClient } from './ApiClient';
import { toDateKey } from '../utils/journalDate';
import { wholeSeconds } from '../utils/wholeSeconds';
import { timeOfDayToWire } from '../utils/timeOfDay';
import {
  API_CONFIG,
  JOURNAL_ENDPOINTS,
  buildUrl,
  buildUrlWithQuery,
} from '../config/api.config';

// The same words as JournalRepository's CUSTOM_VISIBILITY / EntryVisibility.PRIVATE, spelled
// here rather than imported: the API layer importing the repository would pull SQLite and the
// sync queue into every caller of this module.
const CUSTOM_VISIBILITY = 'custom';
const PRIVATE_VISIBILITY = 'private';

/**
 * `{ reported: {...} }` carrying the device's own city / region / country / countryCode for
 * a position, or `{}` when it gave none. Only the present ones, values exactly as stored --
 * the Hub keeps them as sent (030 FR-013), so nothing here trims or recases them.
 */
function reportedFrom(location) {
  const reported = {};
  for (const key of ['city', 'region', 'country', 'countryCode']) {
    const value = location?.[key];
    if (value != null && value !== '') reported[key] = value;
  }
  return Object.keys(reported).length > 0 ? { reported } : {};
}

/**
 * Journal API response types
 */
export const JournalApiResponseType = {
  SUCCESS: 'success',
  CREATED: 'created',
  UPDATED: 'updated',
  DELETED: 'deleted',
  CONFLICT: 'conflict',
  NOT_FOUND: 'not_found',
  ERROR: 'error',
};

/**
 * Journal API class
 */
class JournalApiClass {
  constructor() {
    this.baseUrl = API_CONFIG.HUB_BASE_URL;
  }

  // ============================================================
  // Journal Operations (parent container for entries)
  // ============================================================

  /**
   * Get list of user's journals
   * @param {object} params - Query parameters { page, limit, sortBy }
   */
  async listJournals(params = {}) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.LIST_JOURNALS);
    const urlWithQuery = buildUrlWithQuery(url, params);
    
    return ApiClient.get(urlWithQuery);
  }

  /**
   * Get a specific journal by ID
   * @param {string} journalId - Journal ID
   */
  async getJournal(journalId) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.GET_JOURNAL, { id: journalId });
    return ApiClient.get(url);
  }

  /**
   * Create a new journal
   * @param {object} data - Journal data { name, description, isPrivate }
   */
  async createJournal(data) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.CREATE_JOURNAL);
    return ApiClient.post(url, data);
  }

  /**
   * Update a journal
   * @param {string} journalId - Journal ID
   * @param {object} data - Updated journal data
   */
  async updateJournal(journalId, data) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.UPDATE_JOURNAL, { id: journalId });
    // PATCH, not PUT: the server declares [HttpPatch("{journalId}")]. A PUT is rejected by
    // routing with 405 before any controller code runs, which is why nothing appears in
    // the server logs when this fails.
    return ApiClient.patch(url, data);
  }

  /**
   * Delete a journal
   * @param {string} journalId - Journal ID
   */
  async deleteJournal(journalId) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.DELETE_JOURNAL, { id: journalId });
    return ApiClient.delete(url);
  }

  // ============================================================
  // Entry Operations
  // ============================================================

  /**
   * Get entries for a journal with pagination
   * @param {string} journalId - Journal ID
   * @param {object} params - Query parameters
   */
  async listEntries(journalId, params = {}) {
    const {
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      startDate,
      endDate,
      visibility,
    } = params;

    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.LIST_ENTRIES, { journalId });
    const urlWithQuery = buildUrlWithQuery(url, {
      page,
      limit,
      sortBy,
      sortOrder,
      startDate,
      endDate,
      visibility,
    });

    return ApiClient.get(urlWithQuery);
  }

  /**
   * 071: the audience the server stores for a sent memory: `{visibility, sharedWith}`, with
   * `sharedWith` null when the memory has no stored list (a word memory). A failure throws.
   * @param {string} serverId - Entry server ID
   */
  async readAudience(serverId) {
    const entry = await this.getEntry(serverId);
    return {
      visibility: entry?.visibility,
      sharedWith: Array.isArray(entry?.sharedWith) ? entry.sharedWith : null,
    };
  }

  /**
   * Get a single entry by ID
   * @param {string} entryId - Entry ID
   */
  async getEntry(entryId) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.GET_ENTRY, { id: entryId });
    return ApiClient.get(url);
  }

  /**
   * Format local entry for API
   * @param {object} entry - Local entry object
   *
   * No longer sends the audience: every caller must spread `_createAudienceOf` / `_updateAudienceOf`.
   *
   * Placed ahead of `createEntry` below (its first caller), not with the other helpers at the
   * bottom of the file -- a call site textually earlier than the definition would otherwise be
   * the first match for anything locating this method by name. Order-free in JS either way.
   */
  _formatEntryForApi(entry) {
    // 067 (FR-010, FR-012; research R1): a separate flag, never a location of null, which the
    // wire already treats as "unchanged" (absent) rather than "removed". Wins over `location`
    // when both are sent on the same entry (contracts/api.md) -- resolved here, the one place
    // this phone can remove the ambiguity for good, so `location` below is left off the wire
    // entirely rather than sent alongside a flag the server would not apply it under.
    const clearingLocation = entry.clearLocation === true;

    // Build the nested location the Hub expects ({ lat, lng, name }), from either
    // an already-nested entry.location or legacy flat latitude/longitude fields.
    const lat = entry.location?.lat ?? entry.latitude;
    const lng = entry.location?.lng ?? entry.longitude;
    const location =
      !clearingLocation && lat != null && lng != null
        ? {
            lat,
            lng,
            name: entry.location?.name || entry.location_name || entry.locationName,
            // 098 FR-016: the instant the GPS fix was taken (ISO 8601 UTC), passed through
            // exactly as given -- this layer never derives or guesses one. Undefined when the
            // entry's own location carries none (an older local row, or a place set some other
            // way), which `JSON.stringify` on the way out drops, matching every other optional
            // field here.
            capturedAt: entry.location?.capturedAt,
            ...reportedFrom(entry.location),
          }
        : undefined;

    return {
      // 060/067: the memory's own time of day, "HH:mm". Sent only for a memory that actually has
      // one -- a falsy `entry.time` means "never set", not a guessed "00:00". `entry.time`, the
      // shape every local path (DatabaseService, the repository) produces, never `entry.timeOfDay`.
      ...(entry.time ? { timeOfDay: timeOfDayToWire(entry.time) } : {}),
      // The correlation id, under the name the server binds. CreateSyncEntry.ClientId and
      // UpdateSyncEntry.ClientId carry no JsonPropertyName, so the Hub's camelCase policy
      // binds them from `clientId` and from nothing else. Sent as `localId` it arrived as
      // null, which skipped the server's idempotency guard and left the reply unmatchable
      // -- so every retried batch sync made another copy of the same memory.
      //
      // The local SQLite column stays `local_id`: this is a wire name only.
      clientId: entry.local_id || entry.localId,
      journalId: entry.journal_id || entry.journalId,
      // The calendar day the memory happened. This was missing, so the server saw
      // no date and defaulted it to year 1 -- invisible on the device that wrote
      // the entry, because the local row keeps its own date, and only wrong
      // everywhere else. Sent as YYYY-MM-DD; see src/utils/journalDate.js for why
      // it must not become an instant on the way.
      date: toDateKey(entry.date || entry.created_at || entry.createdAt),
      // How much of that date is real (FR-013c). Read as snake_case out of SQLite and
      // camelCase off the API, so both spellings are accepted — missing either half loses the
      // precision on one path only, which is the kind of gap that surfaces months later.
      datePrecision: entry.date_precision || entry.datePrecision || 'day',
      title: entry.title,
      // The server's durations are int? seconds; a measured 4.37 is refused with a 400.
      // Rounded here, on the wire only -- local storage keeps the precise value.
      contentBlocks: this._withoutServerVerdicts(
        this._roundDurations(
          this._withReportedLocations(
            this._parseContentBlocks(entry.content_blocks || entry.contentBlocks)
          )
        )
      ),
      // `visibility` (and a hand-picked list) are NOT set here: who may see the memory is
      // decided by `_createAudienceOf` / `_updateAudienceOf` (058 contracts/phone.md *Sending*),
      // because a create and an update send it differently.
      mood: entry.mood,
      weather: entry.weather,
      location,
      locationSharing: entry.locationSharing || entry.location_sharing || undefined,
      tags: this._parseTags(entry.tags),
      createdAt: entry.created_at || entry.createdAt,
      updatedAt: entry.updated_at || entry.updatedAt,
      // 067 (FR-010, FR-012; research R1): `true` removes the place. Never sent as `false`, so
      // an edit that never asked to clear leaves the flag off the wire entirely -- exactly what
      // "not sent" already means for every other field here.
      ...(clearingLocation ? { clearLocation: true } : {}),
      // 053 T015 (contracts/api.md): the memory request this entry answers. Optional and added
      // last -- every existing caller sends none. (053's hand-picked list is now sent as
      // `audience` by `_createAudienceOf`, 058.)
      ...(entry.answersRequestId ? { answersRequestId: entry.answersRequestId } : {}),
    };
  }

  /**
   * Create a new journal entry
   * @param {object} entry - Entry data
   */
  async createEntry(entry) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.CREATE_ENTRY);
    
    // Format entry for API
    const payload = {
      ...this._formatEntryForApi(entry),
      ...this._createAudienceOf(entry),
    };
    
    const response = await ApiClient.post(url, payload);
    return {
      type: JournalApiResponseType.CREATED,
      data: response,
      serverId: response.id,
    };
  }

  /**
   * Update an existing entry
   * @param {string} entryId - Entry server ID
   * @param {object} entry - Updated entry data
   * @param {number} lastModifiedAt - Client's last known modification time
   * @param {{audienceOnly?: boolean}} options - `audienceOnly` (071): send ONLY who may see the
   *   memory, with `audienceChanged: true` -- no content blocks, no other content field. The
   *   answer is returned as-is (`data.resolvedAudience` names the people the server chose). An
   *   audience that cannot be sent whole (`custom` with no list) throws rather than sending
   *   nothing or a partial one (fails closed).
   */
  async updateEntry(entryId, entry, lastModifiedAt = null, { audienceOnly = false } = {}) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.UPDATE_ENTRY, { id: entryId });

    if (audienceOnly) {
      const audiencePayload = this._updateAudienceOf({ ...entry, audienceChanged: true });
      if (!audiencePayload.audience && !audiencePayload.visibility) {
        throw new Error('The audience could not be determined, so nothing was sent.');
      }
      const data = await ApiClient.patch(url, { ...audiencePayload, audienceChanged: true });
      return { type: JournalApiResponseType.UPDATED, data };
    }

    const payload = {
      ...this._formatEntryForApi(entry),
      ...this._baseUpdatedAtOf(entry),
      ...this._updateAudienceOf(entry),
    };
    
    // Add version info for conflict detection
    if (lastModifiedAt) {
      payload.lastModifiedAt = lastModifiedAt;
    }

    try {
      // PATCH, not PUT: the server declares [HttpPatch("entries/{entryId}")]. Sending PUT
      // returns 405 from routing, before the controller is reached -- so the failure left
      // no trace in the server logs at all, and every edit to an existing entry failed
      // silently while its media uploaded perfectly well.
      const response = await ApiClient.patch(url, payload);
      return {
        type: JournalApiResponseType.UPDATED,
        data: response,
      };
    } catch (error) {
      // Handle conflict (409)
      if (error.status === 409) {
        return {
          type: JournalApiResponseType.CONFLICT,
          data: error.data,
          serverVersion: error.data?.serverVersion,
        };
      }
      throw error;
    }
  }

  /**
   * Delete an entry
   * @param {string} entryId - Entry server ID
   */
  async deleteEntry(entryId) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.DELETE_ENTRY, { id: entryId });
    
    try {
      await ApiClient.delete(url);
      return {
        type: JournalApiResponseType.DELETED,
      };
    } catch (error) {
      // 404 is ok - entry already deleted
      if (error.status === 404) {
        return {
          type: JournalApiResponseType.DELETED,
        };
      }
      throw error;
    }
  }

  // ============================================================
  // Location guess operations (098 T026, FR-008/FR-009, contracts/phone-contract.md)
  // ============================================================

  /**
   * Confirm the server's own location guess as the entry's real place.
   * `POST /journals/entries/{id}/location-guess/confirm`.
   *
   * Modeled on `deleteEntry`'s own simplest-pattern idiom: a 404 means the guess is already
   * gone -- expired, confirmed from another device, or dismissed -- and the contract calls that
   * out explicitly ("404 when no guess exists any more"), so it is treated as a no-op success
   * rather than an error the caller has to special-case. Any other failure (403: not the
   * author) is rethrown.
   * @param {string} entryId - Entry server ID
   */
  async confirmLocationGuess(entryId) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.CONFIRM_LOCATION_GUESS, { id: entryId });

    try {
      const response = await ApiClient.post(url);
      return {
        type: JournalApiResponseType.UPDATED,
        data: response,
      };
    } catch (error) {
      // 404 is ok -- the guess is already gone, which is exactly what confirming it wanted.
      if (error.status === 404) {
        return {
          type: JournalApiResponseType.UPDATED,
        };
      }
      throw error;
    }
  }

  /**
   * Remove the server's own location guess for good -- the entry goes back to having no place,
   * and the contract's "permanent no-guess mark" means a later read never offers one again.
   * `DELETE /journals/entries/{id}/location-guess`.
   *
   * Same no-op-on-404 idiom as `deleteEntry`/`confirmLocationGuess` above: the contract's own
   * "Repeating it is allowed and changes nothing" covers a second 204 in practice, and a 404
   * (should a server ever answer a repeat that way) is treated the same, never as an error.
   * @param {string} entryId - Entry server ID
   */
  async removeLocationGuess(entryId) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.REMOVE_LOCATION_GUESS, { id: entryId });

    try {
      await ApiClient.delete(url);
      return {
        type: JournalApiResponseType.DELETED,
      };
    } catch (error) {
      if (error.status === 404) {
        return {
          type: JournalApiResponseType.DELETED,
        };
      }
      throw error;
    }
  }

  // ============================================================
  // Sync Operations
  // ============================================================

  /**
   * Get changes since last sync
   * @param {string} lastSyncTimestamp - ISO timestamp of last sync
   * @param {string} journalId - Optional journal ID to filter
   */
  async getChanges(lastSyncTimestamp, journalId = null) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.GET_CHANGES);
    const urlWithQuery = buildUrlWithQuery(url, {
      since: lastSyncTimestamp,
      journalId,
    });

    const response = await ApiClient.get(urlWithQuery);
    
    return {
      entries: response.entries || [],
      deletedIds: response.deletedIds || [],
      serverTimestamp: response.serverTimestamp,
      hasMore: response.hasMore || false,
    };
  }

  /**
   * Batch sync multiple entries
   * @param {object} syncPayload - { creates, updates, deletes }
   */
  async batchSync(syncPayload) {
    const url = buildUrl(this.baseUrl, JOURNAL_ENDPOINTS.BATCH_SYNC);

    const payload = {
      creates: (syncPayload.creates || []).map(e => ({
        ...this._formatEntryForApi(e),
        ...this._createAudienceOf(e),
      })),
      updates: (syncPayload.updates || []).map(e => ({
        ...this._formatEntryForApi(e.entry),
        ...this._baseUpdatedAtOf(e.entry),
        ...this._updateAudienceOf(e.entry),
        serverId: e.serverId,
        lastModifiedAt: e.lastModifiedAt,
      })),
      deletes: syncPayload.deletes || [],
      clientTimestamp: new Date().toISOString(),
    };

    const response = await ApiClient.post(url, payload);

    return {
      // BatchSyncResponse. `created` and `updated` are both lists of SyncResultItem --
      // { clientId, serverId, serverTimestamp } -- and only `deleted` is a list of bare
      // server ids. Treating `updated` as strings was a second, separate break.
      created: response.created || [],      // Array of { clientId, serverId, serverTimestamp }
      updated: response.updated || [],      // Array of { clientId, serverId, serverTimestamp }
      deleted: response.deleted || [],      // Array of serverId (strings)
      conflicts: response.conflicts || [],  // Array of conflict details
      // The memories the server saved but could not work out an audience for -- an array of
      // UnresolvedAudienceItem, `{ clientId, reason }`, with `reason` one of exactly two
      // tokens: `source_unavailable` (send it again later) and `do_not_resend` (never).
      //
      // This was the one place a sharing failure appears on the wire, and it was dropped one
      // function below the engine that needed it: the return value was built field by field
      // and this field was not in the list, so an audience the server refused left the
      // operation pending and the phone re-sent it forever with nothing shown anywhere
      // (research R15, round-3 H3).
      //
      // Passed through word for word, because the engine branches on the token: anything
      // that reworded one here would send a permanently refused memory round the retry loop
      // forever, or abandon one that would have sent perfectly well. `|| []` because the Hub
      // omits nulls rather than writing them (WhenWritingNull), so a reply that refused
      // nothing -- and any server older than feature 006 -- carries no such field at all.
      unresolvedAudience: response.unresolvedAudience || [],
      // No `serverChanges`: BatchSyncResponse declares Created, Updated, Deleted,
      // Conflicts and ServerTimestamp and nothing else, so the field was always [] and
      // nothing read it. Dead, and worse than dead -- it read as a pull that happens on
      // the push path and does not.
      serverTimestamp: response.serverTimestamp,
    };
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  /**
   * The hand-picked list of a `custom` memory as the Hub's `audience` object, or null when the
   * memory is not `custom` or carries no list. An empty array is a list (the person chose
   * nobody) -- the Hub accepts `userIds: []` and stores exactly that.
   */
  _peopleAudienceOf(entry) {
    if (entry?.visibility !== CUSTOM_VISIBILITY || !Array.isArray(entry.sharedWith)) return null;
    return { kind: 'people', userIds: [...entry.sharedWith] };
  }

  /**
   * 065: a named audience the phone cannot resolve itself, as the Hub's `audience` object --
   * `{kind: 'immediate_family'}` -- or null when the memory has none pending. The Hub's
   * `audience` governs whatever word arrives, so no `visibility` is sent beside it, and the
   * Hub answers with `resolvedAudience`, the people it chose.
   */
  _namedAudienceOf(entry) {
    const kind = entry?.pendingAudienceKind || entry?.pending_audience_kind;
    return kind ? { kind } : null;
  }

  /**
   * Who may see a memory, on a create (058 contracts/phone.md *Sending*):
   * - `custom` with a list: `audience: {kind:'people', userIds}` and no `visibility`. The Hub's
   *   `audience` governs whatever word arrives (TranslateForStorageAsync, FR-002a), and its
   *   request defaults the word to `private`, so no word is needed.
   * - `custom` with no list: `visibility: 'private'`. The people were lost, so the memory is
   *   shared with nobody rather than with a list the person never chose (FR-005, fails closed).
   * - any other word: the word, unchanged, and never an `audience`.
   */
  _createAudienceOf(entry) {
    const named = this._namedAudienceOf(entry);
    if (named) return { audience: named };
    if (entry?.visibility === CUSTOM_VISIBILITY) {
      const audience = this._peopleAudienceOf(entry);
      return audience ? { audience } : { visibility: PRIVATE_VISIBILITY };
    }
    return { visibility: entry?.visibility };
  }

  /**
   * Who may see a memory, on an update (058 contracts/phone.md *Sending*):
   * - `custom`, newly chosen (`audienceChanged`) with a list: `audience` and
   *   `audienceChanged: true`, no `visibility`.
   * - `custom` otherwise -- a text edit, a media re-queue, or a `custom` that lost its list --
   *   sends NEITHER `visibility` nor `audience` (nor the flag): the Hub leaves the stored
   *   audience exactly as it is (FR-011). Sending `custom` alone would make the Hub re-resolve
   *   the stored list; sending a list the phone does not hold could share with the wrong people.
   * - any other word: the word, unchanged, with `audienceChanged` as 048 R4 always sent it.
   *
   * The flag is not decided here: it is set on the stored row by `JournalRepository.update`
   * (when the word or list really changed) and by `JournalService.reshareEntry` (on every pick
   * for a memory with a server id). Any other route that changes the list must set it too, or
   * the new list is sent as "no change".
   */
  _updateAudienceOf(entry) {
    // 065: a named audience still waiting for the server goes out on every send, edit or not --
    // it is the only record of who this memory is for until the server answers.
    const named = this._namedAudienceOf(entry);
    if (named) return { audience: named, ...this._audienceChangedOf(entry) };
    if (entry?.visibility === CUSTOM_VISIBILITY) {
      const audience = this._peopleAudienceOf(entry);
      const changed = this._audienceChangedOf(entry);
      return audience && changed.audienceChanged ? { audience, ...changed } : {};
    }
    return { visibility: entry?.visibility, ...this._audienceChangedOf(entry) };
  }

  /**
   * `audienceChanged: true` when the person really picked a different audience (048 R4), and
   * nothing at all otherwise -- never `false`, so an old or unchanged edit looks exactly as it
   * did before. An update only: a create has no stored audience to remove anybody from.
   */
  _audienceChangedOf(entry) {
    const changed = entry?.audienceChanged === true || entry?.audience_changed === 1;
    return changed ? { audienceChanged: true } : {};
  }

  /**
   * The edit's `baseUpdatedAt`, for an update and never a create (046, data-model stale-save rule).
   *
   * It is the server `updatedAt` of the copy the edit's blocks were READ from -- taken by the
   * editor when it loaded them and carried with the edit, the queued operation and its `data`.
   * It is deliberately never the row's `serverUpdatedAt` at send time: a pull between the edit and
   * the send moves that forward, and sending the later time would tell the server the phone had
   * seen words it never saw, letting this save erase them. Absent when the edit had none, so an
   * older draft (and every other kind of update) sends exactly what it always sent -- and the
   * Hub then keeps every server-changed block.
   */
  _baseUpdatedAtOf(entry) {
    return entry?.baseUpdatedAt ? { baseUpdatedAt: entry.baseUpdatedAt } : {};
  }

  /**
   * Leave the server's own verdicts off the wire. `addedLater` is computed by the Hub and read
   * back onto a stored block, where the phone keeps it for display; `ContentBlockRequest` has no
   * such field, so it is not sent (046).
   */
  _withoutServerVerdicts(blocks) {
    if (!Array.isArray(blocks)) return blocks;
    return blocks.map((block) => {
      if (!block || typeof block !== 'object' || !('addedLater' in block)) return block;
      const { addedLater, ...rest } = block;
      return rest;
    });
  }

  /**
   * Format server entry for local storage
   * @param {object} serverEntry - Server entry object
   */
  formatEntryFromApi(serverEntry) {
    return {
      server_id: serverEntry.id,
      local_id: serverEntry.localId || null,
      journal_id: serverEntry.journalId,
      title: serverEntry.title,
      content_blocks: JSON.stringify(serverEntry.contentBlocks || []),
      date_precision: serverEntry.datePrecision || 'day',
      visibility: serverEntry.visibility,
      // 058: the server's list (user ids; the Hub sends it to the author only), kept only with
      // `custom` -- the same rule as the repository's `audienceListFor`.
      shared_with:
        serverEntry.visibility === CUSTOM_VISIBILITY && Array.isArray(serverEntry.sharedWith)
          ? JSON.stringify(serverEntry.sharedWith)
          : null,
      mood: serverEntry.mood,
      weather: serverEntry.weather,
      latitude: serverEntry.latitude,
      longitude: serverEntry.longitude,
      location_name: serverEntry.locationName,
      tags: JSON.stringify(serverEntry.tags || []),
      created_at: serverEntry.createdAt,
      updated_at: serverEntry.updatedAt,
      synced_at: new Date().toISOString(),
      sync_status: 'synced',
    };
  }

  /**
   * Put each block (and media item) location's city / region / country / countryCode under `reported`, the
   * shape the Hub binds (030 contract section 2). Blocks without any of them are untouched.
   */
  _withReportedLocations(blocks) {
    if (!Array.isArray(blocks)) return blocks;
    const reshape = (location) => {
      if (!location) return location;
      const { city, region, country, countryCode, ...rest } = location;
      return { ...rest, ...reportedFrom(location) };
    };
    return blocks.map((block) => {
      if (!block) return block;
      const out = block.location ? { ...block, location: reshape(block.location) } : block;
      if (!Array.isArray(out.media)) return out;
      return {
        ...out,
        media: out.media.map((item) => (item?.location ? { ...item, location: reshape(item.location) } : item)),
      };
    });
  }

  /**
   * Round every block and media-item duration to whole seconds (wire format only).
   */
  _roundDurations(blocks) {
    if (!Array.isArray(blocks)) return blocks;
    return blocks.map((block) => (!block ? block : {
      ...block,
      ...(block.duration !== undefined ? { duration: wholeSeconds(block.duration) } : {}),
      ...(Array.isArray(block.media)
        ? {
            media: block.media.map((item) =>
              item && item.duration !== undefined
                ? { ...item, duration: wholeSeconds(item.duration) }
                : item
            ),
          }
        : {}),
    }));
  }

  /**
   * Parse content blocks from string or array
   */
  _parseContentBlocks(contentBlocks) {
    if (!contentBlocks) return [];
    if (Array.isArray(contentBlocks)) return contentBlocks;
    if (typeof contentBlocks === 'string') {
      try {
        return JSON.parse(contentBlocks);
      } catch {
        return [];
      }
    }
    return [];
  }

  /**
   * Parse tags from string or array
   */
  _parseTags(tags) {
    if (!tags) return [];
    if (Array.isArray(tags)) return tags;
    if (typeof tags === 'string') {
      try {
        return JSON.parse(tags);
      } catch {
        return [];
      }
    }
    return [];
  }
}

// Export singleton instance
export const JournalApi = new JournalApiClass();
export default JournalApi;
