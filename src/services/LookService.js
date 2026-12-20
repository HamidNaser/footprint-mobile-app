/**
 * LookService (073 T007): the account's journal look -- journalType, backgroundId, font,
 * textSize, textColour -- read from `GET /settings/appearance` (`SettingsApi.getAppearance`)
 * and cached so the Journal screen is never blocked waiting on the network (FR-006), and saved
 * back through `PUT /settings/appearance/look` (`SettingsApi.updateLook`) by `saveLook` (T013),
 * which is the only writer.
 *
 * NOT the phone's own White/Dark theme -- that is `SettingsService`'s `theme` (feature 059,
 * AsyncStorage key `@footprint/theme`), explicitly never sent to the server. This is the
 * ACCOUNT's journal look, read from the server: a completely separate, new concept.
 *
 * `font`, `textSize` and `textColour` come back `null` from the server when the account has
 * never chosen one; consumers (T008/T009) read `null` as "use today's rendering defaults".
 * With no cached answer and no successful fetch yet -- first run, offline before sign-in's
 * first fetch lands -- every field reads as that same `null`: "use today's rendering
 * defaults" across the board, since there is nothing else to show for `journalType`/
 * `backgroundId` either.
 *
 * ⚠ **The cache belongs to an account, and this module cannot tell when the account changes.**
 * It is a singleton with one unkeyed AsyncStorage key, and the bundle outlives a sign-out -- so
 * emptying it is `SyncBootstrap`'s job, from the two wipes it already owns (sign-out and account
 * switch), through `clear()` below. See that method for what went wrong without it.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { SettingsApi } from '../api/SettingsApi';

const CACHE_KEY = '@footprint/journal_look';

/** No cache, no successful fetch yet: every field reads as "use today's rendering defaults". */
export const DEFAULT_LOOK = Object.freeze({
  journalType: null,
  backgroundId: null,
  font: null,
  textSize: null,
  textColour: null,
});

function normalize(look) {
  return {
    journalType: look?.journalType ?? null,
    backgroundId: look?.backgroundId ?? null,
    font: look?.font ?? null,
    textSize: look?.textSize ?? null,
    textColour: look?.textColour ?? null,
  };
}

class LookServiceClass {
  constructor() {
    // The last successful answer, resolved and held in memory so callers (the Journal screen,
    // T008/T009's theme module) can read it synchronously-ish -- after one initial async
    // load -- without re-touching AsyncStorage or the network on every render.
    this._memoryCache = null;
    // 073 T010 fix round 1 (C1/C2): who to tell when `_memoryCache` changes -- a successful
    // fetch, or a future save (T013) -- so a screen or card that read the cache before the fetch
    // landed is not stuck showing a stale (often still `DEFAULT_LOOK`) value forever. See
    // `useAccountLook` (`src/hooks/useAccountLook.js`), the one place this is consumed from React.
    this._listeners = new Set();
  }

  /**
   * Fetch the account's look. Never throws and never blocks the Journal on a slow or failing
   * network: any failure (offline, timeout, server error) returns the last cached answer
   * instead -- this session's if there is one, otherwise the one persisted from the last
   * session, otherwise the documented default (FR-006, FR-013's read half).
   *
   * A caller that has to know whether the answer really came from the server -- which is only
   * the screen that writes the look back -- wants `getLookWithSource()` below, which this is a
   * thin wrapper over.
   * @returns {Promise<{journalType: string|null, backgroundId: string|null, font: string|null, textSize: string|null, textColour: string|null}>}
   */
  async getLook() {
    return (await this.getLookWithSource()).look;
  }

  /**
   * The same read as `getLook()`, and the same single code path, but it also says **where the
   * answer came from** (final review, I1).
   *
   * `hasLook()` below answers "we hold *a* look". That is not the same question as "we have read
   * THIS account's CURRENT look", and the difference is a data-loss bug for the one screen that
   * writes the look back. A failed GET falls through to `getCachedLook()`, and a hit there calls
   * `_setCache` -- so a read *failing* is enough to make `hasLook()` true. Somebody who sets navy
   * on the web, whose phone's GET then 500s, and who changes only their font and taps Save, would
   * write last week's cached colour over this morning's navy, with nothing to recover it from.
   *
   * `fromServer` is `true` only when `GET /settings/appearance` actually answered on this call.
   * It is never `true` for a fallback, however good that fallback is -- a cache hit, last
   * session's persisted look, or the documented default all report `false`, because none of them
   * is evidence of what the account holds right now. `JournalLookScreen` holds Save on it.
   *
   * @returns {Promise<{look: object, fromServer: boolean}>}
   */
  async getLookWithSource() {
    try {
      const fetched = normalize(await SettingsApi.getAppearance());
      this._setCache(fetched);
      await this._persist(fetched);
      return { look: fetched, fromServer: true };
    } catch (error) {
      console.warn('[LookService] Could not fetch the look, using the last cached value:', error?.message);
      return { look: await this.getCachedLook(), fromServer: false };
    }
  }

