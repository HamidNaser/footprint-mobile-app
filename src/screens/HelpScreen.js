/**
 * HelpScreen (feature 055, specs/055-settings-and-account, User Story 2: Get help).
 *
 * Settings, About group, "Help": the same seven questions and answers as the web `HelpPage`
 * (055 T006/T008) -- FR-009 requires both platforms to read identically, so the wording here is
 * copied verbatim rather than written fresh.
 *
 * The third answer names both platforms ("On the web... on the phone...") rather than two
 * separate answers -- the web half is as the contract has it; the phone half was rewritten by 071
 * (the icon on the memory's card; Settings, Sharing, Groups). Showing only the phone half would hide the
 * real difference from anyone comparing the two, or reading this on the phone before looking at
 * the web.
 *
 * `SUPPORT_EMAIL` (config/support.js) is the one place the support address lives (FR-010). An
 * empty string there hides "Still stuck?" and "Email us" entirely -- never a button that opens a
 * mail client with no address to send to.
 *
 * 074 T069 (US6, FR-018, SC-008, following T069a's RED tests): a "Getting started" row at the
 * foot of the list, unconditional for every signed-in account -- new or old, including one that
 * never owed the welcome -- so there is no `GET welcome` read to decide whether to show it (that
 * question belongs only to the real `WelcomeScreen` gate, never to this row). "Show the welcome"
 * never renders `WelcomeScreen` itself: `WelcomeScreen` is already mounted once, permanently, as
 * a sibling overlay in `AppNavigator.js` (`:516`, "over the app, not instead of it"), so this
 * screen only *asks*, via `services/welcomeReplayBridge.js`, for whatever is listening above the
 * routes to open a replay instance. `AppNavigator.js` renders a second,
 * conditionally-mounted `<WelcomeScreen replay onFinish={...} />` that subscribes to this same
 * bridge and shows itself once asked -- the exact mirror of web's
 * `welcomeReplayBridge.js`/`WelcomeReplayHost.jsx` pair (074 T068), chosen for the same
 * "one already-mounted gate instance that a routed page cannot reach by a prop or a ref of its
 * own" reason given in `HelpScreen.test.js`'s own header. The replay is client-only: it needs no
 * network call to open, and (per R17, `WelcomeScreen`'s own `replay` flag) never calls
 * `welcome/done`.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SUPPORT_EMAIL } from '../config/support';
import { requestWelcomeReplay } from '../services/welcomeReplayBridge';
import { makeStyles } from '../theme/makeStyles';

const QUESTIONS = [
  {
    question: 'How do I add a memory?',
    answer: 'Open your Journal and add a memory for the day. On the phone, use the add button.',
  },
  {
    question: 'How do I bring in old photos?',
    answer: 'Open Settings and choose "Import photos".',
  },
  {
    question: 'Who can see my memories?',
    answer:
      'Only the people you choose. Each memory shows who can see it. On the web, open Settings, ' +
      'then Sharing, to change it; on the phone, tap the small icon beside the pencil on the ' +
      "memory's card in your Journal. To make or manage groups on the phone, open Settings, " +
      'then Sharing, then Groups.',
  },
  {
    question: 'How do I add my family?',
    answer:
      'Open Family and choose "Invite family." Add someone already on FootPrint by their email ' +
      "or FootPrint ID, or send them an invitation if they're not.",
  },
  {
    question: 'I forgot my password.',
    answer: 'On the sign-in screen, choose "Forgot password?" and follow the email.',
  },
  {
    question: 'How do I change my password?',
    answer: 'Settings, then Security (on the phone: Change password).',
  },
  {
    question: 'How do I delete my account?',
    answer: 'Settings, then Privacy (on the phone: Delete my account).',
  },
];

export default function HelpScreen({ navigation }) {
  const styles = useStyles();
  const handleEmailUs = () => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} testID="back">
          <Text style={styles.link}>‹ Settings</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Help</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {QUESTIONS.map(({ question, answer }) => (
          <View style={styles.qaItem} key={question}>
            <Text style={styles.question}>{question}</Text>
            <Text style={styles.answer}>{answer}</Text>
          </View>
        ))}

        <View style={styles.gettingStarted}>
          <Text style={styles.gettingStartedLabel}>Getting started</Text>
          <Text style={styles.gettingStartedText}>Show the three first steps again</Text>
          <TouchableOpacity
            testID="help-show-welcome"
            style={styles.replayButton}
            onPress={requestWelcomeReplay}
            accessibilityRole="button"
          >
            <Text style={styles.replayButtonText}>Show the welcome</Text>
          </TouchableOpacity>
        </View>

        {!!SUPPORT_EMAIL && (
          <View style={styles.contact}>
            <Text style={styles.contactPrompt}>Still stuck?</Text>
            <TouchableOpacity
              testID="email-us"
              style={styles.emailButton}
              onPress={handleEmailUs}
              accessibilityRole="button"
            >
              <Text style={styles.emailButtonText}>Email us</Text>
            </TouchableOpacity>
          </View>
        )}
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
  link: { fontSize: 16, color: p.primaryText, fontWeight: '500' },
  content: { padding: 16, paddingBottom: 40 },
  qaItem: { marginBottom: 20 },
  question: { fontSize: 16, fontWeight: '600', color: p.textStrong, marginBottom: 6 },
  answer: { fontSize: 15, color: p.textLabelSecondary, lineHeight: 21 },
  gettingStarted: { alignItems: 'center', marginTop: 16, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line },
  gettingStartedLabel: { fontSize: 13, fontWeight: '600', color: p.textStrong, marginBottom: 6 },
  gettingStartedText: { fontSize: 15, color: p.textLabelSecondary, marginBottom: 12, textAlign: 'center' },
  replayButton: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 24,
    alignItems: 'center',
  },
  replayButtonText: { color: p.onPrimary, fontSize: 16, fontWeight: '700' },
  contact: { alignItems: 'center', marginTop: 16, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line },
  contactPrompt: { fontSize: 15, color: p.textLabelSecondary, marginBottom: 12 },
  emailButton: {
    backgroundColor: p.primary, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 24,
    alignItems: 'center',
  },
  emailButtonText: { color: p.onPrimary, fontSize: 16, fontWeight: '700' },
}));
