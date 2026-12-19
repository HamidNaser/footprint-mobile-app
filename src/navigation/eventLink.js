/**
 * The event invite link, `footprint://events/<id>` (069 T061, FR-010, FR-011, US3-AS4).
 *
 * Signed in, React Navigation's `linking` config opens `EventDetail` with the id. Signed out,
 * the root stack holds only `Login`, so the link matches no screen and React Navigation drops
 * it (research R4, traced in T061). `useSavedEventLink` keeps the id while signed out and opens
 * it once the person has signed in.
 */
import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import { getWebBaseUrl } from '../config/web.config';

export const EVENT_LINK_PREFIX = 'footprint://';

/** Config for the `NavigationContainer`'s `linking` prop: only the event link is handled. */
export const linkingConfig = {
  prefixes: [EVENT_LINK_PREFIX],
  // MainTabs under the event, so Back from a link that started the app lands on Home.
  config: { initialRouteName: 'MainTabs', screens: { EventDetail: 'events/:eventId' } },
};

/** The two links "Share" sends for an event: the web link and the app link (FR-011). */
export const eventShareLinks = (id) => ({
  web: `${getWebBaseUrl()}/events?e=${encodeURIComponent(id)}`,
  app: `${EVENT_LINK_PREFIX}events/${encodeURIComponent(id)}`,
});

/** The event id in `footprint://events/<id>`, or null for any other URL. */
export function eventIdFromUrl(url) {
  if (typeof url !== 'string' || !url.startsWith(EVENT_LINK_PREFIX)) return null;
  const match = /^events\/([^/?#]+)\/?(?:[?#].*)?$/.exec(url.slice(EVENT_LINK_PREFIX.length));
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/**
 * While signed out, remember the latest event link (the one that started the app, or one that
 * arrives while it is open); when `isAuthenticated` turns true, open it once and forget it.
 */
export function useSavedEventLink({ navigationRef, isAuthenticated, isLoading = false }) {
  const savedId = useRef(null);
  // The URL that started the app stays the same for the whole run, so it is read once only, and
  // only if the app starts signed out (signed in, `linking` opens it): reading it again after a
  // sign-out would open the same event a second time.
  const initialRead = useRef(false);
  // Whether anyone is signed in now, for a launch URL that is read after sign-in already happened.
  const signedIn = useRef(isAuthenticated);
  signedIn.current = isAuthenticated;

  useEffect(() => {
    // Still finding out whether anyone is signed in: `isAuthenticated` is not yet an answer.
    if (isLoading) return undefined;
    const firstRun = !initialRead.current;
    initialRead.current = true;
    if (isAuthenticated) return undefined;
    if (firstRun) {
      Linking.getInitialURL?.()
        .then((url) => {
          const id = eventIdFromUrl(url);
          // Read too late: the person signed in meanwhile, and a link kept now would open for a
          // later, possibly different, sign-in.
          if (id && !signedIn.current) savedId.current = id;
        })
        .catch(() => {});
    }
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const id = eventIdFromUrl(url);
      if (id) savedId.current = id;
    });
    return () => {
      subscription?.remove?.();
    };
  }, [isAuthenticated, isLoading]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || !savedId.current) return;
    const eventId = savedId.current;
    // A saved link is for this sign-in only: opened now if the navigator is ready, otherwise
    // dropped, never kept for a later sign-in by someone else.
    savedId.current = null;
    if (navigationRef?.isReady?.()) navigationRef.navigate('EventDetail', { eventId });
  }, [isAuthenticated, isLoading, navigationRef]);
}
