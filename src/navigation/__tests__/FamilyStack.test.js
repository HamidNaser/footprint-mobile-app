/**
 * 038 T008 -- the Family tab becomes a stack, and the chosen tab (List / Me / Members) moves out
 * of `FamilyScreen`'s local state into `FamilyViewContext` (research R1, R2; FR-012, FR-027).
 *
 * Two questions, and they pull in opposite directions, so both are asked here:
 *
 * - **Nothing changed.** `FamilyHome` is today's Family screen, rendering exactly what the bare
 *   screen rendered before this task -- checked by mounting both from the same stood-in hooks and
 *   comparing every line of text they draw, rather than by spot-checking a few of them.
 * - **The rails exist.** `FamilyOf` is registered on the same stack, `push` / `goBack` /
 *   `popToTop` do what T012-T016 will drive them with, and the chosen tab survives all three.
 *
 * Since T013 `FamilyOf` is no longer a placeholder that happened to draw the viewer's own family:
 * it draws the family handed over to it, so the tab assertions here hand one over (the Nassers)
 * and ask which tab *that* screen is on. What the two tests are about -- the tab is kept across a
 * push and a pop -- is unchanged; what they can no longer be satisfied by is a pushed screen
 * quietly showing the wrong family.
 *
 * The real `@react-navigation/native-stack` is mounted (as `AppNavigator.capture.test.js` does):
 * the point of R1 is what a *real* stack gives for free, so a stood-in navigator would prove
 * nothing. `FamilyScreen`'s own data hooks are stood in -- the real ones reach the network,
 * AsyncStorage and the favourites store, none of which is a fact about navigation.
 *
 * Both screens of a native stack stay mounted once pushed, so every assertion about what is on
 * screen is scoped to one screen instance (found by its route name), never to the whole tree.
 */
jest.setTimeout(30000);

/**
 * The safe-area stand-in keeps the real module's other exports (`...actual`), unlike the
 * screen-level tests' mock. `@react-navigation/elements` reads `SafeAreaInsetsContext` directly,
 * and a mock that returns only the three names a screen uses hands it `undefined` -- which fails
 * inside `useContext` as "Cannot read properties of undefined (reading '$$typeof')", a long way
 * from anything this file is about.
 */
// 088 T024: the six screen stubs stay empty here, so a screen feature filling one never edits this test.
jest.mock('../../screenStyles/screens/home', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/journal', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/family', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/friends', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/timeline', () => ({ __esModule: true, default: null }));
jest.mock('../../screenStyles/screens/events', () => ({ __esModule: true, default: null }));

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    ...actual,
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

// Factories rather than automocks: automocking loads the real modules, which reach AsyncStorage.
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
// Stars reach the network and the favourites store; nothing here is about them.
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
/**
 * `FamilyOf` is a real screen since 038 T013, so it reaches for a family: the one T012 handed
 * over, else the server. Both requests are stood in -- a real one would leave the machine.
 */
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(),
  getFamilyOf: jest.fn(),
  getEveryone: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TouchableOpacity, BackHandler } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';

import FamilyStack from '../FamilyStack';
import FamilyScreen from '../../screens/FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyOf, getFamilyAccess, getEveryone } from '../../services/FamilyService';
import { putFamilyOfData } from '../../screens/familyOfHandoff';
import { openHouseholds } from '../../screens/__tests__/fixtures/openHouseholds';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// The family. Each view gets a name that appears in no other view, so "which tab is showing"
// is one unambiguous question: the Me tab (worded "Branch" since 078 T039) draws a household card
// per head labelled "<First>'s Family" (078 FR-003), the List tab draws a card per household with
// the full name, and the Members tab draws one row per person -- so only the Branch tab says
// "Sami's Family", only the List tab says "Karim Haddad", and only the Members tab says
// "Dana Haddad".
// ---------------------------------------------------------------------------

const owner = {
  id: 'owner', name: 'Sami Haddad', birthYear: null, avatar: null, linkedUserId: 'u-owner',
  isMe: true, spouse: null, children: [], linksDown: true,
};
const father = {
  id: 'father', name: 'Karim Haddad', birthYear: 1968, avatar: null, linkedUserId: 'u-father',
  spouse: null, children: [], linksDown: false,
};

const EVERYONE_DANA = {
  key: 'p-dana', name: 'Dana Haddad', avatar: null, relationship: null, notSet: false, group: 'other',
  note: 'in your tree, no account', count: null, canSetRelationship: false, userId: null, boxId: 'p-dana', linkId: null,
};

const hookValue = () => ({
  branchData: { branches: [owner, father] },
  listData: { families: [{ id: 'f-father', name: 'Karim Haddad', avatar: null, spouse: null, children: [] }] },
  peopleData: { people: [{ id: 'p-dana', name: 'Dana Haddad', avatar: null, linkedUserId: null, birthYear: 2001 }] },
  isLoading: false,
  isLive: true,
  error: null,
  refresh: jest.fn(),
});

