/**
 * MyPrivacyScreen -- the real screen behind the root stack's `MyPrivacy` route (038 T023,
 * FR-021, FR-022, FR-023). T008 registered the route with a "Coming soon" placeholder; this
 * file replaces that placeholder's body outright, the same way T020 replaced `PersonProfile`'s.
 *
 * **Scope.** This task lays out the rows and reads their current values; T024 wires the actual
 * save (`PrivacyService.setFamilyVisibility`, `setProfileVisibility`) on top of what is built
 * here. Picking a choice is a deliberate no-op for now -- the chips already carry the shape
 * (`testID`, `onPress`, `accessibilityState`) T024 needs, but nothing happens yet.
 *
 * **"Who can open my family?"** -- `PrivacyService.getFamilyVisibility(token)` (T005), fetched
 * once on mount. Fails closed like every other read in this feature (FR-023, the service's own
 * doc comment): a `cannotRead` result shows no choice pressed, a message, and Try again -- never
 * a guessed "Close family".
 *
 * **"Who can see each part of my profile?"** -- `privacyRows(user.profileVisibility)` (T007):
 * four rows normally, a fifth ("Where you and your family come from") only when the server's
 * `profileVisibility` carries `origins` (037, FR-022). `user` is the own profile `AuthContext`
 * already holds -- the same object `ProfileScreen` reads via `useAuth()` -- and this route is
 * only ever reached from there (⚙ My privacy, T025), so `profileVisibility` is already fresh by
 * the time this screen mounts. There is no separate fetch, and so no separate failure state, for
 * this group in this task.
 *
 * **Wording** (`contracts/phone-screens.md`, matching 032's web `ProfilePage.jsx` exactly --
 * same feature, same contract): the "Close family means …" explanation, the "Lets them use
 * '…'" help line under "Who can open my family?" (the quoted family name, built the same way
 * the web page builds it), and "Your name and photo are always shown …" under "Who can see each
 * part of my profile?".
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { getFamilyVisibility } from '../services/PrivacyService';
import { privacyRows } from './privacyRows';

const FAMILY_CHOICES = [
  { value: 'OnlyMe', label: 'Only me' },
  { value: 'CloseFamily', label: 'Close family' },
  { value: 'AllConfirmedFamily', label: 'All my confirmed family' },
];

const SECTION_CHOICES = [
  { value: 'OnlyMe', label: 'Only me' },
  { value: 'CloseFamily', label: 'Close family' },
  { value: 'FamilyAndFriends', label: 'Family and friends' },
];

const CLOSE_FAMILY_EXPLANATION =
  'means your husband or wife, parents, brothers and sisters (including half-brothers and ' +
  'half-sisters) and children.';

const PROFILE_HELP_TEXT =
  'Your name and photo are always shown to anyone who can open your profile.';

const NOT_LOADED_TEXT = "Couldn't load this setting — try again";

/** Nothing happens yet (T023) -- T024 replaces this with the real save. */
function noop() {}

/** "Lets them use '“Show First’s family”' on you …" -- built the same way the web
 * page's `familyHelpName` builds it (`foot-print-web/src/pages/Profile/ProfilePage.jsx`). */
function familyHelpText(firstName) {
  const quotedName = firstName
    ? `“Show ${firstName}’s family”`
    : '“Show … family”';
  return `Lets them use ${quotedName} on you and see your family as you recorded it.`;
}

/** One row of choice chips; the currently-stored value is shown pressed. A tap is a no-op here
 * (T023) -- T024 wires it to an actual save. */
