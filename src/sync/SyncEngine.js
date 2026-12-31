/**
 * Sync Engine
 * 
 * Main orchestrator for data synchronization.
 * Coordinates between network monitor, sync queue, APIs, and conflict resolution.
 */

import { AppState, Alert } from 'react-native';
import { NetworkMonitor, NetworkState } from './NetworkMonitor';
import { SyncQueue, SyncOperationType, OperationStatus } from './SyncQueue';
import { ConflictResolver, ResolutionResult } from './ConflictResolver';
import { JournalApi } from '../api/JournalApi';
import { MediaApi } from '../api/MediaApi';
import { ApiClient, ApiError } from '../api/ApiClient';
import { JournalRepository } from '../repositories';
import { JournalService } from '../services/JournalService';
import { SettingsService, StorageMode } from '../services/SettingsService';
import { DatabaseService } from '../services/DatabaseService';
// `ShareState` lives beside `SyncStatus` because `share_state` is that file's column, and
// because the memory's card renders these two states too -- importing a card string out of the
// sync engine would be a dependency pointing the wrong way.
import { SyncStatus, ShareState } from '../database/schema';
import { API_CONFIG } from '../config/api.config';
import { storeBelongsToSignedInPerson, subjectOf } from './storeOwner';
import { timeOfDayFromWire } from '../utils/timeOfDay';

/**
 * The signed-in person changed while a sync was running (042-Q1 item 4). Thrown between network
 * calls, so nothing more of the store is sent under the new person's token; sync() reports it as
 * `session_changed`, and the next sync -- gated on the store's owner -- starts afresh.
 */
export class SessionChangedError extends Error {
  constructor() {
    super('The signed-in account changed during the sync');
    this.name = 'SessionChangedError';
  }
}

/** A session change, whether raised here or by ApiClient / MediaApi as an ApiError. */
// The literal, not ApiClient's export: the match must not depend on that module's shape.
const SESSION_CHANGED = 'SESSION_CHANGED'; // = ApiClient.SESSION_CHANGED_CODE
const isSessionChange = (error) =>
  error instanceof SessionChangedError
  || (!!error && error.code === SESSION_CHANGED && error.status === 401);

const currentSubject = () =>
  (typeof ApiClient?.getAccessToken === 'function' ? subjectOf(ApiClient.getAccessToken()) : null);

/**
 * The closed vocabulary `unresolvedAudience[].reason` uses
 * (`Footprint.Hub.Contracts/Api/Journals/JournalDtos.cs`, `UnresolvedAudienceReasons`). Only
 * the one this code branches on is named: see `_settleUnresolvedAudience` for why everything
 * else, including `source_unavailable` itself, is handled by the same retryable default the
 * server uses.
 */
const UnresolvedAudienceReason = {
  DO_NOT_RESEND: 'do_not_resend',
};

/**
 * How the single-operation routes say the same thing: the title of the problem response
 * `AudienceRefusalExtensions.AudienceCouldNotBeDetermined` builds, whose two forms -- 503
 * "could not be determined" and 422 "can never be determined" -- share this opening.
 */
const AUDIENCE_PROBLEM_TITLE = 'The audience for this entry';

/** How many names the "Shared with ..." message spells out before it says "and N others". */
const SHARED_WITH_NAMES_SHOWN = 3;

/**
 * 065 FR-010 / FR-012: the sentence a person is told once a Close family memory reaches the
 * server. Only names the server returned; a person with no name counts among the "others" rather
 * than being invented.
 */
