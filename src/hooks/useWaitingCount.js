/**
 * useWaitingCount (039 T041, FR-026, SC-006) -- how many items wait for the person: the Users
 * summary's `waitingCount` plus, since 053 (R9), the Hub's own pending memory-request questions
 * (`GET memory-requests?type=received`, counting `status === 'pending'` only -- `pendingCount`
 * in contracts/api.md's own words). The two are read independently, each failing to 0 on its
 * own, so one source being down never zeroes a badge the other source could still answer.
 *
 * Returns the combined number, or `null` when nothing waits (0) or neither can be read -- never
 * a wrong number. Read on mount and again every time the screen takes focus, so answering an
 * item and coming back shows one lower (US9.3) -- and whenever a write on any screen changes what waits
 * (`notifyWaitingChanged`, SC-006), so answering or blocking on Home itself updates the count. `navigation` is optional: a stand-in with no
 * `addListener` simply reads once.
 */
import { useEffect, useState } from 'react';
import { getSummary } from '../services/RequestsService';
import { getReceivedMemoryQuestions } from '../services/MemoryQuestionsService';
import { subscribeWaitingChanged } from '../services/waitingChanged';

/** The Users summary's own count, or 0 on any failure -- independent of the Hub's. */
async function usersWaitingCount(accessToken) {
  try {
    const summary = await getSummary(accessToken);
    const n = summary?.waitingCount;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** The Hub's own pending-question count, or 0 on any failure -- independent of the Users summary. */
async function hubPendingCount(accessToken) {
  try {
    const items = await getReceivedMemoryQuestions(accessToken);
    return (items || []).filter((i) => i?.status === 'pending').length;
  } catch {
    return 0;
  }
}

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
      const [users, hub] = await Promise.all([usersWaitingCount(accessToken), hubPendingCount(accessToken)]);
      const total = users + hub;
      const next = total > 0 ? total : null;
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
