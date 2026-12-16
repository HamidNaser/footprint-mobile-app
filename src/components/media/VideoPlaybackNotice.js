import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { FailedTile, failedLabel } from './FailedTile';
import { posterMediaOf } from './VideoPosterTile';
import { VIDEO_PREPARING } from './videoPlayback';
import { thumbnailSource } from '../../utils/mediaSource';
import { makeStyles } from '../../theme/makeStyles';

/**
 * 062 (FR-008, FR-009, SC-004): what a full-size video view shows instead of a player while the
 * playable copy is not there. Rendered by the full-screen viewer and the detail player for the
 * states `unknown` (the poster alone), `preparing` (the poster with "still being prepared") and
 * `failed` (it could not be prepared; the owner also gets the reason, Try again and the
 * original). `absent` and `ready` play a video and never reach here.
 */
export function VideoPlaybackNotice({ playback, media, style }) {
  const styles = useStyles();
  const poster = thumbnailSource(posterMediaOf(media));

  if (playback.state === 'failed') {
    return playback.isOwner ? (
      <FailedTile
        style={[styles.failed, style]}
        media={posterMediaOf(media)}
        failureReason={playback.failureReason}
        tryAgain={playback.tryAgain}
        retrying={playback.retrying}
        retryError={playback.retryError}
      />
    ) : (
      <View style={[styles.failed, styles.center, styles.plate, style]} testID="media-failed" accessible accessibilityLabel={failedLabel(posterMediaOf(media))}>
        <Text style={styles.label}>{failedLabel(posterMediaOf(media))}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.fill, styles.center, style]} testID={playback.state === 'preparing' ? 'media-preparing' : 'media-checking'}>
      {poster ? <Image source={{ uri: poster }} style={styles.fill} resizeMode="contain" /> : null}
      {playback.state === 'preparing' ? (
        <View style={styles.badgeHolder} pointerEvents="none">
          <View style={styles.badge}>
            <Text style={styles.badgeText} accessibilityRole="text">{VIDEO_PREPARING}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  fill: { width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  failed: { width: '100%', minHeight: 200, borderRadius: 8 },
  plate: { backgroundColor: p.fillPlateOnPanel },
  label: { color: p.textDark, fontSize: 14, fontWeight: '600', textAlign: 'center', paddingHorizontal: 16 },
  badgeHolder: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  badge: { backgroundColor: p.overlay, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '90%' },
  badgeText: { color: p.onMedia, fontSize: 14, textAlign: 'center' },
}));

export default VideoPlaybackNotice;
