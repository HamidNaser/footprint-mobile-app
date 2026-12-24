/**
 * DeleteAccountScreen (feature 042)
 *
 * Three steps: what will happen (with the warning about what is not yet uploaded), proof plus the
 * typed word DELETE, and the date the account will be erased. The local wipe runs as soon as the
 * request succeeds; only the final sign-out waits for "Go to sign in", because signing out ends
 * this screen and the person still needs to read the date. The date is also handed to
 * AuthContext, so a sign-out underneath this screen shows it on the signed-out side (I-2).
 */

import React, { useState, useEffect, useCallback } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';

import { useAuth } from '../context/AuthContext';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { useSync } from '../context';
import { getDatabase } from '../database';
import { requestAccountDeletion, getDeletionProofOptions, AccountDeletionResult } from '../api/AccountApi';
import { wipeLocalAccount } from '../services/AccountWipe';
import { googleAuthConfig, GOOGLE_SCOPES, isGoogleOAuthConfigured } from '../config/oauth.config';
import AccountDeletionDone from '../components/auth/AccountDeletionDone';

WebBrowser.maybeCompleteAuthSession();

async function count(db, sql) {
  const row = await db.getFirstAsync(sql);
  return row?.count || 0;
}

/**
 * Memories that exist only on this phone, and drafts that were never saved. Throws if any count
 * cannot be read: the caller must say "could not check", never show a wrong zero.
 */
