/**
 * 088 T018 (US2, FR-007, FR-016, FR-017, research R2) -- Requests inside the Family tab, proven with
 * the real navigators: the real `AppNavigator` (bottom tabs, root stack) holding the real
 * `FamilyStack`, the real Family stub (`screenStyles/screens/family`), the real `FamilyScreen` with
 * the real `NewFamilyView`, and the real `NewRequestsScreen` with its real hooks and the real
 * `RequestsService` (only `fetch` is stood in, so its `waitingChanged` / `familyChanged` signals are
 * the production ones).
 *
 * Stood in: the other leaf screens (as in `AppNavigator.screenStyles.test.js`), the Hub services the
 * Family screen reads, and `JournalScreen`. The real Journal screen needs the local database, the
 * journal API and media modules; its stand-in does exactly what `JournalScreen.js` does for an
 * `openMemory` request (the effect keyed on `entryId` + `requestedAt` stores `returnTo || 'Timeline'`,
 * and the detail view's Back clears the parameter and calls `navigation.navigate(returnTo)`), so
 * the navigation that Back performs is the production call, run through the real navigators.
 *
 * Android Back is pressed through `BackHandler`: every `hardwareBackPress` listener registered is
 * kept, and a press runs them newest first until one handles it -- what Android does -- so the
 * real `NavigationContainer` listener (and any screen's own) decides.
 */
jest.setTimeout(60000);

const STUBBED_SCREENS = [
  'HomeScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FriendsScreen', 'PlacesScreen',
  'TimelineScreen', 'ProfileScreen', 'SettingsScreen', 'DeleteAccountScreen', 'ImportScreen',
  'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
  'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen', 'RequestsScreen',
];

const USER = { id: 'u-1', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null };
const HEAD = {
  id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-1', isMe: true,
  spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
  children: [{ id: 'c1', name: 'Zain Naser', avatar: null, linkedUserId: null }],
  linksDown: false,
};
const FAMILY_TREE = {
  branch: { branches: [HEAD] },
  list: { families: [] },
  people: { people: [{ id: 'me', name: 'Hamid Naser', isMe: true }, { id: 'sp', name: 'Sarah Naser' }] },
  unplaced: [],
  truncated: false,
};
const REQ = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u-lina', name: 'Lina Haddad' }, theirWord: 'Parent' };
const SENT = { id: 'x1', type: 'request', kind: 'family' };
const MEMQ = { id: 'm1', status: 'pending', requestedBy: { id: 'u-sarah', name: 'Sarah Nasser' }, placeId: 'p1', placeName: 'Lenexa' };
const ANSWERED = { id: 'q1', status: 'fulfilled', answerEntryId: 'e9', requestedTo: { name: 'Mona' }, placeName: 'Lenexa' };

