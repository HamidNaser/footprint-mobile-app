/**
 * 069 T060 (FR-010, FR-011, US3-AS4): `footprint://events/<id>` opens the event screen with that
 * id when signed in; when signed out the id is kept and opened once the person has signed in.
 * What the event screen shows for an unknown id or an event not for the person is that screen's
 * own concern (T076/T077); here the link must arrive at it carrying the id.
 *
 * Leaf screens are stand-ins, as in `AppNavigator.staleLinks.test.js`.
 */

const SCREENS = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FriendsScreen',
  'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen', 'ChangePasswordScreen',
  'HelpScreen', 'RequestsScreen', 'BlockedPeopleScreen', 'DeleteAccountScreen', 'ImportScreen', 'ChoosePhotosScreen',
  'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen', 'AccountDeletionDoneScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen', 'EventGuestsScreen',
  'capture/CaptureScreen', 'PersonProfileScreen', 'MyPrivacyScreen', 'PlaceMemoryScreen',
];

describe('AppNavigator: footprint://events/<id>', () => {
  let React; let create; let act; let AppNavigator; let Linking;
  let urlListeners; let tree; let initialUrl; let AppState; let appStateListeners; let clock;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    SCREENS.forEach((name) => {
      jest.doMock(`../../screens/${name}`, () => {
        const ReactLib = require('react');
        const { Text } = require('react-native');
        function Stub() { return ReactLib.createElement(Text, null, name); }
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
    // A mutable sign-in state: tests flip `global.__auth.isAuthenticated` and re-render.
    global.__auth = { isAuthenticated: true, isLoading: false, deletionScheduled: false };
    jest.doMock('../../context/AuthContext', () => ({
      useAuth: () => ({ ...global.__auth, accessToken: 'test-token', logout: jest.fn() }),
    }));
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

    ({ Linking, AppState } = require('react-native'));
    appStateListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, fn) => {
      if (event === 'change') appStateListeners.push(fn);
      return { remove: () => { appStateListeners = appStateListeners.filter((l) => l !== fn); } };
    });
    clock = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => clock);
    urlListeners = [];
    initialUrl = null;
    jest.spyOn(Linking, 'getInitialURL').mockImplementation(async () => initialUrl);
    jest.spyOn(Linking, 'addEventListener').mockImplementation((event, fn) => {
      if (event === 'url') urlListeners.push(fn);
      return { remove: () => { urlListeners = urlListeners.filter((l) => l !== fn); } };
    });

    // Signed out, React Navigation reports that the link matches no screen (a development-only
    // warning, and the reason the link must be kept: research R4). Anything else still prints.
    const printed = console.error;
    jest.spyOn(console, 'error').mockImplementation((...args) => {
      if (!String(args[0]).includes('was not handled by any navigator')) printed(...args);
    });

    AppNavigator = require('../AppNavigator').default;
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
    tree = null;
    jest.restoreAllMocks();
    delete global.__navRef;
    delete global.__privacyDue;
    delete global.__auth;
  });

  const mount = async () => { await act(async () => { tree = create(React.createElement(AppNavigator)); }); };
  const open = async (url) => { await act(async () => { urlListeners.forEach((fn) => fn({ url })); }); };
  const signIn = async () => {
    global.__auth.isAuthenticated = true;
    await act(async () => { tree.update(React.createElement(AppNavigator)); });
  };
  const route = () => global.__navRef.getCurrentRoute();

  it('opens the event screen with the id when signed in and the app is already open', async () => {
    await mount();
    await open('footprint://events/ev123');
    expect(route().name).toBe('EventDetail');
    expect(route().params.eventId).toBe('ev123');
  });

  it('opens the event screen when the app was started by the link, signed in', async () => {
    initialUrl = 'footprint://events/ev123';
    await mount();
    expect(route().name).toBe('EventDetail');
    expect(route().params.eventId).toBe('ev123');
    // Opened once, not again by the saved-link path: the stack is Home, then the event.
    expect(global.__navRef.getRootState().routes.map((r) => r.name)).toEqual(['MainTabs', 'EventDetail']);
  });

  it('signed out and started by the link: shows sign-in, then opens the event after sign-in', async () => {
    global.__auth.isAuthenticated = false;
    initialUrl = 'footprint://events/ev123';
    await mount();
    expect(route().name).toBe('Login');

    await signIn();
    expect(route().name).toBe('EventDetail');
    expect(route().params.eventId).toBe('ev123');
  });

  it('signed out and the link arrives while the app is open: kept, opened after sign-in', async () => {
    global.__auth.isAuthenticated = false;
    await mount();
    await open('footprint://events/ev9');
    expect(route().name).toBe('Login');

    await signIn();
    expect(route().name).toBe('EventDetail');
    expect(route().params.eventId).toBe('ev9');
  });

  it('keeps the latest link when two arrive before sign-in', async () => {
    global.__auth.isAuthenticated = false;
    await mount();
    await open('footprint://events/first');
    await open('footprint://events/second');
    await signIn();
    expect(route().params.eventId).toBe('second');
  });

  it('opens a kept link once only: a later sign-out and sign-in lands on the normal home', async () => {
    global.__auth.isAuthenticated = false;
    initialUrl = 'footprint://events/ev123';
    await mount();
    await signIn();
    expect(route().name).toBe('EventDetail');

    global.__auth.isAuthenticated = false;
    await act(async () => { tree.update(React.createElement(AppNavigator)); });
    await signIn();
    expect(route().name).not.toBe('EventDetail');
  });

  it('signed out with no link: signing in lands on the normal home', async () => {
    global.__auth.isAuthenticated = false;
    await mount();
    await signIn();
    expect(route().name).not.toBe('EventDetail');
    expect(route().name).not.toBe('Login');
  });

  it('ignores links that are not an event', async () => {
    global.__auth.isAuthenticated = false;
    await mount();
    await open('footprint://settings');
    await open('footprint://events');
    await signIn();
    expect(route().name).not.toBe('EventDetail');
  });

  it('the Invite guests page is a registered stack screen, opened with the event id and guests', async () => {
    await mount();
    await act(async () => { global.__navRef.navigate('EventGuests', { eventId: 'ev1', guests: [] }); });
    expect(route().name).toBe('EventGuests');
    expect(route().params.eventId).toBe('ev1');
  });

  it('a cold start by the link, then a stale-link refresh, shows the event once (no second EventDetail)', async () => {
    initialUrl = 'footprint://events/ev123';
    await mount();
    const names = () => global.__navRef.getRootState().routes.map((r) => r.name);
    expect(names()).toEqual(['MainTabs', 'EventDetail']);

    const emit = async (next) => { await act(async () => { appStateListeners.forEach((fn) => fn(next)); }); };
    await emit('background');
    clock += 21 * 60 * 60 * 1000;
    await emit('active');
    expect(route().name).toBe('EventDetail');
    expect(names()).toEqual(['MainTabs', 'EventDetail']);
  });
});
