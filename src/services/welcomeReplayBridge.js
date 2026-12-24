/**
 * 074 T069 (US6, FR-018, SC-008): a tiny publish/subscribe bridge between the "Getting started"
 * row on `HelpScreen.js` and the replay's actual mount point -- a second, conditionally-rendered
 * `<WelcomeScreen replay onFinish={...} />` in `AppNavigator.js`, beside the real, permanently
 * mounted instance (`AppNavigator.js:516`).
 *
 * `WelcomeScreen` is already mounted exactly once, as a sibling overlay over the whole app
 * ("over the app, not instead of it" -- `AppNavigator.js`'s own comment). `HelpScreen` has no
 * prop or ref of its own that reaches that instance, and should not grow one just to open a
 * replay -- so, the same way `AppNavigator.js` already reads `navigationRef` imperatively from
 * outside the routed tree (`useStaleLinkRefresh.js`, `WelcomeScreen.js`'s own resume listener),
 * this module lets `HelpScreen` ask without needing to know who is listening.
 *
 * Deliberately the same shape as web's own `welcomeReplayBridge.js` (074 T068) and this app's own
 * `welcomeComposerBridge`-style modules: one topic, no payload, at most a couple of listeners at
 * once -- there is only ever one welcome replay gate in the app.
 */
const listeners = new Set();

/** Called by `HelpScreen.js`'s "Show the welcome" button. */
export function requestWelcomeReplay() {
  listeners.forEach((fn) => fn());
}

/** Subscribes `fn`; returns an unsubscribe function, the same convention a cleanup-returning
 * `useEffect` already expects. */
export function onWelcomeReplayRequested(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
