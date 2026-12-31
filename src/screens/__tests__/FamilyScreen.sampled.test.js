/**
 * 078 T043 (SC-005, FR-013): in each of the phone's three views, ten sampled people open the same
 * journal as before. "As before" is derived, not hard-coded: the expected route and params are
 * worked out by the routing helpers the screen has always used (`personRouteParams`,
 * `routeForHeadTap` / `summaryMemberId` / `householdRouteParams`'s name rule), from the same person.
 */
jest.setTimeout(60000);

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
  const { IconStub } = require('../../theme/testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../hooks/useWaitingCount', () => ({ useWaitingCount: () => 0 }));
jest.mock('../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts } from '../../services/FamilyService';
import { getSent, findFamilyLink } from '../../services/RequestsService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import { personRouteParams, routeForHeadTap, summaryMemberId } from '../familyTapRouting';
import { renderLook, unmountAll } from '../../theme/testing/lookKit';

global.IS_REACT_ACT_ENVIRONMENT = true;

// Five households of four (head, partner, two children); every other person has an account.
const NAMES = ['Layla', 'Yusuf', 'Ibrahim', 'Karim', 'Adila'];
const SURNAMES = ['Hassan', 'Aziz', 'Nasser', 'Haddad', 'Murar'];
const person = (id, name, extra = {}) => ({ id, name, avatar: null, linkedUserId: null, ...extra });
const HEADS = NAMES.map((n, i) => {
  const s = SURNAMES[i];
  const acct = (k) => (k % 2 === 0 ? { linkedUserId: `u-${n}-${k}` } : {});
  return {
    ...person(`b-${n}`, `${n} ${s}`, { birthYear: 1940 + i * 7, ...acct(0) }),
    isMe: i === 0,
    spouse: { ...person(`b-${n}-p`, `Partner${i} ${s}`, { gender: 'female', ...acct(1) }) },
    children: [person(`b-${n}-c1`, `Childone${i} ${s}`, acct(2)), person(`b-${n}-c2`, `Childtwo${i} ${s}`, acct(3))],
    linksDown: true,
  };
});
const branchData = { branches: HEADS };
const listData = {
  families: HEADS.map((h) => ({ id: h.id, name: h.name, role: '', avatar: null, linkedUserId: h.linkedUserId, isMe: !!h.isMe,
    spouse: { ...h.spouse, role: 'wife' }, children: h.children })),
};
const everyoneRows = HEADS.flatMap((h, i) => [h, h.spouse, ...h.children].map((p, k) => ({
  key: `e-${p.id}`, name: p.name, avatar: null, relationship: k === 0 ? 'Parent' : 'Cousin', notSet: false,
  group: k === 0 ? 'close' : 'other', note: null, count: null, canSetRelationship: k === 3, linkId: `l-${p.id}`,
  // a mix of all three shapes: account + box, account only, box only
  userId: (i + k) % 3 === 2 ? null : `acct-${p.id}`,
  boxId: (i + k) % 3 === 1 ? null : p.id,
})).filter((r) => r.userId || r.boxId));

/** Ten people spread evenly through a list (all of them when there are fewer). */
const sample = (all) => (all.length <= 10 ? all : all.filter((_, i) => i % Math.ceil(all.length / 10) === 0).slice(0, 10));
/** Ten people of a four-per-household list, stride 3 (coprime to 4): heads, spouses and both children all appear. */
const sampleMixed = (all) => Array.from({ length: 10 }, (_, k) => all[(k * 3) % all.length]);

const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const pressables = (root, match) => root.root.findAll((n) => typeof n.props?.onPress === 'function' && match(n.props)
  && !(n.parent && n.parent.props?.onPress === n.props.onPress));
const press = (node) => act(async () => { node.props.onPress(); });
const openAll = async (root, testID) => {
  for (let guard = 0; guard < 20; guard += 1) {
    const closed = pressables(root, (p) => p.testID === testID && p.accessibilityState?.expanded === false);
    if (!closed.length) return;
    await press(closed[0]);
  }
};
const byName = (root, name) => pressables(root, (p) => typeof p.accessibilityLabel === 'string'
  && (p.accessibilityLabel === name || p.accessibilityLabel.startsWith(`${name},`)))[0];

let navigation;
const mount = async (view) => {
  const root = await renderLook(
    <FamilyViewProvider initialView={view}><FamilyScreen navigation={navigation} /></FamilyViewProvider>, 'white',
  );
  await flush();
  return root;
};

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Layla', lastName: 'Hassan', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData, listData, peopleData: { people: [] }, unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getSent.mockResolvedValue([]);
  findFamilyLink.mockResolvedValue(null);
  getEveryone.mockResolvedValue(everyoneRows);
  getMemoryCounts.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(async () => { await unmountAll(); jest.restoreAllMocks(); });

/** What the screen has always sent for a tap on this person in Branch or List. */
const expectedTap = (p, units) => {
  const unit = units.find((u) => u.id === p.id);
  if (unit) {
    // a head: the household's summary (the screen is not the owner's lone card, there are others)
    expect(routeForHeadTap(unit)).toBe('FamilySummary');
    return ['FamilySummary', { memberId: summaryMemberId(unit), title: `${unit.name.split(' ')[0]}'s Family` }];
  }
  return ['PersonJournal', personRouteParams(p)];
};
const everyone = (units) => units.flatMap((u) => [u, u.spouse, ...u.children]);

describe.each([
  ['Branch', 'me', branchData.branches, 'household-toggle'],
  ['List', 'list', listData.families, 'family-list-chevron'],
])('%s: ten sampled people open the journal they always did (SC-005)', (label, view, units, opener) => {
  it('sends the same route and params as the routing helpers give', async () => {
    const root = await mount(view);
    await openAll(root, opener);
    const people = sampleMixed(everyone(units));
    expect(people).toHaveLength(10);
    expect(new Set(people.map((p) => p.id)).size).toBe(10);
    const slots = people.map((p) => (units.some((u) => u.id === p.id) ? 'head' : units.some((u) => u.spouse.id === p.id) ? 'spouse' : 'child'));
    expect(new Set(slots)).toEqual(new Set(['head', 'spouse', 'child']));
    expect(people.some((p) => p.id.endsWith('-c2'))).toBe(true);
    for (const p of people) {
      const node = byName(root, p.name);
      expect(node).toBeTruthy();
      navigation.navigate.mockClear();
      await press(node);
      expect(navigation.navigate).toHaveBeenCalledTimes(1);
      expect(navigation.navigate).toHaveBeenCalledWith(...expectedTap(p, units));
    }
  });
});

describe('Everyone: ten sampled people open the journal they always did (SC-005)', () => {
  it('sends the same route and params as the routing helpers give', async () => {
    const root = await mount('members');
    const rows = sample(everyoneRows);
    expect(rows).toHaveLength(10);
    expect(rows.some((r) => r.userId && r.boxId)).toBe(true);
    expect(rows.some((r) => r.userId && !r.boxId)).toBe(true);
    expect(rows.some((r) => !r.userId && r.boxId)).toBe(true);
    for (const r of rows) {
      const node = pressables(root, (p) => p.testID === `everyone-row-${r.key}`)[0];
      expect(node).toBeTruthy();
      navigation.navigate.mockClear();
      await press(node);
      expect(navigation.navigate).toHaveBeenCalledTimes(1);
      const person = { id: r.boxId ?? r.userId, name: r.name, avatar: null, linkedUserId: r.userId };
      expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', r.userId
        ? expect.objectContaining({ ...personRouteParams(person), notInTree: !r.boxId, linkId: r.linkId, canSetRelationship: r.canSetRelationship })
        : personRouteParams({ ...person, linkedUserId: null }));
    }
  });
});
