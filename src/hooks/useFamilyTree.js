/**
 * useFamilyTree
 *
 * Pattern 2 (Cached + background refresh) for the Family screen:
 *   1. Show cached family (from AsyncStorage) instantly if present.
 *   2. Fetch fresh data from the Hub API in the background, update UI + cache.
 *   3. If offline / request fails: keep showing cache (if any); otherwise show
 *      the real (possibly empty) state — no bundled mock fallback.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { getFamilyTree } from '../services/FamilyService';
import { subscribeFamilyChangedDebounced } from '../services/familyChanged';
import { FAMILY_TREE_CACHE_KEY } from '../services/familyTreeCache';

const NOBODY = [];

// v2 (027, research R2): the cache holds the built branch, and an old-shaped one must never be drawn.
// v3 (072): the one-family answer (word-only rows, unplaced people, truncated) -- a v2 copy is never read.
const CACHE_KEY = FAMILY_TREE_CACHE_KEY;
// The v2 entry is never read again; drop it once so it does not sit on the phone.
const OLD_CACHE_KEY = '@footprint/family_tree_v2';

/**
 * 048 T025 (FR-017): forget the saved tree. Called after a removal or a block, so a box the viewer
 * can no longer see is not drawn from the saved copy. Exported for the block flow (T027).
 */
export function clearFamilyTreeCache() {
  return AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
}

/**
 * `followChanges: false` (somebody else's family on screen): the signal re-reads the family being viewed,
 * not this one, so the own tree is left alone until the screen is asked to refresh.
 */
export function useFamilyTree({ followChanges = true } = {}) {
  const { accessToken } = useAuth();
  const [branchData, setBranchData] = useState(null);
  const [listData, setListData] = useState(null);
  const [peopleData, setPeopleData] = useState(null);
  // 072: people the answer could not place (never drawn; T018 lists them) and whether the walk stopped early.
  const [unplacedData, setUnplacedData] = useState(NOBODY);
  const [truncated, setTruncated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLive, setIsLive] = useState(false);
  const [error, setError] = useState(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    // 1. Show cache instantly if present
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (cached && mounted.current) {
        const parsed = JSON.parse(cached);
        setBranchData(parsed.branch);
        setListData(parsed.list);
        // Absent from caches written before the Members view existed. Left null rather
        // than defaulted, so the view shows its loading state until the fetch below
        // arrives instead of claiming the family is empty.
        setPeopleData(parsed.people ?? null);
        setUnplacedData(parsed.unplaced ?? NOBODY);
        setTruncated(parsed.truncated === true);
        setIsLive(true);
      }
    } catch {
      // ignore cache read errors
    }

    // 2. No token → nothing to show (real empty state, no mock)
    if (!accessToken) {
      if (mounted.current) {
        setIsLive(false);
        setIsLoading(false);
      }
      return;
    }

    // 3. Fetch fresh data from the API
    try {
      const { branch, list, people, unplaced, truncated: cut } = await getFamilyTree(accessToken);
      const hasData = (branch?.branches?.length || 0) > 0 || (list?.families?.length || 0) > 0;

      if (mounted.current) {
        setBranchData(branch);
        setListData(list);
        setPeopleData(people);
        setUnplacedData(unplaced ?? NOBODY);
        setTruncated(cut === true);
        setIsLive(true);
        if (hasData) {
          AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ branch, list, people, unplaced, truncated: cut })).catch(() => {});
        } else {
          // Account genuinely has no family yet → show the real empty state and
          // drop any stale cache so we don't keep showing removed members.
          AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
        }
      }
    } catch (err) {
      if (mounted.current) {
        setError(err.message);
        if (err?.status === 503 && err?.code === 'relationships_unavailable') {
          // 048 FR-017 (fails closed): blocks or removals could not be read, so the saved tree
          // cannot be trusted to hide who it must. Drop it and the copy on screen.
          clearFamilyTreeCache();
          setBranchData(null);
          setListData(null);
          setPeopleData(null);
          setUnplacedData(NOBODY);
          setTruncated(false);
          setIsLive(false);
        }
        // Any other failure keeps whatever cache we already showed; no mock data.
      }
    } finally {
      if (mounted.current) setIsLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    AsyncStorage.removeItem(OLD_CACHE_KEY).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 072 (US1.4): a relationship accepted, changed or removed anywhere in the app re-reads the family on
  // screen. A failed re-read keeps what is shown (the offline rule), as any other refresh does.
  // Signals close together are one re-read (the family can be 250 people).
  useEffect(() => (followChanges ? subscribeFamilyChangedDebounced(() => { load(); }) : undefined), [load, followChanges]);

  // 048 T025: forget the saved tree and the shown one (after a removal), before reading it again.
  const clearTree = useCallback(async () => {
    await clearFamilyTreeCache();
    if (mounted.current) {
      setBranchData(null);
      setListData(null);
      setPeopleData(null);
      setUnplacedData(NOBODY);
      setTruncated(false);
    }
  }, []);

  return { branchData, listData, peopleData, unplacedData, truncated, isLoading, isLive, error, refresh: load, clearTree };
}