describe('088 T018: Requests inside the Family tab, real navigators', () => {
  let React;
  let create;
  let act;
  let tree;
  let server; // what the stood-in fetch answers
  let FamilyService;
  let FamilyOfferService;
  let AsyncStorage;
  let backListeners;

  function mockLeafScreens() {
    ['home', 'journal', 'friends', 'timeline', 'events'].forEach((id) => {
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
    // JournalScreen's openMemory path, exactly as JournalScreen.js runs it (see the file comment).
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
    jest.doMock('../../../services/FamilyService', () => ({
      getFamilyTree: jest.fn(async () => FAMILY_TREE),
      getJoins: jest.fn(async () => []),
      settledJoinIds: () => new Map(),
      getFamilyAccess: jest.fn(async () => ({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null })),
      getFamilyOf: jest.fn(async () => ({ status: 'cannotCheck' })),
      getEveryone: jest.fn(async () => []),
      getMemoryCounts: jest.fn(async () => ({})),
      getSuggestions: jest.fn(async () => ({ toAnswer: [], sent: [] })),
      acceptSuggestion: jest.fn(),
      declineSuggestion: jest.fn(),
      answerProbable: jest.fn(),
    }));
    jest.doMock('../../../services/FamilyOfferService', () => ({
      getFamilyOffers: jest.fn(async () => []),
      refreshLocalMemories: jest.fn(),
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
      if (/\/family\/invitations\/[^/]+\/respond$/.test(url)) return reply(200, { status: 'connected' });
      if (/\/requests\/[^/]+\/withdraw$/.test(url)) return reply(204, null);
      if (/\/blocks\/[^/]+$/.test(url)) return reply(204, null);
      if (/\/family\?status=Accepted$/.test(url)) return reply(200, { links: [] });
      return reply(200, {});
    });
  }

  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    server = { waitingCount: 1, waiting: [REQ], sent: [SENT], received: [], sentMemory: [], calls: [] };
    // (fetch is installed in mount(): requiring react-native afresh puts its own fetch back.)
    mockLeafScreens();
    mockServices();

    // Android's BackHandler: listeners kept, a press runs them newest first until one handles it.
    backListeners = [];
    const { BackHandler } = require('react-native');
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
      const entry = { event, handler };
      backListeners.push(entry);
      return { remove: () => { backListeners = backListeners.filter((e) => e !== entry); } };
    });

    const { ScreenStylesService } = require('../../../services/ScreenStylesService');
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'family' ? 'new' : 'classic'));
    FamilyService = require('../../../services/FamilyService');
    FamilyOfferService = require('../../../services/FamilyOfferService');
    const storage = require('@react-native-async-storage/async-storage');
    AsyncStorage = storage.default ?? storage;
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

  const tabBar = () => tree.root.findAll((n) => n.type === require('@react-navigation/bottom-tabs').BottomTabBar
    || n.type === require('../../frame/NewTabBar').NewTabBar)[0]; // 102 T022: the New bar on a New screen
  const focusedTab = () => { const { state } = tabBar().props; return state.routes[state.index].name; };
  /** The Family tab's own stack, as the tab bar's state holds it. */
  const familyStack = () => {
    const family = tabBar().props.state.routes.find((r) => r.name === 'Family');
    return family.state ? family.state.routes.map((r) => r.name) : ['FamilyHome'];
  };
  const familyTop = () => familyStack()[familyStack().length - 1];

  async function goToFamily() {
    await act(async () => { tabBar().props.navigation.navigate('Family'); });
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
  const familyScreens = () => tree.root.findAllByType(require('../../../screens/FamilyScreen').default);
  const familyHome = () => familyScreens().find((n) => n.props.route?.name === 'FamilyHome');

  const requestsIcon = () => pressables(familyHome(), (n) => n.props.testID === 'round-icon-button'
    && /^Requests/.test(n.props.accessibilityLabel || ''))[0];
  const badgeText = () => {
    const badges = familyHome().findAll((n) => typeof n.type === 'string' && n.props.testID === 'round-icon-button-badge');
    if (badges.length === 0) return null;
    const { Text } = require('react-native');
    return [].concat(badges[0].findAllByType(Text)[0].props.children).join('');
  };
  const selectedTab = () => {
    const tabs = familyHome().findAll((n) => typeof n.props.onPress === 'function' && typeof n.type !== 'string'
      && /^underline-tab-(me|members)$/.test(n.props.testID || '') && n.props.accessibilityState?.selected);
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
    expect(familyTop()).toBe('NewRequests');
  }

  const callsTo = (pattern) => server.calls.filter((c) => pattern.test(c)).length;

  // ---- tests ---------------------------------------------------------------------------------

  it('the round Requests icon opens NewRequests inside the Family tab, with Family still highlighted', async () => {
    await mount();
    await goToFamily();
    expect(familyScreens().length).toBeGreaterThan(0);
    expect(familyHome().props.newLook).toBeDefined();
    expect(badgeText()).toBe('1');

    await openRequests();

    expect(newRequests()).toHaveLength(1);
    expect(requestsPage().props.route.params).toEqual({ returnTab: 'Family' });
    expect(focusedTab()).toBe('Family');
    expect(familyStack()).toEqual(['FamilyHome', 'NewRequests']);
    // The classic root-stack Requests screen is not what opened.
    expect(tree.root.findAllByType(require('../../../screens/RequestsScreen').default)).toHaveLength(0);
  });

  it.each([
    ['Branch', 'the arrow', 'me'],
    ['Everyone', 'the arrow', 'members'],
    ['Branch', 'Android Back', 'me'],
    ['Everyone', 'Android Back', 'members'],
  ])('from %s, %s returns to the same Family tab', async (_label, how, tabId) => {
    await mount();
    await goToFamily();
    await press(byTestId(familyHome(), `underline-tab-${tabId}`));
    expect(selectedTab()).toBe(tabId);

    await openRequests();
    if (how === 'the arrow') await press(backArrow());
    else expect(await pressAndroidBack()).toBe(true);

    expect(newRequests()).toHaveLength(0);
    expect(familyStack()).toEqual(['FamilyHome']);
    expect(focusedTab()).toBe('Family');
    expect(selectedTab()).toBe(tabId);
  });

  it('after an answer: Branch reads the tree again, the badge drops, and on return Everyone and offers read again', async () => {
    await mount();
    await goToFamily();
    await press(byTestId(familyHome(), 'underline-tab-members'));
    expect(badgeText()).toBe('1');
    await openRequests();

    const treeReads = FamilyService.getFamilyTree.mock.calls.length;
    const everyoneReads = FamilyService.getEveryone.mock.calls.length;
    const offerReads = FamilyOfferService.getFamilyOffers.mock.calls.length;
    const summaryReads = callsTo(/summary$/);

    // Confirm Lina's family request with a word: the real RequestsService signals both changes.
    server.waitingCount = 0;
    server.waiting = [];
    const page = requestsPage();
    await press(byTestId(page, 'request-word-r1'));
    const option = pressables(page, (n) => /^request-option-r1-(?!else)/.test(n.props.testID || ''))[0];
    await press(option);
    await press(byTestId(page, 'request-confirm-r1'), 400); // past the 300 ms familyChanged debounce

    expect(callsTo(/^POST \/family\/invitations\/r1\/respond$/)).toBe(1);
    expect(FamilyService.getFamilyTree.mock.calls.length).toBeGreaterThan(treeReads); // Branch
    expect(callsTo(/summary$/)).toBeGreaterThan(summaryReads); // badge (waitingChanged)
    expect(badgeText()).toBeNull();

    await press(backArrow());
    expect(FamilyService.getEveryone.mock.calls.length).toBeGreaterThan(everyoneReads); // Everyone
    expect(FamilyOfferService.getFamilyOffers.mock.calls.length).toBeGreaterThan(offerReads); // offers
    expect(badgeText()).toBeNull();
  });

  it('after a withdrawal: on return the badge, Everyone and offers read again', async () => {
    await mount();
    await goToFamily();
    await press(byTestId(familyHome(), 'underline-tab-members'));
    await openRequests();

    const everyoneReads = FamilyService.getEveryone.mock.calls.length;
    const offerReads = FamilyOfferService.getFamilyOffers.mock.calls.length;

    await press(byTestId(requestsPage(), 'underline-tab-sent'));
    server.sent = [];
    server.waitingCount = 3;
    const summaryReads = callsTo(/summary$/);
    await press(byTestId(requestsPage(), 'sent-withdraw-x1'));
    expect(callsTo(/^POST \/requests\/x1\/withdraw$/)).toBe(1);

    await press(backArrow());
    expect(callsTo(/summary$/)).toBeGreaterThan(summaryReads); // badge reads on focus
    expect(badgeText()).toBe('3');
    expect(FamilyService.getEveryone.mock.calls.length).toBeGreaterThan(everyoneReads);
    expect(FamilyOfferService.getFamilyOffers.mock.calls.length).toBeGreaterThan(offerReads);
  });

  it('after a block: the saved tree is forgotten, the badge drops, and on return Everyone and offers read again', async () => {
    await mount();
    await goToFamily();
    await press(byTestId(familyHome(), 'underline-tab-members'));
    expect(badgeText()).toBe('1');
    await openRequests();

    const everyoneReads = FamilyService.getEveryone.mock.calls.length;
    const offerReads = FamilyOfferService.getFamilyOffers.mock.calls.length;
    const { FAMILY_TREE_CACHE_KEY } = require('../../../services/familyTreeCache');
    AsyncStorage.removeItem.mockClear();

    server.waitingCount = 0;
    server.waiting = [];
    const page = requestsPage();
    await press(pressables(page.findByProps({ testID: 'request-card-r1' }), (n) => n.props.testID === 'new-person-dots')[0]);
    await press(byTestId(page, 'request-block-row'));
    await press(byTestId(page, 'request-block-confirm'));

    expect(callsTo(/^POST \/blocks\/u-lina$/)).toBe(1);
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(FAMILY_TREE_CACHE_KEY);
    expect(badgeText()).toBeNull(); // waitingChanged

    await press(backArrow());
    expect(FamilyService.getEveryone.mock.calls.length).toBeGreaterThan(everyoneReads);
    expect(FamilyOfferService.getFamilyOffers.mock.calls.length).toBeGreaterThan(offerReads);
  });

  it('"Answer" opens PlaceMemory with today\'s params, and Back returns to NewRequests in the Family tab', async () => {
    server.received = [MEMQ];
    await mount();
    await goToFamily();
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
    expect(focusedTab()).toBe('Family');
    expect(familyTop()).toBe('NewRequests');
    expect(newRequests()).toHaveLength(1);
  });

  it('"Open" on an answered question, then Back in the journal, lands on NewRequests with Family highlighted', async () => {
    server.sentMemory = [ANSWERED];
    await mount();
    await goToFamily();
    await openRequests();
    await press(byTestId(requestsPage(), 'underline-tab-sent'));

    await press(byTestId(requestsPage(), 'sent-memory-open-q1'));
    expect(focusedTab()).toBe('Journal');
    const JournalScreen = require('../../../screens/JournalScreen').default;
    const { openMemory } = tree.root.findByType(JournalScreen).props.route.params;
    expect(openMemory).toEqual({ entryId: 'e9', returnTo: 'Family', requestedAt: expect.any(Number) });

    await press(byTestId(tree.root, 'journal-detail-back'));

    expect(focusedTab()).toBe('Family');
    expect(familyStack()).toEqual(['FamilyHome', 'NewRequests']);
    expect(newRequests()).toHaveLength(1);
    // Journal's parameter was cleared, so returning to Journal later does not reopen the memory.
    expect(tree.root.findByType(JournalScreen).props.route.params?.openMemory).toBeUndefined();
  });

  it('Requests reached from Home is still the Classic Requests screen', async () => {
    await mount();
    const HomeScreen = require('../../../screens/HomeScreen').default;
    const RequestsScreen = require('../../../screens/RequestsScreen').default;
    const home = tree.root.findAllByType(HomeScreen)[0];
    await act(async () => { home.props.navigation.navigate('Requests'); });
    await settle();

    expect(tree.root.findAllByType(RequestsScreen)).toHaveLength(1);
    expect(newRequests()).toHaveLength(0);
  });
});
