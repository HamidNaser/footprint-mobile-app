/**
 * SecondStepSetupScreen (feature 074, specs/074-settings-rest, User Story 1: two-step sign-in).
 *
 * 074 T058, built from `SecondStepSetupScreen.test.js` (T057, RED, already reviewed clean). The
 * phone mirror of the already-built, reviewed-clean web pair
 * (`foot-print-web/src/components/Security/SecondStepSetup.jsx`): two steps inside one screen,
 * not two separate routes, because `POST second-step/setup` needs a real password before a
 * secret/QR exists at all.
 *
 *   1. password only, "Continue" -- calls `SecondStepApi.setup({ password })` and, on success,
 *      reveals step 2.
 *   2. the picture (a `QrPicture` wrapper around `react-native-qrcode-svg`'s `<QRCode>`, drawn
 *      from the `otpauthUrl` `setup` returned), the typed key with Copy and a clipboard note,
 *      "Open authenticator app" (`Linking.openURL(otpauthUrl)`), the 6-digit code box and
 *      "Turn on" -- calls `SecondStepApi.enable({ password, code })`, reusing the password already
 *      captured in step 1 so the person is not asked for it twice.
 *
 * On a successful "Turn on", hands off to the shared `SpareCodesScreen`
 * (`navigate('SpareCodes', { spareCodes })`) -- the same contract
 * `SecondStepManageScreen.js`'s "Make new spare codes" flow already uses.
 *
 * Calls `SecondStepApi` directly rather than through `useAuth()`, following
 * `SecondStepManageScreen.js`'s precedent for a Settings action, not `SecondStepSignInScreen.js`'s
 * login-flow one (see that screen's own header for why its departure doesn't apply here).
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';

import { setup, enable } from '../api/SecondStepApi';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const WRONG_PASSWORD_MESSAGE = 'That is not your current password.';
const ALREADY_ON_MESSAGE = 'Two-step sign-in is already on.';
const NO_PASSWORD_MESSAGE = 'There is no password on this account to protect with two-step sign-in.';
const WRONG_CODE_MESSAGE = 'That code was not accepted. Please try again.';
const GENERIC_MESSAGE = "We couldn't check just now. Try again.";

const SETUP_MESSAGES = {
  wrong_password: WRONG_PASSWORD_MESSAGE,
  already_on: ALREADY_ON_MESSAGE,
  no_password: NO_PASSWORD_MESSAGE,
};

function messageForSetupError(err) {
  return SETUP_MESSAGES[err?.code] || err?.message || GENERIC_MESSAGE;
}

function messageForEnableError(err) {
  if (err?.code === 'invalid_code') return WRONG_CODE_MESSAGE;
  return SETUP_MESSAGES[err?.code] || err?.message || GENERIC_MESSAGE;
}

/**
 * The picture, drawn from the otpauth link `setup` returned. A testID+prop wrapper around
 * whichever real QR-rendering child is used (`react-native-qrcode-svg`'s `<QRCode>`,
 * `qrcode.react`'s `QRCodeSVG` equivalent on web) -- the wrapper is what the test contract pins
 * (testID + an `otpauthUrl` prop), not the library underneath it.
 */
function QrPicture({ otpauthUrl }) {
  return (
    <View testID="second-step-setup-qr-picture" otpauthUrl={otpauthUrl} style={qrPictureStyles.wrapper}>
      <QRCode value={otpauthUrl} size={180} />
    </View>
  );
}

// Plain, theme-free: this wrapper only centres the picture, declared outside any component so it
// is not re-created on every render.
const qrPictureStyles = StyleSheet.create({
  wrapper: { alignItems: 'center', justifyContent: 'center', marginVertical: 16 },
});

