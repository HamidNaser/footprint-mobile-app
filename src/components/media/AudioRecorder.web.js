/**
 * AudioRecorder Component - Web Version
 * 
 * Phone-browser version (feature 076 T029). Recording itself goes through the Voice button
 * (VoiceRecorderBar, which records in the browser where it can); this panel only tells the person,
 * in the shared plain words, what to do when the browser cannot record.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { checkAbility } from '../../web/abilities';

const STILL_NOT_HERE = "Recording a voice note isn't available in this panel. You can type your memory instead, or use the Aqrava app.";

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
        {checkAbility('microphone').message || STILL_NOT_HERE}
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
