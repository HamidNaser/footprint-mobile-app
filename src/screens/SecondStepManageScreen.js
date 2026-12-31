/**
 * SecondStepManageScreen (feature 074, specs/074-settings-rest, User Story 2: two-step sign-in).
 *
 * 074 T058, built from `SecondStepManageScreen.test.js` (T056a, RED, already reviewed clean). One
 * screen, two modes, read off `route.params.action`: `'turnOff'` (FR-005) starts on a yes/no
 * confirmation ("Turn off two-step sign-in?") before ever asking for a password or code;
 * `'newSpareCodes'` (FR-004) skips straight to the password+code step -- no confirmation, per the
 * task line. Both then share the same password+code form, mirroring
 * `SecondStepSignInScreen.js`'s own field/toggle shape (a password field, a 6-digit code field,
 * and "Use a spare code" to swap it for a spare-code field), gated so submit can never fire with
 * an incomplete pair.
 *
 * On success, `turnOff` has nothing further to show and goes back immediately
 * (`navigation.goBack()`, the same as a successful `ChangePasswordScreen` submit);
 * `newSpareCodes` hands the new ten codes forward to the shared `SpareCodesScreen` --
 * `navigate('SpareCodes', { spareCodes })`, never rendered inline here and never a `goBack()` of
 * its own, since this screen is handing off forward, not returning (see the test file's own "fix
 * round 1" note for why the codes are not shown inline).
 *
 * Wrong password (403 `wrong_password`) and wrong code (400 `invalid_code`) show their own,
 * distinct messages and leave the form up, pointed at the field they are about, for another try.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { disable, refreshSpareCodes } from '../api/SecondStepApi';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const WRONG_PASSWORD_MESSAGE = 'That password was not right. Please try again.';
const WRONG_CODE_MESSAGE = 'That code was not accepted. Please try again.';
const GENERIC_MESSAGE = "We couldn't check just now. Try again.";

function messageForError(err) {
  if (err?.code === 'wrong_password') return WRONG_PASSWORD_MESSAGE;
  if (err?.code === 'invalid_code') return WRONG_CODE_MESSAGE;
  return err?.message || GENERIC_MESSAGE;
}

export default function SecondStepManageScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const action = route?.params?.action;

  // 'confirm' only ever applies to turnOff; newSpareCodes starts straight on the form.
  const [step, setStep] = useState(action === 'turnOff' ? 'confirm' : 'form');
  const [useSpare, setUseSpare] = useState(false);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [spareCode, setSpareCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = !busy && password.length > 0 && (useSpare ? spareCode.length > 0 : code.length > 0);

  const handleConfirmYes = () => {
    setStep('form');
  };

  const handleCancel = () => {
    navigation.goBack();
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setError('');
    setBusy(true);
    try {
      const proof = useSpare ? { spareCode } : { code };
      if (action === 'turnOff') {
        await disable({ password, ...proof });
        navigation.goBack();
      } else {
        const result = await refreshSpareCodes({ password, ...proof });
        navigation.navigate('SpareCodes', { spareCodes: result?.spareCodes ?? [] });
      }
    } catch (err) {
      setError(messageForError(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleSpare = () => {
    setUseSpare((prev) => !prev);
    setError('');
  };

  if (step === 'confirm') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.title}>Turn off two-step sign-in?</Text>
          <Text style={styles.body}>
            You will only need your password to sign in after this.
          </Text>

          <TouchableOpacity
            testID="second-step-manage-confirm-yes"
            style={styles.button}
            onPress={handleConfirmYes}
          >
            <Text style={styles.buttonText}>Yes, turn it off</Text>
          </TouchableOpacity>

          <TouchableOpacity testID="second-step-manage-confirm-cancel" onPress={handleCancel}>
            <Text style={styles.link}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>
          {action === 'turnOff' ? 'Confirm to turn off two-step sign-in' : 'Make new spare codes'}
        </Text>

        <Text style={styles.label}>Password</Text>
        <TextInput
          testID="second-step-manage-password"
          style={styles.input}
          placeholderTextColor={palette.textFaint}
          accessibilityLabel="Password"
          secureTextEntry
          autoCapitalize="none"
          value={password}
          onChangeText={setPassword}
          editable={!busy}
        />

        {useSpare ? (
          <TextInput
            testID="second-step-manage-spare-code"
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
            testID="second-step-manage-code"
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
          testID="second-step-manage-submit"
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
        >
          {busy
            ? <ActivityIndicator color={palette.onPrimary} />
            : <Text style={styles.buttonText}>
                {action === 'turnOff' ? 'Turn off' : 'Make new spare codes'}
              </Text>}
        </TouchableOpacity>

        <TouchableOpacity testID="second-step-manage-use-spare" onPress={toggleSpare} disabled={busy}>
          <Text style={styles.link}>
            {useSpare ? 'Use the 6-digit code instead' : 'Use a spare code'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity testID="second-step-manage-cancel" onPress={handleCancel} disabled={busy}>
          <Text style={styles.link}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  content: { flex: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '600', color: p.textStrong, textAlign: 'center', marginBottom: 16 },
  body: { fontSize: 15, color: p.textLabelSecondary, textAlign: 'center', lineHeight: 21, marginBottom: 24 },
  label: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 6, marginTop: 16 },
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
  link: { fontSize: 15, color: p.primaryText, fontWeight: '500', textAlign: 'center', marginTop: 20 },
}));
