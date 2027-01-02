/**
 * 088 T008: Block, drawn inline under the person on Branch, and inside Everyone's ⋮ sheet (126, sheet look from InlineSheetContext). It opens on the confirmation (the person
 * menu already chose Block), shows BlockSheet's title, explanation, the Sent by you reminder and the failure,
 * and blocks as BlockPersonSheet does. Block is held until the reminder check has answered.
 */
import React from 'react';
import { View } from 'react-native';

import { useAuth } from '../../context/AuthContext';
import {
  BLOCK_CONFIRM_BUTTON, BLOCK_FAILED_TEXT, BLOCK_INVITATION_REMINDER, CANCEL_BUTTON, blockConfirmBody, blockConfirmTitle,
} from '../requests/requestsWording';
import { checkInvitation } from '../requests/blockRules';
import { useBlockAction, useBlockPerson } from '../requests/useBlockPerson';
import { InlineArea, InlineButton, InlineFailed, InlineText, InlineTitle, inlineLayout } from './inlineKit';

export function NewInlineBlock({ person, onClose, onBlocked }) {
  const { accessToken } = useAuth();
  const { busy, failed, confirm } = useBlockAction({ target: person, accessToken, onBlocked, onClose });
  const { reminder, canConfirm } = useBlockPerson({
    startAt: 'confirm', checkInvitation: () => checkInvitation(accessToken), busy,
  });
  const name = person?.name;

  return (
    <InlineArea testID="inline-block">
      <InlineTitle>{blockConfirmTitle(name)}</InlineTitle>
      <InlineText>{blockConfirmBody(name)}</InlineText>
      {reminder && <InlineText testID="inline-block-reminder">{BLOCK_INVITATION_REMINDER}</InlineText>}
      {failed && <InlineFailed testID="inline-block-failed">{BLOCK_FAILED_TEXT}</InlineFailed>}
      <View style={inlineLayout.buttonRow}>
        <InlineButton testID="inline-block-cancel" label={CANCEL_BUTTON} onPress={onClose} />
        <InlineButton
          testID="inline-block-confirm"
          label={BLOCK_CONFIRM_BUTTON}
          primary
          disabled={!canConfirm}
          onPress={() => { if (canConfirm) confirm(); }}
        />
      </View>
    </InlineArea>
  );
}

export default NewInlineBlock;
