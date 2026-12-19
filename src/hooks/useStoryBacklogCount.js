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
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getStoryBacklog } from '../api/StoryBacklogApi';

export function useStoryBacklogCount() {
  const { accessToken } = useAuth();
  const signedIn = Boolean(accessToken);
  const [count, setCount] = useState(null);

  useEffect(() => {
    if (!signedIn) {
      setCount(null);
      return undefined;
    }
    let live = true;
    getStoryBacklog()
      .then((backlog) => {
        if (!live) return;
        const n = backlog?.count;
        setCount(Number.isFinite(n) && n > 0 ? n : null);
      })
      .catch(() => {
        if (live) setCount(null);
      });
    return () => { live = false; };
  }, [signedIn]);

  return count;
}

export default useStoryBacklogCount;
