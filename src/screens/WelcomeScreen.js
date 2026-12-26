/**
 * WelcomeScreen (074 T062, US4, FR-010, FR-011, SC-005, `a-p-welcome-1/2/3`), built from
 * `__tests__/WelcomeScreen.test.js` and `navigation/__tests__/AppNavigator.welcome.test.js`
 * (T061, RED, reviewed clean).
 *
 * One combined file -- unlike web's `WelcomeGate.jsx`/`WelcomeSteps.jsx` -- owning both "read what
 * is due" and "show the right step", the same way `PrivacyQuestionsGate.js` owns both jobs for the
 * first-open privacy questions it sits beside. Rendered as a sibling overlay in `AppNavigator.js`,
 * "over the app, not instead of it": it never wraps the routed app underneath, so the saved
 * event-link destination and the current tab both stay exactly as they would be if this screen
 * were not due at all.
 *
 * Judgement calls flagged by T061's own test headers, confirmed here (see those headers for the
 * full reasoning):
 *   - Fails open (shows nothing) when `getStatus()` rejects, the same as "not pending".
 *   - Sits strictly after `PrivacyQuestionsGate`: while anything is due on `usePrivacyStatus()`,
 *     this renders null even if its own status says pending, so the two overlays never compete
 *     for the same frame.
 *   - The resume mechanism is a persistent `navigationRef.current.addListener('state', ...)`
 *     subscription, registered once on mount (no exact precedent elsewhere in this app, but
 *     closest in spirit to `useStaleLinkRefresh.js`'s own imperative read of the same ref from
 *     outside the tree). Two refs (`requestedPhotosRef`/`reachedCaptureRef`) mirror web's own
 *     two-stage `requestedPhotos`/`reachedJournal` flags, for the identical reason given there:
 *     the away flag is set optimistically by the press itself, and the return is only recognised
 *     once a real navigation-state change has actually reported leaving `Capture`.
 *   - "Enter a valid email address." is pinned as the not-an-email message, identical to web's own
 *     judgement call, for cross-platform consistency alone.
 *
 * `replay` (R17) is accepted from the start for a later task (T069) to reuse from Help, without
 * this task building that trigger: when true, `getStatus()` is never called at all (so showing is
 * never gated on its `pending` value) and `finish()` never calls `markDone()`. Neither test file
 * exercises `replay` (grep confirms no RED test names it), so there is no pinned mechanism for
 * "ends back on the Help screen" to match -- this reads it the same way `PrivacyQuestionsGate`'s
 * sibling-overlay pattern already works: whoever mounts this screen with `replay` is expected to
 * do so conditionally (the same way `AppNavigator.js` conditions the normal instance on
 * `isAuthenticated`) and unmount it via the optional `onFinish` callback below, which is called
 * once on every finish (Skip, or Start reaching completion) in both modes. With nothing above it
 * once it unmounts, whatever is already mounted underneath -- Help, in T069's case -- is what shows
 * next, the same "sibling, not a wrapper" reasoning as the normal path. `onFinish` is optional and
 * unused by `AppNavigator.js`'s own instance, which relies on this screen's internal `status`
 * state to hide itself instead.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getStatus, markDone } from '../api/WelcomeApi';
import { sendFamily } from '../services/RequestsService';
import { useAuth } from '../context/AuthContext';
import { usePrivacyStatus } from '../context/PrivacyStatusContext';
import { sendErrorText } from '../components/requests/requestsWording';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

const TOTAL_STEPS = 3;
const STEP_TITLES = ['Welcome to FootPrint', 'Add your first memories', 'Add family and friends'];

/** Judgement call (T061 review): no quoted wording exists anywhere upstream for a box that is not
 * a parseable email address, so this is pinned here -- the same text web's own `WelcomeSteps.jsx`
 * already pinned, kept identical cross-platform for consistency alone. */
