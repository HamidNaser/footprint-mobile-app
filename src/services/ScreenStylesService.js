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

/** The screens with a per-screen choice (084), in picker order (Places is separate). */
export const SCREEN_IDS = Object.freeze(['home', 'journal', 'family', 'friends', 'timeline', 'events']);
const SCREEN_VALUES = new Set(['classic', 'new']);

function normalizeScreenStyle(value) {
  return typeof value === 'string' && SCREEN_VALUES.has(value) ? value : 'classic';
}

function normalizeScreens(source) {
  const screens = {};
  SCREEN_IDS.forEach((id) => {
    screens[id] = normalizeScreenStyle(source?.[id]);
  });
  return screens;
}

class ScreenStylesServiceClass {
  constructor() {
    this._cache = null; // { ownerUserId, style }
    this._listeners = new Set();
    // Bumped by clear(): an answer started before a clear belongs to a previous account.
    this._generation = 0;
    // Bumped by a successful screen save: a fetch started before it carries older values.
    this._saveEpoch = 0;
    // True once the local read has finished (or a cache was stored / cleared).
    this._loaded = false;
  }

  /** Whether the local cache has been read, so a caller can avoid a Classic flash. */
  isLoaded() {
    return this._loaded;
  }

  /** The cached style of one screen for this owner; Classic when unknown or another account's. */
  getCachedScreenStyle(ownerUserId, screen) {
    if (this._cache && ownerUserId && this._cache.ownerUserId === ownerUserId) {
      return normalizeScreenStyle(this._cache.screens?.[screen]);
    }
    return 'classic';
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
    if (this._cache) {
      this._loaded = true;
      return;
    }
    try {
      const stored = await AsyncStorage.getItem(STYLE_CACHE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.ownerUserId) {
          this._cache = {
            ownerUserId: parsed.ownerUserId,
            style: normalizePlacesStyle(parsed.style),
            screens: normalizeScreens(parsed.screens),
          };
        }
      }
    } catch (error) {
      console.warn('[ScreenStylesService] Could not read the cached style:', error?.message);
    }
    this._loaded = true;
  }

  /**
   * Ask the server which Places style the account chose. Never throws: a failure returns the
   * cached style (Classic when none). An answer that arrives after the signed-in account changed
   * (or after `clear()`) is ignored -- not cached, not returned as this owner's style.
   */
  async fetchPlacesStyle(ownerUserId) {
    const generation = this._generation;
    const epoch = this._saveEpoch;
    try {
      const appearance = await SettingsApi.getAppearance();
      const style = normalizePlacesStyle(appearance?.placesStyle);
      if (!(await this._isStillCurrent(ownerUserId, generation))) {
        return DEFAULT_PLACES_STYLE;
      }
      if (epoch !== this._saveEpoch) {
        // A screen save finished while this was in flight: its answer is older than the save.
        return this.getCachedPlacesStyle(ownerUserId);
      }
      await this._store(ownerUserId, style, normalizeScreens({
        home: appearance?.homeStyle,
        journal: appearance?.journalStyle,
        family: appearance?.familyStyle,
        friends: appearance?.friendsStyle,
        timeline: appearance?.timelineStyle,
        events: appearance?.eventsStyle,
      }));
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

  /**
   * Save one screen's style. THROWS on failure, or when the answer does not echo the value (an
   * older server ignores the field), and leaves the cache as it was. On success replaces only
   * this screen's key, so saves of other screens, in flight or finished, are never undone.
   */
  async saveScreenStyle(ownerUserId, screen, value) {
    if (!SCREEN_IDS.includes(screen) || !SCREEN_VALUES.has(value)) {
      throw new Error(`Unknown screen style: ${screen}=${value}`);
    }
    const generation = this._generation;
    await this.loadCached();
    const answer = await SettingsApi.updateScreenStyle({ [screen]: value });
    if (answer?.[`${screen}Style`] !== value) {
      throw new Error('The server did not confirm the screen style.');
    }
    if (await this._isStillCurrent(ownerUserId, generation)) {
      this._saveEpoch += 1;
      const mine = this._cache && this._cache.ownerUserId === ownerUserId ? this._cache : null;
      await this._store(
        ownerUserId,
        mine ? mine.style : normalizePlacesStyle(answer?.placesStyle),
        { ...normalizeScreens(mine?.screens), [screen]: value },
      );
    }
    return value;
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
    this._loaded = true;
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

  async _store(ownerUserId, style, screens) {
    const kept = this._cache && this._cache.ownerUserId === ownerUserId ? this._cache.screens : null;
    this._cache = { ownerUserId, style, screens: screens ?? normalizeScreens(kept) };
    this._loaded = true;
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
