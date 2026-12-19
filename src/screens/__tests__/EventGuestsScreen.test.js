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
    expect(root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'guest-row-u-lina')).toHaveLength(1);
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

// ---- T064: choosing ---------------------------------------------------------------------------
describe('EventGuestsScreen: choosing (US1-AS3, AS5; FR-003, FR-004; EC1, EC2)', () => {
  const tick = async (root, id) => { await act(async () => { byId(root, id).props.onPress(); }); await flush(); };
  const button = (root) => byId(root, 'guests-invite');
  const buttonText = (root) => texts(button(root)).join('');
  const save = async (root) => { await act(async () => { await button(root).props.onPress(); }); await flush(); };

  it('two people and a group of three read "Invite 5 people", with a line naming them', async () => {
    const root = await mount();
    expect(buttonText(root)).toBe('Invite');
    await tick(root, 'group-row-g-neigh'); // two people: u-omar, u-salma
    await tick(root, 'guest-row-u-sami');
    await tick(root, 'guest-row-u-lina');
    expect(buttonText(root)).toBe('Invite 4 people');
    await tick(root, 'guest-row-u-sami'); // untick
    await tick(root, 'group-row-g-cousins'); // three more: u-karim, u-tarek, u-newcomer
    expect(buttonText(root)).toBe('Invite 6 people');
    expect(texts(root)).toContain('Chosen: Cousins, Neighbours, Lina Haddad');
  });

  it('counts a person once when ticked alone and through a group (EC2)', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-karim'); // also in Cousins
    await tick(root, 'group-row-g-cousins');
    expect(buttonText(root)).toBe('Invite 3 people');
    await save(root);
    expect(EventsApi.setGuests).toHaveBeenCalledTimes(1);
    const ids = EventsApi.setGuests.mock.calls[0][1];
    expect(ids).toHaveLength(3);
    expect(new Set(ids)).toEqual(new Set(['u-karim', 'u-tarek', 'u-newcomer']));
  });

  it('says "Invite 1 person" for one', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    expect(buttonText(root)).toBe('Invite 1 person');
  });

  it('keeps ticks across tabs and shows the box ticked', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    act(() => { byId(root, 'guests-tab-favorites').props.onPress(); });
    expect(byId(root, 'guest-row-u-sami').props.accessibilityState.checked).toBe(true);
    expect(buttonText(root)).toBe('Invite 1 person');
  });

  it('expands a ticked group at the tap, so people who joined since the tick are invited and nobody later', async () => {
    const root = await mount();
    await tick(root, 'group-row-g-neigh');
    groupPeople.mockClear();
    groupPeople.mockResolvedValueOnce(['u-omar', 'u-salma', 'u-joined-before-tap']);
    await save(root);
    expect(groupPeople).toHaveBeenCalledWith('g-neigh', 'tok');
    expect(EventsApi.setGuests).toHaveBeenCalledWith('ev1', ['u-omar', 'u-salma', 'u-joined-before-tap']);
    // The group itself is never sent: only person ids.
    expect(JSON.stringify(EventsApi.setGuests.mock.calls)).not.toContain('g-neigh');
  });

  it('does not send a person the host blocked, even from inside a group (FR-005)', async () => {
    getBlocks.mockResolvedValue([{ userId: 'u-omar', name: 'Omar Haddad' }]);
    const root = await mount();
    await tick(root, 'group-row-g-neigh');
    expect(buttonText(root)).toBe('Invite 1 person');
    await save(root);
    expect(EventsApi.setGuests).toHaveBeenCalledWith('ev1', ['u-salma']);
  });

  it('saves the people and goes back', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    await tick(root, 'guest-row-u-salma');
    await save(root);
    expect(EventsApi.setGuests).toHaveBeenCalledWith('ev1', ['u-sami', 'u-salma']);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('an empty choice saves nothing and the button does nothing (EC1)', async () => {
    const root = await mount();
    expect(button(root).props.disabled).toBe(true);
    await save(root);
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('offline says a connection is needed, saves nothing and stays', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    const err = new Error('No internet connection');
    err.isNetworkError = true;
    EventsApi.setGuests.mockRejectedValue(err);
    await save(root);
    expect(texts(root)).toContain('A connection is needed to save guests. Nothing was saved.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(byId(root, 'guest-row-u-sami').props.accessibilityState.checked).toBe(true);
  });

  it('not_a_connection is shown and the screen stays', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    const err = new Error('x');
    err.code = 'not_a_connection';
    EventsApi.setGuests.mockRejectedValue(err);
    await save(root);
    expect(texts(root)).toContain('Some of these people are not in your family or friends. Nothing was saved.');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('a group that is empty at the tap says so, saves nothing and stays', async () => {
    const root = await mount();
    await tick(root, 'group-row-g-neigh');
    const err = new Error('empty');
    err.code = 'nobody_in_group';
    groupPeople.mockRejectedValue(err);
    await save(root);
    expect(texts(root)).toContain('This group has nobody in it right now.');
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('offline from a raw-fetch service (TypeError) says a connection is needed', async () => {
    const root = await mount();
    await tick(root, 'group-row-g-neigh');
    groupPeople.mockRejectedValue(new TypeError('Network request failed'));
    await save(root);
    expect(texts(root)).toContain('A connection is needed to save guests. Nothing was saved.');
    expect(texts(root)).not.toContain('Something went wrong');
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('a code defect (plain Error, no status or code) is not shown as a connection problem', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    EventsApi.setGuests.mockRejectedValue(new Error('x is not a function'));
    await save(root);
    expect(texts(root)).not.toContain('A connection is needed to save guests. Nothing was saved.');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('a group read that fails with a plain Error at the tick is not shown as offline', async () => {
    const root = await mount();
    groupPeople.mockRejectedValue(new Error('x is not a function'));
    await tick(root, 'group-row-g-neigh');
    expect(texts(root)).not.toContain('A connection is needed to save guests. Nothing was saved.');
    expect(texts(root)).toContain('This group could not be read. It was not added.');
  });

  it('a failed read of a group at the tick unticks it and says so', async () => {
    const root = await mount();
    groupPeople.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));
    await tick(root, 'group-row-g-neigh');
    expect(byId(root, 'group-row-g-neigh').props.accessibilityState.checked).toBe(false);
    expect(texts(root)).toContain('This group could not be read. It was not added.');
  });

  it('offline at the tick of a group unticks it and says a connection is needed', async () => {
    const root = await mount();
    groupPeople.mockRejectedValue(new TypeError('Network request failed'));
    await tick(root, 'group-row-g-neigh');
    expect(byId(root, 'group-row-g-neigh').props.accessibilityState.checked).toBe(false);
    expect(texts(root)).toContain('A connection is needed to save guests. Nothing was saved.');
  });

  it('when everyone in the ticked groups is blocked at the save, it says nobody and saves nothing', async () => {
    getBlocks.mockResolvedValue([{ userId: 'u-omar', name: 'Omar Haddad' }]);
    const root = await mount();
    groupPeople.mockResolvedValueOnce(['u-salma']);
    await tick(root, 'group-row-g-neigh');
    groupPeople.mockResolvedValue(['u-omar']);
    await save(root);
    expect(texts(root)).toContain('Nobody matches.');
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('cannot be tapped twice while saving', async () => {
    const root = await mount();
    await tick(root, 'guest-row-u-sami');
    let release;
    EventsApi.setGuests.mockReturnValue(new Promise((r) => { release = r; }));
    act(() => { button(root).props.onPress(); button(root).props.onPress(); });
    await flush();
    expect(EventsApi.setGuests).toHaveBeenCalledTimes(1);
    await act(async () => { release({}); });
  });
});

// ---- T078: taking a guest off (FR-012, US4-AS1) ---------------------------------------------
describe('EventGuestsScreen: taking guests off (FR-012, US4-AS1)', () => {
  const tick = async (root, id) => { await act(async () => { byId(root, id).props.onPress(); }); await flush(); };
  const button = (root) => byId(root, 'guests-invite');
  const buttonText = (root) => texts(button(root)).join('');
  const save = async (root) => { await act(async () => { await button(root).props.onPress(); }); await flush(); };
  const START = { eventId: 'ev1', guests: [{ id: 'u-sami' }, { id: 'u-salma' }, { id: 'u-karim' }] };

  it('opens with the current guests ticked and the others not', async () => {
    const root = await mount(START);
    ['u-sami', 'u-salma', 'u-karim'].forEach((id) => expect(byId(root, `guest-row-${id}`).props.accessibilityState.checked).toBe(true));
    expect(byId(root, 'guest-row-u-omar').props.accessibilityState.checked).toBe(false);
    expect(buttonText(root)).toBe('Invite 3 people');
  });

  it('unticking one and saving sends the list without them', async () => {
    const root = await mount(START);
    await tick(root, 'guest-row-u-salma');
    expect(buttonText(root)).toBe('Invite 2 people');
    await save(root);
    expect(EventsApi.setGuests).toHaveBeenCalledTimes(1);
    expect(EventsApi.setGuests).toHaveBeenCalledWith('ev1', ['u-sami', 'u-karim']);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('keeps everyone else, and adds a new tick beside them', async () => {
    const root = await mount(START);
    await tick(root, 'guest-row-u-sami');
    await tick(root, 'guest-row-u-omar');
    await save(root);
    expect(new Set(EventsApi.setGuests.mock.calls[0][1])).toEqual(new Set(['u-salma', 'u-karim', 'u-omar']));
  });

  it('unticking the last guest still saves, as an empty list, with a fact-only button', async () => {
    const root = await mount({ eventId: 'ev1', guests: ['u-sami'] });
    await tick(root, 'guest-row-u-sami');
    expect(buttonText(root)).toBe('Take everyone off');
    expect(button(root).props.disabled).toBe(false);
    await save(root);
    expect(EventsApi.setGuests).toHaveBeenCalledWith('ev1', []);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('with no guests to start, nothing ticked still saves nothing', async () => {
    const root = await mount({ eventId: 'ev1', guests: [] });
    expect(buttonText(root)).toBe('Invite');
    expect(button(root).props.disabled).toBe(true);
    await save(root);
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
  });
});

describe('EventGuestsScreen: final review fix (fails closed)', () => {
  const tick = async (root, id) => { await act(async () => { byId(root, id).props.onPress(); }); await flush(); };
  const button = (root) => byId(root, 'guests-invite');
  const buttonText = (root) => texts(button(root)).join('');
  const save = async (root) => { await act(async () => { await button(root).props.onPress(); }); await flush(); };

  it('with the load failed and guests on the event, the button is off and nothing is saved', async () => {
    getFamilyLinks.mockRejectedValue(new Error('down'));
    const root = await mount({ eventId: 'ev1', guests: ['u-sami'] });
    expect(button(root).props.disabled).toBe(true);
    await save(root);
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
  });

  it('while still loading, the button is off and saving sends nothing', async () => {
    getFamilyLinks.mockReturnValue(new Promise(() => {}));
    act(() => {
      tree = renderer.create(<EventGuestsScreen navigation={navigation} route={{ params: { eventId: 'ev1', guests: ['u-sami'] } }} />);
    });
    const root = tree.root;
    expect(button(root).props.disabled).toBe(true);
    await save(root);
    expect(EventsApi.setGuests).not.toHaveBeenCalled();
  });

  it('a current guest who is not offered on the page is kept on save', async () => {
    const root = await mount({ eventId: 'ev1', guests: ['u-sami', 'u-gone'] });
    await tick(root, 'guest-row-u-omar');
    await save(root);
    expect(new Set(EventsApi.setGuests.mock.calls[0][1])).toEqual(new Set(['u-gone', 'u-sami', 'u-omar']));
  });

  it('with a hidden guest kept, unticking every offered guest says Save changes and keeps the hidden one', async () => {
    const root = await mount({ eventId: 'ev1', guests: ['u-sami', 'u-gone'] });
    expect(buttonText(root)).toBe('Invite 1 person');
    await tick(root, 'guest-row-u-sami');
    expect(buttonText(root)).toBe('Save changes');
    expect(button(root).props.disabled).toBe(false);
    await save(root);
    expect(EventsApi.setGuests).toHaveBeenCalledWith('ev1', ['u-gone']);
  });

  it('with no hidden guest kept, unticking every guest says Take everyone off', async () => {
    const root = await mount({ eventId: 'ev1', guests: ['u-sami'] });
    await tick(root, 'guest-row-u-sami');
    expect(buttonText(root)).toBe('Take everyone off');
  });

  it('a current guest the host has since blocked stays on the saved list, unseen and uncounted (FR-012)', async () => {
    getBlocks.mockResolvedValue([{ userId: 'u-omar' }]);
    const root = await mount({ eventId: 'ev1', guests: ['u-sami', 'u-omar'] });
    expect(hasId(root, 'guest-row-u-omar')).toBe(false);
    expect(buttonText(root)).toBe('Invite 1 person');
    await tick(root, 'guest-row-u-karim');
    expect(buttonText(root)).toBe('Invite 2 people');
    await save(root);
    expect(new Set(EventsApi.setGuests.mock.calls[0][1])).toEqual(new Set(['u-sami', 'u-omar', 'u-karim']));
  });
});
