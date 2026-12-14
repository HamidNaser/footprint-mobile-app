/**
 * PeopleScreen (052 T011) -- Settings -> Faces in your photos.
 *
 * The switch, the message under it, the four progress counts and "Forget everyone", with the same
 * meanings as the website's `pages/Settings/People/` (ConsentRegion + ProgressRegion), in plain words.
 *
 * Rules kept from the website:
 * - Fails closed. If the setting, the progress or the list of people cannot be read, the screen says
 *   it could not load, with Try again -- never "off", never "nobody". "Nobody" is said only when it is
 *   on, everything was looked through, at least one photo was done, and the list was read empty.
 * - An action that changes something reloads what depends on it. Everything is read again on every
 *   return to the screen.
 * - One action at a time: a second press while one is running does nothing.
 * - Never a raw server message. Nothing about people is kept on the device.
 *
 * The list of people (T012) is `components/people/PeopleList`: naming, ignoring, showing the
 * ignored people and opening a person. The body is a `ViewportScrollView` so only the faces on or
 * near the screen load.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Switch, Alert, Platform, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  getPeopleSettings, setPeopleEnabled, getProcessingSummary, getPeople, forgetAllPeople, updatePerson,
} from '../api/PeopleApi';
import { useAuth } from '../context/AuthContext';
import { useBusyWhile } from '../services/busyRegistry';
import PeopleList, {
  CHANGE_FAILED_TEXT, renamedText, ignoredText, broughtBackText,
} from '../components/people/PeopleList';
import { ViewportScrollView } from '../components/media/ViewportLists';
import FindPeopleSheet from '../components/people/FindPeopleSheet';
import { COULD_NOT_TURN_ON_TEXT } from '../components/people/findPeopleWording';

const PRIMARY_COLOR = '#4361ee';
const TEXT_MUTED = '#64748b';
const DANGER = '#dc2626';

// ---- Words --------------------------------------------------------------------------------------

export const PEOPLE_SCREEN_TITLE = 'Faces in your photos';
export const SWITCH_LABEL = 'Find the people in my photos';
export const SWITCH_ON_HINT = 'On';
export const SWITCH_OFF_HINT = 'Off. Nothing is looked at.';
export const LOAD_FAILED_TEXT = "We couldn't load this just now. Check your connection and try again.";
export const RETRY_BUTTON = 'Try again';

const WHAT_IT_DOES_TEXT =
  'This notices the faces in your photos and puts each person\'s pictures together.';
export const OFF_TEXT = `${WHAT_IT_DOES_TEXT} Nothing is looked at until you turn it on.`;
export const NOT_AVAILABLE_TEXT = 'Finding people is not available right now.';
export const NOT_AVAILABLE_OFF_DETAIL = 'Nothing has been looked at, and your settings are unchanged.';
export const NOT_AVAILABLE_ON_DETAIL =
  'It is switched on, but it cannot run right now, so no more photos will be looked at. ' +
  'What was already learned is kept, and your settings are unchanged.';
export const NOTHING_YET_TEXT = 'Nothing has been looked at yet. People will appear here as they are found.';
export const NOBODY_TEXT =
  "We looked through all your photos and found nobody. If anyone turns up later, they'll appear here.";

export const TURNED_OFF_TEXT = "Turned off. What was already learned is kept. Nothing has been deleted.";
export const COULD_NOT_TURN_OFF_TEXT = "We couldn't turn it off. Try again.";

export const FORGET_BUTTON = 'Forget everyone';
export const FORGET_HINT =
  'Erases everything learned about the faces in your photos. Turning it off is different: that keeps what was learned.';
export const FORGET_CONFIRM_TITLE = 'Forget everyone?';
export const FORGET_CONFIRM_TEXT =
  'This erases everything learned about the faces in your photos, and it cannot be undone. Your photos stay.';
export const FORGET_CANCEL = 'Cancel';
export const FORGET_FAILED_TEXT = "We couldn't finish forgetting everyone. Try again.";

// The four counts. `pending` is "waiting"; `notScheduled` is not looked at (nothing has asked for it).
export const COUNT_LABELS = {
  pending: 'Waiting to be looked at',
  done: 'Done',
  notScheduled: 'Not looked at',
  failed: 'Could not be done',
};
const COUNT_ORDER = ['pending', 'done', 'notScheduled', 'failed'];

const formatCount = (n) => Number(n || 0).toLocaleString();
const plural = (n, one, many) => (n === 1 ? one : many);

export const workingText = ({ notScheduled, pending, done }) =>
  `We're still looking through your photos: ${formatCount(done)} done so far, ` +
  `${formatCount(notScheduled + pending)} left to go. People will appear here as they are found.`;

export const turnedOnText = (requeued) => {
  const n = Number(requeued || 0);
  return `It's on. We'll look through ${formatCount(n)} waiting ${plural(n, 'photo', 'photos')}.`;
};

// `forgotten` may be missing from the answer; then no counts are said (never invented zeros).
export const forgotText = (forgotten, recognitionEnabled) => {
  const counts = forgotten
    ? `Forgot ${formatCount(forgotten.people)} ${plural(forgotten.people, 'person', 'people')} and ` +
      `${formatCount(forgotten.faces)} ${plural(forgotten.faces, 'face', 'faces')}.`
    : 'Forgot everyone.';
  return `${counts} Your photos stay.${recognitionEnabled ? '' : ' Finding people is now off.'}`;
};

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const validSettings = (v) => v && typeof v === 'object' && typeof v.enabled === 'boolean' && typeof v.available === 'boolean';
const validSummary = (v) => v && typeof v === 'object'
  && ['notScheduled', 'pending', 'done', 'failed'].every((k) => isNum(v[k]));
const validPerson = (p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id !== '';
// The list, or null if the body is not a list of people (then it is a failed load, never a partial list).
const peopleOf = (v) => {
  const list = Array.isArray(v) ? v : (v && Array.isArray(v.people) ? v.people : null);
  return list && list.every(validPerson) ? list : null;
};

/**
 * Which explanation shows under the switch, as the website's ConsentRegion decides it. Returns a
 * list of paragraphs, or null once someone has been found (the list of people speaks then).
 */
