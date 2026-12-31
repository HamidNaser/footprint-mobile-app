/**
 * SharePhotosScreen (068 T036) -- the phone's Share-photos flow: the equivalent of the web's
 * `ShareStep1.jsx` / `ShareStep2.jsx` / `ShareStep3.jsx` (FR-003: "On the phone, Share photos
 * MUST be three full screens with the same steps and wording"), built as **one screen with three
 * internal steps** (research.md R8), not three navigator routes -- one route, `SharePhotos`,
 * registered in `AppNavigator.js` as a card, opened by `PhotosSheet`'s "Share photos" row
 * (068 T028/T030).
 *
 * Reached only from the Journal's Photos sheet, which already refuses to open it while the phone
 * is offline; this screen checks again on its own, because a phone can lose its connection
 * between the two.
 *
 * <h3>The three steps</h3>
 *
 * 1. **Whose photos?** The face-recognition `Person` entities that have at least one photo
 *    (`PeopleApi.getPeople('named')`; someone with no photos is left out entirely), the three
 *    any/all/only choices (AS2), and the live count from `PhotoShareApi.previewShare`, re-asked
 *    on every change of either. Recognition off, recognition unavailable, and "your photos are
 *    still being read" each replace the list -- except the last, which is shown as a note *above*
 *    an already-usable list when there is one, exactly as the web's `ShareStep1.jsx` does ("shows
 *    no empty list" is conditioned on the list actually being empty).
 * 2. **Who should get them?** The real, unmodified `PeopleChooser` (068 T033/T034), fed the
 *    family/friends union only -- a name `AudienceService.connections` knows but
 *    `HomeService.getConnections` does not place in family or friends cannot receive a share and
 *    is left off, the same defensive filter the web's `ShareRecipientList.jsx` applies to its own
 *    three equivalent reads. Its 058-era "Specific people" wording is replaced through its own
 *    optional, additive props (`title`/`searchPlaceholder`/`saveLabel`/`showChosenCount`) with the
 *    web's step 2 strings, so FR-003's "the same wording" holds and FR-005's "N chosen" line is
 *    shown (prototype `13-phone-share-who-gets-them.jpg`).
 * 3. **The result.** How many photos went to whom, FR-008's one named held-back reason
 *    (`heldBack.notNamed`) with a link into the real `People` route, and -- a separate channel --
 *    `result.failed`, the photos a 200 response still lost (spec.md's "sharing partly fails" edge
 *    case; a photo deleted in the meantime counts as not shared). That is shown *alongside* the
 *    result line, never instead of it, and is not the same thing as the request itself failing.
 *
 * <h3>Two id spaces, deliberately not merged</h3>
 *
 * `personIds` (step 1) are face-recognition people; `recipientIds` (step 2) are connected-account
 * user ids. A named face is not necessarily an account (a toddler with no login), which is why
 * `PhotoShareApi.sharePhotos` carries both as separate fields and why this screen never maps one
 * onto the other.
 *
 * <h3>`shareId` is minted once per attempt</h3>
 *
 * It is minted with this app's own `uuid`/`v4` (as `JournalService.js` and `CaptureScreen.js`
 * already do) at the *first real* `sharePhotos` call and reused unchanged on every "Try again" of
 * that same attempt: the Hub's "repeating the same shareId shares nothing twice" promise
 * (contracts/api.md, and `PhotoShareApi.js`'s own doc comment) only holds if the identical id
 * comes back from the caller. A fresh id per retry would double-count `shared` and re-notify
 * everyone the first attempt actually reached.
 *
 * <h3>Offline, at two moments</h3>
 *
 * On mount, before any fetch: the whole of step 1 is replaced by "A connection is needed to share
 * photos." -- the exact sentence `PhotosSheet.js` already established for this edge case -- and
 * nothing is read. At the moment Share is pressed (step 2 may have loaded while the phone was
 * still online): the attempt is refused without `sharePhotos` ever being called, surfaced through
 * the same error/Try-again pair a hard failure uses. Detection follows `PhotosSheet.js`'s own
 * (private, so repeated here rather than imported) `useIsOffline` -- `NetworkMonitor.isOffline()`
 * / `isOnline()`, read through a hook subscribed via `NetworkMonitor.addListener`.
 *
 * <h3>Counts before the preview comes back: the web's behaviour, kept on purpose</h3>
 *
 * Step 1's count line is drawn with the list from the first paint, and step 2's primary button
 * always carries a number -- so with nobody ticked yet, or with `previewShare` still in flight,
 * they read "0 photos" and "Share 0 photos". That is not an oversight and it is not this screen's
 * preference: it is `ShareStep1.jsx:101,154` and `ShareStep2.jsx:33,61` exactly
 * (`maker.preview?.included ?? 0`, rendered unconditionally), and FR-003 asks for "the same steps
 * and wording".
 *
 * An earlier revision of this screen hid the count line until a preview arrived and showed a bare
 * "Share" instead of "Share 0 photos", on the stated grounds that the web did the same. **It does
 * not** -- that claim was checked against the web's source in this task's fix round 1 and was
 * simply wrong; `shareMessages.js`'s doc comment describes the count as replacing a plain "Share",
 * but no web screen ever renders that plain label. The phone-only behaviour was therefore an
 * undocumented divergence resting on a false premise, and it is reverted here.
 *
 * The underlying UX question -- whether "Share 0 photos" reads as broken on first paint -- is a
 * real one, and it is deliberately *not* answered one platform at a time. Answering it here would
 * leave the two apps saying different things with nothing recording why; it belongs in a spec
 * change that moves both. Until then the phone matches the web, warts included.
 *
 * <h3>Notes on what this screen does not do</h3>
 *
 * - There is no separate hook file (no phone equivalent of the web's `useShareMaker.js`): one
 *   screen, one component, and nothing else imports this state.
 * - `previewShare`'s own per-call `recognition` field is not read. The up-front
 *   `getPeopleSettings()` check is the single source of truth for whether recognition is on here;
 *   the preview response is read only for `included`.
 * - The prototype draws a Back control twice on steps 1 and 2 (the header chevron and a footer
 *   button). Step 2's footer Back is `PeopleChooser`'s own (its `backPosition` prop defaults to
 *   `'footer'`, where it renders alongside `PeopleChooser`'s own Save button -- whole-branch
 *   review fix, Important 3; it rendered above the list before that fix); step 1's is
 *   `share-step1-back`. The header control, `share-photos-back`, is the one the flow's own rule
 *   belongs to: from step 2 it returns to step 1 keeping every choice, and from step 1 it leaves
 *   the screen. **It is not drawn on step 3 at all** (whole-branch review fix, Important 4): the
 *   web offers only "Done"/"Try again" at this equivalent step, and routing a header chevron back
 *   into step 2 from a failed attempt would need `shareIdRef`/idempotency state reset per retry --
 *   more risk than the control is worth -- so step 3 hides it instead, leaving Done (success) and
 *   Try again (failure) as the only ways to act on this step.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';

import { getPeopleSettings, getProcessingSummary, getPeople } from '../api/PeopleApi';
import { previewShare, sharePhotos } from '../api/PhotoShareApi';
import { getConnections, getFavourites } from '../services/HomeService';
import { connections as getConnectionNames } from '../services/AudienceService';
import { NetworkMonitor } from '../sync/NetworkMonitor';
import { useAuth } from '../context/AuthContext';
import PeopleChooser from '../components/capture/PeopleChooser';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

/* -------------------------------------------------------------------------------------------
 * Wording. FR-003 is this screen's headline requirement, so every string below that the web also
 * says is the web's own, copied from `foot-print-web/src/components/journal/share/shareMessages.js`
 * rather than reworded. The phone has no equivalent module to import it from, and a second copy of
 * the words is the cost of two apps; `SharePhotosScreen.test.js` pins each of them.
 * ----------------------------------------------------------------------------------------- */

