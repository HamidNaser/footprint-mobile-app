/**
 * SuggestionCard -- one person who may be family or a friend (037 FR-011, FR-012, FR-016).
 *
 * The person (picture or initials, name), who they may be -- always a possibility, from
 * `suggestionsWording.js` -- up to three reasons in the order the server sent them (strongest
 * first), and the answers on the card itself: Yes · Not now · No on the main list, Yes · No in
 * Maybe later (`onNotNow` omitted). A `familyReasoning` reason has no server text; its sentence is
 * built from `relationship` + `via`. A reason with no text is left out; an empty `reasons` is fine.
 *
 * `colours` (086 T021, FR-041; optional): the New frame's panel set (`useFrameColours().panel`).
 * Given: a 1px `line` edge over the `card` gradient, words in `text`, the answers as pills (12px,
 * 1px line, card fill, 16px corners) and **Yes** `strong` with white. Absent: today's look.
 */

import React, { memo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Avatar from '../Avatar';
import {
  SUGGESTION_NO_TEXT,
  SUGGESTION_NOT_NOW_TEXT,
  SUGGESTION_YES_TEXT,
  cardKindLine,
  familyReasoningText,
} from './suggestionsWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { ColourFill, colouredStyles } from '../requests/RequestCard';

const MAX_REASONS = 3;

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** The lines a card shows for its reasons: at most three, in the server's order. */
export function reasonLines(suggestion) {
  const reasons = Array.isArray(suggestion?.reasons) ? suggestion.reasons : [];
  return reasons
    .map((reason) => {
      if (reason?.clue === 'familyReasoning') {
        return capitalise(familyReasoningText(suggestion.relationship, suggestion.via));
      }
      return typeof reason?.text === 'string' ? reason.text.trim() : '';
    })
    .filter(Boolean)
    .slice(0, MAX_REASONS);
}

const Answer = ({ label, onPress, primary, testID, colours, look }) => {
  const styles = useStyles();
  return (
  <TouchableOpacity
    style={look ? [styles.answer, look.pill, primary && look.strong] : [styles.answer, primary && styles.answerPrimary]}
    onPress={onPress}
    accessibilityRole="button"
    testID={testID}
  >
    <ColourFill colours={colours} radius={look?.pillRadius} hidden={primary} />
    <Text style={[styles.answerText, primary && styles.answerTextPrimary, look?.pillText, primary && look?.strongText]}>{label}</Text>
  </TouchableOpacity>
);
};

const SuggestionCard = memo(({ suggestion, onYes, onNotNow, onNo, colours }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const nl = colouredStyles(colours, palette.onPrimary);
  const answerColours = { colours, look: nl };
  const id = suggestion?.userId;
  const kindLine = cardKindLine(suggestion?.kind, suggestion?.relationship);
  return (
    <View style={[styles.card, nl?.card]} testID={`suggestion-card-${id}`}>
      <ColourFill colours={colours} radius={nl?.cardRadius} />
      <View style={styles.person}>
        <Avatar src={suggestion?.avatarUrl} name={suggestion?.displayName} size={44} />
        <View style={styles.who}>
          <Text style={[styles.name, nl?.text]}>{suggestion?.displayName}</Text>
          <Text style={[styles.kind, nl?.quiet]}>{kindLine}</Text>
        </View>
      </View>
      {reasonLines(suggestion).map((line, i) => (
        // eslint-disable-next-line react/no-array-index-key
        <Text key={i} style={[styles.reason, nl?.quiet]}>{line}</Text>
      ))}
      <View style={styles.answers}>
        <Answer {...answerColours} label={SUGGESTION_YES_TEXT} primary onPress={() => onYes?.(suggestion)} testID={`suggestion-yes-${id}`} />
        {onNotNow && (
          <Answer {...answerColours} label={SUGGESTION_NOT_NOW_TEXT} onPress={() => onNotNow(suggestion)} testID={`suggestion-not-now-${id}`} />
        )}
        <Answer {...answerColours} label={SUGGESTION_NO_TEXT} onPress={() => onNo?.(suggestion)} testID={`suggestion-no-${id}`} />
      </View>
    </View>
  );
});

SuggestionCard.displayName = 'SuggestionCard';

const useStyles = makeStyles((p) => ({
  card: {
    marginBottom: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: p.surface,
  },
  person: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  who: { marginLeft: 12, flex: 1 },
  name: { fontSize: 16, fontWeight: '600', color: p.textInk },
  kind: { fontSize: 14, color: p.primaryText, marginTop: 2 },
  reason: { fontSize: 14, color: p.text, marginTop: 4 },
  answers: { flexDirection: 'row', gap: 8, marginTop: 12 },
  answer: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: p.background,
  },
  answerPrimary: { backgroundColor: p.primary },
  answerText: { fontSize: 15, fontWeight: '600', color: p.textSlateMuted },
  answerTextPrimary: { color: p.onPrimary },
}));

export default SuggestionCard;
