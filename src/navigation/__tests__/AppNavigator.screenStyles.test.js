/**
 * 084 T014 / T015 -- the navigators make room for New screens (plug-in contract section 2).
 *
 * - Home and Friends tabs hold small stacks (`HomeMain` / `FriendsHome` first), and Family's stack
 *   appends its New screen's pages too: a page a New screen registers opens INSIDE its tab, so
 *   the bottom tab bar stays and the tab stays highlighted (FR-009). Re-tapping the tab returns
 *   to its first page.
 * - `navigate('Events' | 'Capture' | 'Journal')` from inside those stacks still reaches the root
 *   and the tabs, and `navigate('Journal', { openMemory })` still hands over its parameter.
 * - Journal, Timeline, Events, Home, Family and Friends draw their New screen when one is
 *   registered and chosen; tab names are unchanged.
 * - T015: the add button follows the chosen style (US2 acceptance 2, FR-008).
 *
 * The pattern is `AppNavigator.capture.test.js`'s: real navigators, leaf screens stood in,
 * `jest.doMock` + `jest.resetModules()` + `require` (see that file's comment for why).
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen',
  'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen',
  'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
  'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen',
];

function mockLeafScreens() {
  // 088 T024: the six screen stubs stay empty here, so a screen feature filling one never edits this test.
  ['home', 'journal', 'family', 'friends', 'timeline', 'events'].forEach((id) => {
    jest.doMock(`../../screenStyles/screens/${id}`, () => ({ __esModule: true, default: null }));
  });
  SCREEN_NAMES.forEach((name) => {
    jest.doMock(`../../screens/${name}`, () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      const Stub = () => ReactLib.createElement(Text, { style: { color: 'black' } }, name);
      Stub.displayName = name;
      return { __esModule: true, default: Stub };
    });
  });
}

function mockAuth() {
  jest.doMock('../../context/AuthContext', () => ({
    useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'u-1' } }),
  }));
}

/** A named stand-in component (a New screen or one of its pages). */
function standIn(React, label) {
  const { Text } = require('react-native');
  const C = () => React.createElement(Text, { style: { color: 'black' } }, label);
  C.displayName = label;
  return C;
}