/** The header, on all three steps (prototype 12/13/14) -- `PhotosSheet`'s own row label. */
export const SHARE_PHOTOS_TITLE = 'Share photos';

/** `PhotosSheet.js`'s sentence for this exact edge case, said again here. */
export const CONNECTION_NEEDED_TEXT = 'A connection is needed to share photos.';

/** Step 1 (`SHARE_STEP1_TEXT`), plus two states only the phone's own reading can reach. */
export const STEP1_TEXT = Object.freeze({
  title: 'Whose photos?',
  instruction: 'Tick the people in the photos you want to share.',
  recognitionOff: 'Face recognition is off, so people cannot be matched in your photos.',
  recognitionUnavailable: 'Face recognition is not available right now.',
  stillProcessing: 'Your photos are still being read. Check back soon to share by person.',
  loading: 'Getting your people…',
  // Fails closed: a read that did not come back says so, and never stands in for "there is nobody".
  failed: 'Your people could not be loaded. Nothing was shared.',
  nobody: 'Nobody in your photos has been named yet.',
});

/** AS2's three choices (`SHARE_MODE_LABELS`), each key the value `mode` holds. */
export const MODE_LABELS = Object.freeze({
  any: 'Photos with any of them',
  all: 'Photos with all of them',
  only: 'Only photos of them',
});

