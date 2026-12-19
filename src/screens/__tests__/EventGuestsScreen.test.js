/**
 * 069 T063 (US1-AS1, AS2, AS6; FR-001, FR-002, FR-005; screens a-p-pick, a-p-fav) -- the Invite
 * guests page: a full screen with a search box and the tabs All, Favorites, Family, Friends and
 * Groups; a tick box on each person and group; "Family" or "Friend" and a star on a person; the
 * people count on a group; blocked people never offered.
 */
import React from 'react';
import { Text, TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/ProfileService', () => ({ getFamilyLinks: jest.fn(), getFriends: jest.fn() }));
jest.mock('../../services/AudienceService', () => ({ listGroups: jest.fn(), groupPeople: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({ getBlocks: jest.fn() }));
jest.mock('../../hooks/useFavourites', () => ({ useFavourites: jest.fn() }));
jest.mock('../../api', () => ({ EventsApi: { setGuests: jest.fn() } }));
jest.mock('../../components/Avatar', () => () => null);

import EventGuestsScreen from '../EventGuestsScreen';
import { useAuth } from '../../context/AuthContext';
import { getFamilyLinks, getFriends } from '../../services/ProfileService';
import { listGroups, groupPeople } from '../../services/AudienceService';
import { getBlocks } from '../../services/RequestsService';
import { useFavourites } from '../../hooks/useFavourites';
import { EventsApi } from '../../api';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const hasId = (root, id) => root.findAll((n) => n.props.testID === id).length > 0;
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const person = (id, firstName, lastName = 'Haddad') => ({ id, firstName, lastName });

const FAMILY = [person('u-sami', 'Sami'), person('u-lina', 'Lina'), person('u-karim', 'Karim'), person('u-omar', 'Omar')];
const FRIENDS = [person('u-salma', 'Salma'), person('u-tarek', 'Tarek'), person('u-lina', 'Lina')]; // Lina is both
const GROUPS = [
  { id: 'g-cousins', name: 'Cousins', memberCount: 3 },
  { id: 'g-neigh', name: 'Neighbours', memberCount: 2 },
];
const STARRED = ['u-sami', 'u-lina', 'u-salma'];

let tree;
let navigation;
const mount = async (params = { eventId: 'ev1', guests: [] }) => {
  act(() => {
    tree = renderer.create(<EventGuestsScreen navigation={navigation} route={{ params }} />);
  });
  await flush();
  return tree.root;
};
const rowTexts = (root, id) => texts(byId(root, id));

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn() };
  useAuth.mockReturnValue({ accessToken: 'tok' });
  getFamilyLinks.mockResolvedValue({ links: FAMILY.map((relatedUser) => ({ relatedUser })) });
  getFriends.mockResolvedValue({ links: FRIENDS.map((friend) => ({ friend })) });
  listGroups.mockResolvedValue(GROUPS);
  groupPeople.mockImplementation(async (id) => (id === 'g-cousins' ? ['u-karim', 'u-tarek', 'u-newcomer'] : ['u-omar', 'u-salma']));
  getBlocks.mockResolvedValue([]);
  useFavourites.mockReturnValue({ isStarred: (id) => STARRED.includes(id), toggle: jest.fn() });
  EventsApi.setGuests.mockResolvedValue({ id: 'ev1' });
});
afterEach(() => { act(() => tree.unmount()); });

