/**
 * 088 T010: one row of "Sent by you" in the New look, drawn from the Classic screen's three sent rows.
 * `kind`: 'request' (a sent request or invitation: title, line, "This didn't reach the right person", Send again
 * for an invitation, Withdraw), 'memory' (your question: "Waiting for X" / "X answered", Open once answered) or
 * 'suggestion' (one line). `busy` / `failed` are the caller's own state for a request row.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../../screenStyles/frame/Card';
import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import {
  OPEN_BUTTON, REQUEST_ACTION_FAILED_TEXT, SEND_AGAIN_BUTTON, SENT_NOT_FOR_THEM_TEXT, WITHDRAW_BUTTON,
  sentLine, sentMemoryLine, sentSuggestionLine, sentTitle,
} from '../requests/requestsWording';
import { InlineButton, InlineFailed, inlineLayout } from './inlineKit';

export function NewSentRow({ item, kind = 'request', busy = false, failed = false, onWithdraw, onSendAgain, onOpen }) {
  const { panel } = useFrameColours();
  const id = item?.id;
  const text = (style, children, testID) => <Text testID={testID} style={[{ color: panel.text }, style]}>{children}</Text>;
  let body;
  if (kind === 'memory') {
    body = (
      <>
        {text({ fontSize: 13, fontWeight: '600' }, sentMemoryLine(item))}
        {item?.status === 'fulfilled' && !!item?.answerEntryId && (
          <View style={inlineLayout.buttonRow}>
            <InlineButton testID={`sent-memory-open-${id}`} label={OPEN_BUTTON} onPress={() => onOpen?.(item)} />
          </View>
        )}
      </>
    );
  } else if (kind === 'suggestion') {
    body = text({ fontSize: 13, fontWeight: '600' }, sentSuggestionLine(item));
  } else {
    body = (
      <>
        {text({ fontSize: 13, fontWeight: '600' }, sentTitle(item))}
        {text({ fontSize: 11, opacity: 0.75 }, sentLine(item))}
        {item?.notForThem === true && text({ fontSize: 11, opacity: 0.75 }, SENT_NOT_FOR_THEM_TEXT)}
        {failed && <InlineFailed testID={`sent-failed-${id}`}>{REQUEST_ACTION_FAILED_TEXT}</InlineFailed>}
        <View style={inlineLayout.buttonRow}>
          {item?.type === 'invitation' && (
            <InlineButton testID={`sent-send-again-${id}`} label={SEND_AGAIN_BUTTON} disabled={busy} onPress={() => onSendAgain?.(item)} />
          )}
          <InlineButton testID={`sent-withdraw-${id}`} label={WITHDRAW_BUTTON} disabled={busy} onPress={() => onWithdraw?.(item)} />
        </View>
      </>
    );
  }
  const rowId = kind === 'memory' ? `sent-memory-row-${id}` : kind === 'suggestion' ? `sent-suggestion-row-${id}` : `sent-row-${id}`;
  return (
    <Card style={{ marginBottom: 5, paddingVertical: 6, paddingHorizontal: 8 }}>
      <View testID={rowId} style={{ gap: 2, padding: 8 }}>{body}</View>
    </Card>
  );
}

export default NewSentRow;
