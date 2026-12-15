/**
 * Place check (054 T021): while the app is open on a phone that ALREADY allows location, and the
 * person has not answered the hidden-details question, find out whether the phone is in a place
 * with a rule, tell the server only that place's code, and show what is now due.
 *
 * - Never asks for permission (no request*PermissionsAsync anywhere here).
 * - At most once an hour after a completed check (a failed or unpermitted attempt does not count);
 *   the last-run time lives in memory only and is cleared on sign-out.
 * - Nothing is logged or saved on the phone: no position, region, code or geocode result. Every
 *   failure is swallowed. (expo-location is used directly: LocationService logs coordinates.)
 */
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { useAuth } from '../context/AuthContext';
import { usePrivacyStatus } from '../context/PrivacyStatusContext';
import { getPlaces, locationCheck } from '../services/PrivacyChoicesService';

const ONE_HOUR_MS = 60 * 60 * 1000;

// In memory for the session only.
let lastRunAt = null;
let catalog = null;
let running = false;

export function __resetPlaceRuleCheckForTests() {
  lastRunAt = null;
  catalog = null;
  running = false;
}

const norm = (s) => String(s || '').trim().toLowerCase();

async function loadCatalog(accessToken) {
  if (!catalog) {
    const list = await getPlaces(accessToken);
    catalog = Array.isArray(list) ? list : [];
  }
  return catalog;
}

/** The catalog code for a geocode result, or null when it cannot be told. */
function codeFor(places, isoCountryCode, region) {
  const country = String(isoCountryCode || '').toUpperCase();
  if (!country) return null;
  if (country === 'US') {
    const r = norm(region);
    if (!r) return null;
    const hit = places.find(
      (p) => /^US-[A-Z]{2}$/.test(p.code) && (norm(p.code.slice(3)) === r || norm(p.name) === r),
    );
    return hit ? hit.code : null;
  }
  return places.some((p) => p.code === country) ? country : null;
}

async function runCheck(accessToken, apply) {
  if (running) return;
  if (lastRunAt !== null && Date.now() - lastRunAt < ONE_HOUR_MS) return;
  running = true;
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission || !permission.granted) return;
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
    const found = await Location.reverseGeocodeAsync(position.coords);
    const first = Array.isArray(found) ? found[0] : null;
    if (!first) return;
    const places = await loadCatalog(accessToken);
    const code = codeFor(places, first.isoCountryCode, first.region);
    if (!code) {
      lastRunAt = Date.now(); // position resolved, nothing to send: a completed check
      return;
    }
    const body = await locationCheck(code, accessToken);
    lastRunAt = Date.now(); // only a completed check uses up the hour
    if (body) apply(body);
  } catch {
    // Silent by design: the check is best-effort and must never say where the phone is.
  } finally {
    running = false;
  }
}

export function usePlaceRuleCheck() {
  const { isAuthenticated, accessToken } = useAuth();
  const { status, apply } = usePrivacyStatus();
  const enabled = !!isAuthenticated && !!accessToken && status?.checkLocation === true;

  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const applyRef = useRef(apply);
  applyRef.current = apply;

  // A signed-out phone forgets the throttle and the catalog, so the next account is checked afresh.
  useEffect(() => {
    if (!isAuthenticated) {
      lastRunAt = null;
      catalog = null;
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!enabled) return undefined;
    const go = () => runCheck(tokenRef.current, (b) => applyRef.current(b));
    if (AppState.currentState === 'active') go();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') go();
    });
    return () => sub && sub.remove && sub.remove();
  }, [enabled]);
}
