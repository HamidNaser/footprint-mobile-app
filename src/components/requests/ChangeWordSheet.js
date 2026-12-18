/**
 * ChangeWordSheet (039 T056, FR-015) -- "Change my word for Karim": the family word list and "Ask Karim".
 *
 * Opened by Change my word in the ⋮ `PersonSheet` on Family. `target` is `{ linkId, name, avatar }` or null.
 * Asking sends a proposal for the caller's own side (`proposeWord`); until the other person confirms, both
 * current words stay in force, so the sheet then shows the proposal waiting with **Withdraw**. A proposal
 * already waiting (`pending: { word }`) opens straight on that view. Cancel, the backdrop and the phone's
 * Back only close. An RN `Modal` in the pattern of `BlockSheet`.
 */

import React, { useEffect, useRef, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Avatar from '../Avatar';
import { proposeWord, withdrawProposal } from '../../services/RequestsService';
import {
  CANCEL_BUTTON,
  CHANGE_WORD_FAILED_TEXT,
  FAMILY_WORD_CHOICES,
  OWN_WORD_LABEL,
  SOMETHING_ELSE_TEXT,
  WITHDRAW_BUTTON,
  askButton,
  changeWordTitle,
  proposalWaitingLine,
} from './requestsWording';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';

const ELSE = 'else';

export default function ChangeWordSheet({ target, accessToken, pending, onProposed, onClose }) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const [choice, setChoice] = useState(null);
  const [own, setOwn] = useState('');
  const [waiting, setWaiting] = useState(null); // the word of a proposal that waits
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // 049 T015 (FR-007): held while it holds a typed word not yet sent, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!target && own.trim().length > 0, 'typing');
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    setChoice(null); setOwn(''); setBusy(false); setFailed(false);
    setWaiting(pending?.word ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.linkId, pending?.word]);

  if (!target) return null;

  const ownTrimmed = own.trim();
  const chosen = FAMILY_WORD_CHOICES.find((c) => c.relationship === choice);
  const canAsk = !busy && (choice === ELSE ? ownTrimmed.length > 0 : !!chosen);

  const ask = async () => {
    if (!canAsk) return;
    const body = choice === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship };
    setBusy(true);
    setFailed(false);
    try {
      await proposeWord(target.linkId, body, accessToken);
      if (!mounted.current) return;
      const word = choice === ELSE ? ownTrimmed : chosen.word;
      setWaiting(word);
      onProposed?.(target, word);
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const withdraw = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await withdrawProposal(target.linkId, accessToken);
      if (mounted.current) onClose?.();
    } catch {
      if (mounted.current) setFailed(true);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const option = (id, label) => (
    <TouchableOpacity
      key={id}
      style={[styles.option, choice === id && styles.optionSelected]}
      onPress={() => setChoice(id)}
      accessibilityRole="button"
      accessibilityState={{ selected: choice === id }}
      testID={`change-word-option-${id}`}
    >
      <Text style={styles.optionLabel}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal testID="change-word-modal" visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity testID="change-word-backdrop" accessibilityRole="button" accessibilityLabel="Close" style={styles.backdrop} onPress={onClose} />
        <View testID="change-word-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            <View style={styles.header}>
              <Avatar src={target.avatar} name={target.name} size={48} />
              <Text style={styles.title}>{changeWordTitle(target.name)}</Text>
            </View>
            {waiting ? (
              <View testID="change-word-waiting">
                <Text style={styles.text}>{proposalWaitingLine(target.name, waiting)}</Text>
                {failed && <Text style={styles.failed} testID="change-word-failed">{CHANGE_WORD_FAILED_TEXT}</Text>}
                <TouchableOpacity
                  testID="change-word-withdraw"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: busy }}
                  disabled={busy}
                  style={[styles.ask, busy && styles.askDisabled]}
                  onPress={withdraw}
                >
                  <Text style={[styles.askLabel, busy && styles.askLabelDisabled]}>{WITHDRAW_BUTTON}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <ScrollView style={styles.list}>
                  {FAMILY_WORD_CHOICES.map((c) => option(c.relationship, c.label))}
                  {option(ELSE, SOMETHING_ELSE_TEXT)}
                </ScrollView>
                {choice === ELSE && (
                  <TextInput
                    style={styles.ownInput}
                    value={own}
                    onChangeText={setOwn}
                    placeholder={OWN_WORD_LABEL}
                    placeholderTextColor={placeholderColour({ look, palette })}
                    accessibilityLabel={OWN_WORD_LABEL}
                    maxLength={50}
                    testID="change-word-own"
                  />
                )}
                {failed && <Text style={styles.failed} testID="change-word-failed">{CHANGE_WORD_FAILED_TEXT}</Text>}
                <TouchableOpacity
                  testID="change-word-ask"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canAsk }}
                  disabled={!canAsk}
                  style={[styles.ask, !canAsk && styles.askDisabled]}
                  onPress={ask}
                >
                  <Text style={[styles.askLabel, !canAsk && styles.askLabelDisabled]}>{askButton(target.name)}</Text>
                </TouchableOpacity>
              </View>
            )}
            <TouchableOpacity testID="change-word-cancel" accessibilityRole="button" accessibilityLabel={CANCEL_BUTTON} style={styles.cancel} onPress={onClose}>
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  title: { fontSize: 17, fontWeight: '700', color: p.textLabel, flex: 1 },
  text: { fontSize: 15, color: p.text, marginBottom: 12 },
  list: { maxHeight: 320, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel, padding: 4 },
  option: { paddingVertical: 10, paddingHorizontal: 10, borderRadius: 8 },
  optionSelected: { backgroundColor: p.requestTint },
  optionLabel: { fontSize: 15, color: p.textInk },
  ownInput: { marginTop: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: p.lineSlateStrong, fontSize: 15, color: p.textStrong },
  failed: { fontSize: 13, color: p.dangerStrong, marginTop: 8 },
  ask: { alignItems: 'center', paddingVertical: 12, marginTop: 12, borderRadius: 12, backgroundColor: p.primary },
  askDisabled: { backgroundColor: p.fillDisabledSlate },
  askLabel: { fontSize: 15, fontWeight: '600', color: p.onPrimary },
  askLabelDisabled: { color: p.textSlateFaint },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 8 },
  cancelLabel: { fontSize: 15, fontWeight: '600', color: p.textMuted },
}));
