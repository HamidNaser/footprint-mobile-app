import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG, AUTH_ENDPOINTS, USER_ENDPOINTS, buildUrl } from '../config/api.config';
import { ApiClient } from '../api/ApiClient';
import { startSync, stopSync, teardownLocalData } from '../sync/SyncBootstrap';
import { clearHomeCaches } from '../services/HomeService';
import { clearPendingAnswers, setAnswerOwner } from '../data/pendingAnswers';
import { clear as clearImportSelection } from '../utils/importSelectionStore';
import { abandonImportRun } from './ImportRunContext';
import { storyBacklogSession } from '../services/storyBacklogSession';
import { wipeLocalAccount } from '../services/AccountWipe';
import { STALE_AFTER_MS } from '../hooks/useStaleLinkRefresh';
import { SecureTokenStore } from '../storage/SecureTokenStore';

const AuthContext = createContext(null);

const AUTH_STORAGE_KEY = '@footprint_auth';
const API_BASE_URL = API_CONFIG.AUTH_BASE_URL; // Live AWS backend (see api.config.js)
const USERS_BASE_URL = API_CONFIG.HUB_BASE_URL; // Users service is routed via the Hub gateway base
const API_VERSION = 'v1'; // API version

/**
 * Derive seconds-until-expiry from a JWT's `exp` claim so ApiClient can manage
 * proactive token refresh. Falls back to 1 hour if the token can't be decoded.
 */
function getExpiresInSeconds(accessToken) {
  try {
    const payload = accessToken.split('.')[1];
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const decoded = JSON.parse(json);
    if (decoded?.exp) {
      return Math.max(60, decoded.exp - Math.floor(Date.now() / 1000));
    }
  } catch {
    // ignore — fall through to default
  }
  return 3600;
}

/**
 * Bridge the auth tokens into ApiClient so the Hub API layer (journals, media,
 * places) is authenticated. AuthContext and ApiClient use different storage
 * keys, so this must be called whenever tokens change.
 */
