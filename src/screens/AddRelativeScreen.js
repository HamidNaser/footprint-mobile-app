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
import React from 'react';
import { View, Text, TextInput, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { UNKNOWN, useAddRelativeForm } from '../hooks/useAddRelativeForm';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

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
  const {
    edit, place, title, wordChoices, people, personId, name, setName, word, setWord, setRelatedToId,
    birthYear, setBirthYear, hasDied, deathYear, typeDeathYear, toggleDied, busy, error, joinId, canSave,
    handleSave, openJoined,
  } = useAddRelativeForm({ navigation, route });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity testID="relative-back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{title}</Text>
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
              {wordChoices.map((c) => (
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
