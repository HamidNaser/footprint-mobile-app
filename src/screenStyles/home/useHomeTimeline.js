/**
 * 086 T004: the New Home's For You history (research R2, FR-005, FR-006, FR-013).
 *
 * One list of the given people's memories, newest first, loaded a window at a time:
 * `getCalendar` once (it already splits the ids into requests of 50), `planTimelineWindows` turns
 * its days into windows of about 500 memories or 365 days, and each window is `getPeriod` at
 * `month` and at `year` precision -- both are needed, as a memory dated only to a month or a year
 * comes back from the precision that matches it. Port of the website's `useHomeFeed.js`
 * (`loadWindow`, `mergedById`, `loadMore`), without its book, events or chips.
 *
 * - **Order** (FR-005): civil date descending, then `createdAt` descending. A month-only memory
 *   sorts on the 1st of its month, a year-only one on 1 January (spec edge case). Strings only:
 *   a civil date is a day, never parsed with `new Date`.
 * - **No duplicates** (SC-003): merged by `serverId`, the copy already in the list kept, so a
 *   heart applied with `update` survives a later window.
 * - **Sharing fails closed**: a failed first load is `status: 'error'` with no entries, never a
 *   part of a window. A failed older window keeps the list and sets `olderFailed`; calling
 *   `loadOlder` again is the Try again.
 * - **Focus** (FR-013, R2): every focus after the first re-reads the index and every window
 *   already loaded, then swaps the whole list at once -- no loading state, so deletions vanish
 *   and the scroll position holds. A failed refresh keeps what is shown. A heart or comment
 *   (`update`) made while it is in flight is laid over its answer, and older windows loaded
 *   meanwhile are read on to, so neither is undone when it lands. The focus callback
 *   depends only on a stable function, never on result or error state (see `HomeScreen.js`:
 *   a callback keyed on state re-runs on every change while focused, a retry storm).
 * - **Nobody to ask about**: an empty list of ids makes no request at all -- the look-ups refuse
 *   an empty list, and omitting it would ask about the reader alone.
 *
 * @param {string[]} authorIds
 * @returns {{ status: 'loading'|'ready'|'error', entries: object[], error: Error|null,
 *   hasOlder: boolean, loadingOlder: boolean, olderFailed: boolean, loadOlder: () => void,
 *   retry: () => void, refresh: () => void, update: (serverId: string, patch: object|Function) => void }}
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { getCalendar, getPeriod } from '../../services/JournalCalendarService';
import { planTimelineWindows } from './timelineWindows';

const EMPTY = [];
const LOADING = {
  status: 'loading', entries: EMPTY, error: null, hasOlder: false, loadingOlder: false, olderFailed: false,
};

/**
 * The day a memory sorts on, "YYYY-MM-DD", or '' when it has none: month precision (or a
 * "YYYY-MM" date) sorts on the 1st, year precision (or a "YYYY" date) on 1 January.
 */
export function timelineSortKey(entry) {
  const date = typeof entry?.date === 'string' ? entry.date.trim() : '';
  const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(date);
  if (!match) return '';
  const [, year, month, day] = match;
  const precision = entry.datePrecision;
  if (!month || precision === 'year') return `${year}-01-01`;
  if (!day || precision === 'month') return `${year}-${month}-01`;
  return `${year}-${month}-${day}`;
}

function newestFirst(a, b) {
  const ka = timelineSortKey(a);
  const kb = timelineSortKey(b);
  if (ka !== kb) return ka < kb ? 1 : -1;
  return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
}

/** `extra` merged into `entries` by `serverId` (first-seen copy kept), sorted newest first. */
function merged(entries, extra) {
  const byId = new Map();
  [...entries, ...extra].forEach((item) => {
    const id = item?.serverId;
    if (id == null || byId.has(id)) return;
    byId.set(id, item);
  });
  return [...byId.values()].sort(newestFirst);
}

