/**
 * 086 T015 (data-model *Memory authors*): the connections, and the favourites for Favorites, that
 * New Home reads while anyone is chosen -- what `memoryAuthors` needs for the option's uncapped
 * set. Through the same calls `useHomeBook` uses (tasks.md T012: the new code reads them itself).
 *
 * - Nobody chosen (`active` false): `idle`, nothing read.
 * - A re-read (`reload`, e.g. on each return to Home) keeps what is known: no `loading` meanwhile.
 * - A failure is `failed` with nothing, never a part (sharing fails closed).
 * - The favourites, once read, are kept and re-read with the connections for as long as anyone is
 *   chosen, so leaving Favorites reads nothing again; coming to Favorites without them reads them.
 *
 * @param {boolean} active anyone chosen
 * @param {string} option everyone | family | friends | favorites
 * @returns {{ status: 'idle'|'loading'|'ready'|'failed', lists: object|null,
 *   favourites: string[]|null, reload: () => void }}
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '../../context/AuthContext';
import { getConnections, getFavourites } from '../../services/HomeService';

const SET_IDLE = Object.freeze({ status: 'idle', lists: null, favourites: null });
const SET_LOADING = Object.freeze({ status: 'loading', lists: null, favourites: null });

export function useChosenSet(active, option) {
  const { accessToken } = useAuth();
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const [state, setState] = useState(SET_IDLE);
  const [attempt, setAttempt] = useState(0);

  // Sticky while anyone is chosen: once Favorites asked for the favourites, they stay part of the
  // set, so switching to another option does not change what is read (and reads nothing again).
  const [withFavourites, setWithFavourites] = useState(false);
  const wantFavourites = active && (withFavourites || option === 'favorites');
  if (wantFavourites !== withFavourites) setWithFavourites(wantFavourites);

  useEffect(() => {
    if (!active) {
      setState(SET_IDLE);
      return undefined;
    }
    let live = true;
    setState((previous) => (
      previous.status === 'ready' && (!wantFavourites || previous.favourites) ? previous : SET_LOADING));
    Promise.all([getConnections(tokenRef.current), wantFavourites ? getFavourites(tokenRef.current) : null])
      .then(([lists, favourites]) => { if (live) setState({ status: 'ready', lists, favourites }); })
      .catch(() => { if (live) setState({ status: 'failed', lists: null, favourites: null }); });
    return () => { live = false; };
  }, [active, wantFavourites, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, reload };
}

export default useChosenSet;
