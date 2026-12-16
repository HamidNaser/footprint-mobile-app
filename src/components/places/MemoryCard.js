/**
 * MemoryCard - Individual memory display component
 * 
 * Shows a photo/video with author attribution, date, and caption.
 * Used in YearMemoriesModal and other places.
 * 
 * Features:
 * - Photo display with tap to view full screen
 * - Author avatar and name
 * - Relationship badge (family/friend)
 * - Caption text
 * - "This is you" indicator for user's own memories
 * - Question indicators:
 *   - For YOUR memory: Shows when someone asked you about it (orange/yellow)
 *   - For others' memories: "Ask" button to ask questions
 */

import React, { memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { buildStoryPrompts } from '../../utils/storyPrompts';
import DerivativeImage from '../media/DerivativeImage';
import AddedLaterMark from '../journal/AddedLaterMark';
import MemoryQuestionCard from '../requests/MemoryQuestionCard';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Theme colors

/**
 * Relationship badge colors
 */
const relationshipColours = (palette) => ({
  self: palette.primaryText,
  grandfather: palette.relationGrandparent,
  grandmother: palette.relationGrandparent,
  father: palette.relationParent,
  mother: palette.relationParent,
  uncle: palette.relationAuntUncle,
  aunt: palette.relationAuntUncle,
  cousin: palette.relationCousin,
  friend: palette.textSlateMuted,
});

/**
 * Format date for display
 */
const formatDate = (dateString) => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

/**
 * MemoryCard component
 */
const MemoryCard = memo(({
  memory,
  onPress,
  onAuthorPress,
  onStoryPromptPress,
  onAskAbout,  // Handler for asking about someone else's memory
  // 053 T010 (053 T018: the mock fallback this used to have is gone): real Hub questions about
  // this specific memory (contracts/api.md), pre-filtered by the caller to
  // `about.entryId === memory.entryId`, `status: 'pending'` or `'declined'` (the latter tagged
  // `variant: 'notNow'` by the caller -- review fix, Important 2: a put-off question stays
  // visible here too, not just in Requests). Omitted or empty both mean "no questions to show"
  // -- there is no invented list left to fall back to.
  questions,
  onAnswerRealQuestion, // Answer on a real question -- a stub to Task 11, like the web's own.
  onNotNowQuestion, // Not now on a real question -- PUT {"status":"declined"}, owned by the caller.
  questionBusyId,
  questionFailedId,
  variant = 'default', // 'default' | 'compact' | 'grid'
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const { author, media, caption, date, isCurrentUser, hasStory, storyPrompt, needsStory } = memory;
  const readOnly = memory.readOnly === true; // 048 T026: no Like or Comment

  // A seeded memory keeps its hand-written prompt; a live one is worded from the same rule
  // the place's list uses, so the two never disagree about the same photographs.
  const [{ prompt: livePrompt } = {}] = buildStoryPrompts([memory], memory.year);
  const relationshipColor = relationshipColours(palette)[author.relationship] || relationshipColours(palette).friend;

  // Get primary image
  const primaryMedia = media[0]; // a media item, rendered through DerivativeImage
  const additionalCount = media.length - 1;

  // For YOUR OWN memory: real Hub questions others asked you (pending). No mock fallback left
  // to consult -- omitted or empty both mean nothing to show.
  const myPendingQuestions = isCurrentUser ? (questions || []) : [];

  if (variant === 'grid') {
    return (
      <TouchableOpacity 
        style={styles.gridCard}
        onPress={() => onPress?.(memory)}
        activeOpacity={0.9}
      >
        <DerivativeImage media={primaryMedia} style={styles.gridImage} />
        {additionalCount > 0 && (
          <View style={styles.gridBadge}>
            <Text style={styles.gridBadgeText}>+{additionalCount}</Text>
          </View>
        )}
        <View style={styles.gridAuthor}>
          <Image source={{ uri: author.avatar }} style={styles.gridAvatar} />
        </View>
        {isCurrentUser && (
          <View style={styles.youBadge}>
            <Text style={styles.youBadgeText}>You</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  }

  if (variant === 'compact') {
    return (
      <TouchableOpacity 
        style={styles.compactCard}
        onPress={() => onPress?.(memory)}
        activeOpacity={0.9}
      >
        <DerivativeImage media={primaryMedia} style={styles.compactImage} />
        <View style={styles.compactContent}>
          <View style={styles.compactHeader}>
            <Image source={{ uri: author.avatar }} style={styles.compactAvatar} />
            <Text style={styles.compactAuthorName} numberOfLines={1}>
              {isCurrentUser ? 'You' : author.firstName}
            </Text>
          </View>
          {caption && (
            <Text style={styles.compactCaption} numberOfLines={2}>{caption}</Text>
          )}
          {memory.addedLater && <AddedLaterMark />}
        </View>
      </TouchableOpacity>
    );
  }

  // Default variant - full card
  return (
    <View style={styles.card}>
      {/* Header - Author info */}
      <TouchableOpacity 
        style={styles.header}
        onPress={() => onAuthorPress?.(author)}
        disabled={isCurrentUser}
      >
        <Image source={{ uri: author.avatar }} style={styles.avatar} />
        <View style={styles.authorInfo}>
          <View style={styles.authorNameRow}>
            <Text style={styles.authorName}>
              {isCurrentUser ? 'You' : author.name}
            </Text>
            {!isCurrentUser && (
              <View style={[styles.relationshipBadge, { backgroundColor: relationshipColor }]}>
                <Text style={styles.relationshipText}>{author.relationship}</Text>
              </View>
            )}
          </View>
          <Text style={styles.dateText}>{formatDate(date)}</Text>
        </View>
        {!isCurrentUser && (
          <TouchableOpacity style={styles.moreButton}>
            <Ionicons name="ellipsis-horizontal" size={20} color={palette.textSecondary} />
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      {/* Photo(s) */}
      <TouchableOpacity 
        style={styles.imageContainer}
        onPress={() => onPress?.(memory)}
        activeOpacity={0.95}
      >
        <DerivativeImage media={primaryMedia} style={styles.mainImage} />
        {additionalCount > 0 && (
          <View style={styles.additionalBadge}>
            <Ionicons name="images" size={14} color={palette.onMedia} />
            <Text style={styles.additionalText}>+{additionalCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      {/* Caption */}
      {(caption || memory.addedLater) && (
        <View style={styles.captionContainer}>
          {!!caption && <Text style={styles.caption}>{caption}</Text>}
          {memory.addedLater && <AddedLaterMark />}
        </View>
      )}

      {/* Story Prompt - if this memory has an untold story */}
      {/* Live now. `hasStory` was a hand-typed boolean on a few seeded records, so this
          prompt could never appear on a real memory.
          053 T016 (US3 scenario 7, same gate "Ask about this" uses below): not offered on a
          read-only memory (048's flag) -- "Record a story" is this prompt's own entry point. */}
      {!readOnly && (needsStory || hasStory) && (livePrompt || storyPrompt) && (
        <TouchableOpacity 
          style={styles.storyPromptContainer}
          onPress={() => onStoryPromptPress?.(memory)}
        >
          <View style={styles.storyPromptIcon}>
            <Ionicons name="mic" size={18} color={palette.primaryText} />
          </View>
          <View style={styles.storyPromptContent}>
            <Text style={styles.storyPromptText}>{livePrompt || storyPrompt}</Text>
            <Text style={styles.storyPromptHint}>Tap to record their story</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={palette.textSecondary} />
        </TouchableOpacity>
      )}

      {/* SOMEONE ASKED ABOUT THIS - Shows on YOUR memory when someone asked you a question.
          053 T010: the actual question cards (Answer / Not now), not a collapsed badge that
          opens an alert. */}
      {isCurrentUser && myPendingQuestions.length > 0 && (
        <View style={styles.realQuestions}>
          {myPendingQuestions.map((q) => (
            <MemoryQuestionCard
              key={q.id}
              item={q}
              variant={q.variant || 'waiting'}
              busy={questionBusyId === q.id}
              failed={questionFailedId === q.id}
              onAnswer={onAnswerRealQuestion}
              // Already put off (review fix, Important 2): Not now a second time would change
              // nothing -- same contract RequestsScreen's own declined section already has.
              onNotNow={q.variant === 'notNow' ? undefined : onNotNowQuestion}
            />
          ))}
        </View>
      )}

      {/* Action bar */}
      <View style={styles.actionBar}>
        {!readOnly && (
          <TouchableOpacity style={styles.actionButton}>
            <Ionicons name="heart-outline" size={22} color={palette.text} />
          </TouchableOpacity>
        )}
        {!readOnly && (
          <TouchableOpacity style={styles.actionButton}>
            <Ionicons name="chatbubble-outline" size={20} color={palette.text} />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.actionButton}>
          <Ionicons name="share-outline" size={22} color={palette.text} />
        </TouchableOpacity>
        {/* Ask about this - small icon button for non-user memories. Not offered on a
            read-only memory (053, 048's flag) -- same gate as the Like/Comment icons above. */}
        {!isCurrentUser && !readOnly && onAskAbout && (
          <TouchableOpacity 
            style={styles.askActionButton}
            onPress={() => onAskAbout?.(memory)}
          >
            <Ionicons name="help-circle-outline" size={20} color={palette.primaryText} />
            <Text style={styles.askActionText}>Ask</Text>
          </TouchableOpacity>
        )}
        <View style={{ flex: 1 }} />
        <TouchableOpacity style={styles.actionButton}>
          <Ionicons name="bookmark-outline" size={22} color={palette.text} />
        </TouchableOpacity>
      </View>
    </View>
  );
});

const useStyles = makeStyles((p) => ({
  // Default card styles
  card: {
    backgroundColor: p.surface,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: p.lineGrey,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: p.lineGrey,
  },
  authorInfo: {
    flex: 1,
    marginLeft: 10,
  },
  authorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  authorName: {
    fontSize: 15,
    fontWeight: '600',
    color: p.text,
  },
  relationshipBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  relationshipText: {
    fontSize: 10,
    fontWeight: '600',
    color: p.onInk,
    textTransform: 'capitalize',
  },
  dateText: {
    fontSize: 12,
    color: p.textSecondary,
    marginTop: 2,
  },
  moreButton: {
    padding: 4,
  },

  // Image styles
  imageContainer: {
    position: 'relative',
  },
  mainImage: {
    width: '100%',
    height: 280,
    backgroundColor: p.fillOnPanel,
  },
  additionalBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: p.scrimStrong,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 4,
  },
  additionalText: {
    fontSize: 12,
    fontWeight: '600',
    color: p.onMedia,
  },

  // Caption
  captionContainer: {
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  caption: {
    fontSize: 14,
    color: p.text,
    lineHeight: 20,
  },

  // Story prompt
  storyPromptContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    padding: 12,
    backgroundColor: p.backgroundBlue,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.memoryEdge,
  },
  storyPromptIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.memoryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyPromptContent: {
    flex: 1,
    marginLeft: 10,
  },
  storyPromptText: {
    fontSize: 13,
    fontWeight: '600',
    color: p.text,
  },
  storyPromptHint: {
    fontSize: 11,
    color: p.primaryText,
    marginTop: 2,
  },

  // Real Hub questions about this memory (053 T010) -- actual MemoryQuestionCard rows.
  realQuestions: {
    marginHorizontal: 12,
    marginTop: 12,
  },

  // Action bar
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: p.lineGrey,
  },
  actionButton: {
    padding: 8,
  },
  askActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: p.backgroundBlue,
    borderRadius: 14,
    marginLeft: 4,
    gap: 4,
  },
  askActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: p.primaryText,
  },

  // Grid variant
  gridCard: {
    width: (SCREEN_WIDTH - 48) / 3,
    height: (SCREEN_WIDTH - 48) / 3,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  gridImage: {
    width: '100%',
    height: '100%',
    backgroundColor: p.fillOnPanel,
  },
  gridBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: p.scrim,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  gridBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: p.onMedia,
  },
  gridAuthor: {
    position: 'absolute',
    bottom: 6,
    left: 6,
  },
  gridAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.onMedia,
  },
  youBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    backgroundColor: p.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  youBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: p.onPrimary,
  },

  // Compact variant
  compactCard: {
    flexDirection: 'row',
    backgroundColor: p.surface,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: p.lineGrey,
    marginBottom: 8,
  },
  compactImage: {
    width: 80,
    height: 80,
    backgroundColor: p.fillOnPanel,
  },
  compactContent: {
    flex: 1,
    padding: 10,
    justifyContent: 'center',
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  compactAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginRight: 6,
  },
  compactAuthorName: {
    fontSize: 13,
    fontWeight: '600',
    color: p.text,
  },
  compactCaption: {
    fontSize: 12,
    color: p.textSecondary,
    lineHeight: 16,
  },
}));

export default MemoryCard;
