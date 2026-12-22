/**
 * EventMemoriesScreen (070 T052) -- "Memories from this day": every memory kept with an event that
 * the viewer may see (pictures a-p-all, a-p-added).
 *
 * Route params: { eventId, event, highlightEntryId? }.
 *
 * Each memory is drawn by `JournalEntryCard`, which gives the usual like, comment and share and, on
 * the author's own, the pencil into the edit page (Add words, Change date & time, Delete), wired the
 * way the other screens that reuse the card wire it. Under the author's own memory a small line says
 * who sees it through the event (`eventAudience`), shown to the author only. Pages by `nextCursor`,
 * newest first; a memory just added (`highlightEntryId`) is shown on top, marked. "+ Add a memory" is
 * at the bottom unless the event is cancelled (or a draft). The list is read again when the screen
 * comes back into focus, so a memory deleted or taken off elsewhere leaves the list and the count.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { JournalEntryCard } from '../components/journal/JournalEntryCard';
import { EntryGalleryModal, FullScreenMediaViewer } from '../components/journal';
import { openMemoryToWrite } from '../services/openMemoryToWrite';
import { useOpenMemoryEdit } from '../hooks/useOpenMemoryEdit';
import { useViewableKeys } from '../hooks/mediaVisibility';
import { useAuth } from '../context/AuthContext';
import { EventsApi } from '../api';
import {
  MEMORIES_PAGE_TITLE, MEMORIES_ADD, MEMORIES_NONE_TEXT, MEMORIES_LOAD_FAILED_TEXT,
  MEMORIES_PAGE_LOAD_MORE_FAILED_TEXT, EVENT_AUDIENCE_LINES, memoriesCountText,
  MEMORY_TAKE_OFF, MEMORY_TAKE_OFF_FAILED_TITLE, MEMORY_TAKE_OFF_FAILED_TEXT,
} from '../components/events/eventMemoryWording';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

const PAGE_LIMIT = 20;

const keyExtractor = (item) => item.serverId || item.localId;

const userFor = (entry) => ({
  name: entry?.author?.name || 'Unknown',
  avatarUrl: entry?.author?.avatarUrl || null,
});

export default function EventMemoriesScreen() {
  const { palette } = useLook();
  const styles = useStyles();
  const navigation = useNavigation();
  const route = useRoute();
  const { user } = useAuth();
  const { eventId, event, highlightEntryId } = route.params || {};
  const meId = user?.id ?? null;

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [cursor, setCursor] = useState(null);
  // 'loading' | 'ready' | 'failed' | 'hidden' (a 404: not for you, shown as nothing)
  const [state, setState] = useState('loading');
  const [moreFailed, setMoreFailed] = useState(false);
  const loadingMore = useRef(false);
  const cursorRef = useRef(null);

  const [galleryEntry, setGalleryEntry] = useState(null);
  const [viewer, setViewer] = useState({ media: [], type: 'photo', index: 0, visible: false });

  const openLocalEdit = useOpenMemoryEdit(navigation, meId);
  // A memory made online here, written on the web or not yet synced has no local row, and the edit
  // page edits local rows: store it on the phone first, the way the story backlog does.
  const openEdit = useCallback(async (entry) => {
    let stored;
    try {
      stored = await openMemoryToWrite(entry?.serverId);
    } catch (error) {
      console.warn('[EventMemoriesScreen] could not store the memory to edit', error?.message);
      Alert.alert('Could not open that edit', 'The memory could not be loaded to this phone, so nothing has been opened. Please try again.');
      return;
    }
    await openLocalEdit(stored);
  }, [openLocalEdit]);
  const { onViewableItemsChanged, viewabilityConfig, isViewable } = useViewableKeys(keyExtractor);

  const loadFirst = useCallback(async () => {
    try {
      const data = await EventsApi.getEventMemories(eventId, { limit: PAGE_LIMIT });
      setItems(data.items || []);
      setTotal(data.total || 0);
      cursorRef.current = data.nextCursor || null;
      setCursor(data.nextCursor || null);
      setMoreFailed(false);
      setState('ready');
    } catch (error) {
      setItems([]);
      setState(error?.status === 404 ? 'hidden' : 'failed');
    }
  }, [eventId]);

  useEffect(() => { loadFirst(); }, [loadFirst]);

  // Read again after coming back (not on the very first focus): an add, a delete or a take-off
  // elsewhere changes both the list and the count.
  useEffect(() => {
    let blurred = false;
    const offBlur = navigation.addListener?.('blur', () => { blurred = true; });
    const offFocus = navigation.addListener?.('focus', () => {
      if (!blurred) return;
      blurred = false;
      loadFirst();
    });
    return () => { offBlur?.(); offFocus?.(); };
  }, [navigation, loadFirst]);

  const loadMore = useCallback(async () => {
    if (!cursorRef.current || loadingMore.current || state !== 'ready') return;
    loadingMore.current = true;
    try {
      const data = await EventsApi.getEventMemories(eventId, { limit: PAGE_LIMIT, cursor: cursorRef.current });
      setItems((prev) => {
        const seen = new Set(prev.map(keyExtractor));
        return [...prev, ...(data.items || []).filter((m) => !seen.has(keyExtractor(m)))];
      });
      cursorRef.current = data.nextCursor || null;
      setCursor(data.nextCursor || null);
      setMoreFailed(false);
    } catch (error) {
      setMoreFailed(true);
    } finally {
      loadingMore.current = false;
    }
  }, [eventId, state]);

  // The memory just added is shown on top.
  const shown = useMemo(() => {
    if (!highlightEntryId) return items;
    const mine = items.find((m) => keyExtractor(m) === highlightEntryId);
    return mine ? [mine, ...items.filter((m) => m !== mine)] : items;
  }, [items, highlightEntryId]);

  // FR-013: the author's own memories only. The memory leaves this event alone; it stays in the
  // author's journal. No confirmation: it can be put back with "Add to this event".
  const takeOff = useCallback(async (entry) => {
    try {
      await EventsApi.takeOffEventMemory(eventId, entry.serverId);
    } catch (error) {
      console.warn('[EventMemoriesScreen] take off failed', error?.status, error?.message);
      Alert.alert(MEMORY_TAKE_OFF_FAILED_TITLE, MEMORY_TAKE_OFF_FAILED_TEXT);
      return;
    }
    setItems((prev) => prev.filter((m) => keyExtractor(m) !== keyExtractor(entry)));
    setTotal((t) => Math.max(0, t - 1));
  }, [eventId]);
  const takeOffAction = useMemo(() => ({ label: MEMORY_TAKE_OFF, onPress: takeOff, icon: 'remove-circle-outline' }), [takeOff]);

  const canAdd = state === 'ready' && event?.status !== 'cancelled' && event?.status !== 'draft';

  const openGallery = useCallback((entry) => setGalleryEntry(entry), []);
  const openPhotos = useCallback((media, index) => setViewer({ media, type: 'photo', index, visible: true }), []);
  const openVideos = useCallback((media, index) => setViewer({ media, type: 'video', index, visible: true }), []);

  const renderItem = useCallback(({ item }) => {
    const id = keyExtractor(item);
    // The Hub may not send isMine: the author id against the signed-in user decides too.
    const mine = item.isMine === true || (!!meId && (item.userId === meId || item.authorId === meId));
    const audienceLine = mine && EVENT_AUDIENCE_LINES[item.eventAudience];
    const highlighted = id === highlightEntryId;
    return (
      <View
        style={[styles.row, highlighted && styles.highlighted]}
        testID={highlighted ? `event-memory-highlight-${id}` : undefined}
      >
        <JournalEntryCard
          entry={item}
          user={userFor(item)}
          currentUserId={meId}
          onGalleryPress={openGallery}
          onPhotoPress={openPhotos}
          onVideoPress={openVideos}
          isVisible={isViewable(id)}
          onEdit={openEdit}
          extraAction={mine ? takeOffAction : undefined}
          primaryColor={palette.primary}
        />
        {!!audienceLine && (
          <Text style={styles.audience} testID={`event-memory-audience-${id}`}>{audienceLine}</Text>
        )}
      </View>
    );
  }, [highlightEntryId, meId, openGallery, openPhotos, openVideos, isViewable, openEdit, takeOffAction, palette, styles]);

  const goAdd = useCallback(
    () => navigation.navigate('AddEventMemory', { eventId, event }),
    [navigation, eventId, event],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerButton} testID="event-memories-back">
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{MEMORIES_PAGE_TITLE}</Text>
          {!!event?.title && <Text style={styles.eventName} numberOfLines={1}>{event.title}</Text>}
        </View>
        <View style={styles.headerButton} />
      </View>

      {state === 'loading' && <ActivityIndicator style={styles.loader} color={palette.primary} />}
      {state === 'failed' && <Text style={styles.note}>{MEMORIES_LOAD_FAILED_TEXT}</Text>}
      {state === 'ready' && items.length === 0 && <Text style={styles.note}>{MEMORIES_NONE_TEXT}</Text>}
      {state === 'ready' && items.length > 0 && (
        <FlatList
          data={shown}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          extraData={[highlightEntryId, isViewable]}
          ListHeaderComponent={<Text style={styles.count}>{memoriesCountText(total)}</Text>}
          ListFooterComponent={moreFailed ? <Text style={styles.note}>{MEMORIES_PAGE_LOAD_MORE_FAILED_TEXT}</Text> : null}
          style={styles.list}
        />
      )}

      {canAdd && (
        <View style={styles.footer}>
          <TouchableOpacity style={styles.addButton} onPress={goAdd} activeOpacity={0.8} testID="event-memories-add">
            <Text style={[styles.addText, { color: palette.onPrimary }]}>{MEMORIES_ADD}</Text>
          </TouchableOpacity>
        </View>
      )}

      <EntryGalleryModal
        visible={!!galleryEntry}
        entry={galleryEntry}
        onClose={() => setGalleryEntry(null)}
        onPhotoPress={openPhotos}
        onVideoPress={openVideos}
        primaryColor={palette.primary}
      />
      <FullScreenMediaViewer
        visible={viewer.visible}
        media={viewer.media}
        initialIndex={viewer.index}
        mediaType={viewer.type}
        onClose={() => setViewer((v) => ({ ...v, visible: false, media: [] }))}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.surface },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16,
    paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.lineGrey,
  },
  headerButton: { width: 32, padding: 4 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.text, textAlign: 'center' },
  eventName: { fontSize: 13, color: p.textSecondary, marginTop: 2 },
  list: { flex: 1 },
  row: { marginBottom: 8 },
  highlighted: { borderWidth: 2, borderColor: p.primary, borderRadius: 16 },
  audience: { fontSize: 12, color: p.textSecondary, paddingHorizontal: 16, paddingBottom: 8 },
  count: { fontSize: 12, color: p.textSecondary, paddingHorizontal: 16, paddingVertical: 8 },
  note: { fontSize: 14, color: p.textSecondary, textAlign: 'center', padding: 16 },
  loader: { marginTop: 24 },
  footer: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.lineGrey, backgroundColor: p.surface },
  addButton: { alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 12, backgroundColor: p.primary },
  addText: { fontSize: 15, fontWeight: '700' },
}));
