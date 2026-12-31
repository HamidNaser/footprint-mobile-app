/**
 * 073 T012 -- registers the "JournalLook" route on the root stack, the same way
 * `AppNavigator.help.test.js` checks `Help`: a dumb pass-through `createNativeStackNavigator`
 * turns every `<Stack.Screen>` into a committed, inspectable node.
 *
 * T013 builds the real `JournalLookScreen`; until then `AppNavigator.js` points this route at a
 * placeholder (`JournalLookScreen.js`, created by T012) so the stack compiles and Settings' new
 * row (`SettingsScreen.js`) lands somewhere real. This test only pins the route's registration --
 * name, uniqueness, presentation -- which T013 is not expected to change.
 */

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ChangePasswordScreen', 'HelpScreen', 'PeopleScreen', 'FacePersonScreen',
  'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'JournalLookScreen',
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

describe('the root stack: JournalLook', () => {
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

  it('registers JournalLook once, as a card', async () => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(AppNavigator));
    });

    const screens = tree.root.findAllByProps({ name: 'JournalLook' });
    expect(screens).toHaveLength(1);
    expect(screens[0].props.options).toEqual({ presentation: 'card' });
    expect(screens[0].props.component.displayName).toBe('JournalLookScreen');

    await act(async () => {
      tree.unmount();
    });
  });
});
