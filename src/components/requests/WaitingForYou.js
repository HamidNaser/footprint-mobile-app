/**
 * WaitingForYou (039 T023, FR-026a/b) -- the top of Home -> Suggestions: confirmed notes, then the
 * newest two waiting requests answerable in place, then "See all n" opening Requests.
 *
 * Reads `GET requests/summary` once on mount. Absent (renders nothing) when nothing waits and no
 * note is due -- and when the summary cannot be read: it fails closed, never a made-up list.
 * An answered card leaves at once and the summary is read again; an answer the server did not
 * take keeps the card and says so.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { block, dismissNote, getSummary, respondFamily, respondFriend } from '../../services/RequestsService';
import RequestCard from './RequestCard';
import { checkInvitation } from './blockRules';
import ConfirmedNote from './ConfirmedNote';
import { WAITING_FOR_YOU_TITLE, seeAll } from './requestsWording';

export default function WaitingForYou({ accessToken, onSeeAll }) {
  const [summary, setSummary] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const [blockFailedId, setBlockFailedId] = useState(null);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const result = await getSummary(accessToken);
      if (mounted.current && mine === ticket.current) setSummary(result);
    } catch {
      if (mounted.current && mine === ticket.current) setSummary(null);
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  const answer = useCallback(async (item, body) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    try {
      const respond = item.kind === 'family' ? respondFamily : respondFriend;
      await respond(item.id, body, accessToken);
      if (!mounted.current) return;
      setSummary((prev) => (prev ? {
        ...prev,
        waitingCount: Math.max(0, prev.waitingCount - 1),
        newest: prev.newest.filter((n) => n.id !== item.id),
      } : prev));
      load();
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) {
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

  if (!summary) return null;
  // Only plain requests have a card yet; the other types get theirs in later tasks.
  const cards = summary.newest.filter((n) => !n.type || n.type === 'request').slice(0, 2);
  if (summary.waitingCount <= 0 && cards.length === 0 && summary.confirmedNotes.length === 0) return null;

  return (
    <View style={styles.container} testID="waiting-for-you">
      {summary.confirmedNotes.map((note) => (
        <ConfirmedNote key={note.linkId} note={note} onDismiss={dismiss} />
      ))}
      {cards.length > 0 && (
        <>
          <Text style={styles.title}>{WAITING_FOR_YOU_TITLE}</Text>
          {cards.map((item) => (
            <RequestCard
              key={item.id}
              item={item}
              busy={busyId === item.id}
              failed={failedId === item.id}
              onConfirm={(body) => answer(item, body)}
              onDecline={() => answer(item, { accept: false })}
              onBlock={() => blockSender(item)}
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
  seeAll: { fontSize: 15, fontWeight: '600', color: '#4361ee', paddingVertical: 8, marginBottom: 8 },
});
