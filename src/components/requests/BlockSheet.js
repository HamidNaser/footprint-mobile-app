/**
 * BlockSheet (039 T034, FR-022) -- the bottom sheet behind a request card's ⋯, and the confirmation
 * for Block from a person's ⋮ menu.
 *
 * An RN `Modal` in the pattern of `PersonSheet`: Cancel, the backdrop and the phone's Back all
 * call `onClose` and nothing else. It opens on one row, **Block**; tapping it shows the
 * confirmation (`startAt="confirm"` opens there directly). The confirmation is the 048 contract's
 * title and body (no "stays visible" claim; it is no longer true) and, when `checkInvitation`
 * answers true, adds the Sent by you reminder (FR-023c). Block is held until that check has answered.
 *
 * Presentational: `onConfirm()` does the blocking; `busy`/`failed` are the parent's.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../Avatar';
import {
  BLOCK_ACTION,
  BLOCK_CONFIRM_BUTTON,
  BLOCK_FAILED_TEXT,
  BLOCK_INVITATION_REMINDER,
  CANCEL_BUTTON,
  blockConfirmBody,
  blockConfirmTitle,
} from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';

export default function BlockSheet({
  visible, name, avatar, startAt = 'menu', checkInvitation, busy = false, failed = false, onConfirm, onClose,
}) {
  const styles = useStyles();
  const [step, setStep] = useState(startAt);
  const [checked, setChecked] = useState(false);
  const [reminder, setReminder] = useState(false);

  useEffect(() => {
    if (visible) { setStep(startAt); setChecked(false); setReminder(false); }
  }, [visible, startAt]);

  const confirming = visible && step === 'confirm';
  useEffect(() => {
    if (!confirming) return undefined;
    let live = true;
    setChecked(false);
    Promise.resolve(checkInvitation ? checkInvitation() : false)
      .catch(() => false)
      .then((yes) => { if (live) { setReminder(yes === true); setChecked(true); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirming]);

  if (!visible) return null;
  const canConfirm = checked && !busy;

  return (
    <Modal testID="block-sheet-modal" visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity testID="block-sheet-backdrop" accessibilityRole="button" accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
        <View testID="block-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            <View style={styles.header}>
              <Avatar src={avatar} name={name} size={48} />
              <Text style={styles.name}>{name}</Text>
            </View>
            {step === 'menu' ? (
              <TouchableOpacity
                testID="block-sheet-block"
                accessibilityRole="button"
                accessibilityLabel={BLOCK_ACTION}
                style={styles.row}
                onPress={() => setStep('confirm')}
              >
                <Text style={styles.rowLabel}>{BLOCK_ACTION}</Text>
              </TouchableOpacity>
            ) : (
              <View testID="block-sheet-confirmation">
                <Text style={styles.title}>{blockConfirmTitle(name)}</Text>
                <Text style={styles.text}>{blockConfirmBody(name)}</Text>
                {reminder && <Text style={styles.text}>{BLOCK_INVITATION_REMINDER}</Text>}
                {failed && <Text style={styles.failed} testID="block-sheet-failed">{BLOCK_FAILED_TEXT}</Text>}
                <TouchableOpacity
                  testID="block-sheet-confirm"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canConfirm }}
                  disabled={!canConfirm}
                  style={[styles.confirm, !canConfirm && styles.confirmDisabled]}
                  onPress={() => { if (canConfirm) onConfirm?.(); }}
                >
                  <Text style={[styles.confirmLabel, !canConfirm && styles.confirmLabelDisabled]}>{BLOCK_CONFIRM_BUTTON}</Text>
                </TouchableOpacity>
              </View>
            )}
            <TouchableOpacity testID="block-sheet-cancel" accessibilityRole="button" accessibilityLabel={CANCEL_BUTTON} style={styles.cancel} onPress={onClose}>
              <Text style={styles.cancelLabel}>{CANCEL_BUTTON}</Text>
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
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingBottom: 8 },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  name: { fontSize: 17, fontWeight: '700', color: p.textLabel },
  row: { paddingVertical: 14, paddingHorizontal: 14, marginBottom: 4, borderRadius: 12, borderWidth: 1, borderColor: p.line, backgroundColor: p.surface },
  rowLabel: { fontSize: 16, fontWeight: '600', color: p.textLabel },
  title: { fontSize: 16, fontWeight: '700', color: p.textLabel, marginBottom: 6 },
  text: { fontSize: 15, color: p.text, marginBottom: 10 },
  failed: { fontSize: 13, color: p.dangerStrong, marginBottom: 8 },
  confirm: { alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: p.dangerStrongFill },
  confirmDisabled: { backgroundColor: p.fillDisabledSlate },
  confirmLabel: { fontSize: 15, fontWeight: '600', color: p.onPrimary },
  confirmLabelDisabled: { color: p.textSlateFaint },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 8 },
  cancelLabel: { fontSize: 15, fontWeight: '600', color: p.textMuted },
}));
