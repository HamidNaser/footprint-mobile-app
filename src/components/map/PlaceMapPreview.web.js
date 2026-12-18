/**
 * PlaceMapPreview Component (web)
 *
 * react-native-maps is native-only, so on web we render a lightweight static
 * preview with the place coordinates. Mirrors the native component's API.
 */

import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';


const PlaceMapPreview = memo(({ lat, lng, height = 160 }) => {
  const { palette } = useLook();
  const styles = useStyles();
  if (lat == null || lng == null) return null;

  return (
    <View style={[styles.container, { height }]}>
      <Ionicons name="map" size={40} color={palette.primaryText} />
      <Text style={styles.coords}>
        {lat.toFixed(4)}, {lng.toFixed(4)}
      </Text>
    </View>
  );
});

PlaceMapPreview.displayName = 'PlaceMapPreview';

const useStyles = makeStyles((p) => ({
  container: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 12,
    backgroundColor: p.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  coords: {
    fontSize: 13,
    color: p.textSecondary,
  },
}));

export default PlaceMapPreview;
