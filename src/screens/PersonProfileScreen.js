/**
 * PersonProfileScreen -- PLACEHOLDER (038 T008; the real screen is T020, swapped in by T026).
 *
 * The route `PersonProfile { userId, name, from: 'Family' | 'Friends' }` is registered on the
 * root stack from T008 so that the navigation shape is in place and complete before anything
 * navigates to it. Nothing does yet: T021 (Family) and T022 (Friends) are the first callers.
 * Until then nobody using the app can reach this, and it exists so that a route this feature's
 * contracts name can never be a crash.
 *
 * Deliberately dependency-free: no services, no hooks, nothing to keep in step with the real
 * screen when it arrives.
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function PersonProfileScreen() {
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
