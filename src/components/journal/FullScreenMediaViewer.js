/**
 * FullScreenMediaViewer Component
 * 
 * Full-screen viewer for photos and videos with:
 * - Swipe left/right to navigate between items
 * - Pinch to zoom (photos)
 * - Video playback controls
 * - Close button and counter
 */

import React, { memo, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  FlatList,
  StatusBar,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEvent } from 'expo';
import DerivativeImage from '../media/DerivativeImage';
import { useBusyWhile } from '../../services/busyRegistry';
import { useFreshMediaUrl } from '../../hooks/useFreshMediaUrl';
import { canPlay, useMediaPlayback } from '../media/videoPlayback';
import VideoPlaybackNotice from '../media/VideoPlaybackNotice';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * Single photo item
 */
const PhotoItem = memo(({ photo, width }) => {
    const styles = useStyles();
    return (
  <View style={[styles.mediaContainer, { width }]}>
    <DerivativeImage
      media={photo}
      variant="display"
      style={styles.fullImage}
      resizeMode="contain"
    />
  </View>
);
  });

/**
 * Single video item with playback controls
 */
const VideoItem = memo(({ video, width, isActive, isOwn }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const [showControls, setShowControls] = useState(true);
  // 049 T016 (FR-007): her own video with no file here asks for a fresh address; null while it does.
  const uri = useFreshMediaUrl({
    mediaId: video.id || video.mediaId,
    storedUrl: video.serverUrl,
    localUri: video.localPath,
    isOwn,
  });

  // 062: where the playable copy stands. Absent plays the original as before; ready plays the
  // copy; unknown / preparing / failed start no player at all (a play that fails, SC-004).
  const playback = useMediaPlayback(video);
  const sourceUri = playback.state === 'ready' ? playback.url : playback.state === 'absent' ? uri : null;

  // expo-video replaces expo-av's ref-and-status pattern with a player object that
  // owns its own state. Position and duration are seconds here, not milliseconds.
  const player = useVideoPlayer(
    sourceUri ? { uri: sourceUri } : null,
    (p) => { p.loop = true; }
  );
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: false });
  // 049 T015 (FR-007): held while playing, so the 20-hour link refresh never cuts a video off.
  useBusyWhile(isPlaying, 'playing');

  const togglePlayPause = useCallback(() => {
    if (!sourceUri) return;
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  }, [isPlaying, player, sourceUri]);

  // Pause when not active
  React.useEffect(() => {
    if (!isActive && isPlaying) {
      player.pause();
    }
  }, [isActive, isPlaying, player]);

  if (!canPlay(playback)) {
    return (
      <View style={[styles.mediaContainer, { width }]}>
        <VideoPlaybackNotice playback={playback} media={video} />
      </View>
    );
  }

  return (
    <TouchableOpacity 
      style={[styles.mediaContainer, { width }]}
      activeOpacity={1}
      onPress={() => setShowControls(!showControls)}
    >
      <VideoView
        player={player}
        style={styles.fullVideo}
        contentFit="contain"
        nativeControls={false}
      />
      
      {/* Play/Pause overlay */}
      {showControls && (
        <TouchableOpacity 
          style={styles.videoControlOverlay}
          onPress={togglePlayPause}
          activeOpacity={0.8}
        >
          <View style={styles.playButton}>
            <Ionicons 
              name={isPlaying ? 'pause' : 'play'} 
              size={48} 
              color={palette.onMedia} 
            />
          </View>
        </TouchableOpacity>
      )}

      {/* Progress bar */}
      {player.duration > 0 && (
        <View style={styles.progressContainer}>
          <View 
            style={[
              styles.progressBar, 
              { 
                width: `${(player.currentTime / player.duration) * 100}%` 
              }
            ]} 
          />
        </View>
      )}
    </TouchableOpacity>
  );
});

/**
 * Main FullScreenMediaViewer component
 */
