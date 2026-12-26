/**
 * ScreenStylesService (082 T002): the account's per-screen styles -- today only the Places
 * screen style (`classic` | `tree` | `cards`) -- read from `placesStyle` on
 * `GET /settings/appearance` and saved through `PUT /settings/appearance/screen-styles`.
 *
 * Kept apart from `LookService`, whose normaliser drops fields it does not know. Own cache key,
 * and the cache is `{ ownerUserId, style }`: it is used only when the owner matches, and is
 * emptied by `SyncBootstrap` on sign-out and account switch (`clear()`).
 *
 * null, missing or unknown (an older app, a style later removed) always reads as Classic.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { SettingsApi } from '../api/SettingsApi';
import { SettingsService } from './SettingsService';

export const STYLE_CACHE_KEY = '@footprint/screen_styles';

export const PLACES_STYLES = Object.freeze({ CLASSIC: 'classic', TREE: 'tree', CARDS: 'cards' });
export const DEFAULT_PLACES_STYLE = PLACES_STYLES.CLASSIC;
const KNOWN = new Set(Object.values(PLACES_STYLES));

export function normalizePlacesStyle(value) {
  return typeof value === 'string' && KNOWN.has(value) ? value : DEFAULT_PLACES_STYLE;
}

class ScreenStylesServiceClass {
  constructor() {
    this._cache = null; // { ownerUserId, style }
    this._listeners = new Set();
    // Bumped by clear(): an answer started before a clear belongs to a previous account.
    this._generation = 0;
  }

  /** The cached style for this owner; Classic when none or when the cache is another account's. */
  getCachedPlacesStyle(ownerUserId) {
    if (this._cache && ownerUserId && this._cache.ownerUserId === ownerUserId) {
      return this._cache.style;
    }
    return DEFAULT_PLACES_STYLE;
  }

  /** Load the persisted cache into memory (after an app restart). Never throws. */
  async loadCached() {
    if (this._cache) return;
    try {
      const stored = await AsyncStorage.getItem(STYLE_CACHE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.ownerUserId) {
          this._cache = { ownerUserId: parsed.ownerUserId, style: normalizePlacesStyle(parsed.style) };
        }
      }
    } catch (error) {
      console.warn('[ScreenStylesService] Could not read the cached style:', error?.message);
    }
  }

  /**
   * Ask the server which Places style the account chose. Never throws: a failure returns the
   * cached style (Classic when none). An answer that arrives after the signed-in account changed
   * (or after `clear()`) is ignored -- not cached, not returned as this owner's style.
   */
  async fetchPlacesStyle(ownerUserId) {
    const generation = this._generation;
    try {
      const appearance = await SettingsApi.getAppearance();
      const style = normalizePlacesStyle(appearance?.placesStyle);
      if (!(await this._isStillCurrent(ownerUserId, generation))) {
        return DEFAULT_PLACES_STYLE;
      }
      await this._store(ownerUserId, style);
      return style;
    } catch (error) {
      console.warn('[ScreenStylesService] Could not fetch the Places style:', error?.message);
      await this.loadCached();
      return this.getCachedPlacesStyle(ownerUserId);
    }
  }

  /**
   * Save the Places style. THROWS on failure (the caller tells the user) and leaves the cache as
   * it was, so the previous style stays. On success caches what the server answered.
   */
  async savePlacesStyle(ownerUserId, style) {
    const generation = this._generation;
    const answer = await SettingsApi.updateScreenStyles(style);
    const saved = normalizePlacesStyle(answer?.placesStyle);
    if (await this._isStillCurrent(ownerUserId, generation)) {
      await this._store(ownerUserId, saved);
    }
    return saved;
  }

  /** Subscribe to the style changing (fetch or save). Returns an unsubscribe function. */
  addListener(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  /** Forget everything (sign-out, account switch). Never throws; listeners are told Classic. */
  async clear() {
    this._generation += 1;
    this._cache = null;
    try {
      await AsyncStorage.removeItem(STYLE_CACHE_KEY);
    } catch (error) {
      console.warn('[ScreenStylesService] Could not remove the cached style:', error?.message);
    }
    this._notify(DEFAULT_PLACES_STYLE);
  }

  async _isStillCurrent(ownerUserId, generation) {
    if (generation !== this._generation) return false;
    try {
      const current = await SettingsService.getUserId();
      // Unknown current user (not recorded yet) is not evidence of a different account.
      return !current || current === ownerUserId;
    } catch {
      return true;
    }
  }

  async _store(ownerUserId, style) {
    this._cache = { ownerUserId, style };
    try {
      await AsyncStorage.setItem(STYLE_CACHE_KEY, JSON.stringify(this._cache));
    } catch (error) {
      console.warn('[ScreenStylesService] Could not persist the style:', error?.message);
    }
    this._notify(style);
  }

  _notify(style) {
    this._listeners.forEach((callback) => {
      try {
        callback(style);
      } catch (error) {
        console.warn('[ScreenStylesService] A listener threw:', error?.message);
      }
    });
  }
}

export const ScreenStylesService = new ScreenStylesServiceClass();
export default ScreenStylesService;
