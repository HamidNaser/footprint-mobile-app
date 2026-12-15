/**
 * ConfirmedNote (039 T023, FR-026b) -- "Karim confirmed. Karim is now your parent." with Dismiss.
 * `note` is a `confirmedNotes[]` entry of the summary; its `relationship` is the reader's own word
 * for the confirmer (Ruling W-1): an enum name or a custom word as typed (E-1). A friend has no word.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { DISMISS_NOTE_LABEL, confirmedNote, confirmedNoWordNote, wordText } from './requestsWording';

export default function ConfirmedNote({ note, onDismiss }) {
  // `relationship` is an enum name or the custom word as typed (ruling E-1); a family note without one assumes none.
  const family = note?.kind === 'family';
  const word = family ? wordText(note.relationship) : '';
  const line = family && !word ? confirmedNoWordNote(note?.name) : confirmedNote(note?.name, word || null);
  return (
    <View style={styles.note} testID={`confirmed-note-${note?.linkId}`}>
      <Text style={styles.text}>{line}</Text>
      <TouchableOpacity
        onPress={() => onDismiss?.(note)}
        accessibilityRole="button"
        accessibilityLabel={DISMISS_NOTE_LABEL}
        testID={`confirmed-note-dismiss-${note?.linkId}`}
      >
        <Text style={styles.dismiss}>{DISMISS_NOTE_LABEL}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    marginBottom: 12, padding: 14, borderRadius: 16, backgroundColor: '#ecfdf5',
  },
  text: { flex: 1, fontSize: 14, color: '#14532d' },
  dismiss: { fontSize: 14, fontWeight: '600', color: '#4361ee' },
});
