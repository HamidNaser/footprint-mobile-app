/**
 * AccountWipe (feature 042): the full local wipe used when an account is deleted.
 *
 * Plain logout keeps some things on purpose (settings, downloaded media, the family-tree
 * cache). A deleted account must leave nothing of the person on the phone, so this does
 * everything logout does and then the rest, before the normal logout runs.
 * The one thing it keeps is the phone's White or Dark look, which is the phone's, not the person's.
 *
 * Every step is attempted whatever happens to the others; the first failure is reported
 * in the result so the caller can say the wipe was incomplete, but it never stops the logout.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { teardownLocalData } from '../sync/SyncBootstrap';
import FileService from './FileService';
import SettingsService from './SettingsService';
import CaptureDraftStore from './CaptureDraftStore';
import { SecureTokenStore } from '../storage/SecureTokenStore';

const AUTH_STORAGE_KEY = '@footprint_auth';
const APP_KEY_PREFIX = '@footprint/';
// The White or Dark look belongs to this phone, not to the account, so a deleted account keeps
// it, as signing out does (059, question 059-Q1). SettingsService.clearSettings keeps it too.
const LOOK_KEY = '@footprint/theme';
// Settings > Export writes footprint-export-<date>.json (user id and email) to documentDirectory.
const EXPORT_FILE_PREFIX = 'footprint-export-';

/**
 * @param {{ logout: () => Promise<void> }} deps  the normal logout (AuthContext.logout)
 * @returns {Promise<{ complete: boolean, failures: string[] }>}
 */
export async function wipeLocalAccount({ logout }) {
  const failures = [];
  const step = async (name, fn) => {
    try {
      await fn();
    } catch (error) {
      console.warn(`[AccountWipe] ${name} failed:`, error?.message);
      failures.push(name);
    }
  };

  await step('teardownLocalData', () => teardownLocalData());
  await step('clearAllMedia', () => FileService.clearAllMedia());
  await step('clearCache', () => FileService.clearCache());
  await step('captureDrafts', () => CaptureDraftStore.clearAllDrafts());
  // All settings keys, not just the three logout clears.
  await step('exportFiles', async () => {
    const dir = FileSystem.documentDirectory;
    if (!dir) return;
    const names = await FileSystem.readDirectoryAsync(dir);
    for (const name of names) {
      if (name.startsWith(EXPORT_FILE_PREFIX) && name.endsWith('.json')) {
        await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
      }
    }
  });
  await step('settings', () => SettingsService.clearSettings(false));
  // FR-012 (feature 074 US5): the sign-in itself lives in SecureTokenStore, not AsyncStorage,
  // so the generic `@footprint/*` sweep below cannot reach it -- cleared directly here, and
  // again (harmlessly) by the normal `logout` step's own call.
  await step('secureTokens', () => SecureTokenStore.clearTokens());
  // LocationAskState's `locationAsk.asked`/`locationAsk.enabled` (098) use the generic
  // `@footprint/` prefix precisely so they are cleared here for free, with the other stored
  // keys, rather than needing their own step -- see LocationAskState.js's own key comment,
  // and AccountWipe.test.js for the pinning test.
  await step('asyncStorage', async () => {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter(
      (k) => k === AUTH_STORAGE_KEY || (k.startsWith(APP_KEY_PREFIX) && k !== LOOK_KEY),
    );
    if (mine.length) await AsyncStorage.multiRemove(mine);
  });
  await step('logout', () => logout());

  return { complete: failures.length === 0, failures };
}

export default { wipeLocalAccount };