function selectMessages({ settings, summary, anyoneFound }) {
  const { enabled, available } = settings;
  if (!available) {
    return enabled
      ? [WHAT_IT_DOES_TEXT, NOT_AVAILABLE_TEXT, NOT_AVAILABLE_ON_DETAIL]
      : [OFF_TEXT, NOT_AVAILABLE_TEXT, NOT_AVAILABLE_OFF_DETAIL];
  }
  if (!enabled) return [OFF_TEXT];
  const nothingWaiting = summary.notScheduled === 0 && summary.pending === 0;
  if (nothingWaiting && summary.done === 0 && summary.failed === 0) return [NOTHING_YET_TEXT];
  if (!nothingWaiting) return [workingText(summary)];
  // anyoneFound null: whether anyone is ignored could not be read -- say nothing rather than "nobody".
  if (anyoneFound === false) return [NOBODY_TEXT];
  if (anyoneFound === null) return null;
  return null;
}

// ---- Screen -------------------------------------------------------------------------------------

/**
 * @param {object} props
 * @param {object} props.navigation
 * @param {(isWriting: boolean) => void} [props.onWritingChange] true while a typed name is not yet
 *   saved (from PeopleList). For 049's "writing" refresh guard; wired by T014.
 */
export default function PeopleScreen({ navigation, onWritingChange }) {
  // null until read; never a guess. `failed` is a read that did not come back.
  // `ignored`: undefined while not asked for (or being read), null if that read failed, else the list.
  const [data, setData] = useState(null); // { settings, summary, people, ignored }
  const [showIgnored, setShowIgnored] = useState(false);
  const showIgnoredRef = useRef(false);
  const [failed, setFailed] = useState(false);
  // What the last action did, said once. Cleared when the next action starts or on coming back.
  const [report, setReport] = useState(null); // { text, isError }
  const [sheet, setSheet] = useState({ open: false, busy: false, error: null });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // 049: a half-typed name (reported by the list) or the open question stops the links refresh.
  const [writing, setWriting] = useState(false);
  useBusyWhile(writing, 'typing');
  useBusyWhile(sheet.open, 'asking');
  const onListWriting = useCallback((isWriting) => {
    setWriting(isWriting);
    onWritingChange?.(isWriting);
  }, [onWritingChange]);
  const mounted = useRef(true);
  const loadSeq = useRef(0);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      // The ignored people are a separate question, asked only while shown. Its failure is its own
      // ("couldn't load the ignored people"), never "nobody is ignored", and never the whole screen.
      const ignoredRead = showIgnoredRef.current
        ? getPeople('ignored').then(peopleOf, () => null)
        : Promise.resolve(undefined);
      const [settings, summary, list, ignored] = await Promise.all([
        getPeopleSettings(), getProcessingSummary(), getPeople(), ignoredRead,
      ]);
      if (!mounted.current || seq !== loadSeq.current) return;
      const people = peopleOf(list);
      // A successful read with an unexpected body is a failed load, never "off" or "nobody".
      if (!validSettings(settings) || !validSummary(summary) || !people) throw new Error('unexpected body');
      // Everyone found may be ignored, and the default list leaves them out: when it is empty, look at
      // the ignored people too (as the website does). If that read fails, "nobody" is not claimed.
      let ignoredForCheck = ignored;
      if (people.length === 0 && ignoredForCheck === undefined) {
        ignoredForCheck = await getPeople('ignored').then(peopleOf, () => null);
        if (!mounted.current || seq !== loadSeq.current) return;
      }
      const anyoneFound = people.length > 0 ? true : (ignoredForCheck ? ignoredForCheck.length > 0 : null);
      // One commit, so the two lists never disagree on screen.
      setData({
        settings, summary, people, anyoneFound, ignored: showIgnoredRef.current ? ignored : undefined,
      });
      setFailed(false);
    } catch {
      if (!mounted.current || seq !== loadSeq.current) return;
      setData(null);
      setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setReport(null);
      load();
    }, [load]),
  );

  // Signing out and in as someone else while this screen stays mounted: let go of the earlier
  // person's names and faces at once, then read again for the new person.
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastUserId = useRef(userId);
  useEffect(() => {
    if (lastUserId.current === userId) return;
    lastUserId.current = userId;
    setData(null);
    setFailed(false);
    setReport(null);
    showIgnoredRef.current = false;
    setShowIgnored(false);
    load();
  }, [userId, load]);

  const startAction = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setReport(null);
    return true;
  };
  const endAction = () => {
    busyRef.current = false;
    if (mounted.current) setBusy(false);
  };
  const setSettings = (changes) =>
    setData((prev) => (prev ? { ...prev, settings: { ...prev.settings, ...changes } } : prev));

  // ---- The switch ----

  const onSwitch = useCallback(async (value) => {
    if (busyRef.current || !data) return;
    if (value) {
      if (!data.settings.available) return; // cannot be turned on here
      setSheet({ open: true, busy: false, error: null });
      return;
    }
    // Off: at once, no page.
    if (!startAction()) return;
    setSettings({ enabled: false });
    try {
      await setPeopleEnabled(false);
      if (!mounted.current) return;
      setReport({ text: TURNED_OFF_TEXT, isError: false });
      await load();
    } catch {
      if (!mounted.current) return;
      setSettings({ enabled: true });
      setReport({ text: COULD_NOT_TURN_OFF_TEXT, isError: true });
    } finally {
      endAction();
    }
  }, [data, load]);

  const onYes = useCallback(async () => {
    if (!startAction()) return;
    setSheet({ open: true, busy: true, error: null });
    try {
      const result = await setPeopleEnabled(true);
      if (!mounted.current) return;
      setSheet({ open: false, busy: false, error: null });
      if (result?.enabled === true) {
        setSettings({ enabled: true, available: result?.available !== false });
        setReport({ text: turnedOnText(result.requeued), isError: false });
      }
      await load();
    } catch (e) {
      if (!mounted.current) return;
      if (e?.status === 409) {
        setSheet({ open: false, busy: false, error: null });
        setSettings({ enabled: false, available: false });
      } else {
        setSheet({ open: true, busy: false, error: COULD_NOT_TURN_ON_TEXT });
      }
    } finally {
      endAction();
    }
  }, [load]);

  const onNotNow = useCallback(async () => {
    if (!startAction()) return;
    setSheet((s) => ({ ...s, busy: true }));
    try {
      await setPeopleEnabled(false); // records the choice; the switch stays off either way
    } catch {
      // Nothing to say: it was off and stays off.
    } finally {
      if (mounted.current) setSheet({ open: false, busy: false, error: null });
      endAction();
    }
  }, []);

  const onCloseSheet = useCallback(() => {
    if (busyRef.current) return;
    setSheet({ open: false, busy: false, error: null }); // saves nothing
  }, []);

  // ---- Forget everyone ----

  const doForget = useCallback(async () => {
    if (!startAction()) return;
    try {
      const result = await forgetAllPeople();
      if (!mounted.current) return;
      const recognitionEnabled = Boolean(result?.recognitionEnabled);
      setSettings({ enabled: recognitionEnabled });
      setReport({ text: forgotText(result?.forgotten, recognitionEnabled), isError: false });
      await load();
    } catch {
      if (mounted.current) setReport({ text: FORGET_FAILED_TEXT, isError: true });
    } finally {
      endAction();
    }
  }, [load]);

  const onForgetPress = useCallback(() => {
    if (busyRef.current) return;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`${FORGET_CONFIRM_TITLE} ${FORGET_CONFIRM_TEXT}`)) {
        doForget();
      }
      return;
    }
    Alert.alert(FORGET_CONFIRM_TITLE, FORGET_CONFIRM_TEXT, [
      { text: FORGET_CANCEL, style: 'cancel' },
      { text: FORGET_BUTTON, style: 'destructive', onPress: doForget },
    ]);
  }, [doForget]);

  // ---- The list of people ----

  const onOpenPerson = useCallback((person) => {
    if (busyRef.current) return;
    navigation?.navigate('FacePerson', { personId: person.id });
  }, [navigation]);

  /** true saved, false could not save (PeopleList keeps what was typed), null not started. */
  const onRename = useCallback(async (person, name) => {
    if (!startAction()) return null;
    try {
      await updatePerson(person.id, { name });
      if (!mounted.current) return true;
      setReport({ text: renamedText(name), isError: false });
      await load();
      return true;
    } catch {
      return false;
    } finally {
      endAction();
    }
  }, [load]);

  const onSetIgnored = useCallback(async (person, ignore) => {
    if (!startAction()) return;
    try {
      await updatePerson(person.id, { status: ignore ? 'ignored' : 'active' });
      if (!mounted.current) return;
      setReport({ text: ignore ? ignoredText(person.name) : broughtBackText(person.name), isError: false });
      await load();
    } catch {
      if (mounted.current) setReport({ text: CHANGE_FAILED_TEXT, isError: true });
    } finally {
      endAction();
    }
  }, [load]);

  const onToggleIgnored = useCallback(() => {
    if (busyRef.current) return;
    const next = !showIgnoredRef.current;
    showIgnoredRef.current = next;
    setShowIgnored(next);
    // Hidden: nothing of the ignored list is held. Shown: read again, with everything else.
    setData((prev) => (prev ? { ...prev, ignored: undefined } : prev));
    if (next) load();
  }, [load]);

  // ---- Rendering ----

  const renderReport = () => (report ? (
    <Text
      testID="people-report"
      accessibilityRole={report.isError ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={report.isError ? styles.error : styles.saved}
    >
      {report.text}
    </Text>
  ) : null);

  const renderBody = () => {
    if (failed) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={load} accessibilityRole="button" testID="people-retry">
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!data) return <ActivityIndicator style={styles.center} color={PRIMARY_COLOR} />;

    const { settings, summary, people, anyoneFound } = data;
    const messages = selectMessages({ settings, summary, anyoneFound });
    const cannotTurnOn = !settings.available && !settings.enabled;

    return (
      <>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>{SWITCH_LABEL}</Text>
              <Text style={styles.hint}>{settings.enabled ? SWITCH_ON_HINT : SWITCH_OFF_HINT}</Text>
            </View>
            <Switch
              testID="people-switch"
              accessibilityLabel={SWITCH_LABEL}
              value={Boolean(settings.enabled)}
              disabled={cannotTurnOn || busy}
              onValueChange={onSwitch}
              trackColor={{ false: '#E5E5EA', true: PRIMARY_COLOR + '80' }}
              thumbColor={settings.enabled ? PRIMARY_COLOR : '#FFF'}
            />
          </View>
          {messages ? messages.map((m) => <Text key={m} style={styles.message}>{m}</Text>) : null}
        </View>

        {renderReport()}

        {settings.enabled ? (
          <View style={styles.card} testID="people-progress">
            {COUNT_ORDER.map((key) => (
              <Text key={key} testID={`people-count-${key}`} style={styles.count}>
                {COUNT_LABELS[key]}: {formatCount(summary[key])}
              </Text>
            ))}
          </View>
        ) : null}

        <PeopleList
          people={people}
          showIgnored={showIgnored}
          ignoredPeople={data.ignored}
          busy={busy}
          onToggleIgnored={onToggleIgnored}
          onRetryIgnored={load}
          onOpen={onOpenPerson}
          onRename={onRename}
          onSetIgnored={onSetIgnored}
          onWritingChange={onListWriting}
        />

        <View style={styles.card}>
          <TouchableOpacity
            testID="people-forget-all"
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={onForgetPress}
          >
            <Text style={[styles.danger, busy && styles.disabled]}>{FORGET_BUTTON}</Text>
          </TouchableOpacity>
          <Text style={styles.hint}>{FORGET_HINT}</Text>
        </View>
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} testID="people-screen">
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation?.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          testID="people-back"
        >
          <Ionicons name="chevron-back" size={26} color={PRIMARY_COLOR} />
        </TouchableOpacity>
        <Text style={styles.title}>{PEOPLE_SCREEN_TITLE}</Text>
      </View>
      <ViewportScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {failed ? renderReport() : null}
        {renderBody()}
      </ViewportScrollView>
      <FindPeopleSheet
        visible={sheet.open}
        fromSettings
        error={sheet.error}
        busy={sheet.busy}
        onYes={onYes}
        onNotNow={onNotNow}
        onClose={onCloseSheet}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f7' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  title: { fontSize: 26, fontWeight: '700', color: '#1a1a2e', marginLeft: 4 },
  body: { padding: 16 },
  card: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: '#fff' },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  switchText: { flex: 1, marginRight: 12 },
  label: { fontSize: 16, fontWeight: '600', color: '#1a1a2e' },
  hint: { fontSize: 13, color: TEXT_MUTED, marginTop: 4 },
  message: { fontSize: 14, color: '#334155', marginTop: 12 },
  count: { fontSize: 15, color: '#1a1a2e', marginVertical: 3 },
  saved: { fontSize: 14, color: '#15803d', marginBottom: 12 },
  error: { fontSize: 14, color: DANGER, marginBottom: 12 },
  muted: { fontSize: 13, color: TEXT_MUTED, marginBottom: 12, textAlign: 'center' },
  center: { alignItems: 'center', marginVertical: 24 },
  link: { fontSize: 15, fontWeight: '600', color: PRIMARY_COLOR, paddingVertical: 8 },
  danger: { fontSize: 16, fontWeight: '600', color: DANGER, paddingVertical: 4 },
  disabled: { opacity: 0.5 },
});
