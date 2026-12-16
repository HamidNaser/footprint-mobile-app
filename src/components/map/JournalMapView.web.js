/**
 * JournalMapView Component - Web Version
 * 
 * Web-compatible stub for the map view.
 * Maps are not supported on web, so we show a placeholder message.
 */

import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';


/**
 * JournalMapView - Web Version
 * Shows a "not supported" message since react-native-maps doesn't work on web
 */
export const JournalMapView = memo(({
  entries = [],
  selectedEntry = null,
  onEntryPress,
  onMapPress,
  showCurrentLocation = true,
  style,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <View style={[styles.container, style]}>
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Ionicons name="map-outline" size={64} color={palette.iconFaint} />
        </View>
        <Text style={styles.title}>Map View Not Available</Text>
        <Text style={styles.subtitle}>
          Map functionality is only available on iOS and Android devices.
        </Text>
        {entries.length > 0 && (
          <Text style={styles.entriesCount}>
            {entries.length} {entries.length === 1 ? 'entry' : 'entries'} with location data
          </Text>
        )}
      </View>
    </View>
  );
});

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.fillWeb,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    padding: 32,
    maxWidth: 400,
  },
  iconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: p.line,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: p.textLabel,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: p.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  entriesCount: {
    fontSize: 14,
    color: p.primaryText,
    marginTop: 16,
    fontWeight: '500',
  },
}));

export default JournalMapView;
