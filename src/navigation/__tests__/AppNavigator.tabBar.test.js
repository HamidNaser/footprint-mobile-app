/**
 * 102 T022 (US5, FR-020, FR-002, FR-018; research R11): the bottom bar follows the open screen.
 *
 * `MainTabs` passes a `tabBar` renderer that reads the focused tab's screen style with
 * `useScreenStyle(id, { fetch: false })`: `NewTabBar` when it is 'new', otherwise React
 * Navigation's default `BottomTabBar` with today's options -- also while the style is still being
 * read (null). Places has no New style, so it always keeps today's bar.
 *
 * The pattern is `AppNavigator.screenStyles.test.js`'s: real navigators, leaf screens stood in,
 * `jest.doMock` + `jest.resetModules()` + `require`.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen',
  'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen',
  'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
  'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen',
];

const TABS = ['Home', 'Journal', 'Family', 'Friends', 'Places', 'Timeline'];
const byName = (name) => (node) => node.type && node.type.displayName === name;
const nextFrames = () => new Promise((resolve) => setTimeout(resolve, 50));

describe('102 T022: the bottom bar follows the open screen', () => {
  let React;
  let create;
  let act;
  let registry;
  let ScreenStylesService;
  let BottomTabBar;
  let NewTabBar;
  let undos;
  let undoReset;
  let tree;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    jest.doMock('../../context/AuthContext', () => ({
      useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'u-1' } }),
    }));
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
    registry = require('../../screenStyles/registry');
    ({ ScreenStylesService } = require('../../services/ScreenStylesService'));
    ({ BottomTabBar } = require('@react-navigation/bottom-tabs'));
    ({ NewTabBar } = require('../../screenStyles/frame/NewTabBar'));
    undoReset = registry.resetNewScreensForTests();
    undos = [];
    tree = null;
    // Journal is New; every other screen Classic.
    const { Text } = require('react-native');
    const NewJournal = () => React.createElement(Text, { style: { color: 'black' } }, 'New-journal');
    NewJournal.displayName = 'New-journal';
    undos.push(registry.registerNewScreenForTests('journal', { Screen: NewJournal, Preview: () => null }));
    const NewFamily = () => React.createElement(Text, { style: { color: 'black' } }, 'New-family');
    NewFamily.displayName = 'New-family';
    undos.push(registry.registerNewScreenForTests('family', { Screen: NewFamily, Preview: () => null }));
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'journal' ? 'new' : 'classic'));
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
    undos.forEach((undo) => undo());
    undoReset();
    ScreenStylesService.isLoaded.mockImplementation(() => true);
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
  });

  async function mount() {
    const AppNavigator = require('../AppNavigator').default;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
  }
  const newBars = () => tree.root.findAllByType(NewTabBar);
  const defaultBars = () => tree.root.findAllByType(BottomTabBar);
  const bar = () => [...newBars(), ...defaultBars()][0];
  const focusedTab = () => { const { state } = bar().props; return state.routes[state.index].name; };
  const goToTab = async (name) => {
    await act(async () => { bar().props.navigation.navigate(name); });
    await act(async () => { await nextFrames(); });
  };
  /** Presses the New bar's own button, as a finger would. */
  const pressNewTab = async (name) => {
    const [button] = newBars()[0].findAll(
      (n) => typeof n.type !== 'string' && n.props.testID === `new-tab-bar-${name}` && n.props.accessibilityState,
    );
    await act(async () => { button.props.onPress(); });
    await act(async () => { await nextFrames(); });
  };

  it('Journal New: draws the New bar, with the six tabs in order', async () => {
    await mount();
    await goToTab('Journal');
    expect(newBars()).toHaveLength(1);
    expect(defaultBars()).toHaveLength(0);
    expect(newBars()[0].props.state.routeNames).toEqual(TABS);
    expect(focusedTab()).toBe('Journal');
  });

  // 111 FR-021: Family always shows New, even when Classic is the saved choice, so its bar is the
  // New bar 102 defines (six tabs in order, Family focused).
  it('Family is New even when not chosen (a New is registered, the saved choice is Classic): the New bar', async () => {
    await mount();
    await goToTab('Family');
    expect(newBars()).toHaveLength(1);
    expect(defaultBars()).toHaveLength(0);
    expect(newBars()[0].props.state.routeNames).toEqual(TABS);
    expect(focusedTab()).toBe('Family');
  });

  // 111 FR-021: the "registered but not chosen" case, with today's bar and options, moves to
  // Friends, whose Classic choice FR-021 leaves unchanged.
  it('Friends Classic (a New is registered but not chosen): today\'s bar with today\'s options', async () => {
    const { Text } = require('react-native');
    const NewFriends = () => React.createElement(Text, { style: { color: 'black' } }, 'New-friends');
    NewFriends.displayName = 'New-friends';
    undos.push(registry.registerNewScreenForTests('friends', { Screen: NewFriends, Preview: () => null }));
    await mount();
    await goToTab('Friends');
    expect(tree.root.findAll(byName('New-friends'))).toHaveLength(0);
    expect(newBars()).toHaveLength(0);
    expect(defaultBars()).toHaveLength(1);
    const { descriptors, state } = defaultBars()[0].props;
    const o = descriptors[state.routes[state.index].key].options;
    expect(o.headerShown).toBe(false);
    expect(typeof o.tabBarIcon).toBe('function');
    expect(o.tabBarActiveTintColor).toBeTruthy();
    expect(o.tabBarInactiveTintColor).toBeTruthy();
  });

  it('Home, Friends, Places and Timeline (Classic) keep today\'s bar', async () => {
    await mount();
    for (const tab of ['Home', 'Friends', 'Places', 'Timeline']) {
      await goToTab(tab);
      expect(newBars()).toHaveLength(0);
      expect(defaultBars()).toHaveLength(1);
    }
  });

  // 111 FR-021: Family is always New, so its row is its own case below.
  it.each(TABS.filter((t) => t !== 'Journal' && t !== 'Family'))('from New Journal, pressing %s goes to that tab', async (tab) => {
    await mount();
    await goToTab('Journal');
    await pressNewTab(tab);
    expect(focusedTab()).toBe(tab);
    // That screen is Classic: the bar is today's again.
    expect(newBars()).toHaveLength(0);
    expect(defaultBars()).toHaveLength(1);
  });

  // 111 FR-021: Family is always New, so from New Journal the bar stays New on Family.
  it('from New Journal, pressing Family goes to that tab, and the bar stays New', async () => {
    await mount();
    await goToTab('Journal');
    await pressNewTab('Family');
    expect(focusedTab()).toBe('Family');
    expect(newBars()).toHaveLength(1);
    expect(defaultBars()).toHaveLength(0);
  });

  it('pressing Journal on its own New bar stays on Journal', async () => {
    await mount();
    await goToTab('Journal');
    await pressNewTab('Journal');
    expect(focusedTab()).toBe('Journal');
    expect(newBars()).toHaveLength(1);
  });

  // 111 FR-021: Family can no longer be Classic, so the Classic step is Friends.
  it('switches with the open screen: Journal New, then Friends Classic, then back', async () => {
    await mount();
    await goToTab('Journal');
    expect(newBars()).toHaveLength(1);
    await pressNewTab('Friends');
    expect(defaultBars()).toHaveLength(1);
    await goToTab('Journal');
    expect(newBars()).toHaveLength(1);
  });

  it('while the style is still being read, shows today\'s bar', async () => {
    ScreenStylesService.isLoaded.mockImplementation(() => false);
    await mount();
    await goToTab('Journal');
    expect(newBars()).toHaveLength(0);
    expect(defaultBars()).toHaveLength(1);
  });

  it('the + button sits in the Journal screen above the New bar, not over it (FR-018)', async () => {
    await mount();
    await goToTab('Journal');
    const screen = tree.root.find(byName('withCaptureFab(JournalScreen)'));
    const fab = screen.findAllByProps({ testID: 'capture-fab' }, { deep: false });
    expect(fab).toHaveLength(1);
    // Nothing of the + button is inside the bar.
    expect(newBars()[0].findAllByProps({ testID: 'capture-fab' })).toHaveLength(0);
    // The bar is in flow below the screen (not laid over it), so the screen -- and the + button
    // positioned at its bottom right -- ends above the bar and its safe area.
    const { StyleSheet } = require('react-native');
    const host = newBars()[0].findAll((n) => typeof n.type === 'string' && n.props.testID === 'new-tab-bar')[0];
    expect(StyleSheet.flatten(host.props.style).position).toBeUndefined();
    const { SimpleFAB } = require('../../components/journal/FloatingActionButton');
    const simple = screen.findAllByType(SimpleFAB)[0];
    expect(simple.props.bottomOffset).toBeGreaterThan(0);
  });
});