  /**
   * Save the whole look to the account (073 T013, FR-010) through the five-field route
   * (`SettingsApi.updateLook`), then make it the look every open screen is drawing.
   *
   * Unlike `getLook`, this **does throw**: a save is a deliberate act with a Save button behind
   * it, and swallowing its failure would leave somebody looking at their old look with no idea
   * their choice went nowhere. The caller shows the message. Nothing is cached or persisted
   * unless the server actually accepted the write, so a refused save (a 400 `invalid_value`, a
   * 401, offline) changes nothing anywhere -- FR-013's "changing nothing" and FR-010's "nothing
   * on Cancel" are the same guarantee from two directions.
   *
   * What is cached is the server's own answer -- the saved five it returns -- not what was sent,
   * so a field the server normalised is what the rest of the app goes on to draw. `_setCache`
   * notifies every `addListener` subscriber (and therefore every `useAccountLook`), which is how
   * the Journal screen and its cards repaint the moment Save succeeds, with no refetch.
   *
   * @param {{ journalType: string, backgroundId: string, font: string, textSize: string, textColour: string|null }} look
   * @returns {Promise<{journalType: string|null, backgroundId: string|null, font: string|null, textSize: string|null, textColour: string|null}>}
   * @throws the `ApiError` from `ApiClient` -- `status` 400 with `data.reason` `'invalid_value'`
   *   for a value the server refuses, `code` `'OFFLINE'`/`'NETWORK_ERROR'` for no connection
   */
  async saveLook(look) {
    const saved = normalize(await SettingsApi.updateLook(look));
    this._setCache(saved);
    await this._persist(saved);
    return saved;
  }

  /**
   * The last known-good answer, without touching the network: this session's if there is one,
   * otherwise the one persisted from the last session, otherwise the documented default.
   * @returns {Promise<{journalType: string|null, backgroundId: string|null, font: string|null, textSize: string|null, textColour: string|null}>}
   */
  async getCachedLook() {
    if (this._memoryCache) {
      return this._memoryCache;
    }

    try {
      const stored = await AsyncStorage.getItem(CACHE_KEY);
      if (stored) {
        this._setCache(normalize(JSON.parse(stored)));
        return this._memoryCache;
      }
    } catch (error) {
      console.warn('[LookService] Could not read the cached look:', error?.message);
    }

    return DEFAULT_LOOK;
  }

  /**
   * The already-resolved in-memory cache, for a caller that needs the look synchronously (no
   * network, no AsyncStorage round trip) after `getLook()`/`getCachedLook()` has run once.
   * Before that first load it is the documented default, never `undefined`.
   *
   * A one-shot read: it does not itself notice a fetch that resolves later. A caller that needs
   * to react to that (any screen or card drawing from this look) wants `addListener` below, or
   * the `useAccountLook` hook built on it -- not a tighter poll of this method.
   * @returns {{journalType: string|null, backgroundId: string|null, font: string|null, textSize: string|null, textColour: string|null}}
   */
  getCachedLookSync() {
    return this._memoryCache ?? DEFAULT_LOOK;
  }

