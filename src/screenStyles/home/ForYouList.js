/**
 * 086 T009: the New Home's For You list (FR-005 to FR-008, FR-014, FR-033, FR-034, FR-036;
 * research R4, R5).
 *
 * Top to bottom: today's 50-people note (`peopleNote`), "Couldn't load events" with Try again
 * when the events failed (the memories stay), then one `ViewportFlatList` of `buildListRows`:
 * "Coming up", the memories newest first, past events after their own day. No date bar,
 * calendar, day swipe, chips, faces or story card.
 *
 * ## Each memory
 *
 * 110 T004 (110 FR-001 to FR-012, research R1): the Journal's premium card -- `JournalEntryCard`
 * with `journalLook = { colours, kindColours: colours.kinds }` from `useFrameColours()`, built
 * exactly as `NewJournalScreen`/`NewJournalPreview` build it, no `newLook` and no frame `Card`
 * around it (the premium card draws its own surface, line, 14 corners and 12 below it). The
 * Home props still reach it: `onEdit` = `useOpenMemoryEdit`, `relationLabel`, `isVisible` from
 * `useViewableKeys`, `onRequestScrollTo`, `onHeart` / `onComment` / `onCommentDeleted` from
 * `useMemoryEngagement` on the timeline's `update` (acting on the memory's `serverId`), its
 * `likeSummary` (which feeds the Journal's one-row footer), and `timeText`. 110 T005 (FR-004,
 * R4): `onChangeAudience` from the screen, so an own memory's header shows the sharing chip
 * (the card draws it for the reader's own memories only). Past events are
 * today's `HomeEventLine` in the frame's `Card`. The list sits 12 from each side.
 *
 * - **Unfinished edit (R5)**: the edit draft slot is read on every focus, as `JournalScreen`
 *   does. Its `entryLocalId` is the phone's own row id, while Home's memories carry the
 *   server's id (`adaptEntry`), so the row is looked up to learn its `serverId`; the card with
 *   that `serverId` (or that local id) shows the line, which opens the edit through
 *   `useOpenMemoryEdit`. A failed read changes nothing.
 * - **Photos and videos (R4)**: a tapped photo or video opens `FullScreenMediaViewer` at its
 *   place (`isOwn` for a video on the reader's own memory); the gallery button opens it at the
 *   memory's first photo, or its first video when it has no photo.
 *
 * ## Loading and errors
 *
 * First load: a large spinner and no rows. A failed first load: "Couldn't load memories" with
 * Try again (`timeline.retry`), never an empty list. Older history: `onEndReached` asks
 * `timeline.loadOlder` once at a time; a small spinner under the list while it loads; a failure
 * keeps what is shown with "Couldn't load older memories" and Try again.
 *
 * ## Props
 *
 * `timeline` -- `useHomeTimeline(...)`'s result. `events` -- the Home events
 * (`useHomeEvents().events`). `eventsFailed`, `onRetryEvents`. `peopleNote` -- the 50-people
 * note's words, or nothing. `relationOf(userId)` -- 'Me' | 'Family' | 'Friend'. `navigation`.
 * `emptyText` -- the line for a ready list with nothing in it. `today` -- "YYYY-MM-DD" (tests;
 * defaults to the phone's civil day). `onChangeAudience(entry)` -- the sharing chip's tap
 * (110 T005), handed to every card.
 *
 * Colours: `useFrameColours().panel`, inline; every Text sets its colour.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../../context/AuthContext';
import { JournalEntryCard, isOwnMemory } from '../../components/journal/JournalEntryCard';
import { FullScreenMediaViewer } from '../../components/journal/FullScreenMediaViewer';
import HomeEventLine from '../../components/home/HomeEventLine';
import { ViewportFlatList } from '../../components/media/ViewportLists';
import { useViewableKeys } from '../../hooks/mediaVisibility';
import { usePinnedHeadingScroll } from '../../hooks/usePinnedHeadingScroll';
import { useOpenMemoryEdit } from '../../hooks/useOpenMemoryEdit';
import CaptureDraftStore, { DraftSlot } from '../../services/CaptureDraftStore';
import { DatabaseService } from '../../services/DatabaseService';
import { todayKey } from '../../utils/journalDate';
import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { ComingUp } from './ComingUp';
import { buildListRows } from './listRows';
import { memoryTimeText } from './timelineWindows';
import { useMemoryEngagement } from './useMemoryEngagement';
import {
  HOME_EVENTS_ERROR,
  HOME_MEMORIES_ERROR,
  HOME_OLDER_ERROR,
  HOME_TRY_AGAIN,
} from './wording';

const NO_ROWS = [];

const layout = {
  // 110 T004 (FR-002): side margin 12; the premium card draws its own 12 below it, and an event
  // row keeps the same 12.
  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 20, flexGrow: 1 },
  eventCard: { marginBottom: 12, overflow: 'hidden' },
  note: { fontSize: 12, opacity: 0.75, paddingHorizontal: 14, paddingVertical: 6 },
  line: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14,
  },
  lineText: { fontSize: 12 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  retryText: { fontSize: 12, fontWeight: '600' },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  failure: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 10 },
  failureText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  button: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 18, borderRadius: 19, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { fontSize: 12.5, fontWeight: '600' },
  footer: { paddingVertical: 12, alignItems: 'center' },
};

/** The date `memoryTimeText` reads: a month-only memory as "YYYY-MM", a year-only one as "YYYY". */
function cardDate(entry) {
  const date = typeof entry?.date === 'string' ? entry.date.trim() : '';
  if (entry?.datePrecision === 'year') return date.slice(0, 4);
  if (entry?.datePrecision === 'month') return date.slice(0, 7);
  return date;
}

