/**
 * useSentMemoryQuestions (053 T011 fix, US2 5, R9) -- the asker's own sent Hub questions
 * (`GET memory-requests?type=sent`, contracts/api.md), read on its own, independent of the
 * Users-side Sent list (`RequestsService.getSent`) the Requests screen already shows -- one
 * source failing never blanks the other (R9), the same split `useMemoryQuestionsSummary` already
 * keeps for the received side.
 *
 * Every item keeps its raw `status` (`pending`, `declined`, `fulfilled`); wording the two states
 * shown to the asker ("Waiting for <name>" / "<name> answered") is the caller's job
 * (`sentMemoryLine`, requestsWording.js) -- this hook hands back exactly what the Hub said.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSentMemoryQuestions } from '../services/MemoryQuestionsService';

export function useSentMemoryQuestions(accessToken) {
  const [status, setStatus] = useState('loading');
  const [items, setItems] = useState([]);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    setStatus((prev) => (prev === 'ready' ? prev : 'loading'));
    try {
      const list = await getSentMemoryQuestions(accessToken);
      if (!mounted.current || mine !== ticket.current) return;
      setItems(list || []);
      setStatus('ready');
    } catch {
      if (!mounted.current || mine !== ticket.current) return;
      // Fails closed: never a half-read or stale list, the Users-side Sent list is unaffected.
      setItems([]);
      setStatus('failed');
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  return { status, items, refresh: load };
}

export default useSentMemoryQuestions;
