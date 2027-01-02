// 088 T013: the Family stub plugs New Family in. Its entry, its pages, and which screen the Family
// tab draws for each saved choice: Classic, a missing or unknown choice show today's screen; a
// choice still being read shows nothing (no flash of either style); New shows the New view.
import React from 'react';
import { Image, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {}, useNavigation: () => ({ navigate: jest.fn() }) }));
// Today's screen, standing in so this file checks only which screen is drawn and with what.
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
jest.mock('../../../services/FamilyService');
jest.mock('../../../services/FamilyOfferService');
jest.mock('../../../screens/FamilyScreen', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  function FamilyScreen({ newLook, route }) {
    return ReactLib.createElement(T, { testID: newLook ? 'family-new' : 'family-classic', style: { color: '#333' } }, `${route?.name}`);
  }
  return { __esModule: true, default: FamilyScreen };
});

const { ScreenStylesService } = require('../../../services/ScreenStylesService');
const family = require('../../screens/family').default;
const FamilyScreen = require('../../../screens/FamilyScreen').default;
const NewFamilyView = require('../NewFamilyView').default;
const NewRequestsScreen = require('../../../screens/NewRequestsScreen').default;
const NewInviteScreen = require('../../../screens/NewInviteScreen').default;
const NewAddRelativeScreen = require('../NewAddRelativeScreen').default;
const { screenStyleColours } = require('../../../theme/screenStyleColours');
const { getNewScreen, getStackRoutes } = require('../../registry');
const { withScreenStyle } = require('../../withScreenStyle');

global.IS_REACT_ACT_ENVIRONMENT = true;

const FamilyTab = withScreenStyle('family', FamilyScreen);
let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<FamilyTab navigation={{}} route={{ name: 'FamilyHome' }} />); });
  return tree;
};
const has = (id) => tree.root.findAll((n) => n.props.testID === id).length > 0;

afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the Family stub', () => {
  it('is { Screen, Preview, routes } with NewRequests, NewInvite and NewAddRelative, which pass the registry checks', () => {
    expect(typeof family.Screen).toBe('function');
    expect(typeof family.Preview).toBe('function');
    expect(family.routes).toEqual([
      { name: 'NewRequests', component: NewRequestsScreen },
      { name: 'NewInvite', component: NewInviteScreen },
      { name: 'NewAddRelative', component: NewAddRelativeScreen },
    ]);
    expect(getNewScreen('family')).toBe(family);
    expect(() => getStackRoutes('family')).not.toThrow();
    expect(getStackRoutes('family').map((r) => r.name)).toEqual(['NewRequests', 'NewInvite', 'NewAddRelative']);
  });

  // The add, edit and place taps of New Family (NewFamilyView.test.js) navigate to this exact name.
  it.each([
    ['add', { people: [] }],
    ['edit', { edit: { id: 'b1', name: 'Dad' }, people: [] }],
    ['place', { place: { id: 'b1', name: 'Dad' }, people: [] }],
  ])('NewAddRelative is a real route for the %s navigation', (_kind, params) => {
    const route = getStackRoutes('family').find((r) => r.name === 'NewAddRelative');
    expect(route.component).toBe(NewAddRelativeScreen);
    expect(route.component).not.toBe(require('../../../screens/AddRelativeScreen').default);
    expect(Object.keys(params).some((k) => ['people', 'edit', 'place'].includes(k))).toBe(true);
  });

  it('Screen draws today\'s FamilyScreen with the New view, passing the same props', () => {
    act(() => { tree = renderer.create(<family.Screen navigation={{ tag: 'n' }} route={{ name: 'FamilyOf' }} />); });
    const screen = tree.root.findByType(FamilyScreen);
    expect(screen.props.newLook).toBe(NewFamilyView);
    expect(screen.props.navigation).toEqual({ tag: 'n' });
    expect(screen.props.route).toEqual({ name: 'FamilyOf' });
  });

  it('Preview draws without a navigator or requests', async () => {
    await act(async () => { tree = renderer.create(<family.Preview width={74} height={104} />); });
    expect(tree.toJSON()).toBeTruthy();
  });
});

describe('which screen the Family tab draws', () => {
  beforeEach(() => {
    ScreenStylesService.isLoaded.mockImplementation(() => true);
  });
  afterEach(() => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
    ScreenStylesService.isLoaded.mockImplementation(() => true);
  });

  // 111 T003 (FR-021): rewritten on purpose -- Family always draws New, whatever the saved choice.
  it.each([['classic'], [undefined], [null], ['fancy']])('choice %p: the New view', async (choice) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => choice);
    await mount();
    expect(has('family-new')).toBe(true);
    expect(has('family-classic')).toBe(false);
  });

  it('New: the New view', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, id) => (owner === 'u-1' && id === 'family' ? 'new' : 'classic'));
    await mount();
    expect(has('family-new')).toBe(true);
    expect(has('family-classic')).toBe(false);
  });

  // 111 T003: rewritten -- Family does not wait for the saved choice; it draws New at once.
  it('while the saved choice is still being read: the New view at once, no Classic flash', async () => {
    ScreenStylesService.isLoaded.mockImplementation(() => false);
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
    await mount();
    expect(has('family-new')).toBe(true);
    expect(has('family-classic')).toBe(false);
  });
});