/**
 * Somebody else's family, for the `FamilyOf` screen to draw (038 T013) -- the Nassers, named
 * apart from the Haddads so "which family, on which screen, on which tab" stays one question.
 * Each view again gets a name no other view draws: only Me says "Salma", only List says
 * "Karim Nasser", only Members says "Rana Nasser".
 */
const OF_PARAMS = { userId: 'u-salma', firstName: 'Salma' };
const ofTree = () => ({
  status: 'ok',
  ownerUserId: 'u-salma',
  ownerName: 'Salma Nasser',
  sharedAs: 'CloseFamily',
  members: [],
  branch: { branches: [{ id: 'n-salma', name: 'Salma Nasser', birthYear: 1962, avatar: null, linkedUserId: 'u-salma', spouse: null, children: [], linksDown: false }] },
  list: { families: [{ id: 'n-karim', name: 'Karim Nasser', avatar: null, linkedUserId: 'u-karim', spouse: null, children: [] }] },
  people: { people: [{ id: 'n-rana', name: 'Rana Nasser', avatar: null, linkedUserId: null, birthYear: 2015 }] },
});

/** The markers for each tab, per family: `viewShown`'s question is always "which tab". */
const HADDAD_MARKS = { me: "Sami's Family", list: 'Karim Haddad', members: 'Dana Haddad' };
const NASSER_MARKS = { me: "Salma's Family", list: 'Karim Nasser', members: 'Rana Nasser' };

/**
 * A third family, pushed on top of the Nassers (038 T015), for the two-hop backLabel tests --
 * named apart from both the Haddads and the Nassers so "which family, on which tab" stays one
 * question even three deep. Only Me says "Yusuf", only List says "Omar Rahman", only Members
 * says "Lina Rahman".
 */
const OF_PARAMS_2 = { userId: 'u-yusuf', firstName: 'Yusuf' };
const ofTree2 = () => ({
  status: 'ok',
  ownerUserId: 'u-yusuf',
  ownerName: 'Yusuf Rahman',
  sharedAs: 'OnlyMe',
  members: [],
  branch: { branches: [{ id: 'y-yusuf', name: 'Yusuf Rahman', birthYear: 1970, avatar: null, linkedUserId: 'u-yusuf', spouse: null, children: [], linksDown: false }] },
  list: { families: [{ id: 'y-omar', name: 'Omar Rahman', avatar: null, linkedUserId: 'u-omar', spouse: null, children: [] }] },
  people: { people: [{ id: 'y-lina', name: 'Lina Rahman', avatar: null, linkedUserId: null, birthYear: 2010 }] },
});
const YUSUF_MARKS = { me: "Yusuf's Family", list: 'Omar Rahman', members: 'Lina Rahman' };

beforeEach(() => {
  jest.clearAllMocks();
  useFamilyTree.mockReturnValue(hookValue());
  // A push with nothing handed over (the navigation-only tests below) must not reach the
  // network; it fails closed, which those tests do not look at.
  getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
  // 065: your own family's Everyone tab is the merged list; here, just Dana from the tree.
  getEveryone.mockResolvedValue([EVERYONE_DANA]);
  // The ⋮ sheet tests below (038 T016) open the sheet for an account holder, which asks this --
  // resolved the same way FamilyScreen.menu.test.js's "menu-mother" prototype does.
  getFamilyAccess.mockResolvedValue({
    status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null,
  });
  useAuth.mockReturnValue({
    user: { id: 'u-owner', firstName: 'Sami', lastName: 'Haddad', avatarUrl: null },
    accessToken: null,
  });
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mountStack = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <NavigationContainer>
        <FamilyStack />
      </NavigationContainer>,
    );
  });
  return tree;
};

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

/** Every Text's content inside one screen, in tree order. */
const textsIn = (instance) => instance.findAllByType(Text).map(textOf);

/** One screen of the stack, by route name -- both stay mounted once pushed. */
const screenAt = (tree, routeName) => {
  const hits = tree.root.findAll(
    (n) => n.type === FamilyScreen && n.props.route?.name === routeName,
  );
  expect(hits.length).toBeGreaterThan(0);
  return hits[hits.length - 1];
};

/**
 * One `FamilyOf` screen instance by the `userId` its own route carries (038 T015 fix) --
 * `screenAt` above always picks the TOPMOST mounted `FamilyOf` (`hits[hits.length - 1]`), which is
 * exactly wrong for telling apart "this screen's own stack position" from "the navigator's current
 * top index": every `FamilyOf` screen stays mounted once pushed (T008), so a BURIED screen (one
 * pushed on top of it) needs its own selector to be inspected at all.
 */
const screenForUserId = (tree, userId) => {
  const hits = tree.root.findAll(
    (n) => n.type === FamilyScreen
      && n.props.route?.name === 'FamilyOf'
      && n.props.route?.params?.userId === userId,
  );
  expect(hits.length).toBeGreaterThan(0);
  return hits[hits.length - 1];
};

