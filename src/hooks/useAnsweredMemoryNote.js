/**
 * useAnsweredMemoryNote (053 T011 fix, US2 5) -- the Home note: one answered-and-not-yet-seen
 * Hub question, read from `GET memory-requests?type=answered` (contracts/api.md: "sent,
 * fulfilled, not yet seen, answer viewable"). The Hub's own "not yet seen" is what decides
 * whether a note is there to show -- nothing here recomputes it.
 *
 * Shows at most one at a time (contracts/screens.md's "Home note" row is singular); the oldest
 * the Hub returns first wins, which is whatever order `type=answered` sends.
 *
 * `close` marks it seen (`POST memory-requests/{id}/seen`, data-model.md's `AskerSeenAt`) and
 * clears the note from view at once, whether or not the call succeeds -- a failed seen-mark may
 * bring the same note back on the next load, which is the narrower problem (same shape
 * `useMemoryQuestionsSummary.sayNotNow` and `PlaceMemoryScreen`'s own answered-state PUT already
 * accept for their own failures).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getAnsweredMemoryQuestions, markMemoryQuestionSeen } from '../services/MemoryQuestionsService';

export function useAnsweredMemoryNote(accessToken) {
  const [item, setItem] = useState(null);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const items = await getAnsweredMemoryQuestions(accessToken);
      if (!mounted.current || mine !== ticket.current) return;
      setItem((items && items[0]) || null);
    } catch {
      if (!mounted.current || mine !== ticket.current) return;
      // Fails closed: no note shown rather than a guess -- there is nothing owed here the way a
      // partial audience would be, so silence is the safe failure.
      setItem(null);
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  const close = useCallback((closed) => {
    const target = closed || item;
    if (!target?.id) return;
    setItem((prev) => (prev?.id === target.id ? null : prev));
    Promise.resolve(markMemoryQuestionSeen(target.id, accessToken)).catch(() => {
      // Already cleared from view; the next load may show it again if the server never saw it
      // marked seen.
    });
  }, [item, accessToken]);

  return { item, close, refresh: load };
}

export default useAnsweredMemoryNote;
