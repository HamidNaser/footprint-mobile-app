import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
// 074 T055a (US2, FR-019): the code step of a two-step reset, reused unmodified -- the same
// component `LoginScreen.js` already shows in its own place for an ordinary sign-in (T055).
import SecondStepSignInScreen from '../../screens/SecondStepSignInScreen';

/**
 * Setting a new password from a code sent by email.
 *
 * The backend has supported this from the start, and the endpoints were already declared in
 * this app's config -- they had simply never been called from anywhere. There was no way to
 * reset a password on a phone at all.
 *
 * Two steps, because the code arrives by email: somebody has to leave the app and come
 * back, and a single form would sit half-filled while they went looking for it.
 *
 * 074 T055a (FR-019, owner decision 074-Q1 option A): a successful reset now signs the person
 * in automatically -- asking for the 6-digit two-step code first when it is on -- the same way
 * signing in does, instead of sending them back to the ordinary sign-in form to type their new
 * password by hand. It reuses the exact mechanism T055 built for `LoginScreen`:
 * `resetPasswordWithCode` (`AuthContext.js`) now stores the session itself (via `saveAuth`) when
 * two-step is off, and answers `{ twoStepRequired, challenge }` -- never tokens -- when it is
 * on. `SecondStepSignInScreen` -- the same component, unmodified, that `LoginScreen` already
 * shows for an ordinary sign-in's code step -- is shown here in its place; a successful code
 * has already stored the session by the time `onSuccess` runs, exactly as it has for
 * `LoginScreen`'s own second step.
 */
