/**
 * Work in progress the navigator cannot see (049 T015, FR-007) -- the phone twin of the web's
 * `src/services/busyRegistry.js`.
 *
 * `useStaleLinkRefresh` remounts the screens after more than 20 hours in the background, but
 * only when nothing would be lost. The writing screens can be read off the navigation state; an
 * upload, a recording, the journal's compose sheet or typed words in some other input cannot.
 * Each of those holds this registry for as long as it lasts, and the refresh waits until it is
 * empty (and is tried again at the next return).
 *
 * `hold(reason)` returns its release function. Call it in a `finally`, so a failure lets go too
 * -- a hold that is never released stops the app refreshing its links for the rest of its life.
 * Releasing twice is harmless and frees only that one hold.
 */
import { useEffect } from 'react';

const holds = new Map();
let nextId = 0;

/**
 * @param {string} reason what is busy, e.g. 'upload', 'recording', 'compose', 'typing'.
 * @returns {() => void} release; idempotent.
 */
export function hold(reason) {
  nextId += 1;
  const id = nextId;
  holds.set(id, reason);
  return () => { holds.delete(id); };
}

/** True while anything holds the registry. */
export function isBusy() {
  return holds.size > 0;
}

/** The reasons currently held, oldest first. */
export function reasons() {
  return [...holds.values()];
}

/** Tests only: forget every hold. */
export function resetForTests() {
  holds.clear();
}

/**
 * Holds the registry while `active` is true; lets go when it turns false or the component
 * unmounts. For a component whose busy state is already a value (recording, a sheet open,
 * typed words not yet saved).
 */
export function useBusyWhile(active, reason) {
  useEffect(() => (active ? hold(reason) : undefined), [active, reason]);
}

export default { hold, isBusy, reasons, resetForTests, useBusyWhile };
