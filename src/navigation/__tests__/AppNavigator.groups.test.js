/**
 * 071 T011 -- registers the "Groups" and "GroupEdit" routes on the root stack, so Settings ->
 * Groups -> New group / pencil -> Save -> back to the list is wired by navigation.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ChangePasswordScreen', 'HelpScreen', 'PeopleScreen', 'FacePersonScreen',
  'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'JournalLookScreen',
  'GroupsScreen', 'GroupEditScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen',
  'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen', 'capture/CaptureScreen', 'PlaceMemoryScreen',
];

function mockLeafScreens() {
  SCREEN_NAMES.forEach((name) => {
    jest.doMock(`../../screens/${name}`, () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      const Stub = () => ReactLib.createElement(Text, null, name);
      Stub.displayName = name;
      return { __esModule: true, default: Stub };
    });
  });
}

function mockAuth() {
  jest.doMock('../../context/AuthContext', () => ({
    useAuth: () => ({ isAuthenticated: true, isLoading: false }),
  }));
}

describe('the root stack: Groups and GroupEdit', () => {
  let React;
  let create;
  let act;
  let AppNavigator;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));

    mockAuth();
    mockLeafScreens();

    jest.doMock('@react-navigation/native-stack', () => ({
      createNativeStackNavigator: () => ({
        Navigator: ({ children }) => children,
        Screen: () => null,
      }),
    }));

    AppNavigator = require('../AppNavigator').default;
  });

  it.each([
    ['Groups', 'GroupsScreen'],
    ['GroupEdit', 'GroupEditScreen'],
  ])('registers %s once, as a card', async (name, displayName) => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(AppNavigator));
    });

    const screens = tree.root.findAllByProps({ name });
    expect(screens).toHaveLength(1);
    expect(screens[0].props.options).toEqual({ presentation: 'card' });
    expect(screens[0].props.component.displayName).toBe(displayName);

    await act(async () => {
      tree.unmount();
    });
  });
});
