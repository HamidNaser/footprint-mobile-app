// Feature 076 T027 (FR-009): getting at the photo library.
//
// On the installed phone apps this asks the system for permission, exactly as before. In a phone
// browser there is no permission to ask for: the browser's own file chooser opens when the picker
// is launched, and the shared browser-ability wording says what to do when it cannot.
import { Platform } from 'react-native';
import { checkAbility } from '../web/abilities';

export const BLOCKED_MESSAGE = 'Photo access was blocked. Allow it in Settings to attach photos.';
export const UNREADABLE_PHOTO_MESSAGE =
  "Your browser couldn't open that photo. Please choose another one.";

/** @returns {Promise<{ok: true} | {ok: false, message: string}>} */
export async function photoAccess(ImagePicker, os = Platform.OS) {
  if (os === 'web') {
    const ability = checkAbility('library');
    return ability.available ? { ok: true } : { ok: false, message: ability.message };
  }
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return permission.granted ? { ok: true } : { ok: false, message: BLOCKED_MESSAGE };
}

/** The text for a photo that would not attach or upload. Native keeps its old wording. */
export function uploadFailureMessage(error, os = Platform.OS) {
  if (os === 'web' && error?.code === 'FILE_NOT_FOUND') return UNREADABLE_PHOTO_MESSAGE;
  return error?.message || 'Could not add that photo.';
}
