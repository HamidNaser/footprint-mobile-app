/**
 * useStoryBacklogCount (068 T026, FR-010 / US2.1)
 *
 * How many imported memories still wait for a story -- the server's own
 * `getStoryBacklog().count` (contracts/api.md, research.md R7, the same number as the web
 * board's Import count), read on mount while signed in, same gating as `useFavourites`'s
 * `accessToken`/`signedIn` dependency on `useAuth()`.
 *
 * Return-shape convention matches `useWaitingCount` (039/053): the hook returns the number
 * directly, and `null` -- never `0` -- for "no number", whether that is nothing yet loaded,
 * signed out, a true count of zero, or a failed read. A consumer such as `NotificationBadge`
 * can then show nothing for `null` without a separate "is this the real zero or just
 * not-loaded-yet" check.
 *
 * It never reads `AsyncStorage`/`STORY_CARD_LATER_KEY` -- that flag only hides the Home card
 * for one import (`StoryCard.js`); it has no bearing on how many memories are actually waiting,
 * which is what this hook reports.
 *
 * Whole-branch review fix (Important 1) -- `navigation` is an optional second argument, read
 * again every time the screen takes focus, exactly as `useWaitingCount` already does with its
 * own `navigation` argument: without it, the Journal header's badge never refreshed after a
 * fresh sign-in until some unrelated event happened to trigger a reload. `navigation` is
 * optional: a caller that passes nothing, or a stand-in with no `addListener`, still reads once
 * on mount, unchanged from before this fix.
 *
 * 102 T008: an optional `{ enabled }` (default true); false makes no request and returns null.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getStoryBacklog } from '../api/StoryBacklogApi';

export function useStoryBacklogCount(navigation, { enabled = true } = {}) {
  const { accessToken } = useAuth();
  const signedIn = Boolean(accessToken);
  const [count, setCount] = useState(null);

  useEffect(() => {
    // 102 T008: the New Journal has no number to show, so it asks for none.
    if (!enabled || !signedIn) {
      setCount(null);
      return undefined;
    }
    let live = true;
    const load = () => {
      getStoryBacklog()
        .then((backlog) => {
          if (!live) return;
          const n = backlog?.count;
          setCount(Number.isFinite(n) && n > 0 ? n : null);
        })
        .catch(() => {
          if (live) setCount(null);
        });
    };
    load();
    const unsubscribe = navigation?.addListener?.('focus', load);
    return () => {
      live = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [signedIn, navigation, enabled]);

  return count;
}

export default useStoryBacklogCount;
