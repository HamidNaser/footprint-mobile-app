import React, { useEffect, useMemo, useRef } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMediaDerivative } from '../../hooks/useMediaDerivative';
import { FailedActions, FailedTile, failedLabel, originalUrlOf } from './FailedTile';
import { PHOTO_NOT_UPLOADED, PHOTO_PREPARING, PHOTO_UNAVAILABLE, SMALL_TILE_PX } from './DerivativeImage';
import { videoSource } from '../../utils/mediaSource';
import { VIDEO_PREPARING, canPlay, useMediaPlayback } from './videoPlayback';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/**
 * A video tile driven through the 007 lifecycle (final review I1; FR-021, FR-022, FR-024).
 * VideoThumbnail (native and web) renders this whenever it is given a media item.
 *
 * The poster frame is the video's grid copy, watched by media id through useMediaDerivative,
 * exactly as a photo tile watches its own:
 *  - ready (or a stored poster) ... the poster under a play overlay
 *  - pending ...................... a frame made from the file on the device if there is one
 *                                   (`localFrame`), else "Preparing photo…"
 *  - unavailable / loadFailed ..... "Photo unavailable"
 *  - failed ....................... the owner (the server sent a `failureReason`) gets "This video
 *                                   couldn't be prepared", the reason, Try again and Download
 *                                   original (when there is an original address: the owner-only
 *                                   `originalUrl` first, I3); anyone else gets "Photo unavailable"
 *                                   with no actions (fails closed).
 *
 * The tile is itself a touchable (tapping plays the original), so Try again is never put inside
 * it: a host whose own touchable wraps the tile passes `onFailedOwner` and renders the actions
 * beside it (FailedSlot); otherwise the tile renders them beside its own touchable.
 *
 * 062: the tile also follows the video's playable copy (useVideoPlayback). While it is not known
 * yet or is being prepared the poster shows with no play (and "Video is still being prepared"
 * once known); ready plays the copy, absent plays the original as before; a failed copy says
 * "This video couldn't be prepared", and the owner gets the reason, Try again and the original.
 *
 * The original video is never an image source. A stored "thumbnail" that is the original (the
 * SQLite normaliser falls back to the server address) or the device's video file is dropped.
 */

const NO_MEDIA = null;

export function posterMediaOf(media) {
  if (!media) return NO_MEDIA;
  const originals = new Set([media.url, media.serverUrl, media.localPath].filter((u) => typeof u === 'string' && u));
  const poster = (u) => (typeof u === 'string' && u && !originals.has(u) ? u : null);
  return {
    ...media,
    kind: 'video',
    localPath: null,
    thumbnailUrl: poster(media.thumbnailUrl),
    thumbnailUri: poster(media.thumbnailUri),
  };
}

function Plate({ width, height, testID, label }) {
  const styles = useStyles();
  const { palette } = useLook();
  const small = [width, height].some((d) => typeof d === 'number' && d < SMALL_TILE_PX);
  return (
    <View
      style={[styles.plate, { width, height }]}
      testID={testID}
      accessible
      accessibilityLabel={label.replace(/…$/, '')}
    >
      {small ? (
        testID === 'media-preparing' ? <Ionicons name="time-outline" size={16} color={palette.textSecondary} /> : null
      ) : (
        <Text style={styles.plateText}>{label}</Text>
      )}
    </View>
  );
}

const formatDuration = (millis) => {
  if (!millis || isNaN(millis)) return '';
  const totalSeconds = Math.floor(millis / 1000);
  return `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60).toString().padStart(2, '0')}`;
};

