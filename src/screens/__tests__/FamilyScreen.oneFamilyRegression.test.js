/**
 * 072 T010 (phone) -- regression of 027 (branch chain), 038 (recentre / person menu) and the
 * 032/021 profile routes against the ONE-family answer: `user:<id>` ids, word-only rows,
 * unplaced people, hand boxes owned by somebody else, `truncated`. The tree is built by the real
 * transforms from `testFixtures/family40.json`. No behaviour changes: these only prove the old
 * screens still do what they did, with the new shape.
 *
 * 021 and 032 are web features; on the phone their only reach is the person menu's
 * "View profile" (038 T021) and the profile routes, covered below.
 */
jest.setTimeout(30000);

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
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => {
  const actual = jest.requireActual('../../services/FamilyService');
  return { ...actual, getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(async () => ({})) };
});
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn() }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone } from '../../services/FamilyService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import menuFor from '../personMenuRules';
import { personRouteParams, householdRouteParams, summaryMemberId, routeForHeadTap } from '../familyTapRouting';
import fixture from '../../services/testFixtures/family40.json';

const { adaptMember, toBranchData, toListData, toMembersData } = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;

const members = fixture.members.map(adaptMember);
const branchData = toBranchData(members);
const listData = toListData(members);
const peopleData = toMembersData(members);
const UNPLACED_NAMES = fixture.members.filter((m) => m.connectionKnown === false).map((m) => m.name);

let navigation;

