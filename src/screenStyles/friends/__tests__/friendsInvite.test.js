/**
 * 092 T011 (US3, FR-013, FR-014, FR-015) -- Invite a friend on a full screen, from the Friends tab, proven
 * with the real navigators as 088's `familyInvite.test.js` proves it for Family: the real `AppNavigator`
 * holding the real `FriendsStack`, the real Friends stub (`screenStyles/screens/friends`), the real
 * `FriendsScreen` with the real `NewFriendsView`, and the real `NewInviteScreen` with its real hooks and
 * the real `RequestsService` (only `fetch` and the phone's `Share.share` are stood in). Family is set to
 * Classic, so no Family page or `FamilyViewProvider` is anywhere above the Friends tab.
 *
 * "As today" is the Classic friend invite (`AddSomeoneSheet` / `InviteLinkSheet`, through the same
 * `useAddSomeone` / `useInviteLink` hooks): `{ friendIdentifier }` alone, the sent messages, `Sending…`,
 * `sendErrorText`, `{ kind: 'friend', category? }`, a dismissed share sheet ignored, a link failure shown.
 *
 * Android Back is pressed through `BackHandler`, newest listener first, as in `friendsRequests.test.js`.
 */
jest.setTimeout(60000);

const STUBBED_SCREENS = [
  'HomeScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen', 'PlacesScreen',
  'TimelineScreen', 'ProfileScreen', 'SettingsScreen', 'DeleteAccountScreen', 'ImportScreen',
  'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen', 'StoryBacklogScreen', 'LoginScreen',
  'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen', 'EventFormScreen', 'EventMemoriesScreen',
  'AddEventMemoryScreen', 'PlaceMemoryScreen', 'capture/CaptureScreen', 'RequestsScreen', 'JournalScreen',
];