const ChoiceRow = ({ label, choices, value, testID }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <View style={styles.chips}>
      {choices.map((choice) => {
        const selected = value === choice.value;
        return (
          <TouchableOpacity
            key={choice.value}
            testID={`${testID}-${choice.value}`}
            style={[styles.chip, selected && styles.chipActive]}
            onPress={noop}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.chipText, selected && styles.chipTextActive]}>
              {choice.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
);

/** "Couldn't load this setting — try again" (FR-023) -- no choice shown as stored, never a
 * guessed Close family.
 *
 * `retryTestID`, not `testID`: a `testID` prop passed straight through to this component would
 * sit on *this* composite element too, not just the `TouchableOpacity` inside it -- and a
 * `findAll(..., { deep: false })` query for that same testID (the pattern this screen's own
 * tests, and `PersonProfileScreen`'s before it, use for every button) would then match this
 * wrapper first and stop there, never reaching the button, so `.props.onPress` would read as
 * `undefined` instead of the retry handler. */
const NotLoaded = ({ onRetry, retryTestID }) => (
  <View style={styles.notLoaded}>
    <Text style={styles.notLoadedText}>{NOT_LOADED_TEXT}</Text>
    <TouchableOpacity
      testID={retryTestID}
      onPress={onRetry}
      accessibilityRole="button"
      style={styles.retryButton}
    >
      <Text style={styles.retryText}>Try again</Text>
    </TouchableOpacity>
  </View>
);

export default function MyPrivacyScreen({ navigation }) {
  const { user, accessToken } = useAuth();

  const [familyStatus, setFamilyStatus] = useState('loading'); // 'loading' | 'ok' | 'cannotRead'
  const [familyValue, setFamilyValue] = useState(null);

  const loadFamily = useCallback(async () => {
    setFamilyStatus('loading');
    const result = await getFamilyVisibility(accessToken);
    if (result.status === 'ok') {
      setFamilyValue(result.value);
      setFamilyStatus('ok');
    } else {
      setFamilyValue(null);
      setFamilyStatus('cannotRead');
    }
  }, [accessToken]);

  useEffect(() => {
    loadFamily();
  }, [loadFamily]);

  const handleBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  const rows = privacyRows(user?.profileVisibility);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            accessibilityRole="button"
            testID="my-privacy-back"
          >
            <Ionicons name="chevron-back" size={24} color="#007AFF" />
          </TouchableOpacity>
          <View style={styles.titleRow}>
            <Ionicons name="settings-outline" size={18} color="#000" />
            <Text style={styles.title}>My privacy</Text>
          </View>
        </View>

        <Text style={styles.explanation}>
          <Text style={styles.explanationBold}>Close family</Text>
          {` ${CLOSE_FAMILY_EXPLANATION}`}
        </Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Who can open my family?</Text>
          <Text style={styles.sectionHelp}>{familyHelpText(user?.firstName)}</Text>
          {familyStatus === 'loading' ? (
            <ActivityIndicator size="small" color="#007AFF" style={styles.loading} />
          ) : familyStatus === 'cannotRead' ? (
            <NotLoaded onRetry={loadFamily} retryTestID="my-privacy-family-retry" />
          ) : (
            <ChoiceRow
              label="My family"
              choices={FAMILY_CHOICES}
              value={familyValue}
              testID="my-privacy-family"
            />
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Who can see each part of my profile?</Text>
          <Text style={styles.sectionHelp}>{PROFILE_HELP_TEXT}</Text>
          {rows.map((row) => (
            <ChoiceRow
              key={row.key}
              label={row.label}
              choices={SECTION_CHOICES}
              value={row.value}
              testID={`my-privacy-${row.key}`}
            />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
    backgroundColor: '#FFF',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000',
  },

  // Explanation
  explanation: {
    fontSize: 15,
    color: '#333',
    lineHeight: 21,
    padding: 16,
    backgroundColor: '#FFF',
    marginBottom: 16,
  },
  explanationBold: {
    fontWeight: '700',
  },

  // Sections
  section: {
    backgroundColor: '#FFF',
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    marginBottom: 4,
  },
  sectionHelp: {
    fontSize: 13,
    color: '#666',
    marginBottom: 12,
  },

  // Rows / chips
  row: {
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#D0D0D5',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  chipText: {
    fontSize: 14,
    color: '#333',
  },
  chipTextActive: {
    color: '#FFF',
    fontWeight: '600',
  },

  // Loading / not loaded
  loading: {
    marginTop: 8,
  },
  notLoaded: {
    marginTop: 4,
  },
  notLoadedText: {
    fontSize: 14,
    color: '#FF3B30',
  },
  retryButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#007AFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
  },
});
