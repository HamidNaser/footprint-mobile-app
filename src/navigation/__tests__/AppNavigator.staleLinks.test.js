/**
 * 049 T015 (FR-007, US2-AS3): the real AppNavigator wires `useStaleLinkRefresh` -- after more
 * than 20 hours in the background the screens remount on the route the person was on; a writing
 * screen (Capture) stops it. Leaf screens are stand-ins that count their mounts, as in
 * `AppNavigator.capture.test.js`; AppState and the clock are spied on.
 */

const SCREENS = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FriendsScreen',
  'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen', 'ChangePasswordScreen',
  'HelpScreen', 'RequestsScreen', 'BlockedPeopleScreen', 'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen',
  'SharePhotosScreen', 'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'AccountDeletionDoneScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen',
  'capture/CaptureScreen', 'PersonProfileScreen', 'MyPrivacyScreen', 'PlaceMemoryScreen',
];

const HOUR = 60 * 60 * 1000;

describe('AppNavigator: fresh links after a long time away', () => {
  let React; let create; let act; let AppNavigator; let AppState;
  let listeners; let clock; let tree; let navRef;
  const mountCounts = {};

  beforeEach(() => {
    jest.resetModules();
    Object.keys(mountCounts).forEach((k) => delete mountCounts[k]);
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    global.__mountCounts = mountCounts;
    SCREENS.forEach((name) => {
      jest.doMock(`../../screens/${name}`, () => {
        const ReactLib = require('react');
        const { Text } = require('react-native');
        function Stub() {
          ReactLib.useEffect(() => {
            global.__mountCounts[name] = (global.__mountCounts[name] || 0) + 1;
          }, []);
          return ReactLib.createElement(Text, null, name);
        }
        Stub.displayName = name;
        return { __esModule: true, default: Stub };
      });
    });
    jest.doMock('../FamilyStack', () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      return { __esModule: true, default: () => ReactLib.createElement(Text, null, 'FamilyStack') };
    });
    jest.doMock('../../components/capture/CaptureFab', () => ({ __esModule: true, default: () => null }));
    jest.doMock('../../context/AuthContext', () => ({
      useAuth: () => ({ isAuthenticated: true, isLoading: false, accessToken: 'test-token', logout: jest.fn() }),
    }));
    // 054's first-open privacy questions: nothing due unless a test says so. The place check is
    // 054's own concern (usePlaceRuleCheck.test.js) and is a no-op here.
    global.__privacyDue = [];
    jest.doMock('../../services/PrivacyChoicesService', () => ({
      getPrivacy: jest.fn(async () => ({ due: global.__privacyDue })),
      setFindability: jest.fn(async () => ({ due: [] })),
      setLivesIn: jest.fn(async () => ({ due: [] })),
      setHiddenDetails: jest.fn(async () => ({ due: [] })),
      getPlaces: jest.fn(async () => []),
      locationCheck: jest.fn(async () => ({ due: [] })),
    }));
    jest.doMock('../../hooks/usePlaceRuleCheck', () => ({ usePlaceRuleCheck: () => {} }));
    // Capture the container's ref so the test can navigate and read the current route.
    jest.doMock('@react-navigation/native', () => {
      const actual = jest.requireActual('@react-navigation/native');
      return {
        ...actual,
        useNavigationContainerRef: () => {
          const ref = actual.useNavigationContainerRef();
          global.__navRef = ref;
          return ref;
        },
      };
    });

    ({ AppState } = require('react-native'));
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, fn) => {
      if (event === 'change') listeners.push(fn);
      return { remove: () => { listeners = listeners.filter((l) => l !== fn); } };
    });
    clock = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => clock);

    AppNavigator = require('../AppNavigator').default;
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
    tree = null;
    jest.restoreAllMocks();
    delete global.__mountCounts;
    delete global.__navRef;
    delete global.__privacyDue;
  });

  const emit = async (next) => { await act(async () => { listeners.forEach((fn) => fn(next)); }); };
  const awayFor = async (ms) => { await emit('background'); clock += ms; await emit('active'); };

  it('remounts the screens on the same route after more than 20 hours, idle', async () => {
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    navRef = global.__navRef;
    await act(async () => { navRef.navigate('Profile'); });
    expect(mountCounts.ProfileScreen).toBe(1);

    await awayFor(21 * HOUR);

    expect(mountCounts.ProfileScreen).toBe(2);
    expect(mountCounts.HomeScreen).toBe(2);
    expect(global.__navRef.getCurrentRoute().name).toBe('Profile');
  });

  it('does not remount while Capture is open, and does after it is closed', async () => {
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    navRef = global.__navRef;
    await act(async () => { navRef.navigate('Capture', { mode: 'new' }); });

    await awayFor(21 * HOUR);
    expect(mountCounts['capture/CaptureScreen']).toBe(1);
    expect(mountCounts.HomeScreen).toBe(1);

    await act(async () => { navRef.goBack(); });
    await awayFor(60 * 1000);
    expect(mountCounts.HomeScreen).toBe(2);
  });

  // Answering the first-open privacy questions is writing: the questions sit over the app, and a
  // remount underneath would reset where she lands after the last answer. Skip it, retry later.
  it('does not remount while the first-open privacy questions are showing, and does after they are answered', async () => {
    global.__privacyDue = ['findability'];
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    const ChoiceQuestionScreen = require('../../screens/PrivacyQuestions/ChoiceQuestionScreen').default;
    const question = tree.root.findByType(ChoiceQuestionScreen);

    await awayFor(21 * HOUR);
    expect(mountCounts.HomeScreen).toBe(1);

    await act(async () => { await question.props.onChoose('everyone'); });
    expect(tree.root.findAllByType(ChoiceQuestionScreen)).toHaveLength(0);
    await awayFor(60 * 1000);
    expect(mountCounts.HomeScreen).toBe(2);
  });

  it('a return under 20 hours remounts nothing', async () => {
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    await awayFor(19 * HOUR);
    expect(mountCounts.HomeScreen).toBe(1);
  });
});