export function sharedWithMessage(people) {
  const list = Array.isArray(people) ? people : [];
  if (list.length === 0) return 'Nobody received it — choose who can see it again';
  const names = list.map((p) => p?.displayName).filter(Boolean);
  const shown = names.length === list.length && list.length <= SHARED_WITH_NAMES_SHOWN
    ? names
    : names.slice(0, SHARED_WITH_NAMES_SHOWN);
  const others = list.length - shown.length;
  if (others > 0) {
    const tail = `${others} ${others === 1 ? 'other' : 'others'}`;
    return shown.length === 0 ? `Shared with ${tail}` : `Shared with ${shown.join(', ')} and ${tail}`;
  }
  return shown.length === 1
    ? `Shared with ${shown[0]}`
    : `Shared with ${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/** A short name for a memory in the combined sharing message: its first words, else its date. */
function shareLabelOf(entry) {
  if (!entry) return '';
  let blocks = entry.contentBlocks;
  if (typeof blocks === 'string') {
    try { blocks = JSON.parse(blocks); } catch (e) { blocks = []; }
  }
  const text = (Array.isArray(blocks) ? blocks : [])
    .map((b) => (b && b.type === 'text' && typeof b.content === 'string' ? b.content : ''))
    .join(' ').trim();
  if (text) {
    const words = text.split(/\s+/);
    return `"${words.slice(0, 4).join(' ')}${words.length > 4 ? '…' : ''}"`;
  }
  return entry.date ? String(entry.date).slice(0, 10) : '';
}

/**
 * Sync states
 */
export const SyncState = {
  IDLE: 'idle',
  SYNCING: 'syncing',
  PAUSED: 'paused',
  ERROR: 'error',
  OFFLINE: 'offline',
  DISABLED: 'disabled',
};

/**
 * Sync event types
 */
export const SyncEvent = {
  STATE_CHANGED: 'state_changed',
  SYNC_STARTED: 'sync_started',
  SYNC_COMPLETED: 'sync_completed',
  SYNC_FAILED: 'sync_failed',
  PROGRESS: 'progress',
  CONFLICT: 'conflict',
  ENTRY_SYNCED: 'entry_synced',
  MEDIA_UPLOADED: 'media_uploaded',
};

/**
 * SyncEngine class
 */
class SyncEngineClass {
  constructor() {
    this._state = SyncState.IDLE;
    this._isSyncing = false;
    this._syncPromise = null;
    this._listeners = new Set();
    this._shareOutcomes = [];
    this._lastSyncTime = null;
    this._syncInterval = null;
    this._initialized = false;
    this._appState = 'active';
    
    // Configuration
    this._config = {
      autoSyncInterval: 5 * 60 * 1000,   // 5 minutes
      maxConcurrentOperations: 3,
      enableBackgroundSync: true,
      syncOnAppResume: true,
    };
  }

  // ============================================================
  // Initialization
  // ============================================================

  /**
   * Initialize the sync engine
   */
  async initialize() {
    if (this._initialized) return;

    console.log('[SyncEngine] Initializing...');

    // Initialize network monitor
    await NetworkMonitor.initialize();

    // Set up network state listener
    NetworkMonitor.addConnectionListener(
      () => this._onOnline(),
      () => this._onOffline()
    );

    // Set up app state listener
    this._appStateSubscription = AppState.addEventListener('change', 
      (state) => this._onAppStateChange(state)
    );

    // Update initial state
    await this._updateState();

    this._initialized = true;
    console.log('[SyncEngine] Initialized, state:', this._state);
  }

  /**
   * Destroy the sync engine
   */
  destroy() {
    this.stopAutoSync();
    
    if (this._appStateSubscription) {
      this._appStateSubscription.remove();
    }

    NetworkMonitor.destroy();
    this._listeners.clear();
    this._initialized = false;
    
    console.log('[SyncEngine] Destroyed');
  }

  // ============================================================
  // State Management
  // ============================================================

  /**
   * Get current sync state
   */
  getState() {
    return this._state;
  }

  /**
   * Get last sync time
   */
  getLastSyncTime() {
    return this._lastSyncTime;
  }

  /**
   * Check if currently syncing
   */
  isSyncing() {
    return this._isSyncing;
  }

  /**
   * Update state based on conditions
   */
  async _updateState() {
    const previousState = this._state;
    
    const storageMode = await SettingsService.getStorageMode();
    
    if (storageMode === StorageMode.LOCAL_ONLY) {
      this._state = SyncState.DISABLED;
    } else if (NetworkMonitor.isOffline()) {
      this._state = SyncState.OFFLINE;
    } else if (this._isSyncing) {
      this._state = SyncState.SYNCING;
    } else {
      this._state = SyncState.IDLE;
    }

    if (previousState !== this._state) {
      this._emit(SyncEvent.STATE_CHANGED, { 
        previousState, 
        currentState: this._state 
      });
    }
  }

  // ============================================================
  // Sync Operations
  // ============================================================

  /**
   * Perform a full sync
   * @param {object} options - Sync options
   * @returns {Promise<object>} Sync result
   */
  async sync(options = {}) {
    const { force = false } = options;

    // Taken before the first await (042-Q1 item 4): a wipe that cancels while this sync is still
    // starting must stop it, not be overwritten by a snapshot taken later.
    const generation = this._generation ?? 0;

    // A wipe is under way: start nothing until it is done.
    if (this._held) {
      console.log('[SyncEngine] A local wipe is under way; not syncing');
      return { success: false, reason: 'wiping' };
    }

    // Check if sync is allowed
    const canSync = await NetworkMonitor.shouldSync();
    if (!canSync && !force) {
      console.log('[SyncEngine] Sync not allowed in current state');
      return { success: false, reason: 'sync_not_allowed' };
    }

    // Never sync one person's local store under another person's token (042-Q1 item 4): a sign-in
    // that ran out keeps the phone's data, and the next person may be someone else. startSync's
    // account-switch wipe makes the store theirs; until it has, nothing is pushed or pulled.
    if (!(await storeBelongsToSignedInPerson())) {
      console.log('[SyncEngine] Local store belongs to another account; not syncing');
      return { success: false, reason: 'store_owner_mismatch' };
    }

    // Prevent concurrent syncs
    if (this._isSyncing) {
      console.log('[SyncEngine] Sync already in progress');
      return this._syncPromise;
    }

    this._isSyncing = true;
    await this._updateState();
    this._emit(SyncEvent.SYNC_STARTED);

    this._syncPromise = this._performSync(generation)
      .then(result => {
        // A sync stopped because the signed-in person changed did not finish: not "last synced".
        if (result?.reason !== 'session_changed') this._lastSyncTime = new Date();
        this._isSyncing = false;
        this._updateState();
        this._emit(SyncEvent.SYNC_COMPLETED, result);
        return result;
      })
      .catch(error => {
        console.error('[SyncEngine] Sync failed:', error);
        this._isSyncing = false;
        this._state = SyncState.ERROR;
        this._emit(SyncEvent.SYNC_FAILED, { error: error.message });
        throw error;
      });

    return this._syncPromise;
  }

  /**
   * Perform the actual sync
   */
  async _performSync(generation) {
    console.log('[SyncEngine] Starting sync...');
    const startTime = Date.now();
    const results = {
      pushed: 0,
      pulled: 0,
      conflicts: 0,
      errors: 0,
      mediaUploaded: 0,
      // One entry per change the server refused, each carrying the server's own reason.
      // Empty on a sync where nothing was refused, which is every sync that used to
      // report a clean result whether it deserved one or not.
      conflictDetails: [],
    };

    // Whose token this sync started with. Checked before every network call below, because a
    // sync outlives a sign-out: a person whose session ended while it ran must not have the rest
    // of their store sent under the next person's token (042-Q1 item 4).
    this._syncSubject = currentSubject();
    this._syncGeneration = generation ?? this._generation ?? 0;

    try {
      // Step 1: Upload pending media.
      //
      // Before pushing, not after. An entry carrying a photo can only be pushed once its
      // media has a url the server can resolve -- push first and the payload still holds
      // local file paths, which the server rejects as invalid, and the entry burns a retry
      // on every sync while its media sits waiting for a step that runs afterwards.
      this._assertSameSession();
      const mediaResult = await this._uploadPendingMedia();
      results.mediaUploaded = mediaResult.uploaded;
      results.errors += mediaResult.failed;

      // Step 2: Process outgoing queue (push local changes)
      this._assertSameSession();
      const pushResult = await this._pushLocalChanges();
      results.pushed = pushResult.succeeded;
      results.errors += pushResult.failed;
      results.conflicts += pushResult.conflicts;
      results.conflictDetails.push(...pushResult.conflictDetails);

      // Step 3: Pull remote changes
      this._assertSameSession();
      const pullResult = await this._pullRemoteChanges();
      results.pulled = pullResult.count;
      results.conflicts += pullResult.conflicts;

      const duration = Date.now() - startTime;
      console.log('[SyncEngine] Sync completed in', duration, 'ms', results);

      return {
        // The sync ran to completion, but a refusal is not a success: a caller that
        // checks only this field must not be told everything went through when a memory
        // was turned away. Keyed on conflicts alone, deliberately -- `errors` covers
        // transient failures that reported success before and still do, so folding them
        // in here would change the behaviour of syncs that have no conflicts at all.
        success: results.conflicts === 0,
        duration,
        ...results,
      };
    } catch (error) {
      if (isSessionChange(error)) {
        console.log('[SyncEngine] Signed-in account changed (or a wipe began) mid-sync; stopped', results);
        return { success: false, reason: 'session_changed', ...results };
      }
      throw error;
    } finally {
      this._syncSubject = undefined;
    }
  }

  /**
   * Throws SessionChangedError when the token now in use is not the one this sync started with.
   * Outside a full sync (`_syncSubject` undefined -- a step driven on its own) there is nothing
   * to compare, so it does nothing.
   */
  /**
   * Wait for the sync in flight, if any, to finish (at most `maxMs`). The account-switch wipe and
   * the sign-out wipe call this first, so an answer still arriving for the previous person cannot
   * land in the store after it was wiped (042-Q1 item 4). Never throws.
   */
  async settle(maxMs = 10000) {
    const running = this._isSyncing ? this._syncPromise : null;
    if (!running) return;
    let timer;
    await Promise.race([
      Promise.resolve(running).catch(() => {}),
      new Promise((resolve) => { timer = setTimeout(resolve, maxMs); }),
    ]);
    clearTimeout(timer);
  }

  _assertSameSession() {
    if (this._syncSubject === undefined) return;
    if ((this._generation ?? 0) !== this._syncGeneration) throw new SessionChangedError();
    if (currentSubject() !== this._syncSubject) throw new SessionChangedError();
  }

  /**
   * Stop the sync in flight at its next check, whoever is signed in. A wipe calls this before it
   * waits (settle) and wipes, so a sync that outlives the wait -- a long upload on the deletion
   * screen, where the person's own token is still in place -- can never write into the wiped
   * store (042-Q1 item 4). The next sync starts afresh.
   */
  cancelRunningSync() {
    this._generation = (this._generation ?? 0) + 1;
    // 065: a sharing message still waiting belongs to the person who is leaving.
    this._shareOutcomes = [];
  }

  /** While held, sync() starts nothing (a wipe is under way). Cancels what is running. */
  holdSyncs() {
    this._held = true;
    this.cancelRunningSync();
  }

  releaseSyncs() {
    this._held = false;
  }

  /**
   * Push local changes to server
   */
  async _pushLocalChanges() {
    try {
      return await this._pushLocalChangesInner();
    } finally {
      await this._flushShareNotices();
    }
  }

  async _pushLocalChangesInner() {
    const result = { succeeded: 0, failed: 0, conflicts: 0, conflictDetails: [] };

    // Get pending operations from queue
    const operations = await this._withoutHeldEntries(
      await SyncQueue.getPendingOperations(),
      result
    );
    
    if (operations.length === 0) {
      console.log('[SyncEngine] No pending operations to push');
      return result;
    }

    console.log('[SyncEngine] Pushing', operations.length, 'operations');

    // Group operations for batch processing
    const creates = [];
    const updates = [];
    const deletes = [];

    for (const op of operations) {
      switch (op.type) {
        case SyncOperationType.CREATE_ENTRY:
          creates.push(op);
          break;
        case SyncOperationType.UPDATE_ENTRY:
          updates.push(op);
          break;
        case SyncOperationType.DELETE_ENTRY:
          deletes.push(op);
          break;
      }
    }

    // Try batch sync first.
    //
    // The network call, and NOTHING else, belongs inside this try. The result processing
    // below writes to SQLite -- JournalRepository.markSynced and SyncQueue.markCompleted
    // -- and a locked database or a full disk throwing from there used to land in the
    // fallback's catch, which re-sends every operation in the batch, including the ones
    // the server had just accepted. That made a second copy on the server, and because
    // the local row then carried the retry's server id the first copy was orphaned and
    // pulled back down as a brand-new entry: two memories on the person's own phone.
    let batchResult;
    this._assertSameSession();
    try {
      batchResult = await JournalApi.batchSync({
        creates: creates.map(op => op.data),
        updates: updates.map(op => ({
          entry: op.data,
          serverId: op.serverId,
          lastModifiedAt: op.data.updated_at,
        })),
        deletes: deletes.map(op => op.serverId).filter(Boolean),
      });
    } catch (error) {
      return await this._fallbackToSingleOperations(operations, result, error);
    }

    // The answer belongs to the person this sync started for; never apply it to another's store.
    this._assertSameSession();

    try {
      // Process results.
      //
      // The reply is keyed by `clientId`, not `localId` -- SyncResultItem.ClientId, which
      // the Hub's camelCase policy serialises as `clientId`. Matching on `localId` found
      // nothing, so the operation was never marked completed and the next sync pushed it
      // again, producing a duplicate memory every retry. The local column is still
      // `local_id`; only the wire name is the server's.
      //
      // Every operation this reply settles as DONE. Carried into `_settleUnresolvedAudience`
      // so it cannot resurrect one: these three lists are settled first, and the `waiting` arm
      // returns an operation to `pending` unconditionally, so an item named in both a success
      // list and `unresolvedAudience` would put a COMPLETED create back in the queue and the
      // next batch would write the memory a second time. Today's Hub cannot send that reply --
      // its refusal arm deliberately omits the item from all three lists (FR-012b) -- so this
      // is insurance against a contract change, and a duplicated memory is expensive enough
      // and the guard cheap enough to keep it.
      const completedOperationIds = new Set();

      for (const created of batchResult.created) {
        // A reply item with no correlation id cannot be matched to anything. Without this
        // guard `undefined === undefined` was true, so such an item matched the first
        // create that also had no `local_id` -- and two of them matched that same one
        // twice: one operation claimed and stamped with the wrong server id, the other
        // left pending forever and re-pushed, uncorrelatable, on every sync. The Hub omits
        // `clientId` rather than writing null (JsonIgnoreCondition.WhenWritingNull), so
        // the absent case is the normal one, not an exotic one.
        if (!created.clientId) {
          console.warn('[SyncEngine] Batch reply item has no clientId; cannot correlate it:', created.serverId);
          continue;
        }

        const op = creates.find(o => o.data.local_id === created.clientId);
        if (op) {
          await this._handleCreateSuccess(op, created.serverId, op.data, created.resolvedAudience);
          await SyncQueue.markCompleted(op.id, { serverId: created.serverId });
          completedOperationIds.add(op.id);
          result.succeeded++;
        }
      }

      // `updated` is a list of SyncResultItem objects, not of server id strings -- only
      // `deleted` below is strings. Iterating it as strings meant `o.serverId === <object>`
      // never matched, so accepted updates were re-pushed on every sync forever.
      for (const updatedItem of batchResult.updated) {
        const op = updates.find(o => o.serverId === updatedItem.serverId);
        if (op) {
          // `BatchSyncResponse.Updated` carries no entry fields, just this signal -- shaped
          // like `{ resolvedAudience }` rather than the single-item path's `{ data }` so
          // `_handleUpdateSuccess` can read `resolvedAudience` the same way regardless of
          // which route answered.
          await this._handleUpdateSuccess(op, op.data, { resolvedAudience: updatedItem.resolvedAudience });
          await SyncQueue.markCompleted(op.id);
          completedOperationIds.add(op.id);
          result.succeeded++;
        }
      }

      for (const serverId of batchResult.deleted) {
        const op = deletes.find(o => o.serverId === serverId);
        if (op) {
          await SyncQueue.markCompleted(op.id);
          completedOperationIds.add(op.id);
          result.succeeded++;
        }
      }

      // Handle conflicts -- that is, the entries the server refused.
      //
      // Every one of these must be *settled*. Left pending, the operation is picked up by
      // the next sync and the next one after that, re-sending something the server has
      // already said no to, for as long as the app is installed -- and because the refusal
      // used to be discarded, `sync()` reported a clean success throughout. A memory the
      // server would not accept sat on the phone indefinitely with nothing to show it.
      //
      // Settled as CONFLICT rather than FAILED, which is a deliberate departure from
      // "mark it failed":
      //   - `getPendingOperations()` takes PENDING, plus FAILED with retry_count < 3.
      //     CONFLICT appears in neither, so the re-sending stops immediately rather than
      //     after two more pointless round trips.
      //   - `markFailed` increments retry_count, spending a budget that exists for flaky
      //     networks. "Not authorized to update this entry" is not flaky; it will be
      //     refused identically every time.
      //   - `resetFailedOperations()` -- what `retryFailed()` calls -- resets FAILED rows
      //     back to PENDING. A refusal re-armed that way starts the loop again.
      //   - It is already visible without any new UI: `SyncQueue.getStats()` counts it,
      //     and SyncContext already folds `stats.conflict` into its failed count, which
      //     `syncBadgeStatus` renders as a failure.
      // No new column and no new status: `conflict` and `conflict_data` both already
      // exist and are already what the single-operation path uses.
      //
      // Handled BEFORE `unresolvedAudience` below, and what is settled here is carried into
      // it. For an update to an entry that is no longer on the server the Hub deliberately
      // sends both signals for one item -- a conflict "Entry not found" and an
      // `unresolvedAudience` `do_not_resend` -- and the owner ruled that the conflict wins
      // (round-3 H2): "deleted on another device" is the true account of what happened, and a
      // memory that no longer exists is not a memory waiting for an audience.
      //
      // ⚠ Carried as the MEMORIES the reply named as conflicts, NOT as the operations.
      // `SyncQueue.enqueue` does not deduplicate, so two offline edits to one memory are two
      // `UPDATE_ENTRY` rows with the same `serverId` -- and `_findRefusedOperation` matches by
      // `serverId` with `.find`, so both of the Hub's conflict items resolve to the FIRST of
      // them. Keyed on the operation, the exclusion therefore held one row while the audience
      // path settled the other, and the memory ended up carrying a conflict row AND a
      // `share_state`: two records of one fact, in the exact case the owner settled as "the
      // conflict wins". `clientId` is the memory's local id and is what both signals correlate
      // on, so that is the key.
      const conflictedClientIds = new Set();

      if (batchResult.conflicts && batchResult.conflicts.length > 0) {
        const refusals = await ConflictResolver.processServerConflicts(
          batchResult.conflicts
        );

        for (const refusal of refusals) {
          const op = this._findRefusedOperation(refusal, { creates, updates, deletes });

          // Every name this refusal gives the memory: the reply's own `clientId`, and -- for a
          // refusal correlated by `serverId`, which carries no `clientId` of its own -- the
          // matched operation's. Both spellings of the queued payload, as elsewhere.
          for (const clientId of [
            refusal.clientId,
            op?.data?.local_id || op?.data?.localId,
            op?.entityId,
          ]) {
            if (clientId) conflictedClientIds.add(clientId);
          }

          if (op) {
            await SyncQueue.markConflict(op.id, {
              result: refusal.result,
              reason: refusal.reason,
              serverId: refusal.serverId,
              clientId: refusal.clientId,
              refusedAt: new Date().toISOString(),
            });
          } else {
            // Reported, not swallowed. A refusal we cannot tie to an operation still has
            // to be counted, or we are back to claiming a clean sync.
            //
            // It is not the gap this comment used to describe: `JournalApi._formatEntryForApi`
            // sends the local id as `clientId`, for creates and updates alike, and the Hub
            // echoes that field -- so a refused create IS correlatable and PR #42 closed this.
            // What is left is a reply naming neither id, or naming one no longer queued.
            console.warn(
              '[SyncEngine] Server refused a change that matches no queued operation:',
              { clientId: refusal.clientId, serverId: refusal.serverId, reason: refusal.reason }
            );
          }

          result.conflicts++;
          result.conflictDetails.push({
            reason: refusal.reason,
            serverId: refusal.serverId,
            clientId: refusal.clientId,
            operationId: op?.id || null,
            operationType: op?.type || null,
            localId: op?.entityId || null,
            // False means the operation could not be identified, so it is still pending
            // and will be re-sent. Said out loud rather than implied.
            settled: Boolean(op),
          });

          this._emit(SyncEvent.CONFLICT, {
            localId: op?.entityId || null,
            serverId: refusal.serverId,
            reason: refusal.reason,
            resolution: refusal.result,
          });
        }
      }

      // Then the memories whose audience the server could not apply -- and which it therefore
      // did not save at all: the refusal arm of `BatchSync` reports the item and `continue`s
      // before the entity is built, which is why its problem title says "nothing was saved".
      // Not conflicts, not failures, and not on the sync badge: shown on the memory's own card
      // and nowhere else.
      await this._settleUnresolvedAudience(
        batchResult.unresolvedAudience,
        { creates, updates },
        { conflictedClientIds, completedOperationIds }
      );

    } catch (error) {
      // The batch itself was accepted; only the local bookkeeping after it failed. There
      // is deliberately no fallback here -- re-sending work the server has already done
      // is what duplicated the memory. Whatever was not marked completed stays pending,
      // and the next batch, which is idempotent on `clientId`, settles it against the
      // entry already on the server instead of making another.
      console.error(
        '[SyncEngine] Batch sync was accepted but recording it locally failed:',
        error?.message,
        '| operations left pending for the next batch'
      );
    }

    return result;
  }

  /**
   * Does this batch-sync failure prove the server never processed the request?
   *
   * Only a "yes" makes it safe to re-send a CREATE down POST /journals/entries, because
   * CreateJournalEntryRequest carries no ClientId and the controller never sets one: that
   * endpoint has no idempotency guard and the row it writes has no correlation id on it,
   * so a create sent there twice is two memories and nothing can ever tell.
   *
   * Classified against what src/api/ApiClient.js actually throws:
   *
   *   SAFE   code 'OFFLINE'          ApiError.offlineError(), thrown by request() before
   *                                  fetch is called at all -- the server saw nothing.
   *   SAFE   status 400..499         Came back from _handleResponse, so the server
   *                                  answered and refused the payload. Nothing committed,
   *                                  and the batch will refuse it identically next time,
   *                                  so holding it back would strand it. (The synthetic
   *                                  401 AUTH_REQUIRED is also pre-flight, so also safe.)
   *   UNSAFE code 'TIMEOUT'          ApiError.timeoutError(), from _fetchWithTimeout's
   *                                  AbortController. The abort is client-side; the
   *                                  server may have committed and only the reply was
   *                                  lost. This is the commonest mobile failure there is.
   *   UNSAFE code 'NETWORK_ERROR'    ApiError.networkError(error.message), the catch-all
   *                                  for a fetch rejection. React Native reports both a
   *                                  DNS failure (never sent) and a connection dropped
   *                                  after delivery as the same "Network request failed",
   *                                  with nothing on the error to tell them apart -- so
   *                                  the pre-flight case is NOT separable here and the
   *                                  whole code has to be treated as unsafe.
   *   UNSAFE status >= 500           A gateway or load balancer can answer 502/504 after
   *                                  the origin has already written.
   *   UNSAFE anything else           Includes a plain Error thrown locally, e.g. by
   *                                  JournalApi's own response mapping after a successful
   *                                  POST. Unknown means unsafe.
   *
   * The cost of the unsafe cases is one sync interval: the create stays pending and the
   * next batch attempt carries it, correlated. The cost of getting it wrong the other way
   * is a duplicate memory that neither side can detect.
   */
  _batchFailureProvesNothingWasSent(error) {
    if (error?.code === 'OFFLINE') return true;

    const status = error?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) return true;

    return false;
  }

  /**
   * The batch endpoint could not be reached, so try each operation on its own.
   */
  async _fallbackToSingleOperations(operations, result, error) {
    console.log('[SyncEngine] Batch sync failed, falling back to individual ops:', error?.message);

    const safeToResendCreates = this._batchFailureProvesNothingWasSent(error);

    for (const op of operations) {
      this._assertSameSession(); // outside the per-operation try: a session change stops the loop
      // Updates and deletes are idempotent -- a repeated PATCH or DELETE cannot make a
      // second memory -- so they always fall back. A create cannot, unless we know the
      // batch never landed.
      if (op.type === SyncOperationType.CREATE_ENTRY && !safeToResendCreates) {
        console.log(
          '[SyncEngine] Holding a create back rather than re-sending it unguarded:',
          op.id, '| batch failed with', error?.code || error?.status || 'an unknown error',
          '| it stays pending for the next batch, which deduplicates on clientId'
        );
        continue;
      }

      try {
        await this._processSingleOperation(op);
        result.succeeded++;
      } catch (opError) {
        if (isSessionChange(opError)) throw opError;
        // Before anything generic, and before this is logged as an error at all: an audience
        // the server could not apply is not an operation that failed. It is settled on the
        // memory itself, counted nowhere, and does not spend a retry (FR-011, round-3 H1).
        if (await this._settledAsAudienceRefusal(op, opError)) continue;

        // The response body, not just the status. A 400 here says the server rejected
        // the payload and nothing else; without the body there is no way to tell which
        // field it objected to, and the operation retries against the same objection
        // until it exhausts its attempts. Logged rather than surfaced -- this is for
        // diagnosis, and the queue's own handling is unchanged.
        const detail = opError?.data ? JSON.stringify(opError.data).slice(0, 500) : null;
        console.error(
          '[SyncEngine] Operation failed:', op.id, op.type, opError.message,
          detail ? `| server said: ${detail}` : '| server sent no body'
        );
        await SyncQueue.markFailed(op.id, opError.message);
        result.failed++;
      }
    }

    return result;
  }

  /**
   * True when a media item is a device file the server has no media id for (007 FR-040, R12).
   * An item uploaded before mediaId was recorded carries its server url and keeps the id it
   * was given then; only an item with neither has not been uploaded.
   */
  _isUnuploadedItem(item) {
    return !!((item?.localPath || item?.uri) && !item?.mediaId && !(item?.serverUrl || item?.url));
  }

  /** Held by this feature: has a file that can still upload (not flagged as lost). */
  _isHeldEntry(entry) {
    return (entry?.contentBlocks || []).some((block) =>
      (Array.isArray(block?.media) ? block.media : []).some(
        (item) => this._isUnuploadedItem(item) && !item.uploadFailed
      )
    );
  }

  /** True when an entry still references such a file: its reference would be a local id. */
  _hasUnuploadedMedia(entry) {
    return (entry?.contentBlocks || []).some((block) =>
      (Array.isArray(block?.media) ? block.media : []).some((item) => this._isUnuploadedItem(item))
    );
  }

  /**
   * Decide what to do with an entry's unuploaded media (FR-040, R-b, R-c).
   * - a file still on disk can upload: the entry is held;
   * - a file that is gone can never upload: it is left off the wire and flagged on the
   *   device (uploadFailed/missingFile), so its tile says so, and the entry is not blocked.
   * `wire` is what to send (device-only fields removed); `saved` is what to keep locally.
   */
  async _planEntryMedia(entry) {
    let hold = false;
    let flagged = false;
    const saved = [];
    const wire = [];
    for (const block of entry.contentBlocks || []) {
      if (!Array.isArray(block?.media)) {
        saved.push(block);
        wire.push(block);
        continue;
      }
      const savedMedia = [];
      const wireMedia = [];
      for (const item of block.media) {
        if (!this._isUnuploadedItem(item)) {
          const { localPath, uri, uploadFailed, missingFile, ...onWire } = item || {};
          savedMedia.push(item);
          wireMedia.push(onWire);
        } else if (await JournalService.fileService.getFileInfo(item.localPath || item.uri)) {
          hold = true;
          // Readable again: the label no longer applies.
          const { uploadFailed, missingFile, ...rest } = item;
          flagged = flagged || !!(uploadFailed || missingFile);
          savedMedia.push(rest);
        } else {
          flagged = flagged || !item.uploadFailed;
          savedMedia.push({ ...item, uploadFailed: true, missingFile: true });
        }
      }
      saved.push({ ...block, media: savedMedia });
      wire.push({ ...block, media: wireMedia });
    }
    return { hold, flagged, saved, wire };
  }

  /**
   * Prepare create/update operations for sending. An entry whose media can still upload is
   * held -- left Pending, counted, never dropped -- and the device keeps rendering
   * localPath. The rest are sent with the entry's CURRENT blocks, not the snapshot taken
   * when the operation was queued.
   */
  async _withoutHeldEntries(operations, result) {
    result.held = 0;
    const sendable = [];
    for (const op of operations) {
      const isWrite =
        op.type === SyncOperationType.CREATE_ENTRY || op.type === SyncOperationType.UPDATE_ENTRY;
      const entry = isWrite && op.entityId
        ? await DatabaseService.getEntryByLocalId(op.entityId).catch(() => null)
        : null;
      if (!entry) {
        sendable.push(op);
        continue;
      }
      const plan = await this._planEntryMedia(entry);
      if (plan.hold) {
        console.warn('[SyncEngine] Holding entry until its media has a server id:', op.entityId);
        if (plan.flagged) {
          await DatabaseService.updateEntry(op.entityId, { contentBlocks: plan.saved });
        }
        if (entry.syncStatus === SyncStatus.FAILED) {
          await DatabaseService.updateEntry(op.entityId, { syncStatus: SyncStatus.PENDING });
        }
        result.held++;
        continue;
      }
      if (plan.flagged) {
        await DatabaseService.updateEntry(op.entityId, { contentBlocks: plan.saved });
      }
      // content_blocks (the snapshot) wins over contentBlocks in the API formatter, so drop it.
      //
      // 071: who may see the memory comes from the row too, never the snapshot. The Hub's batch
      // update is last-write-wins, and a change confirmed on the server since this was queued
      // (`JournalService.changeAudience`) is on the row only -- the snapshot's older audience
      // would put back people the person just removed. Likewise a create waiting in the queue
      // carries the audience as it stands now. The snake_case copies are dropped so they cannot
      // win over the row's in the formatter (`_namedAudienceOf`, `_audienceChangedOf`).
      const {
        content_blocks, shared_with, pending_audience_kind, audience_changed, ...data
      } = op.data || {};
      sendable.push({
        ...op,
        data: {
          ...data,
          contentBlocks: plan.wire,
          visibility: entry.visibility,
          sharedWith: entry.sharedWith ?? null,
          pendingAudienceKind: entry.pendingAudienceKind ?? null,
          audienceChanged: entry.audienceChanged === true,
        },
      });
    }
    return sendable;
  }

  /**
   * Find the queued operation a server refusal belongs to.
   *
   * Server id first, because it is unambiguous and it is what a refused update or delete
   * carries. Client id second, because a refused *create* has `ServerId = string.Empty`
   * (see `BatchSync` in the Hub's JournalsController) and `ClientId` is then the only
   * correlating field there is.
   *
   * Returns null when neither matches, which the caller reports rather than ignores.
   *
   * @param {object} refusal - normalised `{ clientId, serverId, reason }`
   * @param {object} queued - the `creates` / `updates` / `deletes` operations just pushed
   */
  _findRefusedOperation(refusal, { creates, updates, deletes }) {
    if (refusal.serverId) {
      const byServerId =
        updates.find(op => op.serverId === refusal.serverId) ||
        deletes.find(op => op.serverId === refusal.serverId);
      if (byServerId) return byServerId;
    }

    if (refusal.clientId) {
      // Both spellings: the queued payload is a SQLite row (`local_id`) on some paths and
      // an in-memory entry (`localId`) on others.
      const byClientId = creates.find(
        op => (op.data?.local_id || op.data?.localId) === refusal.clientId
      );
      if (byClientId) return byClientId;
    }

    return null;
  }

  /**
   * Record what the server said about the audiences it could not apply, and settle their
   * operations (FR-011, SC-010, research R15).
   *
   * The Hub saves **nothing** for such a memory -- its refusal arm reports the item and
   * `continue`s before the entity is built, which is why the problem title on the
   * single-operation route says "nothing was saved" -- and reports, per item,
   * `{ clientId, reason }` with `reason` one of two tokens. Until this existed the phone read
   * none of it, so the operation stayed pending and was re-sent on every sync forever with
   * nothing shown anywhere -- a sharing failure that was both silent and permanent.
   *
   *   - `source_unavailable`: the same write will succeed unchanged once the audience can be
   *     determined. `share_state = 'waiting'`, and the operation goes back to `pending`
   *     without spending a retry, so the phone sends it again by itself.
   *   - `do_not_resend`: it never will. `share_state = 'refused'`, and the operation is
   *     removed, which is what stops the re-sending.
   *
   * ⚠ **Neither arm touches the memory's audience.** The server holds nothing for it, so it is
   * shown to nobody else in the meantime, and the local row is never quietly rewritten with a
   * different audience -- a partial or substituted audience is the one failure mode with no
   * safe side (CLAUDE.md *Sharing fails closed*).
   *
   * ⚠ **`share_state` is written BEFORE the queue is touched**, and the order is not
   * incidental. Settle the operation first and a crash in between leaves a memory with no
   * record of the refusal and no operation to produce one again: never shared, with nothing
   * on its card to say so. This way round, the same crash leaves the operation pending, the
   * next batch asks again, and the server -- idempotent on `clientId` -- answers the same.
   *
   * ⚠ **One pass per memory, not per item.** The Hub answers per update, so two queued edits
   * to one entry come back as two items carrying the same `clientId`. Settling only the first
   * would leave the second re-sending a memory already refused for good (round-4 U2).
   *
   * ⚠ **What this reply has already settled is left alone**, in two different ways:
   *   - a memory the reply named as a conflict is the conflict's, whole: the conflict is the
   *     one record of it and `share_state` stays unset (round-3 H2). Keyed on the MEMORY, not
   *     on the operation -- two queued edits to one memory both resolve to the first operation
   *     in the conflicts loop, so an operation-keyed exclusion left the second one here and
   *     wrote a `share_state` beside an existing conflict row.
   *   - an operation the reply settled as COMPLETED is not resurrected: returning a finished
   *     create to `pending` would make the next batch write the memory a second time. Only
   *     the QUEUE action is skipped there -- `share_state` is still written, because a memory
   *     the server says it saved without the chosen audience must not be left showing a card
   *     that reads as shared with it.
   *
   * @param {array} items - `unresolvedAudience` from the batch reply
   * @param {object} pushed - the operations just pushed, as `{ creates, updates }`
   * @param {object} settled - what this reply has already accounted for:
   *   `conflictedClientIds` (the memories it settled as conflicts) and
   *   `completedOperationIds` (the operations it marked completed)
   */
  async _settleUnresolvedAudience(
    items,
    { creates, updates },
    { conflictedClientIds, completedOperationIds }
  ) {
    if (!items || items.length === 0) return;

    const reasonByClientId = new Map();
    for (const item of items) {
      // An item with no correlation id identifies no memory, so there is nothing to mark and
      // nothing to settle. Reported rather than swallowed: guessing would mark the wrong
      // memory as unshared, and silence is the defect this whole path exists to end. The
      // operation stays pending, and the next batch -- which is idempotent on `clientId` --
      // can correlate the answer.
      if (!item?.clientId) {
        console.warn(
          '[SyncEngine] unresolvedAudience item has no clientId; cannot correlate it:',
          { reason: item?.reason ?? null }
        );
        continue;
      }
      // Two items for one memory are the normal case (one per queued update). Where they
      // disagree, `do_not_resend` wins: it is the server stating plainly that this will never
      // work, and taking the other token instead would leave the memory in the retry loop
      // this whole path exists to end -- for as long as the app is installed.
      const known = reasonByClientId.get(item.clientId);
      if (known === UnresolvedAudienceReason.DO_NOT_RESEND) continue;
      reasonByClientId.set(item.clientId, item.reason);
    }

    for (const [clientId, reason] of reasonByClientId) {
      // The conflict wins for the whole memory, whatever this reply also said about its
      // audience, and however many operations for it are queued (round-3 H2). Skipped here
      // rather than per operation so that the second of two queued edits cannot be settled
      // as an audience refusal while the first is settled as the conflict.
      if (conflictedClientIds.has(clientId)) continue;

      // Both spellings, as `_findRefusedOperation` takes them: the queued payload is a SQLite
      // row (`local_id`) on some paths and an in-memory entry (`localId`) on others.
      const matching = [...creates, ...updates].filter(
        (op) => (op.data?.local_id || op.data?.localId) === clientId
      );

      const operations = matching.filter((op) => !completedOperationIds.has(op.id));

      // `do_not_resend` and nothing else means give up. Anything unrecognised falls to
      // `waiting`, which mirrors the server's own rule -- both default arms of
      // `AudienceRefusalExtensions` are the retryable one -- and fails closed the way that
      // matters: the memory keeps trying and keeps saying "Waiting to share..." on its card,
      // where abandoning it would lose a share that would have gone through.
      const refusedForGood = reason === UnresolvedAudienceReason.DO_NOT_RESEND;
      const shareState = refusedForGood ? ShareState.REFUSED : ShareState.WAITING;

      if (operations.length === 0) {
        if (matching.length === 0) {
          console.warn(
            '[SyncEngine] The server could not apply an audience for a change that matches no queued operation:',
            { clientId, reason }
          );
          continue;
        }

        // Every operation for this memory was settled as COMPLETED by the same reply, which
        // today's Hub never sends -- its refusal arm leaves the item out of `created`,
        // `updated` and `deleted` -- so this is the shape of a server that has changed.
        // Settling it means recording the refusal on the memory and NOT touching the queue:
        // skipping both would leave a memory the server says it saved without the chosen
        // audience showing a card that reads as shared with exactly that audience, which is
        // the wrong way round for a guard (CLAUDE.md *Sharing fails closed* -- too many and
        // it reaches someone it should not). The queue is what must be left alone: returning
        // a finished create to `pending` would write the memory a second time, and removing
        // the operation would undo a settlement that already stands.
        console.warn(
          '[SyncEngine] The server refused this memory\'s audience in a reply that had already settled every operation for it; the refusal is recorded on the memory and the queue settlement stands:',
          { clientId, reason, shareState }
        );
        for (const localId of new Set(matching.map((op) => op.entityId || clientId))) {
          await JournalRepository.setShareState(localId, shareState);
        }
        continue;
      }

      // The entity each matched operation is about. `clientId` IS the local id -- it is sent
      // as the entry's `local_id` -- so this is one memory in every realistic case; derived
      // from the operations rather than assumed, so a queue row that disagreed would still be
      // recorded against the memory it names instead of silently against another one's.
      for (const localId of new Set(operations.map((op) => op.entityId || clientId))) {
        await JournalRepository.setShareState(localId, shareState);
      }

      for (const op of operations) {
        if (refusedForGood) {
          await SyncQueue.removeOperation(op.id);
        } else {
          await SyncQueue.returnToPending(op.id);
        }
      }

      console.log(
        '[SyncEngine] The server could not apply this memory\'s audience:',
        { clientId, reason, shareState, operations: operations.length }
      );
    }
  }

  /**
   * Is this single-operation failure the server saying it could not apply the audience, and
   * has it been settled as one? (research R15, round-2 M6, round-3 H1)
   *
   * Checked BEFORE the generic handling in `_fallbackToSingleOperations`, which marks the
   * operation failed. An audience refusal is not a failure to upload: the server saved nothing
   * and nothing about the memory is shared, and FR-011 says it is reported on the memory's own
   * card and is not counted among the memories that failed to send. Marking it failed would
   * put it on the sync badge, spend a retry it needs, and -- after three -- abandon the share
   * in silence.
   *
   * Recognised by the problem's title, which is the one thing both statuses share
   * (`AudienceRefusalExtensions.AudienceCouldNotBeDetermined`); `ApiError.data` is the parsed
   * problem body. Which refusal it is comes from the status first -- 503 could succeed later,
   * 422 never can -- and, for any other status, from the `reason` token the Hub already ships
   * in the problem body (`details.Extensions["reason"]`). The status alone was right for
   * today's server, where only those two carry this title, but a third added later would have
   * fallen through to `markFailed` and been abandoned in silence after three retries, which is
   * the very defect this path exists to remove.
   *
   * Any other 503 or 422 -- the service being down, a payload the server would not take --
   * keeps today's handling exactly, because it is a failure like any other. So does a matching
   * title under an unknown status with no token at all: there is nothing to say which refusal
   * it is, and today's handling at least counts it, where guessing `waiting` would retry an
   * unknown condition for as long as the app is installed.
   *
   * @param {object} operation - the queued operation that was being sent
   * @param {Error} error - what the API threw
   * @returns {Promise<boolean>} True when this was an audience refusal and has been settled
   */
  async _settledAsAudienceRefusal(operation, error) {
    const title = error?.data?.title;
    if (typeof title !== 'string' || !title.startsWith(AUDIENCE_PROBLEM_TITLE)) return false;

    const status = error?.status;
    const reason = error?.data?.reason;
    const classifiable =
      status === 422 || status === 503 || (typeof reason === 'string' && reason.length > 0);
    if (!classifiable) return false;

    // No entity means no memory to record this against, so there is nothing to show and the
    // refusal would be silent. Left to today's handling, which at least counts it.
    if (!operation?.entityId) return false;

    // The status decides where it says anything; otherwise the token does, and an unrecognised
    // token falls to `waiting` exactly as it does on the batch route -- both default arms of
    // the Hub's own `AudienceRefusalExtensions` are the retryable one, because abandoning a
    // share that would have gone through loses it in silence.
    const refusedForGood =
      status === 422
        ? true
        : status === 503
          ? false
          : reason === UnresolvedAudienceReason.DO_NOT_RESEND;

    // Before the queue is touched, for the reason given on `_settleUnresolvedAudience`.
    await JournalRepository.setShareState(
      operation.entityId,
      refusedForGood ? ShareState.REFUSED : ShareState.WAITING
    );

    // The operation is `in_progress` by now -- `_processSingleOperation` marks it so before it
    // calls out -- which is exactly why `cancelOperation`, which deletes only `pending` rows,
    // cannot settle one of these.
    if (refusedForGood) {
      await SyncQueue.removeOperation(operation.id);
    } else {
      await SyncQueue.returnToPending(operation.id);
    }

    console.log(
      '[SyncEngine] The server could not apply this memory\'s audience:',
      { localId: operation.entityId, status, reason: reason ?? null,
        shareState: refusedForGood ? ShareState.REFUSED : ShareState.WAITING }
    );

    return true;
  }

  /**
   * Process a single sync operation
   */
  async _processSingleOperation(operation) {
    await SyncQueue.markInProgress(operation.id);

    // Defensively drop malformed operations (e.g. missing entityId) so they
    // cannot loop or wedge the queue.
    if (!operation.entityId) {
      console.warn('[SyncEngine] Dropping malformed operation (no entityId):', operation.id, operation.type);
      await SyncQueue.markCompleted(operation.id);
      return;
    }

    // The queued payload is a snapshot taken when the operation was enqueued, and the
    // entry can change afterwards -- a media upload rewrites its blocks with real urls
    // precisely while the create sits waiting. Pushing the snapshot would send the local
    // file paths again and be rejected for the same reason as before. Read the row as it
    // stands, falling back to the snapshot if it has since been deleted.
    const currentEntry = operation.entityId
      ? await DatabaseService.getEntryByLocalId(operation.entityId).catch(() => null)
      : null;
    // The fresh row, with the blocks _withoutHeldEntries prepared for sending (when it ran).
    //
    // ⚠ Except `baseUpdatedAt` (046 stale-save rule): it is the server `updatedAt` of the copy
    // the edit's blocks were READ from, so it comes from the queued operation and from nowhere
    // else. The row's `serverUpdatedAt` is never a substitute -- a pull since the edit moves it
    // forward, and sending that later time would let this save erase words added on the web.
    // An edit queued without one sends none, and the Hub then keeps every server-changed block.
    const payload = currentEntry
      ? {
        ...currentEntry,
        contentBlocks: operation.data?.contentBlocks ?? currentEntry.contentBlocks,
        baseUpdatedAt: operation.type === SyncOperationType.UPDATE_ENTRY
          ? operation.data?.baseUpdatedAt
          : undefined,
        // 067 (research R1): `clearLocation` is not derivable from the fresh row above -- a
        // place that was just cleared and one that was never set read back identically -- so it
        // is carried off the queued operation's own data, the same deliberate exception
        // `baseUpdatedAt` already is. Only for an update: a create has no clearing to carry.
        ...(operation.type === SyncOperationType.UPDATE_ENTRY && operation.data?.clearLocation
          ? { clearLocation: true }
          : {}),
      }
      : operation.data;

    switch (operation.type) {
      case SyncOperationType.CREATE_ENTRY: {
        const response = await JournalApi.createEntry(payload);
        this._assertSameSession(); // the answer is for whoever this sync started for
        await this._handleCreateSuccess(operation, response.serverId, payload, response.data?.resolvedAudience);
        await SyncQueue.markCompleted(operation.id, { serverId: response.serverId });
        break;
      }

      case SyncOperationType.UPDATE_ENTRY: {
        // Without a server id there is nothing to update: the entry has never been
        // created remotely, so a PUT goes to a path that does not accept one and comes
        // back 405. Its pending create carries the change instead, now that the push
        // reads the row fresh.
        const serverId = operation.serverId || currentEntry?.serverId;
        if (!serverId) {
          console.log('[SyncEngine] Skipping update for an entry not yet on the server:', operation.entityId);
          await SyncQueue.markCompleted(operation.id);
          break;
        }

        const response = await JournalApi.updateEntry(
          serverId,
          payload,
          payload.updatedAt || operation.data?.updated_at
        );
        this._assertSameSession();
        
        if (response.type === 'conflict') {
          await this._handleConflict(operation, response);
        } else {
          await this._handleUpdateSuccess(operation, payload, response);
          await SyncQueue.markCompleted(operation.id);
        }
        break;
      }

      case SyncOperationType.DELETE_ENTRY: {
        await JournalApi.deleteEntry(operation.serverId);
        this._assertSameSession();
        await SyncQueue.markCompleted(operation.id);
        break;
      }

      default:
        throw new Error(`Unknown operation type: ${operation.type}`);
    }
  }

  /**
   * Handle successful entry creation
   */
  async _handleCreateSuccess(operation, serverId, sent = null, resolvedAudience = undefined) {
    // Update local entry with server ID (direct write, no re-enqueue)
    await JournalRepository.markSynced(operation.entityId, serverId);

    const named = await this._settleNamedAudience(operation.entityId, sent, resolvedAudience);

    this._emit(SyncEvent.ENTRY_SYNCED, {
      localId: operation.entityId,
      serverId,
      action: 'created',
      ...named,
    });
  }

  /**
   * 065: a memory sent with a named audience (Close family) comes back with the people the server
   * chose. Records them as `custom` plus those ids and clears the pending kind -- on the batch
   * route and the single-item one alike -- and tells the person who received it. Returns
   * `{ resolvedAudience }` (the people with their display names) when it did.
   *
   * A reply with no usable `resolvedAudience` (an older server, or a person named without an id)
   * is the fail-closed case: the memory is already synced, so the kind is cleared rather than left
   * to be re-applied by a later edit, the memory stays private, and the person is told nobody
   * received it. A FAILED send never gets here -- it stays unsynced with the kind pending and is
   * retried. A newer pick made while the push was in flight is left alone and not announced. A
   * memory that was sent with no named audience is never touched here (FR-014).
   */
  async _settleNamedAudience(localId, sent, resolvedAudience) {
    const sentKind = sent?.pendingAudienceKind || sent?.pending_audience_kind;
    if (!sentKind) return {};
    if (Array.isArray(resolvedAudience)) {
      if (await JournalRepository.applyResolvedAudience(localId, sentKind, resolvedAudience)) {
        await this._noteShareOutcome(localId, resolvedAudience);
        return { resolvedAudience };
      }
      // Not stored as given: a newer pick (left alone, silent) or a person with no id. The server
      // did resolve these people, so the person is never told "nobody"; the kind is dropped and
      // the memory stays private here (fail closed).
      if (await JournalRepository.clearPendingAudienceKind(localId, sentKind)) {
        await this._noteShareOutcome(localId, resolvedAudience);
      }
      return {};
    }
    if (await JournalRepository.clearPendingAudienceKind(localId, sentKind)) {
      await this._noteShareOutcome(localId, []);
    }
    return {};
  }

  /**
   * 065 FR-010 / FR-012: remember who a Close family memory reached (or that nobody did). Shown
   * once, combined, by `_flushShareNotices` at the end of the push (or pull), so an offline
   * reconnect that sends several memories raises one message, not a stack of dialogs.
   */
  async _noteShareOutcome(localId, people) {
    let label = '';
    try {
      label = shareLabelOf(await JournalRepository.getByLocalId(localId));
    } catch (error) {
      console.warn('[SyncEngine] Could not label a memory for the sharing message:', error);
    }
    this._shareOutcomes.push({ label, people });
  }

  /** Show the collected outcomes as ONE message, using the app's own alert. */
  async _flushShareNotices() {
    const outcomes = this._shareOutcomes;
    this._shareOutcomes = [];
    if (outcomes.length === 0) return;
    // Never show one person's message (it names their memories) under another's session.
    try {
      this._assertSameSession();
    } catch (error) {
      if (error instanceof SessionChangedError) return;
      throw error;
    }
    const message = outcomes.length === 1
      ? sharedWithMessage(outcomes[0].people)
      : outcomes.map((o) => `${o.label ? `${o.label}: ` : ''}${sharedWithMessage(o.people)}`).join('\n');
    const title = outcomes.length === 1 && outcomes[0].people.length === 0 ? 'Not shared' : 'Sharing';
    try {
      Alert.alert(title, message);
    } catch (error) {
      console.warn('[SyncEngine] Could not show the sharing message:', error);
    }
  }

  /**
   * Handle successful entry update
   *
   * @param {object} operation - The queued UPDATE_ENTRY operation
   * @param {object|null} [sent] - What this push actually sent (for the audience-changed check)
   * @param {object|null} [response] - The server's own reply, when there is one to apply back
   *   onto the row (`JournalApi.updateEntry`'s `{ type, data }`). The single-operation path's
   *   `data` is the full entry, with `resolvedAudience` (065) alongside it; `BatchSyncResponse.
   *   Updated` carries no entry fields at all, so the batch path calls this with
   *   `{ resolvedAudience }` only, and the full-entry apply below does not run.
   */
  async _handleUpdateSuccess(operation, sent = null, response = null) {
    await JournalRepository.markSynced(operation.entityId);

    // 048 R4: the push carried "the person picked a different audience", and the server has now
    // heard it. Cleared only while the stored audience is still the one that was sent.
    if (sent?.audienceChanged === true || sent?.audience_changed === 1) {
      // 058: and the list it carried -- another list picked meanwhile is another audience.
      await JournalRepository.clearAudienceChanged(
        operation.entityId,
        sent.visibility,
        sent.sharedWith === undefined ? undefined : (sent.sharedWith ?? null),
      );
    }

    // 067 (data-model.md, research R2): "the server's answer replaces the local row" -- a piece
    // place equal to the old memory place moves SERVER-SIDE in this same update, which the phone
    // could not have computed itself, so only the server's own reply can be trusted for it.
    // `response.data` is the full entry as the server now holds it (contracts/api.md: "the
    // updated memory, as today"), never a partial -- so every field below is applied
    // unconditionally rather than guarded on "did this edit touch it", the same "rebuild
    // unconditionally" rule CLAUDE.md gives for every other derived copy. Only the
    // single-operation path's reply carries one; the batch path's `{ resolvedAudience }` has no
    // `data`, so this is skipped there and the full entry is left to the next pull.
    if (response?.data) {
      const server = response.data;
      await JournalRepository.applyServerUpdate(operation.entityId, {
        contentBlocks: server.contentBlocks,
        // `JournalEntryResponse.location` only ever carries `{lat, lng, name, reported}` --
        // city/region/country/countryCode live nested under `reported`, never flat, and
        // `applyServerUpdate` -> `DatabaseService.updateEntry` reads those four flat. Passing
        // `server.location` straight through nulled every one of them on this path (found in
        // review): `_locationFromServer` is the one place that unwraps `reported` (or, when the
        // reply carries none, falls back to `sent.location` -- the local row's OWN pre-push
        // value -- exactly when the coordinates did not move), the same fold `_processServerEntry`
        // already applies on every ordinary pull. `sent` is the local row as it stood for this
        // push (built in `_processSingleOperation` from the pre-push read), never re-fetched.
        location: this._locationFromServer(server.location, sent?.location),
        visibility: server.visibility,
        sharedWith: server.sharedWith,
        updatedAt: server.updatedAt,
        narratorName: server.storyOf?.name ?? null,
        date: server.date,
        datePrecision: server.datePrecision,
        // Absent on the wire means "no time" here, exactly as it does on `createFromServer` and
        // the pull path -- this is the full post-update entry, not a PATCH request, where absence
        // instead means "unchanged" (`UpdateSyncEntry.TimeOfDay`'s own distinction).
        time: timeOfDayFromWire(server.timeOfDay ?? null),
      });
    }

    // 065: the resolved audience lives on `response.data` for the single-operation path
    // (alongside the full entry above) and on `response` itself for the batch path, which has
    // no `data` at all -- so both are read, in that order.
    const resolvedAudience = response?.data?.resolvedAudience ?? response?.resolvedAudience;
    const named = await this._settleNamedAudience(operation.entityId, sent, resolvedAudience);

    this._emit(SyncEvent.ENTRY_SYNCED, {
      localId: operation.entityId,
      serverId: operation.serverId,
      action: 'updated',
      ...named,
    });
  }

  /**
   * Handle sync conflict
   */
  async _handleConflict(operation, response) {
    const localEntry = await JournalRepository.getByLocalId(operation.entityId);
    
    const conflict = {
      type: 'update_update',
      localEntry,
      serverEntry: response.serverVersion,
      localModified: localEntry.updatedAt,
      serverModified: response.serverVersion.updatedAt,
    };

    const resolution = await ConflictResolver.resolveConflict(conflict);

    if (resolution.result === ResolutionResult.REQUIRES_MANUAL) {
      await SyncQueue.markConflict(operation.id, {
        serverVersion: response.serverVersion,
        resolution: resolution,
      });
    } else if (resolution.action === 'push_local' || resolution.action === 'push_merged') {
      // Need to retry the push
      // Reset operation to pending
      await SyncQueue.markFailed(operation.id, 'Conflict resolved, needs retry');
    } else {
      // Server version accepted
      await SyncQueue.markCompleted(operation.id);
      // 065: accepting the server's copy drops a Close family pick still waiting to be resolved
      // (applyServerUpdate clears it); the memory is not shared with that family, so say so.
      if (resolution.action === 'accept_server' && localEntry?.pendingAudienceKind) {
        await this._noteShareOutcome(operation.entityId, []);
      }
    }

    this._emit(SyncEvent.CONFLICT, {
      localId: operation.entityId,
      serverId: operation.serverId,
      resolution: resolution.result,
    });
  }

  /**
   * Pull remote changes from server
   */
  async _pullRemoteChanges() {
    const result = { count: 0, conflicts: 0 };

    // Get last sync timestamp
    const lastSyncMeta = await DatabaseService.getSyncMetadata('last_pull_timestamp');
    const lastPullTimestamp = lastSyncMeta?.value || null;

    console.log('[SyncEngine] Pulling changes since:', lastPullTimestamp);

    this._assertSameSession();
    try {
      const changes = await JournalApi.getChanges(lastPullTimestamp);
      // After the answer too, not only before the call: an answer for the person whose session
      // ended must never be written into the next person's store (042-Q1 item 4).
      this._assertSameSession();

      // Process new/updated entries
      for (const serverEntry of changes.entries) {
        this._assertSameSession();
        await this._processServerEntry(serverEntry);
        result.count++;
      }

      // Process deletions
      for (const deletedId of changes.deletedIds) {
        this._assertSameSession();
        const localEntry = await JournalRepository.getByServerId(deletedId);
        if (localEntry) {
          await JournalRepository.hardDelete(localEntry.localId);
          result.count++;
        }
      }

      // Update last pull timestamp
      this._assertSameSession();
      if (changes.serverTimestamp) {
        await DatabaseService.setSyncMetadata('last_pull_timestamp', changes.serverTimestamp);
      }

      console.log('[SyncEngine] Pulled', result.count, 'changes');
    } catch (error) {
      console.error('[SyncEngine] Pull failed:', error);
      throw error;
    } finally {
      // Shown, or dropped when the session changed (checked inside) -- never carried to the next sync.
      await this._flushShareNotices();
    }

    return result;
  }

  /**
   * Fold the server's `location.reported` into the local location shape (030 T027 follow-up).
   * Values are taken exactly as received. Without `reported` (older Hub, coarsened view)
   * nothing is invented: the local four fields are kept when the position is unchanged and
   * cleared when it moved -- the same rule the server applies.
   */
  _locationFromServer(serverLocation, localLocation) {
    if (!serverLocation) return serverLocation;
    const { reported, ...position } = serverLocation;
    const fields = ['city', 'region', 'country', 'countryCode'];
    const source = reported
      || (localLocation && localLocation.lat === position.lat && localLocation.lng === position.lng
        ? localLocation
        : null);
    if (!source) return position;
    for (const f of fields) {
      if (source[f] !== undefined && source[f] !== null) position[f] = source[f];
    }
    return position;
  }

  /**
   * Store one server copy of a memory exactly as a pull would (046 `openMemoryToWrite`): a new
   * memory is created locally, a stored one is updated by the pull's own rules (held entries
   * and conflicts included). One door, so a memory fetched to write on lands the same way as
   * one that arrived by sync.
   */
  async storeServerEntry(serverEntry) {
    await this._processServerEntry(serverEntry);
  }

  /**
   * Process a server entry during pull
   */
  async _processServerEntry(serverEntry) {
    // The /journals/changes payload is already camelCase and matches what the
    // repository expects (id, userId, date, contentBlocks[], location, ...).
    // Do NOT route it through JournalApi.formatEntryFromApi() — that produces
    // snake_case keys (server_id, journal_id, content_blocks) the repository
    // does not read, which would store malformed entries.
    const defaultJournalId = await SettingsService.getDefaultJournalId();
    const mapped = {
      ...serverEntry,
      // The mobile app shows a single default journal. Force pulled entries onto
      // it so they always match what JournalScreen queries (the bootstrap adopts
      // the server journal id as the default, so these usually coincide).
      journalId: defaultJournalId || serverEntry.journalId,
    };

    // Check if we have this entry locally
    const localEntry = await JournalRepository.getByServerId(serverEntry.id);

    // 030: the server's `location.reported` comes back onto the phone's own four fields.
    mapped.location = this._locationFromServer(mapped.location, localEntry?.location);

    if (!localEntry) {
      // New entry from server - create locally
      await JournalRepository.createFromServer(mapped);
      return;
    }

    // An entry this feature is holding (unsent, media still uploading) keeps its local blocks:
    // overwriting it would lose the photo reference. Every other entry takes the usual path.
    if (localEntry.syncStatus !== SyncStatus.SYNCED && this._isHeldEntry(localEntry)) return;

    // Check for conflict
    const conflict = ConflictResolver.detectConflict(localEntry, serverEntry);

    if (conflict) {
      const resolution = await ConflictResolver.resolveConflict(conflict);
      
      if (resolution.result === ResolutionResult.REQUIRES_MANUAL) {
        // Leave entry as is, user will resolve
        return;
      }
      // 065: accepting the server's copy dropped a Close family pick still waiting; say so.
      if (resolution.action === 'accept_server' && localEntry.pendingAudienceKind) {
        await this._noteShareOutcome(localEntry.localId, []);
      }
    } else if (localEntry.pendingAudienceKind && localEntry.syncStatus !== SyncStatus.SYNCED) {
      // 065: a plain echo of what was already pushed must not overwrite a row whose Close family
      // pick is still waiting to be sent.
      return;
    }

    // Update local entry with server data (direct write, no re-enqueue)
    if (localEntry.syncStatus === SyncStatus.SYNCED || !conflict) {
      await JournalRepository.applyServerUpdate(localEntry.localId, {
        contentBlocks: mapped.contentBlocks,
        location: mapped.location,
        visibility: mapped.visibility,
        // 058: the server's list travels with its word; `applyServerUpdate` keeps it only
        // with `custom` and clears it under any other word.
        sharedWith: mapped.sharedWith,
        // The server's own last-save time, which `createFromServer` records for a memory
        // arriving for the first time and this records for every later copy of one. It is the
        // reference the read-time piece-ordering rule compares a capture moment against
        // (FR-029, research R2), so a copy that updated everything except this would leave
        // the ordering judged against whatever the memory arrived with.
        updatedAt: mapped.updatedAt,
        // 053 T024: kept in step with whatever storyOf this later copy carries, same as
        // createFromServer. Null when this copy carries no narrator.
        narratorName: mapped.storyOf?.name ?? null,
        // 067 (Task 36's erasure-risk concern): the server's own time of day, round-tripped on
        // every incremental pull the same way date_precision already is on createFromServer.
        // Without this, an unrelated LOCAL edit of this same memory later resends whatever is
        // sitting in the row -- and a row this pull never reached would resend a stale NULL and
        // erase a time set on the web (UpdateSyncEntry.TimeOfDay's own warning).
        time: timeOfDayFromWire(mapped.timeOfDay ?? null),
      });
    }
  }

  /**
   * Upload pending media files
   */
  /**
   * Queue any media an entry holds that has not been uploaded and is not already queued.
   *
   * Queueing happens when an entry is created, so anything created while that path was
   * broken -- which it was, for every entry ever made with a photo -- has media on disk
   * that nothing will ever pick up. Fixing the creation path only helps entries made
   * afterwards; these would sit unsynced forever with no indication why.
   *
   * Re-walked on every sync rather than run once. It is cheap, the insert ignores
   * duplicates, and a one-shot migration would miss anything left behind by a future gap
   * of the same kind.
   */
  async _backfillMediaQueue() {
    try {
      // Pending and failed entries: exactly the ones that have not made it to the server,
      // which is where unqueued media will be.
      const candidates = await DatabaseService.getPendingSyncEntries();

      for (const entry of candidates) {
        await JournalService._queueMediaForUpload(entry);
      }

      if (candidates.length > 0) {
        console.log('[SyncEngine] Backfilled media queue from', candidates.length, 'entries');
      }
    } catch (error) {
      // Never fail a sync over this; the upload step below simply finds nothing.
      console.warn('[SyncEngine] Media backfill failed:', error?.message);
    }
  }

  /**
   * Write an uploaded url onto the media item inside its entry, and re-queue the entry.
   *
   * Matched on file path rather than id: media saved before ids were assigned carries a
   * synthesised one, and the path is the field that is always present and always unique
   * within an entry.
   */
  async _applyUploadedMediaToEntry(media, uploadResult) {
    const entryLocalId = media.entry_id;
    if (!entryLocalId) return;

    const entry = await DatabaseService.getEntryByLocalId(entryLocalId);
    if (!entry) return;

    let changed = false;

    const contentBlocks = (entry.contentBlocks || []).map((block) => {
      if (!Array.isArray(block?.media)) return block;

      const items = block.media.map((item) => {
        const localPath = item?.localPath || item?.uri;
        if (localPath !== media.local_uri) return item;

        changed = true;
        const { uploadFailed, missingFile, ...rest } = item; // it uploaded: no label
        return {
          ...rest,
          // The server's id, never the local one (007 R12). _uploadPendingMedia refuses
          // an upload that returned none, so this is always set by the time it runs.
          id: uploadResult.mediaId,
          mediaId: uploadResult.mediaId,
          serverUrl: uploadResult.url,
          url: uploadResult.url,
          thumbnailUrl: uploadResult.thumbnailUrl || item.thumbnailUrl,
          displayUrl: uploadResult.displayUrl || item.displayUrl,
        };
      });

      return { ...block, media: items };
    });

    if (!changed) return;

    // Marked pending again so the entry is pushed with the url it now carries. Without
    // this the entry keeps whatever it was pushed with the first time.
    await DatabaseService.updateEntry(entryLocalId, {
      contentBlocks,
      syncStatus: 'pending',
    });

    // Only when the entry exists remotely. If it does not, its create is still queued and
    // will now pick up these blocks when it reads the row at push time -- enqueueing an
    // update would PUT to a path with no id behind it and take a 405.
    if (entry.serverId) {
      await SyncQueue.enqueue({
        type: SyncOperationType.UPDATE_ENTRY,
        entityId: entryLocalId,
        serverId: entry.serverId,
        data: { ...entry, contentBlocks },
      });
    }
  }

  async _uploadPendingMedia() {
    const result = { uploaded: 0, failed: 0 };

    await this._backfillMediaQueue();

    // Get pending media from queue
    const mediaQueue = await DatabaseService.getMediaQueue();
    // 'failed' included deliberately. A failed upload used to be terminal: the filter took
    // only 'pending', so anything rejected once was never offered again -- and every upload
    // was rejected while the request contract was wrong, leaving a queue of files that
    // would never be retried no matter how many syncs ran.
    //
    // 'uploading' too: that status is written before the attempt, so an app closed
    // mid-upload leaves items stranded in it forever.
    const RETRYABLE = ['pending', 'failed', 'uploading'];
    const pending = mediaQueue.filter(m => RETRYABLE.includes(m.status));

    if (pending.length === 0) {
      return result;
    }

    console.log('[SyncEngine] Uploading', pending.length, 'media files');

    for (const media of pending) {
      this._assertSameSession(); // outside the per-file try, so it stops the loop
      try {
        // Mark as uploading
        await DatabaseService.updateMediaQueueItem(media.id, { status: 'uploading' });

        // Upload
        const uploadResult = await MediaApi.uploadMedia({
          localUri: media.local_uri,
          type: media.media_type,
          entryId: media.entry_id,
          filename: media.filename,
        });
        // The answer belongs to whoever this sync started for, and no wipe may have begun since.
        this._assertSameSession();

        // No media id means nothing the entry can safely reference (007 R12). Failed, not
        // completed: it is retried, and the entry stays held until an upload returns one.
        if (!uploadResult?.mediaId) {
          throw new Error('Upload returned no media id');
        }

        // Mark as completed
        await DatabaseService.updateMediaQueueItem(media.id, {
          status: 'completed',
          server_url: uploadResult.url,
          server_id: uploadResult.mediaId,
        });

        // Put the url on the entry itself. Recording it only in the queue left the entry
        // still pointing at a local file path, so it was pushed referencing something no
        // other device can read -- the phone reported everything synced and the web app
        // showed entries with no pictures in them.
        await this._applyUploadedMediaToEntry(media, uploadResult);

        result.uploaded++;
        this._emit(SyncEvent.MEDIA_UPLOADED, {
          localUri: media.local_uri,
          serverUrl: uploadResult.url,
        });

      } catch (error) {
        if (isSessionChange(error)) throw error;
        console.error('[SyncEngine] Media upload failed:', media.id, error);
        await DatabaseService.updateMediaQueueItem(media.id, {
          status: 'failed',
          error: error.message,
        });
        result.failed++;
      }
    }

    return result;
  }

  // ============================================================
  // Auto Sync
  // ============================================================

  /**
   * Start automatic background sync
   */
  startAutoSync() {
    if (this._syncInterval) return;

    console.log('[SyncEngine] Starting auto sync every', this._config.autoSyncInterval / 1000, 's');

    this._syncInterval = setInterval(() => {
      if (this._appState === 'active') {
        this.sync().catch(e => console.log('[SyncEngine] Auto sync failed:', e.message));
      }
    }, this._config.autoSyncInterval);
  }

  /**
   * Stop automatic sync
   */
  stopAutoSync() {
    if (this._syncInterval) {
      clearInterval(this._syncInterval);
      this._syncInterval = null;
      console.log('[SyncEngine] Auto sync stopped');
    }
  }

  /**
   * Configure sync engine
   */
  configure(config) {
    Object.assign(this._config, config);
    console.log('[SyncEngine] Configuration updated:', this._config);
  }

  // ============================================================
  // Event Handlers
  // ============================================================

  _onOnline() {
    console.log('[SyncEngine] Network came online');
    this._updateState();
    
    // Trigger sync when coming online
    this.sync().catch(e => console.log('[SyncEngine] Online sync failed:', e.message));
  }

  _onOffline() {
    console.log('[SyncEngine] Network went offline');
    this._updateState();
  }

  _onAppStateChange(nextState) {
    const previousState = this._appState;
    this._appState = nextState;

    console.log('[SyncEngine] App state changed:', previousState, '->', nextState);

    if (nextState === 'active' && previousState === 'background') {
      if (this._config.syncOnAppResume) {
        this.sync().catch(e => console.log('[SyncEngine] Resume sync failed:', e.message));
      }
    }
  }

  // ============================================================
  // Event Emitter
  // ============================================================

  /**
   * Subscribe to sync events
   * @param {function} callback - Event handler(event, data)
   * @returns {function} Unsubscribe function
   */
  addListener(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  /**
   * Subscribe to specific event type
   */
  on(eventType, callback) {
    const handler = (event, data) => {
      if (event === eventType) callback(data);
    };
    this._listeners.add(handler);
    return () => this._listeners.delete(handler);
  }

  _emit(event, data = {}) {
    this._listeners.forEach(callback => {
      try {
        callback(event, data);
      } catch (error) {
        console.error('[SyncEngine] Listener error:', error);
      }
    });
  }

  // ============================================================
  // Sync Status Helpers
  // ============================================================

  /**
   * Get overall sync status for UI
   */
  async getSyncStatus() {
    const state = this.getState();
    const queueStats = await SyncQueue.getStats();
    const networkStatus = await NetworkMonitor.getNetworkStatus();

    return {
      state,
      lastSync: this._lastSyncTime,
      pending: queueStats.pending + queueStats.inProgress,
      failed: queueStats.failed,
      conflicts: queueStats.conflict,
      network: networkStatus,
      canSync: networkStatus.canSync && state !== SyncState.DISABLED,
    };
  }

  /**
   * Force retry all failed operations
   */
  async retryFailed() {
    await SyncQueue.resetFailedOperations();
    return this.sync();
  }
}

// Export singleton instance
export const SyncEngine = new SyncEngineClass();
export default SyncEngine;
