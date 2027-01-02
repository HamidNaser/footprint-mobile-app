/**
 * 038 T008 -- the Family tab's wiring in the root navigator (research R1).
 *
 * Three facts about `AppNavigator.js` itself, which `FamilyStack.test.js` cannot see because it
 * mounts the stack on its own:
 *
 * - the Family tab is `withCaptureFab(FamilyStack)`, so the stack sits *inside* the tab and the
 *   bottom tab bar stays visible while someone else's family is open;
 * - the capture "+" is still there on that tab (FR-001 is not quietly lost to the new wrapper);
 * - `PersonProfile` and `MyPrivacy` are registered on the **root** stack, above the tabs, so
 *   `navigate('PersonProfile', …)` cannot crash. `PersonProfile` is the real screen as of T020,
 *   and `MyPrivacy` is the real screen as of T023/T024 (T026 is the registration swap for both).
 *   This file only checks the registration itself (one `<Stack.Screen name="PersonProfile">`, as
 *   a card) and mocks every leaf screen, including `PersonProfileScreen` -- so it does not
 *   exercise T020's actual content; that is `PersonProfileScreen.test.js`'s job.
 *
 * The pattern -- `jest.doMock` + `jest.resetModules()` + `require`, leaf screens stood in, and a
 * dumb pass-through `createNativeStackNavigator` for the registration questions -- is
 * `AppNavigator.capture.test.js`'s, and that file's long comment explains why each part of it is
 * necessary. The two files ask different questions of the same module, so neither is a copy of
 * the other's assertions.
 */

const SCREEN_NAMES = [
  'HomeScreen',
  'JournalScreen',
  'PersonJournalScreen',
  'FamilySummaryScreen',
  'FamilyScreen',
  'FriendsScreen',
  'PlacesScreen',
  'TimelineScreen',
  'ProfileScreen',
  'SettingsScreen',
  'DeleteAccountScreen',
  'ImportScreen', 'ChoosePhotosScreen',
  'SharePhotosScreen',
  'UndatedPhotosScreen', 'StoryBacklogScreen',
  'LoginScreen',
  'InterviewModeScreen',
  'EventsScreen',
  'EventDetailScreen',
  'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen',
  'capture/CaptureScreen',
  'PlaceMemoryScreen',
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

describe('the Family tab holds the family stack', () => {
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

    AppNavigator = require('../AppNavigator').default;
  });

  // 111 FR-021: Family always shows its New screen (the real New Family stub is registered here),
  // and New Family has no add button (084 T015) -- so the wrapper now holds no capture FAB.
  it('mounts FamilyStack (not FamilyScreen) under the Family tab, with FamilyHome showing and no FAB (New Family)', async () => {
    const { BottomTabBar } = require('@react-navigation/bottom-tabs');
    const FamilyScreen = require('../../screens/FamilyScreen').default;

    let tree;
    await act(async () => {
      tree = create(React.createElement(AppNavigator));
    });

    const { navigation } = tree.root.findByType(BottomTabBar).props;
    await act(async () => {
      navigation.navigate('Family');
    });

    // The tab's wrapper names what it wraps: the stack, not the screen directly.
    const wrapper = tree.root.find(
      (node) => node.type && node.type.displayName === 'withCaptureFab(FamilyStack)',
    );
    expect(
      tree.root.findAll(
        (node) => node.type && node.type.displayName === 'withCaptureFab(FamilyScreen)',
      ),
    ).toHaveLength(0);

    // Inside it: the stack's first screen (New Family draws `FamilyScreen` with its `newLook`), and,
    // since 111 FR-021, no capture "+" (New Family has none). `{ deep: false }` -- TouchableOpacity
    // forwards `testID` through several of its own layers, so a deep search reports one logical FAB
    // several times (see AppNavigator.capture.test.js).
    expect(wrapper.findAllByType(FamilyScreen)).toHaveLength(1);
    expect(wrapper.findAllByType(FamilyScreen)[0].props.newLook).toBeTruthy();
    expect(wrapper.findAllByProps({ testID: 'capture-fab' }, { deep: false })).toHaveLength(0);

    await act(async () => {
      tree.unmount();
    });
  });

  /**
   * The Family screen's own taps -- a card to `FamilySummary`, a name to `PersonJournal`, the
   * header avatar to `Profile` -- are all **root-stack** routes, and since T008 the `navigation`
   * the screen is handed is the *nested* stack's. `navigate` falls through to a parent navigator
   * when the current one has no such route, which is what keeps every one of those taps working;
   * the screen-level tests cannot see this, because they hand the screen a stood-in `navigation`
   * object. Were it ever to stop falling through -- a route of the same name added to
   * `FamilyStack`, say -- today's taps would silently do nothing on the phone while every
   * `FamilyScreen.*.test.js` still passed. Hence this test (FR-027).
   */
  it.each([['FamilySummary'], ['PersonJournal'], ['Profile']])(
    'lets a tap inside the Family stack still reach the root stack\'s %s',
    async (routeName) => {
      const { BottomTabBar } = require('@react-navigation/bottom-tabs');
      const FamilyScreen = require('../../screens/FamilyScreen').default;
      const Target = require(`../../screens/${routeName}Screen`).default;

      let tree;
      await act(async () => {
        tree = create(React.createElement(AppNavigator));
      });
      await act(async () => {
        tree.root.findByType(BottomTabBar).props.navigation.navigate('Family');
      });

      const familyNavigation = tree.root.findAllByType(FamilyScreen)[0].props.navigation;
      await act(async () => {
        familyNavigation.navigate(routeName, { memberId: 'father' });
      });

      expect(tree.root.findAllByType(Target)).toHaveLength(1);

      await act(async () => {
        tree.unmount();
      });
    },
  );
});

describe('the root stack: PersonProfile and MyPrivacy, above the tabs', () => {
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

    // Navigator renders its children untouched and Screen renders nothing, so every
    // <Stack.Screen> -- normally swallowed as configuration by useNavigationBuilder -- becomes
    // a committed node carrying its own `name` and `options`.
    jest.doMock('@react-navigation/native-stack', () => ({
      createNativeStackNavigator: () => ({
        Navigator: ({ children }) => children,
        Screen: () => null,
      }),
    }));

    AppNavigator = require('../AppNavigator').default;
  });

  it.each([['PersonProfile'], ['MyPrivacy']])('registers %s once, as a card', async (name) => {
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

  it('keeps the Family tab out of the root stack: FamilyOf is the nested stack\'s, not the root\'s', async () => {
    let tree;
    await act(async () => {
      tree = create(React.createElement(AppNavigator));
    });

    // The root stack's screens are rendered here; FamilyStack's are not (MainTabs renders
    // nothing under this mock), so a FamilyOf found here would mean it was registered on the
    // wrong navigator -- which would hide the tab bar (R1's rejected alternative).
    expect(tree.root.findAllByProps({ name: 'FamilyOf' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ name: 'MainTabs' })).toHaveLength(1);

    await act(async () => {
      tree.unmount();
    });
  });
});
