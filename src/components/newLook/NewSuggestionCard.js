/**
 * 088 T010: a suggested correction waiting for the adder of a box, in the New look. Props are
 * BoxSuggestionCard's: `item`, `onAccept(item)`, `onDecline(item)`, `busy`, `message`.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../../screenStyles/frame/Card';
import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { ACCEPT_BUTTON, DECLINE_BUTTON, suggestionChangeLines, suggestionLine } from '../requests/requestsWording';
import { InlineButton, InlineFailed, inlineLayout } from './inlineKit';

export function NewSuggestionCard({ item, onAccept, onDecline, busy = false, message = null }) {
  const { panel } = useFrameColours();
  const id = item?.id;
  return (
    <Card style={{ marginBottom: 5, paddingVertical: 6, paddingHorizontal: 8 }}>
      <View testID={`box-suggestion-card-${id}`} style={{ gap: 2, padding: 8 }}>
        <Text testID={`box-suggestion-line-${id}`} style={{ fontSize: 13, fontWeight: '600', color: panel.text }}>{suggestionLine(item)}</Text>
        {suggestionChangeLines(item).map((l) => (
          <Text key={l} style={{ fontSize: 11, color: panel.text }}>{l}</Text>
        ))}
        {!!item?.reason && (
          <Text testID={`box-suggestion-reason-${id}`} style={{ fontSize: 11, color: panel.text, opacity: 0.75 }}>{`\u201C${item.reason}\u201D`}</Text>
        )}
        {!!message && <InlineFailed testID={`box-suggestion-message-${id}`}>{message}</InlineFailed>}
        <View style={inlineLayout.buttonRow}>
          <InlineButton testID={`box-suggestion-accept-${id}`} label={ACCEPT_BUTTON} primary disabled={busy} onPress={() => onAccept?.(item)} />
          <InlineButton testID={`box-suggestion-decline-${id}`} label={DECLINE_BUTTON} disabled={busy} onPress={() => onDecline?.(item)} />
        </View>
      </View>
    </Card>
  );
}

export default NewSuggestionCard;
