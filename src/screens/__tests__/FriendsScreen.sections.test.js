/**
 * 032 T041 -- a friend whose sections are all withheld still gets a whole card (FR-027, SC-007,
 * US7-AS1/AS2): name and the app's default avatar, no broken image, no empty rows, no "undefined".
 */

jest.mock('../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'nadia', name: 'Nadia Karam' }, accessToken: 'tok' }),
}));
jest.mock('../../services/SocialService', () => ({ getFriends: jest.fn() }));
jest.mock('../../services/HomeService', () => ({
  getConnections: jest.fn(),
  getFavourites: jest.fn(),
  setFavourite: jest.fn(),
  subscribeFavourites: jest.fn(() => () => {}),
}));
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

import React from 'react';
import { Image, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as HomeService from '../../services/HomeService';
import * as SocialService from '../../services/SocialService';
import FriendsScreen from '../FriendsScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const bare = { id: 'bare', name: 'Bare Name', avatar: null, location: null, birthday: null, education: null, work: null };
const full = { ...bare, id: 'full', name: 'Full Card', avatar: 'full.png', work: 'NHS' };

async function mount(friends) {
  SocialService.getFriends.mockResolvedValue(friends);
  HomeService.getConnections.mockResolvedValue({ self: 'nadia', family: [], friends: [] });
  HomeService.getFavourites.mockResolvedValue([]);
  let tree;
  await act(async () => { tree = renderer.create(<FriendsScreen />); });
  await act(async () => {});
  return tree;
}

const texts = (tree) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join('|');

describe('Friends cards for a friend with every section withheld', () => {
  it('renders the name with no broken image and no "undefined"', async () => {
    const tree = await mount([bare]);
    expect(texts(tree)).toContain('Bare Name');
    expect(texts(tree)).not.toContain('undefined');
    // Initials stand in for the photo, so the card adds no <Image> at all. The one <Image> left is
    // the screen header's own avatar (the signed-in user's), which is not a friend card.
    expect(tree.root.findAllByType(Image)).toHaveLength(1);
  });

  it('renders no empty detail rows (no labels without values)', async () => {
    const tree = await mount([bare]);
    const out = texts(tree);
    for (const label of ['Lives in', 'Born', 'Went to', 'Works at']) expect(out).not.toContain(label);
  });

  it('still shows a real photo and a widened section for a friend who has them', async () => {
    const tree = await mount([full]);
    expect(tree.root.findAllByType(Image).map((i) => i.props.source.uri)).toContain('full.png');
    expect(texts(tree)).toContain('Works at');
    expect(texts(tree)).toContain('NHS');
  });
});
