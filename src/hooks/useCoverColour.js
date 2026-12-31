/**
 * useCoverColour (084 T007) -- the cover colour a New screen frame draws with.
 *
 * Always a hex: the cached colour for the signed-in account, else the website's default button
 * colour (`FALLBACK_COVER_COLOUR`), so a frame is never blocked while the colour is unknown.
 * Updates when `CoverColourService` changes it (a refresh, a saved look, a wipe).
 *
 * Makes no request by itself: it only reads the local cache. Refreshing the colour from the
 * server is done by the screens that need it (on focus), through `CoverColourService.refresh`.
 */
import { useEffect, useState } from 'react';

import { useAuth } from '../context/AuthContext';
import { CoverColourService } from '../services/CoverColourService';
import { FALLBACK_COVER_COLOUR } from '../theme/coverColour';

export function useCoverColour() {
  const { user } = useAuth();
  const ownerUserId = user?.id ?? null;
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const rerender = () => { if (alive) setTick((n) => n + 1); };
    const unsubscribe = CoverColourService.addListener(rerender);
    Promise.resolve(CoverColourService.loadCached()).then(rerender, rerender);
    return () => { alive = false; unsubscribe(); };
  }, []);

  return CoverColourService.getCachedColour(ownerUserId) ?? FALLBACK_COVER_COLOUR;
}

export default useCoverColour;
