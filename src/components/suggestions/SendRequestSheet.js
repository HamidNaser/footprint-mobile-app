/**
 * SendRequestSheet (037 T035, FR-019) -- "Send {name} a request?", opened by Yes on a card.
 *
 * The person picks Family or Friend (opening on the suggestion's kind) and, for Family, their own
 * word for the relationship. When the suggestion carries a `relationship` its everyday words are
 * offered (Sibling: Brother, Sister, Half-brother, Half-sister, then Something else…; Grandparent,
 * Grandchild, Child: the neutral word first and pre-chosen); nothing is pre-chosen when it is null,
 * or when the person must pick between two kinds (aunt or uncle). Friend has no word to pick. Everything can be changed before Send.
 *
 * Presentational and driven by props, modelled on `SaveAudienceSheet`: it sends nothing itself.
 * Dismissing it (backdrop, Cancel, Android back) calls `onDismiss` and never `onSend`, so the
 * suggestion is still on its list afterwards.
 */

import React, { useEffect, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  GENERAL_RELATIONSHIP_CHOICES,
  OTHER_RELATIONSHIP,
  RELATIONSHIP_CHOICES,
  SEND_REQUEST_CANCEL_TEXT,
  SEND_REQUEST_CLOSE_LABEL,
  SEND_REQUEST_FAILED_TEXT,
  SEND_REQUEST_KIND_FAMILY_TEXT,
  SEND_REQUEST_KIND_FRIEND_TEXT,
  SEND_REQUEST_KIND_LABEL,
  SEND_REQUEST_OWN_WORD_LABEL,
  SEND_REQUEST_SENDING_TEXT,
  SEND_REQUEST_SEND_TEXT,
  SEND_REQUEST_SOMETHING_ELSE_TEXT,
  sendRequestIntro,
  sendRequestPrompt,
  sendRequestTitle,
} from './suggestionsWording';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';

const ELSE = 'else';

const hasOwn = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);

/** The family words for a relationship; the general list when the server named none. */
export function choicesFor(relationship) {
  return hasOwn(RELATIONSHIP_CHOICES, relationship) ? RELATIONSHIP_CHOICES[relationship] : GENERAL_RELATIONSHIP_CHOICES;
}

/**
 * The relationship sent for a named kind whose words all share one relationship (sibling,
 * grandparent, grandchild, child); null for aunt-or-uncle, niece-or-nephew and the general list.
 */
function singleRelationship(relationship) {
  if (!hasOwn(RELATIONSHIP_CHOICES, relationship)) return null;
  const choices = RELATIONSHIP_CHOICES[relationship];
  return choices.every((c) => c.relationship === choices[0].relationship) ? choices[0].relationship : null;
}

/** Which choice opens chosen: the first word of a single-relationship kind; else none. */
const initialSelection = (relationship) => (singleRelationship(relationship) ? 0 : null);

const Option = ({ id, label, isSelected, onPress }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <TouchableOpacity
    testID={id}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ selected: isSelected }}
    style={[styles.option, isSelected && styles.optionSelected]}
    onPress={onPress}
  >
    <Text style={styles.optionLabel}>{label}</Text>
    {isSelected && <Ionicons name="checkmark" size={20} color={palette.brand} />}
  </TouchableOpacity>
);
};

