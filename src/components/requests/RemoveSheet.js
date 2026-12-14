/**
 * RemoveSheet (048 T025, FR-005, FR-006, FR-008) -- the bottom sheet behind Remove on a confirmed
 * family member or friend. It asks why: **I added the wrong person** (then Are you sure?, with Back)
 * or **End the connection** (sent at once). Cancel, the backdrop and the phone's Back change nothing.
 * The other person is never told which is picked.
 *
 * An RN `Modal` in the pattern of `BlockSheet`. Presentational: `onRemove(reason)` does the removing
 * (`'wrong_person' | 'ended'`) and resolves to the server's answer (`{ stillConnected }` or null);
 * if it rejects the sheet shows the usual error and stays. The done line stays until Done.
 */

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../Avatar';
import {
  BACK_LABEL,
  CANCEL_BUTTON,
  DONE_BUTTON,
  REMOVED_ENDED_DONE,
  REMOVED_WRONG_PERSON_DONE,
  REMOVE_ENDED_CHOICE,
  REMOVE_ENDED_DETAIL,
  REMOVE_FAILED_TEXT,
  REMOVE_SURE_TITLE,
  REMOVE_SURE_YES,
  REMOVE_WRONG_PERSON_CHOICE,
  removeSureBody,
  removeWhyQuestion,
  removeWhyTitle,
  removeWrongPersonDetail,
  removedStillConnected,
} from './requestsWording';

export default function RemoveSheet({ visible, name, avatar, onRemove, onClose }) {
  const [step, setStep] = useState('why'); // why | sure | done
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [doneLine, setDoneLine] = useState('');

  useEffect(() => {
    if (visible) { setStep('why'); setBusy(false); setFailed(false); setDoneLine(''); }
  }, [visible]);

  if (!visible) return null;

  const send = async (reason) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await onRemove?.(reason);
      const still = result?.stillConnected;
      setDoneLine(
        reason === 'wrong_person'
          ? REMOVED_WRONG_PERSON_DONE
          : still === 'family' || still === 'friend'
            ? removedStillConnected(name, still)
            : REMOVED_ENDED_DONE,
      );
      setStep('done');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal testID="remove-sheet-modal" visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity testID="remove-sheet-backdrop" accessibilityRole="button" accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
        <View testID="remove-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            {step === 'done' ? (
              <View testID="remove-sheet-done">
                <Text style={styles.text}>{doneLine}</Text>
                <TouchableOpacity testID="remove-sheet-done-button" accessibilityRole="button" accessibilityLabel={DONE_BUTTON} style={styles.cancel} onPress={onClose}>
                  <Text style={styles.cancelLabel}>{DONE_BUTTON}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.header}>
                  <Avatar src={avatar} name={name} size={48} />
                  <Text style={styles.name}>{step === 'sure' ? REMOVE_SURE_TITLE : removeWhyTitle(name)}</Text>
                </View>
                {step === 'why' ? (
                  <>
                    <Text style={styles.text}>{removeWhyQuestion(name)}</Text>
                    <TouchableOpacity testID="remove-sheet-wrong" accessibilityRole="button" disabled={busy} style={styles.row} onPress={() => setStep('sure')}>
                      <Text style={styles.rowLabel}>{REMOVE_WRONG_PERSON_CHOICE}</Text>
                      <Text style={styles.rowDetail}>{removeWrongPersonDetail(name)}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity testID="remove-sheet-ended" accessibilityRole="button" disabled={busy} style={styles.row} onPress={() => send('ended')}>
                      <Text style={styles.rowLabel}>{REMOVE_ENDED_CHOICE}</Text>
                      <Text style={styles.rowDetail}>{REMOVE_ENDED_DETAIL}</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <Text style={styles.text}>{removeSureBody(name)}</Text>
                    <TouchableOpacity
                      testID="remove-sheet-yes"
                      accessibilityRole="button"
                      accessibilityState={{ disabled: busy }}
                      disabled={busy}
                      style={[styles.confirm, busy && styles.confirmDisabled]}
                      onPress={() => send('wrong_person')}
                    >
                      <Text style={[styles.confirmLabel, busy && styles.confirmLabelDisabled]}>{REMOVE_SURE_YES}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity testID="remove-sheet-back" accessibilityRole="button" accessibilityLabel={BACK_LABEL} disabled={busy} style={styles.cancel} onPress={() => setStep('why')}>
                      <Text style={styles.cancelLabel}>{BACK_LABEL}</Text>
                    </TouchableOpacity>
                  </>
                )}
                {failed && <Text style={styles.failed} testID="remove-sheet-failed">{REMOVE_FAILED_TEXT}</Text>}
                <TouchableOpacity testID="remove-sheet-cancel" accessibilityRole="button" accessibilityLabel={CANCEL_BUTTON} style={styles.cancel} onPress={onClose}>
                  <Text style={styles.cancelLabel}>{CANCEL_BUTTON}</Text>
                </TouchableOpacity>
              </>
            )}
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingBottom: 8 },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#D1D1D6' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  name: { flex: 1, fontSize: 17, fontWeight: '700', color: '#1C1C1E' },
  row: { paddingVertical: 14, paddingHorizontal: 14, marginBottom: 8, borderRadius: 12, borderWidth: 1, borderColor: '#E5E5EA', backgroundColor: '#FFFFFF' },
  rowLabel: { fontSize: 16, fontWeight: '600', color: '#1C1C1E' },
  rowDetail: { fontSize: 13, color: '#6B7280', marginTop: 4 },
  text: { fontSize: 15, color: '#333', marginBottom: 10 },
  failed: { fontSize: 13, color: '#dc2626', marginBottom: 8 },
  confirm: { alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: '#dc2626' },
  confirmDisabled: { backgroundColor: '#e2e8f0' },
  confirmLabel: { fontSize: 15, fontWeight: '600', color: '#fff' },
  confirmLabelDisabled: { color: '#94a3b8' },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 8 },
  cancelLabel: { fontSize: 15, fontWeight: '600', color: '#8E8E93' },
});
