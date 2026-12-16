/**
 * ChangePasswordScreen (feature 055, specs/055-settings-and-account, User Story 1: Change my
 * password).
 *
 * Settings → Account → "Change password": change the signed-in person's password, or -- for an
 * account with no password at all -- say how it signs in instead (FR-007). The same wording table
 * as the web Security panel (`SecurityPanel.jsx`, 055 T005) -- FR-012 and FR-009's principle
 * applied here mean both platforms use identical words.
 *
 * `getPasswordState` decides which of three things this screen shows -- the form, the no-password
 * message, or a read-failure retry -- and a failed read never guesses a default: the form is never
 * shown while the account's state is unknown (US1 Acceptance Scenario 5).
 *
 * "Too short" and "the two new passwords don't match" are checked here, client-side, before
 * `changePassword` is even called -- the server is never asked, since the request carries only
 * `currentPassword` and the one `newPassword`, not a second copy to compare against. Every other
 * row of the contract table (wrong current password, too many tries, a pending deletion, an
 * unreadable server, a lost connection, success) comes from `AuthContext.changePassword`'s result.
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBusyWhile } from '../services/busyRegistry';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

// The buttons the account could have signed in with. Never a literal brand name beyond these --
// the {Google}-shaped placeholder in the "No password" row is whichever of these the account
// actually used (FR-012).
const PROVIDER_LABELS = { google: 'Google', apple: 'Apple', facebook: 'Facebook' };

function providerLabel(name) {
  return PROVIDER_LABELS[name] || (name ? name.charAt(0).toUpperCase() + name.slice(1) : name);
}

// Joins the signed-in buttons into one phrase ("Google", "Google and Apple", "Google, Apple, and
// Facebook") -- `signInWith` is a list because an account can have linked more than one.
function formatProviders(signInWith) {
  const names = (signInWith || []).map(providerLabel).filter(Boolean);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

// Every server-driven case in the Security contract table, keyed by the error `code`
// `AuthContext.changePassword` throws (055 T009). A code this map doesn't recognise -- or a
// documented one this backend doesn't have yet -- fails closed into the same "couldn't check"
// words as an outright server error, rather than guessing what happened.
const CODE_MESSAGES = {
  INVALID_CREDENTIALS: 'That is not your current password.',
  RATE_LIMITED: 'Too many tries. Wait 15 minutes and try again.',
  ACCOUNT_DELETION_PENDING: 'This account is waiting to be deleted, so the password cannot be changed.',
};

const UNREADABLE_MESSAGE = "We couldn't check just now. Try again.";
// A thrown error with no `status` means the request never reached -- or never heard back from --
// the server (a network failure, not a documented HTTP response). That is the one case where the
// change may actually have gone through, so this never claims it failed outright.
const CONNECTION_LOST_MESSAGE =
  "We couldn't tell if that worked. If you're signed out, sign in with your new password.";
const TOO_SHORT_MESSAGE = 'Use at least 8 characters.';
const DO_NOT_MATCH_MESSAGE = 'The two new passwords are not the same.';
const DONE_MESSAGE = 'Your password is changed. Your other devices will be signed out.';

export default function ChangePasswordScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { getPasswordState, changePassword } = useAuth();

  // 'loading' | 'error' | 'no-password' | 'ready'
  const [status, setStatus] = useState('loading');
  const [signInWith, setSignInWith] = useState([]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordAgain, setNewPasswordAgain] = useState('');
  // 049 T015 (FR-007): held while it holds typed, unsaved words, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!(currentPassword || newPassword || newPasswordAgain), 'typing');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  // `AuthContext`'s provider builds a fresh `value` object -- and so a fresh `getPasswordState`
  // closure -- on every render, with no `useMemo`/`useCallback` of its own. That closure also
  // captures whatever `accessToken` was current when *that* render happened (055 review: see
  // `AuthContext.js`'s own comment on `fetchProfile`/`updateProfile`/`RealtimeContext` about the
  // exact same failure shape -- a consumer holding a stale token). `load` must not depend on
  // `getPasswordState` directly: that would re-fire the mount effect (and reset to the loading
  // spinner) on every provider re-render, including the one `changePassword`'s own `saveAuth`
  // causes right after a successful change. But `load` also must not freeze on the closure
  // captured at mount forever, or Retry would keep sending a token rotated away in the meantime
  // (plausible: the person has to notice the error and tap Retry, which takes real time). A ref,
  // kept current every render, gives both: `load` itself stays referentially stable (so the
  // mount effect still runs exactly once), while it always calls through to whichever
  // `getPasswordState` closure -- and whichever token -- is freshest at the moment it runs.
  const getPasswordStateRef = useRef(getPasswordState);
  useEffect(() => {
    getPasswordStateRef.current = getPasswordState;
  });

  const load = useCallback(() => {
    setStatus('loading');
    getPasswordStateRef.current().then(
      (state) => {
        setSignInWith(state?.signInWith || []);
        setStatus(state?.hasPassword ? 'ready' : 'no-password');
      },
      () => setStatus('error'),
    );
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSubmit = useCallback(async () => {
    setError('');
    setDone(false);

    if (newPassword.length < 8) {
      setError(TOO_SHORT_MESSAGE);
      return;
    }
    if (newPassword !== newPasswordAgain) {
      setError(DO_NOT_MATCH_MESSAGE);
      return;
    }

    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      setDone(true);
      setCurrentPassword('');
      setNewPassword('');
      setNewPasswordAgain('');
    } catch (err) {
      // `status` set means a response came back from the server (even an unreadable 503) --
      // that is "couldn't check". No `status` at all means the request itself never got an
      // answer -- that is "couldn't tell if it worked", never claimed as an outright failure.
      setError(
        err && err.status != null
          ? (CODE_MESSAGES[err.code] || UNREADABLE_MESSAGE)
          : CONNECTION_LOST_MESSAGE,
      );
    } finally {
      setBusy(false);
    }
  }, [currentPassword, newPassword, newPasswordAgain, changePassword]);

  const header = (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()} testID="back">
        <Text style={styles.link}>‹ Settings</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle}>Change password</Text>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.container}>
        {header}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={palette.primaryText} />
        </View>
      </SafeAreaView>
    );
  }

  if (status === 'error') {
    return (
      <SafeAreaView style={styles.container}>
        {header}
        <View style={styles.centered}>
          <Text style={styles.error}>{UNREADABLE_MESSAGE}</Text>
          <TouchableOpacity testID="retry" style={styles.retryButton} onPress={load}>
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (status === 'no-password') {
    return (
      <SafeAreaView style={styles.container}>
        {header}
        <View style={styles.content}>
          <Text style={styles.body}>
            You sign in with {formatProviders(signInWith)}. There is no password to change here.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const canSubmit = !busy
    && currentPassword.length > 0
    && newPassword.length > 0
    && newPasswordAgain.length > 0;

  return (
    <SafeAreaView style={styles.container}>
      {header}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Current password</Text>
        <TextInput
          testID="current-password"
          style={styles.input}
          placeholderTextColor={palette.textFaint}
          accessibilityLabel="Current password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          editable={!busy}
        />

        <Text style={styles.label}>New password</Text>
        <TextInput
          testID="new-password"
          style={styles.input}
          placeholderTextColor={palette.textFaint}
          accessibilityLabel="New password"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={newPassword}
          onChangeText={setNewPassword}
          editable={!busy}
        />

        <Text style={styles.label}>New password again</Text>
        <TextInput
          testID="new-password-again"
          style={styles.input}
          placeholderTextColor={palette.textFaint}
          accessibilityLabel="New password again"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          value={newPasswordAgain}
          onChangeText={setNewPasswordAgain}
          editable={!busy}
        />

        <Text style={styles.hint}>Your other devices will be signed out within 15 minutes.</Text>

        {!!error && <Text style={styles.error}>{error}</Text>}
        {done && <Text style={styles.done}>{DONE_MESSAGE}</Text>}

        <TouchableOpacity
          testID="submit"
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
        >
          {busy
            ? <ActivityIndicator color={palette.onPrimary} />
            : <Text style={styles.buttonText}>Change password</Text>}
        </TouchableOpacity>
      </ScrollView>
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
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { padding: 16, paddingBottom: 40 },
  label: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 6, marginTop: 16 },
  body: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21, padding: 16 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17,
    color: p.textStrong, // 059: the field set no text colour (platform black = textStrong on White)
  },
  hint: { fontSize: 13, color: p.textMuted, marginTop: 16, lineHeight: 18 },
  error: { fontSize: 14, color: p.danger, marginTop: 14 },
  done: { fontSize: 14, color: p.success, marginTop: 14 },
  button: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  retryButton: {
    marginTop: 16, paddingHorizontal: 20, paddingVertical: 10,
    borderRadius: 10, backgroundColor: p.primary,
  },
  retryButtonText: { color: p.onPrimary, fontSize: 15, fontWeight: '600' },
  link: { fontSize: 16, color: p.primaryText, fontWeight: '500' },
}));
