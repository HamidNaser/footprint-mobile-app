/**
 * VideoThumbnail Component - Web Version
 * 
 * Web-compatible stub. Video thumbnails use expo-video-thumbnails on native.
 */

import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { thumbnailSource, videoSource } from '../../utils/mediaSource';
import { VideoPosterTile } from './VideoPosterTile';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/**
 * Generate thumbnail - returns null on web
 */
export const generateThumbnail = async (videoUri, options = {}) => {
  // On web, we can't generate video thumbnails easily
  return null;
};

/**
 * Generate thumbnail strip - returns empty array on web
 */
export const generateThumbnailStrip = async (videoUri, count = 5) => {
  return [];
};

/**
 * Clear thumbnail cache - no-op on web
 */
export const clearThumbnailCache = async () => {
  // No-op on web
};

/**
 * VideoThumbnail component
 */
/**
 * 007 (FR-024): with `media`, shows the server's poster frame (`thumbnailSource`) under a play
 * overlay, and a tap calls `onPress({ videoUri, thumbnailUri, duration, media })` with the
 * ORIGINAL (`videoSource`). The original is never an <Image>: with no poster this is a plate.
 */
export const VideoThumbnail = (props) =>
  // With a media item the poster is watched by media id (final review I1): same lifecycle as
  // native, minus the device frame (a browser cannot make one here).
  props.media && props.thumbnailUri == null && props.videoUri == null ? (
    <VideoPosterTile width={100} height={100} {...props} />
  ) : (
    <LegacyVideoThumbnail {...props} />
  );

const LegacyVideoThumbnail = ({
  media,
  videoUri: videoUriProp,
  thumbnailUri: thumbnailUriProp,
  duration,
  width = 100,
  height = 100,
  showDuration = true,
  onPress,
  style,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const videoUri = videoUriProp ?? videoSource(media);
  const thumbnailUri = thumbnailUriProp ?? (media ? thumbnailSource({ ...media, localPath: null }) : null);
  const formatDuration = (ms) => {
    if (!ms) return '';
    const seconds = Math.floor(ms / 1000);
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <TouchableOpacity
      style={[styles.container, { width, height }, style]}
      onPress={() => onPress?.({ videoUri, thumbnailUri, duration, media })}
      disabled={!onPress}
      activeOpacity={onPress ? 0.8 : 1}
      accessibilityRole="button"
      accessibilityLabel="Play video"
      testID="video-play-overlay"
    >
      {thumbnailUri ? (
        <Image source={{ uri: thumbnailUri }} style={{ width, height }} resizeMode="cover" />
      ) : (
        <View style={styles.placeholder}>
          <Ionicons name="videocam" size={24} color={palette.textMuted} />
        </View>
      )}
      {showDuration && !!duration && (
        <View style={styles.durationBadge}>
          <Text style={styles.durationText}>{formatDuration(duration)}</Text>
        </View>
      )}
      <View style={styles.playIcon}>
        <Ionicons name="play" size={16} color={palette.onMedia} />
      </View>
    </TouchableOpacity>
  );
};

/**
 * VideoThumbnailGridItem component
 */
export const VideoThumbnailGridItem = ({
  videoUri,
  duration,
  onPress,
  selected = false,
  selectionIndex,
  style,
}) => {
  const styles = useStyles();
  return (
    <View style={[styles.gridItem, selected && styles.gridItemSelected, style]}>
      <VideoThumbnail
        videoUri={videoUri}
        duration={duration}
        width={100}
        height={100}
      />
      {selected && selectionIndex !== undefined && (
        <View style={styles.selectionBadge}>
          <Text style={styles.selectionText}>{selectionIndex + 1}</Text>
        </View>
      )}
    </View>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    backgroundColor: p.videoFallback,
    borderRadius: 8,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
  durationText: {
    fontSize: 11,
    color: p.onMedia,
    fontWeight: '500',
  },
  playIcon: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: p.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridItem: {
    margin: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  gridItemSelected: {
    borderWidth: 2,
    borderColor: p.accent,
  },
  selectionBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: p.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectionText: {
    fontSize: 12,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));

export default VideoThumbnail;
