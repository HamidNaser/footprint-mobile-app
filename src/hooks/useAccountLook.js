/**
 * useAccountLook (073 T010 fix round 1, C2) -- the account's journal look
 * (journalType/backgroundId/font/textSize/textColour), reactive.
 *
 * Seeded from `LookService.getCachedLookSync()` -- a plain, synchronous, in-memory read, so a
 * card or screen's first paint never waits on the network -- and updated whenever
 * `LookService`'s own cache changes: a `getLook()` fetch resolving (possibly well after this
 * component mounted), or a future save (T013). Without the subscription, a component that read
 * the cache once at render time and nothing else would stay on whatever was cached at that one
 * moment -- in practice `DEFAULT_LOOK`, forever, since nothing else ever re-renders it.
 *
 * Deliberately does **not** call `LookService.getLook()` itself. Several `JournalEntryCard`s can
 * each mount this hook at once (one per entry on screen) -- if each triggered its own fetch, one
 * day's feed would mean one Hub round trip per card instead of one per screen. Triggering the
 * actual fetch is `JournalScreen`'s job, once per mount; every consumer of this hook (the
 * screen's own background/label, and every card) simply reacts to whatever `LookService` ends up
 * holding once that fetch lands.
 */
import { useEffect, useState } from 'react';
import { LookService } from '../services/LookService';

export function useAccountLook() {
  const [look, setLook] = useState(() => LookService.getCachedLookSync());

  useEffect(() => LookService.addListener(setLook), []);

  return look;
}

export default useAccountLook;
