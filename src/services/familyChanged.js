/**
 * 072 -- a tiny change signal, in the shape of `waitingChanged`. A write that changes who is in the family
 * (a relationship accepted, a proposed word confirmed, a link removed, a claim confirmed, a word changed or
 * let go) calls `notifyFamilyChanged()` once the server has taken it; the mounted family tree
 * (`useFamilyTree`) subscribes and reads the family again, so nobody types a relative (US1.4).
 * A refused write changed nothing and tells nobody.
 */
const listeners = new Set();

/** Listens for a change; returns the unsubscribe. */
export function subscribeFamilyChanged(fn) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** The family has changed. */
export function notifyFamilyChanged() {
  [...listeners].forEach((fn) => {
    try { fn(); } catch { /* one listener's failure never stops the others */ }
  });
}

/** Signals that arrive close together are one change to read for (a flow often notifies more than once). */
export const FAMILY_CHANGED_DEBOUNCE_MS = 300;

/**
 * Like `subscribeFamilyChanged`, but `fn` runs once, `ms` after the last of a burst of signals.
 * The returned unsubscribe also cancels a run still waiting.
 */
export function subscribeFamilyChangedDebounced(fn, ms = FAMILY_CHANGED_DEBOUNCE_MS) {
  let timer = null;
  const unsubscribe = subscribeFamilyChanged(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; fn(); }, ms);
  });
  return () => {
    if (timer) clearTimeout(timer);
    timer = null;
    unsubscribe();
  };
}
