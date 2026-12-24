/**
 * ShareMemorySheet - the share sheet opened from a memory.
 *
 * 053 T017 (contracts/screens.md "Share sheet"; FR-013; research.md R7, R10): rebuilt to the
 * four real actions -- Share link, Copy link, Then & Now, Save photo (own memories only) --
 * replacing the invented "Send to...", "Send in Message" and "Send via Email" rows, which
 * listed recipients nobody actually picked and did nothing at all when pressed.
 *
 * The shared/copied text is the exact fixed sentence web's `shareMemory.js` (053 T013) uses --
 * "A memory on FootPrint" plus the link, never a caption and never a photo's own address
 * (FR-013): a caption is the one thing a sender did not necessarily mean to hand to whoever
 * they shared the link with, and a photo address is exactly what a saved or shared link must
 * never be. The link opens the same shared `/memory/:entryId` page web links to (open to
 * anyone who may see the memory, not only the owner's own book), built from `getWebBaseUrl()`
 * so it is right on a dev build, a preview and in production without being told which it is.
 *
 * "Save photo" is gated on the memory being the viewer's own (`memory.isCurrentUser`), and
 * asks the server for a fresh signed address *every time it is pressed* -- never a stored or
 * previously-fetched one (049's link-expiry work; research.md R10) -- then downloads that
 * address and writes it to the device's photo library. It reports "Saved" only once that
 * download and library write have actually both finished, never optimistically.
 */

import React, { memo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Share,
  Alert,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import DerivativeImage from '../media/DerivativeImage';
import { MediaApi } from '../../api/MediaApi';
import { getWebBaseUrl } from '../../config/web.config';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

// Theme colors

/** The fixed sentence every shared memory carries, word for word (`contracts/screens.md`). */
export const SHARE_SENTENCE = 'A memory on FootPrint';

/** A link that opens this memory's page -- the same `/memory/:entryId` page web shares. */
export function shareUrl(memory, baseUrl = getWebBaseUrl()) {
  const id = memory?.entryId || memory?.id;
  return id ? `${baseUrl}/memory/${encodeURIComponent(id)}` : baseUrl;
}

/**
 * The fixed sentence plus the link, and nothing else (FR-013): no caption, no photo address.
 * What the native share sheet's message carries, and what is copied to the clipboard.
 */
export function shareText(memory, baseUrl) {
  return `${SHARE_SENTENCE} ${shareUrl(memory, baseUrl)}`;
}

/**
 * Share option button
 */
const ShareOption = memo(({ icon, label, color, onPress, disabled, testID, busy }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <TouchableOpacity
    style={styles.shareOption}
    onPress={onPress}
    disabled={disabled}
    testID={testID}
  >
    <View style={[styles.shareIconContainer, { backgroundColor: color, opacity: disabled ? 0.6 : 1 }]}>
      {busy ? (
        <ActivityIndicator color={palette.onPrimary} size="small" />
      ) : (
        <Ionicons name={icon} size={24} color={palette.onPrimary} />
      )}
    </View>
    <Text style={styles.shareLabel}>{label}</Text>
  </TouchableOpacity>
);
});

/**
 * Memory preview card
 */
const MemoryPreview = memo(({ memory }) => {
  const styles = useStyles();
  return (
  <View style={styles.preview}>
    <DerivativeImage media={memory.media[0]} style={styles.previewImage} />
    <View style={styles.previewInfo}>
      <Text style={styles.previewCaption} numberOfLines={2}>
        {memory.caption || 'Memory'}
      </Text>
      <Text style={styles.previewDate}>{memory.year}</Text>
    </View>
  </View>
);
});

/**
 * Main ShareMemorySheet component
 */
