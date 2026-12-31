/**
 * Sync Bootstrap
 *
 * Single entry point that activates the offline-first sync stack once the user
 * is authenticated. It wires together the pieces that were previously built but
 * never connected:
 *   - DatabaseService (local SQLite)
 *   - ApiClient / NetworkMonitor (authenticated Hub access)
 *   - SyncEngine (push local -> server, pull server -> local)
 *
 * The local-first contract is preserved: the UI always reads/writes SQLite; this
 * only turns on the background sync loop. Every step is guarded so a failure here
 * can never break local journaling.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiClient } from '../api/ApiClient';
import { JournalApi } from '../api/JournalApi';
import { SyncEngine } from './SyncEngine';
import { NetworkMonitor } from './NetworkMonitor';
import { DatabaseService } from '../services/DatabaseService';
import { SettingsService } from '../services/SettingsService';
import * as CaptureDraftStore from '../services/CaptureDraftStore';
// 073, final review C1: the account's journal look is per-account local state too, and it lives
// in neither the database nor `SettingsService`'s keys -- it is a module singleton plus its own
// AsyncStorage key. Both wipes below clear it; see `LookService.clear`.
import { LookService } from '../services/LookService';
import { ScreenStylesService } from '../services/ScreenStylesService';

// 103 T004 retired the cover colour; versions before it stored the account's choice under this key.
// Removing it on sign-out and account switch leaves nothing of it on the phone.
const RETIRED_COVER_COLOUR_KEY = '@footprint/cover_colour';

/** Removes the key older versions stored the cover colour under. Never throws. */
async function clearRetiredCoverColour() {
  try {
    await AsyncStorage.removeItem(RETIRED_COVER_COLOUR_KEY);
  } catch (error) {
    console.warn('[SyncBootstrap] removing the retired cover colour key failed:', error?.message);
  }
}

let _started = false;
/** Bumped by every stopSync; a start that sees it change stops (042-Q1 item 4). */
let _epoch = 0;
/** The start in progress, if any: `{ epoch, promise }`. */
let _starting = null;

/**
 * Before a wipe (042-Q1 item 4): stop the sync in flight at its next check, then wait for it to
 * finish. Cancelling first makes the wait short and means a sync that outlives it still cannot
 * write into the wiped store. Never throws.
 */
async function settleRunningSync() {
  try {
    if (typeof SyncEngine.holdSyncs === 'function') SyncEngine.holdSyncs();
    else if (typeof SyncEngine.cancelRunningSync === 'function') SyncEngine.cancelRunningSync();
    if (typeof SyncEngine.settle === 'function') await SyncEngine.settle();
  } catch (error) {
    console.warn('[SyncBootstrap] waiting for the running sync failed:', error?.message);
  }
}

/**
 * Make the local default journal point at the user's server journal so that
 * entries pulled from the server (which carry the server journal id) line up
 * with what JournalScreen queries. Falls back to a local journal id if the
 * server has none yet.
 */
async function reconcileDefaultJournal() {
  try {
    const response = await JournalApi.listJournals();
    // The Hub may return an array, { journals: [...] }, or { items: [...] }.
    const journals = Array.isArray(response)
      ? response
      : response?.journals || response?.items || [];
    const serverJournal = journals[0];

    if (serverJournal?.id) {
      await SettingsService.setDefaultJournalId(serverJournal.id);
      console.log('[SyncBootstrap] Adopted server journal as default:', serverJournal.id);
      return;
    }
  } catch (error) {
    console.warn('[SyncBootstrap] listJournals failed:', error?.message);
  }

  // No server journal (or the call failed): make sure some default exists so
  // local journaling keeps working.
  const existing = await SettingsService.getDefaultJournalId();
  if (!existing) {
    await SettingsService.getOrCreateDefaultJournal();
  }
}

/**
 * Guarantee the local store belongs to the currently-authenticated user. If a
 * different account previously owned the on-device data, wipe it before syncing
 * so one user's journal can never bleed into another's session.
 *
 * Fails closed (feature 042, question 042-Q1 item 4): a sign-in that simply ran out now keeps
 * the phone's data, so this is the one barrier between the last person's kept memories and the
 * next person's account. An owner that cannot be read is treated as someone else (wipe), and a
 * wipe step that fails throws, so startSync stops and the owner stays the previous person; then
 * SyncEngine.sync() refuses every sync from any route (storeOwner.js) until a later start -- each
 * token change runs startSync again -- completes the wipe.
 */
async function ensureFreshLocalStore(userId) {
  if (!userId) return;
  let previousOwner = null;
  let ownerKnown = true;
  try {
    previousOwner = await SettingsService.getUserId();
  } catch (error) {
    ownerKnown = false;
    console.warn('[SyncBootstrap] could not read the local store owner; wiping it:', error?.message);
  }

  if (!ownerKnown || (previousOwner && previousOwner !== userId)) {
    console.log('[SyncBootstrap] Account switch (or unknown owner); clearing local data', {
      previousOwner,
      userId,
    });
    // A sync still running for the previous person finishes (or stops) first, so nothing of
    // theirs is written into the store after it is wiped.
    await settleRunningSync();
    // The unsaved memories first: they are the one piece of local data a *screen* reads
    // straight back and offers to save, so they are the one that cannot be left behind.
    // See `clearLocalDrafts`. Strict here, unlike sign-out: a failure must stop the sync.
    await CaptureDraftStore.clearAllDrafts();
    await DatabaseService.clearLocalData();
    // Drop the previous account's journal id + sync cursor as well.
    await SettingsService.clearSettings(true);
    // And their journal look (073, final review C1). `clearSettings` does not reach it -- it is
    // its own AsyncStorage key and its own in-memory singleton -- and a look left behind is read
    // by the next person's Journal and, worse, saved back onto their account by the Journal look
    // screen before their own read lands. `clear()` never throws, so it cannot strand a sign-in.
    await LookService.clear();
    // And their Places screen style (082): its own cache, same reasoning as the look.
    await ScreenStylesService.clear();
    await clearRetiredCoverColour();
  }
  // Record the current owner of the local store -- only once it is really theirs.
  await SettingsService.setUserId(userId);
}

