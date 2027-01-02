/**
 * 126 T008 -- EveryoneActionsSheet: the bottom-sheet shell for Everyone's dots (FR-015, FR-017).
 *
 * Drawn like the Journal's "Who can see it?" sheet (`SaveAudienceSheet`): a dim backdrop, rounded
 * top corners 20, padding 20, a 40 x 4 handle, at most 85% of the screen with the content
 * scrolling, and the person's 38 circle and name (18 bold) as its title; a long name wraps, never cut. The backdrop and Android
 * Back both call `onClose` and nothing else (FR-017). Later tasks put the person's actions inside.
 * 126 T009: the change-word step's field can sit in it, so the sheet rises with the keyboard on iOS
 * (`KeyboardAvoidingView`, as SaveAudienceSheet) and its list keeps taps and adjusts its insets, as
 * the Family host list does.
 *
 * Props: `visible`, `name`, `uri` (the photo, optional -- the same two the circle takes in
 * `NewPersonRow`; with no photo the circle shows initials), `onClose`, `children`.
 */
import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { makeStyles } from '../../theme/makeStyles';
import { NewInitialsCircle } from '../../components/newLook/NewInitialsCircle';

export default function EveryoneActionsSheet({ visible, name, uri, onClose, children }) {
  const styles = useStyles();
  if (!visible) return null;
  return (
    <Modal
      testID="everyone-actions-sheet-modal"
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      {/* 126 T009: the change-word field is in the sheet; on iOS the keyboard must not cover it or Ask
          (as SaveAudienceSheet). */}
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          testID="everyone-actions-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View testID="everyone-actions-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']} style={styles.inner}>
            <View style={styles.handleRow}>
              <View style={styles.handle} />
            </View>
            <View style={styles.titleRow}>
              <NewInitialsCircle name={name} uri={uri} size={38} />
              <Text style={styles.title}>{name}</Text>
            </View>
            {/* The Family host list's keyboard settings: taps land with the keyboard up, the field stays above it. */}
            <ScrollView
              style={styles.scroll}
              bounces={false}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              {children}
            </ScrollView>
          </SafeAreaView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: p.overlayLight },
  sheet: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  inner: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  handleRow: { alignItems: 'center', paddingBottom: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  title: { flex: 1, flexShrink: 1, minWidth: 0, fontSize: 18, fontWeight: '700', color: p.textLabel },
}));
