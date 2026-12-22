/**
 * AddRelativeScreen (072 T015, screen 15) -- "Add a relative" by hand, a full page rather than a popup
 * (FR-004, US2.2), with Cancel and Save at the bottom.
 *
 * For someone with no account, or who has died. Saved at once; nobody else confirms (FR-005). The word
 * and the person it is about are the API's `relationship` and `relatedToId`: the word says what the NEW
 * person is to the chosen one ("Parent" = Hamza is Yusuf's parent). "Not known yet" sends neither and
 * puts the person in "Family, connection not known yet".
 *
 * Edit mode (`route.params.edit`, US7.5): the same page for a box the viewer typed themselves -- name,
 * birth year, has died and year of death; how the box is related is not changed here.
 *
 * A failed save keeps everything typed and says it was not saved (FR-017); a 400 shows the server's reason;
 * no connection says one is needed.
 */
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { readCachedFamilyPeople } from '../services/familyTreeCache';
import { addRelative, updateRelative, getJoins } from '../services/FamilyService';
import { FAMILY_WORD_CHOICES } from '../components/requests/requestsWording';
import { useBusyWhile } from '../services/busyRegistry';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const NOT_SAVED = 'This was not saved.';
const OFFLINE_MESSAGE = `${NOT_SAVED} A connection is needed to save. Nothing you typed is lost.`;
const FAILED_MESSAGE = `${NOT_SAVED} Try again; nothing you typed is lost.`;
const CHOOSE_MESSAGE = 'Choose how they are related, or Not known yet.';
const JOINED_MESSAGE = 'This box is joined; undo the join to edit it.';
const YEAR_MESSAGE = 'Years are four digits, like 1952.';
const UNKNOWN = 'unknown';

const yearOf = (text) => {
  const t = String(text ?? '').trim();
  if (!t) return { empty: true };
  return /^\d{1,4}$/.test(t) ? { value: Number(t) } : { bad: true };
};

function saveFailureText(err) {
  if (err?.offline) return OFFLINE_MESSAGE;
  if (err?.status === 400 && err.reason) return `${NOT_SAVED} ${err.reason}`;
  return FAILED_MESSAGE;
}

