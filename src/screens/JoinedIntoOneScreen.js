/**
 * JoinedIntoOneScreen (072 T024, screen 17): two boxes the Hub joined into one person, shown as they
 * were and as the result, with "Undo the join" and "Keep it". Opened from the Family screen's notice
 * and from the joined person's menu. `route.params.join` is one `FamilyJoin` of `GET family/joins`.
 * Undo returns both boxes (two taps from the notice, SC-004); Keep only removes the notice.
 */

import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { undoJoin, keepJoin } from '../services/FamilyService';
import { useBusyWhile } from '../services/busyRegistry';
import Avatar from '../components/Avatar';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const OFFLINE_UNDO = 'A connection is needed to undo the join. Nothing was changed.';
const OFFLINE_KEEP = 'A connection is needed to keep it. Nothing was changed.';
const FAILED_UNDO = 'The join was not undone. Nothing was changed; try again.';
const FAILED_KEEP = 'This was not saved. Nothing was changed; try again.';
const ALREADY_UNDONE = 'This join was already undone. Both boxes show again.';

function Box({ testID, box, viewerId, extra }) {
  const styles = useStyles();
  if (!box) return null;
  const adder = box.ownerId && box.ownerId === viewerId ? 'you' : box.addedByName;
  const lines = [
    box.birthYear ? `Born ${box.birthYear}` : null,
    box.deathYear ? `Died ${box.deathYear}` : (box.hasDied ? 'Has died' : null),
    box.hasAccount ? 'Has an account' : (adder ? `Added by ${adder}, no account` : 'No account'),
  ].filter(Boolean);
  return (
    <View testID={testID} style={styles.box}>
      <Avatar src={box.avatarUrl} name={box.name} size={44} />
      <Text style={styles.boxName}>{box.name}</Text>
      {lines.map((l) => <Text key={l} style={styles.boxLine}>{l}</Text>)}
      {extra ? <Text style={styles.boxTag}>{extra}</Text> : null}
    </View>
  );
}

export default function JoinedIntoOneScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { user, accessToken } = useAuth();
  const join = route?.params?.join;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useBusyWhile(busy);

  const run = useCallback(async (action, texts) => {
    if (!join || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await action(accessToken, join.id);
      navigation.goBack();
    } catch (err) {
      setBusy(false);
      if (err?.offline) setMessage(texts.offline);
      else if (err?.status === 409 && texts.conflict) setMessage(texts.conflict);
      else setMessage(texts.failed);
    }
  }, [join, busy, accessToken, navigation]);

  const handleUndo = useCallback(() => run(undoJoin, { offline: OFFLINE_UNDO, failed: FAILED_UNDO }), [run]);
  const handleKeep = useCallback(() => run(keepJoin, { offline: OFFLINE_KEEP, failed: FAILED_KEEP, conflict: ALREADY_UNDONE }), [run]);

  const result = join?.result;
  const resultBox = result ? {
    name: result.name, birthYear: result.birthYear, deathYear: result.deathYear, hasDied: result.hasDied,
    hasAccount: result.hasAccount, avatarUrl: result.avatarUrl,
  } : join?.keep;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity testID="joined-back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Joined into one person</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Two boxes in your family were the same person, so FootPrint joined them. Same name, same birth year, same family.
        </Text>
        <View style={styles.boxes}>
          <View style={styles.originals}>
            <Box testID="joined-keep" box={join?.keep} viewerId={user?.id} />
            <Box testID="joined-absorbed" box={join?.absorbed} viewerId={user?.id} />
          </View>
          <Ionicons name="arrow-forward" size={20} color={palette.textMuted} />
          <Box testID="joined-result" box={resultBox} viewerId={user?.id} extra="One person" />
        </View>
        <Text style={styles.note}>
          Joined by mistake? Undo puts the two boxes back as they were. You can undo any time from the person's page.
        </Text>
        {!!message && <Text testID="joined-error" style={styles.error}>{message}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity testID="joined-undo" accessibilityRole="button" accessibilityLabel="Undo the join"
          style={[styles.footerButton, styles.undo]} disabled={busy} onPress={handleUndo}>
          <Text style={styles.undoText}>Undo the join</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="joined-keep-it" accessibilityRole="button" accessibilityLabel="Keep it"
          style={[styles.footerButton, styles.keep]} disabled={busy} onPress={handleKeep}>
          {busy ? <ActivityIndicator color={palette.onPrimary} /> : <Text style={styles.keepText}>Keep it</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: p.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line,
  },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textStrong },
  content: { padding: 16, paddingBottom: 40 },
  intro: { fontSize: 14, color: p.textMuted, lineHeight: 20 },
  boxes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 16 },
  originals: { flex: 1, gap: 8 },
  box: {
    flex: 1, alignItems: 'center', gap: 4, padding: 12, backgroundColor: p.card, borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: p.lineInputIos,
  },
  boxName: { fontSize: 15, fontWeight: '700', color: p.textStrong, marginTop: 4 },
  boxLine: { fontSize: 12, color: p.textMuted, textAlign: 'center' },
  boxTag: { fontSize: 11, fontWeight: '600', color: p.textMuted, marginTop: 4 },
  note: { fontSize: 13, color: p.textMuted, marginTop: 20, lineHeight: 18, textAlign: 'center' },
  error: { fontSize: 14, color: p.danger, marginTop: 14 },
  footer: {
    flexDirection: 'row', gap: 12, padding: 16, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line,
  },
  footerButton: { flex: 1, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  undo: { borderWidth: StyleSheet.hairlineWidth, borderColor: p.lineInputIos, backgroundColor: p.card },
  undoText: { fontSize: 17, color: p.textStrong },
  keep: { backgroundColor: p.primary },
  keepText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
}));