export default function SendRequestSheet({ visible, suggestion, sending = false, failed = false, failedText = null, onSend, onDismiss }) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const [selected, setSelected] = useState(null);
  const [ownWord, setOwnWord] = useState('');
  // 049 T015 (FR-007): held while it holds a typed word not yet sent, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!visible && ownWord.trim().length > 0, 'typing');
  const [kind, setKind] = useState(suggestion?.kind === 'friend' ? 'friend' : 'family');
  const userId = suggestion?.userId;

  // A different person (or the sheet reopening) starts from that suggestion's pre-chosen word.
  useEffect(() => {
    setSelected(initialSelection(suggestion?.relationship));
    setOwnWord('');
    setKind(suggestion?.kind === 'friend' ? 'friend' : 'family');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, visible]);

  if (!visible || !suggestion) return null;

  const isFamily = kind === 'family';
  const choices = choicesFor(suggestion.relationship);
  const trimmed = ownWord.trim();
  const ready = !isFamily || (selected === ELSE ? trimmed.length > 0 : selected !== null);
  const disabled = sending || !ready;

  const send = () => {
    if (disabled) return;
    if (!isFamily) {
      onSend?.({ kind: 'friend' });
      return;
    }
    if (selected === ELSE) {
      // The pre-chosen kind stays; with none, the word travels as Other.
      const relationship = singleRelationship(suggestion.relationship) ?? OTHER_RELATIONSHIP;
      onSend?.({ kind: 'family', relationship, customLabel: trimmed });
      return;
    }
    const choice = choices[selected];
    const body = { kind: 'family', relationship: choice.relationship };
    if (choice.customLabel) body.customLabel = choice.customLabel;
    onSend?.(body);
  };

  return (
    <Modal
      testID="send-request-modal"
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          testID="send-request-backdrop"
          accessibilityRole="button"
          accessibilityLabel={SEND_REQUEST_CLOSE_LABEL}
          style={styles.backdrop}
          onPress={onDismiss}
        />
        <View testID="send-request-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            <Text style={styles.title}>{sendRequestTitle(suggestion.displayName)}</Text>
            <Text style={styles.subtitle}>{sendRequestIntro(suggestion.displayName)}</Text>

            <View style={styles.kindRow} accessibilityLabel={SEND_REQUEST_KIND_LABEL}>
              {[['family', SEND_REQUEST_KIND_FAMILY_TEXT], ['friend', SEND_REQUEST_KIND_FRIEND_TEXT]].map(([key, label]) => (
                <TouchableOpacity
                  key={key}
                  testID={`send-request-kind-${key}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: kind === key }}
                  style={[styles.kindItem, kind === key && styles.kindItemSelected]}
                  onPress={() => setKind(key)}
                >
                  <Text style={[styles.kindLabel, kind === key && styles.kindLabelSelected]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {isFamily && (
              <ScrollView style={styles.options} keyboardShouldPersistTaps="handled">
                <Text style={styles.prompt}>{sendRequestPrompt(suggestion.displayName)}</Text>
                {choices.map((choice, i) => (
                  <Option
                    key={choice.label}
                    id={`send-request-option-${i}`}
                    label={choice.label}
                    isSelected={selected === i}
                    onPress={() => setSelected(i)}
                  />
                ))}
                <Option
                  id="send-request-something-else"
                  label={SEND_REQUEST_SOMETHING_ELSE_TEXT}
                  isSelected={selected === ELSE}
                  onPress={() => setSelected(ELSE)}
                />
                {selected === ELSE && (
                  <TextInput
                    testID="send-request-own-word"
                    style={styles.input}
                    value={ownWord}
                    onChangeText={setOwnWord}
                    placeholder={SEND_REQUEST_OWN_WORD_LABEL}
                    placeholderTextColor={placeholderColour({ look, palette })}
                    accessibilityLabel={SEND_REQUEST_OWN_WORD_LABEL}
                    maxLength={50}
                    autoFocus
                  />
                )}
              </ScrollView>
            )}

            {failed && <Text style={styles.failed} testID="send-request-failed">{failedText || SEND_REQUEST_FAILED_TEXT}</Text>}

            <TouchableOpacity
              testID="send-request-send"
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              disabled={disabled}
              style={[styles.send, disabled && styles.sendDisabled]}
              onPress={send}
            >
              <Text style={styles.sendLabel}>{sending ? SEND_REQUEST_SENDING_TEXT : SEND_REQUEST_SEND_TEXT}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="send-request-cancel"
              accessibilityRole="button"
              accessibilityLabel={SEND_REQUEST_CLOSE_LABEL}
              style={styles.cancel}
              onPress={onDismiss}
            >
              <Text style={styles.cancelLabel}>{SEND_REQUEST_CANCEL_TEXT}</Text>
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
    maxHeight: '90%',
  },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  title: { fontSize: 18, fontWeight: '700', color: p.textLabel },
  subtitle: { marginTop: 4, marginBottom: 12, fontSize: 13, color: p.textMuted },
  kindRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  kindItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 16, backgroundColor: p.background },
  kindItemSelected: { backgroundColor: p.accent },
  kindLabel: { fontSize: 14, fontWeight: '600', color: p.textLabelSecondary },
  kindLabelSelected: { color: p.onPrimary },
  options: { flexGrow: 0 },
  prompt: { fontSize: 13, color: p.textMuted, marginBottom: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.surface,
  },
  optionSelected: { borderColor: p.brand, backgroundColor: p.selectedTint },
  optionLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: p.textLabel },
  input: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    fontSize: 16,
    color: p.textLabel,
  },
  failed: { fontSize: 13, color: p.dangerStrong, marginBottom: 8 },
  send: { alignItems: 'center', paddingVertical: 14, borderRadius: 12, backgroundColor: p.primary },
  sendDisabled: { opacity: 0.4 },
  sendLabel: { fontSize: 16, fontWeight: '600', color: p.onPrimary },
  cancel: { alignItems: 'center', paddingVertical: 14 },
  cancelLabel: { fontSize: 15, fontWeight: '600', color: p.textMuted },
}));
