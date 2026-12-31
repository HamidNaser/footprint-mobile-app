/**
 * 092 T010 (US2, FR-013, FR-016, SC-006) -- Requests inside the Friends tab, proven with the real
 * navigators, as 088's `familyRequests.test.js` proves them for Family: the real `AppNavigator`
 * (bottom tabs, root stack) holding the real `FriendsStack`, the real Friends stub
 * (`screenStyles/screens/friends`), the real `FriendsScreen` with the real `NewFriendsView`, and the
 * real `NewRequestsScreen` with its real hooks and the real `RequestsService` (only `fetch` is stood
 * in). The real Family stub is in the registry too, with Family set to Classic, and no
 * `FamilyViewProvider` is anywhere above the Friends tab.
 *
 * Stood in: the other leaf screens, the friends read (`SocialService.getFriends`), the Hub's memory
 * questions, and `JournalScreen` -- its stand-in does exactly what `JournalScreen.js` does for an
 * `openMemory` request (stores `returnTo || 'Timeline'`; the detail view's Back clears the
 * parameter and calls `navigation.navigate(returnTo)`), so Back's navigation is the production call,
 * run through the real navigators. `JournalScreen.js` itself is not edited.
 *
 * Android Back is pressed through `BackHandler`: every `hardwareBackPress` listener is kept, and a
 * press runs them newest first until one handles it -- what Android does.
 */
jest.setTimeout(60000);

const STUBBED_SCREENS = [
  'HomeScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen', 'PlacesScreen',
  'TimelineScreen', 'ProfileScreen', 'SettingsScreen', 'DeleteAccountScreen', 'ImportScreen',
  'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
  'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen', 'RequestsScreen',
];

