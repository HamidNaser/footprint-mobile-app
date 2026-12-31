import { useState, useEffect } from 'react';
import { getEveryone, getMemoryCounts } from '../services/FamilyService';

/**
 * Everyone's loading: the rows (`getEveryone`) and, once they are in, ONE count request for everyone
 * with an account. A failed count leaves `counts` empty, so no number is shown rather than a wrong
 * one; the list itself is unaffected. `retry` reads the rows again.
 */
export function useEveryoneRows(accessToken, treeVersion, reloadKey) {
  const [state, setState] = useState({ status: 'loading', rows: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState((s) => (s.status === 'ok' ? s : { status: 'loading', rows: [] }));
    getEveryone(accessToken)
      .then((rows) => { if (alive) setState({ status: 'ok', rows }); })
      .catch(() => { if (alive) setState({ status: 'error', rows: [] }); });
    return () => { alive = false; };
  }, [accessToken, treeVersion, attempt, reloadKey]);

  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (state.status !== 'ok') return undefined;
    const accountIds = state.rows.map((r) => r.userId).filter(Boolean);
    setCounts({});
    if (accountIds.length === 0) return undefined;
    let alive = true;
    getMemoryCounts(accessToken, accountIds)
      .then((found) => { if (alive) setCounts(found || {}); })
      .catch(() => { if (alive) setCounts({}); });
    return () => { alive = false; };
  }, [accessToken, state]);

  return { status: state.status, rows: state.rows, counts, retry: () => setAttempt((n) => n + 1) };
}

export default useEveryoneRows;
