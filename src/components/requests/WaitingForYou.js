/**
 * WaitingForYou (039 T023, FR-026a/b; 053 T010, R9) -- the top of Home -> Suggestions: confirmed
 * notes, then the newest waiting requests answerable in place -- Family and Friends' own, and
 * since 053 the Hub's own memory-request questions beside them -- under one combined heading and
 * one combined count, then "See all n" opening Requests.
 *
 * Reads `GET requests/summary` (Users) and `GET memory-requests?type=received` (Hub, via
 * `useMemoryQuestionsSummary`) independently -- neither calls the other (R9). Each fails closed
 * on its own: a source that cannot be read draws nothing into the heading's count or the list,
 * but says so with its own Try again, while the *other* source still draws normally -- a Hub
 * outage never blanks the Family/Friends half, and the reverse.
 *
 * The heading carries the combined count: "Waiting for you (4)" (US9). An answered Family/Friends
 * card leaves at once and the Users summary is read again; a Hub question's Not now leaves at once
 * and reverts, with a per-card failed notice, if the server refuses it. Answer on a Hub question
 * opens `PlaceMemoryScreen` locked to the asker (053 T011): this component has no navigation of
 * its own, so `onAnswerQuestion` is the caller's (Home, by way of `SuggestionsView`) -- its own
 * card leaves "pending" on its own once `useMemoryQuestionsSummary` re-reads, which it does on
 * `notifyWaitingChanged` as well as on mount.
 *
 * `colours` (086 T021, FR-041; optional): the New frame's panel set, passed to every
 * `RequestCard` and `MemoryQuestionCard`; the heading takes its `text`, the notes and failure
 * lines its `text` at 75%. Absent: today's look. Links (Try again, See all) keep today's colour.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';
import { block, changeMyWord, confirmClaim, confirmProposal, declineProposal, dismissNote, getSummary, letGo, rejectClaim, respondFamily, respondFriend } from '../../services/RequestsService';
import { useMemoryQuestionsSummary } from '../../hooks/useMemoryQuestionsSummary';
import RequestCard from './RequestCard';
import MemoryQuestionCard from './MemoryQuestionCard';
import { checkInvitation } from './blockRules';
import ConfirmedNote from './ConfirmedNote';
import { RETRY_BUTTON, WAITING_FOR_YOU_TITLE, WAITING_LOAD_FAILED_TEXT, seeAll, waitingForYouHeading, willBeAskedToAgree } from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';
import { colouredStyles } from './RequestCard';

// How many of each source's own cards show inline before "See all" -- the same "newest two" shape
// 039 already uses for the Users side, carried over to the Hub side so neither source crowds the
// other off Home.
const INLINE_LIMIT = 2;

export default function WaitingForYou({ accessToken, onSeeAll, onAnswerQuestion, colours }) {
  const styles = useStyles();
  const nl = colouredStyles(colours);
  const [summary, setSummary] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const [blockFailedId, setBlockFailedId] = useState(null);
  const [wordRequiredId, setWordRequiredId] = useState(null); // a word change whose answer needs my own word (T056)
  const [agreeNotes, setAgreeNotes] = useState([]); // answered, now waiting on the sender (FR-013)
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  // The Hub's own memory-request questions (053, R9) -- its own fetch, its own failure, never
  // routed through the Users summary above.
  const hub = useMemoryQuestionsSummary(accessToken);

  const load = useCallback(async (keepNotes = false) => {
    if (keepNotes !== true) setAgreeNotes([]);
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const result = await getSummary(accessToken);
      if (mounted.current && mine === ticket.current) { setSummary(result); setLoadFailed(false); }
    } catch {
      if (mounted.current && mine === ticket.current) { setSummary(null); setLoadFailed(true); }
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  const answer = useCallback(async (item, body) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    try {
      let result;
      if (item.type === 'claim') {
        // Yes, that's them (body) or Not them (accept: false): the inviter's two answers (T065). A rejected person is never told.
        result = body?.accept === false ? await rejectClaim(item.id, accessToken) : await confirmClaim(item.id, body, accessToken);
      } else if (item.type === 'word_change') {
        // Confirm (a body, my own word once it was asked for) or Decline (accept: false): the other person's proposal (T056). item.id is the link.
        result = body?.accept === false ? await declineProposal(item.id, accessToken) : await confirmProposal(item.id, body, accessToken);
      } else if (item.type === 'counter_question') {
        // Change my word (body is the word) or Withdraw request (no body): the sender's two answers (T044).
        result = body ? await changeMyWord(item.id, body, accessToken) : await letGo(item.id, accessToken);
      } else {
        result = await (item.kind === 'family' ? respondFamily : respondFriend)(item.id, body, accessToken);
      }
      if (!mounted.current) return;
      if (result?.status === 'awaiting_sender') {
        setAgreeNotes((prev) => [...prev, { id: item.id, name: item.from?.name }]);
      }
      setSummary((prev) => (prev ? {
        ...prev,
        waitingCount: Math.max(0, prev.waitingCount - 1),
        newest: prev.newest.filter((n) => n.id !== item.id),
      } : prev));
      load(true);
    } catch (err) {
      if (!mounted.current) return;
      if (item.type === 'word_change' && err?.status === 400 && err?.code === 'word_required') {
        // Their word no longer fits mine: the card asks for my own word, nothing changed.
        setWordRequiredId(item.id);
      } else if (err?.status === 404) {
        // Gone (withdrawn, absorbed or blocked): the card cannot be answered any more.
        setSummary((prev) => (prev ? { ...prev, newest: prev.newest.filter((n) => n.id !== item.id) } : prev));
        load();
      } else {
        setFailedId(item.id);
      }
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId, load]);

  // Block (T034, FR-022): the sender is blocked; the card leaves and the summary is read again.
  const blockSender = useCallback(async (item) => {
    if (busyId) return;
    setBusyId(item.id);
    setBlockFailedId(null);
    try {
      await block(item.from?.userId, accessToken);
      await clearFamilyTreeCache(); // 048 FR-017
      if (!mounted.current) return;
      setSummary((prev) => (prev ? {
        ...prev,
        waitingCount: Math.max(0, prev.waitingCount - 1),
        newest: prev.newest.filter((n) => n.id !== item.id),
      } : prev));
      load();
    } catch {
      if (mounted.current) setBlockFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId, load]);

  const dismiss = useCallback(async (note) => {
    setSummary((prev) => (prev ? { ...prev, confirmedNotes: prev.confirmedNotes.filter((n) => n.linkId !== note.linkId) } : prev));
    try {
      await dismissNote(note.linkId, accessToken);
    } catch {
      if (mounted.current) load();
    }
  }, [accessToken, load]);

  // Still waiting on the very first read of both sources, with no failure yet to report either:
  // nothing to draw, so draw nothing (the pre-053 behaviour, carried over).
  if (!summary && !loadFailed && hub.status === 'loading') return null;

  const usersReady = !!summary;
  const usersFailed = !usersReady && loadFailed;
  const hubFailed = hub.status === 'failed';
  // Requests, counter-questions, word changes and claims have a card; the other types get theirs in later tasks.
  const userCards = usersReady
    ? summary.newest.filter((n) => !n.type || n.type === 'request' || n.type === 'counter_question' || n.type === 'word_change' || n.type === 'claim').slice(0, INLINE_LIMIT)
    : [];
  const hubCards = hub.pending.slice(0, INLINE_LIMIT);
  // The combined count (R9): each source contributes only while it is actually readable, never a
  // guess carried over from a stale or failed read.
  const combinedCount = (usersReady ? summary.waitingCount : 0) + hub.pendingCount;
  const shownCount = userCards.length + hubCards.length;
  const hasHeading = userCards.length > 0 || hubCards.length > 0;
  // Nothing drew a heading of its own (no cards from either source) but at least one side has
  // something to report: the plain title, same as the pre-053 fully-failed view, rather than a
  // combined count of zero that would say nothing waits while a source could not even be checked.
  const showPlainTitle = !hasHeading && (usersFailed || hubFailed);

  const nothingAtAll = usersReady && !usersFailed
    && summary.waitingCount <= 0 && userCards.length === 0 && summary.confirmedNotes.length === 0 && agreeNotes.length === 0
    && !hubFailed && hubCards.length === 0;
  if (nothingAtAll) return null;

  // Nothing at all to draw but a failure (the pre-053 shape, kept exactly: its own root testID,
  // not nested inside "waiting-for-you" -- a caller that checks for one finding neither is how
  // "nothing rendered at all" is told apart from "the normal view, empty").
  if (showPlainTitle) {
    return (
      <View style={styles.container} testID="waiting-for-you-failed">
        <Text style={[styles.title, nl?.text]}>{WAITING_FOR_YOU_TITLE}</Text>
        {usersFailed && (
          <>
            <Text style={[styles.failedText, nl?.quiet]}>{WAITING_LOAD_FAILED_TEXT}</Text>
            <TouchableOpacity onPress={() => load()} accessibilityRole="button" testID="waiting-for-you-retry">
              <Text style={styles.seeAll}>{RETRY_BUTTON}</Text>
            </TouchableOpacity>
          </>
        )}
        {hubFailed && (
          <>
            <Text style={[styles.failedText, nl?.quiet]}>{WAITING_LOAD_FAILED_TEXT}</Text>
            <TouchableOpacity onPress={hub.refresh} accessibilityRole="button" testID="waiting-for-you-hub-retry">
              <Text style={styles.seeAll}>{RETRY_BUTTON}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container} testID="waiting-for-you">
      {usersReady && summary.confirmedNotes.map((note) => (
        <ConfirmedNote key={note.linkId} note={note} onDismiss={dismiss} />
      ))}
      {agreeNotes.map((n) => (
        <Text key={n.id} style={[styles.agree, nl?.quiet]} testID={`request-agree-${n.id}`}>{willBeAskedToAgree(n.name)}</Text>
      ))}
      {hasHeading && <Text style={[styles.title, nl?.text]}>{waitingForYouHeading(combinedCount)}</Text>}
      {userCards.map((item) => (
        <RequestCard
          key={item.id}
          item={item}
          busy={busyId === item.id}
          failed={failedId === item.id}
          onConfirm={(body) => answer(item, body)}
          onDecline={() => answer(item, { accept: false })}
          onWithdraw={() => answer(item, null)}
          wordRequired={wordRequiredId === item.id}
          onBlock={item.type === 'counter_question' ? undefined : () => blockSender(item)}
          blockFailed={blockFailedId === item.id}
          checkInvitation={() => checkInvitation(accessToken)}
          colours={colours}
        />
      ))}
      {hubCards.map((item) => (
        <MemoryQuestionCard
          key={item.id}
          item={item}
          busy={hub.busyId === item.id}
          failed={hub.failedId === item.id}
          onAnswer={onAnswerQuestion}
          onNotNow={() => hub.sayNotNow(item)}
          colours={colours}
        />
      ))}
      {usersFailed && (
        <View testID="waiting-for-you-failed">
          <Text style={[styles.failedText, nl?.quiet]}>{WAITING_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={() => load()} accessibilityRole="button" testID="waiting-for-you-retry">
            <Text style={styles.seeAll}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      )}
      {hubFailed && (
        <View testID="waiting-for-you-hub-failed">
          <Text style={[styles.failedText, nl?.quiet]}>{WAITING_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={hub.refresh} accessibilityRole="button" testID="waiting-for-you-hub-retry">
            <Text style={styles.seeAll}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      )}
      {combinedCount > shownCount && (
        <TouchableOpacity onPress={() => onSeeAll?.()} accessibilityRole="button" testID="waiting-see-all">
          <Text style={styles.seeAll}>{seeAll(combinedCount)}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: { marginBottom: 8 },
  title: { fontSize: 16, fontWeight: '700', color: p.textInk, marginBottom: 8 },
  agree: { fontSize: 14, color: p.textSlateMuted, marginBottom: 8 },
  failedText: { fontSize: 14, color: p.textSlateMuted },
  seeAll: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 8, marginBottom: 8 },
}));