function Chip({ testID, label, selected, onPress, disabled }) {
  const styles = useStyles();
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      style={[styles.chip, selected && styles.chipSelected]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Tick({ testID, label, checked, onPress, disabled }) {
  const styles = useStyles();
  const { palette } = useLook();
  return (
    <TouchableOpacity
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!checked, disabled: !!disabled }}
      disabled={disabled}
      style={styles.tickRow}
      onPress={onPress}
    >
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={24} color={checked ? palette.primaryText : palette.textMuted} />
      <Text style={styles.tickText}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function AddRelativeScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken } = useAuth();
  const edit = route?.params?.edit ?? null;
  // 072 T018: "Place in the tree" -- only the connection is asked for, for a box already kept (US5.2).
  const place = route?.params?.place ?? null;
  // 072: the people to relate to come from the Family screen (route params) or the saved copy -- this page makes
  // no read of the family itself and never listens for its changes (each read is seconds of server time).
  const [cachedPeople, setCachedPeople] = useState([]);
  const givenPeople = route?.params?.people ?? null;
  useEffect(() => {
    if (givenPeople) return undefined;
    let alive = true;
    readCachedFamilyPeople().then((list) => { if (alive) setCachedPeople(list); });
    return () => { alive = false; };
  }, [givenPeople]);
  const allPeople = givenPeople ?? cachedPeople;
  const people = useMemo(() => allPeople.filter((p) => p.id !== place?.id), [allPeople, place?.id]);
  const me = people.find((p) => p.isMe);

  const [name, setName] = useState(edit?.name ?? '');
  const [word, setWord] = useState(null); // a relationship name, UNKNOWN, or null (not chosen yet)
  const [relatedToId, setRelatedToId] = useState(null);
  const [birthYear, setBirthYear] = useState(edit?.birthYear ? String(edit.birthYear) : '');
  const [hasDied, setHasDied] = useState(edit?.hasDied === true);
  const [deathYear, setDeathYear] = useState(edit?.deathYear ? String(edit.deathYear) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [joinId, setJoinId] = useState(null); // 072 T024: set when the Hub refused an edit of a joined box
  useBusyWhile(!!(name || birthYear || deathYear), 'typing');

  const personId = relatedToId ?? me?.id ?? null;
  const canSave = !busy && (place ? word != null && word !== UNKNOWN && !!personId : name.trim().length > 0);

  const typeDeathYear = (text) => {
    setDeathYear(text);
    if (text.trim()) setHasDied(true);
  };
  const toggleDied = () => {
    const next = !hasDied;
    setHasDied(next);
    if (!next) setDeathYear('');
  };

  const handleSave = useCallback(async () => {
    setError('');
    setJoinId(null);
    const born = yearOf(birthYear);
    const died = hasDied ? yearOf(deathYear) : { empty: true };
    if (place) {
      if (word == null || !personId) { setError(CHOOSE_MESSAGE); return; }
      setBusy(true);
      try {
        await updateRelative(accessToken, place.id, { relatedToId: personId, relationship: word });
        navigation.goBack();
      } catch (err) {
        setError(saveFailureText(err));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (born.bad || died.bad) { setError(YEAR_MESSAGE); return; }
    if (!edit && word == null) { setError(CHOOSE_MESSAGE); return; }
    if (!edit && word !== UNKNOWN && !personId) { setError(CHOOSE_MESSAGE); return; }

    setBusy(true);
    try {
      if (edit) {
        const fields = { name: name.trim(), birthYear: born.empty ? 0 : born.value, hasDied };
        // A cleared year with the tick kept: 0 tells the Hub to drop the year and keep "has died".
        if (hasDied) fields.deathYear = died.empty ? 0 : died.value;
        await updateRelative(accessToken, edit.id, fields);
      } else {
        const fields = { name: name.trim() };
        if (!born.empty) fields.birthYear = born.value;
        if (hasDied) fields.hasDied = true;
        if (hasDied && !died.empty) fields.deathYear = died.value;
        if (word !== UNKNOWN) { fields.relatedToId = personId; fields.relationship = word; }
        await addRelative(accessToken, fields);
      }
      navigation.goBack();
    } catch (err) {
      if (edit && err?.status === 409 && err.reason === 'joined') {
        setJoinId(err.joinId ?? null);
        setError(JOINED_MESSAGE);
      } else setError(saveFailureText(err));
    } finally {
      setBusy(false);
    }
  }, [accessToken, edit, place, name, word, personId, birthYear, hasDied, deathYear, navigation]);

  // 072 T024: the way to the joined screen, where "Undo the join" lives.
  const openJoined = useCallback(async () => {
    try {
      const joins = await getJoins(accessToken);
      const join = joins.find((j) => j.id === joinId)
        ?? joins.find((j) => [j.keep?.id, j.absorbed?.id, j.result?.id].includes(edit?.id));
      if (!join) { setError('That join could not be found. Go back and look at the Family screen.'); return; }
      navigation.navigate('JoinedIntoOne', { join });
    } catch (err) {
      setError(err?.offline ? 'A connection is needed to open the joined screen.' : 'The joined screen could not be opened. Try again.');
    }
  }, [accessToken, joinId, edit?.id, navigation]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity testID="relative-back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{place ? 'Place in the tree' : edit ? 'Edit details' : 'Add a relative'}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {place ? (
          <Text testID="relative-place-intro" style={styles.intro}>{`How is ${place.name} related? They move into the tree once you save.`}</Text>
        ) : (
          <Text style={styles.intro}>
            For someone who has no account, or who has died. If they join FootPrint later, they can be linked to this box.
          </Text>
        )}

        {!place && <Text style={styles.label}>Name</Text>}
        {!place && <TextInput
          testID="relative-name"
          style={styles.input}
          accessibilityLabel="Name"
          placeholderTextColor={palette.textFaint}
          value={name}
          onChangeText={setName}
          editable={!busy}
        />}

        {!edit && (
          <>
            <Text style={styles.label}>How are they related?</Text>
            <View style={styles.chips}>
              {FAMILY_WORD_CHOICES.map((c) => (
                <Chip key={c.relationship} testID={`relative-word-${c.relationship}`} label={c.label}
                  selected={word === c.relationship} disabled={busy} onPress={() => setWord(c.relationship)} />
              ))}
              {!place && <Chip testID="relative-word-unknown" label="Not known yet" selected={word === UNKNOWN}
                disabled={busy} onPress={() => setWord(UNKNOWN)} />}
            </View>

            {word !== UNKNOWN && (
              <>
                <Text style={styles.label}>Of whom?</Text>
                <View style={styles.chips}>
                  {people.map((p) => (
                    <Chip key={p.id} testID={`relative-person-${p.id}`} label={p.isMe ? `${p.name} (you)` : p.name}
                      selected={personId === p.id} disabled={busy} onPress={() => setRelatedToId(p.id)} />
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {!place && <View style={styles.years}>
          <View style={styles.yearField}>
            <Text style={styles.label}>Born (year)</Text>
            <TextInput testID="relative-birth-year" style={styles.input} accessibilityLabel="Born (year)" keyboardType="number-pad"
              maxLength={4} placeholderTextColor={palette.textFaint} value={birthYear} onChangeText={setBirthYear} editable={!busy} />
          </View>
          <View style={styles.yearField}>
            <Text style={styles.label}>Year of death</Text>
            <TextInput testID="relative-death-year" style={styles.input} accessibilityLabel="Year of death" keyboardType="number-pad"
              maxLength={4} placeholderTextColor={palette.textFaint} value={deathYear} onChangeText={typeDeathYear} editable={!busy} />
          </View>
        </View>}

        {!place && <Tick testID="relative-has-died" label="Has died" checked={hasDied} onPress={toggleDied} disabled={busy} />}
        {!place && <Tick testID="relative-no-account" label="Has no account on FootPrint" checked disabled />}

        {!place && <Text style={styles.note}>
          Shown in the tree as "Added by hand". Nobody else has to confirm a person with no account.
        </Text>}

        {!!error && <Text testID="relative-error" style={styles.error}>{error}</Text>}
        {joinId && (
          <TouchableOpacity testID="relative-open-joined" accessibilityRole="button" accessibilityLabel="Open the joined screen" onPress={openJoined}>
            <Text style={styles.link}>Open the joined screen</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity testID="relative-cancel" accessibilityRole="button" style={[styles.footerButton, styles.cancel]}
          disabled={busy} onPress={() => navigation.goBack()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="relative-save" accessibilityRole="button" accessibilityState={{ disabled: !canSave }}
          style={[styles.footerButton, styles.save, !canSave && styles.saveDisabled]} disabled={!canSave} onPress={handleSave}>
          {busy ? <ActivityIndicator color={palette.onPrimary} /> : <Text style={styles.saveText}>Save</Text>}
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: p.card,
    borderWidth: StyleSheet.hairlineWidth, borderColor: p.lineInputIos,
  },
  chipSelected: { backgroundColor: p.primary, borderColor: p.primary },
  chipText: { fontSize: 15, color: p.textStrong },
  chipTextSelected: { color: p.onPrimary, fontWeight: '600' },
  years: { flexDirection: 'row', gap: 12 },
  yearField: { flex: 1 },
  tickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  tickText: { fontSize: 16, color: p.textStrong },
  note: { fontSize: 13, color: p.textMuted, marginTop: 20, lineHeight: 18 },
  error: { fontSize: 14, color: p.danger, marginTop: 14 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, marginTop: 10 },
  footer: {
    flexDirection: 'row', gap: 12, padding: 16, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line,
  },
  footerButton: { flex: 1, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  cancel: { borderWidth: StyleSheet.hairlineWidth, borderColor: p.lineInputIos, backgroundColor: p.card },
  cancelText: { fontSize: 17, color: p.textStrong },
  save: { backgroundColor: p.primary },
  saveDisabled: { opacity: 0.4 },
  saveText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
}));
