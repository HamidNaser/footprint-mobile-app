/**
 * useBoxSuggestions (072 T027, R10) -- the suggested corrections for the Requests screen
 * (`GET family/suggestions`): `toAnswer` (as the adder) and `sent` (with their answer), read on their own
 * so one source failing never blanks the other lists (the same split as `useSentMemoryQuestions`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSuggestions } from '../services/FamilyService';

export function useBoxSuggestions(accessToken) {
  const [status, setStatus] = useState('loading');
  const [toAnswer, setToAnswer] = useState([]);
  const [sent, setSent] = useState([]);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const data = await getSuggestions(accessToken);
      if (!mounted.current || mine !== ticket.current) return;
      setToAnswer(data.toAnswer);
      setSent(data.sent);
      setStatus('ready');
    } catch {
      if (!mounted.current || mine !== ticket.current) return;
      // Fails closed: never a stale or half-read list.
      setToAnswer([]);
      setSent([]);
      setStatus('failed');
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  return { status, toAnswer, sent, refresh: load };
}

export default useBoxSuggestions;
