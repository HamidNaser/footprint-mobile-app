/** 072 T024: the join notice on the Family screen and the "Joined into one person" row on the person. */
jest.setTimeout(30000);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import JoinedIntoOneScreen from '../JoinedIntoOneScreen';
import { useAuth } from '../../context/AuthContext';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

/** SC-004: from the notice, two taps (Look, Undo the join) bring both boxes back. Real service and tree hook, network stood in. */
const MIRA = { id: 'mira', name: 'Mira Sample', isOwner: true, linkedUserId: 'u-mira', ownerId: 'u-mira', parentIds: ['user:u-yusuf'] };
const ACCOUNT = { id: 'user:u-yusuf', name: 'Yusuf Sample', linkedUserId: 'u-yusuf', hasAccount: true, birthYear: 1952, parentIds: [] };
const HAND = { id: 'b1', name: 'Yusuf Sample', addedByHand: true, ownerId: 'u-mira', birthYear: 1952, parentIds: [] };
const JOIN = { id: 'j1', kept: false, keep: { ...HAND }, absorbed: { ...ACCOUNT, ownerId: 'u-yusuf' }, result: { ...ACCOUNT } };
const json = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

let undone; let navigation; let tree;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  undone = false;
  useAuth.mockReturnValue({ user: { id: 'u-mira', firstName: 'Mira' }, accessToken: 'tok' });
  global.fetch = jest.fn(async (url, init) => {
    if (/\/family\/joins\/j1\/undo$/.test(url) && init?.method === 'POST') { undone = true; return json({ id: 'j1', undone: true }); }
    if (/\/family\/joins$/.test(url)) return json({ joins: undone ? [] : [JOIN] });
    if (/\/family$/.test(url)) {
      return json({ members: undone ? [{ ...MIRA, parentIds: ['user:u-yusuf', 'b1'] }, ACCOUNT, HAND] : [MIRA, { ...ACCOUNT, joinedFrom: ['user:u-yusuf', 'b1'] }] });
    }
    return json({});
  });
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
// Signals are coalesced, so a flush waits out the debounce.
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 350)); for (let i = 0; i < 12; i++) await Promise.resolve(); });
const find = (r, id) => r.root.findAll((n) => n.props?.testID === id);
const yusufMenus = (r) => r.root.findAll((n) => typeof n.type === 'string' && n.props?.testID === 'person-menu-button' && n.props.accessibilityLabel === 'More options for Yusuf Sample');

it('Look then Undo the join: the notice goes and both boxes show', async () => {
  let family;
  await act(async () => {
    family = renderer.create(
      <FamilyViewProvider initialView="list"><FamilyScreen navigation={navigation} route={{ name: 'FamilyHome' }} /></FamilyViewProvider>,
    );
  });
  await flush();
  mounted.push(family);
  expect(find(family, 'join-notice-j1').length).toBeGreaterThan(0);
  expect(yusufMenus(family)).toHaveLength(1);

  // Tap 1: Look.
  act(() => { find(family, 'join-notice-look-j1')[0].props.onPress(); });
  expect(navigation.navigate).toHaveBeenCalledWith('JoinedIntoOne', { join: JOIN });
  const { join } = navigation.navigate.mock.calls[0][1];

  // Tap 2: Undo the join, on the screen Look opened.
  let screen;
  await act(async () => {
    screen = renderer.create(<JoinedIntoOneScreen navigation={navigation} route={{ params: { join } }} />);
  });
  mounted.push(screen);
  await act(async () => { screen.root.findByProps({ testID: 'joined-undo' }).props.onPress(); });
  await flush();

  expect(navigation.goBack).toHaveBeenCalledTimes(1);
  expect(find(family, 'join-notice-j1')).toHaveLength(0);
  expect(yusufMenus(family)).toHaveLength(2);
});
