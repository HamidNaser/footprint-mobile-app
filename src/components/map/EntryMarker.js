/**
 * EntryMarker Component
 * 
 * Custom map marker for journal entries.
 * Shows a thumbnail of the entry's first photo if available,
 * or an icon indicating the entry type.
 */

import React, { memo, useMemo, useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Platform,
} from 'react-native';
import { Marker, Callout } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import DerivativeImage from '../media/DerivativeImage';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';


/**
 * A native marker is a snapshot of its view: with tracksViewChanges off it never repaints,
 * so a photo that becomes ready later stays a grey square. Track while the photo is pending
 * or loading; stop once it has settled, or after this long so a marker that never settles
 * does not repaint forever. The next state change turns it back on.
 */
export const TRACKING_CAP_MS = 5000;
const SETTLED = new Set(['loaded', 'unavailable', 'loadFailed', 'failed', 'uploadFailed']);

/**
 * Get the first photo (a media item) from entry content blocks
 */
const getFirstPhoto = (entry) => {
  if (!entry?.contentBlocks) return null;
  
  for (const block of entry.contentBlocks) {
    if (block.type === 'photos' && block.media?.length > 0) {
      return block.media[0]; // a media item; DerivativeImage picks the small copy
    }
  }
  return null;
};

/**
 * Get entry type icon
 */
const getEntryIcon = (entry) => {
  if (!entry?.contentBlocks) return 'document-text';
  
  for (const block of entry.contentBlocks) {
    if (block.type === 'photos') return 'image';
    if (block.type === 'videos') return 'videocam';
    if (block.type === 'audio') return 'mic';
  }
  return 'document-text';
};

/**
 * Format timestamp for callout
 */
