/** Shared shell of the first-open questions: title, text, a Sign out link, no close or back (054 T019). */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SIGN_OUT, SAVE_FAILED } from './wording';

export default function PrivacyQuestionFrame({ title, text, error, onSignOut, children }) {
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

export const choiceStyles = StyleSheet.create({
  button: {
    borderWidth: 1,
    borderColor: '#2B7DE9',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
    backgroundColor: '#fff',
  },
  buttonText: { fontSize: 16, color: '#2B7DE9', fontWeight: '600' },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 24, paddingTop: 48 },
  title: { fontSize: 24, fontWeight: '700', color: '#222', marginBottom: 12 },
  text: { fontSize: 16, color: '#444', lineHeight: 22, marginBottom: 16 },
  error: { color: '#C0392B', marginTop: 16, fontSize: 15 },
  footer: { padding: 16, alignItems: 'center' },
  signOut: { color: '#2B7DE9', fontSize: 15 },
});
