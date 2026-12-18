import { useVideoPlayback } from '../../hooks/useVideoPlayback';
import { useTileVisibility } from '../../hooks/mediaVisibility';

/**
 * 062 (FR-008, FR-009, FR-013): the phone's one way to ask where a video stands on its playable
 * copy, shared by the tile, the full-screen viewer and the detail player.
 */

export const VIDEO_PREPARING = 'Video is still being prepared';

const isDeviceFile = (u) => typeof u === 'string' && u !== '' && !/^https?:/i.test(u);

/** True when the video file is on this phone: it plays from there, as today, and is not watched. */
export const hasDeviceCopy = (media) => isDeviceFile(media?.localPath);

/** The server id to watch, or undefined when the video never left the phone. */
export const playbackIdOf = (media) => {
  if (!media || media.uploadFailed || media.missingFile) return undefined;
  return media.mediaId || media.id || undefined;
};

/**
 * `useVideoPlayback` for a media item. A tile a list host reports as off screen does not watch
 * (FR-027, SC-007), as a photo tile does not.
 */
export function useMediaPlayback(media) {
  const visible = useTileVisibility();
  return useVideoPlayback(playbackIdOf(media), { enabled: visible && !hasDeviceCopy(media) });
}

/** Absent (play the original) or ready (play the copy): the only states that offer a play. */
export const canPlay = (playback) => playback.state === 'absent' || playback.state === 'ready';
