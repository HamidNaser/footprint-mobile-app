/**
 * Settings API
 *
 * Client for user settings that live on the Hub API — currently the location
 * privacy precision (how precisely family and friends see an entry's location).
 */

import { ApiClient } from './ApiClient';
import { API_CONFIG, SETTINGS_ENDPOINTS, buildUrl } from '../config/api.config';

/**
 * Location-precision options shown in the UI, in order.
 * `meters === null` means "Private" — no coordinate is shared, only the place name.
 * Allowed values must match the backend LocationPrecision.AllowedMeters + Private.
 */
export const LOCATION_PRECISION_OPTIONS = [
  { meters: 0, label: 'Exact', hint: 'The precise spot' },
  { meters: 100, label: 'Street', hint: 'Which block/street (~100 m)' },
  { meters: 500, label: 'Neighborhood', hint: 'General area (~500 m)' },
  { meters: 1000, label: 'District', hint: 'Part of town (~1 km)' },
  { meters: 5000, label: 'City', hint: 'City-level (~5 km)' },
  { meters: null, label: 'Private', hint: 'No map pin — place name only' },
];

class SettingsApiClass {
  constructor() {
    this.baseUrl = API_CONFIG.HUB_BASE_URL;
  }

  /**
   * Get the current user's location-privacy settings.
   * @returns {Promise<{ defaultLocationSharing: string, familyLocationPrecisionMeters: number, friendsLocationPrecisionMeters: number|null }>}
   */
  async getLocationSettings() {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.GET_LOCATION);
    return ApiClient.get(url);
  }

  /**
   * Update the current user's location-privacy settings.
   * @param {{ defaultLocationSharing: string, familyLocationPrecisionMeters: number, friendsLocationPrecisionMeters: number|null }} settings
   */
  async updateLocationSettings(settings) {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.UPDATE_LOCATION);
    return ApiClient.put(url, settings);
  }

  /**
   * Whether this person wants to be told about the days that might have mattered.
   *
   * Read from the server rather than kept on the device: the prompts are raised
   * server-side, so a value stored here would hide the card and do nothing about the
   * notification — and this phone and the browser would quietly disagree about what had
   * been chosen.
   *
   * @returns {Promise<{ showSuggestions: boolean, notifyAboutSuggestions: boolean }>}
   */
  async getSuggestionSettings() {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.GET_SUGGESTIONS);
    return ApiClient.get(url);
  }

  /**
   * Record the choice, and return what was actually stored rather than what was asked for.
   * @param {{ showSuggestions: boolean, notifyAboutSuggestions: boolean }} settings
   */
  async updateSuggestionSettings(settings) {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.UPDATE_SUGGESTIONS);
    return ApiClient.put(url, settings);
  }

  /**
   * Get the current user's journal look (073): journalType, backgroundId, font, textSize,
   * textColour. `font`/`textSize`/`textColour` are `null` when never chosen -- callers read
   * that as "use today's rendering defaults".
   * @returns {Promise<{ journalType: string, backgroundId: string, font: string|null, textSize: string|null, textColour: string|null }>}
   */
  async getAppearance() {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.GET_APPEARANCE);
    return ApiClient.get(url);
  }

  /**
   * Save the account's whole journal look in one write (073 T013, FR-010; `PUT
   * /settings/appearance/look`). All five fields go together and the route replaces all five --
   * it is not a patch, so a caller must send what it wants kept, including a custom `textColour`
   * it did not change (FR-014).
   *
   * Deliberately NOT the old `PUT /settings/appearance`, which writes only journalType and
   * backgroundId and leaves font, size and colour untouched.
   *
   * What the server will refuse with 400 `{reason: 'invalid_value', message}` (see
   * `SettingsController.UpdateLookSettings`), which `ApiClient` raises as an `ApiError` whose
   * `message` is the server's own: `journalType`/`backgroundId` missing or over 100 characters;
   * `font` not one of `default|serif|monospace|handwriting|elegant|bookserif` (Book serif, Source Serif 4); `textSize` not one of
   * `small|medium|large`; `textColour` neither `#RRGGBB` nor null. The server is the source of
   * truth for all four -- nothing is validated twice here.
   *
   * @param {{ journalType: string, backgroundId: string, font: string, textSize: string, textColour: string|null }} look
   * @returns {Promise<{ journalType: string, backgroundId: string, font: string|null, textSize: string|null, textColour: string|null }>} the saved five
   */
  async updateLook(look) {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.UPDATE_APPEARANCE_LOOK);
    return ApiClient.put(url, {
      journalType: look?.journalType ?? null,
      backgroundId: look?.backgroundId ?? null,
      font: look?.font ?? null,
      textSize: look?.textSize ?? null,
      // `?? null` and not `|| null`: the five fields are always sent, and an absent colour is
      // sent as an explicit null ("automatic"), which this route accepts.
      textColour: look?.textColour ?? null,
    });
  }

  /**
   * Save the account's Places screen style (082; `PUT /settings/appearance/screen-styles`).
   * Answers with the appearance response, whose `placesStyle` is what was stored. A 400
   * `invalid_value` (or a 404 before the server change ships) surfaces as an `ApiError`.
   * @param {'classic'|'tree'|'cards'} places
   */
  async updateScreenStyles(places) {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.UPDATE_APPEARANCE_SCREEN_STYLES);
    return ApiClient.put(url, { places });
  }

  /**
   * Save one or more per-screen styles (084), same route as the Places save. The body is a
   * partial: only the keys given change (e.g. `{ home: 'new' }`); the answer is the appearance
   * response with the resulting `<screen>Style` values.
   * @param {Partial<Record<'home'|'journal'|'family'|'friends'|'timeline'|'events', 'classic'|'new'|null>>} changes
   */
  async updateScreenStyle(changes) {
    const url = buildUrl(this.baseUrl, SETTINGS_ENDPOINTS.UPDATE_APPEARANCE_SCREEN_STYLES);
    return ApiClient.put(url, changes);
  }
}

export const SettingsApi = new SettingsApiClass();
export default SettingsApi;
