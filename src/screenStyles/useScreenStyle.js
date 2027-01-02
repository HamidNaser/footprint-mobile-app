/**
 * 084 T004 -- which style a screen shows for this account: 'classic', 'new', or null.
 *
 * - A screen with no New registered (or `id` null) is always 'classic', and the hook touches no
 *   service and makes no request, so a phone with nothing to choose behaves as before (SC-001).
 * - With a New registered, `null` means "a local cache is still being read" (the choice,
 *   084 T007; 103: no cover any more): the wrapper draws
 *   nothing for that moment so a saved New never flashes Classic (research R3). It never waits
 *   for the network; a phone with no cache shows Classic until the server answers.
 * - Then the cached value for the signed-in account: 'new' only when it says 'new' (the registry
 *   has the screen, or we would not be here); another account's cache, or nobody signed in, is
 *   'classic'.
 * - 111: 'family' is always 'new' once it has a New registered, whatever the cache.
 * - The choice is fetched each time the screen gains focus. A failed fetch keeps the cache (the
 *   service never throws). A save, or a fetch from anywhere, tells the listener and the screen
 *   re-reads the cache, so a change shows without restarting the app.
 * - `{ fetch: false }` (084 review fix): read and follow the cache only, never fetch. For a second
 *   reader on the same screen (the tab's add button), so one focus sends one choice request.
 */

import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { ScreenStylesService } from '../services/ScreenStylesService';
import { getNewScreen } from './registry';

export function useScreenStyle(id, { fetch = true } = {}) {
  const { user } = useAuth();
  const ownerUserId = user?.id ?? null;
  const active = !!id && getNewScreen(id) != null;
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const refresh = () => { if (alive) setTick((n) => n + 1); };
    const unsubscribe = ScreenStylesService.addListener(refresh);
    ScreenStylesService.loadCached().then(refresh, refresh);
    return () => { alive = false; unsubscribe(); };
  }, [active]);

  useFocusEffect(
    useCallback(() => {
      if (!active || !fetch || !ownerUserId) return;
      ScreenStylesService.fetchPlacesStyle(ownerUserId).catch(() => {});
    }, [active, fetch, ownerUserId]),
  );

  if (!active) return 'classic';
  // 111 (FR-021, research R2): Family always shows New, whatever the saved choice, so it does not
  // wait for the cache and never flashes Classic. Nothing is written to the server.
  if (id === 'family') return 'new';
  if (!ScreenStylesService.isLoaded()) return null;
  return ScreenStylesService.getCachedScreenStyle(ownerUserId, id) === 'new' ? 'new' : 'classic';
}

export default useScreenStyle;
