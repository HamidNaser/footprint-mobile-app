import { Alert, Platform } from 'react-native';

/**
 * The plain-words message a phone browser's location service attaches to a failure
 * (feature 076, FR-009/FR-010), or null. Installed apps' errors carry none, so for them
 * nothing is said and behaviour is exactly as it was.
 */
export function locationProblemMessage(error) {
  const message = error?.userMessage;
  return typeof message === 'string' && message ? message : null;
}

/**
 * Says the message once, as a pop-up. `Alert.alert` does nothing on react-native-web, so the
 * web build uses the browser's own `window.alert`.
 */
export function showLocationProblem(message) {
  if (!message) return;
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(message);
    return;
  }
  Alert.alert('Location', message);
}
