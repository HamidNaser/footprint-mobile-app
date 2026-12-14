/**
 * 028 T023 -- stars on the Friends screen (US5, FR-020, research R8).
 *
 * Every friend in the List view (`FriendListCard`) and the Tree view (`FriendCard`, including the
 * "Not in a group" cards) carries a ☆ / ★ keyed by `friend.id`; an organisation header is a group
 * and has none. Never a star on yourself, and stars show only for people in family ∪ friends from
 * `getConnections()` -- none at all when connections cannot be read.
 *
 * There was no FriendsScreen test before this one, so this file is also the regression net for
 * "nothing else changes": each card's existing controls still render and every tap still routes
 * as it did.
 */

let mockUser = { id: 'nadia', name: 'Nadia Karam' };
let mockToken = 'tok';
jest.mock('../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, accessToken: mockToken }),
}));

jest.mock('../../services/SocialService', () => ({
  getFriends: jest.fn(),
}));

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
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as HomeService from '../../services/HomeService';
import * as SocialService from '../../services/SocialService';
import FriendsScreen from '../FriendsScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// Friends: Lina (Leeds University, NHS), Rana (Leeds University, BBC), Karim (King's College,
// BBC), Zoe (no school or work: "Not in a group"), and Eve, who is on the list but not one of
// your connections as the server reads them.
// ---------------------------------------------------------------------------

const f = (id, name, extra = {}) => ({
  id, name, avatar: null, location: null, birthday: null, education: null, work: null, ...extra,
});

const lina = f('lina', 'Lina Haddad', {
  location: 'Leeds', birthday: '4 May 1991', education: 'Leeds University', work: 'NHS',
});
const rana = f('rana', 'Rana Bitar', {
  location: 'Manchester', birthday: '19 Jan 1990', education: 'Leeds University', work: 'BBC',
});
const karim = f('karim', 'Karim Nassar', {
  location: 'London', education: "King's College", work: 'BBC',
});
const zoe = f('zoe', 'Zoe Adams', { location: 'York' });
const eve = f('eve', 'Eve Stone', { location: 'Bath' });

const CONNECTIONS = {
  self: 'nadia',
  family: ['huda', 'nadia'],
  friends: ['lina', 'rana', 'karim', 'zoe'],
};

let navigation;