/** Step 2 (`SHARE_STEP2_TEXT`, `SHARE_RECIPIENT_SEARCH_PLACEHOLDER`). */
export const STEP2_TEXT = Object.freeze({
  title: 'Who should get them?',
  searchPlaceholder: 'Search people',
});

/**
 * Step 2's own body wording, handed to `PeopleChooser` through its `lines` prop (T036 fix round 1,
 * Important 1). Its own 058-era sentences belong to "Specific people", a different question in a
 * different flow: nothing here is ever *saved*, only shared, and the list answers "who may
 * receive this?" rather than "who may see this memory?". `failed` deliberately reads the same way
 * step 1's own failure does -- one screen, one voice, and fails closed either way ("could not
 * tell" is never shown as "there is nobody").
 */
const STEP2_CHOOSER_LINES = Object.freeze({
  loading: 'Getting your people…',
  none: 'There is nobody to share with yet. Friends and family you connect with will appear here.',
  failed: 'Your people could not be loaded. Nothing was shared.',
  noMatch: 'Nobody matches that search.',
});

/** Step 3 (`SHARE_STEP3_TEXT`), plus the phone's own in-flight line. */
export const STEP3_TEXT = Object.freeze({
  title: 'Shared',
  sharing: 'Sharing…',
  failedFallback: 'The photos could not be shared.',
  nameThem: 'Name them',
});

/** Shared across steps (`SHARE_BUTTON_LABELS`). */
export const BUTTON_LABELS = Object.freeze({
  back: 'Back', next: 'Next', share: 'Share', tryAgain: 'Try again', done: 'Done',
});

const MODE_KEYS = ['any', 'all', 'only'];

/** "14 photos" / "1 photo" (`sharePhotoCountText`). */
const photoCountText = (count) => `${count} ${count === 1 ? 'photo' : 'photos'}`;

/** "Share 14 photos" (`shareButtonCountText`), the primary button on step 2. */
const shareButtonCountText = (count) => `${BUTTON_LABELS.share} ${photoCountText(count)}`;

