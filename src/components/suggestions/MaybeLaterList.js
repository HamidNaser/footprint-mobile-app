/**
 * MaybeLaterList -- the people the viewer said "Not now" to (037 FR-018).
 *
 * Presentational: `SuggestionsView` owns the list, its loading and its answers. Each card offers
 * Yes and No only. A list that could not be read is said as a failure with Try again (the view
 * passes `failure`), never as an empty list.
 */

import React from 'react';
import { Text, StyleSheet } from 'react-native';
import SuggestionCard from './SuggestionCard';
import { MAYBE_LATER_EMPTY_TEXT, MAYBE_LATER_INTRO_TEXT } from './suggestionsWording';
import { makeStyles } from '../../theme/makeStyles';

export default function MaybeLaterList({ suggestions, onYes, onNo }) {
  const styles = useStyles();
  return (
    <>
      <Text style={styles.intro}>{MAYBE_LATER_INTRO_TEXT}</Text>
      {suggestions.length === 0 ? (
        <Text style={styles.empty} testID="maybe-later-empty">{MAYBE_LATER_EMPTY_TEXT}</Text>
      ) : (
        suggestions.map((s) => (
          <SuggestionCard key={s.userId} suggestion={s} onYes={onYes} onNo={onNo} />
        ))
      )}
    </>
  );
}

const useStyles = makeStyles((p) => ({
  intro: { fontSize: 14, color: p.textSlateMuted, marginBottom: 12 },
  empty: { fontSize: 15, color: p.textSlateMuted, textAlign: 'center', paddingVertical: 24 },
}));
