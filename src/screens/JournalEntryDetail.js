/**
 * JournalEntryDetail Screen
 * 
 * Full-screen view of a journal entry with:
 * - Full content display
 * - Photo/video gallery
 * - Audio playback
 * - Edit and delete actions
 * - Sync status
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  Alert,
  StatusBar,
  Modal,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../components/Avatar';
import DerivativeImage from '../components/media/DerivativeImage';
import { FailedSlot } from '../components/media/FailedTile';
import { parseDateKey } from '../utils/journalDate';
import { VideoView, useVideoPlayer } from 'expo-video';
import { FreshAudioPlayer } from '../components/media/FreshAudioPlayer';
import { useFreshMediaUrl } from '../hooks/useFreshMediaUrl';
import { VideoThumbnail } from '../components/media/VideoThumbnail';
import { canPlay, useMediaPlayback } from '../components/media/videoPlayback';
import VideoPlaybackNotice from '../components/media/VideoPlaybackNotice';
import { formatPeriodDate } from '../utils/periodDate';
// The card's own words for a memory the server would not share, so this screen says the same
// thing the card that opened it said (SC-010).
import { NOT_SHARED_YET, peopleCountLabel } from '../components/journal/shareLabels';
import AddedLaterMark from '../components/journal/AddedLaterMark';
import { pieceIsAddedLater } from '../utils/addedLater';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { inkFor } from '../theme/palettes';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * Format date for display
 */
const formatDate = (value) => {
  // Takes the entry's civil day when it has one, so a backdated entry shows the day it is
  // *about* rather than the day it was typed. parseDateKey anchors a `YYYY-MM-DD` to local
  // midnight; `new Date` would read it as UTC and render the previous day west of UTC.
  const date = parseDateKey(value);
  if (!date) return '';
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

/**
 * Format time for display
 */
const formatTime = (timestamp) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Get sync status config
 */
const getSyncStatusConfig = (status, palette) => {
  switch (status) {
    case 'synced':
      return { icon: 'cloud-done', color: palette.success, label: 'Synced to cloud' };
    case 'syncing':
      return { icon: 'cloud-upload', color: palette.accentText, label: 'Syncing...' };
    case 'pending':
      return { icon: 'cloud-offline', color: palette.warning, label: 'Waiting to sync' };
    case 'conflict':
      return { icon: 'warning', color: palette.danger, label: 'Sync conflict' };
    case 'local_only':
      return { icon: 'phone-portrait', color: palette.textMuted, label: 'Local only' };
    default:
      return { icon: 'cloud', color: palette.textMuted, label: 'Unknown' };
  }
};

/**
 * Full-screen image viewer modal
 */
const ImageViewerModal = ({ visible, images, initialIndex, onClose }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const flatListRef = useRef(null);

  const renderItem = ({ item }) => (
    <View style={styles.viewerImageContainer}>
      <DerivativeImage
        media={item}
        variant="display"
        style={styles.viewerImage}
        resizeMode="contain"
      />
    </View>
  );

  const handleScroll = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setCurrentIndex(index);
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.viewerContainer}>
        <StatusBar barStyle="light-content" />
        
        {/* Header */}
        <View style={styles.viewerHeader}>
          <TouchableOpacity style={styles.viewerCloseButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.onMedia} />
          </TouchableOpacity>
          <Text style={styles.viewerCounter}>
            {currentIndex + 1} / {images.length}
          </Text>
          <View style={styles.viewerCloseButton} />
        </View>

        {/* Images */}
        <FlatList
          ref={flatListRef}
          data={images}
          renderItem={renderItem}
          keyExtractor={(item, index) => item.localId || `image-${index}`}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleScroll}
          initialScrollIndex={initialIndex}
          getItemLayout={(_, index) => ({
            length: SCREEN_WIDTH,
            offset: SCREEN_WIDTH * index,
            index,
          })}
        />
      </View>
    </Modal>
  );
};

/**
 * Video player modal
 */
