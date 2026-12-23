/**
 * DownloadMemoriesScreen (feature 074, specs/074-settings-rest, User Story 3: "Download my
 * memories").
 *
 * 074 T060, built from `DownloadMemoriesScreen.test.js` (T059, RED, fix round 1-- reviewed
 * clean). A real, registered `Stack.Screen` taking a `navigation` prop, exactly like this
 * feature's other US1 screens (`SecondStepSetupScreen.js`, `SpareCodesScreen.js`): a "‹ Settings"
 * header wired to `navigation.goBack()` (testID `back`), reached from a plain `SettingsRow` in
 * `SettingsScreen.js` -- it never renders its own row, and it owns no open/closed toggle state of
 * any kind.
 *
 * The phone mirror of the already-built, reviewed-clean web panel
 * (`foot-print-web/src/components/privacy/DownloadMemoriesPanel.jsx`), for the state-machine
 * shape only (nothing prepared / password form / preparing / ready / failed) -- not for component
 * structure, since the web's is one inline panel toggling a `pageOpen` flag and this is a separate
 * registered screen.
 *
 * FR-016's password gate is read via `useAuth().getPasswordState()` (`{ hasPassword, signInWith }`),
 * this platform's own existing convention (`ChangePasswordScreen.js`, `SecondStepManageScreen.js`),
 * not `authService.getPasswordState()` the way the web panel reads it. An account with a password
 * sees an inline password form before "Prepare my download" actually asks; an account with none
 * calls `requestDownload({ password: undefined })` the moment "Prepare my download" is pressed --
 * there is no client-side 15-minute clock anywhere on this screen. `authTime` is a JWT claim the
 * **Hub** reads off the caller's own token when it handles `POST downloads`; it is never decoded
 * or exposed to either client, so the only thing that distinguishes "recent enough" from "too long
 * ago" for a no-password account is whether the Hub answers 202 or 403 `recent_sign_in_required` --
 * surfaced here as a "sign in again" message, never an automatic redirect.
 *
 * No progress figures or progress bar anywhere, by the spec's own explicit override of the
 * prototype picture (`a-p-dl-preparing.jpg` draws both) -- the preparing state is one static
 * message.
 *
 * FR-009 ("leave the download page while it is prepared and find its state when they return") is
 * met by re-reading `getCurrent()` on every mount, never caching anything locally: a registered
 * screen's state does not survive being popped off the stack, so returning to this route is
 * always a fresh instance that reads the real current state again. No in-page polling while the
 * screen stays open in the foreground -- `tasks.md`'s own T060 line does not ask for one on the
 * phone, and nothing in FR-009's text requires it (the web panel's own polling is a UX nicety, not
 * a requirement).
 *
 * The ready state's Download button calls `getDownloadLink(id)` fresh on every press and opens
 * the result with `Linking.openURL` (this platform's own "open a link" convention --
 * `SecondStepSetupScreen.js`'s "Open authenticator app", `HelpScreen.js`) -- the signed URL is
 * never cached between presses.
 *
 * Wording: `WRONG_PASSWORD_MESSAGE`, the "sign in again" message and the failed-download message
 * reuse the web panel's own exact wording verbatim, the same convention
 * `SecondStepSetupScreen.js`'s `SETUP_MESSAGES` already follows one screen over. `try_later` and
 * `too_many_attempts` are fixed, distinguishable phrases by the task line itself ("try again in 10
 * minutes" / "Try again in a few minutes") and must never collapse into one generic string.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { requestDownload, getCurrent, getDownloadLink } from '../api/DownloadsApi';
import { useAuth } from '../context/AuthContext';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const WRONG_PASSWORD_MESSAGE = 'That is not your current password.';
const SIGN_IN_AGAIN_MESSAGE = 'Your last sign-in was too long ago. Sign in again, then try once more.';
const TOO_MANY_ATTEMPTS_MESSAGE = 'Too many tries. Try again in a few minutes.';
const TRY_LATER_MESSAGE = 'Try again in 10 minutes.';
const GENERIC_MESSAGE = "We couldn't reach FootPrint just now. Try again.";
const FAILED_MESSAGE = "We couldn't prepare your download. Nothing was kept. Try again.";
// Whole-branch review fix (Important 6): the mount read itself failing -- a different thing from
// a *download* that failed (`FAILED_MESSAGE` above), which is a real state the server reported.
// Wording follows `ChangePasswordScreen.js`'s own `UNREADABLE_MESSAGE` for the identical case one
// row up in the same Settings group: this screen could not find out, and nothing has changed.
const UNREADABLE_MESSAGE = "We couldn't check just now. Try again.";

// contracts/api.md's `downloads` `reason` tokens, mapped to the account's own words -- the same
// convention `DownloadMemoriesPanel.jsx`'s own `REQUEST_MESSAGES` uses one platform over.
// `download_in_progress` (409) is handled separately, by reading the real in-progress state
// rather than showing a message for a race that isn't really a failure.
const REQUEST_MESSAGES = {
  wrong_password: WRONG_PASSWORD_MESSAGE,
  recent_sign_in_required: SIGN_IN_AGAIN_MESSAGE,
  too_many_attempts: TOO_MANY_ATTEMPTS_MESSAGE,
  try_later: TRY_LATER_MESSAGE,
};

function messageForRequestError(err) {
  return REQUEST_MESSAGES[err?.code] || err?.message || GENERIC_MESSAGE;
}

// Whole binary megabytes (`bytes / 1024 / 1024`, rounded) -- nothing in the contract or spec
// fixes the exact formatting beyond that, matching the web panel's own `formatSizeMB`.
function formatSizeMB(bytes) {
  if (typeof bytes !== 'number') return null;
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}

function formatExpiry(expiresAt) {
  if (!expiresAt) return '';
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString();
}

export default function DownloadMemoriesScreen({ navigation }) {
  const stylesHook = useStyles();
  const { palette } = useLook();
  const { getPasswordState } = useAuth();

  // Never guesses a default: nothing conclusive renders until both reads resolve (FR-009's own
  // "find its state when they return" and FR-016's gate).
  const [loading, setLoading] = useState(true);
  const [download, setDownload] = useState(null); // null | { id, state, size?, expiresAt?, error? }
  const [passwordState, setPasswordState] = useState(null);
  // Whole-branch review fix (Important 6): the mount read failed and could not be retried.
  const [loadFailed, setLoadFailed] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');

  /**
   * `getPasswordState` comes off `useAuth()` and is rebuilt on every provider render, capturing
   * whatever `accessToken` was current then. `load` must stay referentially stable (or the mount
   * effect would re-fire, and the screen would flick back to its loading state, on every
   * unrelated provider render), yet must not be frozen on the closure captured at mount either,
   * or "Try again" -- which a person can only reach after noticing the failure, so real time has
   * passed -- would keep sending a token that has since rotated away. A ref kept current every
   * render gives both. This is `ChangePasswordScreen.js`'s own `getPasswordStateRef`, for the
   * same reason, documented at length there.
   */
  const getPasswordStateRef = useRef(getPasswordState);
  useEffect(() => { getPasswordStateRef.current = getPasswordState; });

  const cancelledRef = useRef(false);
  useEffect(() => {
    cancelledRef.current = false;
    return () => { cancelledRef.current = true; };
  }, []);

  /**
   * Whole-branch review fix (Important 6), reproduced live: this read had no `try`/`catch` at
   * all, so a rejection from either call (offline, a 5xx) skipped `setLoading(false)` and left
   * the screen in its loading branch for ever -- the header and nothing else: no message, no
   * spinner, no way to try again, and indistinguishable from a read still in flight. Only
   * leaving the route and coming back could clear it.
   *
   * Now `try`/`catch`/`finally`, with the loading flag cleared in `finally` whatever happened,
   * and a named failed state the render shows as a message plus "Try again" -- the same shape
   * `ChangePasswordScreen.js` already uses for its own failed mount read, down to its
   * `testID="retry"`.
   *
   * Still both reads together: neither half is useful without the other (FR-016's password gate
   * decides what "Prepare my download" even does), so a half-read screen would be a screen that
   * guesses, which this one deliberately never does.
   */
  const load = useCallback(async () => {
    setLoadFailed(false);
    setLoading(true);
    try {
      const [current, pwState] = await Promise.all([getCurrent(), getPasswordStateRef.current()]);
      if (cancelledRef.current) return;
      setDownload(current);
      setPasswordState(pwState);
    } catch (error) {
      if (cancelledRef.current) return;
      console.warn('[DownloadMemoriesScreen] Could not read the download state:', error?.message);
      setLoadFailed(true);
    } finally {
      if (!cancelledRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // Runs exactly once per mount -- a fresh navigation to this route is always a fresh instance,
    // which is how FR-009's "find its state when they return" is met, never a cache carried
    // between instances. `load` is stable (an empty-dep `useCallback` reading `getPasswordState`
    // through a ref), so listing it here does not change that.
  }, [load]);

  const handleBack = () => {
    navigation.goBack();
  };

  const submitDownload = async (passwordValue) => {
    setBusy(true);
    setRequestError('');
    try {
      const result = await requestDownload({ password: passwordValue });
      setDownload(result);
      setFormOpen(false);
      setPassword('');
    } catch (err) {
      // 409 `download_in_progress`: one is already being prepared (FR-007, "one at a time") --
      // show the real state rather than a message for a race that isn't really a failure.
      if (err?.status === 409) {
        setDownload({ id: err?.data?.id, state: err?.data?.state || 'preparing' });
        setFormOpen(false);
      } else {
        setRequestError(messageForRequestError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePreparePress = () => {
    setRequestError('');
    if (passwordState?.hasPassword) {
      setFormOpen(true);
    } else {
      submitDownload(undefined);
    }
  };

  const handleSubmit = () => {
    if (!password || busy) return;
    submitDownload(password);
  };

  const handleCancel = () => {
    setFormOpen(false);
    setPassword('');
    setRequestError('');
  };

  const handlePrepareAgain = () => {
    setDownload(null);
    setFormOpen(false);
    setPassword('');
    setRequestError('');
  };

  const handleDownloadPress = async () => {
    if (!download?.id || busy) return;
    setBusy(true);
    try {
      const link = await getDownloadLink(download.id);
      if (link?.url) await Linking.openURL(link.url);
    } catch {
      // A transient failure here isn't modelled with its own message -- pressing again retries,
      // the same reasoning the web panel's own identical path gives.
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={stylesHook.header}>
      <TouchableOpacity onPress={handleBack} testID="back">
        <Text style={stylesHook.link}>‹ Settings</Text>
      </TouchableOpacity>
      <Text style={stylesHook.headerTitle}>Download my memories</Text>
      <View style={stylesHook.headerSpacer} />
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
      </SafeAreaView>
    );
  }

  // Whole-branch review fix (Important 6): the mount read failed. Says so and offers the way
  // back, rather than the blank page this used to be.
  if (loadFailed) {
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
        <View style={stylesHook.content}>
          <Text style={stylesHook.error}>{UNREADABLE_MESSAGE}</Text>
          <TouchableOpacity
            testID="retry"
            style={stylesHook.smallButton}
            onPress={load}
            accessibilityRole="button"
          >
            <Text style={stylesHook.smallButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const state = download?.state;

  if (state === 'preparing') {
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
        <View style={stylesHook.content}>
          <Text style={stylesHook.statusTitle}>We&apos;re getting it ready</Text>
          <Text style={stylesHook.body}>
            This can take a few minutes. You can leave this page -- your download will be waiting
            here when it is ready.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (state === 'ready') {
    const sizeLabel = formatSizeMB(download.size);
    const expiryLabel = formatExpiry(download.expiresAt);
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
        <View style={stylesHook.content}>
          <Text style={stylesHook.statusTitle}>Your download is ready</Text>
          {!!sizeLabel && <Text style={stylesHook.body}>{sizeLabel}</Text>}
          <Text style={stylesHook.body}>Kept for one day.</Text>
          {!!expiryLabel && <Text style={stylesHook.body}>Available until {expiryLabel}</Text>}

          <TouchableOpacity
            testID="download-memories-download"
            style={[stylesHook.button, busy && stylesHook.buttonDisabled]}
            onPress={handleDownloadPress}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
          >
            {busy
              ? <ActivityIndicator color={palette.onPrimary} />
              : <Text style={stylesHook.buttonText}>Download</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (state === 'failed') {
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
        <View style={stylesHook.content}>
          <Text style={stylesHook.error}>{FAILED_MESSAGE}</Text>
          <TouchableOpacity
            testID="download-memories-prepare-again"
            style={stylesHook.button}
            onPress={handlePrepareAgain}
            accessibilityRole="button"
          >
            <Text style={stylesHook.buttonText}>Prepare again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Nothing prepared yet -- the offer (a-p-dl-page) or, once "Prepare my download" is pressed on
  // an account with a password, the password form.
  if (formOpen) {
    const canSubmit = !busy && password.length > 0;
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
        <View style={stylesHook.content}>
          <Text style={stylesHook.label}>Password</Text>
          <TextInput
            testID="download-memories-password"
            style={stylesHook.input}
            placeholderTextColor={palette.textFaint}
            accessibilityLabel="Password"
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
            editable={!busy}
          />

          {!!requestError && <Text style={stylesHook.error}>{requestError}</Text>}

          <TouchableOpacity
            testID="download-memories-submit"
            style={[stylesHook.button, !canSubmit && stylesHook.buttonDisabled]}
            onPress={handleSubmit}
            disabled={!canSubmit}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSubmit }}
          >
            {busy
              ? <ActivityIndicator color={palette.onPrimary} />
              : <Text style={stylesHook.buttonText}>Prepare my download</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            testID="download-memories-cancel"
            style={stylesHook.smallButton}
            onPress={handleCancel}
            disabled={busy}
          >
            <Text style={stylesHook.smallButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={stylesHook.container}>
      {header}
      <View style={stylesHook.content}>
        <Text style={stylesHook.body}>
          Get a copy of everything you have saved in FootPrint, in one zip file.
        </Text>

        <Text style={stylesHook.label}>What is included</Text>
        <Text style={stylesHook.bullet}>• Your memories, with their words</Text>
        <Text style={stylesHook.bullet}>• Your photos and videos</Text>
        <Text style={stylesHook.bullet}>• The list of people and places</Text>

        <Text style={stylesHook.body}>
          It can take a few minutes. You can stay on this page, or come back later.
        </Text>

        {!!requestError && <Text style={stylesHook.error}>{requestError}</Text>}

        <TouchableOpacity
          testID="download-memories-prepare"
          style={[stylesHook.button, busy && stylesHook.buttonDisabled]}
          onPress={handlePreparePress}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
        >
          {busy
            ? <ActivityIndicator color={palette.onPrimary} />
            : <Text style={stylesHook.buttonText}>Prepare my download</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: p.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line,
  },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textStrong },
  headerSpacer: { width: 70 },
  content: { flex: 1, padding: 24 },
  body: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21, marginBottom: 14 },
  statusTitle: { fontSize: 18, fontWeight: '700', color: p.textStrong, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 6, marginTop: 16 },
  bullet: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 22 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17, color: p.textStrong,
  },
  error: { fontSize: 14, color: p.danger, marginTop: 14, textAlign: 'center' },
  button: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  link: { fontSize: 16, color: p.primaryText, fontWeight: '500' },
  smallButton: {
    backgroundColor: p.primary + '15', borderRadius: 10,
    paddingVertical: 12, alignItems: 'center', marginTop: 12,
  },
  smallButtonText: { fontSize: 15, fontWeight: '600', color: p.primaryText },
}));
