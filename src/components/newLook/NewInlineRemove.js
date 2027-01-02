/**
 * 088 T008: Remove, drawn inline under the person (no sheet, no dim). The steps, texts and the request are
 * RemoveSheet's: both reasons, "Are you sure", the done line, the failure. `kind` is accepted for the shared
 * contract; today's Remove does not word itself by kind. `onRemove(reason)` does the removing.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import {
  BACK_LABEL, CANCEL_BUTTON, DONE_BUTTON, REMOVE_ENDED_CHOICE, REMOVE_ENDED_DETAIL, REMOVE_FAILED_TEXT,
  REMOVE_SURE_TITLE, REMOVE_SURE_YES, REMOVE_WRONG_PERSON_CHOICE, removeSureBody, removeWhyQuestion,
  removeWhyTitle, removeWrongPersonDetail,
} from '../requests/requestsWording';
import { useRemovePerson } from '../requests/useRemovePerson';
import {
  InlineArea, InlineButton, ChoiceDetail, ChoiceTitle, InlineChoice, InlineFailed, InlineText, InlineTitle, inlineLayout,
} from './inlineKit';

// eslint-disable-next-line no-unused-vars
export function NewInlineRemove({ kind, target, onRemove, onClose }) {
  const { panel } = useFrameColours();
  const name = target?.name;
  const { step, setStep, busy, failed, doneLine, send } = useRemovePerson({ name, onRemove });

  if (step === 'done') {
    return (
      <InlineArea testID="inline-remove-done">
        <InlineText>{doneLine}</InlineText>
        <View style={inlineLayout.buttonRow}>
          <InlineButton testID="inline-remove-done-button" label={DONE_BUTTON} primary onPress={onClose} />
        </View>
      </InlineArea>
    );
  }

  return (
    <InlineArea testID="inline-remove">
      <InlineTitle>{step === 'sure' ? REMOVE_SURE_TITLE : removeWhyTitle(name)}</InlineTitle>
      {step === 'why' ? (
        <>
          <InlineText>{removeWhyQuestion(name)}</InlineText>
          <InlineChoice testID="inline-remove-wrong" label={REMOVE_WRONG_PERSON_CHOICE} disabled={busy} onPress={() => setStep('sure')}>
            <ChoiceTitle>{REMOVE_WRONG_PERSON_CHOICE}</ChoiceTitle>
            <ChoiceDetail>{removeWrongPersonDetail(name)}</ChoiceDetail>
          </InlineChoice>
          <InlineChoice testID="inline-remove-ended" label={REMOVE_ENDED_CHOICE} disabled={busy} onPress={() => send('ended')}>
            <ChoiceTitle>{REMOVE_ENDED_CHOICE}</ChoiceTitle>
            <ChoiceDetail>{REMOVE_ENDED_DETAIL}</ChoiceDetail>
          </InlineChoice>
        </>
      ) : (
        <>
          <InlineText>{removeSureBody(name)}</InlineText>
          <View style={inlineLayout.buttonRow}>
            <InlineButton testID="inline-remove-back" label={BACK_LABEL} disabled={busy} onPress={() => setStep('why')} />
            <InlineButton testID="inline-remove-yes" label={REMOVE_SURE_YES} primary disabled={busy} onPress={() => send('wrong_person')} />
          </View>
        </>
      )}
      {failed && <InlineFailed testID="inline-remove-failed">{REMOVE_FAILED_TEXT}</InlineFailed>}
      <View style={inlineLayout.buttonRow}>
        <InlineButton testID="inline-remove-cancel" label={CANCEL_BUTTON} onPress={onClose} />
      </View>
    </InlineArea>
  );
}

export default NewInlineRemove;