beforeEach(() => {
  mockUser = { id: 'nadia', name: 'Nadia Karam' };
  mockToken = 'tok';
  navigation = { navigate: jest.fn() };
  SocialService.getFriends.mockReset().mockResolvedValue([lina, rana, karim, zoe, eve]);
  HomeService.getConnections.mockReset().mockResolvedValue(CONNECTIONS);
  HomeService.getFavourites.mockReset().mockResolvedValue(['rana']);
  HomeService.setFavourite.mockReset().mockResolvedValue(undefined);
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

function parentTouchable(node) {
  let at = node.parent;
  while (at && at.type !== TouchableOpacity) at = at.parent;
  return at;
}

const textOf = (children) => [].concat(children).filter((c) => typeof c === 'string' || typeof c === 'number').join('');

const texts = (root, text) => root.root.findAll(
  (n) => n.type === Text && textOf(n.props.children) === text,
);
const hasText = (root, text) => texts(root, text).length > 0;

async function mount(view) {
  let root;
  await act(async () => { root = renderer.create(<FriendsScreen navigation={navigation} />); });
  await flush();
  if (view) {
    await act(async () => { parentTouchable(texts(root, view)[0]).props.onPress(); });
  }
  return root;
}

/** Every card a name sits on (a friend may appear under several organisations in the Tree). */
const cardsOf = (root, name) => texts(root, name).map(parentTouchable);
const cardOf = (root, name) => cardsOf(root, name)[0];

const stars = (root) => root.root.findAll(
  (n) => n.type === TouchableOpacity && n.props.testID === 'star-button',
);
const starLabels = (root) => stars(root).map((s) => s.props.accessibilityLabel).sort();
const starsFor = (root, name) => stars(root).filter(
  (s) => s.props.accessibilityLabel.includes(` ${name} `),
);
const glyphOf = (star) => star.findByType(Text).props.children;
const icons = (root, name) => root.root.findAll(
  (n) => n.type === Text && n.props.testID === `icon-${name}`,
);
const within = (node, target) => node.findAll((n) => n === target).length === 1;

const personRoute = (friend) => ['PersonJournal', {
  person: { id: friend.id, name: friend.name, avatar: friend.avatar },
  isGroup: false,
  sourceType: 'friend',
}];

// ---------------------------------------------------------------------------

describe('FriendsScreen stars -- List view', () => {
  it('a star on every connected friend; none on someone outside your connections', async () => {
    const root = await mount();
    expect(starLabels(root)).toEqual([
      'Add Karim Nassar to Favorites',
      'Add Lina Haddad to Favorites',
      'Add Zoe Adams to Favorites',
      'Remove Rana Bitar from Favorites',
    ]);
    expect(glyphOf(starsFor(root, 'Rana Bitar')[0])).toBe('★');
    expect(glyphOf(starsFor(root, 'Lina Haddad')[0])).toBe('☆');
    // Each star sits on its own friend's card.
    expect(within(cardOf(root, 'Lina Haddad'), starsFor(root, 'Lina Haddad')[0])).toBe(true);
    expect(starsFor(root, 'Eve Stone')).toHaveLength(0);
  });

  it("tapping a star saves it by friend.id and does not open the journal; the card's tap still does", async () => {
    const root = await mount();
    await act(async () => {
      starsFor(root, 'Lina Haddad')[0].props.onPress({ stopPropagation: jest.fn() });
    });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('lina', true, 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(glyphOf(starsFor(root, 'Lina Haddad')[0])).toBe('★');

    act(() => { cardOf(root, 'Lina Haddad').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(...personRoute(lina));
    act(() => { cardOf(root, 'Eve Stone').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(...personRoute(eve));
  });

  it('nothing else changes: no decorative person-add (039 T048) and the detail rows', async () => {
    const root = await mount();
    expect(icons(root, 'person-add')).toHaveLength(0);
    expect(hasText(root, 'Lives in')).toBe(true);
    expect(hasText(root, 'Leeds')).toBe(true);
    expect(hasText(root, '4 May 1991')).toBe(true);
    expect(hasText(root, 'Went to')).toBe(true);
    expect(hasText(root, 'Leeds University')).toBe(true);
    expect(texts(root, 'Works at')).toHaveLength(3);
    expect(hasText(root, 'NHS')).toBe(true);
  });
});

describe('FriendsScreen stars -- Tree view', () => {
  it('a star on each friend card under every organisation and in "Not in a group"', async () => {
    const root = await mount('Tree');
    // Lina: Leeds University + NHS. Rana: Leeds University + BBC. Karim: King's College + BBC.
    // Zoe: Not in a group. Eve fits no group either, but is not a connection.
    expect(starsFor(root, 'Lina Haddad')).toHaveLength(2);
    expect(starsFor(root, 'Rana Bitar')).toHaveLength(2);
    expect(starsFor(root, 'Karim Nassar')).toHaveLength(2);
    expect(starsFor(root, 'Zoe Adams')).toHaveLength(1);
    expect(starsFor(root, 'Eve Stone')).toHaveLength(0);
    expect(stars(root)).toHaveLength(7);
    cardsOf(root, 'Lina Haddad').forEach((card) => {
      expect(card.findAll((n) => n.props?.testID === 'star-button' && n.type === TouchableOpacity))
        .toHaveLength(1);
    });
  });

  it('no star on an organisation header, whose tap still opens the group journal', async () => {
    const root = await mount('Tree');
    const header = cardOf(root, 'BBC');
    expect(header.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'star-button'))
      .toHaveLength(0);
    // The header itself has no star; the cards beneath it are not inside the header.
    expect(hasText(root, '2 friends')).toBe(true);
    expect(hasText(root, '1 friend')).toBe(true);

    act(() => { header.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', {
      persons: [
        { id: 'rana', name: 'Rana Bitar', avatar: null },
        { id: 'karim', name: 'Karim Nassar', avatar: null },
      ],
      isGroup: true,
      groupName: 'BBC Friends',
      sourceType: 'friend',
    });
  });

  it("a friend card's tap still opens the journal; its star does not", async () => {
    const root = await mount('Tree');
    await act(async () => {
      starsFor(root, 'Rana Bitar')[0].props.onPress({ stopPropagation: jest.fn() });
    });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('rana', false, 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();
    // Both of Rana's cards show the same star.
    starsFor(root, 'Rana Bitar').forEach((s) => expect(glyphOf(s)).toBe('☆'));

    act(() => { cardOf(root, 'Karim Nassar').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(...personRoute(karim));
    act(() => { cardOf(root, 'Zoe Adams').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(...personRoute(zoe));
  });

  it('nothing else changes: person-circle actions, categories, header chevrons, your card', async () => {
    const root = await mount('Tree');
    // 6 grouped cards + Zoe + Eve.
    expect(icons(root, 'person-circle-outline')).toHaveLength(8);
    // Leeds University, King's College, NHS, BBC.
    expect(icons(root, 'chevron-forward')).toHaveLength(4);
    expect(hasText(root, 'Not in a group (2)')).toBe(true);
    expect(hasText(root, 'Nadia Karam')).toBe(true);
  });
});

describe('FriendsScreen stars -- who decides', () => {
  it('reads connections once with the token, and a token rotation does not re-read', async () => {
    let root;
    await act(async () => { root = renderer.create(<FriendsScreen navigation={navigation} />); });
    await flush();
    expect(HomeService.getConnections).toHaveBeenCalledTimes(1);
    expect(HomeService.getConnections).toHaveBeenCalledWith('tok');
    mockToken = 'tok-2';
    await act(async () => { root.update(<FriendsScreen navigation={navigation} />); });
    await flush();
    expect(HomeService.getConnections).toHaveBeenCalledTimes(1);
  });

  it('connections that cannot be read -> no stars in either view, everything else unchanged', async () => {
    HomeService.getConnections.mockRejectedValue(new Error('ConnectionsUnavailableError'));
    const root = await mount();
    expect(stars(root)).toHaveLength(0);
    expect(icons(root, 'person-add')).toHaveLength(0);
    act(() => { cardOf(root, 'Lina Haddad').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(...personRoute(lina));

    await act(async () => { parentTouchable(texts(root, 'Tree')[0]).props.onPress(); });
    expect(stars(root)).toHaveLength(0);
    expect(icons(root, 'person-circle-outline')).toHaveLength(8);
  });

  it('never a star on yourself, even when you appear among friends and connections', async () => {
    const me = f('nadia', 'Nadia Self', { location: 'Leeds' });
    SocialService.getFriends.mockResolvedValue([lina, me]);
    HomeService.getConnections.mockResolvedValue({ ...CONNECTIONS, friends: ['lina', 'nadia'] });
    const root = await mount();
    expect(starsFor(root, 'Nadia Self')).toHaveLength(0);
    expect(starsFor(root, 'Lina Haddad')).toHaveLength(1);
  });

  it('the signed-in id is also yourself, when the server names a different self', async () => {
    SocialService.getFriends.mockResolvedValue([lina, f('nadia', 'Nadia Self')]);
    HomeService.getConnections.mockResolvedValue({ self: 'other', family: [], friends: ['lina', 'nadia'] });
    const root = await mount();
    expect(starsFor(root, 'Nadia Self')).toHaveLength(0);
    expect(starsFor(root, 'Lina Haddad')).toHaveLength(1);
  });
});
