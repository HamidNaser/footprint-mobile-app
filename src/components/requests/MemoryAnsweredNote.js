/**
 * MemoryAnsweredNote (053 T011 fix, US2 5) -- the Home note: "<name> answered your question."
 * with **Open** and a close (contracts/screens.md's "Home note" row). Fed by
 * `useAnsweredMemoryNote`, which already applies the Hub's own "not yet seen" (so this draws
 * only while there is one to show) and owns marking it seen on close.
 *
 * Presentational: `onOpen(item)` and `onClose(item)` are the caller's -- Home supplies the real
 * navigation (`navigation.navigate('Journal', { openMemory: ... })`, `contracts/journal-open.md`)
 * and the hook's own `close`.
 */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OPEN_BUTTON, memoryAnsweredNoteText } from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';


export default function MemoryAnsweredNote({ item, onOpen, onClose }) {
  const styles = useStyles();
  const { palette } = useLook();
  if (!item) return null;
  const id = item.id;

  return (
    <View style={styles.card} testID={`memory-answered-note-${id}`}>
      <Text style={styles.text} testID={`memory-answered-note-text-${id}`}>
        {memoryAnsweredNoteText(item.requestedFrom?.name)}
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity
          onPress={() => onOpen?.(item)}
          accessibilityRole="button"
          testID={`memory-answered-note-open-${id}`}
        >
          <Text style={styles.open}>{OPEN_BUTTON}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onClose?.(item)}
          accessibilityRole="button"
          accessibilityLabel="Close"
          testID={`memory-answered-note-close-${id}`}
        >
          <Ionicons name="close" size={18} color={palette.textSlateMuted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: p.card,
  },
  text: { flex: 1, fontSize: 14, color: p.textInk, marginRight: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  open: { fontSize: 14, fontWeight: '700', color: p.primaryText },
}));
