/** Shared shell of the first-open questions: title, text, a Sign out link, no close or back (054 T019). */
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SIGN_OUT, SAVE_FAILED } from './wording';
import { makeStyles } from '../../theme/makeStyles';

export default function PrivacyQuestionFrame({ title, text, error, onSignOut, children }) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {text ? <Text style={styles.text}>{text}</Text> : null}
        {children}
        {error ? <Text style={styles.error} accessibilityRole="alert">{SAVE_FAILED}</Text> : null}
      </ScrollView>
      <View style={styles.footer}>
        <TouchableOpacity onPress={onSignOut} accessibilityRole="link" accessibilityLabel={SIGN_OUT}>
          <Text style={styles.signOut}>{SIGN_OUT}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/** The shared choice button; a hook because its colours follow the look (059). */
export const useChoiceStyles = makeStyles((p) => ({
  button: {
    borderWidth: 1,
    borderColor: p.brand,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: p.surface,
  },
  buttonText: { fontSize: 16, color: p.brand, fontWeight: '600' },
}));

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.surface },
  content: { padding: 24, paddingTop: 48 },
  title: { fontSize: 24, fontWeight: '700', color: p.textDeep, marginBottom: 12 },
  text: { fontSize: 16, color: p.textDark, lineHeight: 22, marginBottom: 16 },
  error: { color: p.dangerDeep, marginTop: 16, fontSize: 15 },
  footer: { padding: 16, alignItems: 'center' },
  signOut: { color: p.brand, fontSize: 15 },
}));
