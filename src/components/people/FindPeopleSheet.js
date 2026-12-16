/**
 * FindPeopleSheet (052 T008) -- the "Find the people in your photos?" page.
 *
 * Presentational: it saves nothing itself. The two buttons call `onYes` / `onNotNow`; every other
 * way out (Android back, the backdrop) calls `onClose` only, and saves nothing (US1 acceptance 5).
 * While `busy`, nothing fires and closing is ignored.
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { privacyPolicyUrl } from '../../config/web.config';
import {
  FIND_PEOPLE_TITLE,
  FIND_PEOPLE_INTRO,
  FIND_PEOPLE_BULLETS,
  FIND_PEOPLE_FROM_NOW_ON,
  FIND_PEOPLE_YES,
  FIND_PEOPLE_NOT_NOW,
  FIND_PEOPLE_LINK,
} from './findPeopleWording';
import { makeStyles } from '../../theme/makeStyles';

/**
 * @param {object} props
 * @param {boolean} props.visible
 * @param {boolean} [props.fromSettings] adds the "from now on" sentence
 * @param {string|null} [props.error] shown as an error line
 * @param {boolean} [props.busy] buttons disabled, closing ignored
 * @param {() => void} props.onYes
 * @param {() => void} props.onNotNow
 * @param {() => void} props.onClose closed without choosing; saves nothing
 */
export default function FindPeopleSheet({
  visible,
  fromSettings = false,
  error = null,
  busy = false,
  onYes,
  onNotNow,
  onClose,
}) {
  const styles = useStyles();
  if (!visible) return null;

  const close = () => {
    if (!busy) onClose?.();
  };
  const press = (fn) => () => {
    if (!busy) fn?.();
  };
  const openLink = () => {
    Linking.openURL(`${privacyPolicyUrl()}#faces`).catch(() => {});
  };

  return (
    <Modal
      testID="find-people-modal"
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="find-people-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close without choosing"
          style={styles.backdrop}
          onPress={close}
        />
        <View testID="find-people-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleRow}>
              <View style={styles.handle} />
            </View>
            <Text accessibilityRole="header" style={styles.title}>{FIND_PEOPLE_TITLE}</Text>
            <Text style={styles.body}>{FIND_PEOPLE_INTRO}</Text>
            {FIND_PEOPLE_BULLETS.map((b) => (
              <View key={b} style={styles.bulletRow}>
                <Text style={styles.bulletDot}>{'•'}</Text>
                <Text style={styles.bullet}>{b}</Text>
              </View>
            ))}
            {fromSettings ? <Text style={styles.body}>{FIND_PEOPLE_FROM_NOW_ON}</Text> : null}
            {error ? (
              <Text testID="find-people-error" accessibilityRole="alert" style={styles.error}>{error}</Text>
            ) : null}

            <TouchableOpacity
              testID="find-people-yes"
              accessibilityRole="button"
              accessibilityLabel={FIND_PEOPLE_YES}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              style={[styles.primary, busy && styles.disabled]}
              onPress={press(onYes)}
            >
              <Text style={styles.primaryLabel}>{FIND_PEOPLE_YES}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="find-people-not-now"
              accessibilityRole="button"
              accessibilityLabel={FIND_PEOPLE_NOT_NOW}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              style={[styles.secondary, busy && styles.disabled]}
              onPress={press(onNotNow)}
            >
              <Text style={styles.secondaryLabel}>{FIND_PEOPLE_NOT_NOW}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="find-people-link"
              accessibilityRole="link"
              accessibilityLabel={FIND_PEOPLE_LINK}
              style={styles.link}
              onPress={openLink}
            >
              <Text style={styles.linkLabel}>{FIND_PEOPLE_LINK}</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      </View>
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
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  title: { fontSize: 18, fontWeight: '700', color: p.textLabel, marginBottom: 8 },
  body: { fontSize: 15, color: p.textCharcoal, marginBottom: 10 },
  bulletRow: { flexDirection: 'row', marginBottom: 6 },
  bulletDot: { fontSize: 15, color: p.textCharcoal, width: 16 },
  bullet: { flex: 1, fontSize: 15, color: p.textCharcoal },
  error: { fontSize: 14, color: p.dangerGoogle, marginVertical: 8 },
  primary: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: p.brandFill,
    marginTop: 8,
  },
  primaryLabel: { fontSize: 16, fontWeight: '600', color: p.onPrimary },
  secondary: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    marginTop: 8,
  },
  secondaryLabel: { fontSize: 16, fontWeight: '600', color: p.textLabel },
  disabled: { opacity: 0.5 },
  link: { alignItems: 'center', paddingVertical: 14 },
  linkLabel: { fontSize: 15, color: p.brand, textDecorationLine: 'underline' },
}));

export { FindPeopleSheet };
