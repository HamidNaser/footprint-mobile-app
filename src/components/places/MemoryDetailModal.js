/**
 * MemoryDetailModal - Full-screen reader for a single memory
 *
 * Mirrors the web app's MemoryReadView: shows the memory's photo(s) large,
 * the author with a relationship badge, the caption/story, contextual
 * actions ("Ask about this" / "Record a story"), a story prompt, and the
 * questions people have asked about the memory.
 *
 * Opened when a user taps a memory card in the year view.
 */

import React, { memo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  FlatList,
  Dimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { pickThenNow } from '../../utils/thenNow';
import { buildStoryPrompts } from '../../utils/storyPrompts';
import DerivativeImage from '../media/DerivativeImage';
import AddedLaterMark from '../journal/AddedLaterMark';
import MemoryQuestionCard from '../requests/MemoryQuestionCard';
import ShareMemorySheet from './ShareMemorySheet';
import { JournalApi } from '../../api/JournalApi';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Theme colors
const PRIMARY_COLOR = '#4361ee';
const TEXT_COLOR = '#333333';
const TEXT_MUTED = '#666666';
const BORDER_COLOR = '#e0e0e0';
const SURFACE_COLOR = '#FFFFFF';
const BACKGROUND_COLOR = '#F0F4FF';

const RELATIONSHIP_COLORS = {
  self: '#4361ee',
  grandfather: '#9333ea',
  grandmother: '#9333ea',
  father: '#059669',
  mother: '#059669',
  uncle: '#0891b2',
  aunt: '#0891b2',
  cousin: '#ea580c',
  friend: '#64748b',
};

const formatDate = (dateString) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * Swipeable media carousel with page dots.
 */
const MediaCarousel = memo(({ media }) => {
  const [index, setIndex] = useState(0);
  // Keep pending photos: a photo that is still being prepared shows its plate, not a gap.
  const items = (media || []).filter(Boolean);

  const onScroll = useCallback((e) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setIndex(i);
  }, []);

  if (items.length === 0) return null;

  return (
    <View>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, i) => `${item.id || 'item'}-${i}`}
        onMomentumScrollEnd={onScroll}
        renderItem={({ item }) => (
          <DerivativeImage media={item} variant="display" style={styles.media} resizeMode="cover" />
        )}
      />
      {items.length > 1 && (
        <View style={styles.dots}>
          {items.map((item, i) => (
            <View
              key={`${item.id || 'item'}-dot-${i}`}
              style={[styles.dot, i === index && styles.dotActive]}
            />
          ))}
        </View>
      )}
    </View>
  );
});

