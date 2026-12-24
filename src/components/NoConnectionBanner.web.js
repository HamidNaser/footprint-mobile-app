/**
 * No-connection notice, phone browser (feature 076, FR-009, US4 acceptance 4).
 *
 * A thin bar at the top that says, in plain words, when the browser is offline or cannot keep what
 * is written (storage full or switched off in a private window). It shows nothing otherwise. The
 * wording comes from the browser-ability messages; the state comes from the web NetworkMonitor and
 * the web database. It uses the same amber fill and white text as the app's existing "Connecting"
 * banner (ConnectionStatusIndicator).
 */
import React, { useContext, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useLook } from '../theme/LookProvider';
import { NetworkMonitor } from '../sync/NetworkMonitor.web';
import { onStorageProblem } from '../database/index.web';
import { checkAbility } from '../web/abilities';

export default function NoConnectionBanner() {
  const { palette } = useLook();
  // The bar sits above every screen, so on a notched phone it clears the notch itself.
  const topInset = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const [offline, setOffline] = useState(() => NetworkMonitor.isOffline());
  const [storageProblem, setStorageProblem] = useState(null);

  useEffect(() => {
    NetworkMonitor.initialize();
    const stopNetwork = NetworkMonitor.addListener(
      (state) => setOffline(state.isConnected !== true),
      { persistent: true },
    );
    const stopStorage = onStorageProblem(setStorageProblem);
    return () => {
      stopNetwork();
      stopStorage();
    };
  }, []);

  const messages = [];
  if (offline) messages.push(checkAbility('connection').message);
  if (storageProblem) messages.push(storageProblem);
  if (messages.length === 0) return null;

  return (
    <View
      accessibilityRole="alert"
      style={[styles.bar, { backgroundColor: palette.amberFill, paddingTop: 8 + topInset }]}
    >
      {messages.map((message) => (
        <Text key={message} style={[styles.text, { color: palette.onPrimary }]}>
          {message}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingVertical: 8, paddingHorizontal: 16 },
  text: { fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 20 },
});
