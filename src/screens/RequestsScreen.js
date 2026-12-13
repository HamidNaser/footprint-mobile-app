/**
 * RequestsScreen (039 T024, FR-027) -- Requests: For you · Sent · Declined.
 *
 * "For you" lists every waiting request (`GET requests/waiting`) as a RequestCard, answerable in
 * place. Other waiting item types get their cards in later tasks; until then they are not shown.
 * Sent and Declined are filled by T028: they show their segment and an empty placeholder.
 * Fails closed: a list that cannot be read says so, and is never shown as an empty list.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { getWaiting, respondFamily, respondFriend } from '../services/RequestsService';
import RequestCard from '../components/requests/RequestCard';
import {
  BACK_LABEL,
  DECLINED_EMAIL_LINE,
  NOTHING_DECLINED_TEXT,
  NOTHING_SENT_TEXT,
  NOTHING_WAITING_TEXT,
  REQUESTS_LOAD_FAILED_TEXT,
  REQUESTS_PRIVACY_LINE,
  REQUESTS_TITLE,
  RETRY_BUTTON,
  SEGMENT_DECLINED,
  SEGMENT_SENT,
  segmentForYou,
} from '../components/requests/requestsWording';

const PRIMARY_COLOR = '#4361ee';
const TEXT_MUTED = '#64748b';
const isCarded = (item) => !item.type || item.type === 'request';

export default function RequestsScreen({ navigation }) {
  const { accessToken } = useAuth();
  const [tab, setTab] = useState('forYou');
  const [items, setItems] = useState(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const mounted = useRef(true);
  const ticket = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    try {
      const list = await getWaiting(accessToken);
      if (mounted.current && mine === ticket.current) { setItems(list); setFailed(false); }
    } catch {
      if (mounted.current && mine === ticket.current) { setItems(null); setFailed(true); }
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  const answer = useCallback(async (item, body) => {
    if (busyId) return;
    setBusyId(item.id);
    setFailedId(null);
    const leave = () => setItems((prev) => (prev ? prev.filter((n) => n.id !== item.id) : prev));
    try {
      const respond = item.kind === 'family' ? respondFamily : respondFriend;
      await respond(item.id, body, accessToken);
      if (mounted.current) leave();
    } catch (err) {
      if (!mounted.current) return;
      if (err?.status === 404) { leave(); load(); } else setFailedId(item.id);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId, load]);

  const cards = (items || []).filter(isCarded);

  const segments = [
    ['forYou', segmentForYou(cards.length)],
    ['sent', SEGMENT_SENT],
    ['declined', SEGMENT_DECLINED],
  ];

  const renderForYou = () => {
    if (failed) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{REQUESTS_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={load} accessibilityRole="button" testID="requests-retry">
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (items === null) return null;
    if (cards.length === 0) return <Text style={styles.empty}>{NOTHING_WAITING_TEXT}</Text>;
    return cards.map((item) => (
      <RequestCard
        key={item.id}
        item={item}
        busy={busyId === item.id}
        failed={failedId === item.id}
        onConfirm={(body) => answer(item, body)}
        onDecline={() => answer(item, { accept: false })}
      />
    ));
  };

  return (
    <SafeAreaView style={styles.container} testID="requests-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={BACK_LABEL} testID="requests-back">
          <Ionicons name="chevron-back" size={26} color={PRIMARY_COLOR} />
        </TouchableOpacity>
        <Text style={styles.title}>{REQUESTS_TITLE}</Text>
      </View>
      <View style={styles.segments}>
        {segments.map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.segment, tab === key && styles.segmentActive]}
            onPress={() => setTab(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            testID={`requests-tab-${key === 'forYou' ? 'for-you' : key}`}
          >
            <Text style={[styles.segmentText, tab === key && styles.segmentTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>{REQUESTS_PRIVACY_LINE}</Text>
        {tab === 'forYou' && renderForYou()}
        {tab === 'sent' && <Text style={styles.empty}>{NOTHING_SENT_TEXT}</Text>}
        {tab === 'declined' && (
          <>
            <Text style={styles.empty}>{NOTHING_DECLINED_TEXT}</Text>
            <Text style={styles.muted}>{DECLINED_EMAIL_LINE}</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f7' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a2e', marginLeft: 4 },
  segments: { flexDirection: 'row', marginHorizontal: 16, backgroundColor: '#e5e7eb', borderRadius: 10, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
  segmentActive: { backgroundColor: '#fff' },
  segmentText: { fontSize: 14, color: TEXT_MUTED, fontWeight: '500' },
  segmentTextActive: { color: '#1a1a2e', fontWeight: '700' },
  body: { padding: 16 },
  muted: { fontSize: 13, color: TEXT_MUTED, marginBottom: 12 },
  empty: { fontSize: 15, color: TEXT_MUTED, textAlign: 'center', marginVertical: 24 },
  center: { alignItems: 'center', marginVertical: 24 },
  link: { fontSize: 15, fontWeight: '600', color: PRIMARY_COLOR, paddingVertical: 8 },
});
