/**
 * useMemoryQuestionsSummary (053 T010, US2, R9) -- the Hub's own memory-request questions
 * waiting for the viewer, read from `GET /api/v1/memory-requests?type=received`
 * (contracts/api.md). Companion to `RequestsService.getSummary`'s Users-side list: 039's section
 * reads the Users summary, this reads the Hub, and the two are combined under one heading by
 * the callers (`WaitingForYou`, `RequestsScreen`) -- never by one calling the other (R9), so
 * either can fail without the other losing anything.
 *
 * `received` answers `pending`, `declined` and `fulfilled` together (contracts/api.md); a
 * `fulfilled` one needs no action here and is left out. Split into:
 * - `pending` -- not yet answered or put off: the "Waiting for you" list.
 * - `notNow` -- the viewer's own `declined` ones: the Requests screen's put-off list
 *   (contracts/screens.md: "Requests list of put-off ones" -- **Not now**).
 *
 * `sayNotNow` owns `PUT {"status":"declined"}` (contracts/api.md): the item moves to `notNow` at
 * once and reverts, with `failedId` set, if the server refuses it -- the same optimistic +
 * revert-on-failure shape `WaitingForYou`'s own `answer`/`blockSender` already use, so a failed
 * "Not now" shows visible, per-card error feedback (`failed` on `MemoryQuestionCard`) rather than
 * failing silently.
 *
 * Reads through `MemoryQuestionsService` (a plain `fetch`, like `RequestsService.js`) rather
 * than `PlacesApi.js`'s `ApiClient`-based calls: this hook mounts on Home and the Requests
 * screen, neither of which otherwise touches `ApiClient`/`NetworkMonitor`, and a real
 * `NetInfo.fetch()` there crashed several unrelated suites that never mocked it (measured
 * 2026-12-14). See `MemoryQuestionsService.js`'s own note.
 *
 * **Reads again on `notifyWaitingChanged` (039 SC-006, carried over here by 053 T011).**
 * `PlaceMemoryScreen`'s Answer flow saves straight through `JournalApi`, not through this
 * service, so nothing here hears about a successful answer on its own; `notifyWaitingChanged()`
 * is PlaceMemoryScreen's own signal that something this hook shows has changed, the same one
 * `useWaitingCount` already subscribes to for the badge. Without it the answered question would
 * sit in `pending` until the next mount -- a stale "waiting" card for a question already
 * answered.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getReceivedMemoryQuestions, updateMemoryQuestion } from '../services/MemoryQuestionsService';
import { subscribeWaitingChanged } from '../services/waitingChanged';

export function useMemoryQuestionsSummary(accessToken) {
  // 'loading' | 'ready' | 'failed' -- independent of whatever state the Users summary is in.
  const [status, setStatus] = useState('loading');
  const [pending, setPending] = useState([]);
  const [notNow, setNotNow] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    setStatus((prev) => (prev === 'ready' ? prev : 'loading'));
    try {
      const items = await getReceivedMemoryQuestions(accessToken);
      if (!mounted.current || mine !== ticket.current) return;
      setPending((items || []).filter((i) => i?.status === 'pending'));
      setNotNow((items || []).filter((i) => i?.status === 'declined'));
      setStatus('ready');
    } catch {
      if (!mounted.current || mine !== ticket.current) return;
      // Fails closed: never a half-read or stale list, the other source (Users) is unaffected.
      setPending([]);
      setNotNow([]);
      setStatus('failed');
    }
  }, [accessToken]);

  useEffect(() => {
    load();
    return subscribeWaitingChanged(load);
  }, [load]);

  const sayNotNow = useCallback(async (item) => {
    if (!item?.id || busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    setPending((prev) => prev.filter((p) => p.id !== item.id));
    setNotNow((prev) => (prev.some((n) => n.id === item.id) ? prev : [item, ...prev]));
    try {
      await updateMemoryQuestion(item.id, { status: 'declined' }, accessToken);
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) {
        // Gone already (withdrawn, the place merged away, the person hidden/removed): it cannot
        // be answered any more, and showing it as "put off" would be a made-up state. Leave it
        // out of both lists and read again, rather than guessing which one it belongs in.
        setNotNow((prev) => prev.filter((n) => n.id !== item.id));
        load();
      } else {
        // Revert the optimistic move and say so on this one card (RequestCard's own pattern).
        setNotNow((prev) => prev.filter((n) => n.id !== item.id));
        setPending((prev) => (prev.some((p) => p.id === item.id) ? prev : [item, ...prev]));
        setFailedId(item.id);
      }
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [busyId, load, accessToken]);

  return {
    status,
    pending,
    notNow,
    pendingCount: pending.length,
    busyId,
    failedId,
    sayNotNow,
    refresh: load,
  };
}

export default useMemoryQuestionsSummary;