const navOf = (tree, routeName) => screenAt(tree, routeName).props.navigation;

/** The routes the stack is holding, oldest first. */
const historyOf = (tree, routeName = 'FamilyHome') =>
  navOf(tree, routeName).getState().routes.map((r) => r.name);

/**
 * Which of the three tabs a screen is showing, from text only one of them draws. `marks` says
 * whose family that screen is drawing -- the viewer's own by default, the Nassers' at `FamilyOf`.
 */
const viewShown = (instance, marks = HADDAD_MARKS) => {
  const texts = textsIn(instance);
  const shown = [
    texts.includes(marks.me) && 'me',
    texts.includes(marks.list) && 'list',
    texts.includes(marks.members) && 'members',
  ].filter(Boolean);
  // Exactly one: "both at once" and "neither" are both failures, and a bare `toContain`
  // would miss them.
  expect(shown).toHaveLength(1);
  return shown[0];
};

/** Taps the tab named `label` on one screen of the stack. */
const chooseTab = (instance, label) => {
  let node = instance.findAll((n) => n.type === Text && textOf(n) === label)[0];
  expect(node).toBeTruthy();
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  expect(node).toBeTruthy();
  act(() => { node.props.onPress(); });
};

/** The ViewingBar's Back label on one screen of the stack (038 T015). */
const backLabelTextOf = (instance) => {
  const node = instance.findAll((n) => n.props?.testID === 'viewing-bar-back-label')[0];
  expect(node).toBeTruthy();
  return textOf(node);
};

/**
 * Presses the Android hardware back button -- through the exact mechanism a real device drives
 * it, not a direct `goBack()` call (038 T016, FR-010).
 *
 * `@react-navigation/native`'s `NavigationContainer` unconditionally calls `useBackButton` on
 * every mount (see `NavigationContainer.tsx`), which registers a `hardwareBackPress` listener
 * with RN's `BackHandler` whose body IS the mechanism (`useBackButton.native.tsx`):
 * `navigation.canGoBack() ? navigation.goBack() && true : false`. `spy` is a
 * `jest.spyOn(BackHandler, 'addEventListener')` installed before `mountStack()`, so its
 * `mock.calls` hold that exact registration -- calling the captured handler here runs the real
 * production code a hardware press would run, including the `canGoBack()` gate that decides
 * whether the press is handled at all, which a bare `navOf(tree, ...).goBack()` call from a test
 * never exercises (it skips straight past the gate, so a broken gate would still appear to pass).
 *
 * What this cannot do: drive RN's own native event dispatch. This project's jest config
 * (`@react-native/jest-preset`'s `haste.defaultPlatform: 'ios'`, confirmed by reading
 * `BackHandler.ios.js`) resolves `BackHandler` to the iOS stub, whose `addEventListener` returns
 * a no-op `{ remove }` and never stores the handler -- so there is no event-dispatch path to
 * drive from the test side at all, on any platform this suite runs under (`BackHandler.ios.js`
 * is correct for a real iPhone too: there is no hardware back button to detect there). The
 * listener itself -- the one piece of real, production navigation logic in the loop -- is what
 * these tests pin.
 */
const pressHardwareBack = (spy) => {
  const call = spy.mock.calls.find(([eventName]) => eventName === 'hardwareBackPress');
  expect(call).toBeTruthy();
  const handler = call[1];
  let handled;
  act(() => { handled = handler(); });
  return handled;
};

// ---------------------------------------------------------------------------

describe('FamilyHome is today\'s Family screen, unchanged (FR-027)', () => {
  it('draws exactly what the bare FamilyScreen draws, line for line', async () => {
    const tree = await mountStack();

    let bare;
    await act(async () => {
      bare = renderer.create(<FamilyScreen navigation={{ navigate: jest.fn() }} />);
    });

    expect(textsIn(screenAt(tree, 'FamilyHome'))).toEqual(textsIn(bare.root));
  });

  it('shows the three tabs, with Me (worded "Branch", 078 T039) chosen, and the Me tab\'s cards', async () => {
    const tree = await mountStack();
    const home = screenAt(tree, 'FamilyHome');

    const texts = textsIn(home);
    expect(texts).toContain('List');
    expect(texts).toContain('Branch');
    expect(texts).not.toContain('Me');
    expect(texts).toContain('Everyone');
    // Default `me`, as today (R2).
    expect(viewShown(home)).toBe('me');
    // 078 FR-004: households after the first start closed, so open Karim's before reading it;
    // his row carries his short name on one line (078 T035).
    expect(texts).toContain("Karim's Family");
    await openHouseholds(tree);
    const opened = textsIn(screenAt(tree, 'FamilyHome'));
    expect(opened).toContain('Karim Haddad');
    expect(opened).toContain('Born 1968');
  });

  it('starts at FamilyHome with nothing to go back to', async () => {
    const tree = await mountStack();
    const state = navOf(tree, 'FamilyHome').getState();

    expect(state.routeNames).toEqual(['FamilyHome', 'FamilyOf', 'AddRelative', 'JoinedIntoOne', 'SuggestCorrection']);
    expect(state.routes.map((r) => r.name)).toEqual(['FamilyHome']);
    expect(state.index).toBe(0);
    // Nothing to pop, so the phone's Back does here exactly what it did before this task.
    expect(navOf(tree, 'FamilyHome').canGoBack()).toBe(false);
  });

  it('hides the stack\'s own headers, so the screen keeps drawing its own', async () => {
    const tree = await mountStack();

    // Read from the navigator's configuration, not from what is on screen: the native stack's
    // header is drawn by `react-native-screens`, which renders nothing under the test renderer,
    // so "no route name is visible" would pass just as happily with headers switched on.
    const navigators = tree.root.findAll(
      (n) => typeof n.type === 'function' && n.props.screenOptions !== undefined,
    );
    expect(navigators).toHaveLength(1);
    expect(navigators[0].props.screenOptions).toEqual({ headerShown: false });
  });
});