const INVALID_EMAIL_TEXT = 'Enter a valid email address.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Step 1's three-point list, as its own tiny component rather than a `<View testID=...>` wrapper.
 * React Native's real `View`/`Text` each forward their own props to an inner host primitive, so a
 * `<View testID="welcome-step1-points">` wrapping three `<Text>` children is matched TWICE by
 * `findAllByProps` (once at `View`'s own composite layer, once again at the host layer it renders
 * to) and, worse, a *singular* `findByProps` -- used for the pinned `points.children` check --
 * grabs the outer composite layer, whose own single rendered child is that inner host `View`, not
 * the three `Text`s underneath (confirmed empirically against this project's installed
 * react-test-renderer). Putting `testID` on this plain function component instead -- which renders
 * the three points as a bare fragment, with no host wrapper of its own in between -- means the
 * three `Text` elements are this component's own direct children, matching T061's pinned
 * `points.children).toHaveLength(3)`.
 */
function WelcomeStepOnePoints({ pointStyle }) {
  return (
    <>
      <Text style={pointStyle}>Write down the moments that matter</Text>
      <Text style={pointStyle}>Keep your photos and videos with them</Text>
      <Text style={pointStyle}>Share only with the people you choose</Text>
    </>
  );
}

/**
 * One progress dot, as its own tiny component for the same reason as `WelcomeStepOnePoints`
 * above: a `<View testID="welcome-dot">` would double-match under `findAllByProps` (its composite
 * layer and its own inner host layer both carry the same `testID`), so `allById(r,
 * 'welcome-dot')` would find 6 instances for 3 dots, not the pinned 3. `testID` lives only on this
 * outer function component; the real `View` underneath carries no `testID` of its own.
 */
function WelcomeDot({ accessibilityState, dotStyle }) {
  return <View accessibilityState={accessibilityState} style={dotStyle} />;
}

