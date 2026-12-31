/**
 * 088 T020 (US3, FR-007, FR-011, FR-012, US3-AS3) -- Invite from Family, proven with the real navigators:
 * the real `AppNavigator` holding the real `FamilyStack`, `FamilyScreen` with the real `NewFamilyView`,
 * and the real `NewInviteScreen` with its real hooks and the real `RequestsService` (only `fetch` and
 * the phone's `Share.share` are stood in). Same mounting pattern as `familyRequests.test.js`.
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

describe('088 T020: Invite from Family, real navigators', () => {
  let React;
  let create;
  let act;
  let tree;
  let server;
  let backListeners;
  let shareSpy;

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
    jest.doMock('../../../screens/JournalScreen', () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      const JournalScreen = () => ReactLib.createElement(Text, { style: { color: 'black' } }, 'JournalScreen');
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
      getReceivedMemoryQuestions: jest.fn(async () => []),
      getSentMemoryQuestions: jest.fn(async () => []),
      updateMemoryQuestion: jest.fn(async () => ({})),
    }));
  }

  /** The Users API, as `RequestsService` reads it through `fetch`; every write is kept with its body. */
  function fakeFetch() {
    return jest.fn(async (url, options = {}) => {
      const method = options.method || 'GET';
      const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
      const path = url.replace(/^.*\/users\/me/, '');
      if (method !== 'GET') server.writes.push({ method, path, body: options.body ? JSON.parse(options.body) : null });
      if (/\/requests\/summary$/.test(url)) return reply(200, { waitingCount: 0 });
      if (/\/requests\/(waiting|sent|declined)$/.test(url)) return reply(200, []);
      if (method === 'POST' && /\/family$/.test(url)) return reply(200, server.familyAnswer);
      if (method === 'POST' && /\/invitations\/link$/.test(url)) {
        if (server.linkFails) return reply(429, { code: 'too_many_requests' });
        return reply(200, { code: 'abc', url: 'https://aqrava.test/i/abc', expiresAt: '2027-01-01T00:00:00Z' });
      }
      if (/\/family\?status=Accepted$/.test(url)) return reply(200, { links: [] });
      return reply(200, {});
    });
  }

  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    server = { writes: [], familyAnswer: { status: 'sent' }, linkFails: false };
    mockLeafScreens();
    mockServices();

    backListeners = [];
    const { BackHandler, Share } = require('react-native');
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
      const entry = { event, handler };
      backListeners.push(entry);
      return { remove: () => { backListeners = backListeners.filter((e) => e !== entry); } };
    });
    shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });

    const { ScreenStylesService } = require('../../../services/ScreenStylesService');
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'family' ? 'new' : 'classic'));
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
  const familyRoutes = () => {
    const family = tabBar().props.state.routes.find((r) => r.name === 'Family');
    if (!family.state) throw new Error('the Family tab has no nested stack state yet');
    return family.state.routes;
  };
  const familyStack = () => familyRoutes().map((r) => r.name);
  const topParams = () => familyRoutes()[familyRoutes().length - 1].params;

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
  const type = async (testID, text) => {
    const input = tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onChangeText === 'function')[0];
    await act(async () => { input.props.onChangeText(text); });
    await settle();
  };

  const invitePages = () => tree.root.findAllByType(require('../../../screens/NewInviteScreen').default);
  const invitePage = () => invitePages()[invitePages().length - 1];
  const familyHome = () => tree.root.findAllByType(require('../../../screens/FamilyScreen').default)
    .find((n) => n.props.route?.name === 'FamilyHome');
  const inviteIcon = () => pressables(familyHome(), (n) => n.props.testID === 'round-icon-button'
    && /^Invite family/.test(n.props.accessibilityLabel || ''))[0];
  const backArrow = () => pressables(invitePage(), (n) => n.props.accessibilityLabel === 'Back')[0];
  const textOf = (root) => {
    const { Text } = require('react-native');
    return root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join('|');
  };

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

  async function openInvite() {
    await goToFamily();
    await press(inviteIcon());
    expect(familyTop()).toBe('NewInvite');
  }
  const familyTop = () => familyStack()[familyStack().length - 1];
  const writesTo = (pattern) => server.writes.filter((w) => pattern.test(w.path));

  // ---- tests ---------------------------------------------------------------------------------

  it('the round "Invite family" icon opens NewInvite { kind: family } inside the Family tab, Family still highlighted', async () => {
    await mount();
    await goToFamily();
    await press(inviteIcon());

    expect(invitePages()).toHaveLength(1);
    expect(invitePage().props.route.params).toEqual({ kind: 'family' });
    expect(topParams()).toEqual({ kind: 'family' });
    expect(focusedTab()).toBe('Family');
    expect(familyStack()).toEqual(['FamilyHome', 'NewInvite']);
    const step1 = textOf(invitePage());
    ['Send invitation', 'or', 'Already on Aqrava?', ' Add them by email or ID.', 'This person is my:', 'Cancel', 'Send request']
      .forEach((w) => expect(step1).toContain(w));
    expect(step1.split('|')).toContain('or');
    expect(tree.root.findAll((n) => n.props.placeholder === 'Email or ID').length).toBeGreaterThan(0);
  });

  it('Everyone\'s empty "Add a family member" button also opens NewInvite', async () => {
    await mount();
    await goToFamily();
    await press(pressables(familyHome(), (n) => n.props.testID === 'underline-tab-members')[0]);
    await press(byTestId(familyHome(), 'everyone-add-family'));

    expect(invitePage().props.route.params).toEqual({ kind: 'family' });
    expect(focusedTab()).toBe('Family');
    expect(familyStack()).toEqual(['FamilyHome', 'NewInvite']);
  });

  it('an email request sends the right body, shows the sent message, and Done returns to Family', async () => {
    server.familyAnswer = { status: 'sent', invitation: { url: 'https://aqrava.test/i/zzz' } };
    await mount();
    await openInvite();

    await type('new-invite-identifier', ' lina@example.com ');
    await press(byTestId(invitePage(), 'new-invite-send'));

    const writes = writesTo(/\/family$/);
    expect(writes).toHaveLength(1);
    expect(writes[0].body).toEqual({ relatedUserIdentifier: 'lina@example.com' });
    expect(byTestId(invitePage(), 'new-invite-done')).toBeTruthy();
    expect(textOf(invitePage())).toContain('Request sent');

    await press(byTestId(invitePage(), 'new-invite-done'));
    expect(invitePages()).toHaveLength(0);
    expect(familyStack()).toEqual(['FamilyHome']);
    expect(focusedTab()).toBe('Family');
  });

  it('"Send invitation" on step 1 pushes step 2 as a second entry; Skip posts { kind: family } with no word, shares, and returns to Family', async () => {
    await mount();
    await openInvite();

    await press(byTestId(invitePage(), 'new-invite-send-invitation'));
    expect(familyStack()).toEqual(['FamilyHome', 'NewInvite', 'NewInvite']);
    expect(topParams()).toEqual({ kind: 'family', step: 'link' });
    const step2 = textOf(invitePage()).split('|');
    ['It works once and lasts 7 days. You confirm who opened it before you are connected.',
      'This person is my (optional):', 'Skip', 'Send invitation'].forEach((w) => expect(step2).toContain(w));

    await press(byTestId(invitePage(), 'new-invite-link-skip'));

    const links = writesTo(/\/invitations\/link$/);
    expect(links).toHaveLength(1);
    expect(links[0].body).toEqual({ kind: 'family' });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0][0].message).toContain('https://aqrava.test/i/abc');
    expect(familyStack()).toEqual(['FamilyHome']);
    expect(focusedTab()).toBe('Family');
    expect(invitePages()).toHaveLength(0);
  });

  it('the word picked on step 2 travels with the link, as the one that was pressed', async () => {
    await mount();
    await openInvite();
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));

    await press(byTestId(invitePage(), 'new-invite-link-choice'));
    const option = byTestId(invitePage(), 'new-invite-link-word-Sibling');
    const { Text } = require('react-native');
    const label = [].concat(option.findByType(Text).props.children).join('');
    expect(label).toBe('Sibling');
    await press(option);
    await press(byTestId(invitePage(), 'new-invite-link-send'));

    const links = writesTo(/\/invitations\/link$/);
    expect(links).toHaveLength(1);
    expect(links[0].body).toEqual({ kind: 'family', relationship: 'Sibling' });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(familyStack()).toEqual(['FamilyHome']);
  });

  it('"Something else…" with an own word sends the typed word', async () => {
    await mount();
    await openInvite();
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));

    await press(byTestId(invitePage(), 'new-invite-link-choice'));
    await press(byTestId(invitePage(), 'new-invite-link-word-else'));
    await type('new-invite-link-own-word', '  Godmother ');
    await press(byTestId(invitePage(), 'new-invite-link-send'));

    const links = writesTo(/\/invitations\/link$/);
    expect(links).toHaveLength(1);
    expect(links[0].body).toEqual({ kind: 'family', relationship: 'Other', customLabel: 'Godmother' });
    expect(familyStack()).toEqual(['FamilyHome']);
  });

  it('a dismissed share sheet shows no error and still ends on Family', async () => {
    const { Share } = require('react-native');
    Share.share.mockRejectedValue(new Error('dismissed'));
    await mount();
    await openInvite();
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));
    await press(byTestId(invitePage(), 'new-invite-link-skip'));

    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(tree.root.findAll((n) => /^new-invite-(link-)?failed$/.test(n.props.testID || ''))).toHaveLength(0);
    expect(invitePages()).toHaveLength(0);
    expect(familyStack()).toEqual(['FamilyHome']);
    expect(focusedTab()).toBe('Family');
  });

  it('a link failure stays on step 2 with the error, and shares nothing', async () => {
    server.linkFails = true;
    await mount();
    await openInvite();
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));
    await press(byTestId(invitePage(), 'new-invite-link-skip'));

    expect(tree.root.findAll((n) => n.props.testID === 'new-invite-link-failed').length).toBeGreaterThan(0);
    expect(shareSpy).not.toHaveBeenCalled();
    expect(familyStack()).toEqual(['FamilyHome', 'NewInvite', 'NewInvite']);
  });

  it.each([['the arrow'], ['Android Back']])('%s goes from step 2 to step 1 (typed text kept), then to Family', async (how) => {
    await mount();
    await openInvite();
    await type('new-invite-identifier', 'typed@example.com');
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));
    expect(familyStack()).toEqual(['FamilyHome', 'NewInvite', 'NewInvite']);

    const back = async () => {
      if (how === 'the arrow') await press(backArrow());
      else expect(await pressAndroidBack()).toBe(true);
    };

    await back();
    expect(familyStack()).toEqual(['FamilyHome', 'NewInvite']);
    expect(topParams()).toEqual({ kind: 'family' });
    const field = tree.root.findAll((n) => n.props.testID === 'new-invite-identifier' && typeof n.props.onChangeText === 'function')[0];
    expect(field.props.value).toBe('typed@example.com');
    expect(focusedTab()).toBe('Family');

    await back();
    expect(familyStack()).toEqual(['FamilyHome']);
    expect(invitePages()).toHaveLength(0);
    expect(focusedTab()).toBe('Family');
  });
});
