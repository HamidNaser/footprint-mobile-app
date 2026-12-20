/**
 * LookService (073 T007): the account's journal look -- journalType, backgroundId, font,
 * textSize, textColour -- read from `GET /settings/appearance` (`SettingsApi.getAppearance`)
 * and cached so the Journal screen is never blocked waiting on the network (FR-006). Read-only:
 * the save side (`PUT /settings/appearance/look`) belongs to a later task.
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
   * Subscribe to the look changing -- a successful `getLook()`/`getCachedLook()`, or a future
   * `setLook()`-style save (T013). Fires with the new look each time it actually changes the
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
