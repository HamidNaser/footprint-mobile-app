/**
 * FamilyOfferScreen (066 T020) -- "Choose": the memories to share with one relative.
 *
 * The author's offered memories (saved to Family, which the relative lacks) come first, ticked;
 * the author's other memories shared with some family come below, unticked. The button shows how
 * many are ticked and cannot be pressed at none. Pages are read on request and ticks survive
 * loading more. Sharing sends the ticked ids in batches of up to 100; the result says how many
 * were shared and how many were not, with Try again for those that were not. Nothing is shared
 * until the button is pressed (FR-012); a page that cannot be read is said so, never drawn as
 * "nothing to choose".
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { getFamilyOfferPage, shareSome, refreshLocalMemories } from '../services/FamilyOfferService';
import { shareFailureWords } from '../components/family/shareFailureWords';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_PAGES = 200; // a sane ceiling on paging through the rest
const memories = (n) => (n === 1 ? '1 memory' : `${n} memories`);

/** A civil date "2026-06-21" read as a day (never through `new Date`, which makes it an instant). */
export function civilLabel(date, precision) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '');
  if (!match) return '';
  const [, y, m, d] = match;
  if (precision === 'year') return y;
  if (precision === 'month') return `${MONTHS[Number(m) - 1]} ${y}`;
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

const failureWords = (status, name) => {
  if (status === 503) return 'Family cannot be read right now. Try again in a moment.';
  if (status === 404) return `${name} is not in your family any more, so there is nothing to share.`;
  return 'Could not load. Check your connection and try again.';
};

