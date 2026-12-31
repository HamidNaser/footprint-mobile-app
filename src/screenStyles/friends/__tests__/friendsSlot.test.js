// 092 T009: the Friends stub plugs New Friends in (084 `phone-plug-in.md`, 092 `friends-phone.md`
// sections 1 and 3). Its entry, its pages, and which screen the Friends tab draws for each saved
// choice: Classic, a missing, unknown or unreadable choice show today's screen; a choice still
// being read shows nothing (no flash of either style); New shows the New view. Then the picker's
// preview. The add button on the Friends tab is `friendsSlot.navigator.test.js`'s (it mounts the
// real navigator).
import React from 'react';
import { Image, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {}, useNavigation: () => ({ navigate: jest.fn() }) }));
let mockLook = 'white';
let mockSafeAreaCalls = 0;
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => { mockSafeAreaCalls += 1; return ReactLib.createElement(View, rest, children); },
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => { mockSafeAreaCalls += 1; return { top: 0, bottom: 0, left: 0, right: 0 }; },
  };
});
jest.mock('../../../services/SocialService');
jest.mock('../../../services/RequestsService');
// Today's screen, standing in so this file checks only which screen is drawn and with what.
jest.mock('../../../screens/FriendsScreen', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  function FriendsScreen({ newLook, route }) {
    return ReactLib.createElement(T, { testID: newLook ? 'friends-new' : 'friends-classic', style: { color: '#333' } }, `${route?.name}`);
  }
  return { __esModule: true, default: FriendsScreen };
});

const { ScreenStylesService } = require('../../../services/ScreenStylesService');
const friends = require('../../screens/friends').default;
const FriendsScreen = require('../../../screens/FriendsScreen').default;
const NewFriendsView = require('../NewFriendsView').default;
const { FriendCardList } = require('../FriendCardList');
const NewRequestsScreen = require('../../../screens/NewRequestsScreen').default;
const NewInviteScreen = require('../../../screens/NewInviteScreen').default;
const family = require('../../screens/family').default;
const { screenStyleColours } = require('../../../theme/screenStyleColours');
const { getNewScreen, getStackRoutes } = require('../../registry');
const { withScreenStyle } = require('../../withScreenStyle');

global.IS_REACT_ACT_ENVIRONMENT = true;

const FriendsTab = withScreenStyle('friends', FriendsScreen);
let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<FriendsTab navigation={{}} route={{ name: 'FriendsHome' }} />); });
  return tree;
};
const has = (id) => tree.root.findAll((n) => n.props.testID === id).length > 0;

afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the Friends stub', () => {
  it('is { Screen, Preview, routes } with 088\'s NewRequests and NewInvite only, which pass the registry checks', () => {
    expect(typeof friends.Screen).toBe('function');
    expect(typeof friends.Preview).toBe('function');
    expect(friends.routes).toEqual([
      { name: 'NewRequests', component: NewRequestsScreen },
      { name: 'NewInvite', component: NewInviteScreen },
    ]);
    expect(getNewScreen('friends')).toBe(friends);
    expect(() => getStackRoutes('friends')).not.toThrow();
    expect(getStackRoutes('friends').map((r) => r.name)).toEqual(['NewRequests', 'NewInvite']);
    expect(getStackRoutes('friends').map((r) => r.name)).not.toContain('NewAddRelative');
    // The same pages as Family's, so the two stubs may share the names (registry `mayShare`).
    expect(friends.routes[0].component).toBe(family.routes.find((r) => r.name === 'NewRequests').component);
    expect(friends.routes[1].component).toBe(family.routes.find((r) => r.name === 'NewInvite').component);
    expect(() => getStackRoutes('family')).not.toThrow();
  });

  it('Screen draws today\'s FriendsScreen with the New view, passing the same props', () => {
    act(() => { tree = renderer.create(<friends.Screen navigation={{ tag: 'n' }} route={{ name: 'FriendsHome' }} />); });
    const screen = tree.root.findByType(FriendsScreen);
    expect(screen.props.newLook).toBe(NewFriendsView);
    expect(screen.props.navigation).toEqual({ tag: 'n' });
    expect(screen.props.route).toEqual({ name: 'FriendsHome' });
  });
});

describe('which screen the Friends tab draws', () => {
  beforeEach(() => {
    ScreenStylesService.isLoaded.mockImplementation(() => true);
  });
  afterEach(() => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
    ScreenStylesService.isLoaded.mockImplementation(() => true);
  });

  // `42` and `{}` stand for a stored value that cannot be read as a choice.
  it.each([['classic'], [undefined], [null], ['fancy'], [42], [{}]])('choice %p: today\'s screen', async (choice) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => choice);
    await mount();
    expect(has('friends-classic')).toBe(true);
    expect(has('friends-new')).toBe(false);
  });

  it('New: the New view', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, id) => (owner === 'u-1' && id === 'friends' ? 'new' : 'classic'));
    await mount();
    expect(has('friends-new')).toBe(true);
    expect(has('friends-classic')).toBe(false);
  });

  it('New for Family only: Friends stays Classic', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, id) => (id === 'family' ? 'new' : 'classic'));
    await mount();
    expect(has('friends-classic')).toBe(true);
  });

  it('while the saved choice is still being read: nothing, so neither style flashes', async () => {
    ScreenStylesService.isLoaded.mockImplementation(() => false);
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'new');
    await mount();
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });
});