const ShareMemorySheet = ({
  visible,
  memory,
  onClose,
  onThenNow,
  onShared,
  onCopied,
  onSaved,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const [saving, setSaving] = useState(false);

  if (!memory) return null;

  const isOwn = memory.isCurrentUser === true;
  const text = shareText(memory);

  const handleShareLink = async () => {
    try {
      await Share.share({ message: text });
      onShared?.();
    } catch (error) {
      // A closed share sheet, or a platform refusal -- not a failure the user needs to hear
      // about twice; the sheet staying open is feedback enough.
      console.error('Error sharing memory link:', error);
    }
  };

  const handleCopyLink = async () => {
    try {
      await Clipboard.setStringAsync(text);
      Alert.alert('Link copied', 'This memory’s link was copied to your clipboard.');
      onCopied?.();
    } catch (error) {
      console.error('Error copying memory link:', error);
      Alert.alert('Could not copy link', 'Please try again.');
    }
  };

  const handleSavePhoto = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const mediaItem = memory?.media?.[0];
      const mediaId = mediaItem?.id ?? mediaItem?.mediaId;
      if (!mediaId) {
        throw new Error('There is no photo on this memory to save.');
      }

      const onWeb = Platform.OS === 'web';
      const permission = onWeb ? { granted: true } : await MediaLibrary.requestPermissionsAsync(true);
      if (!permission?.granted) {
        throw new Error('Allow photo library access to save this photo.');
      }

      // Always a fresh address, fetched now -- never the stored/cached one (FR-013;
      // research.md R10). A link this old is the one most likely to have expired.
      const fresh = await MediaApi.getMedia(mediaId);
      const url = typeof fresh?.url === 'string' && fresh.url ? fresh.url : null;
      if (!url) {
        throw new Error('Could not get this photo right now.');
      }

      if (onWeb) {
        // 076: a browser has no photo library to save into. Fetch the photo and download it from
        // an object URL (a cross-origin link ignores `download` and would replace this page); if the
        // fetch is refused, open the photo in a new tab so it can be saved from there.
        let blob = null;
        try {
          const response = await fetch(url);
          if (response.ok) blob = await response.blob();
        } catch {
          blob = null;
        }
        const link = document.createElement('a');
        if (blob) {
          const objectUrl = URL.createObjectURL(blob);
          link.href = objectUrl;
          link.download = `share-photo-${mediaId}.jpg`;
          link.click();
          setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
          onSaved?.();
        } else {
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener';
          link.click();
        }
        return;
      }

      const dest = `${FileSystem.cacheDirectory}share-photo-${mediaId}-${Date.now()}.jpg`;
      const { uri: localUri } = await FileSystem.downloadAsync(url, dest);
      await MediaLibrary.saveToLibraryAsync(localUri);

      // Only reported once the download and the library write have both actually finished --
      // never optimistically.
      Alert.alert('Saved', 'Photo saved to your device.');
      onSaved?.();
    } catch (error) {
      console.error('Error saving photo:', error);
      if (Platform.OS === 'web') window.alert(`Could not save photo
${error?.message || 'Please try again.'}`);
      else Alert.alert('Could not save photo', error?.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} />

        <View style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            {/* Handle */}
            <View style={styles.handleContainer}>
              <View style={styles.handle} />
            </View>

            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.headerTitle}>Share Memory</Text>
              <TouchableOpacity onPress={onClose} testID="share-sheet-close">
                <Ionicons name="close" size={24} color={palette.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Memory preview */}
            <MemoryPreview memory={memory} />

            {/* Share options -- exactly the contract's four, "Save photo" own-only */}
            <View style={styles.shareOptions}>
              <ShareOption
                icon="share-social"
                label="Share link"
                color={palette.twitterBlue}
                onPress={handleShareLink}
                testID="share-link-button"
              />
              <ShareOption
                icon="link"
                label="Copy link"
                color={palette.slateFill}
                onPress={handleCopyLink}
                testID="copy-link-button"
              />
              <ShareOption
                icon="git-compare"
                label="Then & Now"
                color={palette.primary}
                onPress={() => onThenNow?.(memory)}
                testID="then-now-button"
              />
              {isOwn && (
                <ShareOption
                  icon="download"
                  label="Save photo"
                  color={palette.successGreenFill}
                  onPress={handleSavePhoto}
                  disabled={saving}
                  busy={saving}
                  testID="save-photo-button"
                />
              )}
            </View>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
};

const useStyles = makeStyles((p) => ({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlay,
  },
  sheet: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },

  // Handle
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: p.fillNeutral,
    borderRadius: 2,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: p.lineGrey,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: p.text,
  },

  // Preview
  preview: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  previewImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: p.fillOnPanel,
  },
  previewInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  previewCaption: {
    fontSize: 14,
    fontWeight: '500',
    color: p.text,
    marginBottom: 4,
  },
  previewDate: {
    fontSize: 12,
    color: p.textSecondary,
  },

  // Share options
  shareOptions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 16,
    paddingBottom: 24,
  },
  shareOption: {
    alignItems: 'center',
    gap: 8,
  },
  shareIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareLabel: {
    fontSize: 11,
    color: p.text,
    fontWeight: '500',
  },
}));

export default ShareMemorySheet;
