/**
 * EntryGalleryModal Component (Web Version)
 * 
 * Shows a full-screen modal with:
 * - Map placeholder (showing coordinates) at the top
 * - Photos row (scrollable)
 * - Videos row (scrollable)
 * 
 * Tapping on a photo/video opens the full-screen viewer.
 * 
 * Note: This is the web version without react-native-maps
 */

import React, { memo, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VideoThumbnail } from '../media/VideoThumbnail';
import DerivativeImage from '../media/DerivativeImage';
import { FailedSlot } from '../media/FailedTile';
import { parseDateKey } from '../../utils/journalDate';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAP_HEIGHT = 200;
const MEDIA_ITEM_SIZE = 120;

/**
 * Map placeholder for web (shows coordinates)
 */
const MapSection = memo(({ location }) => {
  const styles = useStyles();
  const { palette } = useLook();
  if (!location) {
    return (
      <View style={styles.mapPlaceholder}>
        <Ionicons name="location-outline" size={32} color={palette.textMuted} />
        <Text style={styles.mapPlaceholderText}>No location data</Text>
      </View>
    );
  }

  return (
    <View style={styles.mapPlaceholder}>
      <Ionicons name="map-outline" size={40} color={palette.accentText} />
      <Text style={styles.mapLocationName}>{location.name || 'Location'}</Text>
      <Text style={styles.mapCoordinates}>
        {location.lat?.toFixed(4)}, {location.lng?.toFixed(4)}
      </Text>
    </View>
  );
});

/**
 * Media row component for photos or videos
 */
const MediaRow = memo(({ 
  title, 
  items, 
  type, 
  onItemPress, 
  primaryColor 
}) => {
  const styles = useStyles();
  if (!items || items.length === 0) return null;

  return (
    <View style={styles.mediaSection}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.mediaScrollContent}
      >
        {items.map((item, index) =>
          type === 'photo' ? (
            <TouchableOpacity
              key={item.id || index}
              style={styles.mediaItem}
              onPress={() => onItemPress?.(items, index)}
              activeOpacity={0.8}
            >
              <DerivativeImage
                media={item}
                style={styles.mediaImage}
                resizeMode="cover"
              />
            </TouchableOpacity>
          ) : (
            // A failed video's Try again sits beside the touchable, not inside it (final review
            // I1). VideoThumbnail draws its own play overlay once there is a poster to show.
            <FailedSlot key={item.id || index} style={styles.mediaItem}>
              {(onFailedOwner) => (
                <TouchableOpacity onPress={() => onItemPress?.(items, index)} activeOpacity={0.8}>
                  <View style={styles.videoThumbnailContainer}>
                    <VideoThumbnail
                      media={item}
                      width={MEDIA_ITEM_SIZE}
                      height={MEDIA_ITEM_SIZE}
                      onFailedOwner={onFailedOwner}
                    />
                  </View>
                </TouchableOpacity>
              )}
            </FailedSlot>
          ),
        )}
      </ScrollView>
    </View>
  );
});

/**
 * Main EntryGalleryModal component (Web Version)
 */
export const EntryGalleryModal = memo(({
  visible,
  entry,
  onClose,
  onPhotoPress,
  onVideoPress,
  primaryColor: primaryColorProp,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryColor = primaryColorProp === undefined ? palette.accent : primaryColorProp;
  // Extract photos and videos from content blocks
  const { photos, videos, location } = useMemo(() => {
    const photos = [];
    const videos = [];
    let location = entry?.location || null;

    entry?.contentBlocks?.forEach(block => {
      if (block.type === 'photos' && block.media) {
        photos.push(...block.media);
      } else if (block.type === 'video' && block.media) {
        videos.push(...(Array.isArray(block.media) ? block.media : [block.media]));
      } else if (block.type === 'location' && block.location) {
        location = block.location;
      }
    });

    return { photos, videos, location };
  }, [entry]);

  // Format entry date
  const entryDate = useMemo(() => {
    // The civil day the entry is *about*, not the instant it was recorded: something
    // written today about last week belongs to last week, and this header is the only
    // thing telling the reader which day they are looking at. Falls through to
    // `createdAt` if the civil day is missing or unparseable, rather than blanking.
    const date = parseDateKey(entry?.date) || parseDateKey(entry?.createdAt);
    if (!date) return '';
    return date.toLocaleDateString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }, [entry?.date, entry?.createdAt]);

  if (!entry) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.text} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Gallery</Text>
            <Text style={styles.headerDate}>{entryDate}</Text>
          </View>
          <View style={styles.headerRight} />
        </View>

        <ScrollView 
          style={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Map Section */}
          <MapSection location={location} />

          {/* Photos Section */}
          <MediaRow
            title={`Photos (${photos.length})`}
            items={photos}
            type="photo"
            onItemPress={onPhotoPress}
            primaryColor={primaryColor}
          />

          {/* Videos Section */}
          <MediaRow
            title={`Videos (${videos.length})`}
            items={videos}
            type="video"
            onItemPress={onVideoPress}
            primaryColor={primaryColor}
          />

          {/* Empty state if no media */}
          {photos.length === 0 && videos.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="images-outline" size={48} color={palette.iconFaint} />
              <Text style={styles.emptyText}>No media in this entry</Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
});

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.fillLightPage,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.lineLight,
    backgroundColor: p.surface,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  headerDate: {
    fontSize: 12,
    color: p.textMuted,
    marginTop: 2,
  },
  headerRight: {
    width: 44,
  },

  // Content
  content: {
    flex: 1,
  },

  // Map section placeholder
  mapPlaceholder: {
    height: MAP_HEIGHT,
    backgroundColor: p.fillGallery,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapPlaceholderText: {
    fontSize: 14,
    color: p.textMuted,
    marginTop: 8,
  },
  mapLocationName: {
    fontSize: 15,
    fontWeight: '600',
    color: p.text,
    marginTop: 8,
  },
  mapCoordinates: {
    fontSize: 12,
    color: p.textMuted,
    marginTop: 4,
  },

  // Media sections
  mediaSection: {
    marginTop: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: p.text,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  mediaScrollContent: {
    paddingHorizontal: 16,
    gap: 10,
  },
  mediaItem: {
    width: MEDIA_ITEM_SIZE,
    height: MEDIA_ITEM_SIZE,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: p.lineLight,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  videoThumbnailContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlayFaint,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Empty state
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 15,
    color: p.textMuted,
    marginTop: 12,
  },
}));

export default EntryGalleryModal;
