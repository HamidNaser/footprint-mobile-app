/**
 * BoxSuggestionCard (072 T027, US7.3) -- a suggested correction waiting for the adder of a box:
 * who it is from, what the box says now next to what is suggested, the reason, **Accept** and **Decline**.
 *
 * Presentational, the same shape as `MemoryQuestionCard`: `onAccept(item)` / `onDecline(item)` are the
 * caller's; `busy` and `message` (a plain sentence for a failed answer) are the caller's own state.
 */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { ACCEPT_BUTTON, DECLINE_BUTTON, suggestionChangeLines, suggestionLine } from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';

export default function BoxSuggestionCard({ item, onAccept, onDecline, busy = false, message = null }) {
  const styles = useStyles();
  const id = item?.id;
  return (
    <View style={styles.card} testID={`box-suggestion-card-${id}`}>
      <Text style={styles.line} testID={`box-suggestion-line-${id}`}>{suggestionLine(item)}</Text>
      {suggestionChangeLines(item).map((l) => (
        <Text key={l} style={styles.change}>{l}</Text>
      ))}
      {!!item?.reason && <Text style={styles.reason} testID={`box-suggestion-reason-${id}`}>{`\u201C${item.reason}\u201D`}</Text>}
      {!!message && <Text style={styles.failed} testID={`box-suggestion-message-${id}`}>{message}</Text>}
      <View style={styles.answers}>
        <TouchableOpacity
          style={[styles.answer, styles.answerPrimary, busy && styles.answerDisabled]}
          disabled={busy}
          onPress={() => onAccept?.(item)}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          testID={`box-suggestion-accept-${id}`}
        >
          <Text style={[styles.answerText, styles.answerTextPrimary]}>{ACCEPT_BUTTON}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.answer, busy && styles.answerDisabled]}
          disabled={busy}
          onPress={() => onDecline?.(item)}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          testID={`box-suggestion-decline-${id}`}
        >
          <Text style={[styles.answerText, busy && styles.answerTextDisabled]}>{DECLINE_BUTTON}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  card: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: p.card },
  line: { fontSize: 16, fontWeight: '600', color: p.textInk },
  change: { fontSize: 14, color: p.text, marginTop: 4 },
  reason: { fontSize: 14, color: p.textSlateMuted, marginTop: 6 },
  failed: { fontSize: 13, color: p.dangerStrong, marginTop: 8 },
  answers: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  answer: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel },
  answerPrimary: { backgroundColor: p.primary },
  answerDisabled: { backgroundColor: p.fillDisabledSlate },
  answerText: { fontSize: 15, fontWeight: '600', color: p.textSlateMuted },
  answerTextPrimary: { color: p.onPrimary },
  answerTextDisabled: { color: p.textSlateFaint },
}));
