/**
 * useConnectionStars (028 US5, research R8) -- the star beside a person on the Family and Friends
 * screens, for both screens alike.
 *
 * Who may be starred is family ∪ friends from the server, read once on signing in -- the token
 * rotates mid-session, so it is taken from a ref and a rotation is no reason to re-read.
 * Connections that cannot be read mean no stars at all, never stars the server would refuse.
 *
 * Returns `starFor(userId, name, style, glyphStyle)` -- a `StarButton`, or null for nobody / yourself / anyone
 * outside family ∪ friends -- or `undefined` while connections are unknown or unreadable.
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import StarButton from '../components/StarButton';
import { useAuth } from '../context/AuthContext';
import { useFavourites } from './useFavourites';
import { getConnections } from '../services/HomeService';

export function useConnectionStars() {
  const { user, accessToken } = useAuth();
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const signedIn = Boolean(accessToken);
  const [connections, setConnections] = useState(null); // null = unknown or unreadable: no stars
  const { isStarred, toggle } = useFavourites();

  useEffect(() => {
    if (!signedIn) return undefined;
    let live = true;
    setConnections(null);
    getConnections(tokenRef.current)
      .then((data) => { if (live) setConnections(data); })
      .catch(() => { if (live) setConnections(null); });
    return () => { live = false; };
  }, [signedIn]);

  return useMemo(() => {
    if (!connections) return undefined;
    const self = connections.self ?? user?.id;
    const starrable = new Set([...connections.family, ...connections.friends]);
    return (userId, name, style, glyphStyle) => {
      if (!userId || userId === self || userId === user?.id) return null;
      if (!starrable.has(userId)) return null;
      return (
        <StarButton
          starred={isStarred(userId)}
          onPress={() => toggle(userId)}
          name={name}
          style={style}
          glyphStyle={glyphStyle}
        />
      );
    };
  }, [connections, user?.id, isStarred, toggle]);
}

export default useConnectionStars;
