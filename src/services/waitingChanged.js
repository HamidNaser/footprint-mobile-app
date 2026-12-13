/**
 * 039 (SC-006) -- a tiny change signal, as the web's `notifyWaitingChanged`. Every write that changes what waits for the
 * person (an answer, a block, a confirm, a remove) calls `notifyWaitingChanged()`; every mounted waiting count
 * (`useWaitingCount`: Home's Suggestions, Family's and Friends' Requests) subscribes and reads the summary again.
 */
const listeners = new Set();

/** Listens for a change; returns the unsubscribe. */
export function subscribeWaitingChanged(fn) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Something that waits for the person has changed. */
export function notifyWaitingChanged() {
  [...listeners].forEach((fn) => {
    try { fn(); } catch { /* one listener's failure never stops the others */ }
  });
}
