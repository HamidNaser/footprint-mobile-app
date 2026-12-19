/**
 * PhotosSheet (068 T028, FR-010, FR-011) -- the phone's "Photos" bottom sheet.
 *
 * Opened from the Journal's photos control (prototype `08-phone-photos-list-final.jpg`), it
 * offers exactly two rows -- **Import photos** and **Share photos** -- and, per FR-011,
 * **never** a Themes row (the web app's Themes feature has no phone equivalent in this release).
 * US2.2 is the short list itself; US2.3 is each row opening its own next step (Import photos ->
 * the existing Import screen; Share photos -> step 1 of sharing) -- which this component reports
 * upward via `onImportPhotos`/`onSharePhotos` rather than performing it itself, the same split
 * `CalendarSheet` uses for `onPick`/`onClose`.
 *
 * It is deliberately much simpler than `AddSomeoneSheet` (no form, nothing to type), but follows
 * that component's bottom-sheet shell: `Modal` + a backdrop `TouchableOpacity` that closes on
 * press + `SafeAreaView` + a sheet `View` with a handle. `photos-sheet` (the sheet body) exists
 * only while `visible`, mirroring `AddSomeoneSheet`'s early `if (!visible) return null`.
 *
 * The one piece of behaviour: the Edge Case "No connection: Share photos says a connection is
 * needed." Offline detection follows `JournalEntryCard`'s own (private, so repeated here rather
 * than imported) `useIsOffline` -- `NetworkMonitor.isOffline()`/`isOnline()`, read through a
 * small hook subscribed via `NetworkMonitor.addListener`, tolerating either method name missing
 * so this sheet does not care which one a given test suite's mock implements. The edge case
 * names Share photos only, so Import photos (reading the device's own library) still works
 * offline.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NetworkMonitor } from '../../sync/NetworkMonitor';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

const TITLE = 'Photos';
const IMPORT_LABEL = 'Import photos';
const IMPORT_SUBTITLE = 'Bring photos from your phone';
const SHARE_LABEL = 'Share photos';
const SHARE_SUBTITLE = 'Share photos of people you choose';
const CONNECTION_NEEDED_TEXT = 'A connection is needed to share photos.';

/** See the file header: copied from `JournalEntryCard`'s private `useIsOffline`, not imported. */
function useIsOffline() {
  const readOffline = () => {
    if (typeof NetworkMonitor?.isOffline === 'function') return NetworkMonitor.isOffline();
    if (typeof NetworkMonitor?.isOnline === 'function') return !NetworkMonitor.isOnline();
    return false;
  };
  const [offline, setOffline] = useState(readOffline);
  useEffect(() => {
    const sync = () => setOffline(readOffline());
    const unsubscribe = typeof NetworkMonitor?.addListener === 'function'
      ? NetworkMonitor.addListener(sync)
      : undefined;
    sync();
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);
  return offline;
}

export default function PhotosSheet({ visible, onClose, onImportPhotos, onSharePhotos }) {
  const styles = useStyles();
  const { palette } = useLook();
  const offline = useIsOffline();

  if (!visible) return null;

  const sharePhotos = () => {
    if (offline) return;
    onSharePhotos?.();
  };

  return (
    <Modal testID="photos-modal" visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="photos-sheet-backdrop"
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View testID="photos-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']} style={styles.bounded}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            <Text style={styles.title}>{TITLE}</Text>

            <TouchableOpacity
              testID="photos-sheet-import"
              accessibilityRole="button"
              style={styles.row}
              onPress={onImportPhotos}
            >
              <Ionicons name="download-outline" size={22} color={palette.textLabel} />
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>{IMPORT_LABEL}</Text>
                <Text style={styles.rowSubtitle}>{IMPORT_SUBTITLE}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              testID="photos-sheet-share"
              accessibilityRole="button"
              style={styles.row}
              onPress={sharePhotos}
            >
              <Ionicons name="share-outline" size={22} color={palette.textLabel} />
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>{SHARE_LABEL}</Text>
                <Text style={styles.rowSubtitle}>{SHARE_SUBTITLE}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
            </TouchableOpacity>

            {offline && (
              <Text testID="photos-sheet-offline-note" style={styles.note}>
                {CONNECTION_NEEDED_TEXT}
              </Text>
            )}
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: p.overlayLight },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingBottom: 8 },
  bounded: { flexShrink: 1 },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  title: { fontSize: 18, fontWeight: '700', color: p.textLabel, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowBody: { flex: 1 },
  rowLabel: { fontSize: 16, fontWeight: '600', color: p.textLabel },
  rowSubtitle: { fontSize: 13, color: p.textMuted, marginTop: 2 },
  note: { fontSize: 13, color: p.textMuted, marginTop: 4, marginBottom: 12 },
}));