/** The house style `homeScreenWording.js` already uses: "Lina and Omar". */
const joinNames = (names) => {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

/** "14 photos shared with Lina and Omar." (`shareResultText`). */
const shareResultText = (count, names) => {
  const joined = joinNames(names);
  return joined ? `${photoCountText(count)} shared with ${joined}.` : `${photoCountText(count)} shared.`;
};

/** FR-008's one named reason (`shareHeldBackText`). */
const heldBackText = (count) =>
  `${count} ${count === 1 ? 'was' : 'were'} held back because someone in them is not named yet.`;

/** `result.failed` -- photos a 200 response still lost (`shareFailedCountText`). */
const failedCountText = (count) => `${count} could not be shared.`;

/** `NetworkMonitor`, tolerating either method name missing, as `PhotosSheet.js` does. */
const readOffline = () => {
  if (typeof NetworkMonitor?.isOffline === 'function') return NetworkMonitor.isOffline();
  if (typeof NetworkMonitor?.isOnline === 'function') return !NetworkMonitor.isOnline();
  return false;
};

/** See the file header: copied from `PhotosSheet`'s private `useIsOffline`, not imported. */
function useIsOffline() {
  const [offline, setOffline] = useState(readOffline);
  useEffect(() => {
    const sync = () => setOffline(readOffline());
    const unsubscribe = typeof NetworkMonitor?.addListener === 'function'
      ? NetworkMonitor.addListener(sync)
      : undefined;
    sync();
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);
  return offline;
}

export default function SharePhotosScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken } = useAuth() || {};
  const offline = useIsOffline();

  const [step, setStep] = useState(1);

  // Step 1 -- what was read, and what the person chose.
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [recognition, setRecognition] = useState('on'); // 'on' | 'off' | 'unavailable'
  const [stillProcessing, setStillProcessing] = useState(false);
  const [named, setNamed] = useState([]);
  const [personIds, setPersonIds] = useState([]);
  const [mode, setMode] = useState('any');
  const [included, setIncluded] = useState(null);

  // Step 2 -- the chooser's own two props.
  const [recipientStatus, setRecipientStatus] = useState('loading');
  const [recipients, setRecipients] = useState([]);

  // Step 3 -- the outcome of this attempt.
  const [sharing, setSharing] = useState(false);
  const [result, setResult] = useState(null);
  const [shareError, setShareError] = useState(null);

  const mountedRef = useRef(true);
  const loadedRef = useRef(false);
  const recipientsLoadedRef = useRef(false);
  const attemptRef = useRef(null);
  const shareIdRef = useRef(null);

  useEffect(() => () => { mountedRef.current = false; }, []);

  // Step 1's read. Offline on mount reads nothing at all; if the connection comes back while the
  // screen is still open, it runs then, once.
  useEffect(() => {
    if (loadedRef.current || offline) return;
    loadedRef.current = true;
    (async () => {
      setLoading(true);
      setLoadFailed(false);
      try {
        const [settings, processing, list] = await Promise.all([
          getPeopleSettings(),
          getProcessingSummary(),
          getPeople('named'),
        ]);
        if (!mountedRef.current) return;
        if (settings?.available === false) setRecognition('unavailable');
        else if (settings?.enabled !== true) setRecognition('off');
        else setRecognition('on');
        setStillProcessing(
          Number(processing?.notScheduled || 0) + Number(processing?.pending || 0) > 0,
        );
        setNamed(
          (Array.isArray(list?.people) ? list.people : []).filter((p) => Number(p?.photoCount) > 0),
        );
      } catch {
        if (mountedRef.current) setLoadFailed(true);
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    })();
  }, [offline]);

  // The live count (FR-004, AS2): re-asked on every change of who is ticked or of the mode, and
  // never asked at all while there is nobody to ask about or recognition is not on.
  useEffect(() => {
    if (recognition !== 'on' || personIds.length === 0) {
      setIncluded(null);
      return undefined;
    }
    let current = true;
    previewShare({ personIds, mode })
      .then((preview) => {
        if (current && mountedRef.current) setIncluded(Number(preview?.included ?? 0));
      })
      .catch(() => {
        if (current && mountedRef.current) setIncluded(null);
      });
    return () => { current = false; };
  }, [recognition, personIds, mode]);

  // Step 2's three reads, once, on first arriving there. A name outside the family/friends union
  // cannot receive a share and never reaches the chooser.
  useEffect(() => {
    if (step !== 2 || recipientsLoadedRef.current) return;
    recipientsLoadedRef.current = true;
    (async () => {
      setRecipientStatus('loading');
      try {
        const [connected, names, favourites] = await Promise.all([
          getConnections(accessToken),
          getConnectionNames(accessToken),
          getFavourites(accessToken),
        ]);
        if (!mountedRef.current) return;
        const family = new Set(connected?.family || []);
        const friends = new Set(connected?.friends || []);
        const starred = new Set(favourites || []);
        setRecipients(
          (Array.isArray(names) ? names : [])
            .filter((p) => family.has(p?.userId) || friends.has(p?.userId))
            .map((p) => ({
              userId: p.userId,
              name: p.name,
              // Family wins when someone is both, as `AudienceService.connections` itself does.
              kind: family.has(p.userId) ? 'family' : 'friend',
              favourite: starred.has(p.userId),
            })),
        );
        setRecipientStatus('ready');
      } catch {
        // T036 fix round 1, Important 2: a failure is not permanent for the life of the screen.
        // The guard is released again, so stepping back to step 1 and forward retries the read --
        // otherwise one `503 connections_unavailable` would re-show the identical failure for
        // ever, with no new call made and no way out but leaving the screen. A *successful* read
        // is still made once only: connections do not depend on anything step 1 can change.
        recipientsLoadedRef.current = false;
        if (mountedRef.current) setRecipientStatus('failed');
      }
    })();
  }, [step, accessToken]);

  const togglePerson = useCallback((id) => {
    setPersonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  /** One attempt, run now. The same attempt object comes back here unchanged on Try again. */
  const runShare = useCallback(async (attempt) => {
    setStep(3);
    setResult(null);
    setShareError(null);
    if (readOffline()) {
      setShareError(CONNECTION_NEEDED_TEXT);
      return;
    }
    if (!shareIdRef.current) shareIdRef.current = uuidv4();
    setSharing(true);
    try {
      const outcome = await sharePhotos({
        shareId: shareIdRef.current,
        personIds: attempt.personIds,
        mode: attempt.mode,
        recipientIds: attempt.recipientIds,
      });
      if (!mountedRef.current) return;
      setResult(outcome);
      setShareError(null);
    } catch (error) {
      if (mountedRef.current) setShareError(error?.message || STEP3_TEXT.failedFallback);
    } finally {
      if (mountedRef.current) setSharing(false);
    }
  }, []);

  const chooseRecipients = useCallback((recipientIds) => {
    const attempt = { personIds: [...personIds], mode, recipientIds: [...recipientIds] };
    attemptRef.current = attempt;
    runShare(attempt);
  }, [personIds, mode, runShare]);

  const tryAgain = useCallback(() => {
    if (attemptRef.current) runShare(attemptRef.current);
  }, [runShare]);

  const leave = useCallback(() => { navigation?.goBack(); }, [navigation]);

  /** Step 2 steps back into step 1, keeping every choice; steps 1 and 3 leave the screen. */
  const back = useCallback(() => {
    if (step === 2) {
      setStep(1);
      return;
    }
    leave();
  }, [step, leave]);

  const canNext = personIds.length > 0;
  // Offline is only allowed to replace step 1 before anything was read: once the screen has its
  // people, losing the connection is answered at the share action, not by emptying the screen.
  const blockedOffline = offline && !loadedRef.current;

  const renderStep1Body = () => {
    if (loadFailed) {
      return (
        <Text testID="share-step1-failed" style={styles.error} accessibilityLiveRegion="polite">
          {STEP1_TEXT.failed}
        </Text>
      );
    }
    if (recognition === 'unavailable') {
      return (
        <Text testID="share-step1-recognition-unavailable" style={styles.note}>
          {STEP1_TEXT.recognitionUnavailable}
        </Text>
      );
    }
    if (recognition === 'off') {
      return (
        <Text testID="share-step1-recognition-off" style={styles.note}>
          {STEP1_TEXT.recognitionOff}
        </Text>
      );
    }
    if (named.length === 0) {
      return stillProcessing ? (
        <Text testID="share-step1-still-processing" style={styles.note}>
          {STEP1_TEXT.stillProcessing}
        </Text>
      ) : (
        <Text testID="share-step1-nobody" style={styles.note}>{STEP1_TEXT.nobody}</Text>
      );
    }
    return (
      <>
        {stillProcessing && (
          <Text testID="share-step1-still-processing" style={styles.note}>
            {STEP1_TEXT.stillProcessing}
          </Text>
        )}
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          {named.map((person) => {
            const ticked = personIds.includes(person.id);
            return (
              <TouchableOpacity
                key={person.id}
                testID={`share-step1-person-${person.id}`}
                accessibilityRole="checkbox"
                accessibilityLabel={person.name}
                accessibilityState={{ checked: ticked }}
                style={[styles.row, ticked && styles.rowTicked]}
                onPress={() => togglePerson(person.id)}
              >
                <Text style={styles.rowLabel}>{person.name}</Text>
                <Text style={styles.rowCount}>{photoCountText(Number(person.photoCount))}</Text>
                {ticked && <Ionicons name="checkmark" size={20} color={palette.brand} />}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.modes}>
          {MODE_KEYS.map((key) => {
            const selected = mode === key;
            return (
              <TouchableOpacity
                key={key}
                testID={`share-step1-mode-${key}`}
                accessibilityRole="radio"
                accessibilityLabel={MODE_LABELS[key]}
                accessibilityState={{ selected }}
                style={[styles.modeRow, selected && styles.modeRowSelected]}
                onPress={() => setMode(key)}
              >
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={selected ? palette.brand : palette.textMuted}
                />
                <Text style={styles.modeLabel}>{MODE_LABELS[key]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Always drawn with the list, "0 photos" included -- `ShareStep1.jsx`'s own
            `maker.preview?.included ?? 0`. See the file header. */}
        <Text testID="share-step1-count" style={styles.count} accessibilityLiveRegion="polite">
          {photoCountText(included ?? 0)}
        </Text>
      </>
    );
  };

  const renderStep1 = () => (
    <View testID="share-step1" style={styles.body}>
      <Text style={styles.stepTitle}>{STEP1_TEXT.title}</Text>
      <Text style={styles.stepInstruction}>{STEP1_TEXT.instruction}</Text>
      {loading ? (
        <View testID="share-step1-loading" style={styles.noteRow}>
          <ActivityIndicator size="small" color={palette.textMuted} />
          <Text style={styles.note}>{STEP1_TEXT.loading}</Text>
        </View>
      ) : (
        renderStep1Body()
      )}
      <View style={styles.footer}>
        <TouchableOpacity
          testID="share-step1-back"
          accessibilityRole="button"
          accessibilityLabel={BUTTON_LABELS.back}
          style={styles.secondary}
          onPress={back}
        >
          <Text style={styles.secondaryLabel}>{BUTTON_LABELS.back}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="share-step1-next"
          accessibilityRole="button"
          accessibilityLabel={BUTTON_LABELS.next}
          accessibilityState={{ disabled: !canNext }}
          disabled={!canNext}
          style={[styles.primary, !canNext && styles.primaryDisabled]}
          onPress={() => setStep(2)}
        >
          <Text style={styles.primaryLabel}>{BUTTON_LABELS.next}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderStep2 = () => (
    <View testID="share-step2" style={styles.body}>
      <PeopleChooser
        status={recipientStatus}
        people={recipients}
        showChips
        title={STEP2_TEXT.title}
        searchPlaceholder={STEP2_TEXT.searchPlaceholder}
        // `?? 0` exactly as the web's `ShareStep2.jsx` has it -- see "Counts before the preview
        // comes back" in the file header for why the phone keeps the web's wording here.
        saveLabel={shareButtonCountText(included ?? 0)}
        showChosenCount
        lines={STEP2_CHOOSER_LINES}
        onSave={chooseRecipients}
        onBack={back}
      />
    </View>
  );

  const renderStep3Body = () => {
    if (sharing) {
      return (
        <View testID="share-step3-sharing" style={styles.noteRow}>
          <ActivityIndicator size="small" color={palette.textMuted} />
          <Text style={styles.note}>{STEP3_TEXT.sharing}</Text>
        </View>
      );
    }
    if (shareError) {
      return (
        <>
          <Text testID="share-step3-error" style={styles.error} accessibilityLiveRegion="polite">
            {shareError}
          </Text>
          <TouchableOpacity
            testID="share-step3-try-again"
            accessibilityRole="button"
            accessibilityLabel={BUTTON_LABELS.tryAgain}
            style={styles.secondary}
            onPress={tryAgain}
          >
            <Text style={styles.secondaryLabel}>{BUTTON_LABELS.tryAgain}</Text>
          </TouchableOpacity>
        </>
      );
    }
    if (!result) return null;
    const names = (Array.isArray(result.recipients) ? result.recipients : [])
      .map((r) => r?.name)
      .filter((name) => typeof name === 'string' && name.trim().length > 0);
    const notNamed = Number(result.heldBack?.notNamed || 0);
    const lost = Number(result.failed || 0);
    return (
      <>
        <Text style={styles.stepTitle}>{STEP3_TEXT.title}</Text>
        <Text testID="share-step3-result" style={styles.resultLine}>
          {shareResultText(Number(result.shared || 0), names)}
        </Text>
        {lost > 0 && (
          <Text testID="share-step3-failed" style={styles.error}>{failedCountText(lost)}</Text>
        )}
        {notNamed > 0 && (
          <View testID="share-step3-held-back" style={styles.card}>
            <Text style={styles.note}>{heldBackText(notNamed)}</Text>
            <TouchableOpacity
              testID="share-step3-name-them"
              accessibilityRole="button"
              accessibilityLabel={STEP3_TEXT.nameThem}
              onPress={() => navigation?.navigate('People')}
            >
              <Text style={styles.link}>{STEP3_TEXT.nameThem}</Text>
            </TouchableOpacity>
          </View>
        )}
      </>
    );
  };

  const renderStep3 = () => (
    <View testID="share-step3" style={styles.body}>
      {renderStep3Body()}
      <View style={styles.footer}>
        <TouchableOpacity
          testID="share-step3-done"
          accessibilityRole="button"
          accessibilityLabel={BUTTON_LABELS.done}
          style={[styles.primary, styles.primaryWide]}
          onPress={leave}
        >
          <Text style={styles.primaryLabel}>{BUTTON_LABELS.done}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderContent = () => {
    if (blockedOffline) {
      return (
        <View testID="share-photos-offline" style={styles.body}>
          <Text style={styles.note} accessibilityLiveRegion="polite">{CONNECTION_NEEDED_TEXT}</Text>
        </View>
      );
    }
    if (step === 3) return renderStep3();
    if (step === 2) return renderStep2();
    return renderStep1();
  };

  return (
    <SafeAreaView testID="share-photos-screen" style={styles.container}>
      <View style={styles.header}>
        {/* Whole-branch review fix (Important 4): step 3 offers only Done/Try again, never a
            header chevron -- see the file header's "Notes on what this screen does not do". A
            same-size placeholder keeps the title centred exactly as when the button is there. */}
        {step === 3 ? (
          <View style={styles.headerBackPlaceholder} />
        ) : (
          <TouchableOpacity
            testID="share-photos-back"
            accessibilityRole="button"
            accessibilityLabel={BUTTON_LABELS.back}
            style={styles.headerBack}
            onPress={back}
          >
            <Ionicons name="chevron-back" size={26} color={palette.textLabel} />
          </TouchableOpacity>
        )}
        <Text style={styles.headerTitle}>{SHARE_PHOTOS_TITLE}</Text>
      </View>
      {renderContent()}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: p.line,
    backgroundColor: p.surface,
  },
  headerBack: {
    padding: 4,
  },
  // Same footprint as `headerBack` (26px icon + 4px padding each side), so hiding the button on
  // step 3 does not shift the centred title (whole-branch review fix, Important 4).
  headerBackPlaceholder: {
    width: 34,
    height: 34,
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: p.textLabel,
    textAlign: 'center',
    marginRight: 34,
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  stepTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: p.textLabel,
  },
  stepInstruction: {
    fontSize: 14,
    color: p.textMuted,
    marginTop: 4,
    marginBottom: 12,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
  },
  rowTicked: {
    borderColor: p.brand,
    backgroundColor: p.selectedTint,
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  rowCount: {
    fontSize: 13,
    color: p.textMuted,
  },
  modes: {
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
    overflow: 'hidden',
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  modeRowSelected: {
    backgroundColor: p.selectedTint,
  },
  modeLabel: {
    fontSize: 15,
    color: p.textLabel,
  },
  count: {
    marginTop: 16,
    fontSize: 20,
    fontWeight: '700',
    color: p.textLabel,
    textAlign: 'center',
  },
  resultLine: {
    marginTop: 6,
    fontSize: 16,
    color: p.textLabel,
  },
  card: {
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
  },
  link: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: '700',
    color: p.primaryText,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  note: {
    fontSize: 14,
    color: p.textMuted,
    marginBottom: 8,
  },
  error: {
    fontSize: 14,
    color: p.danger,
    marginBottom: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 'auto',
    paddingVertical: 16,
  },
  secondary: {
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
  },
  secondaryLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  primary: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: p.brandFill,
  },
  primaryWide: {
    flex: 1,
  },
  primaryDisabled: {
    opacity: 0.4,
  },
  primaryLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));

export { SharePhotosScreen };