export default function SecondStepSetupScreen({ navigation }) {
  const stylesHook = useStyles();
  const { palette } = useLook();

  // 'password' | 'code'
  const [step, setStep] = useState('password');
  const [password, setPassword] = useState('');
  const [secret, setSecret] = useState('');
  const [otpauthUrl, setOtpauthUrl] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canContinue = !busy && password.length > 0;
  const canTurnOn = !busy && code.length === 6;

  const handleBack = () => {
    navigation.goBack();
  };

  const handleContinue = async () => {
    if (!canContinue) return;
    setError('');
    setBusy(true);
    try {
      const result = await setup({ password });
      setSecret(result?.secret ?? '');
      setOtpauthUrl(result?.otpauthUrl ?? '');
      setStep('code');
    } catch (err) {
      setError(messageForSetupError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(secret);
  };

  const handleOpenApp = () => {
    Linking.openURL(otpauthUrl);
  };

  const handleTurnOn = async () => {
    if (!canTurnOn) return;
    setError('');
    setBusy(true);
    try {
      const result = await enable({ password, code });
      navigation.navigate('SpareCodes', { spareCodes: result?.spareCodes ?? [] });
    } catch (err) {
      setError(messageForEnableError(err));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={stylesHook.header}>
      <TouchableOpacity onPress={handleBack} testID="back">
        <Text style={stylesHook.link}>‹ Settings</Text>
      </TouchableOpacity>
      <Text style={stylesHook.headerTitle}>Turn on two-step sign-in</Text>
      <View style={stylesHook.headerSpacer} />
    </View>
  );

  if (step === 'password') {
    return (
      <SafeAreaView style={stylesHook.container}>
        {header}
        <View style={stylesHook.content}>
          <Text style={stylesHook.label}>Password</Text>
          <TextInput
            testID="second-step-setup-password"
            style={stylesHook.input}
            placeholderTextColor={palette.textFaint}
            accessibilityLabel="Password"
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
            editable={!busy}
          />

          {!!error && <Text style={stylesHook.error}>{error}</Text>}

          <TouchableOpacity
            testID="second-step-setup-continue"
            style={[stylesHook.button, !canContinue && stylesHook.buttonDisabled]}
            onPress={handleContinue}
            disabled={!canContinue}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canContinue }}
          >
            {busy
              ? <ActivityIndicator color={palette.onPrimary} />
              : <Text style={stylesHook.buttonText}>Continue</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={stylesHook.container}>
      {header}
      <View style={stylesHook.content}>
        <Text style={stylesHook.body}>Scan this picture with your authenticator app.</Text>

        <QrPicture otpauthUrl={otpauthUrl} />

        <Text style={stylesHook.label}>Or type this key in by hand</Text>
        <Text style={stylesHook.secret}>{secret}</Text>

        <View style={stylesHook.row}>
          <TouchableOpacity testID="second-step-setup-copy" style={stylesHook.smallButton} onPress={handleCopy}>
            <Text style={stylesHook.smallButtonText}>Copy</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="second-step-setup-open-app" style={stylesHook.smallButton} onPress={handleOpenApp}>
            <Text style={stylesHook.smallButtonText}>Open authenticator app</Text>
          </TouchableOpacity>
        </View>
        <Text style={stylesHook.clipboardNote}>
          Other apps on this device may read what you copy to the clipboard.
        </Text>

        <Text style={stylesHook.label}>6-digit code</Text>
        <TextInput
          testID="second-step-setup-code"
          style={stylesHook.input}
          placeholderTextColor={palette.textFaint}
          accessibilityLabel="6-digit code"
          keyboardType="number-pad"
          autoCapitalize="none"
          autoCorrect={false}
          value={code}
          onChangeText={setCode}
          editable={!busy}
        />

        {!!error && <Text style={stylesHook.error}>{error}</Text>}

        <TouchableOpacity
          testID="second-step-setup-turn-on"
          style={[stylesHook.button, !canTurnOn && stylesHook.buttonDisabled]}
          onPress={handleTurnOn}
          disabled={!canTurnOn}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canTurnOn }}
        >
          {busy
            ? <ActivityIndicator color={palette.onPrimary} />
            : <Text style={stylesHook.buttonText}>Turn on</Text>}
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
  body: { fontSize: 15, color: p.textLabelSecondary, textAlign: 'center', lineHeight: 21, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '600', color: p.textMuted, marginBottom: 6, marginTop: 16 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17, color: p.textStrong,
  },
  secret: {
    fontSize: 17, fontWeight: '700', color: p.textStrong, letterSpacing: 2,
    textAlign: 'center', backgroundColor: p.card, borderRadius: 10, padding: 12,
  },
  error: { fontSize: 14, color: p.danger, marginTop: 14, textAlign: 'center' },
  button: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  link: { fontSize: 16, color: p.primaryText, fontWeight: '500' },
  row: { flexDirection: 'row', gap: 12, marginTop: 12 },
  smallButton: {
    flex: 1, backgroundColor: p.primary + '15', borderRadius: 10,
    paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center',
  },
  smallButtonText: { fontSize: 13, fontWeight: '600', color: p.primaryText, textAlign: 'center' },
  clipboardNote: { fontSize: 13, color: p.textMuted, marginTop: 10, lineHeight: 18 },
}));
