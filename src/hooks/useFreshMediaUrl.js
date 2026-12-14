import { useEffect, useState } from 'react';
import { MediaApi } from '../api/MediaApi';

/**
 * 049 T016 (FR-007, US2-AS4): the address a video or voice note in one's own memory should play.
 *
 *  - A file on this phone wins (`localUri`).
 *  - Else, for the owner's own media that has a media id, ask the server for a fresh address once
 *    per open (`GET /media/{id}` is owner-only; its `url` is the original's current address) and
 *    use it. Any failure -- offline, 404, no `url` -- falls back to the stored address, so
 *    playback is never withheld because the refresh failed.
 *  - Anything else (somebody else's media, no media id) keeps the stored address, as before; the
 *    20-hour remount refresh covers those.
 *
 * Returns `null` while the fresh address is being fetched. A caller renders its loading state (or
 * no player) for `null` rather than starting on the stored address: a link the phone received days
 * ago is the one most likely to be dead, and a player started on it would show an error first.
 * The fetch is quick and always settles (success or fallback), so this never blocks forever.
 *
 * @param {{ mediaId?: string|null, storedUrl?: string|null, localUri?: string|null, isOwn?: boolean }} p
 * @returns {string|null}
 */
export function useFreshMediaUrl(params) {
  return useFreshMedia(params).uri;
}

/** Same, but also says whether the fresh address is still being asked for. */
export function useFreshMedia({ mediaId, storedUrl, localUri, isOwn } = {}) {
  const needsFetch = !localUri && !!mediaId && !!isOwn;
  const [fetched, setFetched] = useState({ id: null, url: null });

  useEffect(() => {
    if (!needsFetch) {
      setFetched((cur) => (cur.id === null ? cur : { id: null, url: null }));
      return undefined;
    }
    let cancelled = false;
    setFetched({ id: null, url: null });
    const settle = (url) => {
      if (!cancelled) setFetched({ id: mediaId, url });
    };
    Promise.resolve()
      .then(() => MediaApi.getMedia(mediaId))
      .then((res) => settle(typeof res?.url === 'string' && res.url ? res.url : null))
      .catch(() => settle(null));
    return () => { cancelled = true; };
  }, [mediaId, needsFetch]);

  if (localUri) return { uri: localUri, pending: false };
  if (!needsFetch) return { uri: storedUrl || null, pending: false };
  if (fetched.id !== mediaId) return { uri: null, pending: true };
  return { uri: fetched.url || storedUrl || null, pending: false };
}

export default useFreshMediaUrl;
