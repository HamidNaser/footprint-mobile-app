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
jest.mock('../../services/FamilyService', () => ({
  getFamilyAccess: jest.fn(),
  getFamilyOf: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';

import FamilyStack from '../FamilyStack';
import FamilyScreen from '../../screens/FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyOf } from '../../services/FamilyService';
import { putFamilyOfData } from '../../screens/familyOfHandoff';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// The family. Each view gets a name that appears in no other view, so "which tab is showing"
// is one unambiguous question: the Me tab draws head cards with the first name on its own line
// ("Sami"), the List tab draws a card per household with the full name, and the Members tab
// draws one row per person -- so only the Me tab says "Sami", only the List tab says
// "Karim Haddad", and only the Members tab says "Dana Haddad".
// ---------------------------------------------------------------------------

const owner = {
  id: 'owner', name: 'Sami Haddad', birthYear: null, avatar: null, linkedUserId: 'u-owner',
  isMe: true, spouse: null, children: [], linksDown: true,
};
const father = {
  id: 'father', name: 'Karim Haddad', birthYear: 1968, avatar: null, linkedUserId: 'u-father',
  spouse: null, children: [], linksDown: false,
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
const HADDAD_MARKS = { me: 'Sami', list: 'Karim Haddad', members: 'Dana Haddad' };
const NASSER_MARKS = { me: 'Salma', list: 'Karim Nasser', members: 'Rana Nasser' };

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
const YUSUF_MARKS = { me: 'Yusuf', list: 'Omar Rahman', members: 'Lina Rahman' };

beforeEach(() => {
  jest.clearAllMocks();
  useFamilyTree.mockReturnValue(hookValue());
  // A push with nothing handed over (the navigation-only tests below) must not reach the
  // network; it fails closed, which those tests do not look at.
  getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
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

  it('shows the three tabs, with Me chosen, and the Me tab\'s cards', async () => {
    const tree = await mountStack();
    const home = screenAt(tree, 'FamilyHome');

    const texts = textsIn(home);
    expect(texts).toContain('List');
    expect(texts).toContain('Me');
    expect(texts).toContain('Members');
    // Default `me`, as today (R2).
    expect(viewShown(home)).toBe('me');
    expect(texts).toContain('Karim');
    expect(texts).toContain('Born 1968');
  });

  it('starts at FamilyHome with nothing to go back to', async () => {
    const tree = await mountStack();
    const state = navOf(tree, 'FamilyHome').getState();

    expect(state.routeNames).toEqual(['FamilyHome', 'FamilyOf']);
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
    chooseTab(screenAt(tree, 'FamilyOf'), 'Members');

    expect(viewShown(screenAt(tree, 'FamilyOf'), NASSER_MARKS)).toBe('members');
    // The screen underneath is still mounted, and already shows the same tab.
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
    chooseTab(screenAt(tree, 'FamilyHome'), 'Members');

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
    chooseTab(bare.root, 'Members');
    expect(viewShown(bare.root)).toBe('members');
  });
});