beforeEach(() => {
  jest.clearAllMocks();
  takeFamilyOfData('dad');
  useAuth.mockReturnValue({ user: { id: 'me', firstName: 'Mira', lastName: 'Nasser', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData, listData, peopleData, truncated: true, isLoading: false, isLive: true, error: null, refresh: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getFamilyOf.mockReset();
  getEveryone.mockResolvedValue([]);
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const textOf = (n) => [].concat(n.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const parentTouchable = (node) => { let at = node.parent; while (at && at.type !== TouchableOpacity) at = at.parent; return at; };

/** 078 FR-003/FR-004: on Branch the households after the first start closed; open each by tapping its row (selects nobody). */
const openHouseholds = async (root) => {
  const closed = root.root.findAll((n) => n.props?.testID === 'household-toggle' && typeof n.props.onPress === 'function'
    && !(n.parent && n.parent.props?.onPress === n.props.onPress) && !n.props.accessibilityState?.expanded);
  for (const t of closed) await act(async () => { t.props.onPress(); });
};
async function mount(view) {
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView={view ?? 'me'}>
        <FamilyScreen navigation={navigation} />
      </FamilyViewProvider>,
    );
  });
  await flush();
  if ((view ?? 'me') === 'me') await openHouseholds(root);
  return root;
}
const menuButtons = (root) => root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button');
const menuFor_ = (root, name) => menuButtons(root).find((b) => b.props.accessibilityLabel === `More options for ${name}`);
const sheetRow = (root, kind) => root.root.findAll((n) => n.props?.testID === `person-sheet-row-${kind}`)[0];

async function openMenu(root, name) {
  await act(async () => { menuFor_(root, name).props.onPress(); });
  await flush();
}

describe('027 branch chain on the one-family answer', () => {
  it('Me tab: chain climbs from the owner through user:<id> parents; unplaced people never drawn', async () => {
    const root = await mount('me');
    const texts = allTexts(root).join('|');
    expect(branchData.branches[0].id).toBe('box-me');
    expect(branchData.branches.map((b) => b.id)).toContain('user:dad');
    UNPLACED_NAMES.forEach((n) => expect(texts).not.toContain(n));
  });

  it('the chain walks parentIds it cannot find, a cycle and a self-parent without crashing or looping', () => {
    const raw = [
      { id: 'a', name: 'A', isOwner: true, parentIds: ['ghost', 'b'] },
      { id: 'b', name: 'B', gender: 'male', parentIds: ['c', 'a'] },
      { id: 'c', name: 'C', parentIds: ['b', 'c'] },
      { id: 'user:w', name: 'W', generation: -2, relationWord: 'Grandfather', parentIds: ['nobody'] },
    ].map(adaptMember);
    const { branches } = toBranchData(raw);
    expect(branches.map((b) => b.id)).toEqual(['a', 'b', 'c']);
    expect(toListData(raw).families.length).toBeGreaterThan(0);
    expect(toMembersData(raw).people).toHaveLength(4);
  });

  it('a head tap on a user:<id> card opens that household by its node id (the server reads user:<id>)', () => {
    const dad = branchData.branches.find((b) => b.id === 'user:dad');
    expect(routeForHeadTap(dad)).toBe('FamilySummary');
    expect(summaryMemberId(dad)).toBe('user:dad');
  });

  it('a hand box with no account opens a one-person journal with no account id, never its box id as a user id', () => {
    const kid = members.find((m) => m.id === 'box-kid1');
    expect(personRouteParams(kid)).toMatchObject({ person: { id: 'box-kid1' }, userId: null });
    const dad = members.find((m) => m.id === 'user:dad');
    expect(personRouteParams(dad)).toMatchObject({ person: { id: 'dad' }, userId: 'dad' });
    const house = householdRouteParams(branchData.branches[1], [kid]);
    expect(house.persons.map((p) => p.userId)).toEqual(['dad', null]);
  });

  it('a lone owner whose only link is a word still gets a card', () => {
    const raw = [
      { id: 'o', name: 'Owner', isOwner: true, linkedUserId: 'me' },
      { id: 'user:aunt', name: 'Aunt', generation: -1, relationWord: 'Aunt', linkedUserId: 'aunt', hasAccount: true },
    ].map(adaptMember);
    expect(toBranchData(raw).branches.map((b) => b.id)).toEqual(['o']);
  });
});

describe('038 recentre ("Show X\'s family") and the person menu on the new ids', () => {
  const okResult = { status: 'ok', ownerUserId: 'dad', ownerName: 'Dad', sharedAs: 'Family', members: [], branch: { branches: [] }, list: { families: [] }, people: { people: [] } };

  it('a user:<id> person recentres by their account id, never the user: tree id', async () => {
    getFamilyOf.mockResolvedValue(okResult);
    const root = await mount('me');
    const who = fixture.members.find((m) => m.id === 'user:dad').name;
    await openMenu(root, who);
    await act(async () => { sheetRow(root, 'showFamily').props.onPress(); });
    await flush();
    expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'dad');
    expect(getFamilyOf).toHaveBeenCalledWith('tok', 'dad', 'me');
    expect(JSON.stringify(getFamilyOf.mock.calls)).not.toContain('user:');
    expect(navigation.push).toHaveBeenCalledWith('FamilyOf', expect.objectContaining({ userId: 'dad' }));
  });

  it('a hand box (no account, another owner\'s) has no family to show, no account check, no recentre', async () => {
    const root = await mount('me');
    const who = fixture.members.find((m) => m.id === 'box-kid1').name;
    await openMenu(root, who);
    expect(getFamilyAccess).not.toHaveBeenCalled();
    const row = sheetRow(root, 'showFamily');
    expect(row.props.disabled || row.props.accessibilityState?.disabled).toBeTruthy();
    await act(async () => { row.props.onPress?.(); });
    expect(getFamilyOf).not.toHaveBeenCalled();
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it('menuFor on another owner hand box, signed out, offers View details and a disabled Show family only', () => {
    const kid = members.find((m) => m.id === 'box-kid1');
    const rows = menuFor({ person: kid, isCentre: false, isSignedIn: false, access: null, link: null });
    expect(rows.map((r) => r.kind)).toEqual(['viewDetails', 'showFamily']);
    expect(rows.find((r) => r.kind === 'showFamily').enabled).toBe(false);
  });

  it('menuFor on a word-only account person works like any other account person', () => {
    const aunt = members.find((m) => m.id === 'user:aunt');
    const rows = menuFor({ person: aunt, isCentre: false, isSignedIn: false, access: { status: 'ok', canViewProfile: true, canOpenFamily: true }, link: null });
    expect(rows.map((r) => r.kind)).toEqual(['viewProfile', 'showFamily', 'block']);
  });

  it('a person with no id match in the viewed family (unknown id) still opens a menu without crashing', async () => {
    getFamilyOf.mockResolvedValue({ ...okResult, ownerUserId: 'dad' });
    const handoff = {
      status: 'ok', ownerUserId: 'dad', ownerName: 'Dad Nasser', sharedAs: 'Family',
      members, branch: toBranchData(members, { signedInUserId: 'me', ownTree: false }),
      list: toListData(members, { signedInUserId: 'me', ownTree: false }),
      people: toMembersData(members, { signedInUserId: 'me', ownTree: false }),
      truncated: true,
    };
    putFamilyOfData('dad', handoff);
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyViewProvider initialView="members">
          <FamilyScreen navigation={navigation} route={{ name: 'FamilyOf', params: { userId: 'dad', firstName: 'Dad' } }} />
        </FamilyViewProvider>,
      );
    });
    await flush();
    const texts = allTexts(root).join('|');
    UNPLACED_NAMES.forEach((n) => expect(texts).not.toContain(n));
    // the signed-in viewer (by account id, in someone else's tree) has no menu; everyone else does
    const me = fixture.members.find((m) => m.linkedUserId === 'me');
    expect(menuFor_(root, me.name)).toBeUndefined();
    const sib = fixture.members.find((m) => m.id === 'user:sib1').name;
    await openMenu(root, sib);
    expect(sheetRow(root, 'viewProfile')).toBeTruthy();
  });
});