async function bridgeTokensToApiClient(accessToken, refreshToken) {
  if (!accessToken) return;
  try {
    await ApiClient.setTokens({
      accessToken,
      refreshToken,
      expiresIn: getExpiresInSeconds(accessToken),
    });
  } catch (error) {
    console.warn('[AuthContext] Failed to bridge tokens to ApiClient:', error?.message);
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [refreshToken, setRefreshToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  /**
   * FR-012 / US5 Acceptance Scenario 3, whole-branch review fix (Important 7): this phone would
   * not let the sign-in be kept in protected storage, so it is held for this run only and a
   * fresh sign-in is asked for every time the app is opened.
   *
   * `SecureTokenStore.isMemoryOnly()` has reported this correctly since T050 and its own header
   * says it exists so that the screens can "say why a fresh sign-in is being asked for" -- but
   * nothing outside the store's own tests ever read it, so the "does not fall back to ordinary
   * storage" half of FR-012 was built and the "says why" half was not. Surfaced here rather than
   * read straight from the store by a screen because the flag is only meaningful once
   * `migrate()` has run (its step 1 re-checks `isAvailableAsync()` purely to keep it accurate
   * for this process), and `loadStoredAuth` below is where that happens: a screen gets a plain
   * boolean that is already settled by the time anything renders. `LoginScreen.js` is its one
   * consumer.
   *
   * **This is a one-shot snapshot, not a live value.** It is read exactly once, immediately
   * after `migrate()` in `loadStoredAuth` at startup, and never again. `SecureTokenStore`'s own
   * `memoryOnly` is a module-level flag it can still flip later in the same session -- `setTokens`
   * sets it when a write to protected storage fails mid-session, and a later successful write
   * clears it again -- and none of that reaches this state, because the store offers no
   * subscription or callback to report a change. So a phone where protected storage was fine at
   * launch and failed afterwards reads `false` here for the rest of the run. Making it live would
   * mean adding a change notification to `SecureTokenStore` and subscribing to it here; that is
   * left undone deliberately, and the flag should be read as "protected storage was unavailable
   * when the app started", which is exactly what US5 AS-3's "a fresh sign-in is asked for every
   * time the app is opened" message is about.
   */
  const [protectedStorageUnavailable, setProtectedStorageUnavailable] = useState(false);
  // Feature 042 (FR-010): the erase date shown after a deletion request. Held here, above the
  // navigator's signed-in/signed-out swap, so a sign-out underneath the done screen (a
  // session-revoked refresh, say) cannot take the date away: the signed-out side shows it until
  // the person dismisses it. logout() deliberately leaves it alone. Memory only.
  const [deletionScheduled, setDeletionScheduled] = useState(null);
  const noteDeletionScheduled = (info) => setDeletionScheduled(info ? { ...info } : null);
  const dismissDeletionScheduled = () => setDeletionScheduled(null);

  // 049 T020 (FR-007): the own profile picture's link expires, so the stored user is refreshed.
  // `sessionGenRef` moves on every sign-in and sign-out, so an answer that arrives after either
  // is dropped rather than written over the newer session. `signedInRef` mirrors whether a user
  // is signed in for the AppState listener; `profileFetchedAtRef` is when the stored profile was
  // last read from the server (also kept beside the user in AsyncStorage).
  const sessionGenRef = useRef(0);
  const signedInRef = useRef(false);
  const profileFetchedAtRef = useRef(null);
  const profileRefreshInFlightRef = useRef(false);

  // The unsent-answer store stamps each answer with who gave it.
  useEffect(() => { setAnswerOwner(user?.id ?? null); }, [user?.id]);

  // Load stored auth data on mount
  useEffect(() => {
    loadStoredAuth();
  }, []);

  /**
   * Keep this context's stored copy of the tokens in step with ApiClient's.
   *
   * The two keep separate copies under different storage keys, and until now only login
   * wrote this one. ApiClient refreshes on its own schedule and updated only its own copy,
   * so this one stayed frozen at whatever login produced -- and the next time it was
   * bridged across, it handed back a refresh token the server had already rotated. A
   * rotated token is rejected, and ApiClient clears the session on a rejected refresh, so
   * the user was silently signed out mid-use with no way back but signing in again.
   *
   * Both the React state and the stored copy move with the refresh.
   *
   * An earlier version persisted only, on the stated reasoning that nothing rendered from
   * the state. That was simply wrong. RealtimeContext hands `accessToken` to SignalR, and
   * fetchProfile and updateProfile use it for raw fetches that have no refresh-and-retry
   * of their own. Freezing the state at whatever login produced meant all three kept
   * presenting a token the server had already stopped accepting -- SignalR negotiate
   * answered 401, and the profile screen failed to load -- while ApiClient's own calls
   * carried on working, which made it look like anything but an auth problem.
   */
  useEffect(() => {
    return ApiClient.onTokensChanged(({ accessToken: freshAccess, refreshToken: freshRefresh }) => {
      // State only. Persisting a refresh is ApiClient's own job -- its setTokens() already
      // wrote the pair to SecureTokenStore before this listener runs (FR-012, feature 074 US5;
      // pinned in api/__tests__/ApiClient.secureStore.test.js). Keeping this bridge to a state
      // update, with no storage write of its own, is also what keeps it honest about FR-012:
      // there is nowhere left here that could put a token back into ordinary storage. A
      // consumer holding a stale token is the exact failure this bridge exists to prevent, so
      // the update must not wait on anything.
      if (freshAccess) {
        setAccessToken(freshAccess);
        if (freshRefresh) setRefreshToken(freshRefresh);
      }
    });
  }, []);

  /**
   * The server refused our refresh with 401/403, so the session is over.
   *
   * Feature 042 (FR-026): when it says the account is being deleted (`accountDeleted`), wipe
   * everything local and show the signed-out screen. AccountWipe calls logout() itself; logout
   * never emits this event (ApiClient.clearTokens is silent), and the ref stops a second refusal
   * starting a second wipe while one runs.
   *
   * Question 042-Q1 item 4: any other refusal -- a sign-in that simply ran out, for example after
   * 7 days unopened -- is not a deletion. Sign out, but keep the local database, drafts and the
   * record of whose data it is: the person's memories not yet uploaded are sent once they sign
   * in again, and if someone else signs in instead, startSync's account-switch check wipes it.
   */
  const wipingRef = useRef(false);
  const logoutRef = useRef(null);
  const endSessionRef = useRef(null);
  useEffect(() => {
    if (typeof ApiClient.onSessionRevoked !== 'function') return undefined;
    return ApiClient.onSessionRevoked(async (event) => {
      if (event?.reason !== 'accountDeleted') {
        if (wipingRef.current) return; // a wipe is already signing the phone out
        await endSessionRef.current?.().catch((error) =>
          console.warn('[AuthContext] Sign-out after an expired session failed:', error?.message));
        return;
      }
      if (wipingRef.current) return;
      wipingRef.current = true;
      try {
        await wipeLocalAccount({ logout: () => logoutRef.current() });
      } catch (error) {
        console.warn('[AuthContext] Wipe after revoked session failed:', error?.message);
        await logoutRef.current().catch(() => {});
      } finally {
        wipingRef.current = false;
      }
    });
  }, []);

  // Activate the offline-first sync stack once authenticated (idempotent).
  // Pass the user id so the sync stack can detect an account switch and wipe
  // any local data left behind by a previous user before pulling.
  useEffect(() => {
    if (isAuthenticated && accessToken) {
      startSync(user?.id);
    }
  }, [isAuthenticated, accessToken, user?.id]);

  const loadStoredAuth = async () => {
    let restored = false;
    try {
      // FR-012 (feature 074 US5): the sign-in itself never lives in this blob any more -- only
      // the profile does. migrate() runs before any read, idempotently, so a phone already
      // signed in under the old scheme (tokens still in this blob, or under ApiClient's old
      // separate keys) has its pair moved into secure storage transparently, and is never asked
      // to sign in again (SC-006).
      await SecureTokenStore.migrate();
      // FR-012 / US5 AS-3 (review fix, Important 7): read immediately after migrate() and before
      // anything that can fail, so a phone that refuses protected storage still says so even
      // when the stored-profile read below throws.
      setProtectedStorageUnavailable(SecureTokenStore.isMemoryOnly() === true);
      const storedData = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (storedData) {
        const { user: storedUser, profileFetchedAt } = JSON.parse(storedData);
        const [storedAccessToken, storedRefreshToken] = await Promise.all([
          SecureTokenStore.getAccessToken(),
          SecureTokenStore.getRefreshToken(),
        ]);
        if (!storedAccessToken) {
          // The profile blob existing is not "signed in" -- the token is the credential, and it
          // is genuinely gone: secure storage unavailable, an incomplete migration, or a partial
          // AccountWipe can all leave this blob behind with no token in SecureTokenStore.
          // Rendering as signed in here would be a stuck state -- every authenticated request
          // would fail forever with no path back to the sign-in screen. Clear the now-orphaned
          // blob so a future restore does not repeat this, and leave the person signed out,
          // exactly as if storedData had never existed.
          await AsyncStorage.removeItem(AUTH_STORAGE_KEY).catch(() => {});
        } else {
          setUser(storedUser);
          setAccessToken(storedAccessToken);
          setRefreshToken(storedRefreshToken);
          setIsAuthenticated(true);
          signedInRef.current = true;
          profileFetchedAtRef.current = typeof profileFetchedAt === 'number' ? profileFetchedAt : null;
          await bridgeTokensToApiClient(storedAccessToken, storedRefreshToken);
          restored = true;
        }
      }
    } catch (error) {
      console.error('Error loading stored auth:', error);
    } finally {
      setIsLoading(false);
    }
    // Every signed-in launch: the stored user is already on screen; now fetch a fresh picture.
    if (restored) refreshOwnProfile();
  };

  /**
   * 049 T020 (FR-007): read the own profile again so `user.avatarUrl` carries a live link.
   *
   * Through ApiClient, so an expired access token is refreshed and the call retried. Merges the
   * fields the server returned into the stored user, stamps `profileFetchedAt`, and persists.
   * FR-012 (feature 074 US5): the `@footprint_auth` blob never carries a token field any more --
   * the pair lives only in SecureTokenStore, which a refresh during the call already updated on
   * its own (ApiClient.setTokens). This write only ever touches `user`/`profileFetchedAt`, so
   * there is nothing here to preserve across that refresh. Offline or failed: the stored copy and
   * `profileFetchedAt` stay, so the next activation tries again. An answer arriving after a
   * sign-out or a different sign-in is dropped. One request at a time.
   */
  const refreshOwnProfile = async () => {
    if (!signedInRef.current || profileRefreshInFlightRef.current) return;
    profileRefreshInFlightRef.current = true;
    const gen = sessionGenRef.current;
    try {
      const data = await ApiClient.get(buildUrl(USERS_BASE_URL, USER_ENDPOINTS.GET_ME));
      if (!data || typeof data !== 'object' || gen !== sessionGenRef.current) return;

      const storedData = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (!storedData || gen !== sessionGenRef.current) return;
      const parsed = JSON.parse(storedData);
      const storedUser = parsed.user || {};
      if (data.id && storedUser.id && data.id !== storedUser.id) return; // not this person's profile

      const fetchedAt = Date.now();
      const mergedUser = { ...storedUser, ...data };
      // Issued with no await after the generation check, so a sign-out or sign-in that starts
      // later writes (or removes) the key after this does.
      // FR-012: no `...parsed` spread -- this blob carries only `user`/`profileFetchedAt` now,
      // never a token field, matching fetchProfile/updateProfile below.
      const write = AsyncStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ user: mergedUser, profileFetchedAt: fetchedAt }),
      );
      profileFetchedAtRef.current = fetchedAt;
      setUser(mergedUser);
      await write;
    } catch (error) {
      console.warn('[AuthContext] Profile refresh failed; keeping the stored copy:', error?.message);
    } finally {
      profileRefreshInFlightRef.current = false;
    }
  };

  // On becoming active: refresh when the stored profile is older than 20 hours (or was never
  // read from the server on this phone). The listener is registered once and reads refs.
  const refreshOwnProfileRef = useRef(null);
  refreshOwnProfileRef.current = refreshOwnProfile;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || !signedInRef.current) return;
      const fetchedAt = profileFetchedAtRef.current;
      if (fetchedAt != null && Date.now() - fetchedAt <= STALE_AFTER_MS) return;
      refreshOwnProfileRef.current?.();
    });
    return () => subscription?.remove?.();
  }, []);

  const saveAuth = async (userData, tokens) => {
    // A new sign-in: any profile refresh still in flight belongs to the session before it.
    sessionGenRef.current += 1;
    signedInRef.current = true;
    profileFetchedAtRef.current = null;
    try {
      // FR-012 (feature 074 US5): the sign-in itself goes only to SecureTokenStore -- the
      // profile blob never carries a token value again. Called directly here (not only through
      // bridgeTokensToApiClient/ApiClient.setTokens below), because this is the one choke point
      // every sign-in path -- login, register, social, and changePassword's own 200-is-a-new-
      // sign-in branch -- already funnels through (pinned in
      // context/__tests__/AuthContext.secureStore.test.js).
      const authData = { user: userData };
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authData));
      await SecureTokenStore.setTokens({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: getExpiresInSeconds(tokens.accessToken),
      });
      setUser(userData);
      setAccessToken(tokens.accessToken);
      setRefreshToken(tokens.refreshToken);
      setIsAuthenticated(true);
      await bridgeTokensToApiClient(tokens.accessToken, tokens.refreshToken);
    } catch (error) {
      console.error('Error saving auth:', error);
      throw error;
    }
  };

  /**
   * Ask for a six-digit reset code by email.
   *
   * Neither of these touches stored auth: somebody resetting a password is, by definition,
   * not signed in, and the reset revokes every refresh token anyway.
   */
  const requestPasswordReset = async (email) => {
    const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Could not send the code. Please try again.');
    }
    return data;
  };

  /**
   * Exchange the code for a new password.
   *
   * 074 T055a (FR-019, owner decision 074-Q1 option A; contracts/api.md: "Other routes that sign
   * a person in from a password credential while they are NOT signed in -- reset-password... --
   * return the same { twoStepRequired, challenge } ... instead of tokens when two-step is on").
   * Mirrors `login`'s own challenge handling above: a correct code on a two-step account is a
   * challenge, not a session -- store nothing and hand the challenge back to the caller
   * (`ForgotPasswordModal`), which shows `SecondStepSignInScreen` in its place, the same way
   * `LoginScreen` does for `login`'s own challenge. Two-step off is itself a sign-in -- the
   * response already carries `user`/`accessToken`/`refreshToken` (and `deletionCancelled` when a
   * pending account erase was cancelled by this reset, exactly the field `login`'s response
   * carries) -- so this calls `saveAuth` before returning, the same single choke point every
   * other sign-in path in this file funnels through, instead of leaving the caller to send the
   * person back to the ordinary sign-in form to type their new password by hand.
   *
   * 074 T055a fix round 1 (Important 1): a 200 that is neither a challenge nor carrying a real
   * `accessToken` throws rather than reaching `saveAuth` -- see the comment at that guard below
   * for why nothing downstream would otherwise catch it.
   */
  const resetPasswordWithCode = async (email, code, newPassword) => {
    const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/reset-password`, {
      method: 'POST',
      // Feature 074 (US2, FR-003/FR-017): same capability header as `login`'s own call below --
      // this is a password-credential call too, and on a two-step account the server answers
      // 426 `update_required` to any caller that never declared it can handle a challenge.
      headers: { 'Content-Type': 'application/json', 'X-Client-Capabilities': 'second-step' },
      body: JSON.stringify({ email, code, newPassword }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'That code was not accepted. It may have expired.');
    }

    // FR-003/FR-019: a correct code on a two-step account is a challenge, not a session --
    // store nothing, exactly like `login`'s own challenge branch above.
    if (data.twoStepRequired) {
      return { twoStepRequired: true, challenge: data.challenge };
    }

    // 074 T055a fix round 1 (Important 1): a 200 that is neither a challenge nor carrying a
    // real access token must never reach `saveAuth`. Nothing downstream would catch it --
    // `getExpiresInSeconds(undefined)` falls back to 3600 rather than throwing, and
    // `SecureTokenStore.setTokens` swallows an undefined access-token write in its own
    // try/catch -- so `saveAuth` would still run to completion and flip `isAuthenticated` to
    // true with no real credential behind it: signed-in-with-no-session, invisible until the
    // next request 401s with no route back to sign-in. Concretely reachable the moment a phone
    // build carrying this change talks to a backend that has not yet deployed 074's
    // reset-password response shape -- the old `200 { message: 'Password reset successfully' }`
    // body (the exact fixture already pinned above) has no `accessToken` at all. The password
    // change itself genuinely succeeded server-side by this point; only the automatic sign-in
    // continuation is what is missing, so say that rather than implying the reset failed.
    if (!data.accessToken) {
      // 074 T055a fix round 2 (lower-severity item b): a `code` marker, not just the message
      // text, so `ForgotPasswordModal.js` can show this one distinctly (a neutral notice, not a
      // red/danger error -- the password change itself already succeeded) without matching on
      // wording that could legitimately change later.
      const err = new Error('Your password was changed. Please sign in.');
      err.code = 'PASSWORD_CHANGED_NO_SESSION';
      throw err;
    }

    await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data;
  };

  const login = async (email, password) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Feature 074 (US2, FR-003/FR-017): tells the server this app can be given a
          // two-step challenge instead of tokens, and can show its own "update the app"
          // message on a 426 -- an app that never sends this is assumed too old for either.
          'X-Client-Capabilities': 'second-step',
        },
        body: JSON.stringify({ email, password }),
      });

      // Check if response has content
      const text = await response.text();
      if (!text) {
        throw new Error('Server returned empty response. Check if backend is running and CORS is configured.');
      }

      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Invalid server response: ${text.substring(0, 100)}`);
      }

      if (!response.ok) {
        // FR-017: fail closed. An app too old to send the capability header above is told
        // to update, never let in and never given a broken, partial sign-in. Handled before
        // the generic reason table below: 426's own message is the server's exact wording,
        // never wrapped in "Login failed (...)" the way an ordinary rejection is, so a
        // caller can tell this apart from every other sign-in failure.
        if (response.status === 426) {
          console.error(
            '[AuthContext] Login rejected: HTTP 426 (app capability gap)',
            data.message ?? '(no message from server)'
          );
          const updateError = new Error(data.message || 'Update the app to sign in');
          updateError.status = 426;
          updateError.code = data.errorCode || 'update_required';
          throw updateError;
        }

        // Say what actually happened. "Login failed" covered 400, 401, 429 and 500
        // identically, so a rejected password, a malformed request and a backend having a
        // bad minute were indistinguishable -- from the screen and from the logs. The
        // status is what separates "your password is wrong" from "this is not your fault".
        // errors first: it names the field. `title` is ASP.NET's generic "One or more
        // validation errors occurred", which says a field is wrong without saying which --
        // exactly the information needed and the one part it omits.
        const detail =
          (data.errors && JSON.stringify(data.errors)) ||
          data.message ||
          data.title ||
          null;

        const reason =
          response.status === 401 ? 'Email or password is incorrect'
          : response.status === 400 ? 'The sign-in request was rejected'
          : response.status === 429 ? 'Too many attempts — wait a moment and try again'
          : response.status >= 500 ? 'The sign-in service is unavailable right now'
          : 'Login failed';

        console.error(
          `[AuthContext] Login rejected: HTTP ${response.status}`,
          detail ?? '(no message from server)'
        );

        const error = new Error(detail ? `${reason} (${detail})` : reason);
        error.status = response.status;
        throw error;
      }

      // FR-003: a correct password on a two-step account is a challenge, not a session. Store
      // nothing -- not SecureTokenStore, not ApiClient, not the AsyncStorage blob -- and hand the
      // challenge back to the caller -- `LoginScreen.js` (T055) holds it and renders
      // `SecondStepSignInScreen` in its place -- to run through `loginSecondStep` below. `saveAuth`
      // is the one place anything could be stored, so this returns before ever calling it.
      if (data.twoStepRequired) {
        return { twoStepRequired: true, challenge: data.challenge };
      }

      await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
      return data;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  /**
   * Feature 074 (US2, FR-003/FR-017): the second step of a two-step sign-in -- exchanges the
   * challenge `login` (or, once T055a wires it in, `resetPasswordWithCode`) returned for a real
   * session, by posting a 6-digit `code` or an unused `spareCode` alongside it.
   *
   * A standalone raw `fetch`, exactly like `login` above and deliberately not routed through
   * `ApiClient` or any shared helper: nobody is signed in yet when this runs, so a wrong code
   * (401 `invalid_code`), a locked account (429 `too_many_attempts`) or an expired challenge (401
   * `challenge_expired`) is a sign-in failure, never a session failure -- it must never clear a
   * token, sign anyone out, or retry. The three are kept distinguishable by `error.code` (and
   * `error.retryAfter` for the 429) so the screen can show its own wording for each.
   *
   * A success reuses `saveAuth` -- the same one choke point every other sign-in path in this file
   * funnels through -- so it inherits the SecureTokenStore-only storage already built there.
   */
  const loginSecondStep = async (challenge, proof) => {
    const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/login/second-step`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challenge, ...proof }),
    });

    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Invalid server response: ${text.substring(0, 100)}`);
      }
    }

    if (!response.ok) {
      const error = new Error(data.message || 'That code was not accepted. Please try again.');
      error.status = response.status;
      // Whole-branch review fix (Important 2): the real Auth service serialises its error body from
      // `Footprint.Auth.Contracts.AuthErrorResponse` -- `{ Code, Message }`, so `code` over the
      // wire, never `errorCode` (`AuthController.LoginSecondStep` builds exactly
      // `new AuthErrorResponse { Code = ex.Code, Message = ex.Message }` for all of 401
      // `invalid_code`/`challenge_expired`, 429 `too_many_attempts` and 503
      // `second_step_unavailable`). Reading `errorCode` alone left `error.code` undefined against
      // the real server, collapsing all three into `SecondStepSignInScreen`'s generic fallback
      // wording -- exactly the distinction FR-017 and this function's own header promise to keep.
      // The fallback chain is `AccountApi.js`'s own `codeOf`, verbatim, so a server or proxy that
      // does send `errorCode`/`error` still reads correctly.
      error.code = data?.code ?? data?.errorCode ?? data?.error;
      const retryAfter = response.headers?.get ? response.headers.get('Retry-After') : null;
      if (retryAfter != null) error.retryAfter = retryAfter;
      throw error;
    }

    // Whole-branch review fix (Important 8): the same token-less-200 guard `resetPasswordWithCode`
    // already carries thirty lines above, for the identical reason -- nothing downstream would
    // catch it. `getExpiresInSeconds(undefined)` falls back to 3600 rather than throwing, and
    // `SecureTokenStore.setTokens` swallows an undefined access-token write in its own try/catch,
    // so `saveAuth` would run to completion and flip `isAuthenticated` to true with no real
    // credential behind it: signed-in-with-no-session, invisible until the next request 401s with
    // no route back to sign-in. Reachable the moment this build talks to a backend whose
    // `login/second-step` answers 2xx with anything other than a full `TokenResponse` (an empty
    // body parses to `{}` here, which is a 2xx with no `accessToken` at all).
    if (!data.accessToken) {
      const err = new Error('That code was accepted, but the sign-in did not complete. Please try again.');
      err.code = 'NO_SESSION_RETURNED';
      throw err;
    }

    await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data;
  };

  const register = async (email, password, name) => {
    try {
      console.log('Registering with:', { email, name, url: `${API_BASE_URL}/api/${API_VERSION}/auth/register` });
      
      const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password, name }),
      });

      console.log('Response status:', response.status);

      // Check if response has content
      const text = await response.text();
      console.log('Response text:', text);
      
      if (!text) {
        throw new Error('Server returned empty response. Check if backend is running and CORS is configured.');
      }

      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error(`Invalid server response: ${text.substring(0, 100)}`);
      }

      if (!response.ok) {
        // Feature 042: the address belongs to an account whose deletion is waiting.
        if (response.status === 409 && (data.code || data.errorCode) === 'AccountDeletionPending') {
          const pending = new Error(
            'This address belongs to an account whose deletion can be cancelled by signing in.'
          );
          pending.code = 'AccountDeletionPending';
          throw pending;
        }
        // Use message from API response, or code if message not available
        const errorMsg = data.message || data.error || data.code || 'Registration failed';
        throw new Error(errorMsg);
      }

      await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
      return data;
    } catch (error) {
      console.error('Registration error:', error);
      // If it's a network error, provide more helpful message
      if (error.message === 'Failed to fetch' || error.message.includes('NetworkError')) {
        throw new Error('Cannot connect to server. Check if backend is running and CORS is configured.');
      }
      throw error;
    }
  };

  const loginWithGoogle = async (googleToken) => {
    try {
      // Backend contract: POST /api/v1/auth/social/{provider} with
      // { provider, token } (both required), returning a TokenResponse.
      const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/social/google`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ provider: 'google', token: googleToken }),
      });

      // Parse defensively: an empty body would otherwise throw
      // "Unexpected end of JSON input" on response.json().
      const text = await response.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Invalid server response: ${text.substring(0, 100)}`);
        }
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || `Google login failed (${response.status})`);
      }

      await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
      return data;
    } catch (error) {
      console.error('Google login error:', error);
      throw error;
    }
  };

  const loginWithApple = async (identityToken, authorizationCode) => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/apple`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ identityToken, authorizationCode }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Apple login failed');
      }

      const data = await response.json();
      await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
      return data;
    } catch (error) {
      console.error('Apple login error:', error);
      throw error;
    }
  };

  const loginWithFacebook = async (facebookToken) => {
    // A missing token must never be sent to the server.
    if (!facebookToken) {
      throw new Error('Facebook sign-in did not return a token.');
    }
    try {
      // Same social route as Google: POST { provider, token }.
      const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}${AUTH_ENDPOINTS.SOCIAL_FACEBOOK}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ provider: 'facebook', token: facebookToken }),
      });

      const text = await response.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error('Invalid server response');
        }
      }

      if (!response.ok) {
        const error = new Error(data.message || data.error || `Facebook login failed (${response.status})`);
        error.errorCode = data.code || data.errorCode;
        error.status = response.status;
        throw error;
      }

      await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
      return data;
    } catch (error) {
      console.error('Facebook login error:', error?.message);
      throw error;
    }
  };

  /**
   * Feature 055 (FR-003): how this account signs in -- whether it has a password, and which
   * social buttons are linked. A 503 read failure is surfaced as-is, never guessed at: the
   * caller must be able to tell "could not read it" from "there is no password".
   */
  const getPasswordState = async () => {
    if (!accessToken) throw new Error('Not authenticated');
    const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/password`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || `Could not read the password state (${response.status})`);
      error.status = response.status;
      error.code = data.code;
      throw error;
    }
    return data;
  };

  /**
   * Feature 055 (FR-003): change the password, giving the current one. A 200 is a brand-new
   * sign-in for this device, in the same answer -- every earlier sign-in was just ended
   * server-side -- so it replaces the session through the exact same path as login (saveAuth):
   * both the stored copy and ApiClient's. A failure (400 INVALID_CREDENTIALS/NO_PASSWORD, 429
   * RATE_LIMITED, 409 ACCOUNT_DELETION_PENDING, 503) changed nothing server-side either, so it
   * must not touch the stored session here -- only a 200 does. 400 INVALID_CREDENTIALS is
   * deliberately not 401, precisely so a wrong current password is never mistaken for an
   * expired sign-in and signs nobody out.
   *
   * Never log either password -- not the body, not the error.
   */
  const changePassword = async (currentPassword, newPassword) => {
    if (!accessToken) throw new Error('Not authenticated');
    const response = await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/password/change`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || `Could not change the password (${response.status})`);
      error.status = response.status;
      error.code = data.code;
      throw error;
    }

    // A 200 with no usable session would otherwise call saveAuth with undefined tokens --
    // desyncing the two holders rather than replacing the session in both: AuthContext's state
    // would show signed-in with no real access token while bridgeTokensToApiClient's own guard
    // (`if (!accessToken) return;`) left ApiClient untouched. Refuse rather than install a
    // broken session in either holder.
    if (!data?.accessToken || !data?.refreshToken) {
      throw new Error('The server did not return a usable session for this change.');
    }

    await saveAuth(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data;
  };

  const logout = async () => {
    sessionGenRef.current += 1; // drop any profile refresh still in flight
    signedInRef.current = false;
    abandonImportRun(); // 080 (FR-020): first, so a running import reaches nothing more under this person
    try {
      // Call logout endpoint if needed
      if (refreshToken) {
        await fetch(`${API_BASE_URL}/api/${API_VERSION}/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ refreshToken }),
        }).catch(() => {}); // Ignore errors on logout
      }
    } finally {
      // Stop background sync, clear the Hub API client's tokens, and wipe the
      // local offline store so no journal data bleeds into the next session.
      await teardownLocalData();
      storyBacklogSession.reset(); // the writing list is per person too
      clearHomeCaches(); // favourites are per person: the next sign-in must not see these
      clearPendingAnswers(); // unsent invitation answers belong to this person only
      clearImportSelection(); // the photos chosen for import belong to this person only
      await ApiClient.clearTokens().catch(() => {});
      // FR-012 (US5.4): the sign-in is removed from protected storage on logout, called
      // directly rather than only through ApiClient.clearTokens() above.
      await SecureTokenStore.clearTokens().catch(() => {});
      // Clear local storage
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      setUser(null);
      setAccessToken(null);
      setRefreshToken(null);
      setIsAuthenticated(false);
    }
  };

  logoutRef.current = logout;

  /**
   * Signed out because the session ran out (question 042-Q1 item 4) -- not a logout and not a
   * deletion. Stops syncing and forgets the sign-in, but leaves the local store as it is: no
   * teardownLocalData, so memories not yet uploaded survive until the person signs in again.
   * The tokens are already refused, so there is no logout call to make.
   */
  const endSessionKeepingData = async () => {
    sessionGenRef.current += 1; // drop any profile refresh still in flight
    signedInRef.current = false;
    abandonImportRun(); // 080 (FR-020): a running import must not carry over to the next person
    try {
      stopSync();
      clearHomeCaches(); // in memory only, and per person: the next sign-in may be someone else
      clearImportSelection(); // a chosen set must not carry over to the next person
      await ApiClient.clearTokens().catch(() => {});
      await SecureTokenStore.clearTokens().catch(() => {});
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
    } finally {
      setUser(null);
      setAccessToken(null);
      setRefreshToken(null);
      setIsAuthenticated(false);
    }
  };

  endSessionRef.current = endSessionKeepingData;

  // Load the full user profile from the Users service and merge it into `user`.
  // Login only returns a sparse user (id/email), so without this the profile
  // screen shows "Not set" for every field even though the data exists server-side.
  const fetchProfile = async () => {
    if (!accessToken) return null;
    try {
      const response = await fetch(`${USERS_BASE_URL}/api/${API_VERSION}/users/me`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || `Failed to load profile (${response.status})`);
      }
      // Capture the ETag for optimistic concurrency on the next update.
      const etag = response.headers.get('ETag');
      const mergedUser = { ...(user || {}), ...data, ...(etag ? { _etag: etag } : {}) };
      setUser(mergedUser);
      profileFetchedAtRef.current = Date.now(); // a fresh read: its picture link is new too
      // FR-012: the profile blob never carries a token value -- only the profile moves here.
      await AsyncStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ user: mergedUser, profileFetchedAt: profileFetchedAtRef.current }),
      );
      return mergedUser;
    } catch (error) {
      console.warn('[AuthContext] fetchProfile failed:', error?.message);
      throw error;
    }
  };

  // Update the user profile on the Users service and merge the result back into
  // `user`. Mirrors the web app's PATCH /api/v1/users/me contract, using the
  // ETag captured by fetchProfile for optimistic concurrency (If-Match).
  const updateProfile = async (updates) => {
    if (!accessToken) throw new Error('Not authenticated');

    // The server requires If-Match and rejects a mismatch with 409. This used to claim
    // version 1 when it had no etag -- which is right exactly once in a profile's life and
    // wrong every time after, so anyone who had ever saved could not save again. Fetch the
    // real one instead; a round trip is cheap next to a save that cannot succeed.
    let current = user;
    if (!current?._etag) {
      current = await fetchProfile();
    }

    const etag = current?._etag;
    if (!etag) {
      throw new Error('Could not read the profile version. Pull to refresh and try again.');
    }
    const response = await fetch(`${USERS_BASE_URL}/api/${API_VERSION}/users/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken}`,
        'If-Match': etag,
      },
      body: JSON.stringify(updates),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 409) {
        throw new Error('Profile was modified elsewhere. Please refresh and try again.');
      }
      throw new Error(data.message || `Failed to update profile (${response.status})`);
    }
    const newEtag = response.headers.get('ETag');
    const mergedUser = { ...(current || {}), ...data, ...(newEtag ? { _etag: newEtag } : {}) };
    setUser(mergedUser);
    // FR-012: the profile blob never carries a token value -- only the profile moves here.
    await AsyncStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        user: mergedUser,
        // Kept, not dropped: 049 T020 reads it to decide when the picture link is old.
        ...(profileFetchedAtRef.current != null ? { profileFetchedAt: profileFetchedAtRef.current } : {}),
      }),
    );
    return mergedUser;
  };

  const value = {
    user,
    accessToken,
    isLoading,
    isAuthenticated,
    // FR-012 / US5 AS-3 (review fix, Important 7) -- read by `LoginScreen.js`.
    protectedStorageUnavailable,
    deletionScheduled,
    noteDeletionScheduled,
    dismissDeletionScheduled,
    login,
    loginSecondStep,
    requestPasswordReset,
    resetPasswordWithCode,
    getPasswordState,
    changePassword,
    register,
    loginWithGoogle,
    loginWithApple,
    loginWithFacebook,
    logout,
    fetchProfile,
    updateProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;