/** One window: month and year precision, together. Either failing rejects the whole window. */
async function loadWindow(token, authorIds, { from, to }) {
  const [monthly, yearly] = await Promise.all([
    getPeriod(token, { authorIds, from, to, precision: 'month' }),
    getPeriod(token, { authorIds, from, to, precision: 'year' }),
  ]);
  return [...(monthly || []), ...(yearly || [])];
}

/**
 * `feed` read on, window by window, until `untilFrom` is covered (or only its newest window when
 * there is no `untilFrom`). Throws on any failure: never a partial feed.
 */
async function readOn(token, feed, untilFrom) {
  const { authorIds, windows } = feed;
  let { entries, loaded } = feed;
  while (loaded < windows.length) {
    if (loaded > 0 && (!untilFrom || windows[loaded - 1].from <= untilFrom)) break;
    // eslint-disable-next-line no-await-in-loop
    const got = await loadWindow(token, authorIds, windows[loaded]);
    entries = merged(entries, got);
    loaded += 1;
  }
  return { authorIds, windows, loaded, entries };
}

/** The index and its windows, newest first, read back until `untilFrom` is covered. */
async function readFeed(token, authorIds, untilFrom) {
  const calendar = await getCalendar(token, authorIds);
  const windows = planTimelineWindows(calendar?.days);
  return readOn(token, { authorIds, windows, loaded: 0, entries: EMPTY }, untilFrom);
}

/** The oldest `from` a feed has loaded, or null with nothing loaded. */
function oldestFrom(feed) {
  return feed.loaded > 0 ? feed.windows[feed.loaded - 1].from : null;
}

/** `entries` with each memory's recorded changes (a Map of serverId to change) laid over it. */
function withChanges(entries, changes) {
  if (changes.size === 0) return entries;
  return entries.map((item) => {
    const change = item && changes.get(item.serverId);
    return change ? { ...item, ...change } : item;
  });
}

