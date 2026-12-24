/** 072 T015: the person-add icon in the Family header (own family only) and the edit row on one's own hand-added box. */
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
import { getFamilyAccess, getFamilyOf, getEveryone } from '../../services/FamilyService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

const {
  adaptMember, toBranchData, toListData, toMembersData,
} = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;



const RAW = [
  { id: 'yusuf', name: 'Yusuf Sample', gender: 'male', isOwner: true, linkedUserId: 'u-mira', ownerId: 'u-mira', parentIds: ['hamza'] },
  { id: 'hamza', name: 'Hamza Sample', gender: 'male', birthYear: 1921, deathYear: 2019, hasDied: true, addedByHand: true, ownerId: 'u-mira', parentIds: [] },
  { id: 'rana', name: 'Rana Sample', addedByHand: true, ownerId: 'u-other', parentIds: ['yusuf'] },
  { id: 'nadia', name: 'Nadia Sample', ownerId: 'u-mira', parentIds: ['yusuf'] },
];
const members = RAW.map(adaptMember);
const opts = { signedInUserId: 'u-mira', ownTree: true };
const hookValue = () => ({
  branchData: toBranchData(members, opts), listData: toListData(members, opts), peopleData: toMembersData(members, opts), unplacedData: [], truncated: false,
  isLoading: false, isLive: true, error: null, refresh: jest.fn(),
});
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  takeFamilyOfData('u-yusuf');
  useAuth.mockReturnValue({ user: { id: 'u-mira', firstName: 'Mira', lastName: 'Sample' }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue(hookValue());
  getFamilyOf.mockReset();
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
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
async function mount(name, params, handoff, view = 'me') {
  if (handoff) putFamilyOfData('u-yusuf', handoff);
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView={view}><FamilyScreen navigation={navigation} route={{ name, params }} /></FamilyViewProvider>,
    );
  });
  await flush();
  if (view === 'me') await openHouseholds(root);
  mounted.push(root);
  return root;
}
const find = (r, id) => r.root.findAll((n) => n.props?.testID === id);
const openMenuOf = async (r, name) => {
  const btn = r.root.findAll((n) => n.props?.testID === 'person-menu-button' && n.props.accessibilityLabel === `More options for ${name}`)[0];
  await act(async () => { btn.props.onPress(); });
  await flush();
};