const MemoryDetailModal = ({
  memory,
  place,
  onClose,
  onAsk,
  onStartInterview,
  onThenNow,
  placeMemories,
  // 053 T010 (053 T018: the seeded-mock fallback this used to have is gone): real Hub questions
  // about this memory, pre-filtered by the caller (same contract as `MemoryCard`'s own
  // `questions` prop). Omitted or empty both mean "nothing to show".
  questions,
  onAnswerRealQuestion,
  onNotNowQuestion,
  questionBusyId,
  questionFailedId,
  // 053 T024 (US3 scenario 8): called after the Hub confirms a recorded story is gone, so the
  // caller can reload the place -- the removal has to reach the grid/feed and Then & Now, not
  // just this modal, which closes itself on success.
  onDeleted,
}) => {
  // 053 T017 fix: the share icon below opens the real share sheet -- the sheet existed and
  // was fully tested, but nothing on the phone ever opened it (no caller wired a tap to it
  // anywhere in tasks.md), so "share a memory" was unreachable by a real tap.
  const [shareOpen, setShareOpen] = useState(false);
  // 053 T024: this modal's own delete flow -- confirm, call the Hub, show a failure inline.
  const [deletingStory, setDeletingStory] = useState(false);
  const [deleteStoryFailed, setDeleteStoryFailed] = useState(false);

  // contracts/screens.md "Recorded stories": offered only to the person the story is about,
  // never to the recorder (who has no edit here either -- "No edit is offered to the person
  // whose story it is") and never to anyone else who can merely see it.
  const canDeleteStory = memory?.storyOf?.isMe === true;

  const handleDeleteStory = useCallback(async () => {
    const entryId = memory?.entryId || memory?.id;
    if (!entryId) return;
    setDeletingStory(true);
    setDeleteStoryFailed(false);
    try {
      // 053 T024 (FR-017): the Hub directly, via a plain API call -- NEVER through
      // SyncEngine's offline write queue. This phone is the narrator's, not the recorder's,
      // and sync's own pull (`GetChangedSinceAsync`) only ever returns entries this account
      // owns, so this entry was never in this phone's own sync write queue to begin with.
      await JournalApi.deleteEntry(entryId);
      onClose?.();
      onDeleted?.(entryId);
    } catch (err) {
      setDeletingStory(false);
      setDeleteStoryFailed(true);
    }
  }, [memory, onClose, onDeleted]);

  const confirmDeleteStory = useCallback(() => {
    const recorderName = memory?.author?.name || 'the recorder';
    // contracts/screens.md "Recorded stories": exact confirm wording, Delete/Cancel.
    Alert.alert(
      'Delete this story?',
      `It is removed for everyone, including ${recorderName}. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => { void handleDeleteStory(); },
        },
      ],
    );
  }, [memory, handleDeleteStory]);

  if (!memory) return null;

  const author = memory.author || {};
  const relationshipColor =
    RELATIONSHIP_COLORS[author.relationship] || RELATIONSHIP_COLORS.friend;
  // No mock fallback left to consult -- omitted or empty both mean nothing to show.
  const pendingQuestions = questions || [];
  const subtitle = [place?.name, memory.year].filter(Boolean).join(' · ');

  // Only offer Then & Now when this place genuinely spans two eras. Without the check the
  // button opens onto a comparison of a memory with itself.
  const hasThenNow = !!pickThenNow(placeMemories || []);

  // A seeded memory keeps its hand-written prompt; a live one is worded from the same rule
  // the place's list uses, so the two never disagree about the same photographs.
  const [{ prompt: livePrompt } = {}] = buildStoryPrompts([memory], memory.year);
  const storyPrompt = (memory.hasStory && memory.storyPrompt) || livePrompt || null;

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="chevron-back" size={24} color={TEXT_COLOR} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Memory</Text>
            {!!subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
          </View>
          <View style={{ width: 32 }} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Media */}
          <MediaCarousel media={memory.media} />

          <View style={styles.body}>
            {/* Author */}
            <View style={styles.authorRow}>
              {author.avatar ? (
                <Image source={{ uri: author.avatar }} style={styles.authorAvatar} />
              ) : (
                <View style={[styles.authorAvatar, styles.authorAvatarFallback]}>
                  <Text style={styles.authorInitial}>
                    {(author.name || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              <View style={styles.authorInfo}>
                <View style={styles.authorNameRow}>
                  <Text style={styles.authorName}>
                    {memory.isCurrentUser ? 'You' : author.name}
                  </Text>
                  {!memory.isCurrentUser && author.relationship && (
                    <View
                      style={[
                        styles.relationshipBadge,
                        { backgroundColor: relationshipColor },
                      ]}
                    >
                      <Text style={styles.relationshipText}>{author.relationship}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.dateText}>{formatDate(memory.date)}</Text>
              </View>
            </View>

            {/* Caption */}
            {!!memory.caption && <Text style={styles.caption}>{memory.caption}</Text>}
            {memory.addedLater && <AddedLaterMark />}

            {/* Action bar */}
            <View style={styles.actionBar}>
              {memory.readOnly !== true && (
                <Ionicons name="heart-outline" size={22} color={TEXT_MUTED} />
              )}
              {memory.readOnly !== true && (
                <Ionicons name="chatbubble-outline" size={20} color={TEXT_MUTED} />
              )}
              <TouchableOpacity onPress={() => setShareOpen(true)} testID="memory-detail-share-button">
                <Ionicons name="share-social-outline" size={20} color={TEXT_MUTED} />
              </TouchableOpacity>
              <Ionicons
                name="bookmark-outline"
                size={20}
                color={TEXT_MUTED}
                style={{ marginLeft: 'auto' }}
              />
            </View>

            {/* Contextual actions */}
            <View style={styles.pills}>
              {/* 053 US3 scenario 7 / FR: not offered on a read-only memory (048's flag),
                  same gate as the Like/Comment icons above. */}
              {!memory.isCurrentUser && memory.readOnly !== true && (
                <TouchableOpacity
                  style={[styles.pill, styles.pillPrimary]}
                  onPress={() => onAsk?.(memory)}
                >
                  <Ionicons name="help-circle-outline" size={15} color="#FFF" />
                  <Text style={styles.pillPrimaryText}>Ask about this</Text>
                </TouchableOpacity>
              )}
              {/* Not gated on memory.hasStory. That flag only ever existed on a handful of
                  seeded records, so on live memories it is always undefined and this button
                  never rendered. Recording a story is its own action -- sitting someone
                  down and asking what they remember -- and any memory can have one.
                  053 T016 (US3 scenario 7): not offered on a read-only memory (048's flag),
                  same gate as "Ask about this" above. */}
              {memory.readOnly !== true && (
                <TouchableOpacity
                  style={[styles.pill, styles.pillPrimary]}
                  onPress={() => onStartInterview?.(memory)}
                >
                  <Ionicons name="mic-outline" size={15} color="#FFF" />
                  <Text style={styles.pillPrimaryText}>Record a story</Text>
                </TouchableOpacity>
              )}

              {/* The third button. ThenNowComparison has existed in this codebase the
                  whole time and was imported by nothing, so the feature had never once
                  appeared on a screen. Shown only when the place genuinely has two eras to
                  compare -- otherwise it opens onto an empty comparison. */}
              {hasThenNow && (
                <TouchableOpacity
                  style={[styles.pill, styles.pillSecondary]}
                  onPress={() => onThenNow?.(memory)}
                >
                  <Ionicons name="swap-horizontal-outline" size={15} color={PRIMARY_COLOR} />
                  <Text style={styles.pillSecondaryText}>Then &amp; Now</Text>
                </TouchableOpacity>
              )}

              {/* 053 T024 (contracts/screens.md "Recorded stories", US3 scenario 8): offered
                  only to the person the story is about ("No edit is offered" to them either,
                  which is why this is the only action here, not a swap for the others). */}
              {canDeleteStory && (
                <TouchableOpacity
                  style={[styles.pill, styles.pillDanger]}
                  onPress={confirmDeleteStory}
                  disabled={deletingStory}
                  testID="memory-detail-delete-story-button"
                >
                  {deletingStory ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Ionicons name="trash-outline" size={15} color="#FFF" />
                  )}
                  <Text style={styles.pillPrimaryText}>Delete this story</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* contracts/screens.md "Recorded stories": "Couldn't delete it." + Try again. */}
            {deleteStoryFailed && (
              <View style={styles.deleteStoryFailedBanner} testID="delete-story-failed">
                <Text style={styles.deleteStoryFailedText}>Couldn&apos;t delete it.</Text>
                <TouchableOpacity
                  onPress={() => { void handleDeleteStory(); }}
                  testID="delete-story-retry"
                >
                  <Text style={styles.deleteStoryRetryText}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Story prompt */}
            {!!storyPrompt && (
              <View style={styles.storyPrompt}>
                <Ionicons name="mic" size={18} color={PRIMARY_COLOR} />
                <Text style={styles.storyPromptText}>{storyPrompt}</Text>
              </View>
            )}

            {/* Questions -- real Hub ones (053 T010), the actual question cards (Answer / Not
                now). No mock fallback left (053 T018): nothing to show renders nothing. */}
            {pendingQuestions.length > 0 && (
              <View style={styles.questionsSection}>
                <Text style={styles.questionsTitle}>Questions</Text>
                {pendingQuestions.map((q) => (
                  <MemoryQuestionCard
                    key={q.id}
                    item={q}
                    variant={q.variant || 'waiting'}
                    busy={questionBusyId === q.id}
                    failed={questionFailedId === q.id}
                    onAnswer={onAnswerRealQuestion}
                    // Already put off (review fix, Important 2): Not now a second time would
                    // change nothing -- same contract RequestsScreen's own declined section
                    // already has.
                    onNotNow={q.variant === 'notNow' ? undefined : onNotNowQuestion}
                  />
                ))}
              </View>
            )}

            <View style={{ height: 40 }} />
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* 053 T017 fix: the share icon above opens this -- reusing the same onThenNow hand-off
          the "Then & Now" pill button already has, so the sheet's own Then & Now action and
          this modal's pill never disagree about what pressing it does. */}
      {shareOpen && (
        <ShareMemorySheet
          visible
          memory={memory}
          onClose={() => setShareOpen(false)}
          onThenNow={onThenNow}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: BACKGROUND_COLOR,
    zIndex: 20,
  },
  container: {
    flex: 1,
    backgroundColor: BACKGROUND_COLOR,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: SURFACE_COLOR,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
  },
  closeButton: {
    padding: 4,
    width: 32,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_COLOR,
  },
  headerSubtitle: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  content: {
    flex: 1,
  },
  media: {
    width: SCREEN_WIDTH,
    height: SCREEN_WIDTH * 0.85,
    backgroundColor: '#000',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: BORDER_COLOR,
  },
  dotActive: {
    backgroundColor: PRIMARY_COLOR,
    width: 18,
  },
  body: {
    padding: 16,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  authorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 10,
  },
  authorAvatarFallback: {
    backgroundColor: '#3a527a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorInitial: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 18,
  },
  authorInfo: {
    flex: 1,
  },
  authorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  authorName: {
    fontSize: 15,
    fontWeight: '700',
    color: TEXT_COLOR,
  },
  relationshipBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  relationshipText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  dateText: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  caption: {
    fontSize: 15,
    lineHeight: 22,
    color: TEXT_COLOR,
    marginBottom: 14,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#f1f5f9',
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  pillPrimary: {
    backgroundColor: PRIMARY_COLOR,
  },
  pillPrimaryText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },
  pillSecondary: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: PRIMARY_COLOR,
  },
  pillSecondaryText: {
    color: PRIMARY_COLOR,
    fontSize: 13,
    fontWeight: '600',
  },
  pillDanger: {
    backgroundColor: '#FF3B30',
  },
  deleteStoryFailedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    backgroundColor: 'rgba(255, 59, 48, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.3)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  deleteStoryFailedText: {
    color: '#FF3B30',
    fontSize: 13,
    fontWeight: '600',
  },
  deleteStoryRetryText: {
    color: '#FF3B30',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  storyPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
    backgroundColor: 'rgba(67, 97, 238, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(67, 97, 238, 0.2)',
    borderRadius: 12,
    padding: 12,
  },
  storyPromptText: {
    flex: 1,
    color: PRIMARY_COLOR,
    fontSize: 13,
    fontWeight: '600',
  },
  questionsSection: {
    marginTop: 20,
  },
  questionsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT_COLOR,
    marginBottom: 10,
  },
});

export default memo(MemoryDetailModal);