export function VideoPosterTile({
  media,
  localFrame = null,
  duration,
  width,
  height,
  showDuration = true,
  showPlayIcon = true,
  onPress,
  onFailedOwner,
  style,
  imageStyle,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const posterMedia = useMemo(() => posterMediaOf(media), [media]);
  const poster = useMediaDerivative(posterMedia);
  const { src, state, onError } = poster;
  const playback = useMediaPlayback(media);
  const playbackFailed = playback.state === 'failed';
  // A failed playable copy and a failed poster retry through the same call, each with its own state.
  const { failureReason, tryAgain, retrying, retryError } = playbackFailed ? playback : poster;
  const playable = canPlay(playback);

  const neverUploaded = !!(media?.uploadFailed || media?.missingFile);
  const ownerFailed = (playbackFailed || state === 'failed') && !!failureReason;
  const posterShown = !neverUploaded && !!src && (state === 'idle' || state === 'ready');
  const frameShown = !posterShown && !neverUploaded && !!localFrame && (state === 'idle' || state === 'pending');
  const small = [width, height].some((d) => typeof d === 'number' && d < SMALL_TILE_PX);
  const shownUri = posterShown ? src : frameShown ? localFrame : null;
  const originalUrl = ownerFailed ? originalUrlOf(media) : null;

  // A host that wraps this tile in its own touchable takes the owner's actions (FailedSlot).
  const onFailedOwnerRef = useRef(onFailedOwner);
  onFailedOwnerRef.current = onFailedOwner;
  useEffect(() => {
    onFailedOwnerRef.current?.(ownerFailed ? { tryAgain, retrying, retryError, originalUrl } : null);
  }, [ownerFailed, tryAgain, retrying, retryError, originalUrl]);
  useEffect(() => () => onFailedOwnerRef.current?.(null), []);

  let content;
  if (neverUploaded) {
    content = <Plate width={width} height={height} testID="media-not-uploaded" label={PHOTO_NOT_UPLOADED} />;
  } else if (playbackFailed) {
    content = failureReason ? (
      <FailedTile style={{ width, height }} media={posterMedia} failureReason={failureReason} showActions={false} />
    ) : (
      <Plate width={width} height={height} testID="media-failed" label={failedLabel(posterMedia)} />
    );
  } else if (state === 'unavailable' || state === 'loadFailed') {
    content = <Plate width={width} height={height} testID="media-unavailable" label={PHOTO_UNAVAILABLE} />;
  } else if (state === 'failed') {
    content = failureReason ? (
      // Words only inside the touchable; the actions (with Download original) go beside it.
      <FailedTile
        style={{ width, height }}
        media={posterMedia}
        failureReason={failureReason}
        showActions={false}
      />
    ) : (
      <Plate width={width} height={height} testID="media-failed" label={PHOTO_UNAVAILABLE} />
    );
  } else if (playback.state === 'preparing' && !shownUri) {
    content = <Plate width={width} height={height} testID="media-preparing" label={VIDEO_PREPARING} />;
  } else if (shownUri) {
    content = (
      <Image
        source={{ uri: shownUri }}
        style={[styles.thumbnail, { width, height }, imageStyle]}
        resizeMode="cover"
        onError={posterShown ? onError : undefined}
      />
    );
  } else {
    content = <Plate width={width} height={height} testID="media-pending" label={PHOTO_PREPARING} />;
  }

  const tile = (
    <TouchableOpacity
      style={[styles.container, { width, height }, ownerFailed && !onFailedOwner ? null : style]}
      onPress={() =>
        onPress?.({
          videoUri: playback.state === 'ready' ? playback.url : videoSource(media),
          thumbnailUri: shownUri,
          duration,
          media,
        })
      }
      activeOpacity={onPress && playable ? 0.8 : 1}
      disabled={!onPress || !playable}
      accessibilityRole="button"
      accessibilityLabel={playback.state === 'preparing' ? VIDEO_PREPARING : 'Play video'}
      testID="video-play-overlay"
    >
      {content}
      {playback.state === 'preparing' && shownUri ? (
        <View style={styles.preparingContainer} pointerEvents="none">
          {small ? (
            // Too small for words: a compact clock, with the words on the tile's accessibility label.
            <View style={styles.preparingDot}>
              <Ionicons name="time-outline" size={16} color={palette.onMedia} />
            </View>
          ) : (
            <View style={styles.preparingBadge}>
              <Text style={styles.preparingText}>{VIDEO_PREPARING}</Text>
            </View>
          )}
        </View>
      ) : null}
      {showPlayIcon && shownUri && playable ? (
        <View style={styles.playIconContainer} pointerEvents="none">
          <View style={styles.playIcon}>
            <Ionicons name="play" size={20} color={palette.onMedia} />
          </View>
        </View>
      ) : null}
      {showDuration && !!duration && shownUri && playable ? (
        <View style={styles.durationBadge}>
          <Text style={styles.durationText}>{formatDuration(duration)}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );

  if (ownerFailed && !onFailedOwner) {
    return (
      <View style={[{ width, height }, style]}>
        {tile}
        <View style={styles.slotActions} pointerEvents="box-none">
          <FailedActions actions={{ tryAgain, retrying, retryError, originalUrl }} />
        </View>
      </View>
    );
  }
  return tile;
}

const useStyles = makeStyles((p) => ({
  container: { borderRadius: 8, overflow: 'hidden', backgroundColor: p.fillOnPanel },
  thumbnail: { borderRadius: 8 },
  plate: { backgroundColor: p.fillPlateOnPanel, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  plateText: { color: p.textSecondary, fontSize: 12, textAlign: 'center', paddingHorizontal: 8 },
  preparingContainer: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  preparingBadge: {
    backgroundColor: p.overlay,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: '90%',
  },
  preparingDot: { backgroundColor: p.overlay, borderRadius: 12, padding: 4 },
  preparingText: { color: p.onMedia, fontSize: 12, textAlign: 'center' },
  playIconContainer: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  playIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: p.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    paddingLeft: 3,
  },
  durationBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: p.scrimStrong,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  durationText: { color: p.onMedia, fontSize: 11, fontWeight: '500', fontVariant: ['tabular-nums'] },
  slotActions: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: p.plateGlass,
    paddingBottom: 2,
  },
}));

export default VideoPosterTile;
