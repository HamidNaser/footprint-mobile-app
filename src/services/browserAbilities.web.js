/**
 * Browser abilities, web side (feature 076, FR-009).
 *
 * Says, when asked, what this phone browser can do. Nothing is stored: every call looks at the
 * browser again (constitution II). Messages are short and friendly, speak about the device and
 * never about the memory, and say what to do instead.
 *
 * API:
 *   checkAbility(name)           -> { ability, available, message }
 *   permissionDeniedMessage(name) -> { ability, available: false, message }  (after the person says no)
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

const NOT_AVAILABLE = {
  camera:
    "Your browser can't use the camera here. You can choose a photo instead, or use the Aqrava app.",
  microphone:
    "Your browser can't use the microphone here. You can type your memory instead, or use the Aqrava app.",
  location:
    "Your browser can't find where you are here. You can type the place in instead, or use the Aqrava app.",
  storage:
    "Your browser can't keep things on this device right now. What you write may be lost when you close this page. Try a normal (not private) window, or use the Aqrava app.",
  connection:
    "You're offline. Some things need a connection. What you write now is kept only in this browser on this phone, so come back to it in the same browser.",
  library:
    "Your browser can't open your photos here. You can choose a photo instead, or use the Aqrava app.",
  files:
    "Your browser can't open files here. Try again in another browser, or use the Aqrava app.",
};

const DENIED = {
  camera:
    'The camera is blocked for this page. To allow it, tap the lock or settings icon beside the address, choose Camera, then Allow, and reload the page. You can carry on without it: choose a photo instead.',
  microphone:
    'The microphone is blocked for this page. To allow it, tap the lock or settings icon beside the address, choose Microphone, then Allow, and reload the page. You can carry on without it: type your memory instead.',
  location:
    "Your location is blocked for this page. To allow it, tap the lock or settings icon beside the address, choose Location, then Allow, and reload the page. You can carry on without it: type the place in instead.",
};

const GENERIC_DENIED =
  'This is blocked for this page. To allow it, tap the lock or settings icon beside the address and allow it, then reload the page. You can carry on without it.';
const UNKNOWN = "Your browser can't do this here. You can use the Aqrava app instead.";

function hasMedia() {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

function hasLocation() {
  // Browsers only give a position to a secure page, like the camera and microphone.
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    typeof navigator !== 'undefined' &&
    !!navigator.geolocation
  );
}

function canWriteStorage() {
  try {
    const key = '__aqrava_storage_check__';
    window.localStorage.setItem(key, '1');
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function isOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isAvailable(name) {
  switch (name) {
    case 'camera':
    case 'microphone':
      return hasMedia();
    case 'location':
      return hasLocation();
    case 'storage':
      return canWriteStorage();
    case 'connection':
      return isOnline();
    case 'library':
    case 'files':
      // A browser always has a file chooser; the app uses it for both.
      return typeof document !== 'undefined';
    default:
      return false;
  }
}

export function checkAbility(name) {
  if (!ABILITIES.includes(name)) return { ability: name, available: false, message: UNKNOWN };
  const available = isAvailable(name);
  return { ability: name, available, message: available ? '' : NOT_AVAILABLE[name] };
}

export function permissionDeniedMessage(name) {
  return { ability: name, available: false, message: DENIED[name] || GENERIC_DENIED };
}

/** A file the person chose but the browser could not read. */
export function fileUnreadableMessage() {
  return "Your browser couldn't open that file. Please choose another one.";
}

/** Importing a whole photo library is something only the installed app can do. */
export function importUnavailableMessage() {
  return "Your browser can't import a whole photo library. You can choose a photo instead, one memory at a time, or use the Aqrava app.";
}

/** A restored draft had photos or recordings the browser let go of when the page reloaded. */
export function draftPiecesGoneMessage(count = 1) {
  const what = count === 1 ? 'A photo or recording from your draft is' : `${count} photos or recordings from your draft are`;
  return `${what} gone, because the browser lets go of them when the page reloads. The rest of your draft is kept. Please choose ${count === 1 ? 'it' : 'them'} again.`;
}

/** The old recorder panel is only a message in the browser; recording is the Voice button. */
export function recorderPanelMessage() {
  return "Recording a voice note isn't available in this panel. You can type your memory instead, or use the Aqrava app.";
}
