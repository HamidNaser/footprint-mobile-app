/**
 * 088 T012: Invite in the New look, shared by New Family and New Friends (route params `{ kind, step }`).
 * Step `form`: a wide "Send invitation" (pushes the same route with step `link`, so Back returns here with the
 * text kept), "or", the email-or-ID request form (today's `useAddSomeone`). Step `link`: the terms, the optional
 * word (a friend: the category), "Skip" and "Send invitation" (today's `useInviteLink`: makes the link, opens the
 * phone's share sheet, then `popToTop()`). Lists open inside the page; no Modal, no sheet, no FamilyViewProvider.
 */
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import { InlineButton, InlineFailed } from '../components/newLook/inlineKit';
import { NewBackHeader } from '../components/newLook/NewBackHeader';
import { senderNameOf } from '../components/requests/invitationShare';
import { useAddSomeone, ELSE } from '../components/requests/useAddSomeone';
import { useInviteLink } from '../components/requests/useInviteLink';
import {
  CANCEL_BUTTON, CHOOSE_WORD_PLACEHOLDER, DONE_BUTTON, FAMILY_WORD_CHOICES, FRIEND_CATEGORY_CHOICES,
  FRIEND_CATEGORY_LABEL, OWN_WORD_LABEL, REQUEST_SENT_EMAIL_TEXT, REQUEST_SENT_TEXT, SENDING_TEXT,
  SEND_INVITATION_BUTTON, SEND_REQUEST_BUTTON, SKIP_WORD_TEXT, SOMETHING_ELSE_TEXT, THIS_PERSON_IS_MY_LABEL,
  THIS_PERSON_IS_MY_OPTIONAL_LABEL, inviteTitle, sendErrorText,
} from '../components/requests/requestsWording';
import { NewPage } from '../screenStyles/frame/NewPage';
import { useFrameColours } from '../screenStyles/frame/useFrameColours';
import { useLook } from '../theme/LookProvider';
import { placeholderColour } from '../theme/placeholderColour';

const OR_TEXT = 'or';
const ALREADY_HEADING = 'Already on Aqrava?';
const ALREADY_REST = ' Add them by email or ID.';
const IDENTIFIER_LABEL = 'Email or ID';
const LINK_TERMS = 'It works once and lasts 7 days. You confirm who opened it before you are connected.';