const USER = { id: 'u-1', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null };
const PRIYA = { id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', birthday: null, education: 'MIT', work: 'Microsoft' };
const TERMS = 'It works once and lasts 7 days. You confirm who opened it before you are connected.';
const CATEGORIES = ['Close friend', 'Work', 'School', 'Childhood', 'Hobby', 'Online'];
const HOUR = 60 * 60 * 1000;

describe('092 T011: Invite a friend from the Friends tab, real navigators', () => {
  let React;
  let create;
  let act;
  let tree;
  let server;
  let backListeners;
  let shareSpy;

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
  }

  function mockServices() {
    jest.doMock('../../../context/AuthContext', () => ({
      useAuth: () => ({ isAuthenticated: true, isLoading: false, user: USER, accessToken: 'tok' }),
    }));
    jest.doMock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
    jest.doMock('../../../services/SocialService', () => ({
      getFriends: jest.fn(async () => [PRIYA]),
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
      if (method === 'POST' && /\/friends$/.test(url)) {
        if (server.friendGate) await server.friendGate;
        if (server.friendFails) return reply(server.friendFails.status, { code: server.friendFails.code });
        return reply(200, server.friendAnswer);
      }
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
    server = { writes: [], friendAnswer: { status: 'sent' }, friendFails: null, friendGate: null, linkFails: false };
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
    // New Friends; Family is Classic.
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
      owner === 'u-1' && screen === 'friends' ? 'new' : 'classic'));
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
  const friendsRoutes = () => {
    const friends = tabBar().props.state.routes.find((r) => r.name === 'Friends');
    return friends.state ? friends.state.routes : [{ name: 'FriendsHome' }];
  };
  const friendsStack = () => friendsRoutes().map((r) => r.name);
  const friendsTop = () => friendsStack()[friendsStack().length - 1];
  const topParams = () => friendsRoutes()[friendsRoutes().length - 1].params;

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
  const field = (testID) => tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onChangeText === 'function')[0];
  const type = async (testID, text) => {
    await act(async () => { field(testID).props.onChangeText(text); });
    await settle();
  };

  const invitePages = () => tree.root.findAllByType(require('../../../screens/NewInviteScreen').default);
  const invitePage = () => invitePages()[invitePages().length - 1];
  const friendsHome = () => tree.root.findAllByType(require('../../../screens/FriendsScreen').default)
    .find((n) => n.props.route?.name === 'FriendsHome');
  const inviteIcon = () => pressables(friendsHome(), (n) => n.props.testID === 'round-icon-button'
    && /^Invite a friend/.test(n.props.accessibilityLabel || ''))[0];
  const backArrow = () => pressables(invitePage(), (n) => n.props.accessibilityLabel === 'Back')[0];
  const textsOf = (root) => {
    const { Text } = require('react-native');
    return root.findAllByType(Text).map((t) => [].concat(t.props.children).filter((c) => typeof c === 'string').join(''));
  };
  const sendButton = () => byTestId(invitePage(), 'new-invite-send');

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
    await goToFriends();
    await press(inviteIcon());
    expect(friendsTop()).toBe('NewInvite');
  }
  async function openStep2() {
    await openInvite();
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));
    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite', 'NewInvite']);
  }
  const writesTo = (pattern) => server.writes.filter((w) => pattern.test(w.path));

  // ---- step 1 ----------------------------------------------------------------------------------

  it('the round "Invite a friend" icon opens NewInvite { kind: friend } inside the Friends tab, with step 1\'s texts', async () => {
    await mount();
    await openInvite();

    expect(invitePages()).toHaveLength(1);
    expect(invitePage().props.route.params).toEqual({ kind: 'friend' });
    expect(topParams()).toEqual({ kind: 'friend' });
    expect(focusedTab()).toBe('Friends');
    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite']);
    expect(tree.root.findAllByType(require('../../../screens/FamilyScreen').default)).toHaveLength(0);

    const texts = textsOf(invitePage());
    ['Invite a friend', 'Send invitation', 'or', 'Already on Aqrava?', 'Email or ID', 'Cancel', 'Send request']
      .forEach((w) => expect(texts).toContain(w));
    // "**Already on Aqrava?** Add them by email or ID." -- one sentence, its first words in bold.
    const { Text, StyleSheet } = require('react-native');
    const bold = invitePage().findAllByType(Text).find((t) => t.props.children === 'Already on Aqrava?');
    expect(StyleSheet.flatten(bold.props.style).fontWeight).toBe('700');
    const sentence = bold.parent.parent; // the Text holding the bold heading and the rest
    expect(sentence.type).toBe(Text);
    expect([].concat(sentence.props.children).filter((c) => typeof c === 'string')).toEqual([' Add them by email or ID.']);
    expect(texts.join('|')).not.toMatch(/This person is my/);
    expect(tree.root.findAll((n) => n.props.testID === 'new-invite-word')).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.placeholder === 'Email or ID').length).toBeGreaterThan(0);
    // The wide "Send invitation" sits above "or", which sits above the request form.
    const order = ['Send invitation', 'or', 'Already on Aqrava?', 'Email or ID', 'Cancel', 'Send request'].map((w) => texts.indexOf(w));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('"Send request" is off while the field is blank (or only spaces), and on once something is typed', async () => {
    await mount();
    await openInvite();

    expect(sendButton().props.disabled).toBe(true);
    await press(sendButton());
    expect(writesTo(/\/friends$/)).toHaveLength(0);

    await type('new-invite-identifier', '   ');
    expect(sendButton().props.disabled).toBe(true);

    await type('new-invite-identifier', 'FP-9');
    expect(sendButton().props.disabled).toBe(false);
  });

  it('an ID request posts only { friendIdentifier }, shows "Sending…" meanwhile, then "Request sent." and Done returns to Friends', async () => {
    let open;
    server.friendGate = new Promise((resolve) => { open = resolve; });
    await mount();
    await openInvite();

    await type('new-invite-identifier', '  FP-9 ');
    await press(sendButton());
    expect(textsOf(sendButton())).toContain('Sending…');
    expect(sendButton().props.disabled).toBe(true);

    await act(async () => { open(); });
    await settle();

    const writes = writesTo(/\/friends$/);
    expect(writes).toHaveLength(1);
    expect(writes[0].body).toEqual({ friendIdentifier: 'FP-9' });
    const texts = textsOf(invitePage());
    expect(texts).toContain('Request sent.');
    expect(texts).not.toContain('Send invitation'); // only an email send offers the invitation
    expect(byTestId(invitePage(), 'new-invite-sent-invitation')).toBeUndefined();

    await press(byTestId(invitePage(), 'new-invite-done'));
    expect(invitePages()).toHaveLength(0);
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(focusedTab()).toBe('Friends');
  });

  it('an email request says today\'s email message; its "Send invitation" shares the link the answer carried', async () => {
    server.friendAnswer = { status: 'sent', invitation: { url: 'https://aqrava.test/i/zzz' } };
    await mount();
    await openInvite();

    await type('new-invite-identifier', 'omar@example.com');
    await press(sendButton());

    expect(writesTo(/\/friends$/)[0].body).toEqual({ friendIdentifier: 'omar@example.com' });
    expect(textsOf(invitePage())).toContain("Request sent. If they aren't on FootPrint yet, send them your invitation.");
    expect(byTestId(invitePage(), 'new-invite-done')).toBeTruthy();

    await press(byTestId(invitePage(), 'new-invite-sent-invitation'));
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0][0].message).toContain('https://aqrava.test/i/zzz');
    expect(writesTo(/\/invitations\/link$/)).toHaveLength(0); // no second link made
  });

  it.each([
    ['self', 400, "You can't send a request to yourself."],
    ['already_connected', 409, "You're already connected."],
    ['too_many_waiting', 429, 'You have 50 requests waiting. Please wait for some to be answered, then try again.'],
    ['too_many_requests', 429, "You've sent a lot of requests. Please wait a little, then try again."],
    [null, 500, "Couldn't send the request — try again"],
  ])('a failed request (%s) shows today\'s error and keeps the typed text', async (code, status, message) => {
    server.friendFails = { code, status };
    await mount();
    await openInvite();

    await type('new-invite-identifier', 'FP-9');
    await press(sendButton());

    const failed = tree.root.findAll((n) => n.props.testID === 'new-invite-failed');
    expect(failed.length).toBeGreaterThan(0);
    expect(textsOf(invitePage())).toContain(message);
    expect(field('new-invite-identifier').props.value).toBe('FP-9');
    expect(textsOf(sendButton())).toContain('Send request');
    expect(sendButton().props.disabled).toBe(false);
    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite']);
  });

  it('Cancel returns to Friends with the bottom bar on Friends', async () => {
    await mount();
    await openInvite();
    await press(byTestId(invitePage(), 'new-invite-cancel'));
    expect(invitePages()).toHaveLength(0);
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(focusedTab()).toBe('Friends');
  });

  // ---- step 2 ----------------------------------------------------------------------------------

  it('step 2 is a second page with the friend terms, "Friend category (optional):", "Choose…" and the six categories only', async () => {
    await mount();
    await openStep2();

    expect(topParams()).toEqual({ kind: 'friend', step: 'link' });
    expect(focusedTab()).toBe('Friends');
    const texts = textsOf(invitePage());
    ['Invite a friend', TERMS, 'Friend category (optional):', 'Choose…', 'Skip', 'Send invitation']
      .forEach((w) => expect(texts).toContain(w));
    expect(texts.join('|')).not.toMatch(/This person is my/);

    await press(byTestId(invitePage(), 'new-invite-link-choice'));
    const options = pressables(invitePage(), (n) => /^new-invite-link-category-/.test(n.props.testID || ''));
    const { Text } = require('react-native');
    expect(options.map((o) => [].concat(o.findByType(Text).props.children).join(''))).toEqual(CATEGORIES);
    expect(textsOf(invitePage())).not.toContain('Something else…');
    expect(tree.root.findAll((n) => n.props.testID === 'new-invite-link-own-word')).toHaveLength(0);
  });

  it('"Skip" posts { kind: friend } with no category, opens the share sheet, and returns to Friends', async () => {
    await mount();
    await openStep2();

    await press(byTestId(invitePage(), 'new-invite-link-skip'));

    const links = writesTo(/\/invitations\/link$/);
    expect(links).toHaveLength(1);
    expect(links[0].body).toEqual({ kind: 'friend' });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0][0].message).toBe('Hamid Naser invited you to FootPrint. Join here: https://aqrava.test/i/abc');
    expect(invitePages()).toHaveLength(0);
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(focusedTab()).toBe('Friends');
  });

  it.each([
    ['Close friend', 'Close'], ['Work', 'Work'], ['School', 'School'],
    ['Childhood', 'Childhood'], ['Hobby', 'Hobby'], ['Online', 'Online'],
  ])('choosing "%s" and "Send invitation" sends category %s, shares, and returns to Friends', async (label, category) => {
    await mount();
    await openStep2();

    await press(byTestId(invitePage(), 'new-invite-link-choice'));
    const option = byTestId(invitePage(), `new-invite-link-category-${category}`);
    const { Text } = require('react-native');
    expect([].concat(option.findByType(Text).props.children).join('')).toBe(label);
    await press(option);
    expect(textsOf(invitePage())).toContain(label); // shown in the field
    await press(byTestId(invitePage(), 'new-invite-link-send'));

    const links = writesTo(/\/invitations\/link$/);
    expect(links).toHaveLength(1);
    expect(links[0].body).toEqual({ kind: 'friend', category });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(focusedTab()).toBe('Friends');
  });

  it('a dismissed share sheet shows no error and still ends on Friends', async () => {
    shareSpy.mockRejectedValue(new Error('dismissed'));
    await mount();
    await openStep2();
    await press(byTestId(invitePage(), 'new-invite-link-skip'));

    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(tree.root.findAll((n) => /^new-invite-(link-)?failed$/.test(n.props.testID || ''))).toHaveLength(0);
    expect(invitePages()).toHaveLength(0);
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(focusedTab()).toBe('Friends');
  });

  it('a link failure stays on step 2 with today\'s error, and shares nothing', async () => {
    server.linkFails = true;
    await mount();
    await openStep2();
    await press(byTestId(invitePage(), 'new-invite-link-skip'));

    expect(tree.root.findAll((n) => n.props.testID === 'new-invite-link-failed').length).toBeGreaterThan(0);
    expect(textsOf(invitePage())).toContain("You've sent a lot of requests. Please wait a little, then try again.");
    expect(shareSpy).not.toHaveBeenCalled();
    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite', 'NewInvite']);
    expect(focusedTab()).toBe('Friends');
  });

  // ---- Back --------------------------------------------------------------------------------------

  it.each([['the arrow'], ['Android Back']])('%s goes from step 2 to step 1 (typed text kept), then to Friends', async (how) => {
    await mount();
    await openInvite();
    await type('new-invite-identifier', 'typed@example.com');
    await press(byTestId(invitePage(), 'new-invite-send-invitation'));
    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite', 'NewInvite']);

    const back = async () => {
      if (how === 'the arrow') await press(backArrow());
      else expect(await pressAndroidBack()).toBe(true);
    };

    await back();
    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite']);
    expect(topParams()).toEqual({ kind: 'friend' });
    expect(field('new-invite-identifier').props.value).toBe('typed@example.com');
    expect(focusedTab()).toBe('Friends');

    await back();
    expect(friendsStack()).toEqual(['FriendsHome']);
    expect(invitePages()).toHaveLength(0);
    expect(focusedTab()).toBe('Friends');
    expect(friendsHome()).toBeTruthy();
  });

  // ---- the automatic refresh -------------------------------------------------------------------

  it('the automatic refresh after a long time away does not wipe what is typed', async () => {
    const { AppState } = require('react-native');
    let appListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((event, fn) => {
      if (event === 'change') appListeners.push(fn);
      return { remove: () => { appListeners = appListeners.filter((l) => l !== fn); } };
    });
    const realNow = Date.now.bind(Date);
    let offset = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    const emit = async (next) => { await act(async () => { appListeners.forEach((fn) => fn(next)); }); await settle(); };

    await mount();
    await openInvite();
    await type('new-invite-identifier', 'half-typed@exa');
    const busy = require('../../../services/busyRegistry');
    expect(busy.reasons()).toContain('typing');
    const pageBefore = invitePage();

    await emit('background');
    offset += 21 * HOUR;
    await emit('active');

    expect(friendsStack()).toEqual(['FriendsHome', 'NewInvite']);
    expect(invitePage()).toBe(pageBefore); // not remounted
    expect(field('new-invite-identifier').props.value).toBe('half-typed@exa');

    // Once the field is empty again, nothing holds the refresh for this page.
    await type('new-invite-identifier', '');
    expect(busy.reasons()).not.toContain('typing');
  });
});
