/**
 * useHomeBook (028 T008)
 *
 * Who is in each Home chip -- All, Family, Friends, ★ Favorites -- with each person's relation.
 *
 * - Chips exactly the web's: All = self + family + friends; Family = family; Friends = friends not
 *   also family; Favorites = favourites ∩ (family ∪ friends).
 * - De-duplicated, ordered self -> family -> friends, at most `PERSON_CAP` (50); `capped` when more.
 * - Fails closed: connections that cannot be read -> `status: 'failed'`, no people, on every chip.
 *   Favourites that cannot be read fail ★ Favorites only.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { getConnections, getFavourites, subscribeFavourites } from '../services/HomeService';

export const PERSON_CAP = 50;

function unique(list) {
  return [...new Set(list)];
}

export function useHomeBook({ chip = 'all' } = {}) {
  const { accessToken } = useAuth();
  // The token rotates mid-session; reads take the latest from a ref, and only signing in (no
  // token -> a token) is a reason to read, so a rotation never blanks the book.
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const signedIn = Boolean(accessToken);
  const [connections, setConnections] = useState(null); // null = loading
  const [connectionsFailed, setConnectionsFailed] = useState(false);
  const [favourites, setFavourites] = useState(null); // null = unknown
  const [favouritesFailed, setFavouritesFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const needsFavourites = chip === 'favorites';
  const connected = connections !== null;

  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    setConnections(null);
    setConnectionsFailed(false);
    getConnections(tokenRef.current)
      .then((data) => { if (live) setConnections(data); })
      .catch(() => { if (live) setConnectionsFailed(true); });
    return () => { live = false; };
  }, [signedIn, reloadKey]);

  useEffect(() => subscribeFavourites((list) => {
    if (list) {
      setFavourites(list);
      setFavouritesFailed(false);
    }
  }), []);

  useEffect(() => {
    if (!needsFavourites || !signedIn) return undefined;
    let live = true;
    setFavouritesFailed(false);
    getFavourites(tokenRef.current)
      .then((list) => { if (live) setFavourites(list); })
      .catch(() => { if (live) setFavouritesFailed(true); });
    return () => { live = false; };
  }, [needsFavourites, signedIn, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  const familySet = useMemo(() => new Set(connections?.family ?? []), [connections]);

  const relationOf = useCallback((userId) => {
    if (connections && userId === connections.self) return 'Me';
    return familySet.has(userId) ? 'Family' : 'Friend';
  }, [connections, familySet]);

  const book = useMemo(() => {
    const none = { people: [], capped: false, relationOf };
    if (connectionsFailed) return { status: 'failed', failure: 'connections', ...none };
    if (!connected) return { status: 'loading', failure: null, ...none };

    const family = unique(connections.family);
    const friends = unique(connections.friends);
    let chosen;
    if (chip === 'family') chosen = family;
    else if (chip === 'friends') chosen = friends.filter((id) => !familySet.has(id));
    else if (chip === 'favorites') {
      if (favouritesFailed) return { status: 'failed', failure: 'favourites', ...none };
      if (favourites === null) return { status: 'loading', failure: null, ...none };
      const starred = new Set(favourites);
      chosen = unique([...family, ...friends]).filter((id) => starred.has(id));
    } else {
      chosen = unique([connections.self, ...family, ...friends]);
    }
    return {
      status: 'ready',
      failure: null,
      people: chosen.slice(0, PERSON_CAP).map((id) => ({ id })),
      capped: chosen.length > PERSON_CAP,
      relationOf,
    };
  }, [chip, connected, connectionsFailed, connections, familySet, favourites, favouritesFailed, relationOf]);

  return useMemo(() => ({ ...book, retry }), [book, retry]);
}
