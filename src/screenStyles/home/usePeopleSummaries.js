/**
 * 086 T011: Choose people's grid (FR-017, FR-036, US2-4; data-model *Grid*).
 *
 * `family` ∪ `friends` ∪ `past` without the reader, one summary call, only people with
 * `count > 0`, newest memory first then name. The server's filter already leaves out hidden and
 * blocked people and counts only what the reader can open; nobody absent from the summaries is
 * shown.
 *
 * Fails closed (CLAUDE.md, *Sharing fails closed*): a failed call is `error` with `people: null`,
 * never a partial grid; `retry` asks again.
 *
 * @param {{self?: string, family?: string[], friends?: string[], past?: string[]}|null} lists
 * @returns {{status: 'loading'|'error'|'ready', people: Array<{id: string, name: string,
 *   label: string, avatarUrl: string|null, count: number, newestDate: string|null,
 *   newestDatePrecision: string|null}>|null, retry: () => void}}
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getAuthorSummaries } from '../../api/AuthorSummaryApi';

const UNKNOWN = 'Unknown';

/** The grid's ids: family, friends and past once each, without the reader or an empty id. */
function gridIds(lists) {
  const ids = new Set([...(lists?.family ?? []), ...(lists?.friends ?? []), ...(lists?.past ?? [])]);
  ids.delete(lists?.self);
  return [...ids].filter((id) => typeof id === 'string' && id !== '');
}

const firstNameOf = (name) => (name || UNKNOWN).trim().split(/\s+/)[0];

/** First names; when two people share one, the last initial is added to each ("Sam L."). */
export function displayNames(people) {
  const counts = new Map();
  people.forEach((p) => {
    const key = firstNameOf(p.name).toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return people.map((p) => {
    const first = firstNameOf(p.name);
    if (counts.get(first.toLowerCase()) < 2) return first;
    const parts = (p.name || '').trim().split(/\s+/);
    const last = parts.length > 1 ? parts[parts.length - 1] : '';
    return last ? `${first} ${last[0].toUpperCase()}.` : first;
  });
}

function byNewestThenName(a, b) {
  if (a.newestDate !== b.newestDate) {
    if (a.newestDate == null) return 1;
    if (b.newestDate == null) return -1;
    return a.newestDate < b.newestDate ? 1 : -1;
  }
  const byName = a.name.localeCompare(b.name);
  if (byName !== 0) return byName;
  return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
}

export function usePeopleSummaries(lists) {
  const ids = useMemo(() => gridIds(lists), [lists]);
  const key = ids.slice().sort().join('|');
  const [state, setState] = useState({ status: 'loading', people: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading', people: null });
    const askFor = key === '' ? [] : key.split('|');
    const read = askFor.length === 0 ? Promise.resolve({}) : getAuthorSummaries(askFor);
    read
      .then((summaries) => {
        if (!live) return;
        const found = askFor
          .map((id) => ({ id, found: summaries && summaries[id] }))
          .filter((x) => x.found && x.found.count > 0)
          .map(({ id, found: f }) => ({
            id,
            name: f.name || UNKNOWN,
            avatarUrl: f.avatarUrl || null,
            count: f.count,
            newestDate: f.newestDate ?? null,
            newestDatePrecision: f.newestDatePrecision ?? null,
          }))
          .sort(byNewestThenName);
        const labels = displayNames(found);
        setState({ status: 'ready', people: found.map((p, i) => ({ ...p, label: labels[i] })) });
      })
      .catch(() => { if (live) setState({ status: 'error', people: null }); });
    return () => { live = false; };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { status: state.status, people: state.people, retry };
}

export default usePeopleSummaries;