export function useHomeTimeline(authorIds) {
  const { accessToken } = useAuth();
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;

  const ids = Array.isArray(authorIds) ? authorIds : EMPTY;
  const idsKey = ids.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableIds = useMemo(() => ids, [idsKey]);
  const idsRef = useRef(stableIds);
  idsRef.current = stableIds;

  const [state, setState] = useState(LOADING);
  /** The loaded feed: `{ authorIds, windows, loaded, entries }`, or null before/after a failure. */
  const feedRef = useRef(null);
  /** Moves on every new list of people and every full load: older answers are dropped. */
  const epochRef = useRef(0);
  const refreshSeqRef = useRef(0);
  const loadingOlderRef = useRef(false);
  /**
   * Changes made with `update` while a focus refresh is in flight, by serverId: the refresh read
   * the server before them, so they are laid over its answer when it lands (FR-008).
   */
  const refreshingRef = useRef(false);
  const pendingChangesRef = useRef(new Map());

  const commitFeed = useCallback((feed) => {
    setState({
      status: 'ready',
      entries: feed.entries,
      error: null,
      hasOlder: feed.loaded < feed.windows.length,
      loadingOlder: false,
      olderFailed: false,
    });
  }, []);

  /** A load from nothing, with the loading state; the first load, a retry, a new list of people. */
  const loadFresh = useCallback(async () => {
    epochRef.current += 1;
    const epoch = epochRef.current;
    feedRef.current = null;
    loadingOlderRef.current = false;
    refreshingRef.current = false;
    pendingChangesRef.current = new Map();
    const people = idsRef.current;

    if (people.length === 0) {
      feedRef.current = { authorIds: people, windows: EMPTY, loaded: 0, entries: EMPTY };
      commitFeed(feedRef.current);
      return;
    }
    if (!tokenRef.current) {
      setState(LOADING);
      return;
    }

    setState(LOADING);
    try {
      const feed = await readFeed(tokenRef.current, people, null);
      if (epoch !== epochRef.current) return;
      feedRef.current = feed;
      commitFeed(feed);
    } catch (error) {
      if (epoch !== epochRef.current) return;
      setState({ ...LOADING, status: 'error', error });
    }
  }, [commitFeed]);

  useEffect(() => {
    loadFresh();
    return () => {
      epochRef.current += 1;
    };
  }, [stableIds, Boolean(accessToken), loadFresh]); // eslint-disable-line react-hooks/exhaustive-deps

  /** One more window of older history, appended. Once at a time; again after a failure = retry. */
  const loadOlder = useCallback(async () => {
    const feed = feedRef.current;
    if (!feed || loadingOlderRef.current || !tokenRef.current) return;
    if (feed.loaded >= feed.windows.length) return;

    loadingOlderRef.current = true;
    setState((previous) => ({ ...previous, loadingOlder: true, olderFailed: false }));
    try {
      const got = await loadWindow(tokenRef.current, feed.authorIds, feed.windows[feed.loaded]);
      if (feedRef.current !== feed) return;
      // `feed.entries` is read after the wait, so an `update` made meanwhile is kept.
      feed.entries = merged(feed.entries, got);
      feed.loaded += 1;
      commitFeed(feed);
    } catch (error) {
      if (feedRef.current !== feed) return;
      setState((previous) => ({ ...previous, loadingOlder: false, olderFailed: true }));
    } finally {
      if (feedRef.current === feed) loadingOlderRef.current = false;
    }
  }, [commitFeed]);

  /**
   * Re-read the index and every window already loaded, and swap at once. With nothing loaded
   * (a failed first load) it is a fresh load. A failure keeps what is shown.
   */
  const refresh = useCallback(async () => {
    const feed = feedRef.current;
    if (!feed) {
      loadFresh();
      return;
    }
    if (feed.authorIds.length === 0 || !tokenRef.current) return;

    const epoch = epochRef.current;
    refreshSeqRef.current += 1;
    const seq = refreshSeqRef.current;
    const current = () => epoch === epochRef.current && seq === refreshSeqRef.current;
    refreshingRef.current = true;
    try {
      let next = await readFeed(tokenRef.current, feed.authorIds, oldestFrom(feed));
      // Older windows loaded with `loadOlder` meanwhile: read on to them too, so the list never
      // shrinks under the reader.
      for (;;) {
        if (!current()) return;
        const want = feedRef.current === feed ? oldestFrom(feed) : null;
        const covered = next.loaded >= next.windows.length
          || !want || oldestFrom(next) <= want;
        if (covered) break;
        // eslint-disable-next-line no-await-in-loop
        next = await readOn(tokenRef.current, next, want);
      }
      next.entries = withChanges(next.entries, pendingChangesRef.current);
      feedRef.current = next;
      loadingOlderRef.current = false;
      commitFeed(next);
    } catch (error) {
      // Kept as shown: the list on screen is still a whole answer, only an older one.
    } finally {
      if (current()) {
        refreshingRef.current = false;
        pendingChangesRef.current = new Map();
      }
    }
  }, [commitFeed, loadFresh]);

  /** Apply a change (an object, or a function of the memory giving one) to one memory in place. */
  const update = useCallback((serverId, patch) => {
    const feed = feedRef.current;
    if (!feed) return;
    const at = feed.entries.findIndex((item) => item?.serverId === serverId);
    if (at < 0) return;
    const current = feed.entries[at];
    const change = typeof patch === 'function' ? patch(current) : patch;
    const entries = feed.entries.slice();
    entries[at] = { ...current, ...change };
    feed.entries = entries;
    if (refreshingRef.current) {
      const changes = pendingChangesRef.current;
      changes.set(serverId, { ...changes.get(serverId), ...change });
    }
    setState((previous) => ({ ...previous, entries }));
  }, []);

  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      refresh();
    }, [refresh]),
  );

  return { ...state, loadOlder, retry: loadFresh, refresh, update };
}

export default useHomeTimeline;
