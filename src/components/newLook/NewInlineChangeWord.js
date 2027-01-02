/**
 * 088 T008: Change my word, drawn inline under the person on Branch, and inside Everyone's ⋮ sheet (126, sheet look from InlineSheetContext). ChangeWordSheet's word list,
 * "Something else..." with an own word (max 50), "Ask X", the waiting proposal with "Withdraw" and the failure,
 * and the same requests. While a typed word is unsent the automatic refresh is held (the hook does it); the host
 * scroll view (`automaticallyAdjustKeyboardInsets`) keeps the field above the keyboard.
 */
import React from 'react';
import { TextInput, View } from 'react-native';

import { useAuth } from '../../context/AuthContext';
import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import {
  CANCEL_BUTTON, CHANGE_WORD_FAILED_TEXT, FAMILY_WORD_CHOICES, OWN_WORD_LABEL, SOMETHING_ELSE_TEXT, WITHDRAW_BUTTON,
  askButton, changeWordTitle, proposalWaitingLine,
} from '../requests/requestsWording';
import { ELSE, useChangeWord } from '../requests/useChangeWord';
import {
  InlineArea, InlineButton, ChoiceTitle, InlineChoice, InlineFailed, InlineText, InlineTitle, inlineLayout,
} from './inlineKit';

export function NewInlineChangeWord({ target, pendingWord, onProposed, onClose }) {
  const { accessToken } = useAuth();
  const { panel } = useFrameColours();
  const { look, palette } = useLook();
  const pending = pendingWord ? { word: pendingWord } : null;
  const { choice, setChoice, own, setOwn, waiting, busy, failed, canAsk, ask, withdraw } = useChangeWord({
    target, accessToken, pending, onProposed, onClose,
  });

  if (!target) return null;

  const option = (id, label) => (
    <InlineChoice key={id} testID={`inline-word-option-${id}`} label={label} selected={choice === id} onPress={() => setChoice(id)}>
      <ChoiceTitle>{label}</ChoiceTitle>
    </InlineChoice>
  );

  return (
    <InlineArea testID="inline-change-word">
      <InlineTitle>{changeWordTitle(target.name)}</InlineTitle>
      {waiting ? (
        <>
          <InlineText testID="inline-word-waiting">{proposalWaitingLine(target.name, waiting)}</InlineText>
          {failed && <InlineFailed testID="inline-word-failed">{CHANGE_WORD_FAILED_TEXT}</InlineFailed>}
          <View style={inlineLayout.buttonRow}>
            <InlineButton testID="inline-word-withdraw" label={WITHDRAW_BUTTON} primary disabled={busy} onPress={withdraw} />
          </View>
        </>
      ) : (
        <>
          {FAMILY_WORD_CHOICES.map((c) => option(c.relationship, c.label))}
          {option(ELSE, SOMETHING_ELSE_TEXT)}
          {choice === ELSE && (
            <TextInput
              testID="inline-word-own"
              style={[inlineLayout.input, { color: panel.text, borderColor: panel.line, backgroundColor: panel.card[0] }]}
              value={own}
              onChangeText={setOwn}
              placeholder={OWN_WORD_LABEL}
              placeholderTextColor={placeholderColour({ look, palette })}
              accessibilityLabel={OWN_WORD_LABEL}
              maxLength={50}
            />
          )}
          {failed && <InlineFailed testID="inline-word-failed">{CHANGE_WORD_FAILED_TEXT}</InlineFailed>}
          <View style={inlineLayout.buttonRow}>
            <InlineButton testID="inline-word-ask" label={askButton(target.name)} primary disabled={!canAsk} onPress={ask} />
          </View>
        </>
      )}
      <View style={inlineLayout.buttonRow}>
        <InlineButton testID="inline-word-cancel" label={CANCEL_BUTTON} onPress={onClose} />
      </View>
    </InlineArea>
  );
}

export default NewInlineChangeWord;