const byName = (name) => (node) => node.type && node.type.displayName === name;
const fabsIn = (instance) => instance.findAllByProps({ testID: 'capture-fab' }, { deep: false });
const nextFrames = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('084: navigators hold New screens and their pages', () => {
  let React;
  let create;
  let act;
  let registry;
  let ScreenStylesService;
  let undos;
  let undoReset;
  let tree;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    mockAuth();
    mockLeafScreens();
    registry = require('../../screenStyles/registry');
    ({ ScreenStylesService } = require('../../services/ScreenStylesService'));
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
    // Every screen starts with no New version, whatever the real stubs hold (SC-003).
    undoReset = registry.resetNewScreensForTests();
    undos = [];
    tree = null;
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
    undos.forEach((undo) => undo());
    undoReset();
  });

  const register = (id, entry) => { undos.push(registry.registerNewScreenForTests(id, entry)); };
  const choose = (styles) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' ? (styles[screen] ?? 'classic') : 'classic'));
  };

  async function mount() {
    const AppNavigator = require('../AppNavigator').default;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    return tree;
  }

  // 102 T022: on a New screen the bar is the New one (`NewTabBar`, same props and tab items).
  const tabBar = () => {
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    const { NewTabBar } = require('../../screenStyles/frame/NewTabBar');
    return tree.root.findAll((n) => n.type === BottomTabBar || n.type === NewTabBar)[0];
  };
  const focusedTab = () => {
    const { state } = tabBar().props;
    return state.routes[state.index].name;
  };
  const goToTab = async (name) => { await act(async () => { tabBar().props.navigation.navigate(name); }); };
  /** Presses the real tab bar button, as a finger would. */
  const pressTab = async (name) => {
    const [item] = tabBar().findAll((n) => typeof n.props.onPress === 'function' && n.props.route?.name === name);
    await act(async () => { item.props.onPress(); });
    await act(async () => { await nextFrames(); });
  };
  const shown = (name) => tree.root.findAll(byName(name)).length > 0;
  // The Classic stand-in itself, by type: `withScreenStyle` keeps the Classic displayName, so a
  // search by name would also find the wrapper around a New screen.
  const classicShown = (name) => tree.root.findAllByType(require(`../../screens/${name}`).default).length > 0;

  describe('T014: stacks, pages and links', () => {
    it('keeps the six tab names, Home and Friends now holding their stacks', async () => {
      await mount();
      expect(tabBar().props.state.routeNames).toEqual(['Home', 'Journal', 'Family', 'Friends', 'Places', 'Timeline']);
      expect(tree.root.findAll(byName('withCaptureFab(HomeStack)')).length).toBeGreaterThan(0);
      await goToTab('Friends');
      expect(tree.root.findAll(byName('withCaptureFab(FriendsStack)')).length).toBeGreaterThan(0);
    });

    it.each([
      ['home', 'Home', 'HomeScreen'],
      ['family', 'Family', 'FamilyScreen'],
      ['friends', 'Friends', 'FriendsScreen'],
    ])('opens a page the New %s screen registers inside its tab, with the tab bar showing', async (id, tab, classicName) => {
      const Page = standIn(React, `Page-${id}`);
      register(id, { Screen: standIn(React, `New-${id}`), Preview: () => null, routes: [{ name: `NewPage${tab}`, component: Page }] });
      await mount();
      await goToTab(tab);
      const classic = tree.root.findAll(byName(classicName))[0];
      await act(async () => { classic.props.navigation.navigate(`NewPage${tab}`, { from: 'test' }); });

      const page = tree.root.findByType(Page);
      expect(page.props.route.params).toEqual({ from: 'test' });
      // The tab bar is still there and still on this tab.
      expect(focusedTab()).toBe(tab);
      expect(tabBar().props.state.routes.map((r) => r.name)).toEqual(['Home', 'Journal', 'Family', 'Friends', 'Places', 'Timeline']);
    });

    // 111 FR-021: Family always shows New, so its first page is the New Family stand-in, never Classic.
    it('re-tapping the family tab returns to its first page (New, whatever the saved choice)', async () => {
      const Page = standIn(React, 'Page-family');
      register('family', { Screen: standIn(React, 'New-family'), Preview: () => null, routes: [{ name: 'NewPageFamily', component: Page }] });
      await mount();
      await pressTab('Family');
      const first = tree.root.findAll(byName('New-family'))[0];
      await act(async () => { first.props.navigation.navigate('NewPageFamily'); });
      expect(tree.root.findAllByType(Page)).toHaveLength(1);

      await pressTab('Family');
      expect(tree.root.findAllByType(Page)).toHaveLength(0);
      expect(focusedTab()).toBe('Family');
      expect(tree.root.findAll(byName('New-family')).length).toBeGreaterThan(0);
      expect(classicShown('FamilyScreen')).toBe(false);
    });

    it.each([
      ['home', 'Home', 'HomeScreen'],
      ['friends', 'Friends', 'FriendsScreen'],
    ])('re-tapping the %s tab returns to its first page', async (id, tab, classicName) => {
      const Page = standIn(React, `Page-${id}`);
      register(id, { Screen: standIn(React, `New-${id}`), Preview: () => null, routes: [{ name: `NewPage${tab}`, component: Page }] });
      await mount();
      await pressTab(tab);
      const classic = tree.root.findAll(byName(classicName))[0];
      await act(async () => { classic.props.navigation.navigate(`NewPage${tab}`); });
      expect(tree.root.findAllByType(Page)).toHaveLength(1);

      await pressTab(tab);
      expect(tree.root.findAllByType(Page)).toHaveLength(0);
      expect(focusedTab()).toBe(tab);
      expect(classicShown(classicName)).toBe(true);
    });

    it.each([
      ['Home', 'HomeScreen'],
      ['Friends', 'FriendsScreen'],
      ['Family', 'FamilyScreen'],
    ])('from %s, navigate reaches the root Events and Capture, and the Journal tab with openMemory', async (tab, classicName) => {
      await mount();
      await goToTab(tab);
      const { navigation } = tree.root.findAll(byName(classicName))[0].props;
      const EventsScreen = require('../../screens/EventsScreen').default;
      const CaptureScreen = require('../../screens/capture/CaptureScreen').default;
      const JournalScreen = require('../../screens/JournalScreen').default;

      await act(async () => { navigation.navigate('Events'); });
      expect(tree.root.findAllByType(EventsScreen)).toHaveLength(1);
      await act(async () => { tree.root.findByType(EventsScreen).props.navigation.goBack(); });

      await act(async () => { navigation.navigate('Capture', { mode: 'new' }); });
      expect(tree.root.findByType(CaptureScreen).props.route.params).toEqual({ mode: 'new' });
      await act(async () => { tree.root.findByType(CaptureScreen).props.navigation.goBack(); });

      await act(async () => { navigation.navigate('Journal', { openMemory: 'm-1' }); });
      expect(focusedTab()).toBe('Journal');
      expect(tree.root.findByType(JournalScreen).props.route.params).toEqual({ openMemory: 'm-1' });
    });

    it('draws Classic everywhere when nothing is registered, and asks no service', async () => {
      await mount();
      for (const [tab, name] of [['Home', 'HomeScreen'], ['Journal', 'JournalScreen'], ['Family', 'FamilyScreen'],
        ['Friends', 'FriendsScreen'], ['Timeline', 'TimelineScreen']]) {
        await goToTab(tab);
        expect([tab, classicShown(name)]).toEqual([tab, true]);
      }
      expect(ScreenStylesService.getCachedScreenStyle).not.toHaveBeenCalled();
      expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
    });

    it('draws each chosen New screen: Home, Journal, Family, Friends, Timeline and the root Events', async () => {
      const ids = ['home', 'journal', 'family', 'friends', 'timeline', 'events'];
      ids.forEach((id) => register(id, { Screen: standIn(React, `New-${id}`), Preview: () => null }));
      choose(Object.fromEntries(ids.map((id) => [id, 'new'])));
      await mount();
      for (const [tab, id, classicName] of [['Home', 'home', 'HomeScreen'], ['Journal', 'journal', 'JournalScreen'],
        ['Family', 'family', 'FamilyScreen'], ['Friends', 'friends', 'FriendsScreen'], ['Timeline', 'timeline', 'TimelineScreen']]) {
        await goToTab(tab);
        expect([tab, shown(`New-${id}`), classicShown(classicName)]).toEqual([tab, true, false]);
      }
      const newHome = tree.root.findAll(byName('New-home'))[0];
      await act(async () => { newHome.props.navigation.navigate('Events'); });
      expect(shown('New-events')).toBe(true);
      expect(classicShown('EventsScreen')).toBe(false);
    });

    it('a New Family page pushed onto FamilyOf keeps the same wrapped screen for FamilyHome and FamilyOf', async () => {
      register('family', { Screen: standIn(React, 'New-family'), Preview: () => null });
      choose({ family: 'new' });
      await mount();
      await goToTab('Family');
      const first = tree.root.findAll(byName('New-family'))[0];
      await act(async () => { first.props.navigation.push('FamilyOf', { userId: 'u-2', firstName: 'Salma' }); });
      const all = tree.root.findAll(byName('New-family'));
      expect(all.map((n) => n.props.route.name)).toEqual(['FamilyHome', 'FamilyOf']);
      expect(classicShown('FamilyScreen')).toBe(false);
    });
  });
  describe('T015: the add button follows the chosen style', () => {
    let listeners;
    const SimpleFABType = () => require('../../components/journal/FloatingActionButton').SimpleFAB;
    const wrapperFor = (inner) => tree.root.find(byName(`withCaptureFab(${inner})`));
    const fabCount = (inner) => fabsIn(wrapperFor(inner)).length;
    const fabColour = (inner) => wrapperFor(inner).findByType(SimpleFABType()).props.primaryColor;
    const notify = async () => { await act(async () => { [...listeners].forEach((l) => l()); }); };

    beforeEach(() => {
      listeners = new Set();
      ScreenStylesService.addListener.mockImplementation((cb) => { listeners.add(cb); return () => listeners.delete(cb); });
      ['home', 'journal', 'family', 'friends', 'timeline'].forEach((id) => register(id, {
        Screen: standIn(React, `New-${id}`), Preview: () => null,
        ...(['home', 'family', 'friends'].includes(id) ? { routes: [{ name: `Page-${id}`, component: standIn(React, `Page-${id}`) }] } : {}),
      }));
    });

    const TABS = [['Home', 'HomeStack'], ['Journal', 'JournalScreen'], ['Family', 'FamilyStack'],
      ['Friends', 'FriendsStack'], ['Places', 'PlacesScreen'], ['Timeline', 'TimelineScreen']];

    it('New Home, Family, Friends and Timeline have no add button; New Journal keeps it in the frame strong colour', async () => {
      choose({ home: 'new', journal: 'new', family: 'new', friends: 'new', timeline: 'new' });
      await mount();
      const counts = [];
      for (const [tab, inner] of TABS) {
        await goToTab(tab);
        counts.push([tab, fabCount(inner)]);
      }
      expect(counts).toEqual([['Home', 0], ['Journal', 1], ['Family', 0], ['Friends', 0], ['Places', 0], ['Timeline', 0]]);
      const { screenStyleColours } = require('../../theme/screenStyleColours');
      const strong = screenStyleColours('white').panel.strong;
      expect(fabColour('JournalScreen')).toBe(strong);
    });

    describe('103 T012: New Journal + slides away while the list is scrolled down', () => {
      const slide = () => wrapperFor('JournalScreen').findAll((n) => n.props.testID === 'capture-fab-slide' && typeof n.type !== 'string')[0];
      const slideHost = () => wrapperFor('JournalScreen').findAll((n) => n.props.testID === 'capture-fab-slide' && typeof n.type === 'string')[0];
      const flat = (n) => require('react-native').StyleSheet.flatten(n.props.style);
      const fabScroll = () => require('../../screenStyles/journal/fabScroll');
      const ev = (y) => ({ nativeEvent: { contentOffset: { y }, contentSize: { height: 5000 }, layoutMeasurement: { height: 800 } } });

      beforeEach(() => { choose({ journal: 'new' }); });

      it('is visible at the start: opacity 1, no shift, touches reach it', async () => {
        await mount();
        await goToTab('Journal');
        fabScroll().resetFab();
        expect(slide()).toBeDefined();
        expect(slideHost().props.pointerEvents).not.toBe('none');
        expect(flat(slideHost()).opacity).toBe(1);
        expect(flat(slideHost()).transform).toEqual([{ translateY: 0 }]);
      });

      it('hides on a scroll down: pointerEvents none, then on a scroll up shows again', async () => {
        await mount();
        await goToTab('Journal');
        fabScroll().resetFab();
        await act(async () => { fabScroll().onJournalScroll(ev(300)); });
        expect(slideHost().props.pointerEvents).toBe('none');
        await act(async () => { fabScroll().onJournalScroll(ev(200)); });
        expect(slideHost().props.pointerEvents).not.toBe('none');
      });

      it('final review: while hidden it is hidden from screen readers too, and back when shown', async () => {
        await mount();
        await goToTab('Journal');
        fabScroll().resetFab();
        expect(slideHost().props.accessibilityElementsHidden).toBeFalsy();
        expect(slideHost().props.importantForAccessibility).not.toBe('no-hide-descendants');
        await act(async () => { fabScroll().onJournalScroll(ev(300)); });
        expect(slideHost().props.accessibilityElementsHidden).toBe(true);
        expect(slideHost().props.importantForAccessibility).toBe('no-hide-descendants');
        await act(async () => { fabScroll().onJournalScroll(ev(200)); });
        expect(slideHost().props.accessibilityElementsHidden).toBeFalsy();
        expect(slideHost().props.importantForAccessibility).not.toBe('no-hide-descendants');
      });

      it('animates for 180 ms to opacity 0 and translateY 96, native driver off on web only', async () => {
        const rn = require('react-native');
        const timing = jest.spyOn(rn.Animated, 'timing');
        await mount();
        await goToTab('Journal');
        fabScroll().resetFab();
        timing.mockClear();
        await act(async () => { fabScroll().onJournalScroll(ev(300)); });
        expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
          toValue: 0, duration: 180, useNativeDriver: rn.Platform.OS !== 'web',
        }));
        timing.mockRestore();
      });

      it('tapping + still opens capture as today', async () => {
        await mount();
        await goToTab('Journal');
        fabScroll().resetFab();
        const [fab] = fabsIn(wrapperFor('JournalScreen'));
        const CaptureScreen = require('../../screens/capture/CaptureScreen').default;
        await act(async () => { fab.props.onPress(); });
        expect(tree.root.findByType(CaptureScreen).props.route.params).toEqual({ mode: 'new' });
      });

      it('Classic + has no slide wrapper', async () => {
        choose({});
        await mount();
        await goToTab('Journal');
        expect(wrapperFor('JournalScreen').findAll((n) => n.props.testID === 'capture-fab-slide')).toHaveLength(0);
      });
    });

    it('one focus of a tab with a New screen asks the server for the choice once, not once more for its add button', async () => {
      choose({ journal: 'new' });
      await mount();
      ScreenStylesService.fetchPlacesStyle.mockClear();
      await goToTab('Journal');
      expect(fabCount('JournalScreen')).toBe(1);
      expect(ScreenStylesService.fetchPlacesStyle).toHaveBeenCalledTimes(1);
      expect(ScreenStylesService.fetchPlacesStyle).toHaveBeenCalledWith('u-1');
    });

    it('New Family has no add button on any of its pages', async () => {
      choose({ family: 'new' });
      await mount();
      await goToTab('Family');
      const first = tree.root.findAll(byName('New-family'))[0];
      await act(async () => { first.props.navigation.push('FamilyOf', { userId: 'u-2', firstName: 'Salma' }); });
      expect(fabCount('FamilyStack')).toBe(0);
      await act(async () => { first.props.navigation.navigate('Page-family'); });
      expect(tree.root.findAll(byName('Page-family')).length).toBeGreaterThan(0);
      expect(fabCount('FamilyStack')).toBe(0);
    });

    it('switching back to Classic brings the add button back, in its usual colour', async () => {
      choose({ home: 'new', journal: 'new' });
      await mount();
      expect(fabCount('HomeStack')).toBe(0);
      await goToTab('Journal');
      expect(fabColour('JournalScreen')).toBeDefined();

      choose({});
      await notify();
      expect(fabCount('JournalScreen')).toBe(1);
      expect(fabColour('JournalScreen')).toBeUndefined();
      await goToTab('Home');
      expect(fabCount('HomeStack')).toBe(1);
      expect(fabColour('HomeStack')).toBeUndefined();
    });

    // 111 FR-021: Family always shows New (which has no add button), so it joins Places as the exception.
    it('Classic keeps today\'s add button on every tab but Places and Family', async () => {
      await mount();
      const counts = [];
      for (const [tab, inner] of TABS) {
        await goToTab(tab);
        const noButton = inner === 'PlacesScreen' || inner === 'FamilyStack';
        counts.push([tab, fabCount(inner), noButton ? undefined : fabColour(inner)]);
      }
      expect(counts).toEqual([['Home', 1, undefined], ['Journal', 1, undefined], ['Family', 0, undefined],
        ['Friends', 1, undefined], ['Places', 0, undefined], ['Timeline', 1, undefined]]);
    });
  });
});
