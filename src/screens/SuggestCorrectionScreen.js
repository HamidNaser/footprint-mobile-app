/**
 * SuggestCorrectionScreen (072 T027, screen 19) -- "Suggest a correction" to a box someone else added.
 *
 * Only the person who added a hand-made box may edit it (FR-011); anyone else sends the adder a suggestion
 * from here, and the box is unchanged until the adder accepts (US7.2). The adder answers in Requests, and the
 * sender reads the answer there too -- nothing is pushed.
 *
 * Params: `box: { id, name, birthYear, deathYear, hasDied, addedByName }` -- the box as the sender sees it now.
 * Only fields that differ from it are sent. A failed send keeps everything typed and says why: already sent
 * and waiting (409), a connection is needed (offline), or the server's own words (400).
 */
import React, { useState, useCallback } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { suggestCorrection } from '../services/FamilyService';
import { useBusyWhile } from '../services/busyRegistry';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const YEAR_MESSAGE = 'Years are four digits, like 1952.';
const OFFLINE_MESSAGE = 'A connection is needed to send this. Nothing you typed is lost.';
const FAILED_MESSAGE = 'This was not sent. Try again; nothing you typed is lost.';

const yearOf = (text) => {
  const t = String(text ?? '').trim();
  if (!t) return { empty: true };
  return /^\d{4}$/.test(t) ? { value: Number(t) } : { bad: true };
};

export default function SuggestCorrectionScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken } = useAuth();
  const box = route?.params?.box ?? {};
  const adder = box.addedByName || 'the person who added it';
  const [name, setName] = useState(box.name ?? '');
  const [birthYear, setBirthYear] = useState(box.birthYear ? String(box.birthYear) : '');
  const [deathYear, setDeathYear] = useState(box.deathYear ? String(box.deathYear) : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useBusyWhile(name !== (box.name ?? '') || birthYear !== (box.birthYear ? String(box.birthYear) : '')
    || deathYear !== (box.deathYear ? String(box.deathYear) : '') || !!reason, 'typing');

  // What differs from the box now. A year left empty is "no change", not "remove it".
  const born = yearOf(birthYear);
  const died = yearOf(deathYear);
  const changes = {};
  if (name.trim() && name.trim() !== (box.name ?? '')) changes.name = name.trim();
  if (born.value !== undefined && born.value !== (box.birthYear || 0)) changes.birthYear = born.value;
  if (died.value !== undefined && died.value !== (box.deathYear || 0)) changes.deathYear = died.value;
  const canSend = !busy && Object.keys(changes).length > 0;
  // A year that is not four digits says so as it is typed, rather than leaving Send quietly doing nothing.
  const yearProblem = born.bad || died.bad;

  const handleSend = useCallback(async () => {
    setError('');
    if (born.bad || died.bad) { setError(YEAR_MESSAGE); return; }
    setBusy(true);
    try {
      await suggestCorrection(accessToken, box.id, { changes, reason });
      navigation.goBack();
    } catch (err) {
      if (err?.offline) setError(OFFLINE_MESSAGE);
      else if (err?.status === 409 && err.reason === 'pending') {
        setError(`You already sent a suggestion for this box. It is waiting for ${adder} to answer.`);
      } else if (err?.status === 400 && err.detail) setError(err.detail);
      else setError(FAILED_MESSAGE);
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, box.id, name, birthYear, deathYear, reason, adder, navigation]);

  return (
    <SafeAreaView style={styles.container} testID="suggest-correction-screen">
      <View style={styles.header}>
        <TouchableOpacity testID="suggest-back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Suggest a correction</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>
          {`${box.name || 'This person'} was added by ${adder}, so ${adder} decides what is written on the box. Tell them what looks wrong and they can accept or decline.`}
        </Text>

        <Text style={styles.label}>{`Name (now ${box.name ?? ''})`}</Text>
        <TextInput testID="suggest-name" style={styles.input} accessibilityLabel="Name" placeholderTextColor={palette.textFaint}
          value={name} onChangeText={setName} editable={!busy} />

        <Text style={styles.label}>{`Born (now ${box.birthYear || 'not set'})`}</Text>
        <TextInput testID="suggest-birth-year" style={styles.input} accessibilityLabel="Born (year)" keyboardType="number-pad"
          maxLength={4} placeholderTextColor={palette.textFaint} value={birthYear} onChangeText={setBirthYear} editable={!busy} />

        <Text style={styles.label}>{`Died (now ${box.deathYear || (box.hasDied ? 'year not set' : 'not set')})`}</Text>
        <TextInput testID="suggest-death-year" style={styles.input} accessibilityLabel="Died (year)" keyboardType="number-pad"
          maxLength={4} placeholderTextColor={palette.textFaint} value={deathYear} onChangeText={setDeathYear} editable={!busy} />

        <Text style={styles.label}>Why (optional)</Text>
        <TextInput testID="suggest-reason" style={styles.input} accessibilityLabel="Why" placeholderTextColor={palette.textFaint}
          value={reason} onChangeText={setReason} editable={!busy} maxLength={500} />

        <View style={styles.noteBox}>
          <Text style={styles.note}>{`Nothing changes on the box until ${adder} accepts. You will see their answer in Requests.`}</Text>
        </View>

        {yearProblem && !error ? <Text testID="suggest-year-message" style={styles.error}>{YEAR_MESSAGE}</Text> : null}
        {!!error && <Text testID="suggest-error" style={styles.error}>{error}</Text>}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity testID="suggest-cancel" accessibilityRole="button" style={[styles.footerButton, styles.cancel]}
          disabled={busy} onPress={() => navigation.goBack()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="suggest-send" accessibilityRole="button" accessibilityState={{ disabled: !canSend }}
          style={[styles.footerButton, styles.send, !canSend && styles.sendDisabled]} disabled={!canSend} onPress={handleSend}>
          {busy ? <ActivityIndicator color={palette.onPrimary} /> : <Text style={styles.sendText}>{`Send to ${box.addedByName || 'them'}`}</Text>}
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
  label: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 6, marginTop: 16 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17, color: p.textStrong,
  },
  noteBox: { marginTop: 20, padding: 14, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel },
  note: { fontSize: 13, color: p.textMuted, lineHeight: 18 },
  error: { fontSize: 14, color: p.danger, marginTop: 14 },
  footer: {
    flexDirection: 'row', gap: 12, padding: 16, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line,
  },
  footerButton: { flex: 1, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  cancel: { borderWidth: StyleSheet.hairlineWidth, borderColor: p.lineInputIos, backgroundColor: p.card },
  cancelText: { fontSize: 17, color: p.textStrong },
  send: { backgroundColor: p.primary },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
}));
