/**
 * API Configuration
 * 
 * Defines API endpoints for different environments.
 * The mobile app connects to the FootPrint backend services.
 */

import { Platform } from 'react-native';

// Backend URL. Defaults to the deployed AWS backend for ALL environments
// (web, mobile, browser-run). Set EXPO_PUBLIC_BACKEND_API_URL to override
// (e.g. http://localhost:5100) only when running a local backend.
// Expo inlines EXPO_PUBLIC_* variables at build time.
const BACKEND_OVERRIDE = process.env.EXPO_PUBLIC_BACKEND_API_URL || 'https://api.aqrava.com';

/**
 * Environment configuration
 */
const ENV = {
  development: {
    // Local development - use your machine's IP for physical devices
    // For emulators: Android uses 10.0.2.2, iOS uses localhost
    // Hub API runs on port 50001 when using Aspire localstack
    // Set EXPO_PUBLIC_BACKEND_API_URL (e.g. https://api.aqrava.com) to point a
    // local Expo dev build at the deployed AWS backend instead of localhost.
    authApiUrl: BACKEND_OVERRIDE || Platform.select({
      android: 'http://10.0.2.2:5100',
      ios: 'http://localhost:5100',
      default: 'http://localhost:5100',
    }),
    hubApiUrl: BACKEND_OVERRIDE || Platform.select({
      android: 'http://10.0.2.2:50001',
      ios: 'http://localhost:50001',
      default: 'http://localhost:50001',
    }),
    signalRUrl: BACKEND_OVERRIDE
      ? `${BACKEND_OVERRIDE}/hubs/footprint`
      : Platform.select({
          android: 'http://10.0.2.2:50001/hubs/footprint',
          ios: 'http://localhost:50001/hubs/footprint',
          default: 'http://localhost:50001/hubs/footprint',
        }),
  },
  staging: {
    authApiUrl: 'https://staging-auth.footprint.app',
    hubApiUrl: 'https://staging-api.footprint.app',
    signalRUrl: 'https://staging-api.footprint.app/hubs/journal',
  },
  production: {
    // Single backend behind the Application Load Balancer (routes by path).
    authApiUrl: BACKEND_OVERRIDE || 'https://api.aqrava.com',
    hubApiUrl: BACKEND_OVERRIDE || 'https://api.aqrava.com',
    signalRUrl: `${BACKEND_OVERRIDE || 'https://api.aqrava.com'}/hubs/footprint`,
  },
};

/**
 * Current environment
 * Change this for different builds or use environment variables
 */
const CURRENT_ENV = __DEV__ ? 'development' : 'production';

/**
 * Get the current environment configuration
 */
export const getConfig = () => ENV[CURRENT_ENV];

/**
 * API URLs
 */
export const API_CONFIG = {
  // Auth service (port 5100)
  AUTH_BASE_URL: ENV[CURRENT_ENV].authApiUrl,
  
  // Hub service (port 5200) - journals, feed, media
  HUB_BASE_URL: ENV[CURRENT_ENV].hubApiUrl,
  
  // SignalR hub for real-time updates
  SIGNALR_URL: ENV[CURRENT_ENV].signalRUrl,
  
  // API version prefix
  API_VERSION: '/api/v1',
  
  // Timeouts (milliseconds)
  TIMEOUT: {
    DEFAULT: 30000,      // 30 seconds
    UPLOAD: 300000,      // 5 minutes for uploads
    LONG_POLL: 60000,    // 1 minute for long polling
  },
  
  // Retry configuration
  RETRY: {
    MAX_ATTEMPTS: 3,
    INITIAL_DELAY: 1000,   // 1 second
    MAX_DELAY: 30000,      // 30 seconds
    BACKOFF_FACTOR: 2,     // Exponential backoff multiplier
  },
};

/**
 * Auth endpoints
 */
export const AUTH_ENDPOINTS = {
  LOGIN: '/auth/login',
  REGISTER: '/auth/register',
  REFRESH: '/auth/refresh',
  LOGOUT: '/auth/logout',
  SOCIAL_GOOGLE: '/auth/social/google',
  SOCIAL_APPLE: '/auth/social/apple',
  SOCIAL_FACEBOOK: '/auth/social/facebook',
  FORGOT_PASSWORD: '/auth/forgot-password',
  RESET_PASSWORD: '/auth/reset-password',
  VERIFY_EMAIL: '/auth/verify-email',
};

