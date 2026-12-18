/**
 * InviteLinkSheet (039 T053, FR-005a, FR-006) -- the link mode of Send invitation.
 *
 * Asks the optional word ("This person is my (optional):", with Skip; for a friend the optional category),
 * makes the link (`createLink`) and opens the device share list with the pre-written message. The member
 * sends from their own app; FootPrint sends nothing. A refused link says why and shares nothing.
 *
 * Under the title, how a link works. The word list scrolls inside the bounded sheet; Send invitation, Skip and Cancel
 * stay below it, always reachable (a 390x844 phone cannot show all seventeen words at once).
 */

import React, { useEffect, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createLink } from '../../services/RequestsService';
import { shareInvitation } from './invitationShare';
import {
  CANCEL_BUTTON,
  FAMILY_WORD_CHOICES,
  FRIEND_CATEGORY_CHOICES,
  FRIEND_CATEGORY_LABEL,
  INVITE_LINK_RULES_TEXT,
  OWN_WORD_LABEL,
  SENDING_TEXT,
  SEND_INVITATION_BUTTON,
  SKIP_WORD_TEXT,
  SOMETHING_ELSE_TEXT,
  THIS_PERSON_IS_MY_OPTIONAL_LABEL,
  inviteTitle,
  sendErrorText,
} from './requestsWording';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';

const ELSE = 'else';

export default function InviteLinkSheet({ visible, kind = 'family', accessToken, senderName, onClose }) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const family = kind !== 'friend';
  const [choice, setChoice] = useState(null); // a relationship, a category, ELSE, or null
  const [ownWord, setOwnWord] = useState('');
  // 049 T015 (FR-007): held while it holds a typed word not yet used, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!visible && ownWord.trim().length > 0, 'typing');
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setChoice(null); setOwnWord(''); setBusy(false); setErrorCode(null); setFailed(false);
  }, [visible, kind]);

  if (!visible) return null;

  const ownTrimmed = ownWord.trim();
  const ready = choice !== ELSE || ownTrimmed.length > 0;

  const make = async (picked) => {
    if (busy) return;
    setBusy(true); setFailed(false); setErrorCode(null);
    const body = { kind: family ? 'family' : 'friend' };
    if (picked === ELSE && ownTrimmed) { body.relationship = 'Other'; body.customLabel = ownTrimmed; }
    else if (picked && family) body.relationship = picked;
    else if (picked) body.category = picked;
    let link;
    try {
      link = await createLink(body, accessToken);
    } catch (err) {
      setErrorCode(err?.code ?? null); setFailed(true); setBusy(false);
      return;
    }
    setBusy(false);
    try {
      await shareInvitation(senderName, link.url);
    } catch {
      // The share list was dismissed or unavailable: the link exists and shows under Sent by you.
    }
    onClose?.();
  };

  return (
    <Modal testID="invite-link-modal" visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity testID="invite-link-backdrop" accessibilityRole="button" accessibilityLabel={CANCEL_BUTTON} style={styles.backdrop} onPress={onClose} />
        <View testID="invite-link-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']} style={styles.bounded}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            <Text style={styles.title}>{inviteTitle(kind)}</Text>
            <Text style={styles.rules}>{INVITE_LINK_RULES_TEXT}</Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.body}>
              <Text style={styles.label}>{family ? THIS_PERSON_IS_MY_OPTIONAL_LABEL : FRIEND_CATEGORY_LABEL}</Text>
              <View style={styles.list}>
                {family
                  ? FAMILY_WORD_CHOICES.map((c) => (
                    <TouchableOpacity key={c.relationship} testID={`invite-link-word-${c.relationship}`} accessibilityRole="button" accessibilityState={{ selected: choice === c.relationship }} style={[styles.option, choice === c.relationship && styles.optionOn]} onPress={() => setChoice(c.relationship)}>
                      <Text style={styles.optionLabel}>{c.label}</Text>
                    </TouchableOpacity>
                  ))
                  : FRIEND_CATEGORY_CHOICES.map((c) => (
                    <TouchableOpacity key={c.category} testID={`invite-link-category-${c.category}`} accessibilityRole="button" accessibilityState={{ selected: choice === c.category }} style={[styles.option, choice === c.category && styles.optionOn]} onPress={() => setChoice(c.category)}>
                      <Text style={styles.optionLabel}>{c.label}</Text>
                    </TouchableOpacity>
                  ))}
                {family && (
                  <TouchableOpacity testID="invite-link-word-else" accessibilityRole="button" accessibilityState={{ selected: choice === ELSE }} style={[styles.option, choice === ELSE && styles.optionOn]} onPress={() => setChoice(ELSE)}>
                    <Text style={styles.optionLabel}>{SOMETHING_ELSE_TEXT}</Text>
                  </TouchableOpacity>
                )}
              </View>
              {family && choice === ELSE && (
                <TextInput testID="invite-link-own-word" style={styles.input} value={ownWord} onChangeText={setOwnWord} placeholderTextColor={placeholderColour({ look, palette })} placeholder={OWN_WORD_LABEL} accessibilityLabel={OWN_WORD_LABEL} maxLength={50} />
              )}
            </ScrollView>

            <View style={styles.actions}>
              {failed && <Text testID="invite-link-failed" style={styles.failed}>{sendErrorText(errorCode)}</Text>}

              <TouchableOpacity
                testID="invite-link-send"
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || !ready }}
                disabled={busy || !ready}
                style={[styles.primary, (busy || !ready) && styles.disabled]}
                onPress={() => make(choice)}
              >
                <Text style={styles.primaryLabel}>{busy ? SENDING_TEXT : SEND_INVITATION_BUTTON}</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="invite-link-skip" accessibilityRole="button" disabled={busy} style={styles.secondary} onPress={() => make(null)}>
                <Text style={styles.secondaryLabel}>{SKIP_WORD_TEXT}</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="invite-link-cancel" accessibilityRole="button" style={styles.secondary} onPress={onClose}>
                <Text style={styles.secondaryLabel}>{CANCEL_BUTTON}</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: p.overlayLight },
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingBottom: 8, maxHeight: '90%' },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  title: { fontSize: 18, fontWeight: '700', color: p.textLabel, marginBottom: 4 },
  rules: { fontSize: 13, color: p.textMuted, marginBottom: 12 },
  // The safe-area wrapper and the list may shrink, so the sheet's maxHeight bounds them and the list scrolls.
  bounded: { flexShrink: 1 },
  body: { flexGrow: 0, flexShrink: 1 },
  actions: { paddingTop: 8 },
  label: { fontSize: 13, color: p.textMuted, marginBottom: 6 },
  list: { marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: p.line },
  option: { paddingVertical: 12, paddingHorizontal: 14 },
  optionOn: { backgroundColor: p.inviteTint },
  optionLabel: { fontSize: 16, color: p.textLabel },
  input: { paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: p.line, fontSize: 16, color: p.textLabel },
  failed: { fontSize: 13, color: p.dangerStrong, marginBottom: 8 },
  primary: { alignItems: 'center', paddingVertical: 14, borderRadius: 12, backgroundColor: p.primary },
  primaryLabel: { fontSize: 16, fontWeight: '600', color: p.onPrimary },
  disabled: { opacity: 0.4 },
  secondary: { alignItems: 'center', paddingVertical: 14 },
  secondaryLabel: { fontSize: 15, fontWeight: '600', color: p.textMuted },
}));