export const FullScreenMediaViewer = memo(({
  visible,
  media = [],
  initialIndex = 0,
  mediaType = 'photo', // 'photo' or 'video'
  onClose,
  // Optional, additive -- review fix for 033 (prototype comparison). A caller may hand in a
  // function that derives a caption/place-name string from the current item; when given and it
  // returns a non-empty string, a caption line renders alongside the existing position counter.
  // Every caller that does not pass this (every caller before 033) sees exactly what it always
  // has: `captionOf` stays undefined, `caption` below stays falsy, and nothing new renders.
  captionOf,
  // Optional, additive -- 036 T013 (research.md R5, FR-011). Called with the new index whenever
  // the reader moves to a different item (swipe/`‹ ›`) -- never on the initial render, and never
  // again for a report of the same index the viewer is already on. Every caller before this
  // fix (`JournalScreen.js`, `PersonJournalScreen.js`, `YearMedia.js`) does not pass it and is
  // unaffected: `onIndexChange` stays undefined, and the guard below is simply never taken.
  onIndexChange,
  // 049 T016: the items are the reader's own, so a video with no file here may ask for a fresh address.
  isOwn = false,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const flatListRef = useRef(null);
  // Tracks the last index actually reported, so the effect below can tell "the reader moved"
  // from "this is the first render" and from a duplicate report of the same index -- both of
  // which must NOT call `onIndexChange` (see the tests this guards).
  const lastReportedIndexRef = useRef(currentIndex);

  // Reset index when modal opens
  React.useEffect(() => {
    if (visible) {
      setCurrentIndex(initialIndex);
      // The jump back to `initialIndex` on open is not "the reader moving" -- see
      // `lastReportedIndexRef`'s own comment -- so it is folded in here, ahead of the effect
      // below that calls `onIndexChange`, rather than reported as a move.
      lastReportedIndexRef.current = initialIndex;
      // Scroll to initial index after a small delay
      const scrollTimer = setTimeout(() => {
        flatListRef.current?.scrollToIndex({
          index: initialIndex,
          animated: false
        });
      }, 100);
      // 059: cleared on unmount / re-run so it cannot fire after the viewer is gone.
      return () => clearTimeout(scrollTimer);
    }
  }, [visible, initialIndex]);

  // 036 T013 (research.md R5, FR-011): reports `currentIndex` to an opting-in caller, but only
  // the moves a reader actually makes -- never the initial render (`lastReportedIndexRef` starts
  // equal to `currentIndex`) and never a repeat of the index already reported (guarded by the
  // comparison below, which also absorbs the open-the-modal reset immediately above).
  React.useEffect(() => {
    if (lastReportedIndexRef.current !== currentIndex) {
      lastReportedIndexRef.current = currentIndex;
      if (typeof onIndexChange === 'function') {
        onIndexChange(currentIndex);
      }
    }
  }, [currentIndex, onIndexChange]);

  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index);
    }
  }, []);

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
  }).current;

  const renderItem = useCallback(({ item, index }) => {
    if (mediaType === 'video') {
      return (
        <VideoItem 
          video={item} 
          width={SCREEN_WIDTH}
          isActive={index === currentIndex}
          isOwn={isOwn}
        />
      );
    }
    return <PhotoItem photo={item} width={SCREEN_WIDTH} />;
  }, [mediaType, currentIndex, isOwn]);

  const keyExtractor = useCallback((item, index) => 
    item.id || `${mediaType}-${index}`, [mediaType]
  );

  const getItemLayout = useCallback((_, index) => ({
    length: SCREEN_WIDTH,
    offset: SCREEN_WIDTH * index,
    index,
  }), []);

  if (!visible || media.length === 0) return null;

  // Bounded the same way `YearMedia.js` bounds its own current index -- `currentIndex` tracks
  // `onViewableItemsChanged`, which never reports past the last item, but this keeps a caption
  // lookup from reading past the array if that ever changes.
  const currentItem = media[Math.min(currentIndex, media.length - 1)];
  const caption = typeof captionOf === 'function' ? captionOf(currentItem) : null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <StatusBar barStyle="light-content" backgroundColor={palette.transparent} translucent />
      
      <View style={styles.container}>
        {/* Media carousel */}
        <FlatList
          ref={flatListRef}
          data={media}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          getItemLayout={getItemLayout}
          initialScrollIndex={initialIndex}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={5}
        />

        {/* Top bar with close button and counter */}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.onMedia} />
          </TouchableOpacity>
          
          <Text style={styles.counter} testID="full-screen-media-viewer-counter">
            {currentIndex + 1} / {media.length}
          </Text>
          
          <View style={styles.placeholder} />
        </View>

        {/* Navigation hints */}
        {media.length > 1 && (
          <>
            {currentIndex > 0 && (
              <View style={[styles.navHint, styles.navHintLeft]}>
                <Ionicons name="chevron-back" size={24} color={palette.onMediaMuted} />
              </View>
            )}
            {currentIndex < media.length - 1 && (
              <View style={[styles.navHint, styles.navHintRight]}>
                <Ionicons name="chevron-forward" size={24} color={palette.onMediaMuted} />
              </View>
            )}
          </>
        )}

        {/* Optional caption line (place/text), alongside the position counter above -- see
            `captionOf` above. Omitted entirely (not just empty) when there is nothing to show,
            so no caller that doesn't opt in ever gets this element. */}
        {caption ? (
          <View style={styles.captionBar} testID="full-screen-media-viewer-caption">
            <Text style={styles.captionText}>{caption}</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
});

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.mediaBackdrop,
  },

  // Media container
  mediaContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  fullVideo: {
    width: '100%',
    height: '100%',
  },

  // Video controls
  videoControlOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: p.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: p.onMediaControl,
  },
  progressBar: {
    height: '100%',
    backgroundColor: p.accent,
  },

  // Top bar
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 50 : 40,
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: p.overlayFaint,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  counter: {
    fontSize: 16,
    fontWeight: '600',
    color: p.onMedia,
  },
  placeholder: {
    width: 44,
  },

  // Navigation hints
  navHint: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navHintLeft: {
    left: 8,
  },
  navHintRight: {
    right: 8,
  },

  // Optional caption line -- see `captionOf` above. Only ever mounted when a caller opts in and
  // the current item has something to show.
  captionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: p.overlayFaint,
  },
  captionText: {
    color: p.onMedia,
    fontSize: 14,
    textAlign: 'center',
  },
}));

export default FullScreenMediaViewer;