describe('the rails T012-T016 will drive: push, goBack, popToTop', () => {
  it('pushes FamilyOf with its params, and goBack returns to FamilyHome', async () => {
    const tree = await mountStack();

    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', { userId: 'u-salma', firstName: 'Salma' });
    });

    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf']);
    expect(screenAt(tree, 'FamilyOf').props.route.params)
      .toEqual({ userId: 'u-salma', firstName: 'Salma' });
    expect(navOf(tree, 'FamilyOf').canGoBack()).toBe(true);

    await act(async () => { navOf(tree, 'FamilyOf').goBack(); });

    expect(historyOf(tree)).toEqual(['FamilyHome']);
    expect(navOf(tree, 'FamilyHome').canGoBack()).toBe(false);
  });

  it('retraces two hops one at a time, and popToTop gets home from depth three in one step', async () => {
    const tree = await mountStack();

    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', { userId: 'u-salma', firstName: 'Salma' });
    });
    await act(async () => {
      navOf(tree, 'FamilyOf').push('FamilyOf', { userId: 'u-ibrahim', firstName: 'Ibrahim' });
    });

    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf', 'FamilyOf']);
    expect(screenAt(tree, 'FamilyOf').props.route.params.firstName).toBe('Ibrahim');

    await act(async () => { navOf(tree, 'FamilyOf').goBack(); });
    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf']);
    expect(screenAt(tree, 'FamilyOf').props.route.params.firstName).toBe('Salma');

    await act(async () => {
      navOf(tree, 'FamilyOf').push('FamilyOf', { userId: 'u-ibrahim', firstName: 'Ibrahim' });
    });
    expect(historyOf(tree, 'FamilyOf')).toHaveLength(3);

    await act(async () => { navOf(tree, 'FamilyOf').popToTop(); });
    expect(historyOf(tree)).toEqual(['FamilyHome']);
  });
});

describe('the chosen tab is shared across the stack (FR-012)', () => {
  it('keeps the chosen tab when a family is pushed, and when it is popped', async () => {
    const tree = await mountStack();

    chooseTab(screenAt(tree, 'FamilyHome'), 'List');
    expect(viewShown(screenAt(tree, 'FamilyHome'))).toBe('list');

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    // Somebody else's family now, and still on the tab the viewer chose (FR-012, T013).
    expect(viewShown(screenAt(tree, 'FamilyOf'), NASSER_MARKS)).toBe('list');

    await act(async () => { navOf(tree, 'FamilyOf').goBack(); });
    expect(viewShown(screenAt(tree, 'FamilyHome'))).toBe('list');
  });

  it('carries a tab chosen on a pushed family back home again', async () => {
    const tree = await mountStack();

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    chooseTab(screenAt(tree, 'FamilyOf'), 'Everyone');

    expect(viewShown(screenAt(tree, 'FamilyOf'), NASSER_MARKS)).toBe('members');
    // The screen underneath is still mounted, and already shows the same tab (its list loads first, 065).
    await act(async () => {});
    expect(viewShown(screenAt(tree, 'FamilyHome'))).toBe('members');

    await act(async () => { navOf(tree, 'FamilyOf').popToTop(); });
    expect(viewShown(screenAt(tree, 'FamilyHome'))).toBe('members');
  });
});

