/**
 * 088 T010: one Hub memory question in the New look. Props are MemoryQuestionCard's: `onAnswer(item)`,
 * `onNotNow(item)`, `busy`, `failed`, `variant` ('waiting' | 'notNow'). Today's buttons only: no three dots.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../../screenStyles/frame/Card';
import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import {
  ANSWER_BUTTON, MEMORY_NOT_NOW_FAILED_TEXT, NOT_NOW_BUTTON, memoryQuestionLine,
} from '../requests/requestsWording';
import { InlineButton, InlineFailed, inlineLayout } from './inlineKit';
import { NewPersonRow } from './NewPersonRow';

export function NewMemoryQuestionCard({ item, onAnswer, onNotNow, busy = false, failed = false, variant = 'waiting' }) {
  const { panel } = useFrameColours();
  const id = item?.id;
  const from = item?.requestedBy ?? {};
  return (
    <Card style={{ marginBottom: 5, paddingVertical: 6, paddingHorizontal: 8 }}>
      <View testID={`memory-question-card-${id}`}>
        <NewPersonRow
          name={from.name || ''}
          uri={from.avatar}
          hideName
          lineTestID={`memory-question-line-${id}`}
          lines={[memoryQuestionLine(from.name, item?.placeName)]}
          extra={!!item?.message && (
            <Text testID={`memory-question-message-${id}`} style={{ fontSize: 11.5, color: panel.text, marginTop: 2 }}>{item.message}</Text>
          )}
        >
          {failed && <InlineFailed testID={`memory-question-failed-${id}`}>{MEMORY_NOT_NOW_FAILED_TEXT}</InlineFailed>}
          <View style={inlineLayout.buttonRow}>
            <InlineButton testID={`memory-question-answer-${id}`} label={ANSWER_BUTTON} primary onPress={() => onAnswer?.(item)} />
            {variant === 'notNow' ? (
              <Text testID={`memory-question-notnow-label-${id}`} style={{ fontSize: 12.5, fontWeight: '600', color: panel.text, alignSelf: 'center' }}>
                {NOT_NOW_BUTTON}
              </Text>
            ) : (
              <InlineButton testID={`memory-question-notnow-${id}`} label={NOT_NOW_BUTTON} disabled={busy} onPress={() => onNotNow?.(item)} />
            )}
          </View>
        </NewPersonRow>
      </View>
    </Card>
  );
}

export default NewMemoryQuestionCard;
