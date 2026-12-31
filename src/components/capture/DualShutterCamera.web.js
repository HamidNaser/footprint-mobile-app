/**
 * DualShutterCamera, phone-browser version (feature 076 T028, FR-009).
 *
 * The installed app's camera takes photos and videos with two shutters. A browser can take a
 * plain photo, on a secure page, once the person allows it. So here:
 *   - camera works and is allowed  -> a preview and one Photo shutter;
 *   - camera missing, blocked, or the page not secure -> the shared browser message, with
 *     "Choose a photo instead" (the browser's own file chooser) and Close.
 * Same props as the native component; `onShot` is called once per photo.
 */
import React, { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { checkAbility, permissionDeniedMessage } from '../../web/abilities';
import { pickMedia, MediaPickerType } from '../media/MediaPicker.web';

export default function DualShutterCamera({ onShot, onDone, onClose, onCaptureFailed, style }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [permission, requestPermission] = useCameraPermissions();
  const [problem, setProblem] = useState(null);
  const cameraRef = useRef(null);
  const busyRef = useRef(false);

  const choosePhoto = async () => {
    setProblem(null);
    const result = await pickMedia({ mediaType: MediaPickerType.IMAGES, allowMultiple: true });
    if (result.error) setProblem(result.error);
    if (result.canceled || !result.assets?.length) return;
    for (const asset of result.assets) {
      onShot?.({
        kind: 'photo',
        uri: asset.uri,
        capturedAt: new Date().toISOString(),
        width: asset.width || undefined,
        height: asset.height || undefined,
      });
    }
    onDone?.();
  };

  const takePhoto = async () => {
    if (busyRef.current || !cameraRef.current) return;
    busyRef.current = true;
    const capturedAt = new Date().toISOString();
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) {
        onShot?.({ kind: 'photo', uri: photo.uri, width: photo.width, height: photo.height, capturedAt });
      } else {
        onCaptureFailed?.({ kind: 'photo', reason: 'no-file', error: null, capturedAt, duration: 0 });
      }
    } catch (error) {
      onCaptureFailed?.({ kind: 'photo', reason: 'capture-failed', error, capturedAt, duration: 0 });
    } finally {
      busyRef.current = false;
    }
  };

  const ability = checkAbility('camera');
  // expo-camera on the web always reports canAskAgain: true, so a plain 'denied' is blocked too.
  const blocked =
    permission && !permission.granted && (permission.status === 'denied' || !permission.canAskAgain);
  const message = !ability.available
    ? ability.message
    : blocked
      ? permissionDeniedMessage('camera').message
      : null;

  if (message) {
    return (
      <View testID="camera-permission-denied" style={[styles.container, styles.centred, style]}>
        <Ionicons name="camera-outline" size={56} color={palette.textMuted} />
        <Text testID="camera-permission-message" style={styles.deniedText}>{message}</Text>
        {problem && <Text style={styles.deniedText}>{problem}</Text>}
        <TouchableOpacity
          testID="camera-choose-photo-button"
          accessibilityRole="button"
          accessibilityLabel="Choose a photo instead"
          style={styles.primaryButton}
          onPress={choosePhoto}
        >
          <Text style={styles.primaryButtonText}>Choose a photo instead</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="camera-close-button"
          accessibilityRole="button"
          accessibilityLabel="Close the camera"
          style={styles.secondaryButton}
          onPress={onClose}
        >
          <Text style={styles.secondaryButtonText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!permission || !permission.granted) {
    return (
      <View testID="camera-permission-checking" style={[styles.container, styles.centred, style]}>
        <Text style={styles.checkingText}>Allow the camera to take a photo.</Text>
        {problem && <Text style={styles.deniedText}>{problem}</Text>}
        <TouchableOpacity
          testID="camera-allow-button"
          accessibilityRole="button"
          accessibilityLabel="Allow camera access"
          style={styles.primaryButton}
          onPress={requestPermission}
        >
          <Text style={styles.primaryButtonText}>Allow camera access</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="camera-choose-photo-button"
          accessibilityRole="button"
          accessibilityLabel="Choose a photo instead"
          style={styles.secondaryButton}
          onPress={choosePhoto}
        >
          <Text style={styles.secondaryButtonText}>Choose a photo instead</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="camera-close-button"
          accessibilityRole="button"
          accessibilityLabel="Close the camera"
          style={styles.secondaryButton}
          onPress={onClose}
        >
          <Text style={styles.secondaryButtonText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <CameraView ref={cameraRef} style={styles.preview} facing="back" />
      <View style={styles.controls}>
        <TouchableOpacity
          testID="camera-close-button"
          accessibilityRole="button"
          accessibilityLabel="Close the camera"
          style={styles.secondaryButton}
          onPress={onClose}
        >
          <Text style={styles.secondaryButtonText}>Close</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="camera-done-button"
          accessibilityRole="button"
          accessibilityLabel="Done with the camera"
          style={styles.secondaryButton}
          onPress={onDone}
        >
          <Text style={styles.secondaryButtonText}>Done</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="camera-photo-shutter"
          accessibilityRole="button"
          accessibilityLabel="Take a photo"
          style={styles.shutter}
          onPress={takePhoto}
        />
        <TouchableOpacity
          testID="camera-choose-photo-button"
          accessibilityRole="button"
          accessibilityLabel="Choose a photo instead"
          style={styles.secondaryButton}
          onPress={choosePhoto}
        >
          <Text style={styles.secondaryButtonText}>Choose a photo</Text>
        </TouchableOpacity>
      </View>
      {problem && <Text style={[styles.deniedText, styles.problem]}>{problem}</Text>}
    </View>
  );
}

export { DualShutterCamera };

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.mediaBackdrop },
  centred: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  checkingText: { color: p.onMedia, fontSize: 16, marginBottom: 16 },
  deniedText: {
    color: p.onMedia,
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 16,
    marginBottom: 24,
  },
  primaryButton: {
    backgroundColor: p.onMedia,
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  primaryButtonText: { color: p.mediaBackdrop, fontSize: 16, fontWeight: '600' },
  secondaryButton: { paddingVertical: 10, paddingHorizontal: 24 },
  secondaryButtonText: { color: p.onMedia, fontSize: 16 },
  preview: { ...StyleSheet.absoluteFill },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  shutter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: p.onMedia,
    borderWidth: 4,
    borderColor: p.overlay,
  },
  problem: { position: 'absolute', left: 16, right: 16, top: 24 },
}));
