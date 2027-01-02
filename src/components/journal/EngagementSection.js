/**
 * EngagementSection Component
 * 
 * Expandable section showing:
 * - Reaction counts (collapsed view)
 * - Who reacted with what (expanded)
 * - Comments/Responses (expanded)
 * - Reply input (expanded)
 */

import React, { memo, useState, useCallback, useEffect, useRef } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import Avatar from '../Avatar';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  Platform,
  LayoutAnimation,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { REACTIONS, getReactionByKey, ReactionPicker } from './ReactionPicker';
import { CommentsApi } from '../../api/CommentsApi';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { inkFor } from '../../theme/palettes';

// 086 final review (FR-044): names for the icon buttons of the New Home card's row. Given only
// with `likeSummary` / `onSubmitComment`, so the Journal's row is drawn exactly as before.
const HEART_LABEL = 'Heart';
const REMOVE_HEART_LABEL = 'Remove heart';
const COMMENTS_LABEL = 'Comments';
const SEND_LABEL = 'Send';
const EDIT_COMMENT_LABEL = 'Edit comment';
const DELETE_COMMENT_LABEL = 'Delete comment';
// A 14px comment icon reaches 44 with 15 on each side; the 28px send button with 8.
const COMMENT_ICON_SLOP = { top: 15, bottom: 15, left: 15, right: 15 };
const SEND_SLOP = { top: 8, bottom: 8, left: 8, right: 8 };
// 102 T020 (FR-017, FR-021): the premium Journal footer's Gallery icon.
const OPEN_GALLERY_LABEL = 'Open gallery';

/**
 * Format relative time for comments
 */
const formatRelativeTime = (timestamp) => {
  const now = Date.now();
  const diff = now - timestamp;
  
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 7) return `${days}d`;
  
  const date = new Date(timestamp);
  return date.toLocaleDateString();
};

/**
 * Single comment/response item
 */
