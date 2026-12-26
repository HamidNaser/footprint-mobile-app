/**
 * 054 T019 -- the first-open privacy questions, shown by AppNavigator while `due` is not empty.
 * Services are mocked; the navigator is a pass-through so the root-level overlay is inspectable.
 */
const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ChangePasswordScreen', 'HelpScreen', 'ImportScreen', 'ChoosePhotosScreen', 'UndatedPhotosScreen',
  'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen',
  'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen', 'capture/CaptureScreen', 'MyPrivacyScreen', 'PersonProfileScreen',
  'PlaceMemoryScreen',
];

const body = (due) => ({ findable: null, due });
const offlineErr = () => Object.assign(new Error('x'), { offline: true, status: null });

describe('first-open privacy questions', () => {
  let React, create, act, AppNavigator, svc, auth, backHandlers, usePrivacyStatus, W;

  const textOf = (n) => [].concat(n.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
  const texts = (tree) => tree.root.findAll((n) => typeof n.type === 'string' && n.type === 'Text').map(textOf);
  const button = (tree, label) => tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];
  const render = async () => {
    let tree;
    await act(async () => { tree = create(React.createElement(AppNavigator)); });
    return tree;
  };
  const press = async (tree, label) => { await act(async () => { await button(tree, label).props.onPress(); }); };

  beforeEach(() => {
    jest.resetModules();
    React = require('react');
    ({ create, act } = require('react-test-renderer'));
    SCREEN_NAMES.forEach((name) => {
      jest.doMock(`../../${name}`, () => {
        const R = require('react'); const { Text } = require('react-native');
        return { __esModule: true, default: () => R.createElement(Text, null, name) };
      });
    });
    jest.doMock('../../../navigation/FamilyStack', () => {
      const R = require('react'); const { Text } = require('react-native');
      return { __esModule: true, default: () => R.createElement(Text, null, 'FamilyStack') };
    });
    jest.doMock('react-native-safe-area-context', () => {
      const R = require('react'); const { View } = require('react-native');
      return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children), SafeAreaProvider: ({ children }) => children,
        useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
    });
    jest.doMock('@react-navigation/native-stack', () => ({
      createNativeStackNavigator: () => ({
        Navigator: ({ children }) => { const R = require('react'); const { Text } = require('react-native'); return R.createElement(Text, null, 'APP', children); },
        Screen: () => null,
      }),
    }));
    auth = { isAuthenticated: true, isLoading: false, accessToken: 'tok', logout: jest.fn() };
    jest.doMock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
    jest.doMock('../../../services/PrivacyChoicesService', () => ({
      getPrivacy: jest.fn(), getPlaces: jest.fn(), setFindability: jest.fn(), setLivesIn: jest.fn(), setHiddenDetails: jest.fn(),
    }));
    svc = require('../../../services/PrivacyChoicesService');
    svc.getPlaces.mockResolvedValue([{ code: 'US-CA', name: 'California' }, { code: 'DE', name: 'Germany' }]);
    const RN = require('react-native');
    backHandlers = [];
    jest.spyOn(RN.BackHandler, 'addEventListener').mockImplementation((_e, h) => {
      backHandlers.push(h); return { remove: () => { backHandlers = backHandlers.filter((x) => x !== h); } };
    });
    AppNavigator = require('../../../navigation/AppNavigator').default;
    ({ usePrivacyStatus } = require('../../../context/PrivacyStatusContext'));
  });

  it('shows nothing when due is empty', async () => {
    svc.getPrivacy.mockResolvedValue(body([]));
    const tree = await render();
    expect(texts(tree)).not.toContain('Let relatives find you?');
    expect(button(tree, 'Sign out')).toBeUndefined();
  });

  it('asks findability first with two equal buttons, neither preselected, and no close', async () => {
    svc.getPrivacy.mockResolvedValue(body(['findability', 'livesIn', 'hiddenDetails']));
    const tree = await render();
    expect(texts(tree)).toContain('Let relatives find you?');
    const yes = button(tree, 'Yes, let them find me');
    const no = button(tree, 'No');
    expect(yes.props.style).toEqual(no.props.style);
    expect(yes.props.accessibilityState).toBeUndefined();
    expect(no.props.accessibilityState).toBeUndefined();
    expect(yes.props.autoFocus).toBeFalsy();
    expect(svc.setFindability).not.toHaveBeenCalled();
    expect(button(tree, 'Close')).toBeUndefined();
  });

  it('follows the returned due: findability, livesIn, hiddenDetails, then the app', async () => {
    svc.getPrivacy.mockResolvedValue(body(['findability', 'livesIn', 'hiddenDetails']));
    svc.setFindability.mockResolvedValue(body(['livesIn', 'hiddenDetails']));
    svc.setLivesIn.mockResolvedValue(body(['hiddenDetails']));
    svc.setHiddenDetails.mockResolvedValue(body([]));
    const tree = await render();
    await press(tree, 'No');
    expect(svc.setFindability).toHaveBeenCalledWith(false, 'tok');
    expect(texts(tree)).toContain('Which state or country do you live in?');

    // nothing preselected; Continue disabled until one is picked
    expect(button(tree, 'California').props.accessibilityState).toEqual({ selected: false });
    expect(button(tree, 'Continue').props.disabled).toBe(true);
    await act(async () => { button(tree, 'California').props.onPress(); });
    expect(button(tree, 'Continue').props.disabled).toBe(false);
    await press(tree, 'Continue');
    expect(svc.setLivesIn).toHaveBeenCalledWith('US-CA', 'tok');

    expect(texts(tree).join('|')).toContain('May FootPrint use your hidden details');
    expect(button(tree, 'Yes').props.style).toEqual(button(tree, 'No').props.style);
    await press(tree, 'Yes');
    expect(svc.setHiddenDetails).toHaveBeenCalledWith(true, 'tok');
    expect(button(tree, 'Sign out')).toBeUndefined();
  });

  it('skips questions the server does not list (order follows due)', async () => {
    svc.getPrivacy.mockResolvedValue(body(['hiddenDetails']));
    const tree = await render();
    expect(texts(tree).join('|')).toContain('May FootPrint use your hidden details');
    expect(texts(tree)).not.toContain('Let relatives find you?');
  });

  it('filters the places list by the search box', async () => {
    svc.getPrivacy.mockResolvedValue(body(['livesIn']));
    const tree = await render();
    const input = tree.root.findAll((n) => n.props.accessibilityLabel === 'Search' && n.props.onChangeText)[0];
    await act(async () => { input.props.onChangeText('germ'); });
    expect(button(tree, 'Germany')).toBeDefined();
    expect(button(tree, 'California')).toBeUndefined();
  });

  it('Sign out signs out', async () => {
    svc.getPrivacy.mockResolvedValue(body(['findability']));
    const tree = await render();
    await press(tree, 'Sign out');
    expect(auth.logout).toHaveBeenCalled();
  });

  it('a failed save says so and the screen stays', async () => {
    svc.getPrivacy.mockResolvedValue(body(['findability']));
    svc.setFindability.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const tree = await render();
    await press(tree, 'No');
    expect(texts(tree)).toContain('Couldn\u2019t save \u2014 try again'.replace('\u2019', "'"));
    expect(texts(tree)).toContain('Let relatives find you?');
  });

  it('blocks Android back while a question is shown', async () => {
    svc.getPrivacy.mockResolvedValue(body(['findability']));
    await render();
    expect(backHandlers.some((h) => h() === true)).toBe(true);
  });

  it('an unreadable status lets the app open', async () => {
    svc.getPrivacy.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const tree = await render();
    expect(texts(tree)).toContain('APP');
    expect(button(tree, 'Sign out')).toBeUndefined();
  });

  it('an offline launch opens the app', async () => {
    svc.getPrivacy.mockRejectedValue(offlineErr());
    const tree = await render();
    expect(texts(tree)).toContain('APP');
    expect(button(tree, 'Sign out')).toBeUndefined();
  });

  it('keeps the app (and where the person was going) mounted underneath', async () => {
    svc.getPrivacy.mockResolvedValue(body(['findability']));
    svc.setFindability.mockResolvedValue(body([]));
    const tree = await render();
    expect(texts(tree)).toContain('APP');
    await press(tree, 'No');
    expect(texts(tree)).toContain('APP');
  });

  it('shows nothing when signed out, and never reads the status', async () => {
    auth.isAuthenticated = false;
    auth.accessToken = null;
    const tree = await render();
    expect(svc.getPrivacy).not.toHaveBeenCalled();
    expect(button(tree, 'Sign out')).toBeUndefined();
  });

  it('exposes refresh() so a later check can show what is due', async () => {
    svc.getPrivacy.mockResolvedValueOnce(body([])).mockResolvedValueOnce(body(['livesIn']));
    const { PrivacyStatusProvider } = require('../../../context/PrivacyStatusContext');
    let seen;
    const Probe = () => { seen = usePrivacyStatus(); return null; };
    await act(async () => { create(React.createElement(PrivacyStatusProvider, null, React.createElement(Probe))); });
    expect(seen.due).toEqual([]);
    await act(async () => { await seen.refresh(); });
    expect(seen.due).toEqual(['livesIn']);
  });
});
