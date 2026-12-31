/**
 * useStoryBacklog (086 T017, FR-028 to FR-030) -- the one read of the "Memories still to write"
 * list, shared by the New phone Home and Journal.
 *
 * Returns `{ status: 'loading'|'error'|'ready', data, count, notice, retry, reload }`.
 *
 * - Reads on mount and on every later navigation 'focus', so coming back from writing shows the
 *   list as it is now (FR-029). The first 'focus' is the screen arriving, which the mount read
 *   already covers, so it is skipped (as `useHomeTimeline` does): one read per arrival, not two.
 *   `navigation` is optional.
 * - Every good read calls `storyBacklogSession.start(data)`, so Next on the writing page works
 *   from the list the person is looking at (as today's StoryBacklogScreen does).
 * - A failed first read is `status: 'error'` -- never "nothing left". A failed re-read keeps the
 *   list (`status` stays 'ready') and sets `notice` to today's wording (`REFRESH_FAILED`).
 * - `count` is the same number as the Journal badge (`useStoryBacklogCount`): the server's
 *   `count` when it is a positive number, otherwise `null` -- unknown (loading, error) or nothing
 *   waiting; never 0.
 * - `retry()` and `reload()` both re-read; `retry` is for the error state's Try again button.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getStoryBacklog } from '../../../api/StoryBacklogApi';
import { storyBacklogSession } from '../../../services/storyBacklogSession';

export const LOAD_FAILED = 'Couldn’t load your list.';
export const REFRESH_FAILED = 'Couldn’t refresh the list. What you see may be out of date.';

/**
 * 090 R5: leave out memories written on this phone, which the server lists until the words sync.
 * Only listed memories are left out, and the count drops by exactly that many, so once the server
 * stops listing one nothing is taken off again.
 */
function withoutWritten(data) {
  const isWritten = storyBacklogSession.isWritten;
  if (!data || typeof isWritten !== 'function') return { data, count: data?.count };
  const hidden = (m) => isWritten(m?.entryId);
  let left = 0;
  const places = [];
  for (const place of data.places ?? []) {
    const kept = (place?.memories ?? []).filter((m) => !hidden(m));
    left += (place?.memories ?? []).length - kept.length;
    if (kept.length > 0 || (place?.memories ?? []).length === 0) places.push(kept.length === (place?.memories ?? []).length ? place : { ...place, memories: kept });
  }
  const skipped = (data.skipped ?? []).filter((m) => !hidden(m));
  if (left === 0 && skipped.length === (data.skipped ?? []).length) return { data, count: data.count };
  const n = data.count;
  return { data: { ...data, places, skipped }, count: Number.isFinite(n) ? n - left : n };
}

/**
 * The ids in `data` (places and skipped) written on this phone, as one string: what
 * `withoutWritten` depends on besides `data` itself. The written set can grow without a new read,
 * so this is taken on every render; it allocates only for ids actually written.
 */
function writtenSignature(data) {
  const isWritten = storyBacklogSession.isWritten;
  if (!data || typeof isWritten !== 'function') return '';
  let signature = '';
  const visit = (m) => {
    if (isWritten(m?.entryId)) signature += `${m.entryId}
`;
  };
  for (const place of data.places ?? []) (place?.memories ?? []).forEach(visit);
  (data.skipped ?? []).forEach(visit);
  return signature;
}

export function useStoryBacklog(navigation) {
  const [state, setState] = useState({ status: 'loading', data: null, notice: null });
  const mountedRef = useRef(true);
  const latestRef = useRef(0);

  const read = useCallback(async () => {
    const ticket = ++latestRef.current;
    try {
      const result = await getStoryBacklog();
      if (!mountedRef.current || ticket !== latestRef.current) return;
      storyBacklogSession.start(result);
      setState({ status: 'ready', data: result, notice: null });
    } catch (error) {
      console.warn('[useStoryBacklog] could not read the list', error);
      if (!mountedRef.current || ticket !== latestRef.current) return;
      setState((current) => (current.data
        ? { ...current, status: 'ready', notice: REFRESH_FAILED }
        : { status: 'error', data: null, notice: null }));
    }
  }, []);

  const retry = useCallback(() => {
    setState((current) => (current.data ? current : { status: 'loading', data: null, notice: null }));
    return read();
  }, [read]);

  const focusedOnceRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    read();
    const onFocus = () => {
      if (!focusedOnceRef.current) {
        focusedOnceRef.current = true;
        return;
      }
      read();
    };
    const unsubscribe = navigation?.addListener?.('focus', onFocus);
    return () => {
      mountedRef.current = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [navigation, read]);

  // A memory written since the last read is left out as soon as the list is next shown: the
  // signature is taken on every render. The filtered list is rebuilt only when the read or the
  // written ids it lists change, so a re-render hands back the same `data` (ToWriteList memoises
  // its tree on it).
  const signature = writtenSignature(state.data);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `signature` stands for the written set.
  const shown = useMemo(() => withoutWritten(state.data), [state.data, signature]);
  const n = shown.count;
  return {
    status: state.status,
    data: shown.data,
    count: Number.isFinite(n) && n > 0 ? n : null,
    notice: state.notice,
    retry,
    reload: read,
  };
}

export default useStoryBacklog;
