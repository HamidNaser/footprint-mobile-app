/**
 * EntryMarker Components - Web Version
 * 
 * Web-compatible stubs for map markers.
 * Maps are not supported on web, so these are placeholder components.
 */

import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLook } from '../../theme/LookProvider';

/**
 * EntryMarker - Web Stub
 */
export const EntryMarker = memo(({ entry, onPress, clustered = false }) => {
  // On web, markers are not rendered (no map support)
  return null;
});

/**
 * ClusterMarker - Web Stub
 */
export const ClusterMarker = memo(({ count, onPress, color }) => {
  // 059: the default is the palette's primary (White #4361ee, as before); nothing is drawn on web.
  const { palette } = useLook();
  const fill = color ?? palette.primary;
  // On web, markers are not rendered (no map support)
  return null;
});

/**
 * UserMarker - Web Stub
 */
export const UserMarker = memo(({ heading, accuracy }) => {
  // On web, markers are not rendered (no map support)
  return null;
});

export default EntryMarker;
