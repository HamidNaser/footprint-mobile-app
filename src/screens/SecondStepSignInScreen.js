/**
 * SecondStepSignInScreen (feature 074, specs/074-settings-rest, User Story 2: two-step sign-in).
 *
 * The code step of a two-step sign-in (`a-p-2fa-signin`): log-in asks for the 6-digit code from
 * an authenticator app, with "Use a spare code" as an alternative and "Back to log in" to give up
 * and return to the password form. Mirrors the web's `SecondStepForm.jsx` (074 T035).
 *
 * Props: `{ challenge, onSuccess, onBack }`. `challenge` is the opaque value `login()` (or, once
 * T055a wires it in, `resetPasswordWithCode()`) returned; this screen never looks inside it, only
 * hands it back to `loginSecondStep` along with whatever the person typed. `onSuccess` is called
 * with the finished session exactly as `loginSecondStep` resolved it -- this screen does not
 * reshape it -- and `onBack` when the person asks to return to the password form, without ever
 * calling `loginSecondStep`.
 *
 * Reads `loginSecondStep` off `useAuth()`, matching this repo's own convention for every other
 * screen that needs an auth call (`ChangePasswordScreen.js`, `LoginScreen.js`) rather than
 * importing a service module directly the way the web's sibling does -- see
 * `AuthContext.secondStep.test.js`'s file header for why that is this screen's one deliberate
 * platform-specific departure from the web.
 *
 * A wrong code (401 `invalid_code`), a locked account (429 `too_many_attempts`) and an expired or
 * forged challenge (401 `challenge_expired`) each show their own distinct message (FR-017) and
 * leave the person on whichever form -- 6-digit or spare -- they were already using; none of them
 * ever route back to the password step on their own.
 */
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../context/AuthContext';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const GENERIC_MESSAGE = 'That code was not accepted. Please try again.';

export default function SecondStepSignInScreen({ challenge, onSuccess, onBack }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { loginSecondStep } = useAuth();

  const [useSpare, setUseSpare] = useState(false);
  const [code, setCode] = useState('');
  const [spareCode, setSpareCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = !busy && (useSpare ? spareCode.length > 0 : code.length > 0);

  const handleContinue = async () => {
    setError('');
    setBusy(true);
    try {
      const proof = useSpare ? { spareCode } : { code };
      const session = await loginSecondStep(challenge, proof);
      onSuccess(session);
    } catch (err) {
      setError(err?.message || GENERIC_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  const toggleSpare = () => {
    setUseSpare((prev) => !prev);
    setError('');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Enter the 6-digit code from your app</Text>

        {useSpare ? (
          <TextInput
            testID="second-step-spare-code"
            style={styles.input}
            placeholderTextColor={palette.textFaint}
            accessibilityLabel="Spare code"
            autoCapitalize="none"
            autoCorrect={false}
            value={spareCode}
            onChangeText={setSpareCode}
            editable={!busy}
          />
        ) : (
          <TextInput
            testID="second-step-code"
            style={styles.input}
            placeholderTextColor={palette.textFaint}
            accessibilityLabel="6-digit code"
            keyboardType="number-pad"
            autoCapitalize="none"
            autoCorrect={false}
            value={code}
            onChangeText={setCode}
            editable={!busy}
          />
        )}

        {!!error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          testID="second-step-continue"
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          onPress={handleContinue}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
        >
          <Text style={styles.buttonText}>Continue</Text>
        </TouchableOpacity>

        <TouchableOpacity testID="second-step-use-spare" onPress={toggleSpare} disabled={busy}>
          <Text style={styles.link}>
            {useSpare ? 'Use the 6-digit code instead' : 'Use a spare code'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity testID="second-step-back" onPress={onBack} disabled={busy}>
          <Text style={styles.link}>Back to log in</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  content: { flex: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '600', color: p.textStrong, textAlign: 'center', marginBottom: 24 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17,
    color: p.textStrong, textAlign: 'center', letterSpacing: 4,
  },
  error: { fontSize: 14, color: p.danger, marginTop: 14, textAlign: 'center' },
  button: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  link: { fontSize: 15, color: p.primaryText, fontWeight: '500', textAlign: 'center', marginTop: 20 },
}));
