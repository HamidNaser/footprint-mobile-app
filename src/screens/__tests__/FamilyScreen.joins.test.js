/** 072 T024: the join notice on the Family screen and the "Joined into one person" row on the person. */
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
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => {
  const actual = jest.requireActual('../../services/FamilyService');
  return { ...actual, getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getJoins: jest.fn() };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone, getJoins } from '../../services/FamilyService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import { notifyFamilyChanged } from '../../services/familyChanged';
// The change signal is coalesced (one read for a burst), so wait out the debounce.
const signal = () => act(async () => { notifyFamilyChanged(); await new Promise((r) => setTimeout(r, 350)); });

const { adaptMember, toBranchData, toListData, toMembersData } = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;

const RAW = [
  { id: 'mira', name: 'Mira Sample', gender: 'female', isOwner: true, linkedUserId: 'u-mira', ownerId: 'u-mira', parentIds: ['user:u-yusuf'] },
  { id: 'user:u-yusuf', name: 'Yusuf Sample', gender: 'male', linkedUserId: 'u-yusuf', hasAccount: true, joinedFrom: ['user:u-yusuf', 'b1'], parentIds: [] },
  { id: 'nadia', name: 'Nadia Sample', ownerId: 'u-mira', addedByHand: true, parentIds: ['mira'] },
];
const members = RAW.map(adaptMember);
const opts = { signedInUserId: 'u-mira', ownTree: true };
const hookValue = () => ({
  branchData: toBranchData(members, opts), listData: toListData(members, opts), peopleData: toMembersData(members, opts), unplacedData: [], truncated: false,
  isLoading: false, isLive: true, error: null, refresh: jest.fn(),
});
const JOIN = { id: 'j1', kept: false, keep: { id: 'b1', name: 'Yusuf Sample' }, absorbed: { id: 'user:u-yusuf', name: 'Yusuf Sample' }, result: { id: 'user:u-yusuf', name: 'Yusuf Sample' } };
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 'u-mira', firstName: 'Mira', lastName: 'Sample' }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue(hookValue());
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getEveryone.mockResolvedValue([]);
  getJoins.mockResolvedValue([JOIN]);
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
/** 078 FR-003/FR-004: on Branch the households after the first start closed; open each by tapping its row (selects nobody). */
const openHouseholds = async (root) => {
  const closed = root.root.findAll((n) => n.props?.testID === 'household-toggle' && typeof n.props.onPress === 'function'
    && !(n.parent && n.parent.props?.onPress === n.props.onPress) && !n.props.accessibilityState?.expanded);
  for (const t of closed) await act(async () => { t.props.onPress(); });
};
async function mount(name = 'FamilyHome', params) {
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView="me"><FamilyScreen navigation={navigation} route={{ name, params }} /></FamilyViewProvider>,
    );
  });
  await flush();
  await openHouseholds(root);
  mounted.push(root);
  return root;
}
const find = (r, id) => r.root.findAll((n) => n.props?.testID === id);
const textOf = (n) => n.findAll((x) => typeof x.props?.children === 'string').map((x) => x.props.children).join(' ');
const openMenuOf = async (r, name) => {
  const btn = r.root.findAll((n) => n.props?.testID === 'person-menu-button' && n.props.accessibilityLabel === `More options for ${name}`)[0];
  await act(async () => { btn.props.onPress(); });
  await flush();
};

describe('the join notice', () => {
  it('says "We joined 2 boxes for Yusuf" and Look opens the joined screen', async () => {
    const r = await mount();
    const [notice] = find(r, 'join-notice-j1');
    expect(notice).toBeTruthy();
    expect(textOf(notice)).toContain('We joined 2 boxes for Yusuf.');
    act(() => { find(r, 'join-notice-look-j1')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('JoinedIntoOne', { join: JOIN });
  });

  it('has no notice for a kept join, and none on somebody else family', async () => {
    getJoins.mockResolvedValue([{ ...JOIN, kept: true }]);
    const r = await mount();
    expect(find(r, 'join-notice-j1')).toHaveLength(0);
    getJoins.mockClear();
    getFamilyOf.mockResolvedValue({ status: 'cannotCheck' });
    const of = await mount('FamilyOf', { userId: 'u-yusuf', firstName: 'Yusuf' });
    expect(getJoins).not.toHaveBeenCalled();
    expect(find(of, 'join-notice-j1')).toHaveLength(0);
  });

  it('reads the joins again when the family changes, and a failure shows no notice', async () => {
    getJoins.mockResolvedValue([]);
    const r = await mount();
    expect(find(r, 'join-notice-j1')).toHaveLength(0);
    getJoins.mockResolvedValue([JOIN]);
    await signal();
    await flush();
    expect(find(r, 'join-notice-j1').length).toBeGreaterThan(0);
    getJoins.mockRejectedValue(Object.assign(new Error('x'), { offline: true }));
    await signal();
    await flush();
    expect(find(r, 'join-notice-j1').length).toBeGreaterThan(0); // what was shown last stays
  });
});

describe('from the person', () => {
  it('a joined person has a "Joined into one person" row that opens the same screen, also for a kept join', async () => {
    getJoins.mockResolvedValue([{ ...JOIN, kept: true }]);
    const r = await mount();
    await openMenuOf(r, 'Yusuf Sample');
    const [row] = find(r, 'person-sheet-row-joinedInto');
    expect(row).toBeTruthy();
    act(() => { row.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('JoinedIntoOne', { join: { ...JOIN, kept: true } });
  });

  it('a person who is not joined has no such row', async () => {
    const r = await mount();
    await openMenuOf(r, 'Nadia Sample');
    expect(find(r, 'person-sheet-row-joinedInto')).toHaveLength(0);
  });
});

describe('a join settled on the other screen', () => {
  it('drops its notice at once even when the re-read cannot reach the server', async () => {
    const { undoJoin } = jest.requireActual('../../services/FamilyService');
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    const r = await mount();
    expect(find(r, 'join-notice-j1').length).toBeGreaterThan(0);
    getJoins.mockRejectedValue(Object.assign(new Error('x'), { offline: true }));
    await act(async () => { await undoJoin('tok', 'j1'); });
    await flush();
    expect(find(r, 'join-notice-j1')).toHaveLength(0);
  });
});