describe('the person-add icon (US2.1)', () => {
  it('is in the header of the viewer own family and opens Add a relative', async () => {
    const r = await mount('FamilyHome', undefined, null);
    const [btn] = find(r, 'add-relative-button');
    expect(btn).toBeTruthy();
    act(() => { btn.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('AddRelative', { people: expect.any(Array) });
  });

  it('is not on another family', async () => {
    const of = { status: 'ok', ownerUserId: 'u-yusuf', ownerName: 'Yusuf', sharedAs: 'CloseFamily', members, truncated: false,
      branch: toBranchData(members, { signedInUserId: 'u-mira', ownTree: false }), list: toListData(members, { signedInUserId: 'u-mira', ownTree: false }),
      people: toMembersData(members, { signedInUserId: 'u-mira', ownTree: false }) };
    const r = await mount('FamilyOf', { userId: 'u-yusuf', firstName: 'Yusuf' }, of);
    expect(find(r, 'add-relative-button')).toHaveLength(0);
  });
});

describe('editing own hand-added box (US7.5)', () => {
  it('offers Edit details on a box the viewer typed, and opens the page filled from it', async () => {
    const r = await mount('FamilyHome', undefined, null);
    await openMenuOf(r, 'Hamza Sample');
    const [row] = find(r, 'person-sheet-row-editBox');
    expect(row).toBeTruthy();
    act(() => { row.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('AddRelative', {
      people: expect.any(Array),
      edit: { id: 'hamza', name: 'Hamza Sample', birthYear: 1921, deathYear: 2019, hasDied: true },
    });
  });

  it('never offers it on a box another person added, or on an account person', async () => {
    const r = await mount('FamilyHome', undefined, null);
    await openMenuOf(r, 'Rana Sample');
    expect(find(r, 'person-sheet-row-viewDetails').length).toBeGreaterThan(0);
    expect(find(r, 'person-sheet-row-editBox')).toHaveLength(0);
  });
});

describe('suggesting a correction on a box someone else added (US7.1)', () => {
  it('offers Suggest a correction instead of edit, and opens the page with the box values', async () => {
    const r = await mount('FamilyHome', undefined, null);
    await openMenuOf(r, 'Rana Sample');
    expect(find(r, 'person-sheet-row-editBox')).toHaveLength(0);
    const [row] = find(r, 'person-sheet-row-suggestBox');
    expect(row).toBeTruthy();
    act(() => { row.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('SuggestCorrection', {
      box: { id: 'rana', name: 'Rana Sample', birthYear: null, deathYear: null, hasDied: false, addedByName: null },
    });
  });

  it('is not offered on the viewer own box (they edit) or on an account person', async () => {
    const r = await mount('FamilyHome', undefined, null);
    await openMenuOf(r, 'Hamza Sample');
    expect(find(r, 'person-sheet-row-suggestBox')).toHaveLength(0);
    expect(find(r, 'person-sheet-row-editBox').length).toBeGreaterThan(0);
  });
});

describe('people placed by a word only (final review)', () => {
  const WORD_RAW = [
    { id: 'yusuf', name: 'Yusuf Sample', gender: 'male', isOwner: true, linkedUserId: 'u-mira', ownerId: 'u-mira', parentIds: [] },
    { id: 'gp1', name: 'Hamza Elder', addedByHand: true, ownerId: 'u-mira', birthYear: 1921, deathYear: 2019, hasDied: true, generation: -2, relationWord: 'Grandparent', parentIds: [] },
    { id: 'gp2', name: 'Bashir Elder', addedByHand: true, ownerId: 'u-other', hasDied: true, generation: -2, relationWord: 'Grandparent', parentIds: [] },
    { id: 'sib', name: 'Sibling Alone', addedByHand: true, ownerId: 'u-mira', generation: 0, parentIds: [] },
  ];
  const wm = WORD_RAW.map(adaptMember);
  const setWord = () => useFamilyTree.mockReturnValue({
    branchData: toBranchData(wm, opts), listData: toListData(wm, opts), peopleData: toMembersData(wm, opts), unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(),
  });
  const textOf = (r) => r.root.findAllByType(require('react-native').Text).map((t) => [].concat(t.props.children).join('')).join(' | ');

  it('a hand-added word relative shows the badge, the years, and Edit on the viewer own box', async () => {
    setWord();
    const r = await mount('FamilyHome', undefined, null);
    const text = textOf(r);
    expect(text).toContain('Added by hand, no account');
    expect(text).toContain('Born 1921, died 2019');
    await openMenuOf(r, 'Hamza Elder');
    expect(find(r, 'person-sheet-row-editBox').length).toBeGreaterThan(0);
  });

  it("offers Suggest a correction on another owner's word relative, and 'died' with no year", async () => {
    setWord();
    const r = await mount('FamilyHome', undefined, null);
    expect(textOf(r)).toContain('Died');
    await openMenuOf(r, 'Bashir Elder');
    expect(find(r, 'person-sheet-row-suggestBox').length).toBeGreaterThan(0);
    expect(find(r, 'person-sheet-row-editBox')).toHaveLength(0);
  });

  it('a placed person with neither a line nor a word is still on the tab, and no "No family recorded yet" under word rows', async () => {
    setWord();
    const r = await mount('FamilyHome', undefined, null);
    const text = textOf(r);
    expect(text).toContain('Sibling Alone');
    expect(text).not.toContain('No family recorded yet.');
  });
});