const formatTime = (timestamp) => {
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

/**
 * Get text preview from entry
 */
const getTextPreview = (entry, maxLength = 50) => {
  if (!entry?.contentBlocks) return '';
  
  for (const block of entry.contentBlocks) {
    if (block.type === 'text' && block.content) {
      const text = block.content;
      if (text.length <= maxLength) return text;
      return text.substring(0, maxLength) + '...';
    }
  }
  return 'No description';
};

/**
 * Custom marker content
 */
const MarkerContent = memo(({ entry, size = 40, primaryColor: primaryColorProp, onPhotoState }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  const photo = useMemo(() => getFirstPhoto(entry), [entry]);
  const icon = useMemo(() => getEntryIcon(entry), [entry]);

  if (photo) {
    return (
      <View style={[styles.photoMarker, { width: size, height: size }]}>
        <DerivativeImage
          media={photo}
          onStateChange={onPhotoState}
          style={[styles.photoImage, { width: size - 4, height: size - 4 }]}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <View style={[styles.iconMarker, { width: size, height: size, backgroundColor: primaryColor }]}>
      <Ionicons name={icon} size={size * 0.5} color={palette.onPrimary} />
    </View>
  );
});

MarkerContent.displayName = 'MarkerContent';

/**
 * Callout content for marker
 */
const CalloutContent = memo(({ entry, primaryColor: primaryColorProp }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  const photo = useMemo(() => getFirstPhoto(entry), [entry]);
  const preview = useMemo(() => getTextPreview(entry), [entry]);
  const time = useMemo(() => formatTime(entry.createdAt), [entry.createdAt]);
  const locationName = entry.location?.name || 'Unknown location';

  return (
    <View style={styles.calloutContainer}>
      {photo && (
        <DerivativeImage media={photo} style={styles.calloutImage} resizeMode="cover" />
      )}
      <View style={styles.calloutContent}>
        <Text style={styles.calloutLocation} numberOfLines={1}>
          {locationName}
        </Text>
        <Text style={styles.calloutPreview} numberOfLines={2}>
          {preview}
        </Text>
        <Text style={styles.calloutTime}>{time}</Text>
      </View>
    </View>
  );
});

CalloutContent.displayName = 'CalloutContent';

/**
 * EntryMarker component
 */
export const EntryMarker = memo(({
  entry,
  onPress,
  onCalloutPress,
  markerSize = 40,
  showCallout = true,
  primaryColor: primaryColorProp,
  coordinate,
  ...props
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  const hasPhoto = useMemo(() => !!getFirstPhoto(entry), [entry]);
  // Icon-only markers start settled; a photo marker tracks until its photo settles.
  const [tracking, setTracking] = useState(hasPhoto);
  const capRef = useRef(null);
  const clearCap = useCallback(() => {
    if (capRef.current !== null) {
      clearTimeout(capRef.current);
      capRef.current = null;
    }
  }, []);
  const onPhotoState = useCallback(
    (status) => {
      clearCap();
      if (SETTLED.has(status)) {
        setTracking(false);
      } else {
        setTracking(true);
        capRef.current = setTimeout(() => {
          capRef.current = null;
          setTracking(false);
        }, TRACKING_CAP_MS);
      }
    },
    [clearCap]
  );
  useEffect(() => clearCap, [clearCap]);

  // Use provided coordinate or entry's location
  const markerCoordinate = coordinate || {
    latitude: entry.location?.lat,
    longitude: entry.location?.lng,
  };

  // Don't render if no valid coordinates
  if (!markerCoordinate.latitude || !markerCoordinate.longitude) {
    return null;
  }

  return (
    <Marker
      coordinate={markerCoordinate}
      onPress={onPress}
      tracksViewChanges={tracking}
      {...props}
    >
      <MarkerContent 
        entry={entry} 
        size={markerSize} 
        primaryColor={primaryColor}
        onPhotoState={onPhotoState}
      />
      {showCallout && (
        <Callout 
          onPress={onCalloutPress}
          style={styles.callout}
          tooltip={Platform.OS === 'ios'}
        >
          <CalloutContent entry={entry} primaryColor={primaryColor} />
        </Callout>
      )}
    </Marker>
  );
});

EntryMarker.displayName = 'EntryMarker';

/**
 * Cluster marker for multiple entries at same location
 */
export const ClusterMarker = memo(({
  count,
  coordinate,
  onPress,
  size = 44,
  primaryColor: primaryColorProp,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  return (
  <Marker
    coordinate={coordinate}
    onPress={onPress}
    tracksViewChanges={false}
  >
    <View style={[styles.clusterMarker, { width: size, height: size, backgroundColor: primaryColor }]}>
      <Text style={styles.clusterText}>{count}</Text>
    </View>
  </Marker>
);
});

ClusterMarker.displayName = 'ClusterMarker';

/**
 * User location marker
 */
export const UserMarker = memo(({
  coordinate,
  size = 20,
  primaryColor: primaryColorProp,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  return (
  <Marker
    coordinate={coordinate}
    tracksViewChanges={false}
    anchor={{ x: 0.5, y: 0.5 }}
  >
    <View style={styles.userMarkerOuter}>
      <View style={[styles.userMarkerInner, { width: size, height: size, backgroundColor: primaryColor }]} />
    </View>
  </Marker>
);
});

UserMarker.displayName = 'UserMarker';

const useStyles = makeStyles((p) => ({
  // Photo marker
  photoMarker: {
    borderRadius: 8,
    borderWidth: 2,
    borderColor: p.onMedia,
    backgroundColor: p.onMedia,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  photoImage: {
    borderRadius: 6,
  },

  // Icon marker
  iconMarker: {
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: p.onMedia,
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },

  // Callout
  callout: {
    width: 220,
  },
  calloutContainer: {
    backgroundColor: p.surface,
    borderRadius: 12,
    overflow: 'hidden',
    minWidth: 200,
    maxWidth: 250,
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  calloutImage: {
    width: '100%',
    height: 100,
  },
  calloutContent: {
    padding: 12,
  },
  calloutLocation: {
    fontSize: 14,
    fontWeight: '600',
    color: p.textLabel,
    marginBottom: 4,
  },
  calloutPreview: {
    fontSize: 13,
    color: p.textMuted,
    lineHeight: 18,
    marginBottom: 6,
  },
  calloutTime: {
    fontSize: 11,
    color: p.iconMuted,
  },

  // Cluster marker
  clusterMarker: {
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: p.onMedia,
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  clusterText: {
    color: p.onPrimary,
    fontSize: 14,
    fontWeight: 'bold',
  },

  // User marker
  userMarkerOuter: {
    padding: 8,
    backgroundColor: p.primaryWash,
    borderRadius: 50,
  },
  userMarkerInner: {
    borderRadius: 50,
    borderWidth: 3,
    borderColor: p.onMedia,
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
}));

export default EntryMarker;
