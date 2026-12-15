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
jest.mock('../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));

import React from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FriendsScreen from '../FriendsScreen';
import { useAuth } from '../../context/AuthContext';
import * as SocialService from '../../services/SocialService';
import { findFriendLinkId, getSent } from '../../services/RequestsService';
import { removeFriend } from '../../services/ProfileService';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';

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
  expect(rows[0].props.accessibilityLabel).toBe('Remove');
  expect(byTestId(root, 'person-sheet-row-changeWord')).toHaveLength(0);
});

const press = async (root, id) => { await act(async () => { await byTestId(root, id)[0].props.onPress(); }); await flush(); };

it('asks why first; nothing is removed until a choice is made, then the link is removed with its reason and the list reloads', async () => {
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(byTestId(root, 'remove-sheet').length).toBeGreaterThan(0);
  expect(removeFriend).not.toHaveBeenCalled();
  SocialService.getFriends.mockClear();
  await press(root, 'remove-sheet-ended');
  expect(findFriendLinkId).toHaveBeenCalledWith('u-samir', 'tok');
  expect(removeFriend).toHaveBeenCalledWith('tok', 'fl1', 'ended');
  expect(SocialService.getFriends).toHaveBeenCalled();
});

it('wrong person goes through Are you sure? and sends wrong_person', async () => {
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  await press(root, 'remove-sheet-wrong');
  expect(removeFriend).not.toHaveBeenCalled();
  await press(root, 'remove-sheet-yes');
  expect(removeFriend).toHaveBeenCalledWith('tok', 'fl1', 'wrong_person');
});

it('ended while another link remains says so (US3-AS6)', async () => {
  removeFriend.mockResolvedValue({ stillConnected: 'family' });
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  await press(root, 'remove-sheet-ended');
  const t = root.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
  expect(t).toContain('Removed. Samir is still your family.');
});

it('a link that cannot be found removes nothing, shows the usual error and no Removed line', async () => {
  findFriendLinkId.mockResolvedValue(null);
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  await press(root, 'remove-sheet-ended');
  expect(removeFriend).not.toHaveBeenCalled();
  expect(byTestId(root, 'remove-sheet-failed').length).toBeGreaterThan(0);
  expect(byTestId(root, 'remove-sheet-done')).toHaveLength(0);
});

it.each([['remove-sheet-ended', 'ended'], ['wrong', 'wrong_person']])('clears the saved family tree after a successful remove (%s)', async (btn, reason) => {
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  if (btn === 'wrong') { await press(root, 'remove-sheet-wrong'); await press(root, 'remove-sheet-yes'); }
  else await press(root, btn);
  expect(removeFriend).toHaveBeenCalledWith('tok', 'fl1', reason);
  expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
});

it('does not clear the tree when the remove fails', async () => {
  removeFriend.mockRejectedValue(new Error('x'));
  const root = await open();
  await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
  await press(root, 'remove-sheet-ended');
  expect(clearFamilyTreeCache).not.toHaveBeenCalled();
});
