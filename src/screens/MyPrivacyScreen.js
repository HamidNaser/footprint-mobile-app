/**
 * MyPrivacyScreen -- PLACEHOLDER (038 T008; the real screen is T023/T024, swapped in by T026).
 *
 * The route `MyPrivacy` (no params) is registered on the root stack from T008 so that the
 * navigation shape is in place and complete before anything navigates to it. Nothing does yet:
 * the "⚙ My privacy" button on the own Profile screen is T025. Until then nobody using the app
 * can reach this, and it exists so that a route this feature's contracts name can never be a
 * crash.
 *
 * Deliberately dependency-free: no services, no hooks, nothing to keep in step with the real
 * screen when it arrives.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function MyPrivacyScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Coming soon</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8f9fa',
  },
  text: {
    fontSize: 15,
    color: '#8a8179',
  },
});
