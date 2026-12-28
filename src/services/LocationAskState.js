/**
 * LocationAskState (098, Design 1-2, data-model.md)
 *
 * The ask-once flag and the Settings switch for the phone's own location permission box.
 *
 * Two values, both in AsyncStorage:
 * - `asked`   (default false): the phone was asked once. Never reset by this module.
 * - `enabled` (default true):  the Settings row.
 *
 * `askOnce()` is the only way this module ever asks the system for permission. It asks at
 * most once, ever: `asked` is written to storage *before* `LocationService.requestPermissions()`
 * is called, so a crash or an app-close while the system box is on screen can never leave the
 * app able to ask a second time (FR-001, FR-003).
 *
 * Modelled on `SettingsService.js`'s plain getter/setter pattern (e.g.
 * `areNotificationsEnabled`/`setNotificationsEnabled`), kept as its own small service rather
 * than folded into `SettingsService` (plan.md Design 1).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import LocationService, { PermissionStatus } from './LocationService';

const TAG = '[LocationAskState]';

// `@footprint/`-prefixed so these fall under AccountWipe's existing generic sweep for free
// (src/services/AccountWipe.js, the `asyncStorage` step) -- see the note left there.
const KEYS = {
  ASKED: '@footprint/locationAsk.asked',
  ENABLED: '@footprint/locationAsk.enabled',
};

class LocationAskStateClass {
  /**
   * Was the phone ever asked for location permission by this app?
   * @returns {Promise<boolean>} false at first; never flips back to false on its own.
   */
  async hasAsked() {
    const value = await AsyncStorage.getItem(KEYS.ASKED);
    return value === 'true';
  }

  /**
   * Record that the phone was asked (or, in principle, unasked -- but nothing in this app
   * ever calls this with `false`; the flag is never reset once set).
   * @param {boolean} asked
   */
  async setAsked(asked) {
    await AsyncStorage.setItem(KEYS.ASKED, asked ? 'true' : 'false');
  }

  /**
   * The Settings row: whether location capture (and the ask) is switched on.
   * @returns {Promise<boolean>} true by default (FR-006).
   */
  async isEnabled() {
    const value = await AsyncStorage.getItem(KEYS.ENABLED);
    return value !== 'false';
  }

  /**
   * Set the Settings row.
   * @param {boolean} enabled
   */
  async setEnabled(enabled) {
    await AsyncStorage.setItem(KEYS.ENABLED, enabled ? 'true' : 'false');
  }

  /**
   * Ask the phone's own permission box, at most once, ever -- and only when every one of
   * these holds (data-model.md "When the phone is asked"):
   *   - the phone was never asked before (`asked` is false)
   *   - the Settings switch is on (`enabled`)
   *   - the system permission is still undetermined (not already granted or denied)
   *   - the caller is opening a new entry (`isNewEntry`)
   *
   * A no-op (resolves immediately, does nothing) otherwise. Never throws: a location
   * permission problem must never be the reason a new entry fails to open.
   *
   * @param {boolean} [isNewEntry] Named for its original callers, which pass `true` only when
   *   a new entry is opening (JournalComposeModal.js, CaptureScreen.js). `SettingsService.js`
   *   (098 Task 9/T016) also passes `true` here, from the Settings row's own toggle, when
   *   turning the row on -- `askOnce()`'s own every-condition gate above is what actually
   *   keeps this safe to call from more than one place, not the parameter's name.
   */
  async askOnce(isNewEntry) {
    if (!isNewEntry) return;

    const asked = await this.hasAsked();
    if (asked) return;

    const enabled = await this.isEnabled();
    if (!enabled) return;

    let foreground;
    try {
      ({ foreground } = await LocationService.checkPermissions());
    } catch (error) {
      console.warn(TAG, 'Could not read current permission status, not asking:', error);
      return;
    }

    if (foreground !== PermissionStatus.UNDETERMINED) return;

    // Write the flag before calling the system box -- see module comment. Whatever happens
    // next (including the app being killed mid-box), this app never asks again.
    await this.setAsked(true);

    try {
      await LocationService.requestPermissions();
    } catch (error) {
      console.warn(TAG, 'The system permission request failed:', error);
    }
  }
}

export const LocationAskState = new LocationAskStateClass();
export default LocationAskState;
