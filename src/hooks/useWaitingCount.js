/**
 * useWaitingCount (039 T041, FR-026, SC-006) -- how many items wait for the person, read from
 * `RequestsService.getSummary().waitingCount` (the same set the Waiting for you list shows).
 *
 * Returns the number, or `null` when none waits (0) or when the summary cannot be read -- never
 * a wrong number. Read on mount and again every time the screen takes focus, so answering an
 * item and coming back shows one lower (US9.3) -- and whenever a write on any screen changes what waits
 * (`notifyWaitingChanged`, SC-006), so answering or blocking on Home itself updates the count. `navigation` is optional: a stand-in with no
 * `addListener` simply reads once.
 */
import { useEffect, useState } from 'react';
import { getSummary } from '../services/RequestsService';
import { subscribeWaitingChanged } from '../services/waitingChanged';

export function useWaitingCount(accessToken, navigation) {
  const [count, setCount] = useState(null);

  useEffect(() => {
    if (!accessToken) {
      setCount(null);
      return undefined;
    }
    let alive = true;
    let latest = 0;
    const load = async () => {
      const mine = ++latest;
      let next = null;
      try {
        const summary = await getSummary(accessToken);
        const n = summary?.waitingCount;
        next = Number.isFinite(n) && n > 0 ? n : null;
      } catch {
        next = null;
      }
      if (alive && mine === latest) setCount(next);
    };
    load();
    const unsubscribe = navigation?.addListener?.('focus', load);
    const unsubscribeChanged = subscribeWaitingChanged(load);
    return () => {
      alive = false;
      if (typeof unsubscribe === 'function') unsubscribe();
      unsubscribeChanged();
    };
  }, [accessToken, navigation]);

  return count;
}

export default useWaitingCount;
