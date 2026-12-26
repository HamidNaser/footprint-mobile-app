/**
 * LocationService, phone-browser version (feature 076 T030, FR-009/FR-010).
 *
 * Same interface as `LocationService.js`, but the position comes from the browser
 * (`navigator.geolocation`), only on a secure page and only with the person's permission.
 * When the browser cannot give a position, or the person said no, it throws an error carrying
 * `userMessage` (the shared plain-words message) and the caller carries on without a place:
 * nothing is guessed (constitution III), and the memory is still saved.
 *
 * What a browser does not have, it does not pretend to have:
 *   - background location is never asked for (`background` is always 'undetermined');
 *   - there is no address lookup, so `reverseGeocode` / `geocodeAddress` return null;
 *   - "last known location" is only what this page has already seen.
 * The EXIF, distance and region helpers are shared with the installed apps (locationCore.js).
 */
import { LocationServiceBase, PermissionStatus, parseExifLocalDateTime } from './locationCore';
import { checkAbility, permissionDeniedMessage } from '../web/abilities';

export { PermissionStatus, parseExifLocalDateTime };

// Same names as the installed apps; only HIGH and above ask the browser for its best position.
export const LocationAccuracy = {
  LOWEST: 1,
  LOW: 2,
  BALANCED: 3,
  HIGH: 4,
  HIGHEST: 5,
  BEST_FOR_NAVIGATION: 6,
};

const NOT_FOUND_MESSAGE =
  "Your browser couldn't find where you are just now. You can type the place in instead, or try again.";

/** An Error the callers can read a plain-words message from. */
function problem(message, cause) {
  return Object.assign(new Error(message), { userMessage: message, cause });
}

function toCoords(position) {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    altitude: position.coords.altitude ?? null,
    accuracy: position.coords.accuracy ?? null,
    timestamp: position.timestamp,
  };
}

/** Maps a browser position error to the message the person should see. */
function messageFor(error) {
  // 1 = PERMISSION_DENIED; 2 = POSITION_UNAVAILABLE; 3 = TIMEOUT.
  if (error && error.code === 1) return permissionDeniedMessage('location').message;
  return NOT_FOUND_MESSAGE;
}

class LocationServiceWebClass extends LocationServiceBase {
  constructor() {
    super();
    this.watchId = null;
    this.lastKnownLocation = null;
    this.permissionStatus = PermissionStatus.UNDETERMINED;
  }

  /** Asks the browser for one position (which is what makes it ask the person). */
  _position(options = {}) {
    const { accuracy = LocationAccuracy.BALANCED, timeout = 15000 } = options;
    const ability = checkAbility('location');
    if (!ability.available) return Promise.reject(problem(ability.message));

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          this.permissionStatus = PermissionStatus.GRANTED;
          resolve(position);
        },
        (error) => {
          if (error && error.code === 1) this.permissionStatus = PermissionStatus.DENIED;
          reject(problem(messageFor(error), error));
        },
        { enableHighAccuracy: accuracy >= LocationAccuracy.HIGH, timeout, maximumAge: 60000 },
      );
    });
  }

  async requestPermissions() {
    try {
      await this._position();
      return { foreground: PermissionStatus.GRANTED, background: PermissionStatus.UNDETERMINED };
    } catch (error) {
      return { foreground: this.permissionStatus === PermissionStatus.GRANTED ? PermissionStatus.GRANTED : PermissionStatus.DENIED, background: PermissionStatus.UNDETERMINED };
    }
  }

  /** Never prompts. */
  async checkPermissions() {
    let foreground = PermissionStatus.UNDETERMINED;
    try {
      const result = await navigator.permissions?.query({ name: 'geolocation' });
      if (result?.state === 'granted') foreground = PermissionStatus.GRANTED;
      else if (result?.state === 'denied') foreground = PermissionStatus.DENIED;
    } catch {
      // No Permissions API for location in this browser: undetermined, and we never prompt here.
    }
    this.permissionStatus = foreground;
    return { foreground, background: PermissionStatus.UNDETERMINED };
  }

  async isLocationEnabled() {
    return checkAbility('location').available;
  }

  async getCurrentLocation(options = {}) {
    const position = await this._position(options);
    this.lastKnownLocation = toCoords(position);
    return this.lastKnownLocation;
  }

  async getLastKnownLocation() {
    return this.lastKnownLocation;
  }

  async startWatching(callback, options = {}) {
    await this.stopWatching();
    const ability = checkAbility('location');
    if (!ability.available) throw problem(ability.message);
    const { accuracy = LocationAccuracy.BALANCED } = options;
    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        this.permissionStatus = PermissionStatus.GRANTED;
        this.lastKnownLocation = toCoords(position);
        callback(this.lastKnownLocation);
      },
      () => {},
      { enableHighAccuracy: accuracy >= LocationAccuracy.HIGH, maximumAge: 60000 },
    );
  }

  async stopWatching() {
    if (this.watchId !== null && this.watchId !== undefined) {
      navigator.geolocation?.clearWatch?.(this.watchId);
      this.watchId = null;
    }
  }

  // A browser has no address lookup: say "no result", never invent one (constitution III).
  async reverseGeocode() {
    return null;
  }

  async geocodeAddress() {
    return null;
  }
}

export const LocationService = new LocationServiceWebClass();
export default LocationService;
