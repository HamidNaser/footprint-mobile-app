/**
 * 055 T011 -- registers the "Help" route on the root stack, the same way
 * `AppNavigator.changePassword.test.js` checks `ChangePassword`: a dumb pass-through
 * `createNativeStackNavigator` turns every `<Stack.Screen>` into a committed, inspectable node.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ChangePasswordScreen', 'HelpScreen', 'PeopleScreen', 'FacePersonScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen',
  'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen',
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

describe('the root stack: Help', () => {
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

  it('registers Help once, as a card', async () => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(AppNavigator));
    });

    const screens = tree.root.findAllByProps({ name: 'Help' });
    expect(screens).toHaveLength(1);
    expect(screens[0].props.options).toEqual({ presentation: 'card' });

    await act(async () => {
      tree.unmount();
    });
  });

  it.each([['People'], ['FacePerson']])('registers %s once, as a card (052 T014)', async (name) => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(AppNavigator));
    });

    const screens = tree.root.findAllByProps({ name });
    expect(screens).toHaveLength(1);
    expect(screens[0].props.options).toEqual({ presentation: 'card' });

    await act(async () => {
      tree.unmount();
    });
  });
});
