/** 039 T048 -- Invite family on Family and Invite a friend on Friends (FR-026c); no decorative person-add icons. */
jest.setTimeout(30000);
jest.mock('react-native-safe-area-context', () => {
  const R = require('react'); const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...r }) => R.createElement(View, r, children), SafeAreaProvider: ({ children }) => children, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('@expo/vector-icons', () => {
  const R = require('react'); const { Text } = require('react-native');
  const Icon = ({ name }) => R.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(), getFamilyAccess: jest.fn(), getFamilyOf: jest.fn() }));
jest.mock('../../services/SocialService', () => ({ getFriends: jest.fn() }));
jest.mock('../../services/HomeService', () => ({
  getConnections: jest.fn(), getFavourites: jest.fn(), setFavourite: jest.fn(), subscribeFavourites: jest.fn(() => () => {}),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), getSummary: jest.fn(), sendFamily: jest.fn(), sendFriend: jest.fn(), createLink: jest.fn() }));

import React from 'react';
import { Text, Share } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import FamilyScreen from '../FamilyScreen';
import FriendsScreen from '../FriendsScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyOf } from '../../services/FamilyService';
import { getFriends } from '../../services/SocialService';
import * as HomeService from '../../services/HomeService';
import { getSummary, createLink } from '../../services/RequestsService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const person = { id: 'p1', name: 'Karim Haddad', avatar: null, isMe: false };
const tree0 = {
  branchData: [], listData: [{ id: 'f1', name: 'Karim Haddad', avatar: null, spouse: null, children: [] }],
  peopleData: [], isLoading: false, error: null, refresh: jest.fn(),
};
const nav = () => ({ navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) });
const texts = (t) => t.root.findAllByType(Text).map((n) => [].concat(n.props.children).flat(3).filter((c) => typeof c === 'string').join(''));
const icons = (t) => t.root.findAll((n) => n.props.testID === 'icon-person-add');

beforeEach(() => {
  useAuth.mockReturnValue({ user: { id: 'u1', firstName: 'A', lastName: 'B' }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue(tree0);
  getSummary.mockResolvedValue({ waitingCount: 0 });
  getFriends.mockResolvedValue([{ id: 'x', name: 'Rami Saleh', avatar: null }]);
  HomeService.getConnections.mockResolvedValue({ self: 'u1', family: [], friends: [] });
  HomeService.getFavourites.mockResolvedValue([]);
});

describe('Family', () => {
  const mount = async (route = {}) => {
    let t;
    await act(async () => { t = renderer.create(<FamilyViewProvider><FamilyScreen navigation={nav()} route={route} /></FamilyViewProvider>); });
    return t;
  };
  it('shows a solid Invite family button that opens the family sheet, and no decorative person-add icons', async () => {
    const t = await mount();
    const b = t.root.findByProps({ testID: 'invite-family-button' });
    expect(texts(t)).toContain('Invite family');
    expect(icons(t)).toHaveLength(0);
    await act(async () => b.props.onPress());
    expect(texts(t)).toContain('Already on FootPrint? Add by email or FootPrint ID');
    expect(texts(t)).toContain('This person is my:');
  });
  // Final review item 8 (prototype add-family) put Invite family first, then "Requests n >".
  // 078 FR-012 / T039: the two now share one line with "Add a relative", in the order
  // "Add a relative", "Requests", "Invite family" (spec and the 078 prototype).
  it('puts Requests before Invite family, on one line', async () => {
    getSummary.mockResolvedValue({ waitingCount: 3 });
    const t = await mount();
    const order = [];
    t.root.findAll((n) => {
      const id = n.props?.testID;
      if ((id === 'invite-family-button' || id === 'family-requests-banner') && order[order.length - 1] !== id) order.push(id);
      return false;
    });
    expect(order).toEqual(['family-requests-banner', 'invite-family-button']);
  });
  it('shows no Invite family button on somebody else\'s family', async () => {
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
    const t = await mount({ name: 'FamilyOf', params: { userId: 'u-other', firstName: 'Karim' } });
    expect(t.root.findAllByProps({ testID: 'invite-family-button' })).toHaveLength(0);
  });
});

describe('Friends', () => {
  it('shows Invite a friend that opens the friend sheet, and no decorative person-add icons', async () => {
    let t;
    await act(async () => { t = renderer.create(<FriendsScreen navigation={nav()} />); });
    await act(async () => {});
    expect(texts(t)).toContain('Invite a friend');
    expect(icons(t)).toHaveLength(0);
    await act(async () => t.root.findByProps({ testID: 'invite-friend-button' }).props.onPress());
    expect(texts(t)).toContain('Already on FootPrint? Add by email or FootPrint ID');
    expect(texts(t)).not.toContain('This person is my:');
  });
});

describe('Send invitation (T053): the sheet opens the link mode and then the share list', () => {
  it('Family: Send invitation -> optional word -> Skip -> createLink and Share', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    createLink.mockResolvedValue({ code: 'c', url: 'https://x/invite/c', expiresAt: 'e' });
    let t;
    await act(async () => { t = renderer.create(<FamilyViewProvider><FamilyScreen navigation={nav()} route={{}} /></FamilyViewProvider>); });
    await act(async () => t.root.findByProps({ testID: 'invite-family-button' }).props.onPress());
    await act(async () => t.root.findByProps({ testID: 'add-someone-send-invitation' }).props.onPress());
    expect(texts(t)).toContain('This person is my (optional):');
    await act(async () => { t.root.findByProps({ testID: 'invite-link-skip' }).props.onPress(); await Promise.resolve(); await Promise.resolve(); });
    expect(createLink).toHaveBeenCalledWith({ kind: 'family' }, 'tok');
    expect(shareSpy).toHaveBeenCalledWith({ message: 'A B invited you to FootPrint. Join here: https://x/invite/c' });
    shareSpy.mockRestore();
  });
  it('Friends: Send invitation -> optional category -> Skip -> createLink', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    createLink.mockResolvedValue({ code: 'c', url: 'https://x/invite/c', expiresAt: 'e' });
    let t;
    await act(async () => { t = renderer.create(<FriendsScreen navigation={nav()} />); });
    await act(async () => {});
    await act(async () => t.root.findByProps({ testID: 'invite-friend-button' }).props.onPress());
    await act(async () => t.root.findByProps({ testID: 'add-someone-send-invitation' }).props.onPress());
    expect(texts(t)).toContain('Friend category (optional):');
    await act(async () => { t.root.findByProps({ testID: 'invite-link-skip' }).props.onPress(); await Promise.resolve(); await Promise.resolve(); });
    expect(createLink).toHaveBeenCalledWith({ kind: 'friend' }, 'tok');
    expect(shareSpy).toHaveBeenCalled();
    shareSpy.mockRestore();
  });
});
