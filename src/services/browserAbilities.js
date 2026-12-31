/**
 * Browser abilities, native side (feature 076, FR-009 and FR-014).
 *
 * On iOS and Android every ability answers available, so the installed apps behave exactly as
 * before. The browser's own answers are in `browserAbilities.web.js`; Metro picks that file for
 * the web build.
 *
 * API (identical in both files, so a caller never checks the platform):
 *   checkAbility(name)           -> { ability, available, message }
 *   permissionDeniedMessage(name) -> { ability, available: false, message }
 * On native, `permissionDeniedMessage` has an empty message: the phone asks for permission in its
 * own words and native never denies through this module, so callers show a notice only when
 * `message` is non-empty.
 * `name` is one of ABILITIES. Answers are computed when asked and never stored.
 */

export const ABILITIES = [
  'camera',
  'library',
  'files',
  'microphone',
  'location',
  'storage',
  'connection',
];

export function checkAbility(name) {
  return { ability: name, available: true, message: '' };
}

/** The phone asks for permission in its own words, so there is nothing extra to say here. */
export function permissionDeniedMessage(name) {
  return { ability: name, available: false, message: '' };
}

/** Native never reads files through the browser; the same shape, harmlessly empty. */
export function fileUnreadableMessage() {
  return '';
}

/** Native can import the library, so there is nothing to say. */
export function importUnavailableMessage() {
  return '';
}

/** Native keeps captured files on the phone, so no draft piece is ever let go of. */
export function draftPiecesGoneMessage() {
  return '';
}

/** Native has the real recorder, so the panel has nothing to say. */
export function recorderPanelMessage() {
  return '';
}