const VideoPlayerModal = ({ visible, video, onClose, isOwn }) => {
  const styles = useStyles();
  const { palette } = useLook();
  // 049 T016: the owner's own video with no file here asks for a fresh address first; null while it
  // does, so no player starts on a link the phone received days ago.
  const uri = useFreshMediaUrl({
    mediaId: video?.id || video?.mediaId,
    storedUrl: video?.serverUrl,
    localUri: video?.localPath,
    isOwn,
  });
  // Called unconditionally with a conditional source: the modal renders whether or not a
  // video is selected, and a hook cannot be skipped on the empty pass.
  // 062: where the playable copy stands. Absent plays the original as before; ready plays the
  // copy; unknown / preparing / failed start no player (a play that fails, SC-004).
  const playback = useMediaPlayback(video);
  const sourceUri = playback.state === 'ready' ? playback.url : playback.state === 'absent' ? uri : null;
  const player = useVideoPlayer(
    video && sourceUri ? { uri: sourceUri } : null
  );

  // Play when opened, pause when dismissed -- otherwise a closed modal keeps playing.
  useEffect(() => {
    // Only touch the player when there is something loaded in it. This modal stays mounted
    // with `video` null for the life of the screen, and calling pause() on a player with no
    // source throws NotFoundException rather than doing nothing.
    if (!video || !sourceUri) return;

    if (visible) {
      player.play();
    } else {
      player.pause();
    }
  }, [visible, video, sourceUri, player]);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.viewerContainer}>
        <StatusBar barStyle="light-content" />
        
        <View style={styles.viewerHeader}>
          <TouchableOpacity style={styles.viewerCloseButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.onMedia} />
          </TouchableOpacity>
          <Text style={styles.viewerCounter}>Video</Text>
          <View style={styles.viewerCloseButton} />
        </View>

        {video && canPlay(playback) && (
          <VideoView
            player={player}
            style={styles.fullVideo}
            contentFit="contain"
            nativeControls
          />
        )}
        {video && !canPlay(playback) && <VideoPlaybackNotice playback={playback} media={video} />}
      </View>
    </Modal>
  );
};

/**
 * Main JournalEntryDetail component
 */
