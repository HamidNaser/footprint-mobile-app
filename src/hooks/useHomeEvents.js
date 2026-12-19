/**
 * useHomeEvents -- the reader's events for Home (028 R5).
 *
 * Reads `getEvents('my')` and `getEvents('invites')` -- never the drafts tab -- de-duplicated by id,
 * never drafts (a cancelled event stays: FR-013). Under Family / Friends / Favorites an event is kept when its host or any guest is
 * in the chip's people; under All every event is kept. A face choice never filters events
 * (FR-017), so it is not an input. Filtering is in memory: a chip change refilters in the same
 * render, with no refetch. `days` are civil days read as strings (`date.slice(0, 10)`).
 * Any failure -> `status: 'failed'` with `retry()`; memories are unaffected.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { EventsApi } from '../api';

const FILTERED_CHIPS = new Set(['family', 'friends', 'favorites']);

export function useHomeEvents({ people = [], chip = 'all' } = {}) {
  const [all, setAll] = useState([]);
  const [status, setStatus] = useState('loading');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    (async () => {
      try {
        const [mine, invited] = await Promise.all([
          EventsApi.getEvents('my'),
          EventsApi.getEvents('invites'),
        ]);
        if (cancelled) return;
        const seen = new Set();
        const merged = [];
        [...(mine || []), ...(invited || [])].forEach((e) => {
          if (!e || e.status === 'draft' || seen.has(e.id)) return;
          seen.add(e.id);
          merged.push(e);
        });
        setAll(merged);
        setStatus('ready');
      } catch {
        if (cancelled) return;
        setAll([]);
        setStatus('failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const events = useMemo(() => {
    if (!FILTERED_CHIPS.has(chip)) return all;
    const ids = new Set((people || []).map((p) => p.id));
    return all.filter(
      (e) => ids.has(e.host?.id) || (e.guests || []).some((g) => ids.has(g.id)),
    );
  }, [all, chip, people]);

  const days = useMemo(
    () => [...new Set(events.filter((e) => e.date).map((e) => String(e.date).slice(0, 10)))],
    [events],
  );

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  return { events, status, days, retry };
}