describe('the bar\'s Back label names the previous family, two or more hops deep (038 T015, FR-010, FR-011, FR-012)', () => {
  it('reads plain "← Back" one hop deep (unchanged)', async () => {
    const tree = await mountStack();

    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });

    expect(backLabelTextOf(screenAt(tree, 'FamilyOf'))).toBe('← Back');
  });

  it('names Salma two hops deep, retraces each goBack exactly, and keeps the chosen tab throughout', async () => {
    const tree = await mountStack();
    chooseTab(screenAt(tree, 'FamilyHome'), 'Everyone');

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    expect(viewShown(screenAt(tree, 'FamilyOf'), NASSER_MARKS)).toBe('members');
    expect(backLabelTextOf(screenAt(tree, 'FamilyOf'))).toBe('← Back');

    putFamilyOfData(OF_PARAMS_2.userId, ofTree2());
    await act(async () => {
      navOf(tree, 'FamilyOf').push('FamilyOf', OF_PARAMS_2);
    });
    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf', 'FamilyOf']);
    // Two hops deep: Back is no longer plain -- it names the family one step back lands on.
    expect(backLabelTextOf(screenAt(tree, 'FamilyOf'))).toBe("← Back to Salma's family");
    expect(viewShown(screenAt(tree, 'FamilyOf'), YUSUF_MARKS)).toBe('members');

    // goBack #1: retraces exactly one family, to Salma's -- plain "← Back" again, one hop in.
    await act(async () => { navOf(tree, 'FamilyOf').goBack(); });
    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf']);
    expect(screenAt(tree, 'FamilyOf').props.route.params.firstName).toBe('Salma');
    expect(backLabelTextOf(screenAt(tree, 'FamilyOf'))).toBe('← Back');
    expect(viewShown(screenAt(tree, 'FamilyOf'), NASSER_MARKS)).toBe('members');

    // goBack #2: retraces the last family, landing exactly back at FamilyHome.
    await act(async () => { navOf(tree, 'FamilyOf').goBack(); });
    expect(historyOf(tree)).toEqual(['FamilyHome']);
    expect(viewShown(screenAt(tree, 'FamilyHome'))).toBe('members');
  });

  /**
   * Distinguishes "this screen's own position in the stack" from "the navigator's current top
   * index" (038 T015 review fix) -- the two formulas agree for whichever screen is currently on
   * top (trivially: the active route's own position IS the top index), so every assertion above,
   * which only ever reads the active/topmost `FamilyOf` via `screenAt`, would pass unchanged even
   * if the lookup regressed to using the top index everywhere. They diverge only for a BURIED
   * screen -- one still mounted (native stack, T008) after another was pushed on top of it.
   *
   * A regressed, top-index lookup would make the buried Salma screen read `routes[topIndex - 1]`
   * -- i.e. Salma's own route one before Yusuf's -- which is Salma's own entry, so it would
   * wrongly point at itself: "← Back to Salma's family". The correct, own-position lookup reads
   * `routes[ownIndex - 1]` where `ownIndex` is 1 (Salma's own slot), landing on `FamilyHome`, so
   * it must still read plain "← Back".
   *
   * A blurred screen's render is otherwise frozen (it does not re-render just because a sibling
   * was pushed on top of it) -- `chooseTab` here switches the tab from the ACTIVE screen, which
   * flows through `FamilyViewContext` (shared above the whole stack, T008 R2) and so re-renders
   * every mounted screen, including the buried one, giving its `backLabel` computation a fresh
   * chance to run with the (possibly regressed) formula.
   */
  it('a BURIED FamilyOf screen reads its own position, not the top of the stack, after something is pushed on top of it', async () => {
    const tree = await mountStack();

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    expect(backLabelTextOf(screenForUserId(tree, OF_PARAMS.userId))).toBe('← Back');

    putFamilyOfData(OF_PARAMS_2.userId, ofTree2());
    await act(async () => {
      navOf(tree, 'FamilyOf').push('FamilyOf', OF_PARAMS_2);
    });
    // The now-active Yusuf screen is unaffected by this test's point -- covered above already.
    expect(backLabelTextOf(screenForUserId(tree, OF_PARAMS_2.userId))).toBe("← Back to Salma's family");

    // Force the buried Salma screen to re-render (see header comment): a tab switch from the
    // currently active screen, propagated to it via the shared FamilyViewContext.
    await act(async () => { chooseTab(screenAt(tree, 'FamilyOf'), 'List'); });

    expect(backLabelTextOf(screenForUserId(tree, OF_PARAMS.userId))).toBe('← Back');
  });

  it('popToTop from three deep returns home in one step, keeping the chosen tab', async () => {
    const tree = await mountStack();
    chooseTab(screenAt(tree, 'FamilyHome'), 'List');

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    putFamilyOfData(OF_PARAMS_2.userId, ofTree2());
    await act(async () => {
      navOf(tree, 'FamilyOf').push('FamilyOf', OF_PARAMS_2);
    });
    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf', 'FamilyOf']);
    expect(viewShown(screenAt(tree, 'FamilyOf'), YUSUF_MARKS)).toBe('list');

    await act(async () => { navOf(tree, 'FamilyOf').popToTop(); });

    expect(historyOf(tree)).toEqual(['FamilyHome']);
    expect(viewShown(screenAt(tree, 'FamilyHome'))).toBe('list');
  });
});

