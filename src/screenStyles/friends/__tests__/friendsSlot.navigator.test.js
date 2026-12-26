/**
 * 092 T009: the real Friends stub in the real navigator (084 T015's mechanism, FR-008 of 084).
 * With New Friends chosen the Friends tab shows no add button, on its first page and on the
 * pages it registers (NewRequests, NewInvite open inside the tab); with Classic the button is back.
 *
 * The pattern is `AppNavigator.screenStyles.test.js`'s: real navigators, leaf screens stood in,
 * `jest.doMock` + `jest.resetModules()` + `require`. Here the `friends` stub is NOT stood in, so the
 * registry holds 092's real entry; its two pages are stood in, as they make requests of their own.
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
  ['home', 'journal', 'family', 'timeline', 'events'].forEach((id) => {
    jest.doMock(`../../screens/${id}`, () => ({ __esModule: true, default: null }));
  });
  SCREEN_NAMES.forEach((name) => {
    jest.doMock(`../../../screens/${name}`, () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      const Stub = ({ newLook }) => ReactLib.createElement(Text, { style: { color: 'black' }, testID: newLook ? 'friends-new' : undefined }, name);
      Stub.displayName = name;
      return { __esModule: true, default: Stub };
    });
  });
}

const byName = (name) => (node) => node.type && node.type.displayName === name;

describe('092: the Friends tab with the real Friends stub', () => {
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

  const choose = (friends) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'friends' ? friends : 'classic'));
  };
  async function mountOnFriends() {
    const AppNavigator = require('../../../navigation/AppNavigator').default;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    await act(async () => { tree.root.findByType(BottomTabBar).props.navigation.navigate('Friends'); });
  }
  const fabs = () => tree.root.find(byName('withCaptureFab(FriendsStack)'))
    .findAllByProps({ testID: 'capture-fab' }, { deep: false });

  it('the registry holds the real Friends entry', () => {
    const { getNewScreen } = require('../../registry');
    expect(getNewScreen('friends')).not.toBeNull();
    expect(getNewScreen('friends')).toBe(require('../../screens/friends').default);
  });

  it('New: no add button on the Friends page, nor on Requests and Invite opened inside the tab', async () => {
    choose('new');
    await mountOnFriends();
    expect(tree.root.findAll((n) => n.props.testID === 'friends-new').length).toBeGreaterThan(0);
    expect(fabs()).toHaveLength(0);

    const FriendsScreen = require('../../../screens/FriendsScreen').default;
    const { navigation } = tree.root.findAllByType(FriendsScreen)[0].props;
    const NewRequestsScreen = require('../../../screens/NewRequestsScreen').default;
    const NewInviteScreen = require('../../../screens/NewInviteScreen').default;

    await act(async () => { navigation.navigate('NewRequests', { returnTab: 'Friends' }); });
    expect(tree.root.findAllByType(NewRequestsScreen)).toHaveLength(1);
    expect(fabs()).toHaveLength(0);

    await act(async () => { navigation.navigate('NewInvite', { kind: 'friend' }); });
    expect(tree.root.findAllByType(NewInviteScreen)).toHaveLength(1);
    expect(fabs()).toHaveLength(0);
  });

  it.each([['classic'], [undefined]])('choice %p: today\'s screen and today\'s add button', async (choice) => {
    choose(choice);
    await mountOnFriends();
    expect(tree.root.findAll((n) => n.props.testID === 'friends-new')).toHaveLength(0);
    expect(fabs()).toHaveLength(1);
  });
});
