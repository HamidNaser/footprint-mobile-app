/**
 * 028 T022 -- stars on the Family screen (US5, FR-020, research R8).
 *
 * Every person in the List, Me and Members views carries a ☆ / ★, except yourself and anybody
 * without an account; a household's head card (and head row) carries the **head person's** star
 * while its tap still opens the household. Stars show only for people in family ∪ friends from
 * `getConnections()`, and not at all when connections cannot be read.
 *
 * There was no FamilyScreen test before this one, so this file is also the regression net for
 * "nothing else changes": the existing controls still render in each view and every row's tap
 * still routes as `familyTapRouting.js` says.
 */

let mockUser = { id: 'nadia' };
let mockToken = 'tok';
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, accessToken: mockToken }),
}));

let mockTree;
jest.mock('../../hooks/useFamilyTree', () => ({
  useFamilyTree: () => mockTree,
}));

jest.mock('../../services/FamilyService', () => ({
  ...jest.requireActual('../../services/FamilyService'),
  getEveryone: jest.fn(),
  getMemoryCounts: jest.fn(async () => ({})),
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
import { getEveryone } from '../../services/FamilyService';
import FamilyScreen from '../FamilyScreen';
import { personRouteParams, householdRouteParams } from '../familyTapRouting';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------
// The family: Nadia (you) with Tarek, Yara and Adam (no account); Huda with Fadi, Omar and
// Sami (an account, but not one of your connections).
// ---------------------------------------------------------------------------

const p = (id, name, linkedUserId, extra = {}) => ({
  id: `n-${id}`, name, avatar: null, linkedUserId, ...extra,
});

const tarek = p('tarek', 'Tarek Karam', 'tarek', { role: 'Husband' });
const yara = p('yara', 'Yara Karam', 'yara');
const adam = p('adam', 'Adam Karam', null);
const fadi = p('fadi', 'Fadi Karam', 'fadi', { role: 'Husband' });
const omar = p('omar', 'Omar Karam', 'omar');
const sami = p('sami', 'Sami Karam', 'sami');

const nadiaHead = p('nadia', 'Nadia Karam', 'nadia', {
  isMe: true, birthYear: 1990, spouse: tarek, children: [yara, adam],
});
const hudaHead = p('huda', 'Huda Karam', 'huda', {
  birthYear: 1962, spouse: fadi, children: [omar, sami],
});

const tree = () => ({
  branchData: { branches: [nadiaHead, hudaHead] },
  listData: { families: [nadiaHead, hudaHead] },
  peopleData: {
    people: [
      p('huda', 'Huda Karam', 'huda', { birthYear: 1962, location: 'Amman' }),
      p('fadi', 'Fadi Karam', 'fadi', { birthYear: 1960 }),
      p('nadia', 'Nadia Karam', 'nadia', { isMe: true, birthYear: 1990 }),
      p('tarek', 'Tarek Karam', 'tarek', { birthYear: 1988 }),
      p('omar', 'Omar Karam', 'omar', { birthYear: 1985 }),
      p('sami', 'Sami Karam', 'sami'),
      p('yara', 'Yara Karam', 'yara', { birthYear: 2015 }),
      p('adam', 'Adam Karam', null, { birthYear: 2018 }),
    ],
  },
  isLoading: false,
});

const CONNECTIONS = {
  self: 'nadia',
  family: ['tarek', 'yara', 'huda', 'fadi', 'omar', 'nadia'],
  friends: ['zed'],
};

let navigation;

beforeEach(() => {
  mockUser = { id: 'nadia' };
  mockToken = 'tok';
  mockTree = tree();
  navigation = { navigate: jest.fn() };
  // 065: the Everyone tab is the merged list; here, the tree's people (not the viewer) with no links.
  getEveryone.mockImplementation(async () => mockTree.peopleData.people.filter((p) => !p.isMe).map((p) => ({ key: p.linkedUserId || p.id, name: p.name, avatar: p.avatar, relationship: null, notSet: false, group: 'other', note: null, count: null, canSetRelationship: false, userId: p.linkedUserId, boxId: p.id, linkId: null })));
  HomeService.getConnections.mockReset().mockResolvedValue(CONNECTIONS);
  HomeService.getFavourites.mockReset().mockResolvedValue(['omar']);
  HomeService.setFavourite.mockReset().mockResolvedValue(undefined);
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

async function mount(view) {
  let root;
  await act(async () => { root = renderer.create(<FamilyScreen navigation={navigation} />); });
  await flush();
  if (view) {
    const toggle = root.root.findAll(
      (n) => n.type === Text && n.props.children === view,
    )[0];
    await act(async () => { parentTouchable(toggle).props.onPress(); });
  } else {
    // 078 FR-003/FR-004: on Branch the households after the first start closed; open each by
    // tapping its row (selects nobody), so every person's row -- and star -- is drawn.
    const closed = root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'household-toggle'
      && !n.props.accessibilityState?.expanded);
    for (const t of closed) await act(async () => { t.props.onPress(); });
  }
  return root;
}

function parentTouchable(node) {
  let at = node.parent;
  while (at && at.type !== TouchableOpacity) at = at.parent;
  return at;
}

const textOf = (children) => [].concat(children).filter((c) => typeof c === 'string' || typeof c === 'number').join('');

/** The Text holding a person's name (a row's name, or a head card's first name). */
function nameText(root, name) {
  const hits = root.root.findAll((n) => n.type === Text && textOf(n.props.children) === name);
  if (hits.length === 0) throw new Error(`no text "${name}"`);
  return hits[0];
}

/** The row (or card) a name sits in: its nearest touchable. */
const rowOf = (root, name) => parentTouchable(nameText(root, name));

const stars = (root) => root.root.findAll(
  (n) => n.type === TouchableOpacity && n.props.testID === 'star-button',
);
const starLabels = (root) => stars(root).map((s) => s.props.accessibilityLabel).sort();
const starFor = (root, name) => stars(root).find(
  (s) => s.props.accessibilityLabel.includes(` ${name} `),
);
const glyphOf = (star) => star.findByType(Text).props.children;
const icons = (root, name) => root.root.findAll(
  (n) => n.type === Text && n.props.testID === `icon-${name}`,
);
const hasText = (root, text) => root.root.findAll(
  (n) => n.type === Text && textOf(n.props.children) === text,
).length > 0;

// ---------------------------------------------------------------------------

describe('FamilyScreen stars -- Me view', () => {
  it('a star on every connected person with an account; none on you, none without an account', async () => {
    const root = await mount();
    expect(starLabels(root)).toEqual([
      'Add Fadi Karam to Favorites',
      'Add Huda Karam to Favorites',
      'Add Tarek Karam to Favorites',
      'Add Yara Karam to Favorites',
      'Remove Omar Karam from Favorites',
    ]);
    expect(glyphOf(starFor(root, 'Omar Karam'))).toBe('★');
    expect(glyphOf(starFor(root, 'Tarek Karam'))).toBe('☆');
  });

  it("the head card's star stars the head person, and the card's tap still opens the household", async () => {
    const root = await mount();
    const card = rowOf(root, 'Huda Karam');
    const star = starFor(root, 'Huda Karam');
    // The star sits on the head card itself.
    expect(card.findAll((n) => n === star)).toHaveLength(1);

    await act(async () => { star.props.onPress({ stopPropagation: jest.fn() }); });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('huda', true, 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(glyphOf(starFor(root, 'Huda Karam'))).toBe('★');

    act(() => { card.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('FamilySummary', {
      memberId: 'n-huda',
      title: "Huda's Family",
    });
  });

  it('tapping a person row still opens their journal; tapping its star does not', async () => {
    const root = await mount();
    await act(async () => {
      starFor(root, 'Omar Karam').props.onPress({ stopPropagation: jest.fn() });
    });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('omar', false, 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();

    act(() => { rowOf(root, 'Tarek Karam').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith('PersonJournal', personRouteParams(tarek));
    act(() => { rowOf(root, 'Adam Karam').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith('PersonJournal', personRouteParams(adam));
  });

  it('nothing else changes: no decorative person-add (039 T048), Children, Born lines', async () => {
    const root = await mount();
    expect(icons(root, 'person-add')).toHaveLength(0);
    expect(hasText(root, 'Children · 2')).toBe(true);
    expect(hasText(root, 'Born 1990')).toBe(true);
    expect(hasText(root, 'Born 1962')).toBe(true);
    // 078: a head is a row now, its name on one line (was "Huda" over "Karam" on a card).
    expect(hasText(root, 'Huda Karam')).toBe(true);
  });
});

describe('FamilyScreen stars -- List view', () => {
  it('a star on every shown connected person, the head row starring the head person', async () => {
    const root = await mount('List');
    // Huda's card starts collapsed, as today: Omar and Sami are not shown yet.
    expect(starLabels(root)).toEqual([
      'Add Fadi Karam to Favorites',
      'Add Huda Karam to Favorites',
      'Add Tarek Karam to Favorites',
      'Add Yara Karam to Favorites',
    ]);

    // Expand Huda's card with the existing chevron.
    const chevron = parentTouchable(
      rowOf(root, 'Fadi Karam').findAll((n) => n.type === Text && n.props.testID === 'icon-chevron-down')[0],
    );
    await act(async () => { chevron.props.onPress(); });
    expect(starLabels(root)).toEqual([
      'Add Fadi Karam to Favorites',
      'Add Huda Karam to Favorites',
      'Add Tarek Karam to Favorites',
      'Add Yara Karam to Favorites',
      'Remove Omar Karam from Favorites',
    ]);
    expect(starFor(root, 'Sami Karam')).toBeUndefined();
    expect(starFor(root, 'Adam Karam')).toBeUndefined();
    expect(starFor(root, 'Nadia Karam')).toBeUndefined();
  });

  it("the head row's star stars the head person; the head row's tap still opens the household", async () => {
    const root = await mount('List');
    const row = rowOf(root, 'Huda Karam');
    const star = starFor(root, 'Huda Karam');
    expect(row.findAll((n) => n === star)).toHaveLength(1);

    await act(async () => { star.props.onPress({ stopPropagation: jest.fn() }); });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('huda', true, 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();

    act(() => { row.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('FamilySummary', {
      memberId: 'n-huda',
      title: "Huda's Family",
    });
  });

  it('spouse and child rows still open their journals', async () => {
    const root = await mount('List');
    act(() => { rowOf(root, 'Tarek Karam').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith('PersonJournal', personRouteParams(tarek));
    act(() => { rowOf(root, 'Yara Karam').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith('PersonJournal', personRouteParams(yara));
  });

  it('nothing else changes: no decorative person-add (039 T048), chevrons, Children', async () => {
    const root = await mount('List');
    expect(icons(root, 'person-add')).toHaveLength(0);
    expect(icons(root, 'chevron-up')).toHaveLength(1);
    expect(icons(root, 'chevron-down')).toHaveLength(1);
    expect(hasText(root, 'Children')).toBe(true);
  });
});

describe('FamilyScreen stars -- Members view', () => {
  it('a star on every connected person with an account; none on you, none without one', async () => {
    const root = await mount('Everyone');
    expect(starLabels(root)).toEqual([
      'Add Fadi Karam to Favorites',
      'Add Huda Karam to Favorites',
      'Add Tarek Karam to Favorites',
      'Add Yara Karam to Favorites',
      'Remove Omar Karam from Favorites',
    ]);
  });

  it('a row still opens one person, and its star does not', async () => {
    const root = await mount('Everyone');
    await act(async () => {
      starFor(root, 'Fadi Karam').props.onPress({ stopPropagation: jest.fn() });
    });
    expect(HomeService.setFavourite).toHaveBeenCalledWith('fadi', true, 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();

    act(() => { rowOf(root, 'Huda Karam').props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(
      'PersonJournal',
      // (065: a row with an account also carries what the journal screen needs about the link.)
      expect.objectContaining(personRouteParams(mockTree.peopleData.people[0])),
    );
  });

  it('nothing else changes: chevrons, (you), detail lines', async () => {
    const root = await mount('Everyone');
    // 065: Everyone lists the others only -- no row for you, no birth year line.
    expect(icons(root, 'chevron-forward')).toHaveLength(7);
    expect(hasText(root, 'Nadia Karam (you)')).toBe(false);
    expect(hasText(root, 'Huda Karam')).toBe(true);
  });
});

describe('FamilyScreen stars -- who decides', () => {
  it('reads connections once with the token, and a token rotation does not re-read', async () => {
    let root;
    await act(async () => { root = renderer.create(<FamilyScreen navigation={navigation} />); });
    await flush();
    expect(HomeService.getConnections).toHaveBeenCalledTimes(1);
    expect(HomeService.getConnections).toHaveBeenCalledWith('tok');
    mockToken = 'tok-2';
    await act(async () => { root.update(<FamilyScreen navigation={navigation} />); });
    await flush();
    expect(HomeService.getConnections).toHaveBeenCalledTimes(1);
  });

  it('connections that cannot be read -> no stars in any view, everything else unchanged', async () => {
    HomeService.getConnections.mockRejectedValue(new Error('ConnectionsUnavailableError'));
    const root = await mount();
    expect(stars(root)).toHaveLength(0);
    expect(icons(root, 'person-add')).toHaveLength(0);

    const toView = async (label) => {
      const t = root.root.findAll((n) => n.type === Text && n.props.children === label)[0];
      await act(async () => { parentTouchable(t).props.onPress(); });
    };
    await toView('List');
    expect(stars(root)).toHaveLength(0);
    expect(icons(root, 'person-add')).toHaveLength(0);
    await toView('Everyone');
    expect(stars(root)).toHaveLength(0);
    expect(icons(root, 'chevron-forward')).toHaveLength(7);
  });

  it('never a star on yourself, even when the server lists you as a connection', async () => {
    const root = await mount('Everyone');
    expect(starFor(root, 'Nadia Karam')).toBeUndefined();
  });

  it('household tap routing is unchanged for a head without a tree id', async () => {
    // A head card with no node id falls through to the group journal (familyTapRouting).
    const noId = { ...hudaHead, id: '' };
    mockTree.branchData = { branches: [noId] };
    const root = await mount();
    act(() => { rowOf(root, 'Huda Karam').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith(
      'PersonJournal',
      householdRouteParams(noId, [fadi, omar, sami]),
    );
  });
});
