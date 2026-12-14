/**
 * WaitingForYou (039 T023, FR-026a/b) -- the top of Home -> Suggestions: confirmed notes, then the
 * newest two waiting requests answerable in place, then "See all n" opening Requests.
 *
 * Reads `GET requests/summary` once on mount. Absent (renders nothing) when nothing waits and no
 * note is due. When the summary cannot be read it fails closed: no list, but a line saying it couldn't be
 * loaded with Try again (US9.2) -- never a made-up list, never a silently missing section. The heading
 * carries the count: "Waiting for you (4)" (US9).
 * An answered card leaves at once and the summary is read again; an answer the server did not
 * take keeps the card and says so.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';
import { block, changeMyWord, confirmClaim, confirmProposal, declineProposal, dismissNote, getSummary, letGo, rejectClaim, respondFamily, respondFriend } from '../../services/RequestsService';
import RequestCard from './RequestCard';
import { checkInvitation } from './blockRules';
import ConfirmedNote from './ConfirmedNote';
import { RETRY_BUTTON, WAITING_FOR_YOU_TITLE, WAITING_LOAD_FAILED_TEXT, seeAll, waitingForYouHeading, willBeAskedToAgree } from './requestsWording';

export default function WaitingForYou({ accessToken, onSeeAll }) {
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

  if (!summary) {
    if (!loadFailed) return null;
    return (
      <View style={styles.container} testID="waiting-for-you-failed">
        <Text style={styles.title}>{WAITING_FOR_YOU_TITLE}</Text>
        <Text style={styles.failedText}>{WAITING_LOAD_FAILED_TEXT}</Text>
        <TouchableOpacity onPress={() => load()} accessibilityRole="button" testID="waiting-for-you-retry">
          <Text style={styles.seeAll}>{RETRY_BUTTON}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  // Requests, counter-questions, word changes and claims have a card; the other types get theirs in later tasks.
  const cards = summary.newest.filter((n) => !n.type || n.type === 'request' || n.type === 'counter_question' || n.type === 'word_change' || n.type === 'claim').slice(0, 2);
  if (summary.waitingCount <= 0 && cards.length === 0 && summary.confirmedNotes.length === 0 && agreeNotes.length === 0) return null;

  return (
    <View style={styles.container} testID="waiting-for-you">
      {summary.confirmedNotes.map((note) => (
        <ConfirmedNote key={note.linkId} note={note} onDismiss={dismiss} />
      ))}
      {agreeNotes.map((n) => (
        <Text key={n.id} style={styles.agree} testID={`request-agree-${n.id}`}>{willBeAskedToAgree(n.name)}</Text>
      ))}
      {cards.length > 0 && (
        <>
          <Text style={styles.title}>{waitingForYouHeading(summary.waitingCount)}</Text>
          {cards.map((item) => (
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
            />
          ))}
          {summary.waitingCount > 2 && (
            <TouchableOpacity onPress={() => onSeeAll?.()} accessibilityRole="button" testID="waiting-see-all">
              <Text style={styles.seeAll}>{seeAll(summary.waitingCount)}</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 8 },
  title: { fontSize: 16, fontWeight: '700', color: '#1a1a2e', marginBottom: 8 },
  agree: { fontSize: 14, color: '#64748b', marginBottom: 8 },
  failedText: { fontSize: 14, color: '#64748b' },
  seeAll: { fontSize: 15, fontWeight: '600', color: '#4361ee', paddingVertical: 8, marginBottom: 8 },
});