/** Every piece of one kind in a memory, across its blocks, in order. */
const piecesOf = (entry, type) => (entry?.contentBlocks || [])
  .filter((block) => block?.type === type && Array.isArray(block.media))
  .flatMap((block) => block.media);

/** A line with Try again: events, older memories. */
function RetryLine({ text, onRetry, testID }) {
  const { panel } = useFrameColours();
  return (
    <View style={layout.line} testID={testID}>
      <Text style={[layout.lineText, { color: panel.text }]}>{text}</Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={HOME_TRY_AGAIN}
        style={layout.retry}
      >
        <Text style={[layout.retryText, { color: panel.strong }]}>{HOME_TRY_AGAIN}</Text>
      </Pressable>
    </View>
  );
}

export function ForYouList({
  timeline,
  events,
  eventsFailed = false,
  onRetryEvents,
  peopleNote,
  relationOf,
  navigation,
  emptyText,
  today,
  onChangeAudience,
}) {
  const colours = useFrameColours();
  const { panel } = colours;
  // 110 T004 (R1): the Journal's premium look, one object for every card.
  const cardLook = useMemo(() => ({ colours, kindColours: colours.kinds }), [colours]);
  const { user } = useAuth();
  const day = today || todayKey();

  const openEdit = useOpenMemoryEdit(navigation, user?.id);
  const { heart, comment, commentDeleted } = useMemoryEngagement({ update: timeline?.update });

  // -------------------------------------------------------------------------
  // The unfinished edit (R5)
  // -------------------------------------------------------------------------

  const [unfinishedEdit, setUnfinishedEdit] = useState(null);
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const draft = await CaptureDraftStore.load(DraftSlot.EDIT);
          const localId = draft?.entryLocalId ?? null;
          const row = localId ? await DatabaseService.getEntryByLocalId(localId) : null;
          if (!cancelled) setUnfinishedEdit(localId ? { localId, serverId: row?.serverId ?? null } : null);
        } catch (error) {
          console.warn('[ForYouList] could not tell which memory has an unsaved edit', error);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const hasUnfinishedEdit = useCallback((entry) => {
    if (!unfinishedEdit || !entry) return false;
    if (unfinishedEdit.serverId && entry.serverId === unfinishedEdit.serverId) return true;
    return entry.localId === unfinishedEdit.localId;
  }, [unfinishedEdit]);

  // -------------------------------------------------------------------------
  // The full-screen viewer (R4)
  // -------------------------------------------------------------------------

  const [viewer, setViewer] = useState({ visible: false, media: NO_ROWS, index: 0, type: 'photo', isOwn: false });
  const openPhotos = useCallback((photos, index) => {
    setViewer({ visible: true, media: photos || NO_ROWS, index: index || 0, type: 'photo', isOwn: false });
  }, []);
  const openVideos = useCallback((videos, index, entry) => {
    setViewer({
      visible: true, media: videos || NO_ROWS, index: index || 0, type: 'video', isOwn: isOwnMemory(entry, user?.id),
    });
  }, [user?.id]);
  const openGallery = useCallback((entry) => {
    const photos = piecesOf(entry, 'photos');
    if (photos.length > 0) {
      openPhotos(photos, 0);
      return;
    }
    const videos = piecesOf(entry, 'video');
    if (videos.length > 0) openVideos(videos, 0, entry);
  }, [openPhotos, openVideos]);
  const closeViewer = useCallback(() => {
    setViewer((previous) => ({ ...previous, visible: false, media: NO_ROWS }));
  }, []);

  // -------------------------------------------------------------------------
  // The rows
  // -------------------------------------------------------------------------

  const status = timeline?.status;
  const entries = timeline?.entries;
  const hasOlder = !!timeline?.hasOlder;
  const rows = useMemo(() => (status === 'ready'
    ? buildListRows({ memories: entries, events, today: day, exhausted: !hasOlder })
    : NO_ROWS), [status, entries, events, day, hasOlder]);

  const keyExtractor = useCallback((row) => row.key, []);
  const { onViewableItemsChanged, isViewable } = useViewableKeys(keyExtractor);
  const { listRef, scrollPieceIntoView, onScrollToIndexFailed } = usePinnedHeadingScroll({
    rows,
    screenName: 'ForYouList',
  });

  const userForEntry = useCallback((entry) => {
    if (entry?.author?.name) return { name: entry.author.name, avatarUrl: entry.author.avatarUrl ?? null };
    if (user && entry?.userId === user.id) return { name: user.name, avatarUrl: user.avatarUrl ?? null };
    return { name: entry?.author?.name ?? null, avatarUrl: entry?.author?.avatarUrl ?? null };
  }, [user]);

  const renderRow = useCallback(({ item, index }) => {
    if (item.type === 'comingUp') return <ComingUp events={item.events} today={day} />;
    if (item.type === 'event') {
      return (
        <Card tone="panel" radius={14} style={layout.eventCard}>
          <HomeEventLine event={item.event} />
        </Card>
      );
    }
    const entry = item.memory;
    return (
      <JournalEntryCard
        entry={entry}
        user={userForEntry(entry)}
        currentUserId={user?.id}
        relationLabel={relationOf?.(entry?.userId)}
        isVisible={isViewable(item.key)}
        onRequestScrollTo={(offset) => scrollPieceIntoView(index, offset)}
        onEdit={openEdit}
        hasUnfinishedEdit={hasUnfinishedEdit(entry)}
        onContinueEdit={openEdit}
        onPhotoPress={openPhotos}
        onVideoPress={(videos, at) => openVideos(videos, at, entry)}
        onGalleryPress={openGallery}
        onHeart={heart}
        onComment={comment}
        onCommentDeleted={commentDeleted}
        likeSummary={entry?.likeSummary}
        timeText={memoryTimeText(cardDate(entry), entry?.createdAt, day)}
        journalLook={cardLook}
        onChangeAudience={onChangeAudience}
      />
    );
  }, [
    cardLook, day, userForEntry, user?.id, relationOf, isViewable, scrollPieceIntoView, openEdit,
    hasUnfinishedEdit, openPhotos, openVideos, openGallery, heart, comment, commentDeleted, onChangeAudience,
  ]);

  // -------------------------------------------------------------------------
  // Older history (FR-006)
  // -------------------------------------------------------------------------

  const loadingOlder = !!timeline?.loadingOlder;
  const olderFailed = !!timeline?.olderFailed;
  const loadOlder = timeline?.loadOlder;
  const onEndReached = useCallback(() => {
    if (status !== 'ready' || !hasOlder || loadingOlder || olderFailed) return;
    loadOlder?.();
  }, [status, hasOlder, loadingOlder, olderFailed, loadOlder]);

  let footer = null;
  if (status === 'ready' && loadingOlder) {
    footer = (
      <View style={layout.footer}>
        <ActivityIndicator size="small" color={panel.strong} />
      </View>
    );
  } else if (status === 'ready' && olderFailed) {
    footer = (
      <View style={layout.footer}>
        <RetryLine text={HOME_OLDER_ERROR} onRetry={() => loadOlder?.()} testID="for-you-older-failure" />
      </View>
    );
  }

  let empty = null;
  if (status === 'loading' || !status) {
    empty = (
      <View style={layout.centred}>
        <ActivityIndicator size="large" color={panel.strong} />
      </View>
    );
  } else if (status === 'error') {
    empty = (
      <View style={layout.failure} testID="for-you-failure">
        <Text style={[layout.failureText, { color: panel.text }]}>{HOME_MEMORIES_ERROR}</Text>
        <Pressable
          onPress={() => timeline?.retry?.()}
          accessibilityRole="button"
          accessibilityLabel={HOME_TRY_AGAIN}
          style={[layout.button, { borderColor: panel.line, backgroundColor: panel.card[0] }]}
        >
          <Text style={[layout.buttonText, { color: panel.text }]}>{HOME_TRY_AGAIN}</Text>
        </Pressable>
      </View>
    );
  } else if (emptyText) {
    empty = <Text style={[layout.note, { color: panel.text }]} testID="for-you-empty">{emptyText}</Text>;
  }

  return (
    <View style={{ flex: 1 }}>
      {!!peopleNote && (
        <Text style={[layout.note, { color: panel.text }]} testID="for-you-people-note">{peopleNote}</Text>
      )}
      {eventsFailed && (
        <RetryLine text={HOME_EVENTS_ERROR} onRetry={() => onRetryEvents?.()} testID="for-you-events-failure" />
      )}
      <ViewportFlatList
        ref={listRef}
        data={rows}
        renderItem={renderRow}
        keyExtractor={keyExtractor}
        onViewableItemsChanged={onViewableItemsChanged}
        onScrollToIndexFailed={onScrollToIndexFailed}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        contentContainerStyle={layout.content}
        showsVerticalScrollIndicator={false}
      />
      <FullScreenMediaViewer
        visible={viewer.visible}
        media={viewer.media}
        initialIndex={viewer.index}
        mediaType={viewer.type}
        isOwn={viewer.isOwn}
        onClose={closeViewer}
      />
    </View>
  );
}

export default ForYouList;
