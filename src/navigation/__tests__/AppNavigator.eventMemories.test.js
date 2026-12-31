/**
 * 070 T050 -- registers "EventMemories" and "AddEventMemory" on the root stack, so the event screen's
 * "See all" and "+ Add a memory" and the add page's replace actually navigate.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ChangePasswordScreen', 'HelpScreen', 'PeopleScreen', 'FacePersonScreen',
  'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'JournalLookScreen',
  'GroupsScreen', 'GroupEditScreen', 'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen',
  'EventFormScreen', 'capture/CaptureScreen', 'PlaceMemoryScreen',
  'EventMemoriesScreen', 'AddEventMemoryScreen',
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

describe('the root stack: EventMemories and AddEventMemory', () => {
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
    ['EventMemories', 'EventMemoriesScreen'],
    ['AddEventMemory', 'AddEventMemoryScreen'],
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