  /**
   * Whether this service has ever actually learned the account's look -- as opposed to handing
   * out `DEFAULT_LOOK` because it has nothing (073 T013 fix round 1, C1).
   *
   * **Why a caller needs to be able to tell.** `getLook()` never rejects: a server error, an
   * expired token or a cold start with nothing persisted all resolve with `DEFAULT_LOOK`, which
   * is indistinguishable from an account that has genuinely never chosen anything. For a screen
   * that only *draws* the look that is exactly right -- today's rendering, no error, no
   * spinner. For a screen that *writes* it back it is a data-loss bug waiting to happen: it
   * would save Events/Default/Medium/Black over a look somebody set on the web, having never
   * read it.
   *
   * True once any real answer has landed -- a successful fetch, a value read back from the last
   * session's persisted cache, or a successful `saveLook`; false again after `clear()`.
   * `_setCache` is the only writer of `_memoryCache` and is only ever called with one of those
   * three, never with `DEFAULT_LOOK`, which is what makes this exact rather than a guess.
   *
   * ⚠ **Not the question a writer should ask, and it was** (final review, I1). "We hold a look"
   * is weaker than "we have read this account's current look": a failed GET falls back on
   * `getCachedLook()`, and a hit there warms the cache, so a read *failing* turns this true.
   * `JournalLookScreen` held Save on this and therefore released it on a stale cache; it now
   * holds Save on `getLookWithSource().fromServer` instead. Nothing in the app reads this today
   * -- it stays because it is the honest answer to its own narrower question, and because
   * `clear()`'s own guarantee ("no look survives a sign-out") is stated in terms of it.
   * @returns {boolean}
   */
  hasLook() {
    return this._memoryCache !== null;
  }

  /**
   * Subscribe to the look changing -- a successful `getLook()`/`getCachedLook()`, or a
   * successful `saveLook()` (T013). Fires with the new look each time it actually changes the
   * cache, never on a failure that falls back to what was already held (nothing changed, so
   * nothing to tell anyone). Returns an unsubscribe function.
   *
   * One listener throwing never stops another from being notified, and never escapes back out
   * of whatever caused the notification (`getLook()` itself must still resolve normally).
   * @param {(look: object) => void} callback
   * @returns {() => void}
   */
  addListener(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  /**
   * Forget the account's look entirely -- in memory and on disk (final review, C1).
   *
   * **Why this has to exist.** This service is a module singleton (`export const LookService =
   * new LookServiceClass()`) holding one cache that is not keyed by anybody: `_memoryCache` in
   * the bundle, and the single key `@footprint/journal_look` on disk. The bundle is not reloaded
   * between accounts and `SettingsService.clearSettings()` only removes the keys in its own
   * `KEYS` map, which this one is not in -- so without this, the second person to sign in on a
   * phone read the first person's look, and the Journal look screen (whose `readState` was
   * seeded from `hasLook()`) treated that leftover as proof it had read *their* account, which
   * made a Save write the first person's look onto the second person's account.
   *
   * Called from `SyncBootstrap`'s two wipes -- `teardownLocalData` (sign-out) and
   * `ensureFreshLocalStore` (account switch) -- beside the drafts, the database and the
   * settings, which is where this app already empties per-account local state.
   *
   * **The subscriptions are kept, and every one of them is told.** Dropping them would leave a
   * screen that is still mounted holding a dead `useEffect` cleanup and no way to hear the next
   * account's fetch -- stuck on the previous look, which is the very thing this is for. Telling
   * them `DEFAULT_LOOK` instead repaints anything still open in today's plain rendering at once.
   * That notification is deliberately **not** routed through `_setCache`, which must stay the
   * only writer of `_memoryCache` and must never be called with `DEFAULT_LOOK` -- that invariant
   * is what makes `hasLook()` exact.
   *
   * Never throws: it is called on the way out of an account, and a sign-out that can be refused
   * by a failing `removeItem` leaves somebody signed in on a phone they are handing over. The
   * in-memory half is emptied first and unconditionally, because that is the half a screen reads.
   * @returns {Promise<void>}
   */
  async clear() {
    this._memoryCache = null;
    try {
      await AsyncStorage.removeItem(CACHE_KEY);
    } catch (error) {
      console.warn('[LookService] Could not remove the cached look:', error?.message);
    }
    this._listeners.forEach((callback) => {
      try {
        callback(DEFAULT_LOOK);
      } catch (error) {
        console.warn('[LookService] A look listener threw:', error?.message);
      }
    });
  }

  _setCache(look) {
    this._memoryCache = look;
    this._listeners.forEach((callback) => {
      try {
        callback(look);
      } catch (error) {
        console.warn('[LookService] A look listener threw:', error?.message);
      }
    });
  }

  async _persist(look) {
    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(look));
    } catch (error) {
      console.warn('[LookService] Could not persist the look:', error?.message);
    }
  }
}

export const LookService = new LookServiceClass();
export default LookService;
