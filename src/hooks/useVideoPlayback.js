import { useCallback, useEffect, useRef, useState } from 'react';
import { mediaStatusPoller } from '../services/mediaStatusPoller';
import { MediaApi } from '../api/MediaApi';

/**
 * Where a video stands on its playable copy (062, FR-008, FR-009, FR-013).
 *
 * Usage: `const { state, url, isOwner, tryAgain, retrying, retryError } = useVideoPlayback(mediaId);`
 *
 * state:
 *  - 'unknown'   no answer yet: show the poster only, no play, no words (falls back to absent
 *                after UNKNOWN_FALLBACK_MS)
 *  - 'absent'    play the original, as before (older videos, or unavailable)
 *  - 'preparing' show the preview picture and "still being prepared"; offer no play
 *  - 'ready'     play `url` instead of the original
 *  - 'failed'    say it could not be prepared; the owner (`isOwner`, the server sends
 *                `failureReason` to the owner only) gets Try again via `tryAgain()`
 *
 * It watches the id with the shared status poller as a playback watcher, which keeps polling
 * only while the copy is `preparing`. Contract: specs/062-video-import-server/contracts/media-status.md.
 */
const ABSENT = { state: 'absent', url: null, failureReason: null };
// Before the first answer for an id: offer nothing (no play, no "preparing"), so a video that
// is still being prepared never shows a play button that fails (SC-004).
const UNKNOWN = { state: 'unknown', url: null, failureReason: null };

// If no answer ever comes (the status request keeps failing, or the id is never reported),
// stop waiting and treat the video as absent, which plays the original as before. Not cached,
// so a late answer still wins.
export const UNKNOWN_FALLBACK_MS = 10000;

function initialView(mediaId, enabled) {
  // Disabled means the file is on the phone: play it from there, whatever was cached (local first).
  if (!enabled) return ABSENT;
  return lastKnown.get(mediaId) ?? (mediaId ? UNKNOWN : ABSENT);
}

// The last answer seen per media id, so a player opened over a tile that already knows the
// copy is still being prepared does not start by offering the original (which would fail).
const lastKnown = new Map();

/** For tests: forget what was last seen. */
export function clearPlaybackCache() {
  lastKnown.clear();
}

function toView(update) {
  const playback = update?.playback;
  if (!playback) return ABSENT;
  if (playback.status === 'preparing') return { state: 'preparing', url: null, failureReason: null };
  if (playback.status === 'ready' && playback.url) return { state: 'ready', url: playback.url, failureReason: null };
  if (playback.status === 'failed') return { state: 'failed', url: null, failureReason: playback.failureReason ?? null };
  return ABSENT;
}

export function useVideoPlayback(mediaId, { enabled = true } = {}) {
  const [view, setView] = useState(() => initialView(mediaId, enabled));
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState(false);
  const callbackRef = useRef(null);
  const inFlight = useRef(false);
  const rewatching = useRef(false);
  const [watchRound, setWatchRound] = useState(0);

  useEffect(() => {
    if (rewatching.current) {
      rewatching.current = false; // Try again: keep the "preparing" it just set
    } else {
      setView(initialView(mediaId, enabled));
      setRetrying(false);
      setRetryError(false);
      inFlight.current = false;
    }
    if (!mediaId || !enabled) return undefined;
    let fallback = null;
    const onStatus = (update) => {
      clearTimeout(fallback);
      const next = toView(update);
      if (update?.status === 'unavailable') lastKnown.delete(mediaId);
      else lastKnown.set(mediaId, next);
      setView(next);
    };
    callbackRef.current = onStatus;
    fallback = setTimeout(() => {
      setView((v) => (v.state === 'unknown' ? ABSENT : v));
    }, UNKNOWN_FALLBACK_MS);
    mediaStatusPoller.watch(mediaId, onStatus, { playback: true });
    return () => {
      clearTimeout(fallback);
      mediaStatusPoller.unwatch(mediaId, onStatus);
      callbackRef.current = null;
    };
  }, [mediaId, enabled, watchRound]);

  // Stay "retrying" until the copy leaves the failed state, so the button cannot flash back
  // to enabled and invite a second POST.
  useEffect(() => {
    if (view.state !== 'failed') {
      inFlight.current = false;
      setRetrying(false);
    }
  }, [view.state]);

  const tryAgain = useCallback(async () => {
    if (inFlight.current || !mediaId) return;
    inFlight.current = true;
    setRetrying(true);
    setRetryError(false);
    const watchAgain = () => {
      rewatching.current = true;
      const preparing = { state: 'preparing', url: null, failureReason: null };
      lastKnown.set(mediaId, preparing);
      setView(preparing);
      setWatchRound((n) => n + 1);
    };
    try {
      await MediaApi.retry(mediaId);
      watchAgain();
    } catch (e) {
      // 409: it is not failed any more (someone retried, or it finished), so just look again.
      if (e && e.status === 409) watchAgain();
      else {
        inFlight.current = false;
        setRetrying(false);
        setRetryError(true);
      }
    }
  }, [mediaId]);

  return {
    state: view.state,
    url: view.url,
    failureReason: view.failureReason,
    isOwner: view.state === 'failed' && Boolean(view.failureReason),
    tryAgain,
    retrying,
    retryError,
  };
}

export default useVideoPlayback;
