/**
 * 084 T003 -- the screen registry: which New screens this app has.
 *
 * A static registry. Six stub files under `screens/` each `export default null;` until their
 * own feature fills them with `{ Screen, Preview, routes? }`. Nothing here registers on import,
 * so a screen feature touches only its stub and its own folder (SC-003).
 *
 * Import cycle (research R2): a New screen imports the frame and may import its Classic screen,
 * and `useScreenStyle` imports this registry, which imports the stubs. So the stub bindings are
 * read INSIDE functions, never at module top level, and nothing under `frame/` may import this
 * file, a stub or `withScreenStyle.js`.
 */

import home from './screens/home';
import journal from './screens/journal';
import family from './screens/family';
import friends from './screens/friends';
import timeline from './screens/timeline';
import events from './screens/events';

export const SCREEN_IDS = Object.freeze(['home', 'journal', 'family', 'friends', 'timeline', 'events']);

export const SCREEN_LABELS = Object.freeze({
  home: 'Home',
  journal: 'Journal',
  family: 'Family',
  friends: 'Friends',
  timeline: 'Timeline',
  events: 'Events',
});

/**
 * Every root, tab and built-in stack route name. A New screen's own page may not use one: it
 * would capture navigation inside that tab. The test reads AppNavigator.js and FamilyStack.js
 * and fails when a name is missing here. `HomeMain` and `FriendsHome` are the first routes of
 * the Home and Friends stacks (T014).
 */
export const RESERVED_ROUTE_NAMES = Object.freeze([
  // tabs
  'Home', 'Journal', 'Family', 'Friends', 'Places', 'Timeline',
  // root stack
  'MainTabs', 'Profile', 'Settings', 'Requests', 'BlockedPeople', 'DeleteAccount', 'ChangePassword',
  'Help', 'SecondStepSetup', 'SecondStepManage', 'SpareCodes', 'DownloadMemories', 'People',
  'FacePerson', 'Groups', 'GroupEdit', 'GroupPicture', 'Import', 'ChoosePhotos', 'JournalLook',
  'ScreenStyles', 'SharePhotos', 'UndatedPhotos', 'InterviewMode', 'PersonJournal', 'FamilyOffer',
  'FamilySummary', 'PersonProfile', 'MyPrivacy', 'Events', 'EventDetail', 'EventForm', 'EventGuests',
  'EventMemories', 'AddEventMemory', 'StoryBacklog', 'PlaceMemory', 'Capture', 'AccountDeletionDone',
  'Login',
  // Family stack
  'FamilyHome', 'FamilyOf', 'AddRelative', 'JoinedIntoOne', 'SuggestCorrection',
  // Home and Friends stacks (084)
  'HomeMain', 'FriendsHome',
]);

/** Each stub's entry, read on each call (see R2). */
function stubFor(id) {
  switch (id) {
    case 'home': return home;
    case 'journal': return journal;
    case 'family': return family;
    case 'friends': return friends;
    case 'timeline': return timeline;
    case 'events': return events;
    default: return null;
  }
}

// Test registrations win over the stubs: id -> entry (an entry, or null for "none").
const overrides = new Map();

/** `{ Screen, Preview, routes? }` for this screen, or null when this app has no New version. */
export function getNewScreen(id) {
  if (overrides.has(id)) return overrides.get(id) ?? null;
  return stubFor(id) ?? null;
}

/** The routes an entry declares, unchecked; [] when none. */
function rawRoutes(id) {
  const routes = getNewScreen(id)?.routes;
  return Array.isArray(routes) ? routes : [];
}

/**
 * The extra pages a New screen opens inside its tab (home, family, friends); [] when none.
 *
 * A test registration was checked when it was made. A real stub's routes are checked here, on
 * every read, and a bad one THROWS (reserved, repeated, or clashing with another screen): a stub
 * is static code, so the throw fails that feature's own tests and every navigator test before it
 * can ship, where a silent drop would only surface as a page that never opens.
 */
export function getStackRoutes(id) {
  const routes = rawRoutes(id);
  if (routes.length > 0 && !overrides.has(id)) checkRoutes(id, routes);
  return routes;
}

/** Whether any screen has a New version. */
export function hasAnyNewScreen() {
  return SCREEN_IDS.some((id) => getNewScreen(id) != null);
}

function checkRoutes(id, routes) {
  const seen = new Set();
  routes.forEach(({ name, component }) => {
    if (RESERVED_ROUTE_NAMES.includes(name)) {
      throw new Error(`Route name "${name}" is reserved and cannot be used by the ${id} screen.`);
    }
    if (seen.has(name)) throw new Error(`Route name "${name}" is used twice by the ${id} screen.`);
    seen.add(name);
    SCREEN_IDS.forEach((other) => {
      if (other === id) return;
      const clash = rawRoutes(other).find((r) => r.name === name);
      if (!clash) return;
      // Family and Friends may share one name, but only for the same component.
      const mayShare = ['family', 'friends'].includes(id) && ['family', 'friends'].includes(other)
        && clash.component === component;
      if (!mayShare) throw new Error(`Route name "${name}" is already used by the ${other} screen.`);
    });
  });
}

/**
 * Register a New screen for a test (before rendering). Returns an undo function that puts back
 * what was there. Throws on a reserved or clashing route name, as a real feature's test would.
 */
export function registerNewScreenForTests(id, entry) {
  if (entry?.routes) checkRoutes(id, entry.routes);
  const had = overrides.has(id);
  const before = overrides.get(id);
  overrides.set(id, entry ?? null);
  return () => {
    if (had) overrides.set(id, before);
    else overrides.delete(id);
  };
}

/**
 * Register "no New version" for every screen, whatever the stubs hold, for a test that proves
 * the nothing-registered behaviour. Returns an undo function. Without it such a test would rely
 * on the stubs being null, and each screen feature filling its stub would have to edit it (SC-003).
 */
export function resetNewScreensForTests() {
  const undos = SCREEN_IDS.map((id) => registerNewScreenForTests(id, null));
  return () => { undos.reverse().forEach((undo) => undo()); };
}
