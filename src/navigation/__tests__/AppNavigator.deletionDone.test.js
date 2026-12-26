/**
 * 042 I-2 (FR-010, US1-AS5): once a deletion is scheduled, the signed-out side of the navigator
 * shows the erase date instead of Login until the person dismisses it -- so a sign-out that
 * happens underneath the done step (a session-revoked refresh) cannot take the date away.
 *
 * Same jest.doMock + resetModules + require pattern as AppNavigator.capture.test.js.
 */
const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen',
  'PersonProfileScreen', 'MyPrivacyScreen', 'capture/CaptureScreen', 'PlaceMemoryScreen',
];

describe('AppNavigator after a deletion request', () => {
  let React;
  let create;
  let act;
  let auth;

  const textOf = (node) =>
    [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    SCREEN_NAMES.forEach((name) => {
      jest.doMock(`../../screens/${name}`, () => {
        const ReactLib = require('react');
        const { Text } = require('react-native');
        const Stub = () => ReactLib.createElement(Text, null, name);
        return { __esModule: true, default: Stub };
      });
    });
    jest.doMock('../FamilyStack', () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      return { __esModule: true, default: () => ReactLib.createElement(Text, null, 'FamilyStack') };
    });
    jest.doMock('react-native-safe-area-context', () => {
      const ReactLib = require('react');
      const { View } = require('react-native');
      return {
        SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
        SafeAreaProvider: ({ children }) => children,
        SafeAreaInsetsContext: ReactLib.createContext({ top: 0, bottom: 0, left: 0, right: 0 }),
        useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
        useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
        initialWindowMetrics: { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } },
      };
    });
    auth = {
      isAuthenticated: false,
      isLoading: false,
      deletionScheduled: { dueAt: 'x', dueDateLocal: '26 December 2026', wiped: true },
      dismissDeletionScheduled: jest.fn(),
    };
    jest.doMock('../../context/AuthContext', () => ({ useAuth: () => auth }));
  });

  const render = async () => {
    const AppNavigator = require('../AppNavigator').default;
    let tree;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    return tree;
  };
  const allText = (tree) => tree.root.findAllByType(require('react-native').Text).map(textOf).join('|');

  it('signed out with a scheduled deletion: shows the date, not Login', async () => {
    const tree = await render();
    expect(allText(tree)).toMatch(/26 December 2026/);
    expect(allText(tree)).not.toMatch(/LoginScreen/);
    await act(async () => { tree.unmount(); });
  });

  it('Go to sign in dismisses it', async () => {
    const tree = await render();
    const finish = tree.root.findAllByProps({ testID: 'finish' })[0];
    await act(async () => { finish.props.onPress(); });
    expect(auth.dismissDeletionScheduled).toHaveBeenCalledTimes(1);
    await act(async () => { tree.unmount(); });
  });

  it('signed out with nothing scheduled: Login as before', async () => {
    auth.deletionScheduled = null;
    const tree = await render();
    expect(allText(tree)).toMatch(/LoginScreen/);
    await act(async () => { tree.unmount(); });
  });
});
