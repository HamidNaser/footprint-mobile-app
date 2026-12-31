/**
 * 090 T005 fix (FR-003, FR-018): the round add button stays on both Journal tabs.
 *
 * The add button is the navigator's `StyledCaptureFab`, drawn around the whole Journal tab
 * screen. The setup is `src/navigation/__tests__/AppNavigator.screenStyles.test.js`'s: the real
 * navigator, New Journal chosen, with JournalScreen stood in by a stub that draws the New tab row
 * the real `NewJournalScreen` hands it.
 */

const byName = (name) => (node) => node.type && node.type.displayName === name;
const fabsIn = (instance) => instance.findAllByProps({ testID: 'capture-fab' }, { deep: false });

describe('New Journal: the add button on both tabs', () => {
  let React;
  let create;
  let act;
  let registry;
  let ScreenStylesService;
  let undoRegister;
  let undoReset;
  let tree;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    jest.doMock('../../../context/AuthContext', () => ({
      useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'u-1' } }),
    }));
    // 090 T009: the New Journal now reads the To write list (useStoryBacklog); never the network here.
    jest.doMock('../../../api/StoryBacklogApi', () => ({
      __esModule: true,
      getStoryBacklog: jest.fn(async () => ({ count: 2, skippedCount: 0, latestImportId: 'imp-1', places: [], skipped: [], pictures: [] })),
      skipStory: jest.fn(async () => ({})),
      unskipStory: jest.fn(async () => ({})),
    }));
    ['home', 'journal', 'family', 'friends', 'timeline', 'events'].forEach((id) => {
      jest.doMock(`../../../screenStyles/screens/${id}`, () => ({ __esModule: true, default: null }));
    });
    [
      'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
      'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
      'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen',
      'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen',
      'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
      'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen',
    ].forEach((name) => {
      jest.doMock(`../../../screens/${name}`, () => {
        const ReactLib = require('react');
        const { Text } = require('react-native');
        const Stub = (props) => ReactLib.createElement(
          Text, { style: { color: 'black' } },
          name,
          name === 'JournalScreen' && props.newLook
            ? ReactLib.createElement(props.newLook.Tabs, { tab: props.newLook.tab, onTabChange: props.newLook.onTabChange })
            : null,
        );
        Stub.displayName = name;
        return { __esModule: true, default: Stub };
      });
    });
    registry = require('../../registry');
    ({ ScreenStylesService } = require('../../../services/ScreenStylesService'));
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'journal' ? 'new' : 'classic'));
    undoReset = registry.resetNewScreensForTests();
    const NewJournalScreen = require('../NewJournalScreen').default;
    undoRegister = registry.registerNewScreenForTests('journal', { Screen: NewJournalScreen, Preview: () => null });
    tree = null;
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
    undoRegister();
    undoReset();
  });

  it('shows the add button on Today and still on Untold moments', async () => {
    const AppNavigator = require('../../../navigation/AppNavigator').default;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    await act(async () => { tree.root.findByType(BottomTabBar).props.navigation.navigate('Journal'); });

    const wrapper = () => tree.root.find(byName('withCaptureFab(JournalScreen)'));
    const tabs = () => tree.root.findAll((n) => typeof n.props.onChange === 'function' && Array.isArray(n.props.tabs))[0];
    expect(tabs().props.activeId).toBe('today');
    expect(fabsIn(wrapper()).length).toBe(1);

    await act(async () => { tabs().props.onChange('untold'); });
    expect(tabs().props.activeId).toBe('untold');
    expect(fabsIn(wrapper()).length).toBe(1);

    await act(async () => { tabs().props.onChange('today'); });
    expect(tabs().props.activeId).toBe('today');
    expect(fabsIn(wrapper()).length).toBe(1);
  });

  // 090 T009: the real tab navigator's 'focus' events and useStoryBacklog's "first focus skipped".
  it('reads the To write list once on arriving at the Journal, and again on each return to its tab', async () => {
    const AppNavigator = require('../../../navigation/AppNavigator').default;
    const { getStoryBacklog } = require('../../../api/StoryBacklogApi');
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    // 102 T022: on the New Journal the bar is the New one (`NewTabBar`, same props).
    const { NewTabBar } = require('../../frame/NewTabBar');
    const bar = () => tree.root.findAll((n) => n.type === BottomTabBar || n.type === NewTabBar)[0];
    const go = async (name) => {
      await act(async () => { bar().props.navigation.navigate(name); });
      await act(async () => { await Promise.resolve(); });
    };
    const before = getStoryBacklog.mock.calls.length; // other New screens may read it too (none are New here)
    await go('Journal');
    expect(getStoryBacklog.mock.calls.length - before).toBe(1);

    // Switching Journal's own tabs is not a navigation focus: no read.
    const tabs = () => tree.root.findAll((n) => typeof n.props.onChange === 'function' && Array.isArray(n.props.tabs))[0];
    await act(async () => { tabs().props.onChange('untold'); });
    expect(getStoryBacklog.mock.calls.length - before).toBe(1);

    await go('Home');
    await go('Journal');
    expect(getStoryBacklog.mock.calls.length - before).toBe(2);
    await go('Places');
    await go('Journal');
    expect(getStoryBacklog.mock.calls.length - before).toBe(3);

    // Coming back from the writing page (a screen over the tabs) is a return too.
    const tabNav = () => bar().props.navigation;
    await act(async () => { tabNav().navigate('Capture', { writeReturnTo: 'Journal' }); });
    const capture = tree.root.findAll((n) => n.type && n.type.displayName === 'capture/CaptureScreen')[0];
    await act(async () => { capture.props.navigation.goBack(); });
    await act(async () => { await Promise.resolve(); });
    expect(getStoryBacklog.mock.calls.length - before).toBe(4);
  });
});