export default function FamilyOfferScreen({ navigation, route }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { accessToken } = useAuth();
  const { personId, name, count } = route?.params ?? {};
  // The token changes on every background refresh; reading it through a ref keeps a refresh from
  // re-reading page 1 over the ticks the author has made.
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;

  const [load, setLoad] = useState({ status: 'loading', failure: null });
  const [offered, setOffered] = useState([]);
  const [others, setOthers] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [ticked, setTicked] = useState({}); // entryId -> true
  const [moreFailed, setMoreFailed] = useState(false);
  const [phase, setPhase] = useState('choose'); // choose | busy | shared | problem
  const [result, setResult] = useState({ shared: 0, total: 0, failedIds: [] });
  const [notice, setNotice] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [paging, setPaging] = useState(false); // Show more in flight

  // `replace`: page 1 read again replaces the lists. Either way a memory already seen keeps its
  // tick (or lack of one); only a newly seen offered memory starts ticked.
  const addPage = useCallback((page, replace) => {
    const merge = (list, more) => {
      const seen = new Set(list.map((m) => m.entryId));
      return [...list, ...more.filter((m) => !seen.has(m.entryId))];
    };
    setOffered((list) => merge(replace ? [] : list, page.offered));
    setOthers((list) => merge(replace ? [] : list, page.others));
    setTicked((t) => {
      const next = { ...t };
      page.offered.forEach((m) => { if (!(m.entryId in next)) next[m.entryId] = true; });
      return next;
    });
    setNextCursor(page.nextCursor);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading', failure: null });
    getFamilyOfferPage(personId, null, tokenRef.current)
      .then((page) => { if (alive) { addPage(page, true); setLoad({ status: 'ok', failure: null }); } })
      .catch((error) => { if (alive) setLoad({ status: 'error', failure: error?.status }); });
    return () => { alive = false; };
  }, [personId, attempt, addPage]);

  const loadMore = useCallback(async () => {
    if (paging) return;
    setPaging(true);
    setMoreFailed(false);
    try {
      addPage(await getFamilyOfferPage(personId, nextCursor, tokenRef.current), false);
    } catch {
      setMoreFailed(true);
    } finally {
      setPaging(false);
    }
  }, [personId, nextCursor, addPage, paging]);

  const toggle = useCallback((id) => setTicked((t) => ({ ...t, [id]: !t[id] })), []);
  const ids = [...offered, ...others].map((m) => m.entryId).filter((id) => ticked[id]);
  // Offered memories not loaded yet are ticked too: the author has not unticked what they have not seen.
  // Once every page is read (no cursor) nothing is unseen, whatever the card's count said.
  const unseen = nextCursor ? Math.max((Number.isInteger(count) ? count : 0) - offered.length, 0) : 0;
  const tickedTotal = ids.length + unseen;

  // Share from the chooser: page through the rest first so every offered memory still ticked is sent.
  const shareChosen = useCallback(async () => {
    setPhase('busy');
    setNotice(null);
    let list = ids;
    if (nextCursor) {
      const have = new Set(offered.concat(others).map((m) => m.entryId));
      const extra = [];
      try {
        let cursor = nextCursor;
        const found = [];
        const asked = new Set();
        while (cursor && !asked.has(cursor) && asked.size < MAX_PAGES) {
          asked.add(cursor);
          const page = await getFamilyOfferPage(personId, cursor, tokenRef.current);
          found.push(page);
          cursor = page.nextCursor;
        }
        found.forEach((page) => page.offered.forEach((m) => {
          if (!have.has(m.entryId)) { have.add(m.entryId); extra.push(m.entryId); }
        }));
        found.forEach((page) => addPage({ ...page, nextCursor: null }, false));
      } catch (error) {
        setNotice(shareFailureWords(error, name));
        setPhase('choose');
        return;
      }
      list = [...ids, ...extra];
    }
    if (list.length === 0) {
      setNotice('Nothing left to share.');
      setPhase('choose');
      return;
    }
    await share(list, 0, list.length, true);
  }, [ids, nextCursor, offered, others, personId, addPage, name]); // eslint-disable-line react-hooks/exhaustive-deps

  const share = useCallback(async (list, before, total, already) => {
    if (list.length === 0) return;
    if (!already) setPhase('busy');
    setNotice(null);
    try {
      const out = await shareSome(personId, list, tokenRef.current);
      const shared = before + out.shared;
      setResult({ shared, total, failedIds: out.failedIds });
      setPhase(out.failedIds.length === 0 ? 'shared' : 'problem');
      refreshLocalMemories();
    } catch (error) {
      const got = error?.shared ?? 0;
      if (got > 0) {
        const done = error?.sharedIds;
        setResult({ shared: before + got, total, failedIds: done ? list.filter((id) => !done.includes(id)) : list });
        setPhase('problem');
        refreshLocalMemories();
      } else {
        setNotice(shareFailureWords(error, name));
        setPhase(before > 0 ? 'problem' : 'choose');
      }
    }
  }, [personId, name]);

  const back = () => navigation.goBack();

  const header = (
    <View style={styles.header}>
      <TouchableOpacity testID="choose-back" onPress={back} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={24} color={palette.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Family</Text>
    </View>
  );

  if (load.status !== 'ok') {
    const failed = load.status === 'error';
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {header}
        <View style={styles.centre}>
          <Text style={styles.body}>{failed ? failureWords(load.failure, name) : 'Loading…'}</Text>
          {failed && load.failure !== 404 ? (
            <TouchableOpacity testID="choose-reload" style={styles.button} onPress={() => setAttempt((n) => n + 1)} accessibilityRole="button">
              <Text style={styles.buttonLabel}>Try again</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'shared' || phase === 'problem') {
    const problem = phase === 'problem';
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        {header}
        <View style={styles.content}>
          <View style={problem ? styles.warn : styles.good}>
            <Text style={styles.body}>
              {problem
                ? `Shared ${result.shared} of ${result.total} with ${name}. ${Math.min(result.failedIds.length, result.total - result.shared)} could not be shared.`
                : `Shared ${memories(result.shared)} with ${name}.`}
            </Text>
            {notice ? <Text style={styles.muted}>{notice}</Text> : null}
          </View>
          <View style={styles.actions}>
            {problem ? (
              <TouchableOpacity testID="choose-retry" style={styles.primary} accessibilityRole="button"
                onPress={() => share(result.failedIds, result.shared, result.total)}>
                <Text style={styles.primaryLabel}>Try again</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity testID={problem ? 'choose-close' : 'choose-done'} style={styles.button} accessibilityRole="button" onPress={back}>
              <Text style={styles.buttonLabel}>{problem ? 'Close' : 'Done'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const busy = phase === 'busy';
  const none = tickedTotal === 0;
  const row = (m) => {
    const on = !!ticked[m.entryId];
    return (
      <TouchableOpacity
        key={m.entryId}
        testID={`choose-row-${m.entryId}`}
        style={styles.row}
        onPress={() => toggle(m.entryId)}
        disabled={busy}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
      >
        <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={palette.primary} />
        {m.thumbnailUrl ? <Image source={{ uri: m.thumbnailUrl }} style={styles.thumb} /> : <View style={styles.thumb} />}
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={2}>{m.text?.trim() || 'Memory'}</Text>
          <Text style={styles.muted}>
            {[civilLabel(m.date, m.datePrecision), m.placeName].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {header}
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{`Share with ${name}`}</Text>
        <Text style={styles.muted}>Shared with Family before</Text>
        {offered.length === 0 && others.length === 0 && !nextCursor ? (
          <Text style={styles.body}>Nothing to choose.</Text>
        ) : null}
        {offered.map(row)}
        {unseen > 0 ? <Text style={styles.muted}>{`${unseen} more, all ticked`}</Text> : null}
        {others.length > 0 ? <Text style={styles.sectionLabel}>Others you shared with some family</Text> : null}
        {others.map(row)}
        {moreFailed ? <Text style={styles.muted}>Could not load more. Check your connection and try again.</Text> : null}
        {nextCursor ? (
          <TouchableOpacity testID="choose-more" style={styles.button} onPress={loadMore} disabled={busy || paging} accessibilityRole="button">
            <Text style={styles.buttonLabel}>Show more</Text>
          </TouchableOpacity>
        ) : null}
        {notice ? <Text style={styles.muted}>{notice}</Text> : null}
        <View style={styles.actions}>
          <TouchableOpacity
            testID="choose-share"
            style={none || busy || paging ? styles.primaryOff : styles.primary}
            disabled={none || busy || paging}
            onPress={shareChosen}
            accessibilityRole="button"
          >
            <Text style={styles.primaryLabel}>{busy ? 'Sharing…' : `Share ${tickedTotal}`}</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="choose-cancel" style={styles.button} onPress={back} disabled={busy} accessibilityRole="button">
            <Text style={styles.buttonLabel}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: p.textPaper },
  content: { padding: 16, gap: 10 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: p.textPaper },
  body: { fontSize: 15, color: p.textPaper },
  muted: { fontSize: 13, color: p.textPaperMuted },
  sectionLabel: { marginTop: 8, fontSize: 12, fontWeight: '700', color: p.textPaperMuted, textTransform: 'uppercase' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10,
    backgroundColor: p.card, borderWidth: 1, borderColor: p.line, borderRadius: 12,
  },
  thumb: { width: 56, height: 44, borderRadius: 8, backgroundColor: p.fillSubtle },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: p.textPaper },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  button: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: p.line },
  buttonLabel: { fontSize: 15, fontWeight: '600', color: p.textPaper },
  primary: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: p.primary },
  primaryOff: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, backgroundColor: p.primary, opacity: 0.4 },
  primaryLabel: { fontSize: 15, fontWeight: '600', color: p.onPrimary },
  good: { borderRadius: 12, padding: 14, backgroundColor: p.successTint, borderWidth: 1, borderColor: p.successGreen },
  warn: { borderRadius: 12, padding: 14, backgroundColor: p.warningWash, borderWidth: 1, borderColor: p.warning },
}));
