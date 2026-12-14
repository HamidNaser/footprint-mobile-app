/**
 * Fresh picture links after a long time away (049 T015, FR-007, US2-AS3, owner decision Q7 A).
 *
 * Picture, video and voice links expire. A screen that sat in the background for more than
 * 20 hours still holds the links it fetched before, so when the app is active again its screens
 * are remounted on the same route: each mounts afresh and fetches its data -- and with it new
 * links -- while the person lands exactly where she was (same tab, same screen, same params,
 * same Back history).
 *
 * How: the caller keys its `NavigationContainer` with `navigationKey` and passes `initialState`.
 * A refresh captures `navigationRef.getRootState()` and bumps the key, so React mounts a new
 * container that starts from the captured state. `onReady` clears `initialState` afterwards, so
 * a later, unrelated mount of the container (sign-out, the loading screen) never restores it.
 *
 * Never while writing or uploading. The refresh is skipped -- and tried again at the next return
 * to the app -- while:
 *   - a writing screen (`WRITING_ROUTES`) is anywhere in the navigation state;
 *   - the busy registry is held: an upload, a recording, the journal's compose sheet, or typed
 *     words not yet saved in an input outside the writing screens (`services/busyRegistry.js`);
 *   - a text input has focus (`TextInput.State.currentlyFocusedInput()`), whatever screen it is on.
 *
 * Time away is measured from the change to `background`/`inactive` until the change to `active`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, TextInput } from 'react-native';
import { isBusy as registryIsBusy } from '../services/busyRegistry';

/** More than this long in the background and the links are refreshed: 20 hours. */
export const STALE_AFTER_MS = 20 * 60 * 60 * 1000; // 72,000,000

/**
 * Root-stack routes where a person writes or uploads: Capture (compose a memory), InterviewMode,
 * Import and UndatedPhotos (import), and EventForm (an event's own writing screen). The journal's
 * compose sheet lives inside the Journal tab, so it holds the busy registry instead.
 */
export const WRITING_ROUTES = Object.freeze([
  'Capture',
  'InterviewMode',
  'Import',
  'UndatedPhotos',
  'EventForm',
]);

/** Default typing check: any `TextInput` focused right now. */
export function isTextInputFocused() {
  return TextInput?.State?.currentlyFocusedInput?.() != null;
}

function holdsWritingRoute(state) {
  if (!state || !Array.isArray(state.routes)) return false;
  return state.routes.some((route) => WRITING_ROUTES.includes(route.name) || holdsWritingRoute(route.state));
}

/**
 * @param {object} options
 * @param {object} options.navigationRef from `useNavigationContainerRef()`, also passed as the
 *   container's `ref`.
 * @param {boolean} [options.enabled=true] false while signed out: nothing to refresh.
 * @param {() => number} [options.now=Date.now]
 * @param {number} [options.staleAfterMs=STALE_AFTER_MS]
 * @param {() => boolean} [options.isBusy] the busy registry.
 * @param {() => boolean} [options.isTyping] a text input focused.
 * @param {object} [options.appState=AppState]
 * @returns {{ navigationKey: number, initialState: object|undefined, onReady: () => void }}
 */
export function useStaleLinkRefresh({
  navigationRef,
  enabled = true,
  now = Date.now,
  staleAfterMs = STALE_AFTER_MS,
  isBusy = registryIsBusy,
  isTyping = isTextInputFocused,
  appState = AppState,
} = {}) {
  const [mount, setMount] = useState({ key: 0, initialState: undefined });

  // The AppState listener is registered once; it reads the latest options through this ref.
  const latest = useRef();
  latest.current = { navigationRef, enabled, now, staleAfterMs, isBusy, isTyping };

  useEffect(() => {
    let awaySince = appState.currentState && appState.currentState !== 'active'
      ? latest.current.now()
      : null;
    // A stale return that was skipped stays pending until a later return finds the app idle.
    let pending = false;

    const onChange = (next) => {
      const o = latest.current;
      if (next !== 'active') {
        if (awaySince === null) awaySince = o.now();
        return;
      }
      if (awaySince !== null) {
        if (o.now() - awaySince > o.staleAfterMs) pending = true;
        awaySince = null;
      }
      if (!pending) return;
      if (!o.enabled) { pending = false; return; } // signed out: the next sign-in fetches afresh
      const nav = o.navigationRef;
      if (!nav?.isReady?.()) return;
      const state = nav.getRootState();
      if (holdsWritingRoute(state) || o.isBusy() || o.isTyping()) return;
      pending = false;
      setMount((m) => ({ key: m.key + 1, initialState: state }));
    };

    const subscription = appState.addEventListener('change', onChange);
    return () => subscription?.remove?.();
  }, [appState]);

  const onReady = useCallback(() => {
    setMount((m) => (m.initialState === undefined ? m : { key: m.key, initialState: undefined }));
  }, []);

  return { navigationKey: mount.key, initialState: mount.initialState, onReady };
}

export default useStaleLinkRefresh;