describe('FamilyScreen on its own, outside the stack', () => {
  /**
   * The screen is still usable with no provider over it -- it keeps the tab itself, exactly as
   * it did before this task. That is not a detail of the tests: it is what keeps every existing
   * `FamilyScreen.*.test.js` mounting the screen bare, and it means the screen can never crash
   * for want of a provider.
   */
  it('keeps its own chosen tab when no FamilyViewProvider is over it', async () => {
    let bare;
    await act(async () => {
      bare = renderer.create(<FamilyScreen navigation={{ navigate: jest.fn() }} />);
    });

    expect(viewShown(bare.root)).toBe('me');
    chooseTab(bare.root, 'List');
    expect(viewShown(bare.root)).toBe('list');
    chooseTab(bare.root, 'Everyone');
    await act(async () => {}); // 065: Everyone loads its list
    expect(viewShown(bare.root)).toBe('members');
  });
});

describe('the Android hardware back button steps exactly one family, same as ← Back (038 T016, FR-010)', () => {
  it('pops exactly one FamilyOf, landing where ← Back would', async () => {
    const addEventListenerSpy = jest.spyOn(BackHandler, 'addEventListener');
    const tree = await mountStack();

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    putFamilyOfData(OF_PARAMS_2.userId, ofTree2());
    await act(async () => {
      navOf(tree, 'FamilyOf').push('FamilyOf', OF_PARAMS_2);
    });
    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf', 'FamilyOf']);

    const handled = pressHardwareBack(addEventListenerSpy);

    expect(handled).toBe(true);
    expect(historyOf(tree, 'FamilyOf')).toEqual(['FamilyHome', 'FamilyOf']);
    expect(screenAt(tree, 'FamilyOf').props.route.params.firstName).toBe('Salma');
  });

  it('at FamilyHome, behaves exactly as today: nothing to pop, so the press is reported unhandled', async () => {
    const addEventListenerSpy = jest.spyOn(BackHandler, 'addEventListener');
    const tree = await mountStack();
    expect(navOf(tree, 'FamilyHome').canGoBack()).toBe(false);

    const handled = pressHardwareBack(addEventListenerSpy);

    // Unhandled is exactly today's behaviour: nothing in this stack changes, and on a real
    // device the press falls through to whatever sits above this nested stack (the tab/root
    // navigators) -- same as it did before this stack existed.
    expect(handled).toBe(false);
    expect(historyOf(tree)).toEqual(['FamilyHome']);
  });
});

