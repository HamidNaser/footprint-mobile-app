/**
 * useFavourites (028 T020)
 *
 * Which people the signed-in user has starred, shared with the web through the server's list.
 * `toggle(userId)` flips the star at once, saves it, and on failure flips it back and says so
 * (FR-021). Nobody is told about a star -- it is private.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { getFavourites, setFavourite, subscribeFavourites } from '../services/HomeService';
import { HOME_STAR_FAILED_TEXT } from '../components/home/homeScreenWording';

export function useFavourites() {
  const { accessToken } = useAuth();
  // The token rotates mid-session; calls take the latest from a ref, and only signing in is a
  // reason to read.
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const signedIn = Boolean(accessToken);
  const [list, setList] = useState(null); // null = unknown
  // userId -> starred, for a star in flight or one saved while the list is unknown.
  const [overrides, setOverrides] = useState({});
  const listRef = useRef(null);
  listRef.current = list;
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;

  useEffect(() => subscribeFavourites((next) => { if (next) setList(next); }), []);

  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    getFavourites(tokenRef.current)
      .then((next) => { if (live) setList(next); })
      .catch(() => {}); // unknown stays unknown; stars simply show unstarred
    return () => { live = false; };
  }, [signedIn]);

  const isStarred = useCallback((userId) => {
    if (Object.prototype.hasOwnProperty.call(overrides, userId)) return overrides[userId];
    return Boolean(list && list.includes(userId));
  }, [list, overrides]);

  const toggle = useCallback(async (userId) => {
    const current = Object.prototype.hasOwnProperty.call(overridesRef.current, userId)
      ? overridesRef.current[userId]
      : Boolean(listRef.current && listRef.current.includes(userId));
    const next = !current;
    setOverrides((o) => ({ ...o, [userId]: next }));
    try {
      await setFavourite(userId, next, tokenRef.current);
      // Saved. A known list now carries the change (via the service); an unknown one cannot, so
      // the confirmed star is kept.
      if (listRef.current) {
        setList((l) => {
          if (!l) return l;
          const without = l.filter((id) => id !== userId);
          return next ? [...without, userId] : without;
        });
        setOverrides(({ [userId]: _done, ...rest }) => rest);
      }
    } catch {
      setOverrides(({ [userId]: _failed, ...rest }) => rest);
      Alert.alert(HOME_STAR_FAILED_TEXT);
    }
  }, []);

  return { isStarred, toggle };
}
