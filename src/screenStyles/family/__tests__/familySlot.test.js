// 088 T013: the Family stub plugs New Family in. Its entry, its pages, and which screen the Family
// tab draws for each saved choice: Classic, a missing or unknown choice show today's screen; a
// choice still being read shows nothing (no flash of either style); New shows the New view.
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {}, useNavigation: () => ({ navigate: jest.fn() }) }));
// Today's screen, standing in so this file checks only which screen is drawn and with what.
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
  it('is { Screen, Preview, routes } with NewRequests and NewInvite, which pass the registry checks', () => {
    expect(typeof family.Screen).toBe('function');
    expect(typeof family.Preview).toBe('function');
    expect(family.routes).toEqual([
      { name: 'NewRequests', component: NewRequestsScreen },
      { name: 'NewInvite', component: NewInviteScreen },
    ]);
    expect(getNewScreen('family')).toBe(family);
    expect(() => getStackRoutes('family')).not.toThrow();
    expect(getStackRoutes('family').map((r) => r.name)).toEqual(['NewRequests', 'NewInvite']);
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

  it.each([['classic'], [undefined], [null], ['fancy']])('choice %p: today\'s screen', async (choice) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => choice);
    await mount();
    expect(has('family-classic')).toBe(true);
    expect(has('family-new')).toBe(false);
  });

  it('New: the New view', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, id) => (owner === 'u-1' && id === 'family' ? 'new' : 'classic'));
    await mount();
    expect(has('family-new')).toBe(true);
    expect(has('family-classic')).toBe(false);
  });

  it('while the saved choice is still being read: nothing, so neither style flashes', async () => {
    ScreenStylesService.isLoaded.mockImplementation(() => false);
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'new');
    await mount();
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });
});
