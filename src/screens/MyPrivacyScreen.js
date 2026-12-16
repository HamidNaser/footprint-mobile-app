/**
 * MyPrivacyScreen -- the real screen behind the root stack's `MyPrivacy` route (038 T023/T024,
 * FR-021, FR-022, FR-023). T008 registered the route with a "Coming soon" placeholder; this
 * file replaces that placeholder's body outright, the same way T020 replaced `PersonProfile`'s.
 *
 * **Saving (T024).** Each pick saves at once:
 * - family -> `PrivacyService.setFamilyVisibility(token, value)`.
 * - a profile-section row -> `PrivacyService.setProfileVisibility(token, all)` with **every**
 *   key the screen currently holds, assembled from the rows as currently displayed -- not just
 *   the one just changed (the service's own contract).
 *
 * On failure, the screen says "Couldn't save" and re-reads so it shows what is actually
 * stored, never the optimistic pick: for family that is `getFamilyVisibility` again; for a
 * profile section, `AuthContext.fetchProfile()` (there is no separate read for this group --
 * its data lives on the own profile, like every other screen that shows it). If that re-read
 * itself fails, the group becomes unreadable and renders the same way a failed *first* read
 * does (below).
 *
 * A successful profile-section save also calls `AuthContext.fetchProfile()` so other screens
 * sharing that context see the new values -- `ProfileScreen` reads the same `user.profileVisibility`
 * via `useAuth()`. A family-visibility save does **not**: family visibility is not part of the
 * `user` object `AuthContext` holds (`GET settings/family`, not `GET users/me`), so there is
 * nothing there to refresh. This mirrors the web precedent exactly: 032's `ProfilePage.jsx`
 * wires its own `onSaved` callback to its section save only, never to its family save.
 *
 * **"Who can open my family?"** -- `PrivacyService.getFamilyVisibility(token)` (T005), fetched
 * once on mount. Fails closed like every other read in this feature (FR-023, the service's own
 * doc comment): a `cannotRead` result shows the choices disabled with none selected, a message,
 * and Try again.
 *
 * **"Who can see each part of my profile?"** -- `privacyRows(user.profileVisibility)` (T007):
 * four rows normally, a fifth ("Where you and your family come from") only when the server's
 * `profileVisibility` carries `origins` (037, FR-022). `user` is the own profile `AuthContext`
 * already holds -- the same object `ProfileScreen` reads via `useAuth()` -- and this route is
 * only ever reached from there (⚙ My privacy, T025), so `profileVisibility` is already fresh by
 * the time this screen mounts. There is no separate *initial* fetch for this group -- only the
 * re-read after a failed save (above) reaches the network.
 *
 * **Disabled, but never hidden (FR-023).** A group that cannot be read -- on the first load, or
 * because a post-failure re-read itself fails -- renders its choice row with no choice
 * selected and every chip disabled, *together with* the "Couldn't load…" message, not instead
 * of it. This matches the shipped web precedent exactly: `foot-print-web`'s `ProfilePage.jsx`
 * renders `<PrivacyChoices disabled={family === null} .../>` alongside its own `NotLoaded`
 * message, never hiding the row.
 *
 * **Wording** (`contracts/phone-screens.md`, matching 032's web `ProfilePage.jsx` exactly --
 * same feature, same contract): the "Close family means …" explanation, the "Lets them use
 * '…'" help line under "Who can open my family?" (the quoted family name, built the same way
 * the web page builds it), "Your name and photo are always shown …" under "Who can see each
 * part of my profile?", "Couldn't save", and "Couldn't load this setting — try again".
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import {
  getFamilyVisibility,
  setFamilyVisibility,
  setProfileVisibility,
} from '../services/PrivacyService';
import { privacyRows } from './privacyRows';
import { usePrivacyStatus } from '../context/PrivacyStatusContext';
import {
  getPrivacy,
  getPlaces,
  setFindability,
  setHiddenDetails,
  setLivesIn,
} from '../services/PrivacyChoicesService';
import { MY_PRIVACY } from './PrivacyQuestions/wording';
import { useLook } from '../theme/LookProvider';
import { placeholderColour } from '../theme/placeholderColour';
import { makeStyles } from '../theme/makeStyles';

const YES_NO_CHOICES = [
  { value: true, label: MY_PRIVACY.yes },
  { value: false, label: MY_PRIVACY.no },
];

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
const SAVE_FAILED_TEXT = "Couldn't save";

/** The four keys the server always sends (FR-021) -- used only when `profileVisibility`
 * itself hasn't loaded (final-review finding: a restored session whose `user` object hasn't
 * picked it up yet, or any other reason the own profile came back without it). Handed to
 * `privacyRows` itself, rather than a second copy of its row list, so the labels shown here can
 * never drift from the real four. `origins` is deliberately left out: it only ever appears once
 * the server actually reports it (FR-022), and nothing is known about it when `profileVisibility`
 * itself is missing, so it is never guessed at. */
