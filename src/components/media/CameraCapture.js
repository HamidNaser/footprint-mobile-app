/**
 * CameraCapture Component
 * 
 * Full-screen camera for capturing photos and videos.
 * Uses expo-camera for camera access.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  Platform,
  StatusBar,
} from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * Camera modes
 */
export const CameraMode = {
  PHOTO: 'photo',
  VIDEO: 'video',
};

/**
 * Flash modes
 */
export const FlashMode = {
  OFF: 'off',
  ON: 'on',
  AUTO: 'auto',
};

/**
 * Format recording duration
 */
const formatDuration = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

/**
 * CameraCapture component
 */
export const CameraCapture = ({
  onCapture,
  onClose,
  onDone,
  captureCount = 0,
  initialMode = CameraMode.PHOTO,
  allowFlash = true,
  maxVideoDuration = 60, // seconds
  videoQuality = '720p',
  style,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const [permission, requestPermission] = useCameraPermissions();
  // Video records audio, which is a separate grant from the camera itself.
  // Without it recordAsync fails on iOS rather than silently producing a
  // silent clip.
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  // No setter: the toggle that used to change this mid-session is gone (T068, FR-008), so a
  // mount is PHOTO or VIDEO for its whole life, fixed by whichever `initialMode` it was given.
  // The video branch below (`startRecording`/`stopRecording`/the recording indicator/styles) is
  // therefore reachable only through a caller that passes `initialMode={CameraMode.VIDEO}` --
  // none does today.
  const [mode] = useState(initialMode);
  const [facing, setFacing] = useState('back');
  const [flash, setFlash] = useState(FlashMode.OFF);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);

  const cameraRef = useRef(null);
  const recordingTimerRef = useRef(null);
  const recordedSecondsRef = useRef(0);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;

  // Pulse animation for recording
  useEffect(() => {
    if (isRecording) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isRecording]);

  // Recording timer
  useEffect(() => {
    if (isRecording) {
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => {
          const next = prev >= maxVideoDuration - 1 ? prev : prev + 1;
          // Mirrored into a ref because startRecording's closure captured
          // recordingDuration as 0 and reported every clip as 0ms long.
          recordedSecondsRef.current = next;
          if (prev >= maxVideoDuration - 1) stopRecording();
          return next;
        });
      }, 1000);
    } else {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      setRecordingDuration(0);
    }

    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, [isRecording]);

  /**
   * Toggle camera facing
   */
  const toggleFacing = () => {
    setFacing(current => (current === 'back' ? 'front' : 'back'));
  };

  /**
   * Cycle flash mode
   */
  const cycleFlash = () => {
    setFlash(current => {
      switch (current) {
        case FlashMode.OFF:
          return FlashMode.ON;
        case FlashMode.ON:
          return FlashMode.AUTO;
        case FlashMode.AUTO:
          return FlashMode.OFF;
        default:
          return FlashMode.OFF;
      }
    });
  };

  /**
   * Get flash icon
   */
  const getFlashIcon = () => {
    switch (flash) {
      case FlashMode.ON:
        return 'flash';
      case FlashMode.AUTO:
        return 'flash-outline';
      case FlashMode.OFF:
      default:
        return 'flash-off';
    }
  };

  /**
   * Take a photo
   */
  const takePhoto = async () => {
    if (!cameraRef.current || isCapturing) return;

    try {
      setIsCapturing(true);

      // Flash animation
      if (flash !== FlashMode.OFF) {
        Animated.sequence([
          Animated.timing(flashAnim, {
            toValue: 1,
            duration: 50,
            useNativeDriver: true,
          }),
          Animated.timing(flashAnim, {
            toValue: 0,
            duration: 100,
            useNativeDriver: true,
          }),
        ]).start();
      }

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        exif: true,
        skipProcessing: false,
      });

      console.log('[CameraCapture] Photo captured:', photo.uri);

      onCapture?.({
        uri: photo.uri,
        type: 'photo',
        width: photo.width,
        height: photo.height,
        exif: photo.exif,
      });
    } catch (error) {
      console.error('[CameraCapture] Photo capture error:', error);
    } finally {
      setIsCapturing(false);
    }
  };

  /**
   * Start video recording
   */
  const startRecording = async () => {
    if (!cameraRef.current || isRecording) return;

    // Video captures audio, which needs its own grant. Ask before rolling
    // rather than letting recordAsync reject with an opaque error.
    if (!micPermission?.granted) {
      const result = await requestMicPermission();
      if (!result?.granted) {
        console.warn('[CameraCapture] Microphone denied; cannot record video');
        return;
      }
    }

    try {
      recordedSecondsRef.current = 0;
      setIsRecording(true);

      const video = await cameraRef.current.recordAsync({
        maxDuration: maxVideoDuration,
        quality: videoQuality,
      });

      // recordAsync resolves only once recording stops, so read the ref rather
      // than the stale `recordingDuration` this closure captured at start.
      const seconds = recordedSecondsRef.current;
      console.log('[CameraCapture] Video recorded:', video?.uri, seconds + 's');

      if (video?.uri) {
        onCapture?.({
          uri: video.uri,
          type: 'video',
          duration: seconds * 1000, // ms
        });
      }
    } catch (error) {
      console.error('[CameraCapture] Video recording error:', error);
    } finally {
      setIsRecording(false);
    }
  };

  /**
   * Stop video recording
   */
  const stopRecording = () => {
    if (!cameraRef.current || !isRecording) return;
    cameraRef.current.stopRecording();
  };

  /**
   * Handle capture button press
   */
  const handleCapturePress = () => {
    if (mode === CameraMode.PHOTO) {
      takePhoto();
    } else {
      if (isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
    }
  };

  // Permission loading
  if (!permission) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.permissionText}>Loading camera...</Text>
      </View>
    );
  }

  // Permission not granted
  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.centered, style]}>
        <Ionicons name="camera-outline" size={64} color={palette.textFaint} />
        <Text style={styles.permissionText}>Camera access is required</Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
          <Text style={styles.permissionButtonText}>Grant Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.closeButtonPermission} onPress={onClose}>
          <Text style={styles.closeButtonText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <StatusBar hidden />
      
      {/* Camera View */}
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing={facing}
        flash={flash}
        // Required: CameraView defaults to "picture", and recordAsync() fails
        // outright on a picture-mode camera. This is why video never worked.
        mode={mode === CameraMode.VIDEO ? 'video' : 'picture'}
        enableTorch={flash === FlashMode.ON}
      />

      {/*
        Overlay, not children. CameraView stopped rendering its children in expo-camera 16+,
        so everything below -- the shutter, the close and flip buttons --
        simply did not draw: the preview filled the screen with no way to take a picture.
        Rendered as an absolutely-positioned sibling over the preview instead, which is the
        supported arrangement.
      */}
      <View style={styles.overlay} pointerEvents="box-none">
        {/* Flash overlay */}
        <Animated.View
          style={[
            styles.flashOverlay,
            { opacity: flashAnim },
          ]}
          pointerEvents="none"
        />

        {/* Top controls */}
        <View style={styles.topControls}>
          {/* Close button */}
          <TouchableOpacity style={styles.topButton} onPress={onClose}>
            <Ionicons name="close" size={28} color={palette.onMedia} />
          </TouchableOpacity>

          {/* Flash toggle */}
          {allowFlash && mode === CameraMode.PHOTO && (
            <TouchableOpacity style={styles.topButton} onPress={cycleFlash}>
              <Ionicons name={getFlashIcon()} size={24} color={palette.onMedia} />
            </TouchableOpacity>
          )}

          {/* Done. The camera stays open after each shot so captures can be
              taken back to back; this is how you leave once finished. */}
          {onDone && captureCount > 0 && !isRecording && (
            <TouchableOpacity style={styles.doneButton} onPress={onDone}>
              <Text style={styles.doneCount}>{captureCount}</Text>
              <Text style={styles.doneLabel}>Done</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Recording indicator */}
        {isRecording && (
          <View style={styles.recordingIndicator}>
            <View style={styles.recordingDot} />
            <Text style={styles.recordingTime}>
              {formatDuration(recordingDuration)}
            </Text>
          </View>
        )}

        {/* Bottom controls */}
        <View style={styles.bottomControls}>
          {/* Capture controls */}
          <View style={styles.captureControls}>
            {/* Spacer */}
            <View style={styles.sideButton} />

            {/* Capture button */}
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <TouchableOpacity
                style={[
                  styles.captureButton,
                  mode === CameraMode.VIDEO && styles.captureButtonVideo,
                  isRecording && styles.captureButtonRecording,
                ]}
                onPress={handleCapturePress}
                disabled={isCapturing}
              >
                {mode === CameraMode.PHOTO ? (
                  <View style={styles.captureButtonInner} />
                ) : (
                  <View style={[
                    styles.captureButtonInner,
                    isRecording && styles.captureButtonInnerRecording,
                  ]} />
                )}
              </TouchableOpacity>
            </Animated.View>

            {/* Flip camera button */}
            <TouchableOpacity
              style={styles.sideButton}
              onPress={toggleFacing}
              disabled={isRecording}
            >
              <Ionicons
                name="camera-reverse-outline"
                size={28}
                color={palette.onMedia}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.mediaBackdrop,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  camera: {
    ...StyleSheet.absoluteFill,
  },
  // Sits over the preview. box-none so the empty middle stays transparent to touch and
  // only the actual controls take presses.
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'space-between',
  },
  flashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.onMedia,
  },
  
  // Top controls
  topControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingHorizontal: 20,
  },
  topButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: p.overlayFaint,
    justifyContent: 'center',
    alignItems: 'center',
  },

  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: p.mediaGlass,
  },

  doneCount: {
    fontSize: 15,
    fontWeight: '700',
    color: p.onMediaGlass,
  },

  doneLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.onMediaGlass,
  },

  // Recording indicator
  recordingIndicator: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 100 : 70,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.overlay,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: p.dangerFill,
    marginRight: 8,
  },
  recordingTime: {
    color: p.onMedia,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  // Bottom controls
  bottomControls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  captureControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  sideButton: {
    width: 50,
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: p.onMediaControl,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: p.onMedia,
  },
  captureButtonVideo: {
    borderColor: p.danger,
  },
  captureButtonRecording: {
    backgroundColor: p.dangerWash,
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: p.onMedia,
  },
  captureButtonInnerRecording: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: p.dangerFill,
  },

  // Permission screen
  permissionText: {
    color: p.textFaint,
    fontSize: 16,
    marginTop: 16,
    marginBottom: 24,
    textAlign: 'center',
  },
  permissionButton: {
    backgroundColor: p.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 12,
  },
  permissionButtonText: {
    color: p.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  closeButtonPermission: {
    paddingVertical: 12,
  },
  closeButtonText: {
    color: p.accentText,
    fontSize: 16,
  },
}));

export default CameraCapture;
