/**
 * AudioRecorder Component - Web Version
 * 
 * Web-compatible stub. Audio recording requires native APIs.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

export const RecordingQuality = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
};

export const RecordingState = {
  IDLE: 'idle',
  RECORDING: 'recording',
  PAUSED: 'paused',
};

export const AudioRecorder = ({
  onRecordingComplete,
  onCancel,
  primaryColor: primaryColorProp,
  style,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  // Not drawn on web (there is no recorder here); kept so the prop keeps its meaning and default.
  const primaryColor = primaryColorProp === undefined ? palette.danger : primaryColorProp;
  return (
    <View style={[styles.container, style]}>
      <View style={styles.iconContainer}>
        <Ionicons name="mic-off-outline" size={48} color={palette.iconFaint} />
      </View>
      <Text style={styles.title}>Audio Recording Not Available</Text>
      <Text style={styles.subtitle}>
        Audio recording is only available on iOS and Android devices.
      </Text>
      {onCancel && (
        <TouchableOpacity style={styles.cancelButton} onPress={onCancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.fillWeb,
    borderRadius: 12,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: p.line,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textLabel,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: p.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  cancelButton: {
    marginTop: 20,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  cancelText: {
    fontSize: 16,
    color: p.accentText,
  },
}));

export default AudioRecorder;
