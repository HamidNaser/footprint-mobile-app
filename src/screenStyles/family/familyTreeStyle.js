/**
 * 111 T002 -- the phone-only "family tree style": which of the two designs the Family tab's
 * Branch shows. `cards` = A (Elegant family cards), `open` = B (Open family tree).
 *
 * Kept on the phone only, per signed-in account, as `{ [userId]: 'cards' | 'open' }` under one
 * AsyncStorage key. Nothing is sent to the server. The key starts with `@footprint/`, so the
 * account-deletion sweep in AccountWipe removes it; plain sign-out keeps it (a phone setting).
 * Light/Dark and the journal cover neither read nor write it.
 *
 * Unset, unknown, retired or unreadable always reads as `cards`. Reading never throws; a save with
 * no account or another value, or when the stored picks cannot be read, throws and writes nothing.
 */

import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useAuth } from '../../context/AuthContext';

export const FAMILY_TREE_STYLE_KEY = '@footprint/family_tree_style';

export const FAMILY_TREE_STYLES = ['cards', 'open'];
export const DEFAULT_FAMILY_TREE_STYLE = 'cards';

export const FAMILY_TREE_STYLE_LABELS = Object.freeze({
  cards: Object.freeze({ title: 'Elegant family cards', subtitle: 'Framed family groups' }),
  open: Object.freeze({ title: 'Open family tree', subtitle: 'Unframed groups with separators' }),
});

const isKnown = (value) => typeof value === 'string' && FAMILY_TREE_STYLES.includes(value);

/** Keep only well-formed entries: string user id -> known value. */
function normalizeMap(parsed) {
  const map = {};
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    Object.keys(parsed).forEach((userId) => {
      if (isKnown(parsed[userId])) map[userId] = parsed[userId];
    });
  }
  return map;
}

class FamilyTreeStyleServiceClass {
  constructor() {
    this._map = {};
    this._loaded = false;
    this._loading = null;
    this._listeners = new Set();
  }

  isLoaded() {
    return this._loaded;
  }

  /** Read the stored picks once. Never throws; a failure leaves everything at `cards`. */
  load() {
    if (this._loaded) return Promise.resolve();
    if (!this._loading) {
      this._loading = (async () => {
        try {
          const raw = await AsyncStorage.getItem(FAMILY_TREE_STYLE_KEY);
          this._map = raw ? normalizeMap(JSON.parse(raw)) : {};
        } catch (error) {
          console.warn('[FamilyTreeStyle] Could not read the style:', error?.message);
          this._map = {};
        }
        this._loaded = true;
        this._loading = null;
      })();
    }
    return this._loading;
  }

  /** The account's style; `cards` when unset, unknown, or before the load finished. */
  get(userId) {
    const value = userId ? this._map[userId] : undefined;
    return isKnown(value) ? value : DEFAULT_FAMILY_TREE_STYLE;
  }

  /**
   * Save one account's pick. THROWS (writing nothing) for no account or an unknown value.
   * Merges into what is stored NOW, not the memory copy: after a failed first read the memory copy
   * is empty, and after the account wipe it still holds the wiped accounts. If the stored picks
   * cannot be read it THROWS and writes nothing, so other accounts' picks are never overwritten.
   * Unreadable JSON counts as nothing stored (it already reads as `cards` for everyone).
   */
  async save(userId, value) {
    if (!userId || typeof userId !== 'string' || !isKnown(value)) {
      throw new Error(`Unknown family tree style: ${String(userId)}=${String(value)}`);
    }
    await this.load();
    const raw = await AsyncStorage.getItem(FAMILY_TREE_STYLE_KEY);
    let stored = {};
    try {
      stored = raw ? normalizeMap(JSON.parse(raw)) : {};
    } catch (error) {
      stored = {};
    }
    const next = { ...stored, [userId]: value };
    await AsyncStorage.setItem(FAMILY_TREE_STYLE_KEY, JSON.stringify(next));
    this._map = next;
    this._notify(value);
    return value;
  }

  addListener(callback) {
    this._listeners.add(callback);
    return () => this._listeners.delete(callback);
  }

  resetForTests() {
    this._map = {};
    this._loaded = false;
    this._loading = null;
    this._listeners.clear();
  }

  _notify(value) {
    this._listeners.forEach((callback) => {
      try {
        callback(value);
      } catch (error) {
        console.warn('[FamilyTreeStyle] A listener threw:', error?.message);
      }
    });
  }
}

export const FamilyTreeStyleService = new FamilyTreeStyleServiceClass();

/** `null` until the pick is read (draw nothing, no flash), then the signed-in account's style. */
export function useFamilyTreeStyle() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const refresh = () => { if (alive) setTick((n) => n + 1); };
    const unsubscribe = FamilyTreeStyleService.addListener(refresh);
    FamilyTreeStyleService.load().then(refresh, refresh);
    return () => { alive = false; unsubscribe(); };
  }, []);

  return FamilyTreeStyleService.isLoaded() ? FamilyTreeStyleService.get(userId) : null;
}

export default FamilyTreeStyleService;