// The picker's preview: 74 x 104, the real New List with invented friends, and inert.
describe('the Friends Preview', () => {
  const draw = async (element) => { await act(async () => { tree = renderer.create(element); }); return tree; };
  const flat = (style) => Object.assign({}, ...[].concat(style || []).flat(Infinity).filter(Boolean));
  const byId = (id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
  const textOf = (n) => [].concat(n.props.children).join('');
  const texts = () => tree.root.findAllByType(Text).map(textOf);

  it('is 74 x 104 and clips what it scales, and takes no touch', async () => {
    await draw(<friends.Preview width={74} height={104} />);
    const box = byId('new-friends-preview-box')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 74, height: 104, overflow: 'hidden' });
    expect(box.props.pointerEvents).toBe('none');
  });

  it('draws the script title, List and Tree with List chosen, the heading row and the real friend list', async () => {
    await draw(<friends.Preview width={74} height={104} />);
    expect(texts()).toContain('Friends');
    expect(byId('underline-tab-list')).toHaveLength(1);
    expect(tree.root.findByType(require('../../frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBeFalsy(); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    expect(byId('underline-tab-tree')).toHaveLength(1);
    expect(texts()).toContain('YOUR FRIENDS');
    expect(tree.root.findAllByType(FriendCardList)).toHaveLength(1);
    const list = tree.root.findByType(FriendCardList);
    expect(list.props.friends.length).toBeGreaterThanOrEqual(3);
    expect(byId('new-person-row').length).toBe(list.props.friends.length);
    expect(byId('friend-detail-line').length).toBeGreaterThan(0);
    expect(texts().some((t) => t.startsWith('Lives in '))).toBe(true);
  });

  it('shows a static star (filled and empty), not the screen\'s star button', async () => {
    await draw(<friends.Preview width={74} height={104} />);
    expect(tree.root.findAll((n) => n.props.testID === 'star-button')).toHaveLength(0);
    expect(texts()).toContain('★');
    expect(texts()).toContain('☆');
  });

  const networkPictures = (root) => root
    .findAll((n) => n.type === Image)
    .map((n) => n.props.source?.uri)
    .filter((u) => typeof u === 'string' && /^https?:/i.test(u));

  it('the picture detector does find a network picture (positive control)', async () => {
    await draw(<Image source={{ uri: 'https://example.com/a.png' }} />);
    expect(networkPictures(tree.root)).toEqual(['https://example.com/a.png']);
  });

  it('uses invented friends with initials and no pictures', async () => {
    await draw(<friends.Preview width={74} height={104} />);
    expect(networkPictures(tree.root)).toEqual([]);
    expect(tree.root.findAll((n) => n.props?.source?.uri)).toEqual([]);
    expect(tree.root.findByType(FriendCardList).props.friends.every((f) => !f.avatar)).toBe(true);
  });

  it('makes no service call and no request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('no requests')));
    const { CoverColourService } = require('../../../services/CoverColourService');
    const SocialService = require('../../../services/SocialService');
    const RequestsService = require('../../../services/RequestsService');
    const fns = (mod) => Object.values(mod).flatMap((v) => (typeof v === 'function' ? [v] : v && typeof v === 'object' ? Object.values(v) : []))
      .filter((f) => jest.isMockFunction(f));
    const all = [...fns(SocialService), ...fns(RequestsService)];
    expect(all.length).toBeGreaterThan(0); // the services really are mocked, so a call would be counted
    all.forEach((f) => f.mockClear());
    [CoverColourService.refresh, ScreenStylesService.saveScreenStyle, ScreenStylesService.loadCached, ScreenStylesService.fetchPlacesStyle]
      .forEach((f) => f.mockClear());
    await draw(<friends.Preview width={74} height={104} />);
    expect(all.reduce((n, f) => n + f.mock.calls.length, 0)).toBe(0);
    expect(CoverColourService.refresh).not.toHaveBeenCalled();
    expect(ScreenStylesService.saveScreenStyle).not.toHaveBeenCalled();
    expect(ScreenStylesService.loadCached).not.toHaveBeenCalled();
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('sets no timer', async () => {
    jest.useFakeTimers();
    try {
      await draw(<View />);
      const baseline = jest.getTimerCount();
      act(() => tree.unmount());
      jest.clearAllTimers();
      expect(jest.getTimerCount()).toBe(0);
      await draw(<friends.Preview width={74} height={104} />);
      expect(jest.getTimerCount()).toBe(baseline);
    } finally {
      jest.useRealTimers();
    }
  });

  it('reads no safe area and no navigator', async () => {
    const safeArea = require('react-native-safe-area-context');
    const nav = require('@react-navigation/native');
    const navigation = jest.spyOn(nav, 'useNavigation');
    const focus = jest.spyOn(nav, 'useFocusEffect');
    mockSafeAreaCalls = 0;
    await draw(<friends.Preview width={74} height={104} />);
    expect(mockSafeAreaCalls).toBe(0);
    expect(navigation).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    expect(tree.root.findAll((n) => n.type === safeArea.SafeAreaView)).toHaveLength(0);
    jest.restoreAllMocks();
  });

  it.each([['white'], ['dark']])('draws in %s with its own colours, every text coloured', async (look) => {
    mockLook = look;
    try {
      await draw(<friends.Preview width={74} height={104} />);
      const colours = screenStyleColours(look, null);
      expect(flat(byId('new-friends-preview')[0].props.style).backgroundColor).toBe(colours.page);
      const star = tree.root.findAllByType(Text).find((n) => textOf(n) === '★');
      expect(flat(star.props.style).color).toBe(colours.panel.text);
      const bare = tree.root.findAllByType(Text).filter((n) => !flat(n.props.style).color);
      expect(bare).toHaveLength(0);
    } finally {
      mockLook = 'white';
    }
  });
});
