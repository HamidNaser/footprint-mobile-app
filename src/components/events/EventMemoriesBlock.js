/**
 * EventMemoriesBlock (070 T046) -- "Memories from this day" on the event screen: a count, up to
 * three small pictures, "See all" and "+ Add a memory" (picture a-p-event).
 *
 * The block reads `GET events/{id}/memories` itself and shows only on a successful answer (R19,
 * fail closed): a 404 (not for you, or a guest taken off the list) hides it silently; any other
 * failure hides it and says memories could not be loaded. A draft shows nothing and asks nothing;
 * a cancelled event keeps its memories and "See all" but offers no "+ Add a memory" (FR-014).
 * The two buttons are callbacks; the screens they open belong to the caller.
 */

import React, { memo, useEffect, useRef, useState } from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import { EventsApi } from '../../api';
import { blockPictures, memoryPhotos, EVENT_BLOCK_PICTURES } from '../../data/eventsData';
import {
  MEMORIES_TITLE, MEMORIES_SEE_ALL, MEMORIES_ADD, MEMORIES_NONE_TEXT,
  MEMORIES_LOAD_FAILED_TEXT, memoriesCountText,
} from './eventMemoryWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const PAGE_LIMIT = 20;
// A safety stop, so an event whose memories carry no photos does not page without end.
const MAX_PAGES = 10;

/** The count and the memories needed for three pictures (R7): the newest, page by page, until enough or none left. */
async function loadBlock(eventId) {
  let total = 0;
  let cursor = null;
  const memories = [];
  for (let pages = 0; pages < MAX_PAGES; pages += 1) {
    const data = await EventsApi.getEventMemories(eventId, { limit: PAGE_LIMIT, cursor: cursor || undefined });
    if (pages === 0) total = data.total;
    memories.push(...data.items);
    cursor = data.nextCursor;
    const withPhotos = memories.filter((m) => memoryPhotos(m).length > 0).length;
    if (!cursor || withPhotos >= EVENT_BLOCK_PICTURES) break;
  }
  return { total, pictures: blockPictures(memories) };
}

const EventMemoriesBlock = memo(({ eventId, status, onSeeAll, onAdd, refreshKey = 0 }) => {
  const styles = useStyles();
  const { palette } = useLook();
  // null = not known yet; { total, pictures } = shown; 'failed' = say so; 'hidden' = say nothing.
  const [state, setState] = useState(null);
  const isDraft = status === 'draft';
  // Another event (not a refresh) starts from blank, so one event's count is never shown over another's.
  const shownFor = useRef(eventId);
  if (shownFor.current !== eventId) { shownFor.current = eventId; if (state !== null) setState(null); }

  useEffect(() => {
    if (!eventId || isDraft) return undefined;
    let cancelled = false;
    loadBlock(eventId).then(
      (block) => { if (!cancelled) setState(block); },
      (err) => { if (!cancelled) setState(err?.status === 404 ? 'hidden' : 'failed'); },
    );
    return () => { cancelled = true; };
  }, [eventId, isDraft, refreshKey]);

  if (isDraft || state === null || state === 'hidden') return null;
  if (state === 'failed') {
    return <Text style={styles.failed}>{MEMORIES_LOAD_FAILED_TEXT}</Text>;
  }

  const canAdd = status !== 'cancelled';
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{MEMORIES_TITLE}</Text>
        <Text style={styles.count}>{memoriesCountText(state.total)}</Text>
      </View>
      {state.total === 0 && <Text style={styles.none}>{MEMORIES_NONE_TEXT}</Text>}
      {state.pictures.length > 0 && (
        <View style={styles.pictures}>
          {state.pictures.map((uri, i) => (
            <Image key={`${uri}-${i}`} source={{ uri }} style={styles.picture} />
          ))}
        </View>
      )}
      <View style={styles.buttons}>
        {state.total > 0 && (
          <TouchableOpacity style={[styles.button, styles.secondary]} onPress={onSeeAll} activeOpacity={0.8}>
            <Text style={[styles.buttonText, { color: palette.textSlateSecondary }]}>{MEMORIES_SEE_ALL}</Text>
          </TouchableOpacity>
        )}
        {canAdd && (
          <TouchableOpacity style={[styles.button, styles.primary]} onPress={onAdd} activeOpacity={0.8}>
            <Text style={[styles.buttonText, { color: palette.onPrimary }]}>{MEMORIES_ADD}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
});
EventMemoriesBlock.displayName = 'EventMemoriesBlock';

const useStyles = makeStyles((p) => ({
  card: { backgroundColor: p.card, borderRadius: 16, padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: p.textSlate, marginBottom: 8 },
  count: { fontSize: 12, color: p.textSlateMuted, fontWeight: '600' },
  none: { fontSize: 14, color: p.textSlateSecondary },
  pictures: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  picture: { width: 72, height: 72, borderRadius: 12, backgroundColor: p.fillSlateOnPanel },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 4 },
  button: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12 },
  primary: { backgroundColor: p.primary },
  secondary: { backgroundColor: p.fillSlateOnPanel },
  buttonText: { fontSize: 14, fontWeight: '700' },
  failed: { fontSize: 13, color: p.textSlateSecondary, textAlign: 'center' },
}));

export default EventMemoriesBlock;
