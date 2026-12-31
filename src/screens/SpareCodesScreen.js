/**
 * SpareCodesScreen (feature 074, specs/074-settings-rest, User Story 1: two-step sign-in).
 *
 * 074 T058, built from `SpareCodesScreen.test.js` (T057, RED). Shows the ten spare codes a
 * successful "Turn on" (`SecondStepSetupScreen.js`) or "Make new spare codes"
 * (`SecondStepManageScreen.js`) just minted, with Copy and Download, and requires the tick before
 * Done -- FR-002's "show them exactly once... require the person to confirm they saved them."
 *
 * A plain, stateless presentational screen, mirroring the already-built, reviewed-clean web
 * equivalent (`foot-print-web/src/components/Security/SpareCodes.jsx`): it reads its ten codes
 * from `route.params.spareCodes` -- the one contract `SecondStepManageScreen.test.js` (T056a) and
 * `SecondStepSetupScreen.test.js` (this same task) both already pin
 * (`navigate('SpareCodes', { spareCodes })`) -- and never calls any `SecondStepApi` function
 * itself, so there is no way to fetch or re-fetch a lost set: leaving this screen loses the codes,
 * by design.
 *
 * Copy: `expo-clipboard`'s `Clipboard.setStringAsync`, this app's own existing convention
 * (`ShareMemorySheet.js`). Download: `Share.share({ message })` from `react-native`, the same
 * app's existing share-sheet convention for "hand this content to whatever the person picks" --
 * there is no established "save straight to disk" path on this platform to reuse instead.
 *
 * The tick follows `AddRelativeScreen.js`'s own `Tick` convention (`accessibilityRole="checkbox"`,
 * `accessibilityState={{ checked, disabled }}`), and Done's handler is a no-op while disabled, not
 * relying on the `disabled` prop alone (this screen's own second line of defence for a gated
 * button). Done ends the flow with `navigation.navigate('Settings')`: this screen is reached from
 * two different places, so a plain `goBack()` would return to whichever password/code form sent it
 * here rather than to Settings. (Whole-branch review fix, Important 5: it was `popToTop?.()`,
 * borrowed from `FamilyScreen.js`'s `onHome`, which lands on Home -- `Settings` is a pushed screen
 * on the same root stack, so the top of the stack is `MainTabs`, not Settings. See `handleDone`.)
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Share } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';

import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

const CLIPBOARD_NOTE = 'Other apps on this device may read what you copy to the clipboard.';

export default function SpareCodesScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const spareCodes = route?.params?.spareCodes ?? [];
  const [saved, setSaved] = useState(false);

  const handleCopy = async () => {
    await Clipboard.setStringAsync(spareCodes.join('\n'));
  };

  const handleDownload = async () => {
    await Share.share({ message: spareCodes.join('\n') });
  };

  const handleToggleSaved = () => setSaved((prev) => !prev);

  // A second line of defence, not just the `disabled` prop: Done must never end the flow with
  // an un-ticked box, however it got pressed.
  const handleDone = () => {
    if (!saved) return;
    // Whole-branch review fix (Important 5), reproduced live: this was `navigation.popToTop?.()`,
    // on the reasoning that `goBack()` would return to whichever password/code form sent this
    // screen here. That half was right; the destination was wrong. `Settings` is itself a pushed
    // `Stack.Screen` on the same root stack as the two-step screens (`AppNavigator.js`:
    // `MainTabs` first, then `Settings`, then `SecondStepSetup` / `SecondStepManage` /
    // `SpareCodes`), so popping to the *top* pops Settings off as well and lands on Home --
    // not where someone who just turned two-step on from Settings expects to be. `FamilyScreen.js`'s
    // `onHome` precedent was about going Home, which is exactly what it does here, and exactly
    // what is not wanted.
    //
    // Named instead: `navigate('Settings')` goes back to the `Settings` entry already in the
    // stack's history (React Navigation pops to an existing route of that name rather than
    // pushing a second copy), unwinding the two-step screens on the way, with no dependence on
    // how many of them are stacked up.
    navigation.navigate('Settings');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} testID="back">
          <Text style={styles.link}>‹ Settings</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Your spare codes</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Save these ten codes somewhere safe. Each one lets you sign in once if you cannot use
          your authenticator app.
        </Text>

        <View style={styles.codesGrid}>
          {spareCodes.map((code, index) => (
            <Text key={`${code}-${index}`} style={styles.code}>{code}</Text>
          ))}
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity testID="spare-codes-copy" style={styles.actionButton} onPress={handleCopy}>
            <Text style={styles.actionButtonText}>Copy</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="spare-codes-download" style={styles.actionButton} onPress={handleDownload}>
            <Text style={styles.actionButtonText}>Download</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.clipboardNote}>{CLIPBOARD_NOTE}</Text>

        <TouchableOpacity
          testID="spare-codes-tick"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: saved }}
          style={styles.tickRow}
          onPress={handleToggleSaved}
        >
          <Ionicons
            name={saved ? 'checkbox' : 'square-outline'}
            size={24}
            color={saved ? palette.primaryText : palette.textMuted}
          />
          <Text style={styles.tickText}>I have saved these</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="spare-codes-done"
          style={[styles.button, !saved && styles.buttonDisabled]}
          onPress={handleDone}
          disabled={!saved}
          accessibilityRole="button"
          accessibilityState={{ disabled: !saved }}
        >
          <Text style={styles.buttonText}>Done</Text>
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
  intro: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21, marginBottom: 20 },
  codesGrid: {
    flexDirection: 'row', flexWrap: 'wrap', backgroundColor: p.card, borderRadius: 12,
    padding: 16, marginBottom: 16,
  },
  code: {
    width: '50%', fontSize: 16, fontWeight: '600', color: p.textStrong,
    letterSpacing: 1, marginBottom: 12,
  },
  actionsRow: { flexDirection: 'row', gap: 12 },
  actionButton: {
    flex: 1, backgroundColor: p.primary + '15', borderRadius: 10,
    paddingVertical: 12, alignItems: 'center',
  },
  actionButtonText: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  clipboardNote: { fontSize: 13, color: p.textMuted, marginTop: 10, lineHeight: 18 },
  tickRow: { flexDirection: 'row', alignItems: 'center', marginTop: 28, gap: 10 },
  tickText: { fontSize: 15, color: p.textStrong },
  button: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 24,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: p.onPrimary, fontSize: 17, fontWeight: '700' },
  link: { fontSize: 16, color: p.primaryText, fontWeight: '500' },
}));