/**
 * Start the sync stack. Safe to call multiple times.
 */
export async function startSync(userId) {
  if (_started) return;
  // One start at a time: a second call while one is running joins it rather than racing it
  // (042-Q1 item 4 -- two starts could otherwise release each other's wipe hold).
  if (_starting && _starting.epoch === _epoch) return _starting.promise;
  const epoch = _epoch;
  const promise = runStart(userId, epoch);
  _starting = { epoch, promise };
  try {
    await promise;
  } finally {
    if (_starting?.promise === promise) _starting = null;
  }
}

async function runStart(userId, epoch) {
  // A sign-out (stopSync) during any await below makes this start stale: it then releases no
  // hold, sets nothing and starts nothing, so it can neither lift a wipe's hold nor strand the
  // next sign-in behind `_started` (042-Q1 item 4).
  const stale = () => epoch !== _epoch;
  try {
    await DatabaseService.initialize();
    if (stale()) return;
    await ensureFreshLocalStore(userId);
    if (stale()) return;
    await ApiClient.initialize();
    await NetworkMonitor.initialize();
    await reconcileDefaultJournal();
    await SyncEngine.initialize();
    if (stale()) return;

    // A wipe (here, at sign-out, or on account deletion) holds every sync until the store is
    // confirmed to be this person's; only now may syncs start again.
    if (typeof SyncEngine.releaseSyncs === 'function') SyncEngine.releaseSyncs();
    _started = true;

    // Kick off an initial sync (pull is what populates a fresh device) then
    // keep syncing on the background interval.
    SyncEngine.sync().catch((error) =>
      console.warn('[SyncBootstrap] initial sync failed:', error?.message),
    );
    SyncEngine.startAutoSync();

    console.log('[SyncBootstrap] Sync started');
  } catch (error) {
    console.warn('[SyncBootstrap] start failed:', error?.message);
    if (!stale()) _started = false;
  }
}

/**
 * Stop the sync stack (on logout).
 */
export function stopSync() {
  _epoch += 1; // any start still running is now stale
  try {
    SyncEngine.stopAutoSync();
  } catch (error) {
    console.warn('[SyncBootstrap] stop failed:', error?.message);
  }
  _started = false;
}

/**
 * Let go of every unsaved memory -- the `capture_drafts` rows, the media under
 * `documentDirectory/capture-drafts/`, and the copies `CaptureDraftStore` holds in memory.
 *
 * Both wipe paths need it, and neither of them got it. `DatabaseService.clearLocalData()` drops
 * tables and knows nothing about the filesystem, and until this was written its table list was
 * seven names kept by hand that `capture_drafts` was never added to -- so a sign-out left one
 * person's unsaved note, photographs and voice clip on the phone, rows and media both. The next
 * person to sign in and tap **+** had every piece of it restored on screen by
 * `CaptureScreen`'s mount, with Save enabled, and saving it wrote the entry under *their* user
 * id. That is FR-014 ("an unsaved memory MUST remain private to the phone") inverted.
 *
 * The `edit` slot self-heals -- `CaptureDraftStore.load` discards an edit whose memory is no
 * longer in `journal_entries`, and the wipe takes those rows -- but the `new` slot has no memory
 * to check against and is the slot that always exists.
 *
 * Guarded and warned about rather than thrown, like every other step of a sign-out: a logout
 * that refuses to complete leaves the person signed in on a phone they are trying to hand over,
 * which is worse than a wipe that reports what it could not finish. It runs **before** the table
 * drop, so an in-flight draft write cannot land in the freshly-rebuilt table afterwards.
 */
async function clearLocalDrafts() {
  try {
    await CaptureDraftStore.clearAllDrafts();
  } catch (error) {
    console.warn('[SyncBootstrap] clearAllDrafts failed:', error?.message);
  }
}

/**
 * Tear down the local offline store on logout so the next account starts clean
 * and no journal data bleeds across sessions. Every step is guarded so logout
 * can never fail here.
 */
export async function teardownLocalData() {
  stopSync();
  await settleRunningSync();
  await clearLocalDrafts();
  // The account's journal look (073, final review C1), before the database step below: that step
  // can fail and return early (keeping the store owner on purpose), and the look must go either
  // way -- it belongs to the account being signed out of, not to the phone. `clear()` guards
  // itself and never throws, like every other step of a sign-out.
  await LookService.clear();
  await ScreenStylesService.clear(); // 082: the Places screen style belongs to the account too.
  await clearRetiredCoverColour();
  try {
    await DatabaseService.clearLocalData();
  } catch (error) {
    // Keep the settings -- the store owner above all. Clearing it would leave this person's rows
    // with no owner, and an ownerless store is one the next person syncs without a wipe
    // (042-Q1 item 4). With the owner kept, the next sign-in's account-switch check wipes it.
    console.warn('[SyncBootstrap] clearLocalData failed; keeping the store owner:', error?.message);
    return;
  }
  try {
    await SettingsService.clearSettings(true);
  } catch (error) {
    console.warn('[SyncBootstrap] clearSettings failed:', error?.message);
  }
}
