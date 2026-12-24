/**
 * Web error boundary (feature 076, FR-009). If a screen throws in the phone browser, the person
 * sees a plain "Something went wrong" with a Reload button instead of a blank page.
 *
 * It sits above every provider, so it cannot read the look from context; App.js passes the look
 * it has already read as `look`, and anything unknown falls back to White.
 */
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { palettes } from '../theme/palettes';

function reloadPage() {
  window.location.reload();
}

export default class WebErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    // Keep the detail for whoever opens the browser's console; the person sees plain words only.
    console.error('[WebErrorBoundary]', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const p = palettes[this.props.look] || palettes.white;
    const onReload = this.props.onReload || reloadPage;
    return (
      <View style={[styles.container, { backgroundColor: p.surface }]}>
        <Text style={[styles.title, { color: p.textLabel }]}>Something went wrong</Text>
        <Text style={[styles.subtitle, { color: p.textMuted }]}>Reload the page to try again.</Text>
        <TouchableOpacity style={styles.button} onPress={onReload} accessibilityRole="button">
          <Text style={[styles.buttonText, { color: p.accentText }]}>Reload</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  button: { marginTop: 20, paddingVertical: 10, paddingHorizontal: 24 },
  buttonText: { fontSize: 16 },
});
