import React, { useCallback, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import DerivativeImage from '../components/media/DerivativeImage';
import { getStoryBacklog, skipStory, unskipStory } from '../api/StoryBacklogApi';
import { openMemoryToWrite } from '../services/openMemoryToWrite';
import { storyBacklogSession, writeParams } from '../services/storyBacklogSession';
import { formatPeriodDate } from '../utils/periodDate';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';


const UNKNOWN_PLACE = 'Unknown place';
const LOAD_FAILED = 'Couldn’t load your list.';
const REFRESH_FAILED = 'Couldn’t refresh the list. What you see may be out of date.';
const OPEN_FAILED = 'Couldn’t open that memory. Try again.';
const SKIP_FAILED = 'Couldn’t skip that memory. It is still in your list.';
const PUT_BACK_FAILED = 'Couldn’t put that memory back. It is still under Skipped.';

/** The list as it is once `memory` is skipped (or put back), counts included. */
function moveLocally(backlog, memory, toSkipped) {
  if (!backlog) return backlog;
  const without = (list) => list.filter((m) => m.entryId !== memory.entryId);
  if (toSkipped) {
    const places = backlog.places
      .map((p) => ({ ...p, memories: without(p.memories) }))
      .filter((p) => p.memories.length > 0);
    return { ...backlog, places, count: Math.max(0, backlog.count - 1),
      skipped: [...without(backlog.skipped ?? []), memory], skippedCount: (backlog.skippedCount ?? 0) + 1 };
  }
  const key = memory.placeName ?? null;
  const places = backlog.places.map((p) => ({ ...p }));
  const home = places.find((p) => (p.placeName ?? null) === key);
  if (home) home.memories = [...home.memories, memory];
  else places.push({ placeId: null, placeName: key, memories: [memory] });
  return { ...backlog, places, count: backlog.count + 1,
    skipped: without(backlog.skipped ?? []), skippedCount: Math.max(0, (backlog.skippedCount ?? 0) - 1) };
}

const photosLabel = (count) => {
  const n = Number(count) || 0;
  return `${n} ${n === 1 ? 'photo' : 'photos'}`;
};

/**
 * "Memories still to write" (046, FR-002 to FR-005, FR-016): imported memories waiting for
 * words, by place, each with Skip; the skipped ones below with Put back.
 *
 * The list is always what the server last said. A failure to load is an error with Try again,
 * never "nothing left" (US2 scenario 7). Every successful read also (re)starts the writing
 * session, so Next on the writing page works from the list the person is looking at.
 */
export default function StoryBacklogScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [backlog, setBacklog] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const read = useCallback(async () => {
    const result = await getStoryBacklog();
    storyBacklogSession.start(result);
    return result;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const result = await read();
      if (!mountedRef.current) return;
      setBacklog(result);
    } catch (error) {
      console.warn('[StoryBacklogScreen] could not load the list', error);
      if (mountedRef.current) setLoadError(true);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [read]);

  // Re-reads on every focus, so coming back from writing shows the list as it is now (FR-002).
  useFocusEffect(
    useCallback(() => {
      mountedRef.current = true;
      setNotice(null);
      load();
      return () => { mountedRef.current = false; };
    }, [load]),
  );

  /** Skip or Put back: the server first; the list is then re-read so every count agrees. */
  const change = useCallback(async (memory, action, failure) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(memory.entryId);
    setNotice(null);
    try {
      try {
        await action(memory.entryId);
      } catch (error) {
        console.warn('[StoryBacklogScreen] the change was not saved', error);
        if (mountedRef.current) setNotice(failure);
        return;
      }
      // The server accepted it: show that at once, so a failed re-read cannot leave the
      // list claiming the memory is where it was.
      if (mountedRef.current) setBacklog((current) => moveLocally(current, memory, action === skipStory));
      try {
        const result = await read();
        if (mountedRef.current) setBacklog(result);
      } catch (error) {
        console.warn('[StoryBacklogScreen] could not re-read the list', error);
        if (mountedRef.current) setNotice(REFRESH_FAILED);
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusyId(null);
    }
  }, [read]);

  const skip = useCallback((m) => change(m, skipStory, SKIP_FAILED), [change]);
  const putBack = useCallback((m) => change(m, unskipStory, PUT_BACK_FAILED), [change]);

  const write = useCallback(async (memory) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(memory.entryId);
    setNotice(null);
    try {
      const entry = await openMemoryToWrite(memory.entryId);
      navigation.navigate('Capture', writeParams(entry, memory));
    } catch (error) {
      console.warn('[StoryBacklogScreen] could not open the memory', error);
      if (mountedRef.current) setNotice(OPEN_FAILED);
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusyId(null);
    }
  }, [navigation]);

  const dateOf = (m) => formatPeriodDate(m.date, m.datePrecision);

  const renderRow = (m, skipped) => {
    const date = dateOf(m);
    const busy = busyId === m.entryId;
    return (
      <View style={styles.row} key={m.entryId}>
        <TouchableOpacity
          style={styles.rowMain}
          onPress={() => write(m)}
          disabled={busyId !== null}
          accessibilityRole="button"
          accessibilityLabel={`Write ${date}`}
        >
          <DerivativeImage media={m} style={styles.thumb} />
          <View style={styles.rowText}>
            <Text style={styles.date}>{date}</Text>
            <Text style={styles.photos}>{photosLabel(m.photoCount)}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.action}
          onPress={() => (skipped ? putBack(m) : skip(m))}
          disabled={busyId !== null}
          accessibilityRole="button"
          accessibilityLabel={`${skipped ? 'Put back' : 'Skip'} ${date}`}
        >
          {busy ? (
            <ActivityIndicator size="small" color={palette.storyPrimary} />
          ) : (
            <Text style={styles.actionText}>{skipped ? 'Put back' : 'Skip'}</Text>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  const places = backlog?.places ?? [];
  const skipped = backlog?.skipped ?? [];
  const nothingImported = backlog && !backlog.latestImportId && backlog.count === 0 && skipped.length === 0;
  const nothingLeft = backlog && !nothingImported && places.length === 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Memories still to write</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {notice && <Text style={styles.error}>{notice}</Text>}

        {loading && !backlog && <ActivityIndicator color={palette.storyPrimary} style={styles.spinner} />}

        {loadError && (
          <View>
            <Text style={styles.error}>{LOAD_FAILED}</Text>
            <TouchableOpacity style={styles.retry} onPress={load} accessibilityRole="button">
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loadError && nothingImported && (
          <Text style={styles.empty}>You haven’t imported any photos yet.</Text>
        )}

        {!loadError && nothingLeft && (
          <Text style={styles.empty}>Nothing left to write.</Text>
        )}

        {!loadError && places.map((place, index) => (
          <View key={place.placeId ?? `unknown-${index}`}>
            <Text style={styles.placeTitle}>
              {`${place.placeName || UNKNOWN_PLACE} (${place.memories.length})`}
            </Text>
            {place.memories.map((m) => renderRow(m, false))}
          </View>
        ))}

        {!loadError && skipped.length > 0 && (
          <View>
            <Text style={styles.placeTitle}>{`Skipped (${skipped.length})`}</Text>
            {skipped.map((m) => renderRow(m, true))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.storyTint },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '600', color: p.textLabel },
  body: { padding: 16, paddingBottom: 40 },
  spinner: { marginTop: 24 },
  placeTitle: { fontSize: 17, fontWeight: '700', color: p.textLabel, marginTop: 12, marginBottom: 8 },
  row: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface,
    borderRadius: 12, padding: 10, marginBottom: 8,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: p.fillStory },
  rowText: { marginLeft: 12, flex: 1 },
  date: { fontSize: 15, color: p.textLabel },
  photos: { fontSize: 13, color: p.textLabelTertiary, marginTop: 2 },
  action: {
    borderWidth: 1, borderColor: p.storyPrimary, borderRadius: 18,
    paddingVertical: 8, paddingHorizontal: 18, minWidth: 64, alignItems: 'center',
  },
  actionText: { color: p.storyPrimary, fontSize: 14 },
  empty: { fontSize: 15, color: p.textLabel, backgroundColor: p.surface, borderRadius: 12, padding: 16 },
  error: {
    fontSize: 14, color: p.dangerMaterial, backgroundColor: p.dangerTintSoft,
    borderRadius: 12, padding: 12, marginBottom: 12,
  },
  retry: {
    alignSelf: 'flex-start', backgroundColor: p.storyPrimary, borderRadius: 20,
    paddingVertical: 10, paddingHorizontal: 20,
  },
  retryText: { color: p.onPrimary, fontSize: 15, fontWeight: '600' },
}));
