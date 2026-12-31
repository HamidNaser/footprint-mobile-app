// Feature 076 T029 (FR-009/FR-010): what the two recording screens ask before they record.
// In a phone browser the microphone may be missing (page not secure, no recorder) or blocked;
// the installed apps are never asked, so nothing changes there (FR-014).
import { Platform } from 'react-native';
import { checkAbility, permissionDeniedMessage } from './abilities';

// Chrome records webm; iOS Safari records mp4. First one the browser says yes to.
const CANDIDATES = ['audio/webm', 'audio/mp4', 'audio/ogg'];

/** The recording format this browser supports, or undefined (let the browser choose). */
export function pickAudioMimeType(recorderClass = typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined) {
  if (!recorderClass || typeof recorderClass.isTypeSupported !== 'function') return undefined;
  return CANDIDATES.find((type) => recorderClass.isTypeSupported(type));
}

/** The browser-only recorder options: the supported format if any, else left to the browser. */
export function webRecordingOptions(recorderClass) {
  const mimeType = pickAudioMimeType(recorderClass);
  return { ...(mimeType ? { mimeType } : {}), bitsPerSecond: 128000 };
}

/** Plain-words message when the browser cannot record here; empty when it can (always, natively). */
export function microphoneUnavailableMessage() {
  if (Platform.OS !== 'web') return '';
  const result = checkAbility('microphone');
  return result.available ? '' : result.message;
}

/** How to allow the microphone, after the person said no; empty on the installed apps. */
export function microphoneDeniedMessage() {
  if (Platform.OS !== 'web') return '';
  return permissionDeniedMessage('microphone').message;
}
