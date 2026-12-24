/**
 * AddSomeoneSheet (039 T048, FR-001, FR-005b, FR-026c) -- "Invite family" / "Invite a friend".
 *
 * Top to bottom: the title, **Send invitation** (the primary button; its action is `onSendInvitation(kind)`,
 * which the screen wires to the link mode, `InviteLinkSheet`, T053), **Already on FootPrint? Add by email or FootPrint ID**, then the form: an exact email or
 * FootPrint ID, for family "This person is my:" with a word, and **Send request**. There is no name search.
 * An identifier containing "@" is an email: the word may then be left empty, and the answer offers the
 * invitation. A FootPrint ID needs a word (family) and is answered "Request sent." with no invitation.
 *
 * Every line comes from `requestsWording.js`. Modelled on `SendRequestSheet`.
 */

import React, { useEffect, useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sendFamily, sendFriend } from '../../services/RequestsService';
import { shareInvitation } from './invitationShare';
import {
  ADD_BY_EMAIL_OR_ID_HEADING,
  CANCEL_BUTTON,
  DONE_BUTTON,
  FAMILY_WORD_CHOICES,
  IDENTIFIER_LABEL,
  INVITE_FAMILY_BUTTON,
  INVITE_FRIEND_BUTTON,
  OWN_WORD_LABEL,
  REQUEST_SENT_EMAIL_TEXT,
  REQUEST_SENT_TEXT,
  SENDING_TEXT,
  SEND_INVITATION_BUTTON,
  SEND_REQUEST_BUTTON,
  SKIP_WORD_TEXT,
  SOMETHING_ELSE_TEXT,
  CHOOSE_WORD_PLACEHOLDER,
  THIS_PERSON_IS_MY_LABEL,
  inviteTitle,
  sendErrorText,
} from './requestsWording';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { makeStyles } from '../../theme/makeStyles';

const ELSE = 'else';

/** The solid primary entry-point button on Family, Friends and Suggestions (FR-026c). `labelStyle` (optional, 078 T039): Family's one-line row sizes the label. */
export function InviteButton({ kind, onPress, style, labelStyle }) {
  const styles = useStyles();
  const family = kind !== 'friend';
  return (
    <TouchableOpacity
      testID={family ? 'invite-family-button' : 'invite-friend-button'}
      accessibilityRole="button"
      style={[styles.inviteButton, style]}
      onPress={onPress}
    >
      <Text style={[styles.inviteButtonLabel, labelStyle]}>{family ? INVITE_FAMILY_BUTTON : INVITE_FRIEND_BUTTON}</Text>
    </TouchableOpacity>
  );
}

const isEmail = (identifier) => identifier.includes('@');

