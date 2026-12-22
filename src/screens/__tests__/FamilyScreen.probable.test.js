/** 072 T021: the dashed "probably your uncle?" box on the phone branch: tick, cross, neutral choice, failures. */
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
  return { ...actual, getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), answerProbable: jest.fn() };
});

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone, answerProbable } from '../../services/FamilyService';
import { putFamilyOfData, takeFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

const {
  adaptMember, toBranchData, toListData, toMembersData,
} = jest.requireActual('../../services/FamilyService');

global.IS_REACT_ACT_ENVIRONMENT = true;

const RAW = [
  { id: 'user:me', name: 'Mira Sample', isOwner: true, linkedUserId: 'u-mira', hasAccount: true, parentIds: ['user:omar'] },
  { id: 'user:omar', name: 'Omar Sample', gender: 'male', hasAccount: true, linkedUserId: 'omar' },
  { id: 'user:idris', name: 'Idris Sample', gender: 'male', birthYear: 1950, hasAccount: true, linkedUserId: 'idris', generation: -1,
    probable: { word: 'Uncle', viaName: 'Omar Sample' } },
];
const NEUTRAL = RAW.map((m) => (m.id === 'user:idris' ? { ...m, probable: { word: 'AuntOrUncle', viaName: 'Omar Sample' } } : m));
const hookFor = (raw) => {
  const members = raw.map(adaptMember);
  return {
    branchData: toBranchData(members), listData: toListData(members), peopleData: toMembersData(members), unplacedData: [],
    truncated: false, isLoading: false, isLive: true, error: null, refresh: jest.fn(),
  };
};
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 'u-mira', firstName: 'Mira', lastName: 'Sample' }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue(hookFor(RAW));
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  answerProbable.mockResolvedValue({});
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const textOf = (n) => [].concat(n.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const texts = (r) => r.root.findAllByType(Text).map(textOf);
async function mount() {
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView="me"><FamilyScreen navigation={navigation} route={{ name: 'Family', params: {} }} /></FamilyViewProvider>,
    );
  });
  await flush();
  mounted.push(root);
  return root;
}
const press = async (root, id) => { await act(async () => { root.root.findByProps({ testID: id }).props.onPress(); }); await flush(); };

describe('a "probably" on my own branch', () => {
  it('is a dashed question naming who it comes through, with a tick and a cross, never a fact', async () => {
    const root = await mount();
    const t = texts(root);
    expect(t).toContain('Idris, probably your uncle?');
    expect(t.some((x) => x.includes('worked out from Omar'))).toBe(true);
    expect(root.root.findByProps({ testID: 'probable-box' })).toBeTruthy();
    expect(root.root.findByProps({ testID: 'probable-tick' })).toBeTruthy();
    expect(root.root.findByProps({ testID: 'probable-cross' })).toBeTruthy();
    expect(t).toContain('Born 1950');
    expect(t).not.toContain('(uncle)');
  });

  it('the tick posts confirmed, tells nobody else, and the box becomes an ordinary one once the family is read again', async () => {
    const root = await mount();
    await press(root, 'probable-tick');
    expect(answerProbable).toHaveBeenCalledWith('tok', 'user:idris', 'confirmed', undefined);
    // the family is read again: the answer now carries the word and no question
    const after = RAW.map((m) => (m.id === 'user:idris' ? { ...m, probable: null, relationWord: 'Uncle' } : m));
    useFamilyTree.mockReturnValue(hookFor(after));
    await act(async () => { root.update(
      <FamilyViewProvider initialView="me"><FamilyScreen navigation={navigation} route={{ name: 'Family', params: {} }} /></FamilyViewProvider>,
    ); });
    expect(root.root.findAllByProps({ testID: 'probable-box' })).toHaveLength(0);
    expect(texts(root)).toContain('(uncle)');
  });

  it('the cross posts dismissed', async () => {
    const root = await mount();
    await press(root, 'probable-cross');
    expect(answerProbable).toHaveBeenCalledWith('tok', 'user:idris', 'dismissed');
  });

  it('a neutral word reads "aunt or uncle" and the tick first offers the two words inline', async () => {
    useFamilyTree.mockReturnValue(hookFor(NEUTRAL));
    const root = await mount();
    expect(texts(root)).toContain('Idris, probably your aunt or uncle?');
    await press(root, 'probable-tick');
    expect(answerProbable).not.toHaveBeenCalled();
    await press(root, 'probable-back');
    expect(root.root.findAllByProps({ testID: 'probable-tick' }).length).toBeGreaterThan(0);
    await press(root, 'probable-tick');
    await press(root, 'probable-word-Uncle');
    expect(answerProbable).toHaveBeenCalledWith('tok', 'user:idris', 'confirmed', 'Uncle');
  });

  it('a refused answer leaves the box and says so; offline says a connection is needed', async () => {
    const root = await mount();
    answerProbable.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    await press(root, 'probable-tick');
    expect(root.root.findByProps({ testID: 'probable-box' })).toBeTruthy();
    expect(texts(root).some((x) => x.includes("Couldn't save your answer"))).toBe(true);
    answerProbable.mockRejectedValueOnce(Object.assign(new Error('x'), { offline: true }));
    await press(root, 'probable-cross');
    expect(texts(root).some((x) => x.includes('connection is needed'))).toBe(true);
    expect(root.root.findByProps({ testID: 'probable-box' })).toBeTruthy();
  });
});
