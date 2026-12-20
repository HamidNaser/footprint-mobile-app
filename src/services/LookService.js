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
   * @returns {Promise<{journalType: string|null, backgroundId: string|null, font: string|null, textSize: string|null, textColour: string|null}>}
   */
  async getLook() {
    try {
      const fetched = normalize(await SettingsApi.getAppearance());
      this._setCache(fetched);
      await this._persist(fetched);
      return fetched;
    } catch (error) {
      console.warn('[LookService] Could not fetch the look, using the last cached value:', error?.message);
      return this.getCachedLook();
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
   * read it. `JournalLookScreen` holds its Save button on this.
   *
   * True once any real answer has landed -- a successful fetch, a value read back from the last
   * session's persisted cache, or a successful `saveLook`. `_setCache` is the only writer of
   * `_memoryCache` and is only ever called with one of those three, never with `DEFAULT_LOOK`,
   * which is what makes this exact rather than a guess.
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