export default function AddSomeoneSheet({ visible, kind = 'family', accessToken, senderName, onClose, onSendInvitation }) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const family = kind !== 'friend';
  const [identifier, setIdentifier] = useState('');
  const [word, setWord] = useState(null); // a relationship name, ELSE, or null
  const [ownWord, setOwnWord] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorCode, setErrorCode] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sent, setSent] = useState(null); // { email }
  // 049 T015 (FR-007): held while it holds typed words not yet sent, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!visible && (identifier.trim().length > 0 || ownWord.trim().length > 0), 'typing');

  useEffect(() => {
    setIdentifier(''); setWord(null); setOwnWord(''); setListOpen(false);
    setSending(false); setErrorCode(null); setFailed(false); setSent(null);
  }, [visible, kind]);

  if (!visible) return null;

  const trimmed = identifier.trim();
  const email = isEmail(trimmed);
  const ownTrimmed = ownWord.trim();
  const wordReady = word === ELSE ? ownTrimmed.length > 0 : word !== null;
  // The word is optional for an email (FR-012a) and needed for an ID send; a friend has none.
  const ready = trimmed.length > 0 && (!family || email || wordReady);
  const disabled = sending || !ready;

  const choose = (value) => { setWord(value); setListOpen(false); };

  const send = async () => {
    if (disabled) return;
    setSending(true);
    setFailed(false);
    setErrorCode(null);
    try {
      let answer;
      if (family) {
        const body = { relatedUserIdentifier: trimmed };
        if (word === ELSE && ownTrimmed) { body.relationship = 'Other'; body.customLabel = ownTrimmed; }
        else if (word) body.relationship = word;
        answer = await sendFamily(body, accessToken);
      } else {
        answer = await sendFriend({ friendIdentifier: trimmed }, accessToken);
      }
      setSent({ email, url: answer?.invitation?.url ?? null });
    } catch (err) {
      setErrorCode(err?.code ?? null);
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  const invite = () => onSendInvitation?.(kind);
  // After an email send the answer already carries a link: share that one rather than make a second (T053).
  const inviteSent = () => {
    if (!sent?.url) { invite(); return; }
    Promise.resolve(shareInvitation(senderName, sent.url)).catch(() => {});
  };

  return (
    <Modal testID="add-someone-modal" visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity testID="add-someone-backdrop" accessibilityRole="button" accessibilityLabel={CANCEL_BUTTON} style={styles.backdrop} onPress={onClose} />
        <View testID="add-someone-sheet" style={styles.sheet}>
          <SafeAreaView edges={['bottom']} style={styles.bounded}>
            <View style={styles.handleRow}><View style={styles.handle} /></View>
            <Text style={styles.title}>{inviteTitle(kind)}</Text>

            {sent ? (
              <View testID="add-someone-sent">
                <Text style={styles.sentText}>{sent.email ? REQUEST_SENT_EMAIL_TEXT : REQUEST_SENT_TEXT}</Text>
                {sent.email && (
                  <TouchableOpacity testID="add-someone-sent-invitation" accessibilityRole="button" style={styles.primary} onPress={inviteSent}>
                    <Text style={styles.primaryLabel}>{SEND_INVITATION_BUTTON}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity testID="add-someone-done" accessibilityRole="button" style={styles.secondary} onPress={onClose}>
                  <Text style={styles.secondaryLabel}>{DONE_BUTTON}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <ScrollView keyboardShouldPersistTaps="handled" style={styles.body}>
                  <TouchableOpacity testID="add-someone-send-invitation" accessibilityRole="button" style={styles.primary} onPress={invite}>
                    <Text style={styles.primaryLabel}>{SEND_INVITATION_BUTTON}</Text>
                  </TouchableOpacity>

                  <Text style={styles.heading}>{ADD_BY_EMAIL_OR_ID_HEADING}</Text>
                  <TextInput
                    testID="add-someone-identifier"
                    style={styles.input}
                    value={identifier}
                    onChangeText={setIdentifier}
                    placeholder={IDENTIFIER_LABEL}
                    placeholderTextColor={placeholderColour({ look, palette })}
                    accessibilityLabel={IDENTIFIER_LABEL}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />

                  {family && (
                    <View>
                      <Text style={styles.label}>{THIS_PERSON_IS_MY_LABEL}</Text>
                      <TouchableOpacity testID="add-someone-word" accessibilityRole="button" style={styles.select} onPress={() => setListOpen((o) => !o)}>
                        <Text style={styles.selectLabel}>
                          {word === ELSE ? SOMETHING_ELSE_TEXT : (FAMILY_WORD_CHOICES.find((c) => c.relationship === word)?.label ?? CHOOSE_WORD_PLACEHOLDER)}
                        </Text>
                      </TouchableOpacity>
                      {listOpen && (
                        <View style={styles.list}>
                          {FAMILY_WORD_CHOICES.map((c) => (
                            <TouchableOpacity key={c.relationship} testID={`add-someone-word-${c.relationship}`} accessibilityRole="button" style={styles.option} onPress={() => choose(c.relationship)}>
                              <Text style={styles.optionLabel}>{c.label}</Text>
                            </TouchableOpacity>
                          ))}
                          <TouchableOpacity testID="add-someone-word-else" accessibilityRole="button" style={styles.option} onPress={() => choose(ELSE)}>
                            <Text style={styles.optionLabel}>{SOMETHING_ELSE_TEXT}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity testID="add-someone-word-skip" accessibilityRole="button" style={styles.option} onPress={() => choose(null)}>
                            <Text style={styles.optionLabel}>{SKIP_WORD_TEXT}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                      {word === ELSE && (
                        <TextInput
                          testID="add-someone-own-word"
                          style={styles.input}
                          value={ownWord}
                          onChangeText={setOwnWord}
                          placeholder={OWN_WORD_LABEL}
                          placeholderTextColor={placeholderColour({ look, palette })}
                          accessibilityLabel={OWN_WORD_LABEL}
                          maxLength={50}
                        />
                      )}
                    </View>
                  )}
                </ScrollView>

                {/* Below the scrolling part, so the open word list never pushes them off screen. */}
                <View style={styles.actions}>
                  {failed && <Text testID="add-someone-failed" style={styles.failed}>{sendErrorText(errorCode)}</Text>}

                  <TouchableOpacity
                    testID="add-someone-send"
                    accessibilityRole="button"
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    style={[styles.primary, disabled && styles.disabled]}
                    onPress={send}
                  >
                    <Text style={styles.primaryLabel}>{sending ? SENDING_TEXT : SEND_REQUEST_BUTTON}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity testID="add-someone-cancel" accessibilityRole="button" style={styles.secondary} onPress={onClose}>
                    <Text style={styles.secondaryLabel}>{CANCEL_BUTTON}</Text>
                  </TouchableOpacity>
                </View>
              </>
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
  sheet: { backgroundColor: p.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingBottom: 8, maxHeight: '90%' },
  handleRow: { alignItems: 'center', paddingVertical: 10 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: p.sheetHandle },
  title: { fontSize: 18, fontWeight: '700', color: p.textLabel, marginBottom: 12 },
  // The safe-area wrapper and the form may shrink, so the sheet's maxHeight bounds them and the form scrolls.
  bounded: { flexShrink: 1 },
  body: { flexGrow: 0, flexShrink: 1 },
  actions: { paddingTop: 8 },
  heading: { marginTop: 16, marginBottom: 8, fontSize: 14, fontWeight: '600', color: p.textLabelSecondary },
  label: { fontSize: 13, color: p.textMuted, marginBottom: 6 },
  input: { paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: p.line, fontSize: 16, color: p.textLabel },
  select: { paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: p.line },
  selectLabel: { fontSize: 16, color: p.textLabel },
  list: { marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: p.line },
  option: { paddingVertical: 12, paddingHorizontal: 14 },
  optionLabel: { fontSize: 16, color: p.textLabel },
  failed: { fontSize: 13, color: p.dangerStrong, marginBottom: 8 },
  sentText: { fontSize: 15, color: p.textLabel, marginBottom: 16 },
  primary: { alignItems: 'center', paddingVertical: 14, borderRadius: 12, backgroundColor: p.primary },
  primaryLabel: { fontSize: 16, fontWeight: '600', color: p.onPrimary },
  disabled: { opacity: 0.4 },
  secondary: { alignItems: 'center', paddingVertical: 14 },
  secondaryLabel: { fontSize: 15, fontWeight: '600', color: p.textMuted },
  inviteButton: { alignItems: 'center', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, backgroundColor: p.primary },
  inviteButtonLabel: { fontSize: 15, fontWeight: '600', color: p.onPrimary },
}));