const layout = {
  body: { paddingHorizontal: 10, paddingBottom: 24 },
  intro: { fontSize: 11, marginBottom: 8, opacity: 0.75 },
  label: { fontSize: 11.5, fontWeight: '600', marginHorizontal: 0, marginBottom: 3, marginTop: 8 },
  field: { borderWidth: 1, borderRadius: 9, minHeight: 44, paddingHorizontal: 10, fontSize: 13, justifyContent: 'center' },
  fieldText: { fontSize: 13 },
  list: { borderWidth: 1, borderRadius: 9, marginTop: 4, overflow: 'hidden' },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  optionText: { fontSize: 13 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 9 },
  wide: { borderRadius: 19, paddingVertical: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  wideText: { fontSize: 12.5, fontWeight: '600' },
  or: { fontSize: 11, textAlign: 'center', opacity: 0.75, marginVertical: 10 },
  heading: { fontSize: 11, marginBottom: 4 },
  sent: { fontSize: 12.5, marginBottom: 10 },
};

/** A field that opens its list below it, inside the page. `options` is [{ value, label }]. */
function InlineSelect({ fieldID, value, options, placeholder, open, onToggle, onPick, optionTestID }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const chosen = options.find((o) => o.value === value);
  return (
    <View>
      <Pressable
        testID={fieldID}
        accessibilityRole="button"
        onPress={onToggle}
        style={[layout.field, { borderColor: panel.line, backgroundColor: palette.surface }]}
      >
        <Text style={[layout.fieldText, { color: panel.text }]}>{chosen ? chosen.label : placeholder}</Text>
      </Pressable>
      {open && (
        <View style={[layout.list, { borderColor: panel.line, backgroundColor: palette.surface }]}>
          {options.map((o) => (
            <Pressable
              key={String(o.value)}
              testID={optionTestID(o.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: o.value === value }}
              onPress={() => onPick(o.value)}
              style={[layout.option, o.value === value && { backgroundColor: panel.selected }]}
            >
              <Text style={[layout.optionText, { color: panel.text }]}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function Label({ children }) {
  const { panel } = useFrameColours();
  return <Text style={[layout.label, { color: panel.text }]}>{children}</Text>;
}

function TextField({ testID, value, onChangeText, placeholder, ...rest }) {
  const { panel } = useFrameColours();
  const { look, palette } = useLook();
  return (
    <TextInput
      testID={testID}
      style={[layout.field, { color: panel.text, borderColor: panel.line, backgroundColor: palette.surface }]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={placeholderColour({ look, palette })}
      accessibilityLabel={placeholder}
      {...rest}
    />
  );
}

function WideButton({ label, onPress, testID }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[layout.wide, { backgroundColor: panel.strong }]}>
      <Text style={[layout.wideText, { color: palette.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

function Frame({ title, onBack, children }) {
  return (
    <NewPage testID="new-invite-screen">
      <NewBackHeader title={title} onBack={onBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={layout.body}>{children}</ScrollView>
      </KeyboardAvoidingView>
    </NewPage>
  );
}

function FormStep({ kind, navigation, route }) {
  const { panel } = useFrameColours();
  const { accessToken, user } = useAuth();
  const A = useAddSomeone({
    kind, accessToken, senderName: senderNameOf(user),
    onSendInvitation: () => navigation.push(route.name, { kind, step: 'link' }),
  });
  const wordOptions = [
    ...FAMILY_WORD_CHOICES.map((c) => ({ value: c.relationship, label: c.label })),
    { value: ELSE, label: SOMETHING_ELSE_TEXT },
    { value: null, label: SKIP_WORD_TEXT },
  ];
  const text = { color: panel.text };

  return (
    <Frame title={inviteTitle(kind)} onBack={() => navigation.goBack()}>
      {A.sent ? (
        <View testID="new-invite-sent">
          <Text style={[layout.sent, text]}>{A.sent.email ? REQUEST_SENT_EMAIL_TEXT : REQUEST_SENT_TEXT}</Text>
          <View style={layout.buttons}>
            {A.sent.email && <InlineButton testID="new-invite-sent-invitation" label={SEND_INVITATION_BUTTON} onPress={A.inviteSent} />}
            <InlineButton testID="new-invite-done" label={DONE_BUTTON} primary onPress={() => navigation.popToTop()} />
          </View>
        </View>
      ) : (
        <>
          <WideButton testID="new-invite-send-invitation" label={SEND_INVITATION_BUTTON} onPress={A.invite} />
          <Text style={[layout.or, text]}>{OR_TEXT}</Text>
          <Text style={[layout.heading, text]}>
            <Text style={{ fontWeight: '700', color: panel.text }}>{ALREADY_HEADING}</Text>
            {ALREADY_REST}
          </Text>
          <Label>{IDENTIFIER_LABEL}</Label>
          <TextField
            testID="new-invite-identifier"
            value={A.identifier}
            onChangeText={A.setIdentifier}
            placeholder={IDENTIFIER_LABEL}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          {A.family && (
            <>
              <Label>{THIS_PERSON_IS_MY_LABEL}</Label>
              <InlineSelect
                fieldID="new-invite-word"
                value={A.word}
                options={wordOptions}
                placeholder={CHOOSE_WORD_PLACEHOLDER}
                open={A.listOpen}
                onToggle={A.toggleList}
                onPick={A.choose}
                optionTestID={(v) => `new-invite-word-${v === null ? 'skip' : v}`}
              />
              {A.word === ELSE && (
                <View style={{ marginTop: 6 }}>
                  <TextField testID="new-invite-own-word" value={A.ownWord} onChangeText={A.setOwnWord} placeholder={OWN_WORD_LABEL} maxLength={50} />
                </View>
              )}
            </>
          )}
          {A.failed && <View style={{ marginTop: 8 }}><InlineFailed testID="new-invite-failed">{sendErrorText(A.errorCode)}</InlineFailed></View>}
          <View style={layout.buttons}>
            <InlineButton testID="new-invite-cancel" label={CANCEL_BUTTON} onPress={() => navigation.goBack()} />
            <InlineButton
              testID="new-invite-send"
              label={A.sending ? SENDING_TEXT : SEND_REQUEST_BUTTON}
              primary
              disabled={A.disabled}
              onPress={A.send}
            />
          </View>
        </>
      )}
    </Frame>
  );
}

function LinkStep({ kind, navigation }) {
  const { panel } = useFrameColours();
  const { accessToken, user } = useAuth();
  const [open, setOpen] = useState(false);
  const L = useInviteLink({ kind, accessToken, senderName: senderNameOf(user), onClose: () => navigation.popToTop() });
  const options = L.family
    ? [...FAMILY_WORD_CHOICES.map((c) => ({ value: c.relationship, label: c.label })), { value: ELSE, label: SOMETHING_ELSE_TEXT }]
    : FRIEND_CATEGORY_CHOICES.map((c) => ({ value: c.category, label: c.label }));
  const blocked = L.busy || !L.ready;

  return (
    <Frame title={inviteTitle(kind)} onBack={() => navigation.goBack()}>
      <Text style={[layout.intro, { color: panel.text }]}>{LINK_TERMS}</Text>
      <Label>{L.family ? THIS_PERSON_IS_MY_OPTIONAL_LABEL : FRIEND_CATEGORY_LABEL}</Label>
      <InlineSelect
        fieldID="new-invite-link-choice"
        value={L.choice}
        options={options}
        placeholder={CHOOSE_WORD_PLACEHOLDER}
        open={open}
        onToggle={() => setOpen((o) => !o)}
        onPick={(v) => { L.setChoice(v); setOpen(false); }}
        optionTestID={(v) => `new-invite-link-${L.family ? 'word' : 'category'}-${v}`}
      />
      {L.family && L.choice === ELSE && (
        <View style={{ marginTop: 6 }}>
          <TextField testID="new-invite-link-own-word" value={L.ownWord} onChangeText={L.setOwnWord} placeholder={OWN_WORD_LABEL} maxLength={50} />
        </View>
      )}
      {L.failed && <View style={{ marginTop: 8 }}><InlineFailed testID="new-invite-link-failed">{sendErrorText(L.errorCode)}</InlineFailed></View>}
      <View style={layout.buttons}>
        <InlineButton testID="new-invite-link-skip" label={SKIP_WORD_TEXT} disabled={L.busy} onPress={() => L.make(null)} />
        <InlineButton
          testID="new-invite-link-send"
          label={L.busy ? SENDING_TEXT : SEND_INVITATION_BUTTON}
          primary
          disabled={blocked}
          onPress={() => L.make(L.choice)}
        />
      </View>
    </Frame>
  );
}

export default function NewInviteScreen({ navigation, route }) {
  const kind = route?.params?.kind === 'friend' ? 'friend' : 'family';
  const step = route?.params?.step === 'link' ? 'link' : 'form';
  return step === 'link'
    ? <LinkStep kind={kind} navigation={navigation} />
    : <FormStep kind={kind} navigation={navigation} route={route} />;
}