/**
 * Journal endpoints
 */
export const JOURNAL_ENDPOINTS = {
  LIST_JOURNALS: '/journals',
  GET_JOURNAL: '/journals/:id',
  CREATE_JOURNAL: '/journals',
  UPDATE_JOURNAL: '/journals/:id',
  DELETE_JOURNAL: '/journals/:id',
  
  LIST_ENTRIES: '/journals/:journalId/entries',
  GET_ENTRY: '/journals/entries/:id',
  CREATE_ENTRY: '/journals/entries',
  UPDATE_ENTRY: '/journals/entries/:id',
  DELETE_ENTRY: '/journals/entries/:id',

  // 098 T026 (FR-008, FR-009, contracts/phone-contract.md): confirm/remove the server's own
  // location guess. "Change" uses no new endpoint at all -- it goes through UPDATE_ENTRY above.
  CONFIRM_LOCATION_GUESS: '/journals/entries/:id/location-guess/confirm',
  REMOVE_LOCATION_GUESS: '/journals/entries/:id/location-guess',

  // Reactions
  LIKE_ENTRY: '/journals/entries/:id/like',
  UNLIKE_ENTRY: '/journals/entries/:id/like',
  
  // Comments
  ADD_COMMENT: '/journals/entries/:id/comments',
  EDIT_COMMENT: '/journals/entries/:id/comments/:commentId',
  DELETE_COMMENT: '/journals/entries/:id/comments/:commentId',
  
  // Batch operations for sync
  BATCH_SYNC: '/journals/sync',
  GET_CHANGES: '/journals/changes',  // Get changes since last sync
};

/** Feature 086: one person's memory summary (count and latest), for the New Home's people. */
export const AUTHOR_SUMMARY_ENDPOINTS = {
  SUMMARY: '/journals/author-summary',
};

/**
 * Feature 046: imported memories still waiting for words, and Skip / Put back
 * (contracts/api.md). The backlog's memory ids are SERVER ids.
 */
export const STORY_BACKLOG_ENDPOINTS = {
  BACKLOG: '/journals/story-backlog',
  SKIP: '/journals/entries/:id/story-skip',
};

/**
 * Media endpoints
 */
export const MEDIA_ENDPOINTS = {
  REQUEST_UPLOAD_URL: '/media/upload-url',
  COMPLETE_UPLOAD: '/media/complete',
  DELETE_MEDIA: '/media/:id',
  GET_MEDIA: '/media/:id',
  STATUS: '/media/status',
  RETRY_DERIVATIVES: '/media/:id/derivatives/retry',
};

/**
 * Import endpoints (contracts/imports-api.md).
 *
 * Everything is paged and scoped to the caller. A real library is tens of thousands of
 * photographs: one call per photograph is ten thousand round trips, and one unbounded pass
 * times out before writing anything.
 */
export const IMPORT_ENDPOINTS = {
  CREATE_BATCH: '/imports/batches',
  LIST_BATCHES: '/imports/batches',
  REGISTER_PHOTOS: '/imports/batches/:batchId/photos',
  LIST_BATCH_PHOTOS: '/imports/batches/:batchId/photos',
  FINALIZE: '/imports/batches/:batchId/finalize',
};

/**
 * The undated holding area (contracts/photo-metadata-api.md §3, FR-013).
 *
 * Note the prefix: `/photos`, not `/imports`. Everything else in the import flow is under
 * imports, and getting this wrong gives a 404 that reads as "the holding area is empty"
 * rather than as a mistake.
 */
export const PHOTO_ENDPOINTS = {
  LIST_UNDATED: '/photos/undated',
  GROUP_UNDATED: '/photos/undated/group',
  // `/photos/undated/:mediaId/date` exists on the server and is not listed here: nothing calls
  // it on either client, and an endpoint constant with no caller is the start of dead code.
};

/**
 * Feed endpoints
 */
export const FEED_ENDPOINTS = {
  GET_FEED: '/feed',
  GET_FAMILY_FEED: '/feed/family',
  GET_FRIENDS_FEED: '/feed/friends',
  GET_USER_FEED: '/feed/user/:userId',
};

/**
 * User endpoints
 */
export const USER_ENDPOINTS = {
  GET_ME: '/users/me',
  UPDATE_ME: '/users/me',
  UPDATE_LOCATION: '/users/me/location',
  GET_USER: '/users/:id',
  GET_FAMILY: '/users/family',
  GET_FRIENDS: '/users/friends',
};