const ALWAYS_PRESENT_KEYS = { livesIn: null, birthday: null, education: null, work: null };

/** "Lets them use '“Show First’s family”' on you …" -- built the same way the web
 * page's `familyHelpName` builds it (`foot-print-web/src/pages/Profile/ProfilePage.jsx`). */
function familyHelpText(firstName) {
  const quotedName = firstName
    ? `“Show ${firstName}’s family”`
    : '“Show … family”';
  return `Lets them use ${quotedName} on you and see your family as you recorded it.`;
}

/** Every key `privacyRows` currently reports, as a plain `{ key: value }` map -- the shape
 * `setProfileVisibility` requires (T024, the service's own contract: every key the screen
 * holds, not just the one just changed). */
function valuesFromProfileVisibility(profileVisibility) {
  return Object.fromEntries(privacyRows(profileVisibility).map((row) => [row.key, row.value]));
}

/** One row of choice chips; the currently-stored value is shown pressed. `disabled` -- a group
 * that cannot be read (FR-023) -- blocks every chip and is passed through to
 * `accessibilityState` so a test (and a screen reader) can tell. */
const ChoiceRow = ({ label, choices, value, testID, disabled, onPick }) => {
  const styles = useStyles();
  return (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <View style={styles.chips}>
      {choices.map((choice) => {
        const selected = !disabled && value === choice.value;
        return (
          <TouchableOpacity
            key={choice.value}
            testID={`${testID}-${choice.value}`}
            style={[styles.chip, selected && styles.chipActive, disabled && styles.chipDisabled]}
            onPress={() => {
              if (!disabled) onPick(choice.value);
            }}
            disabled={!!disabled}
            accessibilityRole="button"
            accessibilityState={{ selected, disabled: !!disabled }}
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
};

/** "Couldn't load this setting — try again" (FR-023) -- no choice shown as stored, never a
 * guessed Close family.
 *
 * `retryTestID`, not `testID`: a `testID` prop passed straight through to this component would
 * sit on *this* composite element too, not just the `TouchableOpacity` inside it -- and a
 * `findAll(..., { deep: false })` query for that same testID (the pattern this screen's own
 * tests, and `PersonProfileScreen`'s before it, use for every button) would then match this
 * wrapper first and stop there, never reaching the button, so `.props.onPress` would read as
 * `undefined` instead of the retry handler. */
const NotLoaded = ({ onRetry, retryTestID }) => {
  const styles = useStyles();
  return (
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
};

export default function MyPrivacyScreen({ navigation }) {
  const { look, palette } = useLook();
  const styles = useStyles();
  const { user, accessToken, fetchProfile } = useAuth();

  const [familyStatus, setFamilyStatus] = useState('loading'); // 'loading' | 'ok' | 'cannotRead'
  const [familyValue, setFamilyValue] = useState(null);
  const [familySaveFailed, setFamilySaveFailed] = useState(false);

  // Re-read without the 'loading' spinner, so a post-failure re-read doesn't hide the
  // "Couldn't save" message underneath it. `loadFamily` (below) is the spinner-shown version,
  // used on mount and for the cannot-read Try again button.
  const readFamily = useCallback(async () => {
    const result = await getFamilyVisibility(accessToken);
    if (result.status === 'ok') {
      setFamilyValue(result.value);
      setFamilyStatus('ok');
    } else {
      setFamilyValue(null);
      setFamilyStatus('cannotRead');
    }
  }, [accessToken]);

  const loadFamily = useCallback(async () => {
    setFamilyStatus('loading');
    await readFamily();
  }, [readFamily]);

  useEffect(() => {
    loadFamily();
  }, [loadFamily]);

  // Family saves at once (FR-023, US3-2). Optimistic, then corrected to whatever the server
  // actually stored back -- a failure re-reads so the screen never keeps showing a pick that
  // didn't take. Does not refresh `AuthContext` -- family visibility isn't part of `user`.
  const pickFamily = useCallback(async (value) => {
    setFamilySaveFailed(false);
    setFamilyValue(value);
    const result = await setFamilyVisibility(accessToken, value);
    if (result.status === 'saved') {
      setFamilyValue(result.value);
    } else {
      setFamilySaveFailed(true);
      await readFamily();
    }
  }, [accessToken, readFamily]);

  // "Suggestions" (054 T020): the caller's own answers, read from `GET me/privacy`. A save shows
  // what the server returned, hands it to the first-open gate (`apply`) and refreshes the
  // profile (R8). A failed save says so and keeps the previous selection.
  const { apply } = usePrivacyStatus();
  const [privacy, setPrivacy] = useState(null);
  const [privacyStatus, setPrivacyStatus] = useState('loading'); // 'loading' | 'ok' | 'cannotRead'
  const [places, setPlaces] = useState([]);
  const [suggestionsSaveFailed, setSuggestionsSaveFailed] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');

  const loadPrivacy = useCallback(async () => {
    setPrivacyStatus('loading');
    try {
      const body = await getPrivacy(accessToken);
      setPrivacy(body);
      setPrivacyStatus('ok');
    } catch {
      setPrivacy(null);
      setPrivacyStatus('cannotRead');
    }
    try {
      const list = await getPlaces(accessToken);
      setPlaces(Array.isArray(list) ? list : []);
    } catch {
      setPlaces([]);
    }
  }, [accessToken]);

  useEffect(() => {
    loadPrivacy();
  }, [loadPrivacy]);

  const saveSuggestion = useCallback(async (save) => {
    setSuggestionsSaveFailed(false);
    try {
      const body = await save();
      setPrivacy(body);
      apply(body);
      try {
        await fetchProfile();
      } catch {
        // ignore -- the save itself succeeded.
      }
      return true;
    } catch {
      setSuggestionsSaveFailed(true);
      return false;
    }
  }, [apply, fetchProfile]);

  const pickFindable = (value) => saveSuggestion(() => setFindability(value, accessToken));
  const pickHidden = (value) => saveSuggestion(() => setHiddenDetails(value, accessToken));
  const pickPlace = async (code) => {
    if (await saveSuggestion(() => setLivesIn(code, accessToken))) {
      setPickerOpen(false);
      setPlaceQuery('');
    }
  };

  const suggestionsReadable = privacyStatus === 'ok' && !!privacy;
  const hiddenUnanswered = suggestionsReadable && privacy.useHiddenDetails == null;
  const hiddenValue = !suggestionsReadable
    ? null
    : (hiddenUnanswered ? (privacy.heldBack === 'none' ? true : null) : privacy.useHiddenDetails);
  const hiddenNote = hiddenUnanswered && privacy.heldBack !== 'none'
    ? (privacy.heldBack === 'familyBackground' ? MY_PRIVACY.familyNotUsed : MY_PRIVACY.notUsed)
    : null;
  const livesInName = suggestionsReadable && privacy.livesIn
    ? (places.find((p) => p.code === privacy.livesIn)?.name || privacy.livesIn)
    : null;
  const q = placeQuery.trim().toLowerCase();
  const shownPlaces = q ? places.filter((p) => p.name.toLowerCase().includes(q)) : places;

  const [sectionOverrides, setSectionOverrides] = useState({});
  // FR-023 (final-review finding): `profileVisibility` can be absent the moment this screen
  // first mounts -- a restored session whose `user` object hasn't picked it up yet, or any
  // other reason the own profile came back without it -- and that is exactly as unreadable as
  // the post-save re-read failing below, so it starts this group in the same cannot-read state
  // rather than silently rendering no rows at all. Checked once, lazily, at mount; every later
  // change to this flag goes through `pickSection`'s catch block or `retrySections`, same as
  // before.
  const [sectionsCannotRead, setSectionsCannotRead] = useState(() => !user?.profileVisibility);
  const [sectionSaveFailed, setSectionSaveFailed] = useState(false);

  const handleBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // When `profileVisibility` itself hasn't loaded, nothing is known about which rows the
  // server would show (four or five, with or without `origins`) -- so the known row set is the
  // four keys the server always sends, shown disabled rather than not shown at all.
  const baseRows = user?.profileVisibility
    ? privacyRows(user.profileVisibility)
    : privacyRows(ALWAYS_PRESENT_KEYS);
  const rows = baseRows.map((row) => ({
    ...row,
    value: sectionsCannotRead
      ? null
      : (Object.prototype.hasOwnProperty.call(sectionOverrides, row.key)
        ? sectionOverrides[row.key]
        : row.value),
  }));

  // There is no dedicated read for this group (the doc comment above explains why) -- the only
  // "re-read" is the own profile in `AuthContext`, the same one every other screen uses.
  const retrySections = useCallback(async () => {
    try {
      const refreshed = await fetchProfile();
      setSectionOverrides(valuesFromProfileVisibility(refreshed?.profileVisibility));
      setSectionsCannotRead(false);
    } catch {
      setSectionsCannotRead(true);
    }
  }, [fetchProfile]);

  // A profile-section pick saves with EVERY key the screen currently holds (T024, the
  // service's contract), assembled from the rows as currently displayed -- not just the one
  // just changed.
  const pickSection = useCallback(async (key, value) => {
    const currentAll = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    const nextAll = { ...currentAll, [key]: value };

    setSectionSaveFailed(false);
    setSectionsCannotRead(false);
    setSectionOverrides(nextAll);

    const result = await setProfileVisibility(accessToken, nextAll);

    if (result.status === 'saved') {
      setSectionOverrides(result.values || nextAll);
      // Other screens share `user.profileVisibility` via `AuthContext` -- refresh it so they
      // see the new values. Best effort: the save itself already succeeded.
      try {
        await fetchProfile();
      } catch {
        // ignore -- the save succeeded regardless.
      }
      return;
    }

    setSectionSaveFailed(true);
    try {
      const refreshed = await fetchProfile();
      setSectionOverrides(valuesFromProfileVisibility(refreshed?.profileVisibility));
    } catch {
      setSectionsCannotRead(true);
    }
  }, [accessToken, rows, fetchProfile]);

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
            <Ionicons name="chevron-back" size={24} color={palette.accentText} />
          </TouchableOpacity>
          <View style={styles.titleRow}>
            <Ionicons name="settings-outline" size={18} color={palette.textStrong} />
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
            <ActivityIndicator size="small" color={palette.accent} style={styles.loading} />
          ) : (
            <>
              <ChoiceRow
                label="My family"
                choices={FAMILY_CHOICES}
                value={familyValue}
                testID="my-privacy-family"
                disabled={familyStatus === 'cannotRead'}
                onPick={pickFamily}
              />
              {familySaveFailed && (
                <Text style={styles.saveFailedText}>{SAVE_FAILED_TEXT}</Text>
              )}
              {familyStatus === 'cannotRead' && (
                <NotLoaded onRetry={loadFamily} retryTestID="my-privacy-family-retry" />
              )}
            </>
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
              disabled={sectionsCannotRead}
              onPick={(value) => pickSection(row.key, value)}
            />
          ))}
          {sectionSaveFailed && (
            <Text style={styles.saveFailedText}>{SAVE_FAILED_TEXT}</Text>
          )}
          {sectionsCannotRead && (
            <NotLoaded onRetry={retrySections} retryTestID="my-privacy-sections-retry" />
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{MY_PRIVACY.group}</Text>
          {privacyStatus === 'loading' ? (
            <ActivityIndicator size="small" color={palette.accent} style={styles.loading} />
          ) : (
            <>
              <ChoiceRow
                label={MY_PRIVACY.findableLabel}
                choices={YES_NO_CHOICES}
                value={suggestionsReadable ? privacy.findable : null}
                testID="my-privacy-findable"
                disabled={!suggestionsReadable}
                onPick={pickFindable}
              />
              <ChoiceRow
                label={MY_PRIVACY.hiddenLabel}
                choices={YES_NO_CHOICES}
                value={hiddenValue}
                testID="my-privacy-hidden"
                disabled={!suggestionsReadable}
                onPick={pickHidden}
              />
              {hiddenNote && <Text style={styles.sectionHelp}>{hiddenNote}</Text>}
              <View style={styles.row}>
                <Text style={styles.rowLabel}>{MY_PRIVACY.livesInLabel}</Text>
                {livesInName && <Text style={styles.sectionHelp}>{livesInName}</Text>}
                <View style={styles.chips}>
                  <TouchableOpacity
                    testID="my-privacy-lives-in-change"
                    style={[styles.chip, !suggestionsReadable && styles.chipDisabled]}
                    onPress={() => setPickerOpen((open) => !open)}
                    disabled={!suggestionsReadable}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !suggestionsReadable }}
                  >
                    <Text style={styles.chipText}>{MY_PRIVACY.change}</Text>
                  </TouchableOpacity>
                </View>
                {pickerOpen && suggestionsReadable && (
                  <View>
                    <TextInput
                      style={styles.search}
                      value={placeQuery}
                      onChangeText={setPlaceQuery}
                      placeholder="Search"
                      placeholderTextColor={placeholderColour({ look, palette })}
                      accessibilityLabel="Search"
                      autoCorrect={false}
                    />
                    {shownPlaces.map((p) => (
                      <TouchableOpacity
                        key={p.code}
                        testID={`my-privacy-place-${p.code}`}
                        style={styles.placeRow}
                        onPress={() => pickPlace(p.code)}
                        accessibilityRole="button"
                        accessibilityLabel={p.name}
                      >
                        <Text style={styles.placeText}>{p.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
              {suggestionsSaveFailed && (
                <Text style={styles.saveFailedText}>{SAVE_FAILED_TEXT}</Text>
              )}
              {privacyStatus === 'cannotRead' && (
                <NotLoaded onRetry={loadPrivacy} retryTestID="my-privacy-suggestions-retry" />
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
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
    backgroundColor: p.surface,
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
    color: p.textStrong,
  },

  // Explanation
  explanation: {
    fontSize: 15,
    color: p.text,
    lineHeight: 21,
    padding: 16,
    backgroundColor: p.surface,
    marginBottom: 16,
  },
  explanationBold: {
    fontWeight: '700',
  },

  // Sections
  section: {
    backgroundColor: p.surface,
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: p.textStrong,
    marginBottom: 4,
  },
  sectionHelp: {
    fontSize: 13,
    color: p.textSecondary,
    marginBottom: 12,
  },

  // Rows / chips
  row: {
    backgroundColor: p.backgroundProfile,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textStrong,
    marginBottom: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: p.lineInputSoft,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: p.accent,
    borderColor: p.accent,
  },
  chipText: {
    fontSize: 14,
    color: p.text,
  },
  chipTextActive: {
    color: p.onPrimary,
    fontWeight: '600',
  },
  search: {
    borderWidth: 1,
    // 059 T022: the field set no text colour, so it typed in the platform's black (textStrong on White).
    color: p.textStrong,
    borderColor: p.lineMid,
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    marginTop: 8,
    marginBottom: 4,
  },
  placeRow: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInput,
  },
  placeText: {
    fontSize: 16,
    color: p.textDeep,
  },
  chipDisabled: {
    opacity: 0.4,
  },

  // Loading / not loaded / save failed
  loading: {
    marginTop: 8,
  },
  notLoaded: {
    marginTop: 4,
  },
  notLoadedText: {
    fontSize: 14,
    color: p.danger,
  },
  saveFailedText: {
    fontSize: 14,
    color: p.danger,
    marginTop: 4,
  },
  retryButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: p.accent,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '600',
    color: p.accentText,
  },
}));
