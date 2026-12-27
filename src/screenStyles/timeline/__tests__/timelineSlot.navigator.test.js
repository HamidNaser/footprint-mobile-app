/**
 * 094 T012 (FR-006, US1-1, US1-2): the real Timeline stub in the real navigator (084 T015's
 * mechanism). With New Timeline chosen the Timeline tab shows no add button; with Classic, or no
 * choice, today's screen and today's add button.
 *
 * The pattern is 092's `friendsSlot.navigator.test.js`: real navigators, leaf screens stood in,
 * `jest.doMock` + `jest.resetModules()` + `require`. Here the `timeline` stub is NOT stood in, so
 * the registry holds 094's real entry; `TimelineScreen` is stood in (it makes requests of its own)
 * and is drawn inside the New wrapping when New is chosen.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen',
  'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen',
  'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
  'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen',
  'NewRequestsScreen', 'NewInviteScreen',
];

jest.setTimeout(30000);

function mockLeafScreens() {
  ['home', 'journal', 'family', 'friends', 'events'].forEach((id) => {
    jest.doMock(`../../screens/${id}`, () => ({ __esModule: true, default: null }));
  });
  SCREEN_NAMES.forEach((name) => {
    jest.doMock(`../../../screens/${name}`, () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      const Stub = () => ReactLib.createElement(Text, { style: { color: 'black' } }, name);
      Stub.displayName = name;
      return { __esModule: true, default: Stub };
    });
  });
}

const byName = (name) => (node) => node.type && node.type.displayName === name;

describe('094: the Timeline tab with the real Timeline stub', () => {
  let React;
  let create;
  let act;
  let ScreenStylesService;
  let tree;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    jest.doMock('../../../context/AuthContext', () => ({
      useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'u-1' } }),
    }));
    mockLeafScreens();
    ({ ScreenStylesService } = require('../../../services/ScreenStylesService'));
    ScreenStylesService.isLoaded.mockImplementation(() => true);
    tree = null;
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
  });

  const choose = (timeline) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'timeline' ? timeline : 'classic'));
  };
  async function mountOnTimeline() {
    const AppNavigator = require('../../../navigation/AppNavigator').default;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    await act(async () => { tree.root.findByType(BottomTabBar).props.navigation.navigate('Timeline'); });
  }
  const tab = () => tree.root.find(byName('withCaptureFab(TimelineScreen)'));
  const fabs = () => tab().findAllByProps({ testID: 'capture-fab' }, { deep: false });
  const newShown = () => tab().findAllByType(require('../NewTimelineScreen').default).length > 0;
  const classicShown = () => tab().findAllByType(require('../../../screens/TimelineScreen').default).length > 0;

  it('the registry holds the real Timeline entry', () => {
    const { getNewScreen } = require('../../registry');
    expect(getNewScreen('timeline')).not.toBeNull();
    expect(getNewScreen('timeline')).toBe(require('../../screens/timeline').default);
  });

  it('New: the New Timeline, and no add button', async () => {
    choose('new');
    await mountOnTimeline();
    expect(newShown()).toBe(true);
    expect(fabs()).toHaveLength(0);
  });

  it.each([['classic'], [undefined]])('choice %p: today\'s screen and today\'s add button', async (choice) => {
    choose(choice);
    await mountOnTimeline();
    expect(newShown()).toBe(false);
    expect(classicShown()).toBe(true);
    expect(fabs()).toHaveLength(1);
  });
});
