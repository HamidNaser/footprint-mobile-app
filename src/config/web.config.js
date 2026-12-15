/**
 * The web client's base address, from one config value: app.config.js `extra.webBaseUrl`.
 * Default is the deployed web client, https://aqrava.com (the phone's API default is api.aqrava.com).
 */
import Constants from 'expo-constants';

export const DEFAULT_WEB_BASE_URL = 'https://aqrava.com';

export function getWebBaseUrl() {
  const configured = Constants?.expoConfig?.extra?.webBaseUrl;
  const base = typeof configured === 'string' && configured.trim() ? configured.trim() : DEFAULT_WEB_BASE_URL;
  return base.replace(/\/+$/, '');
}

export const privacyPolicyUrl = () => `${getWebBaseUrl()}/privacy.html`;
export const termsUrl = () => `${getWebBaseUrl()}/terms.html`;
