/**
 * StoryCard (046 T014, FR-005) -- the Home card for imported memories that still need words:
 * how many, the next one's place and date, and Write it · See all · Later · Don't show again.
 *
 * Optional on Home, so it never shows an error: no card while loading, when the load fails, or
 * when nothing is left. Re-reads on every focus, so the count agrees with the list (FR-002).
 *
 *   - Later keeps the import it was tapped for; the card stays away while the server's
 *     `latestImportId` is still that one, and returns when an import changes it.
 *   - Don't show again is a permanent flag on this phone, never cleared by an import. The list
 *     is still reached from Settings ("Memories still to write").
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';

import { getStoryBacklog } from '../../api/StoryBacklogApi';
import { openMemoryToWrite } from '../../services/openMemoryToWrite';
import { storyBacklogSession, writeParams } from '../../services/storyBacklogSession';
import { formatPeriodDate } from '../../utils/periodDate';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

export const STORY_CARD_LATER_KEY = '@footprint/story_card_later_import';
export const STORY_CARD_NEVER_KEY = '@footprint/story_card_never';

const OPEN_FAILED = 'Couldn’t open that memory. Try again.';

export default function StoryCard({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [backlog, setBacklog] = useState(null);
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState(null);
  const mountedRef = useRef(true);
  const openingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    try {
      const never = await AsyncStorage.getItem(STORY_CARD_NEVER_KEY);
      if (never) {
        if (mountedRef.current) setBacklog(null);
        return;
      }
      const result = await getStoryBacklog();
      storyBacklogSession.start(result);
      const later = await AsyncStorage.getItem(STORY_CARD_LATER_KEY);
      const hidden = later != null && later === (result.latestImportId ?? null);
      if (mountedRef.current) {
        setBacklog(!hidden && result.count > 0 && result.next ? result : null);
      }
    } catch (error) {
      // Optional on Home: no error card.
      console.warn('[StoryCard] could not load the card', error);
      if (mountedRef.current) setBacklog(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setNotice(null);
      load();
    }, [load]),
  );

  const later = useCallback(async () => {
    const importId = backlog?.latestImportId;
    setBacklog(null);
    if (importId == null) return;
    try { await AsyncStorage.setItem(STORY_CARD_LATER_KEY, importId); }
    catch (error) { console.warn('[StoryCard] could not remember Later', error); }
  }, [backlog]);

  const never = useCallback(async () => {
    setBacklog(null);
    try { await AsyncStorage.setItem(STORY_CARD_NEVER_KEY, 'true'); }
    catch (error) { console.warn('[StoryCard] could not remember Don’t show again', error); }
  }, []);

  const write = useCallback(async () => {
    const memory = backlog?.next;
    if (!memory || openingRef.current) return;
    openingRef.current = true;
    setOpening(true);
    setNotice(null);
    try {
      const entry = await openMemoryToWrite(memory.entryId);
      navigation.navigate('Capture', writeParams(entry, memory));
    } catch (error) {
      console.warn('[StoryCard] could not open the memory', error);
      if (mountedRef.current) setNotice(OPEN_FAILED);
    } finally {
      openingRef.current = false;
      if (mountedRef.current) setOpening(false);
    }
  }, [backlog, navigation]);

  if (!backlog) return null;

  const { count, next } = backlog;
  const headline = `${count} ${count === 1 ? 'memory has' : 'memories have'} no story yet`;
  const nextLine = `Next: ${next.placeName || 'Unknown place'} · ${formatPeriodDate(next.date, next.datePrecision)}`;

  return (
    <View style={styles.card} testID="home-story-card">
      <Text style={styles.headline}>{headline}</Text>
      <Text style={styles.next}>{nextLine}</Text>
      {notice && <Text style={styles.error}>{notice}</Text>}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primary}
          onPress={write}
          disabled={opening}
          accessibilityRole="button"
          accessibilityLabel="Write it"
        >
          {opening
            ? <ActivityIndicator size="small" color={palette.onPrimary} />
            : <Text style={styles.primaryText}>Write it</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('StoryBacklog')}
          accessibilityRole="button"
          accessibilityLabel="See all"
        >
          <Text style={styles.link}>See all</Text>
        </TouchableOpacity>
        <View style={styles.spacer} />
        <TouchableOpacity onPress={later} accessibilityRole="button" accessibilityLabel="Later">
          <Text style={styles.link}>Later</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        style={styles.never}
        onPress={never}
        accessibilityRole="button"
        accessibilityLabel="Don't show again"
      >
        <Text style={styles.link}>Don’t show again</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  card: {
    backgroundColor: p.card, borderRadius: 12, padding: 14,
    marginHorizontal: 16, marginVertical: 8,
  },
  headline: { fontSize: 16, fontWeight: '700', color: p.textLabel },
  next: { fontSize: 14, color: p.textLabelTertiary, marginTop: 4 },
  error: {
    fontSize: 14, color: p.dangerMaterial, backgroundColor: p.dangerTintSoft,
    borderRadius: 12, padding: 10, marginTop: 8,
  },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 16 },
  primary: {
    backgroundColor: p.storyPrimary, borderRadius: 20, minWidth: 88,
    paddingVertical: 10, paddingHorizontal: 20, alignItems: 'center',
  },
  primaryText: { color: p.onPrimary, fontSize: 15, fontWeight: '600' },
  link: { fontSize: 14, color: p.textLabelTertiary, textDecorationLine: 'underline' },
  spacer: { flex: 1 },
  never: { alignSelf: 'flex-end', marginTop: 10 },
}));