// 088 T017: the picker's preview. 74 x 104, real New cards with invented people, and inert.
describe('the Family Preview', () => {
  const services = [
    '../../../services/FamilyService',
    '../../../services/ScreenStylesService',
  ];
  const draw = async (element) => { await act(async () => { tree = renderer.create(element); }); return tree; };
  const flat = (style) => Object.assign({}, ...[].concat(style || []).flat(Infinity).filter(Boolean));
  const byId = (id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);

  it('is 74 x 104 and clips what it scales', async () => {
    await draw(<family.Preview width={74} height={104} />);
    const box = byId('new-family-preview-box')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 74, height: 104, overflow: 'hidden' });
    expect(box.props.pointerEvents).toBe('none');
  });

  it('draws the script title, both tabs, the heading row and real New household cards', async () => {
    await draw(<family.Preview width={74} height={104} />);
    const texts = tree.root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));
    expect(texts).toContain('Family');
    expect(byId('underline-tabs')).toHaveLength(1);
    expect(byId('underline-tab-me')).toHaveLength(1);
    expect(tree.root.findByType(require('../../frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBeFalsy(); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    expect(byId('underline-tab-members')).toHaveLength(1);
    expect(byId('heading-row')).toHaveLength(1);
    expect(byId('new-household')).toHaveLength(2);
    expect(byId('new-person-row').length).toBeGreaterThanOrEqual(3);
    expect(byId('new-branch-dot')).toHaveLength(2);
    expect(byId('new-branch-branch').length).toBeGreaterThan(0);
    expect(texts).toContain("Maya's Family");
  });

  const networkPictures = (root) => root
    .findAll((n) => n.type === Image)
    .map((n) => n.props.source?.uri)
    .filter((u) => typeof u === 'string' && /^https?:/i.test(u));

  it('the picture detector does find a network picture (positive control)', async () => {
    await draw(<Image source={{ uri: 'https://example.com/a.png' }} />);
    expect(networkPictures(tree.root)).toEqual(['https://example.com/a.png']);
  });

  it('uses invented people with initials and no network pictures', async () => {
    await draw(<family.Preview width={74} height={104} />);
    expect(networkPictures(tree.root)).toEqual([]);
    expect(tree.root.findAll((n) => n.props?.source?.uri)).toEqual([]);
  });

  it('makes no service call and no request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('no requests')));
    const mocked = [require('../../../services/FamilyService'), require('../../../services/FamilyOfferService')];
    const fns = (mod) => Object.values(mod).flatMap((v) => (typeof v === 'function' ? [v] : v && typeof v === 'object' ? Object.values(v).filter((f) => jest.isMockFunction(f)) : []));
    const all = mocked.flatMap(fns).filter((f) => jest.isMockFunction(f));
    expect(all.length).toBeGreaterThan(0); // the services really are mocked, so a call would be counted
    all.forEach((f) => f.mockClear());
    [ScreenStylesService.saveScreenStyle, ScreenStylesService.loadCached, ScreenStylesService.fetchPlacesStyle]
      .forEach((f) => f.mockClear());
    await draw(<family.Preview width={74} height={104} />);
    expect(all.reduce((n, f) => n + f.mock.calls.length, 0)).toBe(0);
    expect(ScreenStylesService.saveScreenStyle).not.toHaveBeenCalled();
    expect(ScreenStylesService.loadCached).not.toHaveBeenCalled();
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('sets no timer', async () => {
    jest.useFakeTimers();
    try {
      // The baseline: what a bare View leaves after an async act (the test renderer's own timer).
      await draw(<View />);
      const baseline = jest.getTimerCount();
      act(() => tree.unmount());
      jest.clearAllTimers();
      expect(jest.getTimerCount()).toBe(0);
      await draw(<family.Preview width={74} height={104} />);
      expect(jest.getTimerCount()).toBe(baseline);
    } finally {
      jest.useRealTimers();
    }
  });

  it('reads no safe area and no navigator', async () => {
    const safeArea = require('react-native-safe-area-context');
    mockSafeAreaCalls = 0;
    const nav = require('@react-navigation/native');
    const navigation = jest.spyOn(nav, 'useNavigation');
    const focus = jest.spyOn(nav, 'useFocusEffect');
    await draw(<family.Preview width={74} height={104} />);
    mockSafeAreaCalls = 0;
    await draw(<family.Preview width={74} height={104} />);
    expect(mockSafeAreaCalls).toBe(0);
    expect(navigation).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    expect(tree.root.findAll((n) => n.type === safeArea.SafeAreaView)).toHaveLength(0);
    jest.restoreAllMocks();
  });

  it.each([['white'], ['dark']])('draws in %s with its own colours', async (look) => {
    mockLook = look;
    try {
      await draw(<family.Preview width={74} height={104} />);
      const colours = screenStyleColours(look, null);
      expect(byId('new-household')).toHaveLength(2);
      expect(flat(byId('new-family-preview')[0].props.style).backgroundColor).toBe(colours.page);
      const name = tree.root.findAllByType(Text).find((n) => [].concat(n.props.children).join('') === "Maya's Family");
      expect(flat(name.props.style).color).toBe(colours.panel.text);
      const bare = tree.root.findAllByType(Text).filter((n) => !flat(n.props.style).color);
      expect(bare).toHaveLength(0);
    } finally {
      mockLook = 'white';
    }
  });
});
