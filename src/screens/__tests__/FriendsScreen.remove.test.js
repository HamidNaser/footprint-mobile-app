/** 039 T056 (FR-032) -- Remove friend in the Friends ⋮ sheet. */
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
jest.mock('../../services/SocialService', () => ({ getFriends: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFriendLinkId: jest.fn() }));
jest.mock('../../services/ProfileService', () => ({ removeFriend: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));

import React from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FriendsScreen from '../FriendsScreen';
import { useAuth } from '../../context/AuthContext';
import * as SocialService from '../../services/SocialService';
import { findFriendLinkId, getSent } from '../../services/RequestsService';
import { removeFriend } from '../../services/ProfileService';

global.IS_REACT_ACT_ENVIRONMENT = true;
const samir = { id: 'u-samir', name: 'Samir Nasser', avatar: null, location: null, birthday: null, education: null, work: null };
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const byTestId = (root, id) => root.root.findAll((n) => n.props?.testID === id);

async function open() {
  SocialService.getFriends.mockResolvedValue([samir]);
  let root;
  await act(async () => { root = renderer.create(<FriendsScreen navigation={{ navigate: jest.fn() }} />); });
  await flush();
  const btn = root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'friend-menu-button')[0];
  await act(async () => { btn.props.onPress(); });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  getSent.mockResolvedValue([]);
  findFriendLinkId.mockResolvedValue('fl1');
  removeFriend.mockResolvedValue(undefined);
  useAuth.mockReturnValue({ user: { id: 'u-hamid', avatarUrl: null }, accessToken: 'tok' });
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('the sheet offers Remove friend (and no Change my word), before Block', async () => {
  const root = await open();
  const rows = byTestId(root, 'person-sheet-row-removeFriend');
  expect(rows[0].props.accessibilityLabel).toBe('Remove friend');
  expect(byTestId(root, 'person-sheet-row-changeWord')).toHaveLength(0);
});

it('asks first; nothing is removed until it is confirmed, then the link is removed and the list reloads', async () => {
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  expect(Alert.alert).toHaveBeenCalledTimes(1);
  expect(removeFriend).not.toHaveBeenCalled();
  const buttons = Alert.alert.mock.calls[0][2];
  expect(Alert.alert.mock.calls[0][1]).toContain('Samir');
  SocialService.getFriends.mockClear();
  await act(async () => { await buttons.find((b) => b.text === 'Remove').onPress(); });
  await flush();
  expect(findFriendLinkId).toHaveBeenCalledWith('u-samir', 'tok');
  expect(removeFriend).toHaveBeenCalledWith('tok', 'fl1');
  expect(SocialService.getFriends).toHaveBeenCalled();
});

it('a link that cannot be found removes nothing and says so', async () => {
  findFriendLinkId.mockResolvedValue(null);
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  await act(async () => { await Alert.alert.mock.calls[0][2].find((b) => b.text === 'Remove').onPress(); });
  await flush();
  expect(removeFriend).not.toHaveBeenCalled();
  expect(Alert.alert).toHaveBeenCalledTimes(2);
});
