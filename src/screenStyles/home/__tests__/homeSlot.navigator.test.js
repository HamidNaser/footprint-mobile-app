/**
 * 086 T010 (FR-004, SC-001; acceptance check 1): the real Home stub in the real navigator (084
 * T015's add-button rule). With New Home chosen the Home tab draws New Home and no add button;
 * with Classic, no choice, or an unknown or unreadable one, today's `HomeScreen` and today's add
 * button. The add-button rule is the foundation's, so this verifies it rather than building it.
 *
 * The pattern is 094's `timelineSlot.navigator.test.js`: real navigators, leaf screens stood in,
 * `jest.doMock` + `jest.resetModules()` + `require`. The `home` stub is NOT stood in, so the
 * registry holds this feature's real entry; `NewHomeScreen` is stood in (it makes requests of its
 * own and is tested in `NewHomeScreen.test.js`), as is `HomeScreen`.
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
  ['journal', 'family', 'friends', 'timeline', 'events'].forEach((id) => {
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
  jest.doMock('../NewHomeScreen', () => {
    const ReactLib = require('react');
    const { Text } = require('react-native');
    const NewHomeScreen = () => ReactLib.createElement(Text, { style: { color: 'black' } }, 'NewHomeScreen');
    NewHomeScreen.displayName = 'NewHomeScreen';
    return { __esModule: true, default: NewHomeScreen };
  });
}

const byName = (name) => (node) => node.type && node.type.displayName === name;

describe('086: the Home tab with the real Home stub', () => {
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

  const choose = (choice) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'home' ? choice : 'classic'));
  };
  async function mountOnHome() {
    const AppNavigator = require('../../../navigation/AppNavigator').default;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
  }
  const tab = () => tree.root.find(byName('withCaptureFab(HomeStack)'));
  const fabs = () => tab().findAllByProps({ testID: 'capture-fab' }, { deep: false });
  const newShown = () => tab().findAllByType(require('../NewHomeScreen').default).length > 0;
  const classicShown = () => tab().findAllByType(require('../../../screens/HomeScreen').default).length > 0;

  it('the registry holds the real Home entry', () => {
    const { getNewScreen } = require('../../registry');
    expect(getNewScreen('home')).not.toBeNull();
    expect(getNewScreen('home')).toBe(require('../../screens/home').default);
  });

  it('New: the New Home, and no add button', async () => {
    choose('new');
    await mountOnHome();
    expect(newShown()).toBe(true);
    expect(classicShown()).toBe(false);
    expect(fabs()).toHaveLength(0);
  });

  it.each([['classic'], [undefined], [null], ['fancy']])('choice %p: today\'s HomeScreen and today\'s add button', async (choice) => {
    choose(choice);
    await mountOnHome();
    expect(newShown()).toBe(false);
    expect(classicShown()).toBe(true);
    expect(fabs()).toHaveLength(1);
  });
});
