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
