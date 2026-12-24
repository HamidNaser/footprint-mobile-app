/**
 * OAuth Configuration for FootPrint Mobile App
 * 
 * To set up Google OAuth:
 * 1. Go to Google Cloud Console: https://console.cloud.google.com/
 * 2. Create a new project or select existing one
 * 3. Enable Google+ API and Google Identity Services API
 * 4. Go to Credentials > Create Credentials > OAuth 2.0 Client IDs
 * 5. Create the following client IDs:
 * 
 *    For Expo Go (development):
 *    - Application type: Web application
 *    - Authorized redirect URIs: https://auth.expo.io/@YOUR_EXPO_USERNAME/footprint-mobile-app
 * 
 *    For Android standalone:
 *    - Application type: Android
 *    - Package name: com.aqrava.footprint
 *    - SHA-1 certificate fingerprint: (get from `eas credentials --platform android`,
 *      for the build that is installed; Google Play signs with its own key, so it
 *      needs its own fingerprint later)
 *    - The client id is NOT written in this file: set it as the Expo public variable
 *      EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID (for the preview and production builds)
 * 
 *    For iOS standalone:
 *    - Application type: iOS
 *    - Bundle ID: com.aqrava.footprint
 * 
 *    For Web (if using Expo web, and the phone version served at https://aqrava.com):
 *    - Application type: Web application
 *    - Authorized JavaScript origins: https://aqrava.com (and http://localhost:8081 for dev)
 *    - Authorized redirect URIs: https://aqrava.com (and http://localhost:8081 for dev)
 *    The web client needs https://aqrava.com as an origin AND a redirect before Google
 *    sign-in works in the phone browser (feature 076, owner step O1). On web the redirect is
 *    the page's own origin (see googleAuthConfig.redirectUri), so it follows wherever the page is
 *    served from.
 */

import { Platform } from 'react-native';

// Google OAuth Client IDs
// The Expo Go, iPhone and web ids are set below. The Android id is not written here: it is read
// from the Expo public variable EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID (not secret, never in a file).
const GOOGLE_CLIENT_IDS = {
  // Client ID for Expo Go development (Web type OAuth client)
  expoClientId: '895398829822-ne770421bk555q45mta1sg97cik90amv.apps.googleusercontent.com',
  
  // Client ID for standalone iOS app
  iosClientId: '895398829822-gujuid48t7d2lsadve1c427f7adekjac.apps.googleusercontent.com',
  
  // Client ID for standalone Android app. Public by design, but never committed:
  // it comes from the Expo build variable, written literally because Expo only inlines
  // this exact expression. Empty when unset: expo-auth-session only throws for
  // `undefined`, so '' keeps the sign-in screen from crashing while
  // isGoogleOAuthConfigured() reports false.
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
  
  // Client ID for web (Expo web)
  webClientId: '895398829822-ne770421bk555q45mta1sg97cik90amv.apps.googleusercontent.com',
};

// Check if OAuth is properly configured
export const isGoogleOAuthConfigured = () => {
  const clientId = getGoogleClientId();
  return Boolean(clientId) && !clientId.startsWith('YOUR_');
};

// Get the appropriate client ID based on platform
export const getGoogleClientId = () => {
  if (Platform.OS === 'ios') {
    return GOOGLE_CLIENT_IDS.iosClientId;
  } else if (Platform.OS === 'android') {
    return GOOGLE_CLIENT_IDS.androidClientId;
  } else if (Platform.OS === 'web') {
    return GOOGLE_CLIENT_IDS.webClientId;
  }
  // For Expo Go, use the expo client ID
  return GOOGLE_CLIENT_IDS.expoClientId;
};

// Export all client IDs for expo-auth-session
// Feature 076: on web, `redirectUri` is the page's own origin (https://aqrava.com for the phone
// version), so Google sends the person back to the page they signed in from. It is a getter so
// it reads the page at use time. It is undefined on iOS, Android and Expo Go, which leaves
// expo-auth-session's own redirect for them untouched.
export const googleAuthConfig = {
  expoClientId: GOOGLE_CLIENT_IDS.expoClientId,
  iosClientId: GOOGLE_CLIENT_IDS.iosClientId,
  androidClientId: GOOGLE_CLIENT_IDS.androidClientId,
  webClientId: GOOGLE_CLIENT_IDS.webClientId,
  get redirectUri() {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return undefined;
  },
};

// Google OAuth scopes
export const GOOGLE_SCOPES = ['openid', 'profile', 'email'];

// App scheme for OAuth redirect
export const APP_SCHEME = 'footprint';

export default {
  google: googleAuthConfig,
  isGoogleOAuthConfigured,
  getGoogleClientId,
  scopes: GOOGLE_SCOPES,
  scheme: APP_SCHEME,
};