export default function WelcomeScreen({
  navigationRef, replay = false, onFinish, onStatusChange,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken } = useAuth();
  const { due } = usePrivacyStatus();

  // Never a guessed default: nothing renders until the real status is known (or `replay`, which
  // needs no read at all). 'checking' | 'shown' | 'hidden'.
  const [status, setStatus] = useState(replay ? 'shown' : 'checking');
  const [step, setStep] = useState(0);
  // True from the moment "Choose photos" is pressed until the navigation state reports a real
  // return from Capture -- renders nothing at all while true, not merely covered.
  const [away, setAway] = useState(false);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  // Mirror `away`'s two stages for the persistent listener below, which is registered once and
  // would otherwise close over stale state.
  const requestedPhotosRef = useRef(false);
  const reachedCaptureRef = useRef(false);

  useEffect(() => {
    if (replay) return undefined; // R17: never gated on GET welcome's pending status
    // Mirrors `PrivacyStatusProvider`'s own gate (the context this screen already sits behind):
    // without a session there is no legitimate "welcome" to ask about, so this never reaches the
    // network at all until one exists -- the same reason a navigation-shape test that signs in
    // with no `accessToken` (several already do, to stay clear of real auth) never saw a stray
    // network call from `PrivacyStatusProvider` either.
    if (!accessToken) { setStatus('hidden'); return undefined; }
    let live = true;
    getStatus()
      .then((result) => { if (live) setStatus(result?.pending ? 'shown' : 'hidden'); })
      .catch(() => { if (live) setStatus('hidden'); }); // fails open: withheld, same as "not pending"
    return () => { live = false; };
  }, [replay, accessToken]);

  // 074 T069 fix round 1: reports every status change to an optional listener, so a second,
  // independently-mounted instance of this same component (`WelcomeReplayGate` in
  // `AppNavigator.js`) can tell whether *this* instance is still resolving (`'checking'`) or
  // currently shown (`'shown'`), without reaching into its internals. Unused by the normal,
  // permanently-mounted instance's own caller, and a no-op on the replay instance (nobody passes
  // it there) -- see `AppNavigator.js` for why the real instance alone needs to report this.
  useEffect(() => { onStatusChange?.(status); }, [onStatusChange, status]);

  // Subscribes once, the judgement call T061's header flags -- but `navigationRef.current` (from
  // `useNavigationContainerRef()`) is not necessarily populated yet on this component's very first
  // effect pass (its sibling `NavigationContainer`'s own ready-up is not guaranteed to land before
  // this component's passive effects do, confirmed empirically against this app's real navigator in
  // `AppNavigator.welcome.test.js`). `attachListenerRef` makes attaching idempotent, so this effect
  // (deliberately with no dependency array) can keep checking on every render -- a cheap no-op once
  // attached -- until the ref is actually ready, then attaches exactly once for the rest of this
  // component's life. Cleanup is a separate, mount-only effect below.
  const detachListenerRef = useRef(null);
  useEffect(() => {
    if (detachListenerRef.current) return; // already attached
    const nav = navigationRef?.current;
    if (!nav || typeof nav.addListener !== 'function') return; // not ready yet; try again next render
    const unsubscribe = nav.addListener('state', () => {
      if (!requestedPhotosRef.current) return;
      const name = nav.getCurrentRoute?.()?.name;
      if (name === 'Capture') {
        reachedCaptureRef.current = true;
        return;
      }
      // Only resumes once Capture was actually reached first, then left -- never on some
      // unrelated state change that merely ends up away from Capture.
      if (reachedCaptureRef.current) {
        requestedPhotosRef.current = false;
        reachedCaptureRef.current = false;
        setStep(TOTAL_STEPS - 1);
        setAway(false);
      }
    });
    detachListenerRef.current = typeof unsubscribe === 'function' ? unsubscribe : () => {};
  });

  useEffect(() => () => { detachListenerRef.current?.(); }, []);

  // A privacy question takes priority: the two full-screen overlays never compete for the same
  // frame (judgement call, confirmed).
  if (due.length > 0) return null;
  if (status !== 'shown' || away) return null;

  const finish = async () => {
    if (!replay) {
      try {
        await markDone();
      } catch {
        // Fails open, same as the read: this visit still ends either way, and if "done" did not
        // reach the server it is simply asked again next time.
      }
    }
    setStatus('hidden');
    onFinish?.();
  };

  const handleSkip = () => { finish(); };
  const handleNext = () => setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1));
  const handleBack = () => setStep((s) => Math.max(s - 1, 0));

  const handleChoosePhotos = () => {
    requestedPhotosRef.current = true;
    reachedCaptureRef.current = false;
    setAway(true);
    navigationRef?.current?.navigate?.('Capture', { mode: 'new' });
  };

  const handleStart = async () => {
    if (sending) return;
    setError('');
    const trimmed = email.trim();

    if (!trimmed) {
      await finish();
      return;
    }
    if (!EMAIL_RE.test(trimmed)) {
      setError(INVALID_EMAIL_TEXT);
      return;
    }

    setSending(true);
    try {
      await sendFamily({ relatedUserIdentifier: trimmed }, accessToken);
    } catch (err) {
      setError(sendErrorText(err?.code));
    } finally {
      setSending(false);
    }
    // A server refusal shows its reason above, but the welcome still finishes either way (the
    // task line's own named scenario) -- only the two client-side checks above stop it.
    await finish();
  };

  return (
    <View style={styles.overlay} testID="welcome-overlay">
      <SafeAreaView style={styles.safe}>
        <View style={styles.headerRow}>
          <Text style={styles.count}>{step + 1} of {TOTAL_STEPS}</Text>
          <TouchableOpacity testID="welcome-skip" accessibilityRole="button" onPress={handleSkip}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.title}>{STEP_TITLES[step]}</Text>

        <View style={styles.body}>
          {step === 0 && (
            <WelcomeStepOnePoints testID="welcome-step1-points" pointStyle={styles.point} />
          )}

          {step === 1 && (
            <TouchableOpacity
              testID="welcome-choose-photos"
              accessibilityRole="button"
              style={styles.primaryButton}
              onPress={handleChoosePhotos}
            >
              <Text style={styles.primaryButtonText}>Choose photos</Text>
            </TouchableOpacity>
          )}

          {step === 2 && (
            <>
              <Text style={styles.label}>Add someone by email</Text>
              <TextInput
                testID="welcome-email"
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="name@example.com"
                placeholderTextColor={palette.textFaint}
                editable={!sending}
              />
              {/* Plain text lines only -- never radio buttons, never pressable, never stored
                  (FR-011's own override of the prototype picture). */}
              <Text style={styles.whoSeesLine}>
                <Text style={styles.whoSeesStrong}>Only me</Text>
                {' '}
                — every new memory is private until you share it.
              </Text>
              <Text style={styles.whoSeesLine}>
                <Text style={styles.whoSeesStrong}>Family</Text>
                {' '}
                — the family you add.
              </Text>
              <Text style={styles.whoSeesLine}>
                <Text style={styles.whoSeesStrong}>Friends</Text>
                {' '}
                — the friends you add.
              </Text>
            </>
          )}

          {!!error && <Text testID="welcome-error" style={styles.error}>{error}</Text>}
        </View>

        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <WelcomeDot
              key={i}
              testID="welcome-dot"
              accessibilityState={{ selected: i === step }}
              dotStyle={[styles.dot, i === step && styles.dotActive]}
            />
          ))}
        </View>

        <View style={styles.footer}>
          {step > 0 && (
            <TouchableOpacity
              testID="welcome-back"
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={handleBack}
            >
              <Text style={styles.secondaryButtonText}>Back</Text>
            </TouchableOpacity>
          )}
          {step < TOTAL_STEPS - 1 ? (
            <TouchableOpacity
              testID="welcome-next"
              accessibilityRole="button"
              style={styles.nextButton}
              onPress={handleNext}
            >
              <Text style={styles.nextButtonText}>Next</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              testID="welcome-start"
              accessibilityRole="button"
              style={[styles.nextButton, sending && styles.nextButtonDisabled]}
              disabled={sending}
              accessibilityState={{ disabled: sending }}
              onPress={() => { handleStart(); }}
            >
              {sending
                ? <ActivityIndicator color={palette.onPrimary} />
                : <Text style={styles.nextButtonText}>Start</Text>}
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: p.surface, zIndex: 1000, elevation: 1000,
  },
  safe: { flex: 1, padding: 24, justifyContent: 'space-between' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: 13, fontWeight: '600', color: p.textMuted },
  skipText: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  title: { fontSize: 22, fontWeight: '700', color: p.textStrong, marginTop: 24, marginBottom: 16 },
  body: { flex: 1 },
  point: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 22, marginBottom: 10 },
  primaryButton: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 8,
  },
  primaryButtonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 6 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17, color: p.textStrong, marginBottom: 18,
  },
  whoSeesLine: { fontSize: 14, color: p.textLabelSecondary, lineHeight: 20, marginBottom: 8 },
  whoSeesStrong: { fontWeight: '700', color: p.textStrong },
  error: { fontSize: 14, color: p.danger, marginTop: 10 },
  dots: { flexDirection: 'row', justifyContent: 'center', marginVertical: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: p.line, marginHorizontal: 4 },
  dotActive: { backgroundColor: p.primary },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secondaryButton: { paddingVertical: 14, paddingHorizontal: 8 },
  secondaryButtonText: { fontSize: 16, fontWeight: '600', color: p.primaryText },
  nextButton: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 32,
    alignItems: 'center', marginLeft: 'auto',
  },
  nextButtonDisabled: { opacity: 0.4 },
  nextButtonText: { color: p.onPrimary, fontSize: 16, fontWeight: '700' },
}));
