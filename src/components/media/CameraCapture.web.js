/**
 * CameraCapture Component - Web Version
 * 
 * Web-compatible stub. Camera requires native APIs.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { checkAbility } from '../../web/abilities';

export const CameraMode = {
  PHOTO: 'photo',
  VIDEO: 'video',
};

export const FlashMode = {
  OFF: 'off',
  ON: 'on',
  AUTO: 'auto',
};

export const CameraCapture = ({
  onCapture,
  onClose,
  mode = CameraMode.PHOTO,
  primaryColor: primaryColorProp,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryColor = primaryColorProp === undefined ? palette.accent : primaryColorProp;
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Ionicons name="camera-outline" size={64} color={palette.iconFaint} />
        </View>
        <Text style={styles.title}>Camera Not Available</Text>
        <Text style={styles.subtitle}>
          {checkAbility('camera').message ||
            "Your browser can't use the camera here. You can choose a photo instead, or use the Aqrava app."}
        </Text>
        {onClose && (
          <TouchableOpacity 
            style={[styles.closeButton, { backgroundColor: primaryColor }]} 
            onPress={onClose}
          >
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.mediaBackdrop,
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
    backgroundColor: p.mediaPanel,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    color: p.onMedia,
    marginBottom: 12,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: p.textMuted,
    textAlign: 'center',
    lineHeight: 24,
  },
  closeButton: {
    marginTop: 32,
    paddingVertical: 14,
    paddingHorizontal: 48,
    borderRadius: 25,
  },
  closeText: {
    fontSize: 17,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));

export default CameraCapture;