export default function ForgotPasswordModal({ visible, initialEmail = '', onClose, onDone }) {
  const { requestPasswordReset, resetPasswordWithCode } = useAuth();
  const styles = useStyles();
  const { look, palette } = useLook();

  const [step, setStep] = useState('request');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // 074 T055a: set when a reset answers a two-step challenge instead of a session -- mirrors
  // `LoginScreen`'s own `challenge` state (T055). While this holds, the modal shows
  // `SecondStepSignInScreen` for the code step in place of the reset form.
  const [challenge, setChallenge] = useState(null);

  const close = () => {
    setStep('request');
    setCode('');
    setPassword('');
    setConfirm('');
    setError('');
    setChallenge(null);
    onClose?.();
  };

  const sendCode = async () => {
    setError('');
    setBusy(true);
    try {
      await requestPasswordReset(email.trim());
      setStep('reset');
    } catch (err) {
      setError(err.message || 'Could not send the code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Cross-platform alert, matching LoginScreen.js's own helper of the same name/shape --
  // duplicated rather than shared, following this repo's existing convention of each
  // screen/modal keeping its own copy. `onDismiss`, when given, fires once the alert itself has
  // actually been dismissed: `window.alert` already blocks until then, so it runs straight
  // after on web; native `Alert.alert` does not block, so it is wired to the button's own
  // `onPress` instead (074 T055a fix round 1, Important 2 -- see `closeAfterDeletionNotice`).
  const showAlert = (title, message, onDismiss) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
      onDismiss?.();
    } else {
      Alert.alert(title, message, onDismiss ? [{ text: 'OK', onPress: onDismiss }] : undefined);
    }
  };

  // 074 T055a fix round 1 (Important 2): the deletion-cancelled notice (feature 042) must
  // outlive this modal's own dismissal on iOS. `close()` flips the parent's `visible` prop,
  // which starts dismissing this component's RN <Modal> -- and `saveAuth` has already flipped
  // `isAuthenticated` by the time this runs, so `AppNavigator` swaps screens in that same
  // commit. `Alert.alert` presents over the top-most presented view controller, which at that
  // instant is the RN Modal on its way down, and dismissing a presenting controller typically
  // takes its own presented alert down with it -- so an alert raised immediately before `close()`
  // can vanish unseen. `LoginScreen.js`'s own `notifyIfDeletionCancelled` has no such problem (no
  // modal is being dismissed there), which is why this risk is new to the reset path
  // specifically. Fixed structurally, not with a timer or a hand-off to `LoginScreen.js`: the
  // alert is shown first, while the Modal is still fully presented, and `close()` only runs from
  // the alert's own dismissal (its button's `onPress`) -- so the Modal is never asked to dismiss
  // while the alert is still live. `resetPasswordWithCode`'s response carries the same
  // `deletionCancelled` field `login`'s does -- read here the same way, not dropped.
  const closeAfterDeletionNotice = (result) => {
    if (result?.deletionCancelled === true) {
      showAlert('Your account deletion was cancelled', 'Everything is back as it was.', close);
    } else {
      close();
    }
  };

  const savePassword = async () => {
    setError('');

    // Checked here because the server cannot tell a typo from an intention, and would set
    // the mistyped password quite happily.
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }

    setBusy(true);
    try {
      const result = await resetPasswordWithCode(email.trim(), code.trim(), password);
      // FR-019: a reset with two-step on is not a sign-in yet -- show the code step instead
      // of closing, the same way LoginScreen shows SecondStepSignInScreen for an ordinary
      // sign-in (T055).
      if (result?.twoStepRequired) {
        setChallenge(result.challenge);
        return;
      }
      // Two-step off: resetPasswordWithCode has already stored the session (saveAuth) -- the
      // person is signed in already. Close so the navigator's own isAuthenticated swap takes
      // them to the main app, exactly as an ordinary sign-in does; no more "sign in with your
      // new password" message, because there is nothing left to sign in to. Closing is deferred
      // until after any deletion-cancelled notice is actually dismissed -- see
      // `closeAfterDeletionNotice` above.
      closeAfterDeletionNotice(result);
    } catch (err) {
      setError(err.message || 'That code was not accepted. It may have expired.');
    } finally {
      setBusy(false);
    }
  };

  // `loginSecondStep` (called inside SecondStepSignInScreen) has already stored the session via
  // `saveAuth` by the time this runs -- just close, so the navigator's own isAuthenticated swap
  // sends the person to the main app, exactly as `LoginScreen`'s own second step does.
  const handleChallengeSuccess = () => {
    close();
  };

  // 074 T055a fix (mirrors the web's T035a fix round 1, Important 2): by the time the code step
  // appears on a reset, the backend has ALREADY written the new password, spent the reset code
  // and revoked every refresh token -- unlike login's own "back", which undoes nothing
  // server-side. Returning to the "enter the code" form here would be a dead end: re-entering a
  // code gets "That code was not accepted" (it is already spent), and "Send a new code" would
  // burn a fresh code for a reset that already succeeded. Closing the modal instead returns the
  // person to the ordinary sign-in form, where their new password genuinely works -- which is
  // what `SecondStepSignInScreen`'s own "Back to log in" label actually promises.
  const handleChallengeBack = () => {
    close();
  };

  if (challenge) {
    return (
      <Modal visible={visible} animationType="slide" transparent onRequestClose={handleChallengeBack}>
        <SecondStepSignInScreen
          challenge={challenge}
          onSuccess={handleChallengeSuccess}
          onBack={handleChallengeBack}
        />
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.panel}>
          <TouchableOpacity testID="forgot-close" style={styles.close} onPress={close} accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={palette.textGrey} />
          </TouchableOpacity>

          <ScrollView keyboardShouldPersistTaps="handled">
            {step === 'request' ? (
              <>
                <Text style={styles.title}>Reset your password</Text>
                <Text style={styles.desc}>
                  We will email you a six-digit code. It is good for 15 minutes.
                </Text>

                <Text style={styles.label}>Email</Text>
                <TextInput
                  testID="forgot-email"
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  placeholder="you@example.com"
                  placeholderTextColor={placeholderColour({ look, palette })}
                />

                {!!error && <Text style={styles.error}>{error}</Text>}

                <TouchableOpacity
                  testID="forgot-send-code"
                  style={[styles.submit, (busy || !email.trim()) && styles.submitDisabled]}
                  onPress={sendCode}
                  disabled={busy || !email.trim()}
                >
                  {busy
                    ? <ActivityIndicator color={palette.onPrimary} />
                    : <Text style={styles.submitText}>Send the code</Text>}
                </TouchableOpacity>

                {/* Said plainly: somebody who signed up with Google otherwise assumes this
                    is not for them. It is -- it adds a password to the account they have,
                    and Google sign-in keeps working. */}
                <Text style={styles.note}>
                  This works even if you normally sign in with Google. It adds a password —
                  it does not replace anything.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.title}>Enter the code</Text>
                <Text style={styles.desc}>We sent a six-digit code to {email}.</Text>

                <Text style={styles.label}>Code</Text>
                <TextInput
                  testID="forgot-code"
                  style={[styles.input, styles.codeInput]}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="000000"
                  placeholderTextColor={placeholderColour({ look, palette })}
                />

                <Text style={styles.label}>New password</Text>
                <TextInput
                  testID="forgot-password"
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="newPassword"
                />

                <Text style={styles.label}>Confirm password</Text>
                <TextInput
                  testID="forgot-confirm"
                  style={styles.input}
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="newPassword"
                />

                {!!error && <Text style={styles.error}>{error}</Text>}

                <TouchableOpacity
                  testID="forgot-submit"
                  style={[styles.submit, (busy || code.length !== 6 || !password) && styles.submitDisabled]}
                  onPress={savePassword}
                  disabled={busy || code.length !== 6 || !password}
                >
                  {busy
                    ? <ActivityIndicator color={palette.onPrimary} />
                    : <Text style={styles.submitText}>Set the password</Text>}
                </TouchableOpacity>

                {/* The reset revokes every refresh token. Better said before than
                    discovered after. */}
                <Text style={styles.note}>
                  This signs you out everywhere else. You will need to sign in again on
                  your other devices.
                </Text>

                <TouchableOpacity testID="forgot-send-new-code" style={styles.secondary} onPress={() => setStep('request')}>
                  <Text style={styles.secondaryText}>Send a new code</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: p.overlayModal,
  },
  panel: {
    maxHeight: '85%',
    padding: 24,
    borderRadius: 14,
    backgroundColor: p.surface,
  },
  close: { position: 'absolute', top: 10, right: 12, zIndex: 1, padding: 6 },
  title: { fontSize: 20, fontWeight: '600', color: p.textDeep, marginBottom: 8 },
  desc: { fontSize: 14, lineHeight: 20, color: p.textSecondary, marginBottom: 20 },
  label: { fontSize: 13, fontWeight: '500', color: p.textDark, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: p.lineInput,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 16,
    color: p.textStrong, // 059: the field set no text colour (platform black = textStrong on White)
  },
  // Six digits read off a screen and typed in one go: spacing them makes a transposed
  // pair visible before it is submitted.
  codeInput: { fontSize: 22, letterSpacing: 8, textAlign: 'center' },
  submit: {
    paddingVertical: 13,
    borderRadius: 8,
    backgroundColor: p.primary,
    alignItems: 'center',
  },
  submitDisabled: { backgroundColor: p.primaryDisabled },
  submitText: { color: p.onPrimary, fontSize: 15, fontWeight: '500' },
  secondary: { marginTop: 10, paddingVertical: 8, alignItems: 'center' },
  secondaryText: { color: p.primaryText, fontSize: 13 },
  error: {
    marginBottom: 14,
    padding: 10,
    borderRadius: 6,
    backgroundColor: p.dangerTintForm,
    color: p.dangerMaterial,
    fontSize: 13,
  },
  note: { marginTop: 14, fontSize: 12, lineHeight: 18, color: p.textGreyMid },
}));
