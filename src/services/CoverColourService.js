/**
 * CoverColourService (084 T006): the colour of the account's journal cover, which tints every
 * New screen frame -- worked out the way the website does (`coverAccent` + `lookColours(...).button`
 * in `src/theme/`), cached per account so a screen never waits for the network.
 *
 * - Cache: AsyncStorage `@footprint/cover_colour`, `{ ownerUserId, colour }`. Used only when the
 *   owner matches; emptied by `SyncBootstrap` on sign-out and account switch (`clear()`).
 * - Written ONLY from a server answer: `LookService.getLookWithSource().fromServer` true, and the
 *   lists a non-built-in cover needs loaded. A look that came from a cache, or a list that
 *   failed, keeps the colour already cached (no cache: callers use `FALLBACK_COVER_COLOUR`).
 * - Built-in covers need no list request. An upload needs `listUploadedBackgrounds`, a made
 *   journal `listKeptJournalDesigns` -- only the one that applies is asked for.
 * - A look saved anywhere (the `LookService` listener) recomputes, but only once `refresh(owner)`
 *   has been called since the last `clear()`, so a phone with no New screen makes no extra
 *   request. The all-null look `LookService.clear()` announces is a wipe notice, not a look, and
 *   this service's own read of the look does not trigger itself.
 * - An answer that arrives after `clear()` or for another account is dropped.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { LookService } from './LookService';
import { SettingsService } from './SettingsService';
import { listUploadedBackgrounds, listKeptJournalDesigns } from '../api/JournalBackgroundsApi';
import { BUILT_IN_ID_PATTERN } from '../components/journal/journalBackgrounds';
import { coverColourFor, FALLBACK_COVER_COLOUR } from '../theme/coverColour';

export const COVER_COLOUR_CACHE_KEY = '@footprint/cover_colour';

const HEX = /^#[0-9a-f]{6}$/i;

function isWipeNotice(look) {
  return !look || (
    look.journalType == null && look.backgroundId == null && look.font == null
    && look.textSize == null && look.textColour == null
  );
}

class CoverColourServiceClass {
  constructor() {
    this._cache = null; // { ownerUserId, colour }
    this._loaded = false;
    this._listeners = new Set();
    // Bumped by clear(): an answer started before a clear belongs to a previous account.
    this._generation = 0;
    // The account whose colour is kept fresh; null until refresh() runs, and again after clear().
    this._activeOwner = null;
    // Count of this service's own look reads in flight (their notifications are not saved looks).
    this._reading = 0;
    this._unsubscribeLook = null;
  }

  /** Whether the local cache has been read, so a caller can avoid drawing the wrong colour first. */
  isLoaded() {
    return this._loaded;
  }

  /** The cached colour for this owner; `null` when none, or when the cache is another account's. */
  getCachedColour(ownerUserId) {
    if (this._cache && ownerUserId && this._cache.ownerUserId === ownerUserId) {
      return this._cache.colour;
    }
    return null;
  }

  /** Load the persisted cache into memory (after an app restart). Never throws. */
  async loadCached() {
    if (this._cache) {
      this._loaded = true;
      return;
    }
    const generation = this._generation;
    try {
      const stored = await AsyncStorage.getItem(COVER_COLOUR_CACHE_KEY);
      if (stored && generation === this._generation && !this._cache) {
        const parsed = JSON.parse(stored);
        if (parsed?.ownerUserId && typeof parsed.colour === 'string' && HEX.test(parsed.colour)) {
          this._cache = { ownerUserId: parsed.ownerUserId, colour: parsed.colour };
        }
      }
    } catch (error) {
      console.warn('[CoverColourService] Could not read the cached colour:', error?.message);
    }
    this._loaded = true;
  }

  /**
   * Work the colour out from the server's answer for `ownerUserId` and cache it. Never throws.
   * Returns the colour to draw: the new one, else the cached one, else the website's default.
   */
  async refresh(ownerUserId) {
    this._activeOwner = ownerUserId;
    this._subscribeToLook();
    await this.loadCached();
    const wrote = await this._compute(ownerUserId);
    return wrote ?? this.getCachedColour(ownerUserId) ?? FALLBACK_COVER_COLOUR;
  }

  /** Subscribe to the colour changing. Returns an unsubscribe function. */
  addListener(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  /** Forget everything (sign-out, account switch). Never throws; listeners are told. */
  async clear() {
    this._generation += 1;
    this._cache = null;
    this._loaded = true;
    this._activeOwner = null;
    try {
      await AsyncStorage.removeItem(COVER_COLOUR_CACHE_KEY);
    } catch (error) {
      console.warn('[CoverColourService] Could not remove the cached colour:', error?.message);
    }
    this._notify(null);
  }

  _subscribeToLook() {
    if (this._unsubscribeLook) return;
    this._unsubscribeLook = LookService.addListener((look) => {
      if (this._reading > 0 || !this._activeOwner || isWipeNotice(look)) return;
      this._compute(this._activeOwner).catch(() => {});
    });
  }

  /** @returns {Promise<string|null>} the colour written, or null when nothing was written. */
  async _compute(ownerUserId) {
    const generation = this._generation;
    try {
      let answer;
      this._reading += 1;
      try {
        answer = await LookService.getLookWithSource();
      } finally {
        this._reading -= 1;
      }
      if (!answer?.fromServer) return null;
      const look = answer.look;

      const id = look?.backgroundId;
      let uploads = null;
      let made = null;
      if (look?.journalType && id && !BUILT_IN_ID_PATTERN.test(id)) {
        if (id.startsWith('made-')) made = await listKeptJournalDesigns();
        else uploads = await listUploadedBackgrounds();
      }

      const colour = coverColourFor(look, { uploads, made });
      if (!colour || generation !== this._generation) return null;
      if (!(await this._isStillCurrent(ownerUserId, generation))) return null;
      await this._store(ownerUserId, colour);
      return colour;
    } catch (error) {
      console.warn('[CoverColourService] Could not work out the cover colour:', error?.message);
      return null;
    }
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

  async _store(ownerUserId, colour) {
    const changed = !(this._cache && this._cache.ownerUserId === ownerUserId && this._cache.colour === colour);
    this._cache = { ownerUserId, colour };
    this._loaded = true;
    try {
      await AsyncStorage.setItem(COVER_COLOUR_CACHE_KEY, JSON.stringify(this._cache));
    } catch (error) {
      console.warn('[CoverColourService] Could not persist the colour:', error?.message);
    }
    if (changed) this._notify(colour);
  }

  _notify(colour) {
    this._listeners.forEach((callback) => {
      try {
        callback(colour);
      } catch (error) {
        console.warn('[CoverColourService] A listener threw:', error?.message);
      }
    });
  }
}

export const CoverColourService = new CoverColourServiceClass();
export default CoverColourService;
