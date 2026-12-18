/**
 * QuickCaptureBar Component (WhatsApp-style)
 * 
 * Bottom input bar that:
 * - Has expandable text input (grows as you type)
 * - Visibility selector (Facebook-style audience picker)
 * - Camera icon for photo capture
 * - Microphone icon for audio recording
 * - Send button appears when text is entered
 */

import React, { memo, useState, useCallback, useRef } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Keyboard,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VisibilityOptions, VISIBILITY_CONFIG } from './JournalComposeModal';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { inkFor } from '../../theme/palettes';

/**
 * QuickCaptureBar Component (WhatsApp-style)
 */
const QuickCaptureBar = memo(({
  onSend,
  onCameraPress,
  onMicPress,
  placeholder = 'Message...',
  primaryColor: primaryColorProp,
  defaultVisibility = VisibilityOptions.PRIVATE,
  style,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryColor = primaryColorProp === undefined ? palette.primary : primaryColorProp;
  const primaryInk = inkFor(palette, primaryColor);
  const [text, setText] = useState('');
  // 049 T015 (FR-007): held while it holds typed, unsaved words, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(text.trim().length > 0, 'typing');
  const [inputHeight, setInputHeight] = useState(40);
  const [visibility, setVisibility] = useState(defaultVisibility);
  const [showVisibilityMenu, setShowVisibilityMenu] = useState(false);
  const inputRef = useRef(null);
  
  const hasText = text.trim().length > 0;
  const MAX_HEIGHT = 120; // Max 5-6 lines
  const MIN_HEIGHT = 40;
  
  const visibilityConfig = VISIBILITY_CONFIG[visibility];

  const handleSend = useCallback(() => {
    if (!hasText) return;

    onSend?.(text.trim(), visibility);
    setText('');
    setInputHeight(MIN_HEIGHT);
    Keyboard.dismiss();
  }, [text, hasText, visibility, onSend]);

  /**
   * The camera and the microphone hand up the chosen audience too — all three controls, not
   * only Send (review fix round 2, item 3).
   *
   * The picker sits on this bar, so what it is left on is what the person has chosen for
   * whatever they do next from here. Carrying it only with the text made the same mistake Send
   * used to make, through another door: somebody who set the picker to **Only me** and then
   * tapped the camera had their choice replaced by the capture screen's wider default, and
   * silently widening an audience is the unsafe way to be wrong.
   *
   * Wrapped rather than handed straight to `onPress`, because a `TouchableOpacity` calls its
   * handler with a press **event** — passed through as the audience, that would reach the
   * capture screen as a route parameter.
   */
  const handleCamera = useCallback(() => {
    onCameraPress?.(visibility);
  }, [onCameraPress, visibility]);

  const handleMic = useCallback(() => {
    onMicPress?.(visibility);
  }, [onMicPress, visibility]);

  const handleContentSizeChange = useCallback((event) => {
    const newHeight = Math.min(
      Math.max(event.nativeEvent.contentSize.height, MIN_HEIGHT),
      MAX_HEIGHT
    );
    setInputHeight(newHeight);
  }, []);
  
  const handleSelectVisibility = useCallback((selected) => {
    setVisibility(selected);
    setShowVisibilityMenu(false);
  }, []);

  return (
    <View style={[styles.container, style]}>
      {/* Visibility button - icon only */}
      <TouchableOpacity
        style={styles.visibilityButton}
        onPress={() => setShowVisibilityMenu(true)}
        activeOpacity={0.7}
      >
        <Ionicons name={visibilityConfig.icon} size={20} color={primaryInk} />
      </TouchableOpacity>

      {/* Text input container */}
      <View style={styles.inputContainer}>
        <TextInput
          ref={inputRef}
          style={[styles.textInput, { height: Math.max(inputHeight, MIN_HEIGHT) }]}
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={palette.textFaint}
          multiline
          onContentSizeChange={handleContentSizeChange}
          textAlignVertical="center"
        />
      </View>

      {/* Camera button */}
      <TouchableOpacity
        style={styles.iconButton}
        onPress={handleCamera}
        activeOpacity={0.7}
      >
        <Ionicons name="camera-outline" size={24} color={palette.textSecondary} />
      </TouchableOpacity>

      {/* Mic or Send button */}
      {hasText ? (
        <TouchableOpacity
          style={[styles.sendButton, { backgroundColor: primaryColor }]}
          onPress={handleSend}
          activeOpacity={0.8}
        >
          <Ionicons name="send" size={20} color={palette.onPrimary} />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          style={styles.iconButton}
          onPress={handleMic}
          activeOpacity={0.7}
        >
          <Ionicons name="mic-outline" size={24} color={palette.textSecondary} />
        </TouchableOpacity>
      )}

      {/* Visibility Menu Modal */}
      <Modal visible={showVisibilityMenu} transparent animationType="fade">
        <TouchableOpacity
          style={styles.visibilityOverlay}
          activeOpacity={1}
          onPress={() => setShowVisibilityMenu(false)}
        >
          <View style={styles.visibilityMenu}>
            <Text style={styles.visibilityMenuTitle}>Who can see this?</Text>
            {Object.entries(VISIBILITY_CONFIG).map(([key, cfg]) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.visibilityOption,
                  visibility === key && { backgroundColor: primaryColor + '15' },
                ]}
                onPress={() => handleSelectVisibility(key)}
              >
                <Ionicons 
                  name={cfg.icon} 
                  size={22} 
                  color={visibility === key ? primaryInk : palette.textMuted} 
                />
                <Text style={[
                  styles.visibilityOptionText,
                  visibility === key && { color: primaryInk, fontWeight: '600' },
                ]}>
                  {cfg.label}
                </Text>
                {visibility === key && (
                  <Ionicons name="checkmark" size={22} color={primaryInk} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
});

const useStyles = makeStyles((p) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: p.surface,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.lineGrey,
    ...Platform.select({
      ios: {
        shadowColor: p.shadow,
        shadowOffset: { width: 0, height: -1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  visibilityButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },

  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },

  inputContainer: {
    flex: 1,
    backgroundColor: p.fillOnPanel,
    borderRadius: 20,
    marginHorizontal: 4,
    paddingHorizontal: 12,
    justifyContent: 'center',
    minHeight: 40,
  },

  textInput: {
    fontSize: 16,
    color: p.textStrong,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    maxHeight: 120,
  },

  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Visibility menu styles
  visibilityOverlay: {
    flex: 1,
    backgroundColor: p.overlayLight,
    justifyContent: 'flex-end',
  },
  visibilityMenu: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  visibilityMenuTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
    textAlign: 'center',
    marginBottom: 16,
  },
  visibilityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  visibilityOptionText: {
    flex: 1,
    fontSize: 16,
    color: p.textStrong,
    marginLeft: 14,
  },
}));

export { QuickCaptureBar };
export default QuickCaptureBar;
