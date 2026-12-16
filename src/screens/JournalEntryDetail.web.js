/**
 * JournalEntryDetail Screen - Web Version
 * 
 * Web-compatible version that doesn't use expo-av Video.
 */

import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Platform,
  StatusBar,
  Modal,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Avatar from '../components/Avatar';
import DerivativeImage from '../components/media/DerivativeImage';
import { FailedSlot } from '../components/media/FailedTile';
import { parseDateKey } from '../utils/journalDate';
import { FreshAudioPlayer } from '../components/media/FreshAudioPlayer';
import { VideoThumbnail } from '../components/media/VideoThumbnail';
// The card's own words for a memory the server would not share (SC-010).
import { NOT_SHARED_YET, peopleCountLabel } from '../components/journal/shareLabels';
import AddedLaterMark from '../components/journal/AddedLaterMark';
import { pieceIsAddedLater } from '../utils/addedLater';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { inkFor } from '../theme/palettes';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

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

const formatTime = (timestamp) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
};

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
        <View style={styles.viewerHeader}>
          <TouchableOpacity style={styles.viewerCloseButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.onMedia} />
          </TouchableOpacity>
          <Text style={styles.viewerCounter}>
            {currentIndex + 1} / {images.length}
          </Text>
          <View style={styles.viewerCloseButton} />
        </View>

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
 * Video player modal - Web version (no native video support)
 */
const VideoPlayerModal = ({ visible, video, onClose }) => {
  const styles = useStyles();
  const { palette } = useLook();
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.viewerContainer}>
        <View style={styles.viewerHeader}>
          <TouchableOpacity style={styles.viewerCloseButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.onMedia} />
          </TouchableOpacity>
          <Text style={styles.viewerCounter}>Video</Text>
          <View style={styles.viewerCloseButton} />
        </View>

        <View style={styles.videoPlaceholder}>
          <Ionicons name="videocam" size={64} color={palette.textMuted} />
          <Text style={styles.videoPlaceholderTitle}>Video Playback</Text>
          <Text style={styles.videoPlaceholderText}>
            Video playback is not available on web.{'\n'}
            Please use the mobile app to view videos.
          </Text>
        </View>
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
  // 049 T016: the reader's own memory (a fresh media address is asked for only then).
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

  const openImageViewer = (index) => {
    setImageViewerIndex(index);
    setImageViewerVisible(true);
  };

  const openVideoPlayer = (video) => {
    setSelectedVideo(video);
    setVideoPlayerVisible(true);
  };

  const handleDelete = () => {
    if (typeof window !== 'undefined' && window.confirm) {
      if (window.confirm('Are you sure you want to delete this journal entry?')) {
        onDelete?.(entry);
      }
    }
  };

  const showMenu = () => {
    // On web, use a simple approach
    const choice = typeof window !== 'undefined' && window.prompt 
      ? window.prompt('Enter action: edit / delete')
      : null;
    if (choice === 'edit') onEdit?.(entry);
    if (choice === 'delete') handleDelete();
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerButton} onPress={onBack}>
          <Ionicons name="arrow-back" size={24} color={palette.textStrong} />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          <Text style={styles.headerDate}>{formatDate(entry.date) || formatDate(entry.createdAt)}</Text>
        </View>
        <TouchableOpacity style={styles.headerButton} onPress={showMenu}>
          <Ionicons name="ellipsis-horizontal" size={24} color={palette.textStrong} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* User info */}
        <View style={styles.userInfo}>
          {/* Initials when there is no photo, never a stranger's face (055 User Story 3
              item 5) -- the same rule as the native screen beside this one. */}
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
          {/* The audience, or "Not shared yet" in its place -- the same rule, and the same
              words, as the native screen beside this one (FR-011, SC-010). A twin left behind
              is the same lie on another platform. */}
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

          <View style={styles.metadataRow}>
            <Ionicons name={syncConfig.icon} size={18} color={syncConfig.color} />
            <Text style={[styles.metadataText, { color: syncConfig.color }]}>
              {syncConfig.label}
            </Text>
          </View>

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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    paddingHorizontal: 8,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  headerButton: {
    padding: 8,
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
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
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
  textBlock: {
    marginBottom: 16,
  },
  textContent: {
    fontSize: 17,
    lineHeight: 26,
    color: p.textLabel,
  },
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
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  videoItem: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  audioPlayer: {
    marginBottom: 8,
    backgroundColor: p.background,
    borderRadius: 12,
  },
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  errorText: {
    fontSize: 17,
    color: p.danger,
    marginTop: 16,
  },
  viewerContainer: {
    flex: 1,
    backgroundColor: p.mediaBackdrop,
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  viewerCloseButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerCounter: {
    fontSize: 16,
    color: p.onMedia,
    fontWeight: '500',
  },
  viewerImageContainer: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT - 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewerImage: {
    width: SCREEN_WIDTH,
    height: '100%',
  },
  videoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  videoPlaceholderTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: p.onMedia,
    marginTop: 16,
  },
  videoPlaceholderText: {
    fontSize: 15,
    color: p.textMuted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 22,
  },
}));

export default JournalEntryDetail;