export const JournalEntryDetail = ({
  entry,
  user,
  onEdit,
  onDelete,
  onBack,
  onLocationPress,
  primaryColor: primaryColorProp,
  // 049 T016: whether this is the reader's own memory; only then is a fresh media address asked for.
  isOwn = false,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryColor = primaryColorProp === undefined ? palette.accent : primaryColorProp;
  const primaryInk = inkFor(palette, primaryColor);
  const [imageViewerVisible, setImageViewerVisible] = useState(false);
  const [imageViewerIndex, setImageViewerIndex] = useState(0);
  const [videoPlayerVisible, setVideoPlayerVisible] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null);

  if (!entry) {
    return (
      <View style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={48} color={palette.danger} />
          <Text style={styles.errorText}>Entry not found</Text>
        </View>
      </View>
    );
  }

  // Extract content blocks
  const textBlocks = entry.contentBlocks?.filter(b => b.type === 'text') || [];
  const photos = entry.contentBlocks
    ?.filter(b => b.type === 'photos')
    .flatMap(b => b.media) || [];
  const videos = entry.contentBlocks
    ?.filter(b => b.type === 'video')
    .flatMap(b => b.media) || [];
  // The waveform sits on the **block**, not on the media item (`journalBlocks.js` writes
  // `waveform` onto the audio block), so it is carried down here -- `AudioPlayer` takes it per
  // player. Read off the item alone, as this used to be, every clip in the detail view drew a
  // flat placeholder bar instead of its own levels (review fix, Minor 10). The item's own value
  // wins where it has one, so a shape that ever carries it there is not overwritten.
  const audioItems = entry.contentBlocks
    ?.filter(b => b.type === 'audio')
    .flatMap(b => (b.media || []).map(m => ({ ...m, waveform: m.waveform ?? b.waveform, addedLater: pieceIsAddedLater(b, entry) }))) || [];
  const location = entry.location || entry.contentBlocks?.find(b => b.type === 'location')?.location;

  const syncConfig = getSyncStatusConfig(entry.syncStatus, palette);

  /**
   * Open image viewer
   */
  const openImageViewer = (index) => {
    setImageViewerIndex(index);
    setImageViewerVisible(true);
  };

  /**
   * Open video player
   */
  const openVideoPlayer = (video) => {
    setSelectedVideo(video);
    setVideoPlayerVisible(true);
  };

  /**
   * Handle delete
   */
  const handleDelete = () => {
    Alert.alert(
      'Delete Entry',
      'Are you sure you want to delete this journal entry? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => onDelete?.(entry),
        },
      ]
    );
  };

  // The pencil and the trash replace the old "⋯" → "Entry Options" menu (067 T035, FR-001,
  // FR-007, FR-018, research R10): each shown only when this is the reader's own memory *and*
  // the handler for it is actually wired. `isOwn` alone is not enough -- `JournalScreen` leaves
  // `onEdit`/`onDelete` undefined for a read-only server copy it holds no local row for, which is
  // how "no Edit, no Delete" is expressed for that case today, same as before this task.
  const canEdit = isOwn && typeof onEdit === 'function';
  const canDelete = isOwn && typeof onDelete === 'function';

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerButton} onPress={onBack}>
          <Ionicons name="arrow-back" size={24} color={palette.textStrong} />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          {/*
            * A period date shows only what is real (FR-013c). An entry dated "1978" in the
            * holding area stores 1 January 1978, and rendering the stored day back would show
            * somebody a day they never supplied. `entry.createdAt` is always a real instant, so
            * the fallback keeps the ordinary format.
            */}
          <Text style={styles.headerDate}>
            {entry.datePrecision && entry.datePrecision !== 'day'
              ? formatPeriodDate(entry.date, entry.datePrecision)
              : formatDate(entry.date) || formatDate(entry.createdAt)}
          </Text>
        </View>
        <View style={styles.headerActions}>
          {canEdit && (
            <TouchableOpacity
              testID="entry-detail-edit"
              style={styles.headerButton}
              onPress={() => onEdit(entry)}
            >
              <Ionicons name="create-outline" size={24} color={palette.textStrong} />
            </TouchableOpacity>
          )}
          {canDelete && (
            <TouchableOpacity
              testID="entry-detail-delete"
              style={styles.headerButton}
              onPress={handleDelete}
            >
              <Ionicons name="trash-outline" size={24} color={palette.textStrong} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* User info */}
        <View style={styles.userInfo}>
          {/* Initials when there is no photo, never a stranger's face (055 User Story 3
              item 5). */}
          <Avatar src={user?.avatarUrl} name={user?.name} size={48} style={styles.avatar} />
          <View style={styles.userDetails}>
            <Text style={styles.userName}>{user?.name || 'You'}</Text>
            <Text style={styles.entryTime}>{formatTime(entry.createdAt)}</Text>
          </View>
        </View>

        {/* Text content */}
        {textBlocks.map((block, index) => (
          <View key={index} style={styles.textBlock}>
            <Text style={styles.textContent}>{block.content}</Text>
            {pieceIsAddedLater(block, entry) && <AddedLaterMark />}
          </View>
        ))}

        {/* Photos */}
        {photos.length > 0 && (
          <View style={styles.mediaSection}>
            <View style={styles.photoGrid}>
              {photos.map((photo, index) => (
                // A failed photo's Try again sits beside the touchable, not inside it.
                <FailedSlot
                  key={photo.localId || index}
                  style={[
                    styles.photoItem,
                    photos.length === 1 && styles.photoItemSingle,
                  ]}
                >
                  {(onFailedOwner) => (
                    <TouchableOpacity style={{ flex: 1 }} onPress={() => openImageViewer(index)}>
                      <DerivativeImage
                        media={photo}
                        variant={photos.length === 1 ? 'display' : 'grid'}
                        style={styles.photo}
                        resizeMode="cover"
                        onFailedOwner={onFailedOwner}
                      />
                    </TouchableOpacity>
                  )}
                </FailedSlot>
              ))}
            </View>
          </View>
        )}

        {/* Videos */}
        {videos.length > 0 && (
          <View style={styles.mediaSection}>
            <Text style={styles.mediaSectionTitle}>Videos</Text>
            <View style={styles.videoGrid}>
              {videos.map((video, index) => (
                // A failed video's Try again sits beside the touchable, not inside it.
                <FailedSlot key={video.localId || video.id || index} style={styles.videoItem}>
                  {(onFailedOwner) => (
                    <TouchableOpacity onPress={() => openVideoPlayer(video)}>
                      <VideoThumbnail
                        media={video}
                        duration={video.duration}
                        width={(SCREEN_WIDTH - 48) / 2}
                        height={100}
                        showDuration
                        showPlayIcon
                        onFailedOwner={onFailedOwner}
                      />
                    </TouchableOpacity>
                  )}
                </FailedSlot>
              ))}
            </View>
          </View>
        )}

        {/* Audio */}
        {audioItems.length > 0 && (
          <View style={styles.mediaSection}>
            <Text style={styles.mediaSectionTitle}>Voice Recordings</Text>
            {audioItems.map((audio, index) => (
              <React.Fragment key={audio.localId || index}>
                <FreshAudioPlayer
                  audio={audio}
                  isOwn={isOwn}
                  waveformData={audio.waveform}
                  primaryColor={primaryColor}
                  style={styles.audioPlayer}
                />
                {audio.addedLater && <AddedLaterMark />}
              </React.Fragment>
            ))}
          </View>
        )}

        {/* Location */}
        {location && (
          <TouchableOpacity 
            style={styles.locationSection}
            onPress={() => onLocationPress?.(location)}
          >
            <Ionicons name="location" size={20} color={primaryInk} />
            <Text style={[styles.locationText, { color: primaryInk }]}>
              {location.name || `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={palette.textMuted} />
          </TouchableOpacity>
        )}

        {/* Metadata */}
        <View style={styles.metadataSection}>
          {/* The audience, or -- when the server could not apply it -- "Not shared yet" in its
              place (FR-011, SC-010).

              SC-010 is worded about *memories*, not about cards: this is the screen a tap on a
              Journal card opens, so a card that honestly reads "Not shared yet" opened a screen
              that still read "Family" over a memory on nobody else's screen. The words are the
              card's own, from `shareLabels`, so the two surfaces cannot drift apart.

              Replaced for any truthy `shareState`, not only the two known values: saying less
              than the truth is safe here, saying more is not (*sharing fails closed*).

              The *tap* stays on the card. FR-011 gives the audience choice to its refused line,
              and this screen's own entry points are T060's. */}
          {entry.shareState ? (
            <View style={styles.metadataRow}>
              <Ionicons name="eye-off-outline" size={18} color={palette.textMuted} />
              <Text style={styles.metadataText}>{NOT_SHARED_YET}</Text>
            </View>
          ) : (
            entry.visibility && (entry.visibility !== 'custom' || peopleCountLabel(entry)) && (
              <View style={styles.metadataRow}>
                <Ionicons
                  name={entry.visibility === 'private' ? 'lock-closed-outline' : 'people-outline'}
                  size={18}
                  color={palette.textMuted}
                />
                <Text style={styles.metadataText}>
                  {peopleCountLabel(entry) ??
                    entry.visibility.charAt(0).toUpperCase() + entry.visibility.slice(1)}
                </Text>
              </View>
            )
          )}

          {/* Sync status */}
          <View style={styles.metadataRow}>
            <Ionicons name={syncConfig.icon} size={18} color={syncConfig.color} />
            <Text style={[styles.metadataText, { color: syncConfig.color }]}>
              {syncConfig.label}
            </Text>
          </View>

          {/* Last updated */}
          {entry.updatedAt != null && entry.updatedAt !== entry.createdAt && (
            <View style={styles.metadataRow}>
              <Ionicons name="time-outline" size={18} color={palette.textMuted} />
              <Text style={styles.metadataText}>
                Edited {formatDate(entry.updatedAt)}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Image viewer modal */}
      <ImageViewerModal
        visible={imageViewerVisible}
        images={photos}
        initialIndex={imageViewerIndex}
        onClose={() => setImageViewerVisible(false)}
      />

      {/* Video player modal */}
      <VideoPlayerModal
        visible={videoPlayerVisible}
        video={selectedVideo}
        isOwn={isOwn}
        onClose={() => {
          setVideoPlayerVisible(false);
          setSelectedVideo(null);
        }}
      />
    </View>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.surface,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 50 : 10,
    paddingHorizontal: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  headerButton: {
    padding: 8,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    alignItems: 'center',
  },
  headerDate: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textStrong,
  },

  // Content
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },

  // User info
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: p.fillOnPanel,
  },
  userDetails: {
    marginLeft: 12,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textStrong,
  },
  entryTime: {
    fontSize: 14,
    color: p.textMuted,
    marginTop: 2,
  },

  // Text
  textBlock: {
    marginBottom: 16,
  },
  textContent: {
    fontSize: 17,
    lineHeight: 26,
    color: p.textLabel,
  },

  // Media sections
  mediaSection: {
    marginBottom: 20,
  },
  mediaSectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: p.textMuted,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // Photos
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  photoItem: {
    width: (SCREEN_WIDTH - 36) / 2,
    height: 150,
    borderRadius: 12,
    overflow: 'hidden',
  },
  photoItemSingle: {
    width: SCREEN_WIDTH - 32,
    height: 250,
  },
  photo: {
    width: '100%',
    height: '100%',
  },

  // Videos
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  videoItem: {
    borderRadius: 12,
    overflow: 'hidden',
  },

  // Audio
  audioPlayer: {
    marginBottom: 8,
    backgroundColor: p.background,
    borderRadius: 12,
  },

  // Location
  locationSection: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.background,
    padding: 12,
    borderRadius: 12,
    marginBottom: 20,
  },
  locationText: {
    flex: 1,
    fontSize: 15,
    marginLeft: 8,
  },

  // Metadata
  metadataSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.line,
    paddingTop: 16,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  metadataText: {
    fontSize: 14,
    color: p.textMuted,
    marginLeft: 8,
  },

  // Error
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  errorText: {
    fontSize: 16,
    color: p.textMuted,
    marginTop: 12,
  },

  // Image viewer
  viewerContainer: {
    flex: 1,
    backgroundColor: p.mediaBackdrop,
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 50 : 10,
    paddingHorizontal: 8,
    paddingBottom: 12,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: p.overlay,
  },
  viewerCloseButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerCounter: {
    color: p.onMedia,
    fontSize: 16,
    fontWeight: '600',
  },
  viewerImageContainer: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT - 150,
  },
  fullVideo: {
    flex: 1,
    width: SCREEN_WIDTH,
  },
}));

export default JournalEntryDetail;
