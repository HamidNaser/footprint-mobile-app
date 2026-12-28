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
});
