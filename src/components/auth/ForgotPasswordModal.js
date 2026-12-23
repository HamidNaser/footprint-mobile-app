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
 *
 * 074 T055a fix round 2: the deletion-cancelled notice (feature 042) is no longer raised from
 * inside this component at all -- see `onDone` below. Round 1 tried to fix the notice going
 * unseen on iOS by making `close()` fire only from the alert's own button `onPress`, which did
 * not touch the actual cause: `close()` was never the only thing capable of tearing this
 * `<Modal>` down. `saveAuth` (inside `resetPasswordWithCode`/`loginSecondStep`) flips
 * `isAuthenticated` to `true` before either call even returns here, and `AppNavigator` renders
 * `LoginScreen` -- the component this modal is mounted inside -- only on the signed-out branch
 * of its stack. The moment that flip lands, React removes `LoginScreen` from the tree, and
 * because this is a native-stack navigator, that is a real iOS view-controller removal -- which
 * takes this `<Modal>`'s own presented view controller down with it, and any `Alert.alert`
 * presented on top of *that* along with it, regardless of this component's own `visible`/`close()`
 * state. No ordering trick inside this file's own lifecycle can fix that, because the thing
 * doing the tearing-down lives one level up, in `AppNavigator`, not here.
 *
 * `LoginScreen.js`'s own `notifyIfDeletionCancelled` -- used for a direct password/Google/
 * Facebook sign-in -- has no such problem: it calls `Alert.alert` directly against the screen's
 * own presented surface, with no RN `<Modal>` in between to drag the alert down when the screen
 * is removed. So the fix is to stop raising the notice from here and instead hand the
 * `deletionCancelled` fact up to `LoginScreen.js` through `onDone` -- the same prop this
 * component already accepted -- and let `LoginScreen.js` raise it exactly the way it already
 * does for its own direct sign-in, through the very same `notifyIfDeletionCancelled` function,
 * not a parallel copy of it. `close()` (hiding this `<Modal>`) and the call to `onDone` both
 * happen synchronously, in that order, with nothing awaited in between -- the same shape
 * `LoginScreen.handleEmailAuth` already has (`saveAuth` flips `isAuthenticated` deep inside
 * `login()`, then `notifyIfDeletionCancelled(result)` runs synchronously the moment `login()`
 * resolves) -- so the reset path now races the exact same way the already-working direct
 * sign-in path does, rather than a different, worse way.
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
  // 074 T055a fix round 2 (lower-severity item b): a token-less 200 (see `savePassword`'s catch
  // below) describes a reset that genuinely *succeeded* server-side -- only the automatic
  // sign-in continuation is missing -- so it is kept out of `error`'s red/danger styling and
  // shown here instead, in the same neutral tint `noticeText`/`LocationPicker.web.js` already use
  // elsewhere in this app for an informational (non-error) line.
  const [notice, setNotice] = useState('');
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
    setNotice('');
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

  const savePassword = async () => {
    setError('');
    setNotice('');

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
      // person is signed in already. `close()` hides this Modal and resets this component's own
      // state; `onDone(result)` right after -- synchronously, nothing awaited in between -- hands
      // the full result (including `deletionCancelled`, when present) up to `LoginScreen.js`,
      // which raises the same notice its own direct sign-in already does. See this file's own
      // header comment (fix round 2) for why the notice can no longer be raised from here.
      close();
      onDone?.(result);
    } catch (err) {
      // 074 T055a fix round 1 (Important 1): a 200 that reached here with no real access token
      // (AuthContext.resetPasswordWithCode's own guard) means the password change genuinely
      // already succeeded server-side -- only the automatic sign-in continuation is missing --
      // so fix round 2 (lower-severity item b) shows it as a neutral notice, not a red/danger
      // error, distinguished by the marker AuthContext attaches (`err.code`) rather than by
      // matching the message text.
      if (err?.code === 'PASSWORD_CHANGED_NO_SESSION') {
        setNotice(err.message);
      } else {
        setError(err.message || 'That code was not accepted. It may have expired.');
      }
    } finally {
      setBusy(false);
    }
  };

  // `loginSecondStep` (called inside SecondStepSignInScreen) has already stored the session via
  // `saveAuth` by the time this runs. `close()` then `onDone(session)`, synchronously and in that
  // order, for the same reason `savePassword`'s own success branch above does it: `session` is
  // `loginSecondStep`'s raw response, which carries `deletionCancelled` through unchanged exactly
  // like every other sign-in path in `AuthContext.js` -- so a two-step-on reset gets the same
  // notice a two-step-off one does, not a narrower one.
  const handleChallengeSuccess = (session) => {
    close();
    onDone?.(session);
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
                {!!notice && <Text testID="forgot-notice" style={styles.notice}>{notice}</Text>}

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
  // 074 T055a fix round 2 (lower-severity item b): the same box shape as `error` above, but the
  // neutral `noticeTint`/`noticeText` pair `LocationPicker.web.js` already uses elsewhere in this
  // app for an informational line -- this message describes a reset that already succeeded, so
  // it never belongs in the red/danger styling `error` uses.
  notice: {
    marginBottom: 14,
    padding: 10,
    borderRadius: 6,
    backgroundColor: p.noticeTint,
    color: p.noticeText,
    fontSize: 13,
  },
  note: { marginTop: 14, fontSize: 12, lineHeight: 18, color: p.textGreyMid },
}));