export async function loadUnsavedCounts() {
  const db = await getDatabase();
  const [entries, media, queue, drafts] = await Promise.all([
    count(db, "SELECT COUNT(*) as count FROM journal_entries WHERE sync_status IS NULL OR sync_status != 'synced'"),
    count(db, "SELECT COUNT(*) as count FROM media_queue WHERE upload_status IN ('pending','uploading','failed')"),
    count(db, 'SELECT COUNT(*) as count FROM sync_queue'),
    count(db, 'SELECT COUNT(*) as count FROM capture_drafts'),
  ]);
  return { memories: entries + media + queue, drafts };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const ERROR_TEXT = {
  [AccountDeletionResult.PROOF_FAILED]: 'That did not match your account. Nothing was changed.',
  [AccountDeletionResult.HIDE_FAILED]: 'We could not complete the request just now. Nothing was changed. Please try again.',
  [AccountDeletionResult.NETWORK]: 'No connection. Nothing was changed. Please try again.',
};
const GENERIC_ERROR = 'Something went wrong. Nothing was changed. Please try again.';
// Errors about the proof itself are shown in the proof step, under the field they are about.
const PROOF_ERRORS = [
  AccountDeletionResult.PROOF_FAILED,
  AccountDeletionResult.PROOF_MISSING,
  AccountDeletionResult.PROOF_AMBIGUOUS,
];

export default function DeleteAccountScreen({ navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken, logout, noteDeletionScheduled, dismissDeletionScheduled } = useAuth();
  const { triggerSync } = useSync();

  const [step, setStep] = useState('warning'); // warning | proof | done
  const [counts, setCounts] = useState({ memories: 0, drafts: 0 });
  const [countsFailed, setCountsFailed] = useState(false);
  const [proofOptions, setProofOptions] = useState(null); // null until known; stays null if Auth cannot say
  const [wiped, setWiped] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [useGoogle, setUseGoogle] = useState(false);
  const [password, setPassword] = useState('');
  const [googleToken, setGoogleToken] = useState(null);
  const [typed, setTyped] = useState('');
  // 049 T015 (FR-007): held while it holds typed, unsaved words, so the 20-hour link refresh never remounts the screens over it.
  useBusyWhile(!!(password || typed), 'typing');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [errorInProof, setErrorInProof] = useState(false);
  const [dueDate, setDueDate] = useState('');

  // Android offers Google once this build has an Android client id (045); iPhone/web always have theirs.
  const googleAvailable = isGoogleOAuthConfigured();

  const [request, response, promptAsync] = Google.useAuthRequest({
    expoClientId: googleAuthConfig.expoClientId,
    iosClientId: googleAuthConfig.iosClientId,
    androidClientId: googleAuthConfig.androidClientId,
    webClientId: googleAuthConfig.webClientId,
    redirectUri: googleAuthConfig.redirectUri,
    scopes: GOOGLE_SCOPES,
  });

  const refreshCounts = useCallback(async () => {
    try {
      setCounts(await loadUnsavedCounts());
      setCountsFailed(false);
    } catch (e) {
      console.warn('[DeleteAccountScreen] Could not count unsaved memories:', e?.message);
      setCountsFailed(true);
    }
  }, []);

  useEffect(() => { refreshCounts(); }, [refreshCounts]);

  // How this person can prove who they are, asked when the proof step opens.
  useEffect(() => {
    if (step !== 'proof') return undefined;
    let cancelled = false;
    (async () => {
      const options = await getDeletionProofOptions({ accessToken });
      if (cancelled || !options?.ok) return; // fall back to password + Google switch
      setProofOptions(options);
      if (!options.password) setUseGoogle(true);
    })();
    return () => { cancelled = true; };
  }, [step, accessToken]);

  useEffect(() => {
    if (response?.type === 'success' && response.authentication?.accessToken) {
      setGoogleToken(response.authentication.accessToken);
      setError('');
    } else if (response?.type === 'error') {
      setError('Google sign-in did not work. Nothing was changed.');
      setErrorInProof(true);
    }
  }, [response]);

  const handleSyncNow = useCallback(async () => {
    setSyncing(true);
    try {
      await triggerSync({ force: true });
    } catch (e) {
      console.warn('[DeleteAccountScreen] Sync failed:', e?.message);
    } finally {
      await refreshCounts();
      setSyncing(false);
    }
  }, [triggerSync, refreshCounts]);

  const hasPassword = proofOptions ? proofOptions.password : true;
  const providerGoogle = proofOptions ? proofOptions.providers.includes('google') : true;
  const googleOffered = googleAvailable && providerGoogle;
  const noWayToProve = !!proofOptions && !hasPassword && !googleOffered;
  const showGoogle = useGoogle && googleOffered;

  const proof = showGoogle
    ? (googleToken ? { provider: 'google', providerToken: googleToken } : null)
    : (password ? { password } : null);
  const canConfirm = !noWayToProve && !!proof && typed === 'DELETE' && !submitting;

  const handleConfirm = useCallback(async () => {
    if (!canConfirm) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await requestAccountDeletion({
        accessToken,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        proof,
      });
      if (result.ok) {
        // Capture the date first, then wipe the phone before showing it. Only the final
        // sign-out is held back (a no-op here), so this screen stays up to show the date.
        setDueDate(result.dueDateLocal || '');
        let complete = false;
        try {
          const wipe = await wipeLocalAccount({ logout: async () => undefined });
          complete = !!wipe?.complete;
        } catch (e) {
          console.warn('[DeleteAccountScreen] Wipe failed:', e?.message);
        }
        // Held in AuthContext as well (I-2): if the phone is signed out underneath this screen,
        // the signed-out side shows the same date until the person dismisses it (FR-010).
        noteDeletionScheduled?.({ dueAt: result.dueAt, dueDateLocal: result.dueDateLocal, wiped: complete });
        setWiped(complete);
        setStep('done');
      } else {
        if (showGoogle) setGoogleToken(null); // a spent or rejected token is not reused
        setError(ERROR_TEXT[result.result] || GENERIC_ERROR);
        setErrorInProof(PROOF_ERRORS.includes(result.result));
      }
    } finally {
      setSubmitting(false);
    }
  }, [canConfirm, accessToken, proof, showGoogle, noteDeletionScheduled]);

  const handleFinish = useCallback(async () => {
    // The person has read the date: the signed-out side goes straight to Login.
    dismissDeletionScheduled?.();
    try {
      await logout();
    } catch (e) {
      console.warn('[DeleteAccountScreen] Sign-out failed:', e?.message);
    }
  }, [logout, dismissDeletionScheduled]);

  if (step === 'done') {
    return (
      <AccountDeletionDone dueDate={dueDate} wiped={wiped} onFinish={handleFinish} navigation={navigation} />
    );
  }

  // Back on the proof step returns to the warning; on the warning it leaves the flow (M-3).
  const handleBack = () => {
    if (step === 'proof') {
      setError('');
      setStep('warning');
    } else {
      navigation.goBack();
    }
  };

  const errorText = !!error && <Text style={styles.error}>{error}</Text>;

  const header = (
    <View style={styles.header}>
      <TouchableOpacity onPress={handleBack} testID="back">
        <Text style={styles.link}>{step === 'proof' ? '‹ Back' : '‹ Settings'}</Text>
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{step === 'proof' ? 'Confirm' : 'Delete my account'}</Text>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (step === 'warning') {
    const hasUnsaved = countsFailed || counts.memories > 0 || counts.drafts > 0;
    return (
      <SafeAreaView style={styles.container}>
        {header}
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Before you go</Text>
          <Text style={styles.body}>Here is exactly what will happen.</Text>
          <View style={styles.card}>
            <Text style={styles.point}>
              <Text style={styles.bold}>Straight away</Text> you are signed out on every device,
              nobody else can see you or your memories, and this phone is wiped.
            </Text>
            <Text style={styles.point}>
              <Text style={styles.bold}>For 14 days</Text> you can sign in again to cancel.
              Everything comes back.
            </Text>
            <Text style={styles.point}>
              <Text style={styles.bold}>After 14 days</Text> everything of yours is erased for good.
            </Text>
            <Text style={styles.point}>
              Memories you kept for a relative who has died disappear with you.
            </Text>
          </View>

          {hasUnsaved && (
            <View style={styles.warning}>
              <Text style={styles.warningTitle}>Not saved to FootPrint yet</Text>
              {countsFailed && (
                <Text style={styles.warningText}>
                  We could not check what is saved on this phone. Sync first to be safe.
                </Text>
              )}
              {!countsFailed && counts.memories > 0 && (
                <Text style={styles.warningText}>
                  {plural(counts.memories, 'memory has', 'memories have')} not uploaded yet.
                </Text>
              )}
              {!countsFailed && counts.drafts > 0 && (
                <Text style={styles.warningText}>
                  {plural(counts.drafts, 'draft was', 'drafts were')} never saved.
                </Text>
              )}
              <Text style={styles.warningText}>They will be lost when this phone is wiped.</Text>
              {(countsFailed || counts.memories > 0) && (
                <TouchableOpacity
                  testID="sync-now"
                  style={styles.syncButton}
                  onPress={handleSyncNow}
                  disabled={syncing}
                >
                  {syncing ? <ActivityIndicator size="small" color={palette.primaryText} />
                    : <Text style={styles.syncButtonText}>Sync now</Text>}
                </TouchableOpacity>
              )}
            </View>
          )}

          <TouchableOpacity testID="continue" style={styles.dangerButton} onPress={() => setStep('proof')}>
            <Text style={styles.primaryButtonText}>Continue</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.keep} onPress={() => navigation.goBack()}>
            <Text style={styles.link}>Keep my account</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {header}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.sectionLabel}>1 · PROVE IT'S YOU</Text>
        {noWayToProve ? (
          <Text style={styles.body}>
            {providerGoogle && !googleAvailable
              ? 'Google sign-in is not available on Android yet. Sign in on the web to delete your account.'
              : 'We cannot check who you are on this phone. Sign in on the web to delete your account.'}
          </Text>
        ) : showGoogle ? (
          <>
            <Text style={styles.body}>You sign in with Google, so there is no password to type.</Text>
            <TouchableOpacity
              testID="google-signin"
              style={styles.googleButton}
              onPress={() => promptAsync && request && promptAsync()}
            >
              <Ionicons name="logo-google" size={18} color={palette.googleBlue} />
              <Text style={styles.googleText}>
                {googleToken ? 'Signed in with Google' : 'Sign in with Google again'}
              </Text>
            </TouchableOpacity>
            {errorInProof && errorText}
            {hasPassword && (
              <TouchableOpacity testID="use-password" onPress={() => { setUseGoogle(false); setError(''); }}>
                <Text style={styles.link}>Use my password instead</Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          <>
            <TextInput
              testID="password"
              style={styles.input}
              placeholder="Your password"
              placeholderTextColor={palette.textFaint}
              accessibilityLabel="Your password"
              secureTextEntry
              autoCapitalize="none"
              value={password}
              onChangeText={setPassword}
            />
            {errorInProof && errorText}
            {googleOffered ? (
              <TouchableOpacity testID="use-google" onPress={() => { setUseGoogle(true); setError(''); }}>
                <Text style={styles.link}>I sign in with Google, not a password</Text>
              </TouchableOpacity>
            ) : !proofOptions && !googleAvailable ? (
              <Text style={styles.hint}>
                Google sign-in is not available on Android yet. Use your password or sign in on the
                web to delete your account.
              </Text>
            ) : null}
          </>
        )}

        <Text style={[styles.sectionLabel, styles.gap]}>2 · TYPE DELETE</Text>
        <TextInput
          testID="typed"
          style={styles.input}
          placeholder="DELETE"
          placeholderTextColor={palette.textFaint}
          accessibilityLabel="Type DELETE to confirm"
          autoCapitalize="characters"
          autoCorrect={false}
          value={typed}
          onChangeText={setTyped}
        />
        <Text style={styles.hint}>Capital letters, exactly as shown.</Text>

        {!errorInProof && errorText}

        <TouchableOpacity
          testID="confirm"
          style={[styles.dangerButton, !canConfirm && styles.disabled]}
          onPress={handleConfirm}
          disabled={!canConfirm}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canConfirm }}
        >
          {submitting ? <ActivityIndicator color={palette.onPrimary} />
            : <Text style={styles.primaryButtonText}>Delete my account</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.keep} onPress={() => navigation.goBack()}>
          <Text style={styles.link}>Keep my account</Text>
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
  content: { padding: 16, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: '700', color: p.textStrong, marginBottom: 4 },
  body: { fontSize: 15, color: p.textLabelSecondary, marginVertical: 6, lineHeight: 21 },
  card: { backgroundColor: p.card, borderRadius: 12, padding: 16, marginTop: 12 },
  point: { fontSize: 15, color: p.textStrong, lineHeight: 21, marginBottom: 10 },
  bold: { fontWeight: '700' },
  // The app's warning colour, and its tint as used for warning badges (ProfileScreen).
  warning: {
    backgroundColor: `${p.warning}20`, borderRadius: 12, padding: 16, marginTop: 14,
    borderWidth: 1, borderColor: p.warning,
  },
  warningTitle: { fontSize: 16, fontWeight: '700', color: p.warning, marginBottom: 6 },
  warningText: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21 },
  syncButton: {
    alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 8, backgroundColor: p.fillDelete,
  },
  syncButtonText: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  dangerButton: {
    backgroundColor: p.danger, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 20,
  },
  primaryButtonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  disabled: { opacity: 0.4 },
  keep: { alignItems: 'center', marginTop: 16 },
  link: { fontSize: 16, color: p.primaryText, fontWeight: '500', marginTop: 8 },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 8 },
  gap: { marginTop: 24 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17,
    color: p.textStrong, // 059: the field set no text colour (platform black = textStrong on White)
  },
  hint: { fontSize: 13, color: p.textMuted, marginTop: 8 },
  error: { fontSize: 14, color: p.danger, marginTop: 14 },
  googleButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, paddingVertical: 14, marginTop: 8,
  },
  googleText: { fontSize: 16, color: p.textStrong },
}));
