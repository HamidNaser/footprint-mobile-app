/** 072 T009: the branch on screen: hand boxes, the sibling-line caption, truncated, re-read on a change. */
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


import { notifyFamilyChanged } from '../../services/familyChanged';
// The change signal is coalesced (one read for a burst), so wait out the debounce.
const signal = () => act(async () => { notifyFamilyChanged(); await new Promise((r) => setTimeout(r, 350)); });

const RAW = [
  { id: 'hamza', name: 'Hamza Sample', gender: 'male', birthYear: 1921, deathYear: 2019, addedByHand: true, hasAccount: false },
  { id: 'yusuf', name: 'Yusuf Sample', gender: 'male', birthYear: 1952, isOwner: true, linkedUserId: 'u-yusuf', parentIds: ['hamza'] },
  { id: 'mira', name: 'Mira Sample', gender: 'female', parentIds: ['yusuf'], spouseId: 'omar', linkedUserId: 'u-mira' },
  { id: 'omar', name: 'Omar Sample', gender: 'male', spouseId: 'mira' },
  { id: 'sami', name: 'Sami Sample', parentIds: ['mira', 'omar'] },
  { id: 'lina', name: 'Lina Sample', parentIds: ['mira', 'omar'] },
  { id: 'nadia', name: 'Nadia Sample', parentIds: ['yusuf'] },
];
const result = (extra = {}, raw = RAW) => {
  const members = raw.map(adaptMember);
  const opts = { signedInUserId: 'u-mira', ownTree: false };
  return {
    status: 'ok', ownerUserId: 'u-yusuf', ownerName: 'Yusuf Sample', sharedAs: 'CloseFamily', members,
    truncated: false, branch: toBranchData(members, opts), list: toListData(members, opts), people: toMembersData(members, opts), ...extra,
  };
};
const ownBranch = { branches: [{ id: 'me', name: 'Mira Sample', isMe: true, spouse: null, children: [], linksDown: false }] };
const hookValue = (extra = {}) => ({
  branchData: ownBranch, listData: { families: [] }, peopleData: { people: [] }, unplacedData: [], truncated: false,
  isLoading: false, isLive: true, error: null, refresh: jest.fn(), ...extra,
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
const textOf = (n) => [].concat(n.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const texts = (r) => r.root.findAllByType(Text).map(textOf);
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
const OF = { userId: 'u-yusuf', firstName: 'Yusuf' };
/** 078 FR-003/FR-004: households after the first start closed; open them by tapping their rows. */
const openAll = async (r) => {
  const toggles = r.root.findAll((n) => n.props?.testID === 'household-toggle' && typeof n.props.onPress === 'function'
    && !(n.parent && n.parent.props?.onPress === n.props.onPress));
  for (const t of toggles) {
    if (!t.props.accessibilityState?.expanded) await act(async () => { t.props.onPress(); });
  }
};

describe('Yusuf\'s family, seen by Mira', () => {
  it('draws the whole family, and captions Mira\'s line with her own people', async () => {
    const root = await mount('FamilyOf', OF, result());
    const t = texts(root);
    expect(t).toContain('with Omar, Sami, Lina');
    expect(t).toContain('Mira Sample');
    expect(t).toContain('Nadia Sample');
    expect(t.filter((x) => x === 'with Omar, Sami, Lina')).toHaveLength(1);
  });

  it('shows a hand-added box with years and "Added by hand, no account"', async () => {
    const root = await mount('FamilyOf', OF, result());
    await openAll(root);
    const t = texts(root);
    expect(t).toContain('Born 1921, died 2019');
    expect(t).toContain('Added by hand, no account');
  });

  it('reads the family again when a relationship changes, and keeps what is shown if that fails', async () => {
    const root = await mount('FamilyOf', OF, result());
    const more = [...RAW, { id: 'zed', name: 'Zed Sample', parentIds: ['yusuf'] }];
    getFamilyOf.mockResolvedValueOnce(result({}, more));
    await signal();
    await flush();
    expect(getFamilyOf).toHaveBeenCalledWith('tok', 'u-yusuf', 'u-mira');
    expect(texts(root)).toContain('Zed Sample');

    getFamilyOf.mockResolvedValueOnce({ status: 'cannotCheck' });
    await signal();
    await flush();
    expect(texts(root)).toContain('Zed Sample');
  });

  it('says the family is bigger than shown, and offers "Show someone\'s family"', async () => {
    const root = await mount('FamilyOf', OF, result({ truncated: true }));
    expect(texts(root).some((x) => x.includes('bigger than'))).toBe(true);
    expect(texts(root)).toContain("Show someone's family");
  });
});

describe('Mira\'s own family', () => {
  it('has no caption, and says nothing about size when the family fits', async () => {
    const root = await mount('FamilyHome', undefined, null);
    expect(texts(root).some((x) => x.startsWith('with '))).toBe(false);
    expect(texts(root).some((x) => x.includes('bigger than'))).toBe(false);
  });

  it('says when the family is bigger than shown', async () => {
    useFamilyTree.mockReturnValue(hookValue({ truncated: true }));
    const root = await mount('FamilyHome', undefined, null);
    expect(texts(root)).toContain("Show someone's family");
  });
});

describe('the viewed family when a later read answers', () => {
  it.each(['private', 'notFound'])('stops drawing the family when a re-read says %s', async (status) => {
    const root = await mount('FamilyOf', OF, result());
    expect(texts(root)).toContain('Nadia Sample');
    getFamilyOf.mockResolvedValueOnce({ status });
    await signal();
    await flush();
    expect(texts(root)).not.toContain('Nadia Sample');
    expect(root.root.findAll((n) => n.props?.testID === 'family-notice').length).toBeGreaterThan(0);
  });

  it('an older answer never overwrites a newer one', async () => {
    const root = await mount('FamilyOf', OF, result());
    let late;
    getFamilyOf.mockReturnValueOnce(new Promise((r) => { late = r; }));
    await signal();
    const newer = [...RAW, { id: 'zed', name: 'Zed Sample', parentIds: ['yusuf'] }];
    getFamilyOf.mockResolvedValueOnce(result({}, newer));
    await signal();
    await flush();
    expect(texts(root)).toContain('Zed Sample');
    await act(async () => { late(result()); });
    await flush();
    expect(texts(root)).toContain('Zed Sample');
  });

  it('shows years on a hand-added child, and hides the button on the Everyone tab', async () => {
    const hand = [...RAW, { id: 'baby', name: 'Baby Sample', birthYear: 2020, addedByHand: true, parentIds: ['yusuf'] }];
    const root = await mount('FamilyOf', OF, result({ truncated: true }, hand));
    expect(texts(root)).toContain('Born 2020');
    expect(texts(root)).toContain("Show someone's family");
    const onEveryone = await mount('FamilyOf', OF, result({ truncated: true }, hand), 'members');
    expect(texts(onEveryone)).toContain('This family is bigger than what is shown here.');
    expect(texts(onEveryone)).not.toContain("Show someone's family");
  });
});
