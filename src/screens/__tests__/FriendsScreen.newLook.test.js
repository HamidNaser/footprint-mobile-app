/** 092 T002 (FR-001, FR-005, FR-017, FR-018, SC-001): the New-only `newLook` prop on Friends.
 * With it, the screen keeps its loading, state and handlers and draws the given view with a `model`;
 * no sheet and no location button. Without it, today's output. */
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
const mockStarFor = jest.fn(() => null);
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => mockStarFor }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FriendsScreen from '../FriendsScreen';
import { useAuth } from '../../context/AuthContext';
import * as SocialService from '../../services/SocialService';
import { findFriendLinkId } from '../../services/RequestsService';
import { removeFriend } from '../../services/ProfileService';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';

global.IS_REACT_ACT_ENVIRONMENT = true;

const samir = { id: 'u-samir', name: 'Samir Nasser', avatar: 'a.png', location: 'Haifa', birthday: null, education: 'MIT', work: null };
const lina = { id: 'u-lina', name: 'Lina Odeh', avatar: null, location: null, birthday: null, education: null, work: null };
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const byTestId = (root, id) => root.root.findAll((n) => n.props?.testID === id);

// A stand-in for the New view: it records the model it was given.
let lastModel;
function StandIn({ model }) {
  lastModel = model;
  return <Text testID="new-friends-stand-in" style={{ color: 'black' }}>new</Text>;
}

let navigation;
async function mount(props = {}) {
  let root;
  await act(async () => { root = renderer.create(<FriendsScreen navigation={navigation} route={{ name: 'FriendsHome' }} {...props} />); });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  lastModel = undefined;
  navigation = { navigate: jest.fn() };
  SocialService.getFriends.mockResolvedValue([samir, lina]);
  findFriendLinkId.mockResolvedValue('fl1');
  removeFriend.mockResolvedValue({ stillConnected: null });
  useAuth.mockReturnValue({ user: { id: 'u-hamid', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('with newLook', () => {
  it('draws only the given view, with the loaded friends, tree and state', async () => {
    const root = await mount({ newLook: StandIn });
    expect(root.root.findAll((n) => n.type === Text && n.props.testID === 'new-friends-stand-in')).toHaveLength(1);
    expect(lastModel.friends).toEqual([samir, lina]);
    expect(lastModel.treeData.categories.length).toBeGreaterThan(0);
    expect(lastModel.ungrouped).toEqual([lina]);
    expect(lastModel.loading).toBe(false);
    expect(lastModel.failed).toBe(false);
    expect(lastModel.refreshing).toBe(false);
    expect(lastModel.starFor).toBe(mockStarFor);
    expect(lastModel.selectedFriend).toBeNull();
    expect(typeof lastModel.loadFriends).toBe('function');
    expect(typeof lastModel.handleRefresh).toBe('function');
  });

  it('has no sheet, no location button and none of Classic', async () => {
    const root = await mount({ newLook: StandIn });
    expect(byTestId(root, 'person-sheet')).toHaveLength(0);
    expect(byTestId(root, 'remove-sheet')).toHaveLength(0);
    expect(byTestId(root, 'icon-location')).toHaveLength(0);
    expect(byTestId(root, 'friend-menu-button')).toHaveLength(0);
    const texts = root.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
    expect(texts).not.toContain('Friends');
    expect(texts).not.toContain('List');
  });

  it('the friend open handler opens their journal with today\'s parameters, never a userId key', async () => {
    await mount({ newLook: StandIn });
    await act(async () => { lastModel.onFriendPress(samir); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', {
      person: { id: 'u-samir', name: 'Samir Nasser', avatar: 'a.png' },
      isGroup: false,
      sourceType: 'friend',
    });
    expect(navigation.navigate.mock.calls[0][1]).not.toHaveProperty('userId');
    expect(lastModel.selectedFriend).toBe(samir);
  });

  it('the group open handler opens the group journal with today\'s parameters', async () => {
    await mount({ newLook: StandIn });
    await act(async () => { lastModel.onOrgPress({ id: 'o1', name: 'MIT', friends: [samir] }); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', {
      persons: [{ id: 'u-samir', name: 'Samir Nasser', avatar: 'a.png' }],
      isGroup: true,
      groupName: 'MIT Friends',
      sourceType: 'friend',
    });
    expect(navigation.navigate.mock.calls[0][1]).not.toHaveProperty('userId');
  });

  it('viewProfile(friend) opens PersonProfile with the first name and from Friends', async () => {
    await mount({ newLook: StandIn });
    await act(async () => { lastModel.viewProfile(samir); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', { userId: 'u-samir', name: 'Samir', from: 'Friends' });
  });

  it('removeFriendNow(friend, reason) finds the link, removes it, clears the family tree cache and reloads', async () => {
    await mount({ newLook: StandIn });
    SocialService.getFriends.mockClear();
    let result;
    await act(async () => { result = await lastModel.removeFriendNow(samir, 'wrong_person'); });
    expect(findFriendLinkId).toHaveBeenCalledWith('u-samir', 'tok');
    expect(removeFriend).toHaveBeenCalledWith('tok', 'fl1', 'wrong_person');
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
    expect(SocialService.getFriends).toHaveBeenCalled();
    expect(result).toEqual({ stillConnected: null });
  });

  it('removeFriendNow fails, removing nothing, when the link cannot be found', async () => {
    findFriendLinkId.mockResolvedValue(null);
    await mount({ newLook: StandIn });
    await expect(lastModel.removeFriendNow(samir, 'ended')).rejects.toThrow();
    expect(removeFriend).not.toHaveBeenCalled();
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
  });

  it('handleRefresh reads the friends again', async () => {
    await mount({ newLook: StandIn });
    SocialService.getFriends.mockClear();
    await act(async () => { await lastModel.handleRefresh(); });
    expect(SocialService.getFriends).toHaveBeenCalledTimes(1);
    expect(lastModel.refreshing).toBe(false);
  });
});

describe('without newLook', () => {
  it('draws today\'s screen: header, switch, the dots and the location button; no stand-in', async () => {
    const root = await mount();
    expect(lastModel).toBeUndefined();
    const texts = root.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));
    expect(texts).toContain('Friends');
    expect(texts).toContain('List');
    expect(root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'friend-menu-button').length).toBe(2);
    expect(byTestId(root, 'icon-location').length).toBeGreaterThan(0);
  });

  it('Classic View profile and Remove still act on the sheet\'s friend', async () => {
    const root = await mount();
    const dots = () => root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'friend-menu-button');
    await act(async () => { dots()[0].props.onPress(); });
    await act(async () => { byTestId(root, 'person-sheet-row-viewProfile')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', { userId: 'u-samir', name: 'Samir', from: 'Friends' });

    await act(async () => { dots()[0].props.onPress(); });
    await act(async () => { byTestId(root, 'person-sheet-row-removeFriend')[0].props.onPress(); });
    await act(async () => { await byTestId(root, 'remove-sheet-ended')[0].props.onPress(); });
    await flush();
    expect(removeFriend).toHaveBeenCalledWith('tok', 'fl1', 'ended');
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
  });
});