const USER = { id: 'u-1', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null };
const PRIYA = { id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', birthday: null, education: 'MIT', work: 'Microsoft' };
const OMAR = { id: 'u-omar', name: 'Omar Saleh', avatar: null, location: 'Amman', birthday: null, education: 'MIT', work: null };
const FRIEND_REQ = { id: 'f1', type: 'request', kind: 'friend', from: { userId: 'u-omar', name: 'Omar Saleh' } };
const FAMILY_REQ = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u-lina', name: 'Lina Haddad' }, theirWord: 'Parent' };
const MEMQ = { id: 'm1', status: 'pending', requestedBy: { id: 'u-sarah', name: 'Sarah Nasser' }, placeId: 'p1', placeName: 'Lenexa' };
const ANSWERED = { id: 'q1', status: 'fulfilled', answerEntryId: 'e9', requestedTo: { name: 'Mona' }, placeName: 'Lenexa' };

describe('092 T010: Requests inside the Friends tab, real navigators', () => {
  let React;
  let create;
  let act;
  let tree;
  let server; // what the stood-in fetch and friends read answer
  let SocialService;
  let backListeners;

  function mockLeafScreens() {
    // The Family stub stays real (in the registry) but Family is chosen Classic below.
    ['home', 'journal', 'timeline', 'events'].forEach((id) => {
      jest.doMock(`../../screens/${id}`, () => ({ __esModule: true, default: null }));
    });
    STUBBED_SCREENS.forEach((name) => {
      jest.doMock(`../../../screens/${name}`, () => {
        const ReactLib = require('react');
        const { Text } = require('react-native');
        const Stub = () => ReactLib.createElement(Text, { style: { color: 'black' } }, name);
        Stub.displayName = name;
        return { __esModule: true, default: Stub };
      });
    });
    jest.doMock('../../../screens/JournalScreen', () => {
      const ReactLib = require('react');
      const { Pressable, Text } = require('react-native');
      function JournalScreen({ navigation, route }) {
        const [returnTo, setReturnTo] = ReactLib.useState(null);
        const requested = route?.params?.openMemory;
        ReactLib.useEffect(() => {
          if (!requested?.entryId) return;
          setReturnTo(requested.returnTo || 'Timeline');
          // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [requested?.entryId, requested?.requestedAt]);
        if (returnTo) {
          return ReactLib.createElement(Pressable, {
            testID: 'journal-detail-back',
            onPress: () => {
              const destination = returnTo;
              setReturnTo(null);
              navigation.setParams?.({ openMemory: undefined });
              navigation.navigate(destination);
            },
          }, ReactLib.createElement(Text, { style: { color: 'black' } }, `detail ${requested?.entryId}`));
        }
        return ReactLib.createElement(Text, { style: { color: 'black' } }, 'JournalScreen');
      }
      JournalScreen.displayName = 'JournalScreen';
      return { __esModule: true, default: JournalScreen };
    });
  }

  function mockServices() {
    jest.doMock('../../../context/AuthContext', () => ({
      useAuth: () => ({ isAuthenticated: true, isLoading: false, user: USER, accessToken: 'tok' }),
    }));
    jest.doMock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
    jest.doMock('../../../services/SocialService', () => ({
      getFriends: jest.fn(async () => server.friends),
    }));
    jest.doMock('../../../services/MemoryQuestionsService', () => ({
      getReceivedMemoryQuestions: jest.fn(async () => server.received),
      getSentMemoryQuestions: jest.fn(async () => server.sentMemory),
      updateMemoryQuestion: jest.fn(async () => ({})),
    }));
  }

  /** The Users API, as `RequestsService` reads it through `fetch`. */
  function fakeFetch() {
    return jest.fn(async (url, options = {}) => {
      const method = options.method || 'GET';
      const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
      server.calls.push(`${method} ${url.replace(/^.*\/users\/me/, '')}`);
      if (/\/requests\/summary$/.test(url)) return reply(200, { waitingCount: server.waitingCount });
      if (/\/requests\/waiting$/.test(url)) return reply(200, server.waiting);
      if (/\/requests\/sent$/.test(url)) return reply(200, server.sent);
      if (/\/requests\/declined$/.test(url)) return reply(200, []);
      if (/\/friends\/requests\/[^/]+\/respond$/.test(url)) return reply(200, { status: 'connected' });
      if (/\/family\/invitations\/[^/]+\/respond$/.test(url)) return reply(200, { status: 'connected' });
      if (/\/family\?status=Accepted$/.test(url)) return reply(200, { links: [] });
      return reply(200, {});
    });
  }

  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    server = {
      waitingCount: 2, waiting: [FRIEND_REQ, FAMILY_REQ], sent: [], received: [], sentMemory: [], friends: [PRIYA], calls: [],
    };
    mockLeafScreens();
    mockServices();

    backListeners = [];
    const { BackHandler } = require('react-native');
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
      const entry = { event, handler };
      backListeners.push(entry);
      return { remove: () => { backListeners = backListeners.filter((e) => e !== entry); } };
    });

    const { ScreenStylesService } = require('../../../services/ScreenStylesService');
    // New Friends; Family is Classic.
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'friends' ? 'new' : 'classic'));
    SocialService = require('../../../services/SocialService');
    jest.spyOn(console, 'log').mockImplementation(() => {});
    tree = null;
  });

  afterEach(async () => {
    if (tree) await act(async () => { tree.unmount(); });
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  // ---- helpers -------------------------------------------------------------------------------

  const settle = async (ms = 0) => {
    await act(async () => {
      if (ms) await new Promise((resolve) => setTimeout(resolve, ms));
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
  };

  async function mount() {
    const AppNavigator = require('../../../navigation/AppNavigator').default;
    global.fetch = fakeFetch();
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    await settle();
  }

  const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
  const textsIn = (root) => root.findAllByType(require('react-native').Text).map(textOf);

  const tabBar = () => tree.root.findAll((n) => n.type === require('@react-navigation/bottom-tabs').BottomTabBar
    || n.type === require('../../frame/NewTabBar').NewTabBar)[0]; // 102 T022: the New bar on a New screen
  const focusedTab = () => { const { state } = tabBar().props; return state.routes[state.index].name; };
  const friendsStack = () => {
    const friends = tabBar().props.state.routes.find((r) => r.name === 'Friends');
    return friends.state ? friends.state.routes.map((r) => r.name) : ['FriendsHome'];
  };
  const friendsTop = () => friendsStack()[friendsStack().length - 1];

  async function goToFriends() {
    await act(async () => { tabBar().props.navigation.navigate('Friends'); });
    await settle();
  }

  const pressables = (root, pred) => root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.type !== 'string' && pred(n));
  const byTestId = (root, id) => pressables(root, (n) => n.props.testID === id)[0];
  const press = async (node, ms = 0) => {
    expect(node).toBeTruthy();
    await act(async () => { node.props.onPress(); });
    await settle(ms);
  };

  const newRequests = () => tree.root.findAllByType(require('../../../screens/NewRequestsScreen').default);
  const requestsPage = () => newRequests()[0];
  const friendsHome = () => tree.root.findAllByType(require('../../../screens/FriendsScreen').default)
    .find((n) => n.props.route?.name === 'FriendsHome');
  const newFriends = () => friendsHome().findByType(require('../NewFriendsView').default);

  const requestsIcon = () => pressables(friendsHome(), (n) => n.props.testID === 'round-icon-button'
    && /^Requests/.test(n.props.accessibilityLabel || ''))[0];
  const selectedTab = () => {
    const tabs = friendsHome().findAll((n) => typeof n.props.onPress === 'function' && typeof n.type !== 'string'
      && /^underline-tab-(list|tree)$/.test(n.props.testID || '') && n.props.accessibilityState?.selected);
    return tabs[0]?.props.testID.replace('underline-tab-', '');
  };
  const backArrow = () => pressables(requestsPage(), (n) => n.props.accessibilityLabel === 'Back')[0];

  const pressAndroidBack = async () => {
    let handled = false;
    await act(async () => {
      const listeners = backListeners.filter((e) => e.event === 'hardwareBackPress').reverse();
      for (const { handler } of listeners) {
        if (handler()) { handled = true; break; }
      }
    });
    await settle();
    return handled;
  };

  async function openRequests() {
    await press(requestsIcon());
    expect(friendsTop()).toBe('NewRequests');
  }

  const callsTo = (pattern) => server.calls.filter((c) => pattern.test(c)).length;

  // ---- tests ---------------------------------------------------------------------------------

  it('Requests opens inside the Friends tab: title, every kind, today\'s friend line, Confirm / Decline', async () => {
    server.received = [MEMQ];
    await mount();
    await goToFriends();
    expect(newFriends()).toBeTruthy();

    await openRequests();

    expect(newRequests()).toHaveLength(1);
    expect(requestsPage().props.route.params).toEqual({ returnTab: 'Friends' });
    expect(focusedTab()).toBe('Friends');
    expect(friendsStack()).toEqual(['FriendsHome', 'NewRequests']);
    expect(tree.root.findAllByType(require('../../../screens/RequestsScreen').default)).toHaveLength(0);
    // No FamilyViewProvider above the page, and Family is Classic: the Family tab is not even mounted.
    expect(tree.root.findAllByType(require('../../../screens/FamilyScreen').default)).toHaveLength(0);

    const page = requestsPage();
    const texts = textsIn(page);
    expect(texts).toContain('Requests');
    // Not filtered to friends: the friend request, the family request and the Hub question all show.
    expect(page.findAll((n) => n.props.testID === 'request-card-f1').length).toBeGreaterThan(0);
    expect(page.findAll((n) => n.props.testID === 'request-card-r1').length).toBeGreaterThan(0);
    expect(byTestId(page, 'memory-question-answer-m1')).toBeTruthy();
    expect(texts).toContain('Omar wants to be friends.');
    const { requestLine } = require('../../../components/requests/requestsWording');
    expect(requestLine('Omar Saleh', 'friend')).toBe('Omar wants to be friends.'); // today's friend wording
    expect(texts).toContain(requestLine('Lina Haddad', 'family', 'Parent')); // the family request too

    const card = page.find((n) => n.props.testID === 'request-card-f1' && typeof n.type === 'string');
    expect(textsIn(byTestId(card, 'request-confirm-f1'))).toContain('Confirm');
    expect(textsIn(byTestId(card, 'request-decline-f1'))).toContain('Decline');
  });

  it.each([
    ['List', 'the arrow', 'list'],
    ['Tree', 'the arrow', 'tree'],
    ['List', 'Android Back', 'list'],
    ['Tree', 'Android Back', 'tree'],
  ])('from %s, %s returns to the same Friends tab with the bottom bar on Friends', async (_label, how, tabId) => {
    await mount();
    await goToFriends();
    await press(byTestId(friendsHome(), `underline-tab-${tabId}`));
    expect(selectedTab()).toBe(tabId);

    await openRequests();
    if (how === 'the arrow') await press(backArrow());
    else expect(await pressAndroidBack()).toBe(true);

    expect(newRequests()).toHaveLength(0);
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(focusedTab()).toBe('Friends');
    expect(selectedTab()).toBe(tabId);
  });

  it('after confirming a friend request, going back reads the friends again and the new friend appears', async () => {
    await mount();
    await goToFriends();
    expect(textsIn(friendsHome())).toContain('Priya Shah');
    expect(textsIn(friendsHome())).not.toContain('Omar Saleh');
    await openRequests();

    server.waitingCount = 1;
    server.waiting = [FAMILY_REQ];
    server.friends = [PRIYA, OMAR];
    const reads = SocialService.getFriends.mock.calls.length;
    const summaryReads = callsTo(/summary$/);

    await press(byTestId(requestsPage(), 'request-confirm-f1'), 50);
    expect(callsTo(/^POST \/friends\/requests\/f1\/respond$/)).toBe(1);
    expect(callsTo(/summary$/)).toBeGreaterThan(summaryReads); // the badge's count (waitingChanged)

    await press(backArrow());
    expect(focusedTab()).toBe('Friends');
    expect(SocialService.getFriends.mock.calls.length).toBeGreaterThan(reads);
    expect(textsIn(friendsHome())).toContain('Omar Saleh');
  });

  it('"Answer" opens PlaceMemory, and Back returns to NewRequests in the Friends tab', async () => {
    server.received = [MEMQ];
    await mount();
    await goToFriends();
    await openRequests();

    await press(byTestId(requestsPage(), 'memory-question-answer-m1'));
    const PlaceMemoryScreen = require('../../../screens/PlaceMemoryScreen').default;
    const placeMemory = tree.root.findByType(PlaceMemoryScreen);
    expect(placeMemory.props.route.params).toEqual({
      place: { id: 'p1', name: 'Lenexa' },
      lockedPerson: { userId: 'u-sarah', name: 'Sarah Nasser' },
      answersRequestId: 'm1',
    });

    await act(async () => { placeMemory.props.navigation.goBack(); });
    await settle();
    expect(tree.root.findAllByType(PlaceMemoryScreen)).toHaveLength(0);
    expect(focusedTab()).toBe('Friends');
    expect(friendsTop()).toBe('NewRequests');
  });

  it('"Open" on an answered question, then Back in the journal, lands on NewRequests with Friends highlighted', async () => {
    server.sentMemory = [ANSWERED];
    await mount();
    await goToFriends();
    await openRequests();
    await press(byTestId(requestsPage(), 'underline-tab-sent'));

    await press(byTestId(requestsPage(), 'sent-memory-open-q1'));
    expect(focusedTab()).toBe('Journal');
    const JournalScreen = require('../../../screens/JournalScreen').default;
    const { openMemory } = tree.root.findByType(JournalScreen).props.route.params;
    expect(openMemory).toEqual({ entryId: 'e9', returnTo: 'Friends', requestedAt: expect.any(Number) });

    await press(byTestId(tree.root, 'journal-detail-back'));

    expect(focusedTab()).toBe('Friends');
    expect(friendsStack()).toEqual(['FriendsHome', 'NewRequests']);
    expect(newRequests()).toHaveLength(1);
    expect(tree.root.findByType(JournalScreen).props.route.params?.openMemory).toBeUndefined();
  });
});
