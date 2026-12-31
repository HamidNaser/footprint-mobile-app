/** 072 T018: the "Family, connection not known yet" card on the viewer's own Family screen. */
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
jest.mock('../../services/RequestsService', () => ({
  ...jest.requireActual('../../services/RequestsService'), findFamilyLink: jest.fn(),
}));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
// The two requests are stood in; the transforms (T003) are the real ones -- see the header.
jest.mock('../../services/FamilyService', () => {
  const actual = jest.requireActual('../../services/FamilyService');
  return { ...actual, getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn() };
});

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { findFamilyLink } from '../../services/RequestsService';
import { getFamilyAccess, getFamilyOf, getEveryone } from '../../services/FamilyService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

const {
  adaptMember, toBranchData, toListData, toMembersData,
} = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;



global.IS_REACT_ACT_ENVIRONMENT = true;



const RAW = [
  { id: 'yusuf', name: 'Yusuf Sample', gender: 'male', isOwner: true, linkedUserId: 'u-mira', ownerId: 'u-mira', parentIds: ['hamza'] },
  { id: 'hamza', name: 'Hamza Sample', gender: 'male', birthYear: 1921, deathYear: 2019, hasDied: true, addedByHand: true, ownerId: 'u-mira', parentIds: [] },
  { id: 'rana', name: 'Rana Sample', addedByHand: true, ownerId: 'u-other', parentIds: ['yusuf'] },
  { id: 'nadia', name: 'Nadia Sample', ownerId: 'u-mira', parentIds: ['yusuf'] },
];
const UNPLACED_RAW = [
  { id: 'rana-box', name: 'Aunt Rana', addedByHand: true, ownerId: 'u-mira', connectionKnown: false, parentIds: [] },
  { id: 'user:u-sami', name: 'Sami Sample', linkedUserId: 'u-sami', hasAccount: true, connectionKnown: false, parentIds: [] },
];
let UNPLACED = UNPLACED_RAW.map(adaptMember);
const members = RAW.map(adaptMember);
const opts = { signedInUserId: 'u-mira', ownTree: true };
const hookValue = () => ({
  branchData: toBranchData(members, opts), listData: toListData(members, opts), peopleData: toMembersData(members, opts), unplacedData: UNPLACED, truncated: false,
  isLoading: false, isLive: true, error: null, refresh: jest.fn(),
});
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  takeFamilyOfData('u-yusuf');
  useAuth.mockReturnValue({ user: { id: 'u-mira', firstName: 'Mira', lastName: 'Sample' }, accessToken: 'tok' });
  UNPLACED = UNPLACED_RAW.map(adaptMember);
  useFamilyTree.mockReturnValue(hookValue());
  findFamilyLink.mockReset();
  getFamilyOf.mockReset();
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
async function mount(name, params, handoff, view = 'me') {
  if (handoff) putFamilyOfData('u-yusuf', handoff);
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView={view}><FamilyScreen navigation={navigation} route={{ name, params }} /></FamilyViewProvider>,
    );
  });
  await flush();
  mounted.push(root);
  return root;
}
const find = (r, id) => r.root.findAll((n) => n.props?.testID === id);
const openMenuOf = async (r, name) => {
  const btn = r.root.findAll((n) => n.props?.testID === 'person-menu-button' && n.props.accessibilityLabel === `More options for ${name}`)[0];
  await act(async () => { btn.props.onPress(); });
  await flush();
};


describe('Family, connection not known yet (US5)', () => {
  it('lists each unplaced person on the own Me view (US5.1)', async () => {
    const r = await mount('FamilyHome', undefined, null);
    expect(find(r, 'unplaced-card').length).toBeGreaterThan(0);
    expect(find(r, 'unplaced-place-rana-box').length).toBeGreaterThan(0);
  });

  it('is not shown when nobody is waiting (US5.3)', async () => {
    UNPLACED = [];
    useFamilyTree.mockReturnValue(hookValue());
    const r = await mount('FamilyHome', undefined, null);
    expect(find(r, 'unplaced-card')).toHaveLength(0);
  });

  it('Place in the tree on a hand box opens the connection page for it', async () => {
    const r = await mount('FamilyHome', undefined, null);
    act(() => { find(r, 'unplaced-place-rana-box')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('AddRelative', { place: { id: 'rana-box', name: 'Aunt Rana' }, people: expect.any(Array) });
  });

  it('for a person with an account it opens the change-word sheet on their link, with no PATCH', async () => {
    findFamilyLink.mockResolvedValue({ id: 'link1', status: 'Confirmed' });
    const r = await mount('FamilyHome', undefined, null);
    await act(async () => { find(r, 'unplaced-place-user:u-sami')[0].props.onPress(); });
    await flush();
    expect(findFamilyLink).toHaveBeenCalledWith('u-sami', 'tok');
    expect(navigation.navigate).not.toHaveBeenCalled();
    const sheet = r.root.findAll((n) => n.props?.target && n.props.target.linkId === 'link1');
    expect(sheet.length).toBeGreaterThan(0);
  });

  it('says so when the link for an account person cannot be found', async () => {
    findFamilyLink.mockResolvedValue(null);
    const r = await mount('FamilyHome', undefined, null);
    await act(async () => { find(r, 'unplaced-place-user:u-sami')[0].props.onPress(); });
    await flush();
    expect(find(r, 'unplaced-link-missing').length).toBeGreaterThan(0);
  });

  it('is not shown on someone else family', async () => {
    const o = { signedInUserId: 'u-mira', ownTree: false };
    const of = { status: 'ok', ownerUserId: 'u-yusuf', ownerName: 'Yusuf', sharedAs: 'CloseFamily', members, unplaced: UNPLACED, truncated: false,
      branch: toBranchData(members, o), list: toListData(members, o), people: toMembersData(members, o) };
    const r = await mount('FamilyOf', { userId: 'u-yusuf', firstName: 'Yusuf' }, of);
    expect(find(r, 'unplaced-card')).toHaveLength(0);
  });
});