describe('EventGuestsScreen: the page (a-p-pick)', () => {
  it('is a full screen titled Invite guests with a search box and the five tabs', async () => {
    const root = await mount();
    expect(texts(root)).toContain('Invite guests');
    expect(root.findByType(TextInput).props.placeholder).toBe('Search by name');
    ['all', 'favorites', 'family', 'friends', 'groups'].forEach((t) => expect(hasId(root, `guests-tab-${t}`)).toBe(true));
    expect(texts(byId(root, 'guests-tab-favorites'))).toEqual(['★ Favorites']);
    expect(texts(byId(root, 'guests-tab-groups'))).toEqual(['Groups']);
    // The screen holds the whole page; it is not the face-moving PeoplePicker modal.
    expect(root.findAll((n) => n.type === 'Modal')).toHaveLength(0);
  });

  it('lists groups, then each person once, with a tick box on every row', async () => {
    const root = await mount();
    ['group-row-g-cousins', 'group-row-g-neigh', 'guest-row-u-sami', 'guest-row-u-lina', 'guest-row-u-karim',
      'guest-row-u-omar', 'guest-row-u-salma', 'guest-row-u-tarek'].forEach((id) => {
      expect(byId(root, id).props.accessibilityRole).toBe('checkbox');
      expect(byId(root, id).props.accessibilityState.checked).toBe(false);
    });
    expect(root.findAll((n) => n.props.testID === 'guest-row-u-lina')).toHaveLength(1);
  });

  it('shows Family or Friend on a person, and a star on a favourite only', async () => {
    const root = await mount();
    expect(rowTexts(root, 'guest-row-u-sami')).toEqual(expect.arrayContaining(['Sami Haddad', '★', 'Family']));
    expect(rowTexts(root, 'guest-row-u-lina')).toContain('Family'); // both: Family
    expect(rowTexts(root, 'guest-row-u-karim')).not.toContain('★');
    expect(rowTexts(root, 'guest-row-u-karim')).toContain('Family');
    expect(rowTexts(root, 'guest-row-u-salma')).toEqual(expect.arrayContaining(['★', 'Friend']));
    expect(rowTexts(root, 'guest-row-u-tarek')).toContain('Friend');
  });

  it('shows how many people a group holds', async () => {
    const root = await mount();
    expect(rowTexts(root, 'group-row-g-cousins')).toEqual(expect.arrayContaining(['Cousins', 'Group · 3 people']));
    expect(rowTexts(root, 'group-row-g-neigh')).toContain('Group · 2 people');
  });

  it('the Favorites tab lists only favourites (a-p-fav)', async () => {
    const root = await mount();
    act(() => { byId(root, 'guests-tab-favorites').props.onPress(); });
    expect(hasId(root, 'guest-row-u-sami')).toBe(true);
    expect(hasId(root, 'guest-row-u-lina')).toBe(true);
    expect(hasId(root, 'guest-row-u-salma')).toBe(true);
    expect(hasId(root, 'guest-row-u-karim')).toBe(false);
    expect(hasId(root, 'guest-row-u-tarek')).toBe(false);
    expect(hasId(root, 'group-row-g-cousins')).toBe(false);
  });

  it('the Family, Friends and Groups tabs each list their own', async () => {
    const root = await mount();
    act(() => { byId(root, 'guests-tab-family').props.onPress(); });
    expect(hasId(root, 'guest-row-u-karim')).toBe(true);
    expect(hasId(root, 'guest-row-u-lina')).toBe(true);
    expect(hasId(root, 'guest-row-u-tarek')).toBe(false);
    act(() => { byId(root, 'guests-tab-friends').props.onPress(); });
    expect(hasId(root, 'guest-row-u-tarek')).toBe(true);
    expect(hasId(root, 'guest-row-u-lina')).toBe(true); // also a friend
    expect(hasId(root, 'guest-row-u-karim')).toBe(false);
    act(() => { byId(root, 'guests-tab-groups').props.onPress(); });
    expect(hasId(root, 'group-row-g-cousins')).toBe(true);
    expect(hasId(root, 'guest-row-u-sami')).toBe(false);
  });

  it('search filters by name, case-insensitively, within the tab', async () => {
    const root = await mount();
    act(() => { root.findByType(TextInput).props.onChangeText('sal'); });
    expect(hasId(root, 'guest-row-u-salma')).toBe(true);
    expect(hasId(root, 'guest-row-u-sami')).toBe(false);
    expect(hasId(root, 'group-row-g-cousins')).toBe(false);
    act(() => { root.findByType(TextInput).props.onChangeText('cous'); });
    expect(hasId(root, 'group-row-g-cousins')).toBe(true);
    expect(hasId(root, 'guest-row-u-salma')).toBe(false);
  });

  it('never offers a person the host blocked (FR-005)', async () => {
    getBlocks.mockResolvedValue([{ userId: 'u-omar', name: 'Omar Haddad' }]);
    const root = await mount();
    expect(getBlocks).toHaveBeenCalledWith('tok');
    expect(hasId(root, 'guest-row-u-omar')).toBe(false);
    expect(hasId(root, 'guest-row-u-karim')).toBe(true);
  });

  it('fails closed: if blocks cannot be read, nobody is offered and it says so', async () => {
    getBlocks.mockRejectedValue(new Error('down'));
    const root = await mount();
    expect(hasId(root, 'guest-row-u-karim')).toBe(false);
    expect(texts(root)).toContain('Family, friends and groups could not be loaded.');
    expect(hasId(root, 'guests-retry')).toBe(true);
  });

  it('fails closed: if family cannot be read, nobody is offered and it says so', async () => {
    getFamilyLinks.mockRejectedValue(new Error('down'));
    const root = await mount();
    expect(hasId(root, 'guest-row-u-salma')).toBe(false);
    expect(texts(root)).toContain('Family, friends and groups could not be loaded.');
  });

  it('starts with the current guests ticked', async () => {
    const root = await mount({ eventId: 'ev1', guests: ['u-sami', { id: 'u-tarek' }] });
    expect(byId(root, 'guest-row-u-sami').props.accessibilityState.checked).toBe(true);
    expect(byId(root, 'guest-row-u-tarek').props.accessibilityState.checked).toBe(true);
    expect(byId(root, 'guest-row-u-karim').props.accessibilityState.checked).toBe(false);
  });
});
