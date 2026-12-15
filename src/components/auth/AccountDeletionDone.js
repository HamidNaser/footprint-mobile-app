/**
 * AccountDeletionDone (feature 042): "Your account will be deleted on <date>".
 *
 * Shown as the delete flow's last step and, if the phone is signed out underneath it, by the
 * signed-out side of the navigator (AccountDeletionDoneScreen) -- the date is held in
 * AuthContext so a sign-out cannot take it away before the person has read it (FR-010).
 * There is no way back from here: the back gesture is turned off and the hardware back button
 * is swallowed (M-4); the only way on is "Go to sign in".
 */

import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, BackHandler } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

const PRIMARY_COLOR = '#4361ee';

export default function AccountDeletionDone({ dueDate, wiped, onFinish, navigation }) {
  useEffect(() => {
    navigation?.setOptions?.({ gestureEnabled: false });
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub?.remove?.();
  }, [navigation]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.doneWrap}>
        <Ionicons name="checkmark-circle" size={72} color="#34C759" />
        <Text style={styles.doneTitle}>
          {dueDate ? `Your account will be deleted on ${dueDate}` : 'Your account will be deleted'}
        </Text>
        <Text style={styles.body}>
          You have been signed out on every device. We are emailing you this date — keep a note
          of it.{' '}
          {wiped
            ? 'This phone has been wiped.'
            : 'We could not clear everything from this phone. Signing out will remove what it can.'}
        </Text>
        <Text style={styles.body}>
          Changed your mind? Sign in any time before then and it is cancelled.
        </Text>
        <TouchableOpacity testID="finish" style={styles.primaryButton} onPress={onFinish}>
          <Text style={styles.primaryButtonText}>Go to sign in</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F2F7' },
  doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  doneTitle: { fontSize: 24, fontWeight: '700', textAlign: 'center', marginVertical: 16 },
  body: { fontSize: 15, color: '#3C3C43', marginVertical: 6, lineHeight: 21 },
  primaryButton: {
    backgroundColor: PRIMARY_COLOR, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 24, alignSelf: 'stretch',
  },
  primaryButtonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