const ResponseItem = memo(({ response, onReply }) => {
  const styles = useStyles();
  return (
    <View style={styles.responseItem}>
      <Avatar
        src={response.author?.avatarUrl}
        name={response.author?.name}
        style={styles.responseAvatar}
      />
      <View style={styles.responseContent}>
        <View style={styles.responseBubble}>
          <Text style={styles.responseName}>{response.author?.name || 'Unknown'}</Text>
          <Text style={styles.responseText}>{response.text}</Text>
        </View>
        <View style={styles.responseActions}>
          <Text style={styles.responseTime}>{formatRelativeTime(response.createdAt)}</Text>
          <TouchableOpacity onPress={() => onReply?.(response)}>
            <Text style={styles.responseReplyButton}>Reply</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
});

/**
 * A single comment row for the `entryId`-driven path (067 T031, FR-013/FR-014/FR-007).
 *
 * Unlike the legacy `ResponseItem` above (kept untouched for the no-`entryId` path), this row
 * knows how to edit and delete itself in place, and to turn "Reply" into a focus on the
 * section's one response box rather than a second, nested input -- see the contract documented
 * in `EngagementSection.test.js`'s header comment (067 T030).
 *
 * `readOnly` gates the pencil, trash and "Reply" the same way it already gates Like/Comment/the
 * response box: a shared, read-only memory shows comments and their counts (unchanged), but
 * never a control that would write to a memory the viewer has no write access to.
 */
const CommentRow = memo(({ comment, entryId, currentUserId, isOwnMemory, readOnly, onEdited, onDeleted, onReply, roomy = false }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const [mode, setMode] = useState('view'); // 'view' | 'editing' | 'confirmingDelete'
  const [editText, setEditText] = useState(comment.text);

  const isMine = !!currentUserId && comment.author?.id === currentUserId;
  const canEdit = isMine && !readOnly;
  const canDelete = (isMine || isOwnMemory) && !readOnly;
  const canReply = !isMine && !readOnly;

  const startEdit = useCallback(() => {
    setEditText(comment.text);
    setMode('editing');
  }, [comment.text]);

  const cancelEdit = useCallback(() => {
    setEditText(comment.text);
    setMode('view');
  }, [comment.text]);

  const saveEdit = useCallback(async () => {
    const text = editText.trim();
    if (!text) return;
    const updated = await CommentsApi.editComment(entryId, comment.id, text);
    onEdited?.(comment.id, updated?.text ?? text);
    setMode('view');
  }, [editText, entryId, comment.id, onEdited]);

  const askDelete = useCallback(() => setMode('confirmingDelete'), []);
  const cancelDelete = useCallback(() => setMode('view'), []);
  const confirmDelete = useCallback(async () => {
    await CommentsApi.deleteComment(entryId, comment.id);
    onDeleted?.(comment.id);
  }, [entryId, comment.id, onDeleted]);

  return (
    <View style={styles.responseItem} testID={`comment-row-${comment.id}`}>
      <Avatar
        src={comment.author?.avatarUrl}
        name={comment.author?.name}
        style={styles.responseAvatar}
      />
      <View style={styles.responseContent}>
        {mode === 'confirmingDelete' ? (
          <View style={styles.responseBubble}>
            <Text style={styles.responseText}>Delete this comment?</Text>
            <View style={styles.inlineActionsRow}>
              <TouchableOpacity onPress={confirmDelete}>
                <Text style={styles.inlineActionText}>Yes</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={cancelDelete}>
                <Text style={styles.inlineActionText}>No</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : mode === 'editing' ? (
          <View style={styles.responseBubble}>
            <Text style={styles.responseName}>{comment.author?.name || 'Unknown'}</Text>
            <TextInput
              testID={`comment-edit-input-${comment.id}`}
              style={styles.commentEditInput}
              value={editText}
              onChangeText={setEditText}
              multiline
              maxLength={500}
            />
            <View style={styles.inlineActionsRow}>
              <TouchableOpacity onPress={saveEdit}>
                <Text style={styles.inlineActionText}>Save</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={cancelEdit}>
                <Text style={styles.inlineActionText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.responseBubble}>
            <Text style={styles.responseName}>{comment.author?.name || 'Unknown'}</Text>
            <Text style={styles.responseText}>{comment.text}</Text>
          </View>
        )}

        {mode === 'view' && (
          <View style={styles.responseActions}>
            <Text style={styles.responseTime}>{formatRelativeTime(comment.createdAt)}</Text>
            {canReply && (
              <TouchableOpacity onPress={onReply}>
                <Text style={styles.responseReplyButton}>Reply</Text>
              </TouchableOpacity>
            )}
            {canEdit && (
              <TouchableOpacity
                testID={`comment-edit-${comment.id}`}
                style={styles.commentIconButton}
                onPress={startEdit}
                {...(roomy ? { accessibilityRole: 'button', accessibilityLabel: EDIT_COMMENT_LABEL, hitSlop: COMMENT_ICON_SLOP } : null)}
              >
                <Ionicons name="create-outline" size={14} color={palette.textSecondary} />
              </TouchableOpacity>
            )}
            {canDelete && (
              <TouchableOpacity
                testID={`comment-delete-${comment.id}`}
                style={styles.commentIconButton}
                onPress={askDelete}
                {...(roomy ? { accessibilityRole: 'button', accessibilityLabel: DELETE_COMMENT_LABEL, hitSlop: COMMENT_ICON_SLOP } : null)}
              >
                <Ionicons name="trash-outline" size={14} color={palette.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </View>
  );
});

/**
 * Reactions summary - who reacted with what
 */
const ReactionsSummary = memo(({ reactions }) => {
  const styles = useStyles();
  if (!reactions || Object.keys(reactions).length === 0) {
    return null;
  }

  return (
    <View style={styles.reactionsSummary}>
      <Text style={styles.sectionLabel}>Reactions</Text>
      {Object.entries(reactions).map(([key, users]) => {
        if (!Array.isArray(users) || users.length === 0) return null;
        const reaction = getReactionByKey(key);
        if (!reaction) return null;

        const names = users.map(u => u.name).join(', ');
        const displayNames = users.length > 3 
          ? `${users.slice(0, 2).map(u => u.name).join(', ')}, +${users.length - 2}`
          : names;

        return (
          <View key={key} style={styles.reactionRow}>
            <Text style={styles.reactionRowEmoji}>{reaction.emoji}</Text>
            <Text style={styles.reactionRowNames}>{displayNames}</Text>
          </View>
        );
      })}
    </View>
  );
});

/**
 * Main EngagementSection component
 */
export const EngagementSection = memo(({
  reactions,
  responses,
  userReaction,
  commentsCount = 0,
  onReact,
  onAddResponse,
  onViewAllResponses,
  currentUserId,
  primaryColor: primaryColorProp,
  isExpanded: controlledExpanded,
  onToggleExpand,
  readOnly = false, // 048 T026: no Like, no Comment, no comment box; counts and comments stay
  // 067 T031 (FR-013/FR-014/FR-007, US4). When set and the section is expanded, comments are
  // fetched from the Hub via `CommentsApi.getComments` and that list is rendered -- not the
  // `responses` prop. Without it, nothing is fetched and `responses` renders exactly as before
  // (keeps the no-`entryId` callers, like a plain `readOnly` memory, unchanged).
  entryId,
  // Whether the viewer owns the memory this section belongs to (FR-014): combined with each
  // comment's own author to decide who gets a trash icon on someone else's comment.
  isOwnMemory = false,
  // Per the spec's edge cases ("showing or changing comments say a connection is needed"):
  // suppresses the fetch, hides the comments, the response box and every per-comment control,
  // and shows a note instead.
  isOffline = false,
  // 086 T005. Optional `{ likes: number, likedByMe: boolean }`. When present the collapsed row shows
  // "1 reaction" / "N reactions" and the heart is filled while `likedByMe`, overriding `reactions` /
  // `userReaction` for those two things. The heart still calls `onReact('heart')` to add and
  // `onReact(null)` to remove (so a tap on a filled heart asks for removal).
  likeSummary,
  // 086 T005. Optional `(text) => Promise<comment>`. When present it replaces `onAddResponse`: the
  // returned comment is appended to what is shown, and the box is cleared only once it resolves;
  // if it rejects the typed words stay.
  onSubmitComment,
  // 086 final review (Important 1). Optional `(commentId) => void`, called once a comment is
  // deleted, so the parent that owns the count (`commentsCount`) can lower it.
  onCommentDeleted,
  // 086 final review (FR-039). Optional `{ text }`: the New Home card's panel colours, for the
  // New row drawn with `likeSummary`. Without it that row uses today's palette greys.
  panelColours,
  // 102 T020 (FR-017, FR-021; US4). Optional `{ text, quiet, onOpenGallery? }`, given only by the
  // New Journal's premium card: today's collapsed row in the look's colours (`text` for the
  // counts, `quiet` for the icons), named buttons that reach 44, and -- with `onOpenGallery` -- an
  // outlined Gallery icon first on the right, kept for read-only memories too. The expanded part
  // is today's. Without it, the row is drawn exactly as before.
  journalFooter,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const primaryColor = primaryColorProp === undefined ? palette.primary : primaryColorProp;
  const primaryInk = inkFor(palette, primaryColor);
  // 102 T020: the premium footer's colours; today's greys without it.
  const footCount = journalFooter ? { color: journalFooter.text } : null;
  const footIcon = journalFooter ? journalFooter.quiet : palette.textSecondary;
  const footArrow = journalFooter ? journalFooter.quiet : palette.textFaint;
  const footButton = journalFooter ? styles.newActionButton : styles.actionButton;
  // 110 final review fix 3: the premium footer's own accent (the card's strong colour) fills the
  // liked heart and the send button; Home's card has no panel, so `primaryColor` would be iOS blue.
  const footAccent = journalFooter?.accent || primaryColor;
  // 086 final review (FR-039): the New row's text and icon colour.
  const rowText = panelColours?.text || palette.textSecondary;
  // Internal expansion state if not controlled
  const [internalExpanded, setInternalExpanded] = useState(false);
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [responseText, setResponseText] = useState('');
  // 049 T015 (FR-007): held while it holds typed, unsaved words, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(responseText.trim().length > 0, 'typing');
  const [pickerPosition, setPickerPosition] = useState({ top: 100, left: 20 });

  // 067 T031: the authoritative comment list once `entryId` is set, replacing `responses`
  // entirely. `null` means "not fetched yet" (collapsed, or still loading).
  const [fetchedComments, setFetchedComments] = useState(null);
  // Set once "Reply" is tapped under someone else's comment, so the one response box focuses
  // itself instead of a second, nested input appearing under that comment.
  const [replyAutoFocus, setReplyAutoFocus] = useState(false);

  const usingEntryComments = !!entryId && !isOffline;
  // 086 T005: comments saved through `onSubmitComment`, shown after the others.
  const [postedComments, setPostedComments] = useState([]);

  useEffect(() => {
    if (!entryId || isOffline || !isExpanded) return undefined;
    let cancelled = false;
    CommentsApi.getComments(entryId).then((result) => {
      if (!cancelled) setFetchedComments(Array.isArray(result) ? result : []);
    });
    return () => {
      cancelled = true;
    };
  }, [entryId, isOffline, isExpanded]);

  // 086 final review (Important 1): a comment saved through `onSubmitComment` lives in
  // `postedComments` until a fetch brings it, and is drawn as the reader's own row, so an edit
  // or a delete changes both lists. `null` (not fetched yet) stays `null`.
  const handleCommentEdited = useCallback((commentId, text) => {
    const edit = (list) => list.map((c) => (c?.id === commentId ? { ...c, text } : c));
    setFetchedComments((prev) => (prev === null ? prev : edit(prev)));
    setPostedComments((prev) => edit(prev));
  }, []);

  const onCommentDeletedRef = useRef(onCommentDeleted);
  onCommentDeletedRef.current = onCommentDeleted;
  const handleCommentDeleted = useCallback((commentId) => {
    const remove = (list) => list.filter((c) => c?.id !== commentId);
    setFetchedComments((prev) => (prev === null ? prev : remove(prev)));
    setPostedComments((prev) => remove(prev));
    onCommentDeletedRef.current?.(commentId);
  }, []);

  const handleReplyRequested = useCallback(() => {
    setReplyAutoFocus(true);
  }, []);

  const baseComments = usingEntryComments ? (fetchedComments || []) : (responses || []);
  const newPosted = postedComments.filter((c) => !c?.id || !baseComments.some((b) => b.id === c.id));
  const displayedComments = newPosted.length ? [...baseComments, ...newPosted] : baseComments;
  // Only four are shown; once a comment was saved through `onSubmitComment` show the newest four so
  // the person's own words are visible (FR-008). Without one, the first four, as before.
  const visibleComments = newPosted.length ? displayedComments.slice(-4) : displayedComments.slice(0, 4);

  // Calculate totals - only count arrays (new format reactions)
  const totalReactions = likeSummary
    ? (likeSummary.likes || 0)
    : reactions
    ? Object.values(reactions).reduce((sum, users) => sum + (Array.isArray(users) ? users.length : 0), 0)
    : 0;
  const totalResponses = usingEntryComments && fetchedComments !== null
    ? fetchedComments.length + newPosted.length
    : (commentsCount || (responses?.length || 0)) + (onSubmitComment && commentsCount ? 0 : newPosted.length);

  const handleToggle = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (onToggleExpand) {
      onToggleExpand();
    } else {
      setInternalExpanded(!internalExpanded);
    }
  }, [internalExpanded, onToggleExpand]);

  const handleReact = useCallback((reaction) => {
    onReact?.(reaction.key);
    setShowReactionPicker(false);
  }, [onReact]);

  const heartedByMe = likeSummary ? !!likeSummary.likedByMe : userReaction === 'heart';
  const handleQuickReact = useCallback(() => {
    // Quick tap toggles heart reaction
    if (heartedByMe) {
      onReact?.(null); // Remove reaction
    } else {
      onReact?.('heart');
    }
  }, [heartedByMe, onReact]);

  const handleShowPicker = useCallback((event) => {
    // Position picker near the touch point
    setPickerPosition({ top: 100, left: 20 });
    setShowReactionPicker(true);
  }, []);

  const submittingRef = useRef(false);
  const handleSubmitResponse = useCallback(async () => {
    const text = responseText.trim();
    if (!text) return;
    if (onSubmitComment) {
      if (submittingRef.current) return; // a second tap while saving would post it twice
      submittingRef.current = true;
      try {
        const saved = await onSubmitComment(text);
        if (saved) setPostedComments((prev) => [...prev, saved]);
        setResponseText('');
      } catch (e) {
        // Keep the typed words; nothing is lost.
      } finally {
        submittingRef.current = false;
      }
      return;
    }
    onAddResponse?.(text);
    setResponseText('');
  }, [responseText, onAddResponse, onSubmitComment]);

  // Nothing to show if no engagement
  const hasEngagement = totalReactions > 0 || totalResponses > 0;
  
  return (
    <View style={styles.container}>
      {/* 086 final review (FR-039, FR-044): with `likeSummary`, the New Home row -- heart and
          comment icons first, then "N reactions" at 11, named buttons that reach 44. */}
      {likeSummary && !journalFooter ? (
        <View style={styles.collapsedView}>
          {!readOnly && (
            <>
              <TouchableOpacity
                style={styles.newActionButton}
                onPress={handleQuickReact}
                onLongPress={handleShowPicker}
                delayLongPress={300}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={likeSummary.likedByMe ? REMOVE_HEART_LABEL : HEART_LABEL}
              >
                <Ionicons
                  name={likeSummary.likedByMe ? 'heart' : 'heart-outline'}
                  size={20}
                  color={likeSummary.likedByMe ? primaryColor : rowText}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.newActionButton}
                onPress={handleToggle}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={COMMENTS_LABEL}
              >
                <Ionicons name="chatbubble-outline" size={20} color={rowText} />
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity
            style={styles.newCountsRow}
            onPress={handleToggle}
            activeOpacity={0.7}
          >
            {totalReactions > 0 && (
              <Text style={[styles.newCountText, { color: rowText }]}>
                {`${totalReactions} ${totalReactions === 1 ? 'reaction' : 'reactions'}`}
              </Text>
            )}
            {totalResponses > 0 && (
              <View style={styles.newCountItem}>
                <Ionicons name="chatbubble-outline" size={12} color={rowText} />
                <Text style={[styles.newCountText, styles.newCountNumber, { color: rowText }]}>{totalResponses}</Text>
              </View>
            )}
            {hasEngagement && (
              <Ionicons
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={rowText}
                style={styles.expandIcon}
              />
            )}
          </TouchableOpacity>
        </View>
      ) : (
      <View style={styles.collapsedView}>
        {/* Left side - reaction/comment counts */}
        <TouchableOpacity 
          style={styles.countsRow}
          onPress={handleToggle}
          activeOpacity={0.7}
        >
          {totalReactions > 0 && (
            <View style={styles.countItem}>
              {/* Show first 3 reaction types */}
              <View style={styles.reactionStack}>
                {Object.entries(reactions || {})
                  .filter(([_, users]) => Array.isArray(users) && users.length > 0)
                  .slice(0, 3)
                  .map(([key], index) => {
                    const reaction = getReactionByKey(key);
                    return reaction ? (
                      <Text 
                        key={key} 
                        style={[styles.stackedEmoji, { marginLeft: index > 0 ? -4 : 0 }]}
                      >
                        {reaction.emoji}
                      </Text>
                    ) : null;
                  })}
              </View>
              <Text style={[styles.countText, footCount]}>
                {totalReactions}
              </Text>
            </View>
          )}
          
          {totalResponses > 0 && (
            <View style={styles.countItem}>
              <Ionicons name="chatbubble-outline" size={16} color={footIcon} />
              <Text style={[styles.countText, footCount]}>{totalResponses}</Text>
            </View>
          )}
          
          {hasEngagement && (
            <Ionicons 
              name={isExpanded ? "chevron-up" : "chevron-down"} 
              size={16} 
              color={footArrow} 
              style={styles.expandIcon}
            />
          )}
        </TouchableOpacity>

        {/* Right side - quick actions. 102 T020: on the premium footer, the outlined Gallery
            icon comes first (also on a read-only memory, which can still be looked at). */}
        {(!readOnly || typeof journalFooter?.onOpenGallery === 'function') && (
        <View style={styles.actionsRow}>
          {typeof journalFooter?.onOpenGallery === 'function' && (
            <TouchableOpacity
              testID="memory-open-gallery"
              style={footButton}
              onPress={journalFooter.onOpenGallery}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={OPEN_GALLERY_LABEL}
            >
              <Ionicons name="images-outline" size={20} color={footIcon} />
            </TouchableOpacity>
          )}
          {!readOnly && (
          <>
          {/* React button */}
          <TouchableOpacity
            style={footButton}
            onPress={handleQuickReact}
            onLongPress={handleShowPicker}
            delayLongPress={300}
            activeOpacity={0.7}
            {...(journalFooter
              ? { accessibilityRole: 'button', accessibilityLabel: heartedByMe ? REMOVE_HEART_LABEL : HEART_LABEL }
              : null)}
          >
            {userReaction ? (
              <Text style={styles.actionEmoji}>
                {getReactionByKey(userReaction)?.emoji || '❤️'}
              </Text>
            ) : likeSummary?.likedByMe ? (
              // 110 T003: Home's like summary has no emoji, so a liked memory shows the filled heart.
              <Ionicons name="heart" size={20} color={footAccent} />
            ) : (
              <Ionicons name="heart-outline" size={20} color={footIcon} />
            )}
          </TouchableOpacity>

          {/* Comment button */}
          <TouchableOpacity
            style={footButton}
            onPress={handleToggle}
            activeOpacity={0.7}
            {...(journalFooter ? { accessibilityRole: 'button', accessibilityLabel: COMMENTS_LABEL } : null)}
          >
            <Ionicons name="chatbubble-outline" size={20} color={footIcon} />
          </TouchableOpacity>
          </>
          )}
        </View>
        )}
      </View>
      )}

      {/* Expanded view */}
      {isExpanded && (
        <View style={styles.expandedView}>
          {/* Reactions summary */}
          {totalReactions > 0 && (
            <ReactionsSummary reactions={reactions} />
          )}

          {/* 067 T031: offline suppresses the fetch, the comment list, the response box and
              every per-comment control, in favour of a note (Edge Cases: "showing or changing
              comments" need a connection). */}
          {isOffline ? (
            <View style={styles.offlineNote}>
              <Text style={styles.offlineNoteText}>
                A connection is needed to show or change comments.
              </Text>
            </View>
          ) : (
            <>
              {/* Responses/Comments */}
              {displayedComments.length > 0 && (
                <View style={styles.responsesSection}>
                  <Text style={styles.sectionLabel}>Responses</Text>
                  {visibleComments.map((comment, index) => (
                    usingEntryComments ? (
                      <CommentRow
                        key={comment.id || index}
                        comment={comment}
                        entryId={entryId}
                        currentUserId={currentUserId}
                        isOwnMemory={isOwnMemory}
                        readOnly={readOnly}
                        onEdited={handleCommentEdited}
                        onDeleted={handleCommentDeleted}
                        onReply={handleReplyRequested}
                        {...(onSubmitComment ? { roomy: true } : null)}
                      />
                    ) : (
                      <ResponseItem
                        key={comment.id || index}
                        response={comment}
                        onReply={() => {}}
                      />
                    )
                  ))}
                  {totalResponses > 4 && (
                    <TouchableOpacity
                      style={styles.viewAllButton}
                      onPress={onViewAllResponses}
                    >
                      <Text style={[styles.viewAllText, { color: primaryInk }]}>
                        View all {totalResponses} responses
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Response input */}
              {!readOnly && (
              <View style={styles.responseInput}>
                <TextInput
                  testID="response-input"
                  style={styles.responseTextInput}
                  placeholder="Write a response..."
                  placeholderTextColor={palette.textFaint}
                  value={responseText}
                  onChangeText={setResponseText}
                  multiline
                  maxLength={500}
                  autoFocus={replyAutoFocus}
                />
                {responseText.trim().length > 0 && (
                  <TouchableOpacity
                    style={[styles.sendButton, { backgroundColor: footAccent }]}
                    onPress={handleSubmitResponse}
                    {...(onSubmitComment ? { accessibilityRole: 'button', accessibilityLabel: SEND_LABEL, hitSlop: SEND_SLOP } : null)}
                  >
                    <Ionicons name="send" size={16} color={palette.onPrimary} />
                  </TouchableOpacity>
                )}
              </View>
              )}
            </>
          )}
        </View>
      )}

      {/* Reaction Picker Modal */}
      <ReactionPicker
        visible={showReactionPicker}
        onSelect={handleReact}
        onClose={() => setShowReactionPicker(false)}
        currentReaction={userReaction}
        position={pickerPosition}
      />
    </View>
  );
});

const useStyles = makeStyles((p) => ({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.lineSoft,
    marginTop: 8,
  },

  // Collapsed view
  collapsedView: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },

  countsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  countItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },

  reactionStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  stackedEmoji: {
    fontSize: 16,
  },

  countText: {
    fontSize: 14,
    color: p.textSecondary,
    marginLeft: 4,
  },

  expandIcon: {
    marginLeft: 4,
  },

  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  actionButton: {
    padding: 8,
    marginLeft: 8,
  },

  // 086 final review (FR-039, FR-044): the New Home row.
  newActionButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },

  newCountsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minHeight: 44,
    marginLeft: 4,
  },

  newCountItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
  },

  newCountText: {
    fontSize: 11,
  },

  newCountNumber: {
    marginLeft: 3,
  },

  actionEmoji: {
    fontSize: 20,
  },

  // Expanded view
  expandedView: {
    paddingBottom: 8,
  },

  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textSecondary,
    marginBottom: 8,
    marginTop: 8,
  },

  // Reactions summary
  reactionsSummary: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.lineSoft,
  },

  reactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },

  reactionRowEmoji: {
    fontSize: 18,
    marginRight: 8,
  },

  reactionRowNames: {
    fontSize: 14,
    color: p.text,
    flex: 1,
  },

  // Responses section
  responsesSection: {
    paddingVertical: 8,
  },

  responseItem: {
    flexDirection: 'row',
    marginBottom: 12,
  },

  responseAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: p.lineGrey,
  },

  responseContent: {
    flex: 1,
    marginLeft: 8,
  },

  responseBubble: {
    backgroundColor: p.fillComment,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },

  responseName: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textStrong,
    marginBottom: 2,
  },

  responseText: {
    fontSize: 14,
    color: p.textLabel,
    lineHeight: 18,
  },

  responseActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginLeft: 12,
  },

  responseTime: {
    fontSize: 12,
    color: p.textMuted,
    marginRight: 12,
  },

  responseReplyButton: {
    fontSize: 12,
    fontWeight: '600',
    color: p.textSecondary,
  },

  // 067 T031: pencil/trash on a comment, and the in-place Save/Cancel and Yes/No rows under it.
  commentIconButton: {
    marginLeft: 12,
  },

  commentEditInput: {
    fontSize: 14,
    color: p.textStrong,
    marginTop: 2,
    marginBottom: 6,
    padding: 0,
  },

  inlineActionsRow: {
    flexDirection: 'row',
    marginTop: 4,
  },

  inlineActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textSecondary,
    marginRight: 16,
  },

  // 067 T031: shown in place of the comment list and response box while offline.
  offlineNote: {
    paddingVertical: 12,
  },

  offlineNoteText: {
    fontSize: 13,
    color: p.textMuted,
    fontStyle: 'italic',
  },

  viewAllButton: {
    paddingVertical: 8,
  },

  viewAllText: {
    fontSize: 14,
    fontWeight: '500',
  },

  // Response input
  responseInput: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: p.fillComment,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },

  responseTextInput: {
    flex: 1,
    fontSize: 14,
    color: p.textStrong,
    maxHeight: 80,
    paddingVertical: Platform.OS === 'ios' ? 4 : 0,
  },

  sendButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
}));

export default EngagementSection;