/**
 * Settings endpoints
 */
export const SETTINGS_ENDPOINTS = {
  GET_LOCATION: '/settings/location',
  UPDATE_LOCATION: '/settings/location',
  GET_SUGGESTIONS: '/settings/suggestions',
  UPDATE_SUGGESTIONS: '/settings/suggestions',
  // Feature 073: the account's journal look (journalType/backgroundId/font/textSize/
  // textColour). `GET_APPEARANCE` is T007's read; `UPDATE_APPEARANCE_LOOK` is T013's save --
  // the NEW five-field route (contracts/api.md), not the old `PUT /settings/appearance`, which
  // writes only journalType and backgroundId and deliberately leaves the other three alone.
  GET_APPEARANCE: '/settings/appearance',
  UPDATE_APPEARANCE_LOOK: '/settings/appearance/look',
  // Feature 082: the Places screen style (`placesStyle` rides on GET_APPEARANCE).
  UPDATE_APPEARANCE_SCREEN_STYLES: '/settings/appearance/screen-styles',
};

/**
 * Feature 073 T010 (FR-008, US2, research R5): the two list routes the web itself reads for a
 * person's own uploaded and made-journal backgrounds -- a saved `backgroundId` that is not a
 * built-in (`<type>-<n>`) is looked up here. Both are
 * `Footprint.Hub.Api.Controllers.V1.JournalBackgroundsController` /
 * `JournalDesignsController`, `[Authorize(AuthenticationSchemes = HubUserAuth.Scheme)]` --
 * the same scheme `GET /settings/appearance` above uses, which this app already calls
 * successfully (T007), so the phone's own bearer token is confirmed to reach these too.
 * Built-in backgrounds never call either route: they are plain picture URLs from the web
 * site's own static address (`getWebBaseUrl()`), not from the Hub at all.
 */
export const JOURNAL_BACKGROUND_ENDPOINTS = {
  // The caller's own uploaded backgrounds (private; no shared gallery).
  LIST: '/journal-backgrounds',
};

export const JOURNAL_DESIGN_ENDPOINTS = {
  // The caller's kept ("made") journals -- a `backgroundUrl` is a short-lived presigned link,
  // present only once `backgroundStatus` is `ready`.
  LIST_KEPT: '/journal-designs',
};

/**
 * People-in-your-photos endpoints (feature 052). Every one is over the signed-in account only.
 */
export const PEOPLE_ENDPOINTS = {
  SETTINGS: '/people/settings',
  PROCESSING: '/people/processing',
  LIST: '/people',
  PERSON: '/people/:id',
  MERGE: '/people/:id/merge',
  SPLIT: '/people/:id/split',
  PHOTOS: '/people/:id/photos',
  MEDIA_FACES: '/media/:mediaId/faces',
  FACE: '/faces/:faceId',
};

/**
 * Feature 068: the closed-journal board's photo-share routes (contracts/api.md) -- "what would
 * sharing these people's photos with this audience look like right now?" and "do it". Phone-side
 * equivalent of the web's `PHOTO_SHARE_ENDPOINTS` (same feature, same backend contract).
 */
export const PHOTO_SHARE_ENDPOINTS = {
  PREVIEW: '/photo-shares/preview',
  SHARE: '/photo-shares',
};

/**
 * Build full URL for an endpoint
 * @param {string} baseUrl - Base URL (AUTH_BASE_URL or HUB_BASE_URL)
 * @param {string} endpoint - Endpoint path
 * @param {object} params - URL parameters to replace (e.g., { id: '123' })
 * @returns {string} Full URL
 */
export const buildUrl = (baseUrl, endpoint, params = {}) => {
  let url = `${baseUrl}${API_CONFIG.API_VERSION}${endpoint}`;
  
  // Replace path parameters
  Object.entries(params).forEach(([key, value]) => {
    url = url.replace(`:${key}`, encodeURIComponent(value));
  });
  
  return url;
};

/**
 * Build URL with query parameters
 * @param {string} url - Base URL
 * @param {object} query - Query parameters
 * @returns {string} URL with query string
 */
export const buildUrlWithQuery = (url, query = {}) => {
  const params = new URLSearchParams();
  
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      params.append(key, value.toString());
    }
  });
  
  const queryString = params.toString();
  return queryString ? `${url}?${queryString}` : url;
};

export default API_CONFIG;
