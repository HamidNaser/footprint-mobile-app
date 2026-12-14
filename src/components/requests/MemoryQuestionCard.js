/**
 * MemoryQuestionCard (053 T010, US2) -- one Hub memory-request question waiting for the viewer:
 * "<name> asks about <place>" (contracts/screens.md's "Question card" row -- no trailing period,
 * a label inside this composite card rather than a standalone sentence, per the web Task 7
 * correction), the message, **Answer** and **Not now**.
 *
 * `variant="notNow"` draws one already put off (contracts/screens.md: "Requests list of put-off
 * ones" -- **Not now**): a plain "Not now" label in place of the button, Answer still offered --
 * nothing in the contract or the backend stops answering a question later.
 *
 * Presentational, same shape as `RequestCard`: `onAnswer(item)` and `onNotNow(item)` are the
 * caller's; `busy`/`failed` are the caller's own state, drawn with the same per-card inline
 * failed text `RequestCard` already uses (never a silent failure).
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Avatar from '../Avatar';
import { ANSWER_BUTTON, MEMORY_NOT_NOW_FAILED_TEXT, NOT_NOW_BUTTON, memoryQuestionLine } from './requestsWording';

const PRIMARY_COLOR = '#4361ee';
const TEXT_MUTED = '#64748b';

export default function MemoryQuestionCard({ item, onAnswer, onNotNow, busy = false, failed = false, variant = 'waiting' }) {
  const id = item?.id;
  const from = item?.requestedBy ?? {};
  const isNotNow = variant === 'notNow';

  return (
    <View style={styles.card} testID={`memory-question-card-${id}`}>
      <View style={styles.person}>
        <Avatar src={from.avatar} name={from.name} size={44} />
        <View style={styles.who}>
          <Text style={styles.line} testID={`memory-question-line-${id}`}>
            {memoryQuestionLine(from.name, item?.placeName)}
          </Text>
          {!!item?.message && (
            <Text style={styles.message} testID={`memory-question-message-${id}`}>{item.message}</Text>
          )}
        </View>
      </View>
      {failed && (
        <Text style={styles.failed} testID={`memory-question-failed-${id}`}>{MEMORY_NOT_NOW_FAILED_TEXT}</Text>
      )}
      <View style={styles.answers}>
        <TouchableOpacity
          style={[styles.answer, styles.answerPrimary]}
          onPress={() => onAnswer?.(item)}
          accessibilityRole="button"
          testID={`memory-question-answer-${id}`}
        >
          <Text style={[styles.answerText, styles.answerTextPrimary]}>{ANSWER_BUTTON}</Text>
        </TouchableOpacity>
        {isNotNow ? (
          <Text style={styles.notNowLabel} testID={`memory-question-notnow-label-${id}`}>{NOT_NOW_BUTTON}</Text>
        ) : (
          <TouchableOpacity
            style={[styles.answer, busy && styles.answerDisabled]}
            disabled={busy}
            onPress={() => onNotNow?.(item)}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            testID={`memory-question-notnow-${id}`}
          >
            <Text style={[styles.answerText, busy && styles.answerTextDisabled]}>{NOT_NOW_BUTTON}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: '#fff' },
  person: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  who: { marginLeft: 12, flex: 1 },
  line: { fontSize: 14, color: '#333', marginTop: 2 },
  message: { fontSize: 14, color: '#1a1a2e', marginTop: 4 },
  failed: { fontSize: 13, color: '#dc2626', marginTop: 8 },
  answers: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  answer: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: '#F2F2F7' },
  answerPrimary: { backgroundColor: PRIMARY_COLOR },
  answerDisabled: { backgroundColor: '#e2e8f0' },
  answerText: { fontSize: 15, fontWeight: '600', color: TEXT_MUTED },
  answerTextPrimary: { color: '#fff' },
  answerTextDisabled: { color: '#94a3b8' },
  notNowLabel: { flex: 1, textAlign: 'center', fontSize: 14, fontWeight: '600', color: TEXT_MUTED },
});