describe('the ⋮ on the person heading the family on screen: View profile, never Show family (038 T016, US4-4)', () => {
  /**
   * This is `personMenuRules.js`'s `menuFor` `isCentre` rule (T006), fed the tree OWNER rather
   * than the signed-in viewer once `FamilyOf` is real (T013) -- see `FamilyScreen.js`'s
   * `menuRows`. Nothing here reimplements that rule; this only confirms it still holds once
   * wired through the real stack and the real screen's `onMenuPress`.
   */
  it('offers View profile but no Show-family row for the tree owner, viewing somebody else\'s family', async () => {
    const tree = await mountStack();

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });

    const ofScreen = screenAt(tree, 'FamilyOf');
    // Default tab (Me, worded "Branch"): the head card is Salma herself -- the Nassers' tree owner.
    expect(viewShown(ofScreen, NASSER_MARKS)).toBe('me');

    const menuButton = ofScreen.findAll(
      (n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button',
    )[0];
    expect(menuButton).toBeTruthy();
    await act(async () => {
      menuButton.props.onPress();
      await Promise.resolve();
    });

    const sheetName = tree.root.findAll((n) => n.props?.testID === 'person-sheet-name')[0];
    expect(textOf(sheetName)).toBe('Salma Nasser');

    const rowKinds = tree.root
      .findAll((n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('person-sheet-row-'))
      .map((n) => n.props.testID.replace('person-sheet-row-', ''));
    expect(rowKinds).toContain('viewProfile');
    expect(rowKinds).not.toContain('showFamily');
  });

  it('offers Show-family for somebody else in that same tree, by contrast', async () => {
    const tree = await mountStack();

    putFamilyOfData(OF_PARAMS.userId, ofTree());
    await act(async () => {
      navOf(tree, 'FamilyHome').push('FamilyOf', OF_PARAMS);
    });
    chooseTab(screenAt(tree, 'FamilyOf'), 'List'); // Karim Nasser's card -- not the tree owner.

    const menuButton = screenAt(tree, 'FamilyOf').findAll(
      (n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button',
    )[0];
    expect(menuButton).toBeTruthy();
    await act(async () => {
      menuButton.props.onPress();
      await Promise.resolve();
    });

    const rowKinds = tree.root
      .findAll((n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('person-sheet-row-'))
      .map((n) => n.props.testID.replace('person-sheet-row-', ''));
    expect(rowKinds).toContain('showFamily');
  });
});

/**
 * Closes a debt T013 left open (038 T016, FR-015): Task 13's reviewer verified both facts below
 * by READING `AppNavigator.js` -- `FamilyStack` (and the `FamilyViewProvider` inside it) mounts
 * only inside the `isAuthenticated` branch, with nothing persisting above it -- but tasks.md's
 * own phase split deferred the committed test to this task. Neither fact is visible from
 * `mountStack()` above: it renders `FamilyStack` directly under its own bare
 * `NavigationContainer`, with no `isAuthenticated` branch and no second tab to switch to. These
 * two tests mount the real `AppNavigator` instead, flipping the SAME `isAuthenticated` flag
 * `AuthContext.logout` flips, and switching the SAME bottom tab a person's thumb would.
 *
 * Follows `AppNavigator.familyRoutes.test.js`/`AppNavigator.capture.test.js`'s own
 * `jest.doMock` + `jest.resetModules()` + `require` pattern, for the reason those files give:
 * `resetModules` clears React itself out of the module cache, so every module used after one --
 * React, the test renderer, `react-native`, react-navigation -- must be re-required fresh in the
 * same `beforeEach`, or two live copies of React disagree about hooks and context. Every OTHER
 * screen `AppNavigator` imports reaches SQLite, location, media or sync at module scope and is
 * stood in; `FamilyScreen` is deliberately NOT stood in -- it is the real screen, driven by this
 * file's own stand-in data hooks (already registered by the file-level `jest.mock` calls above,
 * which `resetModules` does not un-register -- only fresh instances need their return values set
 * again here), so what moves (or does not) through a sign-out and a tab switch is the real
 * stack's own state.
 *
 * Text-content assertions below use a freshly-`require`d `react-native`'s `Text`/
 * `TouchableOpacity`, never the file's top-level static imports: `n.type === Text` matches by
 * object identity, and the top-level `Text` was resolved before `resetModules()` ever ran, so it
 * is a different object from the one the freshly-required `FamilyScreen` renders with -- a stale
 * reference here would silently find nothing, not fail loudly.
 */
describe('sign-out resets the Family stack; leaving and returning to the Family tab keeps it (038 T016 closes a T013 debt, FR-015)', () => {
  const NON_FAMILY_SCREENS = [
    'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen',
    'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen', 'DeleteAccountScreen',
    'ImportScreen', 'ChoosePhotosScreen', 'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen',
    'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen', 'capture/CaptureScreen',
    'PersonProfileScreen', 'MyPrivacyScreen', 'PlaceMemoryScreen',
  ];

  let AppReact;
  let appCreate;
  let appAct;
  let RN;
  let AppNavigator;

  const localTextOf = (node) =>
    [].concat(node.children).map((c) => (typeof c === 'string' ? c : localTextOf(c))).join('');

  const localViewShown = (instance, marks) => {
    const texts = instance.findAllByType(RN.Text).map(localTextOf);
    const shown = [
      texts.includes(marks.me) && 'me',
      texts.includes(marks.list) && 'list',
      texts.includes(marks.members) && 'members',
    ].filter(Boolean);
    expect(shown).toHaveLength(1);
    return shown[0];
  };

  const localChooseTab = (instance, label) => {
    let node = instance.findAll((n) => n.type === RN.Text && localTextOf(n) === label)[0];
    expect(node).toBeTruthy();
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    expect(node).toBeTruthy();
    appAct(() => { node.props.onPress(); });
  };

  beforeEach(() => {
    jest.resetModules();
    AppReact = require('react');
    ({ create: appCreate, act: appAct } = require('react-test-renderer'));
    RN = require('react-native');

    NON_FAMILY_SCREENS.forEach((name) => {
      jest.doMock(`../../screens/${name}`, () => {
        const ReactLib = require('react');
        const { Text: StubText } = require('react-native');
        const Stub = () => ReactLib.createElement(StubText, null, name);
        Stub.displayName = name;
        return { __esModule: true, default: Stub };
      });
    });

    // The file-level `jest.mock` calls for these paths (top of file) are still registered after
    // `resetModules` -- only the instances need fresh configuration.
    require('../../hooks/useFamilyTree').useFamilyTree.mockReturnValue(hookValue());
    require('../../hooks/useConnectionStars'); // registered already; nothing to configure.
    require('../../services/FamilyService').getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
    require('../../services/FamilyService').getEveryone.mockResolvedValue([EVERYONE_DANA]);
    require('../../services/FamilyService').getFamilyAccess.mockResolvedValue({
      status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null,
    });
    require('../../context/AuthContext').useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 'u-owner', firstName: 'Sami', lastName: 'Haddad', avatarUrl: null },
      accessToken: null,
    });

    AppNavigator = require('../AppNavigator').default;
  });

  afterEach(() => jest.restoreAllMocks());

  it('clears the families stepped through when the viewer signs out, and starts fresh on sign-in (FR-015)', async () => {
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    const RealFamilyScreen = require('../../screens/FamilyScreen').default;
    const { putFamilyOfData: put } = require('../../screens/familyOfHandoff');
    const { useAuth: useAuthFresh } = require('../../context/AuthContext');

    let tree;
    await appAct(async () => { tree = appCreate(AppReact.createElement(AppNavigator)); });
    await appAct(async () => {
      tree.root.findByType(BottomTabBar).props.navigation.navigate('Family');
    });

    const familyHome = tree.root.findAllByType(RealFamilyScreen)[0];
    expect(familyHome.props.route.name).toBe('FamilyHome');

    put(OF_PARAMS.userId, ofTree());
    await appAct(async () => {
      familyHome.props.navigation.push('FamilyOf', OF_PARAMS);
    });
    expect(
      tree.root.findAllByType(RealFamilyScreen).some((n) => n.props.route?.name === 'FamilyOf'),
    ).toBe(true);

    // Sign out -- the same flag AuthContext.logout flips.
    useAuthFresh.mockReturnValue({
      isAuthenticated: false, isLoading: false, user: null, accessToken: null,
    });
    await appAct(async () => { tree.update(AppReact.createElement(AppNavigator)); });

    const RealLoginScreen = require('../../screens/LoginScreen').default;
    // The whole authenticated subtree -- FamilyStack, FamilyViewProvider and its history
    // included -- is gone, not merely hidden: nothing of FamilyScreen is in the tree at all.
    expect(tree.root.findAllByType(RealFamilyScreen)).toHaveLength(0);
    expect(tree.root.findAllByType(RealLoginScreen).length).toBeGreaterThan(0);

    // Sign back in: the Family tab, and the stack inside it, mount fresh.
    useAuthFresh.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 'u-owner', firstName: 'Sami', lastName: 'Haddad', avatarUrl: null },
      accessToken: null,
    });
    await appAct(async () => { tree.update(AppReact.createElement(AppNavigator)); });
    await appAct(async () => {
      tree.root.findByType(BottomTabBar).props.navigation.navigate('Family');
    });

    const freshFamilyScreens = tree.root.findAllByType(RealFamilyScreen);
    expect(freshFamilyScreens).toHaveLength(1); // only FamilyHome -- the pushed FamilyOf is gone
    expect(freshFamilyScreens[0].props.route.name).toBe('FamilyHome');
    // The Family stack's OWN state, not `canGoBack()` -- which also asks the tab navigator
    // above it, and this test's own `navigate('Family')` call legitimately leaves THAT
    // navigator with somewhere to go back to (Home, visited first). That is real
    // tab-navigation behaviour and has nothing to do with whether the *Family stack itself*
    // reset -- which is what FR-015 is about, and what `getState()` below checks directly.
    const freshStackState = freshFamilyScreens[0].props.navigation.getState();
    expect(freshStackState.index).toBe(0);
    expect(freshStackState.routes.map((r) => r.name)).toEqual(['FamilyHome']);

    await appAct(async () => { tree.unmount(); });
  });

  it('keeps the stack\'s history and the chosen tab when the viewer leaves the Family tab and comes back (FR-015)', async () => {
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    const RealFamilyScreen = require('../../screens/FamilyScreen').default;
    const { putFamilyOfData: put } = require('../../screens/familyOfHandoff');

    let tree;
    await appAct(async () => { tree = appCreate(AppReact.createElement(AppNavigator)); });
    const { navigation: tabNavigation } = tree.root.findByType(BottomTabBar).props;

    await appAct(async () => { tabNavigation.navigate('Family'); });

    const familyHome = tree.root.findAllByType(RealFamilyScreen)[0];
    put(OF_PARAMS.userId, ofTree());
    await appAct(async () => { familyHome.props.navigation.push('FamilyOf', OF_PARAMS); });

    const ofScreenBefore = tree.root
      .findAllByType(RealFamilyScreen)
      .find((n) => n.props.route?.name === 'FamilyOf');
    expect(ofScreenBefore).toBeTruthy();
    // A tab other than the Me default, so "unchanged by the round trip" is actually checkable.
    localChooseTab(ofScreenBefore, 'List');
    expect(localViewShown(ofScreenBefore, NASSER_MARKS)).toBe('list');

    // Leave the Family tab for another one entirely...
    await appAct(async () => { tabNavigation.navigate('Home'); });

    // ...and come back.
    await appAct(async () => { tabNavigation.navigate('Family'); });

    const familyScreensAfter = tree.root.findAllByType(RealFamilyScreen);
    const homeAfter = familyScreensAfter.find((n) => n.props.route?.name === 'FamilyHome');
    const ofAfter = familyScreensAfter.find((n) => n.props.route?.name === 'FamilyOf');

    expect(ofAfter).toBeTruthy(); // the family stepped through is still on the stack
    expect(ofAfter.props.navigation.getState().routes.map((r) => r.name))
      .toEqual(['FamilyHome', 'FamilyOf']);
    expect(ofAfter.props.route.params).toEqual(OF_PARAMS);
    // The chosen tab survived the round trip too (FR-012), on both screens of the stack.
    expect(localViewShown(ofAfter, NASSER_MARKS)).toBe('list');
    expect(localViewShown(homeAfter, HADDAD_MARKS)).toBe('list');

    await appAct(async () => { tree.unmount(); });
  });
});
