/**
 * 088 T019: "Add a relative" in the New look. A full page of stacked fields on today's `useAddRelativeForm`, so the
 * checks, messages, request bodies and results are today's. The same page serves "Edit details" (`edit` param) and
 * "Place in the tree" (`place` param). Both lists open inside the page; no Modal, no sheet. The ScrollView keeps
 * taps and sits in a KeyboardAvoidingView so the field being typed in stays above the keyboard.
 */
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { UNKNOWN, useAddRelativeForm } from '../../hooks/useAddRelativeForm';
import { InlineSelect, Label, TextField } from '../../components/newLook/formKit';
import { InlineButton, InlineFailed } from '../../components/newLook/inlineKit';
import { NewBackHeader } from '../../components/newLook/NewBackHeader';
import { CANCEL_BUTTON, CHOOSE_WORD_PLACEHOLDER } from '../../components/requests/requestsWording';
import { NewPage } from '../frame/NewPage';
import { useFrameColours } from '../frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';

const ADD_INTRO = 'For someone who has no account, or who has died. If they join later, they can be linked to this box.';
const NOTE = 'Shown in the tree as \u201CAdded by hand\u201D. Nobody else has to confirm a person with no account.';

const layout = {
  body: { paddingHorizontal: 10, paddingBottom: 24 },
  intro: { fontSize: 11, marginBottom: 4, opacity: 0.75 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  tickBox: { width: 20, height: 20, borderWidth: 1, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  tickMark: { fontSize: 13, fontWeight: '700' },
  tickText: { fontSize: 13 },
  note: { fontSize: 11, marginTop: 2, opacity: 0.75 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
};

function Tick({ testID, label, checked, disabled, onPress }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: !!checked, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[layout.tick, disabled && { opacity: 0.6 }]}
    >
      <View style={[layout.tickBox, { borderColor: panel.line, backgroundColor: checked ? panel.strong : palette.surface }]}>
        {checked && <Text style={[layout.tickMark, { color: palette.onPrimary }]}>{'\u2713'}</Text>}
      </View>
      <Text style={[layout.tickText, { color: panel.text }]}>{label}</Text>
    </Pressable>
  );
}

export default function NewAddRelativeScreen({ navigation, route }) {
  const { panel } = useFrameColours();
  const F = useAddRelativeForm({ navigation, route });
  const { edit, place } = F;
  const [open, setOpen] = useState(null); // 'word' | 'person' | null
  const toggle = (which) => setOpen((o) => (o === which ? null : which));

  const wordOptions = [
    ...F.wordChoices.map((c) => ({ value: c.relationship, label: c.label })),
    ...(F.showUnknown ? [{ value: UNKNOWN, label: 'Not known yet' }] : []),
  ];
  const personOptions = F.people.map((p) => ({ value: p.id, label: p.isMe ? `${p.name} (you)` : p.name }));
  const intro = place ? F.intro : ADD_INTRO;

  return (
    <NewPage testID="new-relative-screen">
      <NewBackHeader title={F.title} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={layout.body}>
          <Text testID={place ? 'new-relative-place-intro' : 'new-relative-intro'} style={[layout.intro, { color: panel.text }]}>{intro}</Text>

          {!place && (
            <>
              <Label>Name</Label>
              <TextField testID="new-relative-name" value={F.name} onChangeText={F.setName} placeholder="Name" editable={!F.busy} />
            </>
          )}

          {!edit && (
            <>
              <Label>Is the {'\u2026'} of</Label>
              <InlineSelect
                fieldID="new-relative-word"
                value={F.word}
                options={wordOptions}
                placeholder={CHOOSE_WORD_PLACEHOLDER}
                disabled={F.busy}
                open={open === 'word'}
                onToggle={() => toggle('word')}
                onPick={(v) => { F.setWord(v); setOpen(null); }}
                optionTestID={(v) => `new-relative-word-${v}`}
              />
              {F.showPeople && (
                <>
                  <Label>Whose relative</Label>
                  <InlineSelect
                    fieldID="new-relative-person"
                    value={F.personId}
                    options={personOptions}
                    placeholder={CHOOSE_WORD_PLACEHOLDER}
                    disabled={F.busy}
                    open={open === 'person'}
                    onToggle={() => toggle('person')}
                    onPick={(v) => { F.setRelatedToId(v); setOpen(null); }}
                    optionTestID={(v) => `new-relative-person-${v}`}
                  />
                </>
              )}
            </>
          )}

          {!place && (
            <>
              <Label>Born (year)</Label>
              <TextField testID="new-relative-birth-year" value={F.birthYear} onChangeText={F.setBirthYear} placeholder="Born (year)" keyboardType="number-pad" maxLength={4} editable={!F.busy} />
              <Label>Year of death</Label>
              <TextField testID="new-relative-death-year" value={F.deathYear} onChangeText={F.typeDeathYear} placeholder="Year of death" keyboardType="number-pad" maxLength={4} editable={!F.busy} />
              <Tick testID="new-relative-has-died" label="Has died" checked={F.hasDied} disabled={F.busy} onPress={F.toggleDied} />
              <Tick testID="new-relative-no-account" label="Has no account" checked disabled />
              <Text style={[layout.note, { color: panel.text }]}>{NOTE}</Text>
            </>
          )}

          {!!F.error && <View style={{ marginTop: 8 }}><InlineFailed testID="new-relative-error">{F.error}</InlineFailed></View>}
          {!!F.joinId && (
            <View style={{ marginTop: 4, alignItems: 'flex-start' }}>
              <InlineButton testID="new-relative-open-joined" label="Open the joined screen" onPress={F.openJoined} />
            </View>
          )}

          <View style={layout.buttons}>
            <InlineButton testID="new-relative-cancel" label={CANCEL_BUTTON} disabled={F.busy} onPress={() => navigation.goBack()} />
            <InlineButton testID="new-relative-save" label="Save" primary busy={F.busy} disabled={!F.canSave} onPress={F.handleSave} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </NewPage>
  );
}
