/**
 * 086 T007: the heart and the comment box on the New Home's memories (research R1, FR-008).
 *
 * Home does not share the Journal's handlers: those find the memory by an `id` no production
 * memory carries, so they land on the first card on screen (R1). This acts on `entry.serverId`.
 *
 * - **Heart**: the Journal's rule -- no reaction key, or `heart` on a memory already liked, is an
 *   unlike; any other choice is stored as a like (`ReactionsApi`). The memory's `likeSummary`
 *   changes at once through `update` and is put back if the request fails. While one heart is in
 *   flight for a memory, another tap on it is ignored, so two quick taps never cross and the
 *   count is never left wrong. A heart never rejects: a failure is the rollback.
 * - **Comment**: `CommentsApi.addComment` with the trimmed words. On success the memory's
 *   `responsesCount` (the adapted name of the server's `commentsCount`, which the card reads) goes
 *   up by one and the saved comment is returned; on failure the promise rejects, so the card keeps
 *   the words.
 * - **Comment deleted** (final review, I1): `commentDeleted(entry)` lowers the memory's
 *   `responsesCount` by one (never below zero), once the card has deleted one of its comments.
 * - **Read-only** memories (`entry.readOnly === true`, a kept memory of a past connection) and
 *   memories with no server id are left alone: no request, no change. A comment on one rejects.
 *
 * @param {{ update: (serverId: string, patch: object|Function) => void }} options
 *   `update` from `useHomeTimeline`.
 * @returns {{ heart: (entry: object, reactionKey: string|null) => Promise<void>,
 *   comment: (entry: object, text: string) => Promise<object>, commentDeleted: (entry: object) => void }}
 */
import { useCallback, useMemo, useRef } from 'react';
import { ReactionsApi } from '../../api/ReactionsApi';
import { CommentsApi } from '../../api/CommentsApi';

/** The memory's server id when it may be engaged with, else null. */
function engageableId(entry) {
  if (!entry || entry.readOnly === true) return null;
  const id = entry.serverId;
  if (typeof id !== 'string' || id.length === 0 || id.startsWith('local_')) return null;
  return id;
}

export function useMemoryEngagement({ update } = {}) {
  const updateRef = useRef(update);
  updateRef.current = update;
  /** Server ids with a heart request in flight. */
  const heartsInFlight = useRef(new Set());

  const heart = useCallback(async (entry, reactionKey) => {
    const serverId = engageableId(entry);
    if (!serverId || heartsInFlight.current.has(serverId)) return;

    const before = {
      likes: Number(entry.likeSummary?.likes) || 0,
      likedByMe: entry.likeSummary?.likedByMe === true,
    };
    const unlike = reactionKey == null || (reactionKey === 'heart' && before.likedByMe);
    const likedByMe = !unlike;
    const likes = Math.max(0, before.likes + (likedByMe ? 1 : 0) - (before.likedByMe ? 1 : 0));

    heartsInFlight.current.add(serverId);
    updateRef.current?.(serverId, { likeSummary: { likes, likedByMe } });
    try {
      if (unlike) await ReactionsApi.unlikeEntry(serverId);
      else await ReactionsApi.likeEntry(serverId);
    } catch (error) {
      updateRef.current?.(serverId, { likeSummary: before });
    } finally {
      heartsInFlight.current.delete(serverId);
    }
  }, []);

  const comment = useCallback(async (entry, text) => {
    const serverId = engageableId(entry);
    if (!serverId) throw new Error('This memory cannot take a comment');
    const words = typeof text === 'string' ? text.trim() : '';
    if (!words) throw new Error('A comment needs some words');

    const saved = await CommentsApi.addComment(serverId, words);
    updateRef.current?.(serverId, (current) => ({
      responsesCount: (Number(current?.responsesCount) || 0) + 1,
    }));
    return saved;
  }, []);

  const commentDeleted = useCallback((entry) => {
    const serverId = typeof entry?.serverId === 'string' && entry.serverId.length > 0 ? entry.serverId : null;
    if (!serverId) return;
    updateRef.current?.(serverId, (current) => ({
      responsesCount: Math.max(0, (Number(current?.responsesCount) || 0) - 1),
    }));
  }, []);

  return useMemo(() => ({ heart, comment, commentDeleted }), [heart, comment, commentDeleted]);
}

export default useMemoryEngagement;
