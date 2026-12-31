/**
 * 078 T041 (FR-015, FR-017, FR-018): two guards over the phone's Family.
 *
 * Wording: nothing the screen says in Branch, List, Everyone or the header makes an emotional claim;
 * it states counts and relationships plainly (constitution Principle I). The stem list is the one
 * the phone's other wording guards use (`eventWording.test.js`, `homeScreenWording.test.js`).
 *
 * Storage and requests: opening and closing a household, selecting a person, switching view and
 * switching the look write nothing of Family's own. The household colours are worked out each
 * render (FR-018). Family has no stored view choice (`FamilyViewContext` is plain state); the only
 * write there can be is the look's own existing `@footprint/theme` key, written by the look switch
 * and by nothing Family does. And no request leaves that was not already sent by loading the screen.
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
  default: {
    getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined),
    multiSet: jest.fn(async () => undefined), multiRemove: jest.fn(async () => undefined), mergeItem: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
  },
}));
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../hooks/useWaitingCount', () => ({ useWaitingCount: () => 3 }));
jest.mock('../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import * as FamilyService from '../../services/FamilyService';
import * as RequestsService from '../../services/RequestsService';
import * as FamilyOfferService from '../../services/FamilyOfferService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import { useLook } from '../../theme/LookProvider';
import { renderLook, unmountAll } from '../../theme/testing/lookKit';

global.IS_REACT_ACT_ENVIRONMENT = true;

const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
  'sorry', 'unfortunately', 'excited', 'hope', 'love', 'enjoy', 'fun', 'great',
  'proud', 'close-knit', 'bond', 'cherish', 'dear', 'warm', 'together forever',
];

const person = (id, name, extra = {}) => ({ id, name, avatar: null, linkedUserId: null, ...extra });
const HEADS = ['Layla', 'Yusuf', 'Ibrahim'].map((n, i) => ({
  ...person(`b-${n}`, `${n} Hassan`, { birthYear: 1950 + i, linkedUserId: `u-${n}`, isMe: i === 0 }),
  spouse: person(`b-${n}-p`, `Partner${i} Hassan`, { gender: 'female' }),
  children: [person(`b-${n}-c`, `Child${i} Hassan`)],
  linksDown: true,
}));
const branchData = { branches: HEADS };
const listData = {
  families: HEADS.map((h) => ({ id: h.id, name: h.name, role: '', avatar: null, linkedUserId: h.linkedUserId, isMe: !!h.isMe,
    spouse: { ...h.spouse, role: 'wife' }, children: h.children })),
};
const rows = [
  { key: 'u-1', name: 'Omar Hassan', avatar: null, relationship: 'Parent', notSet: false, group: 'close', note: null, count: 5, canSetRelationship: false, userId: 'u-1', boxId: 'b-1', linkId: 'l1' },
  { key: 'u-2', name: 'Dana Aziz', avatar: null, relationship: 'Cousin', notSet: false, group: 'other', note: 'not in the tree yet', count: null, canSetRelationship: false, userId: 'u-2', boxId: null, linkId: 'l2' },
  { key: 'b-3', name: 'Rami Nasser', avatar: null, relationship: null, notSet: false, group: 'other', note: 'in your tree, no account', count: null, canSetRelationship: false, userId: null, boxId: 'b-3', linkId: null },
];

const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const pressables = (root, match) => root.root.findAll((n) => typeof n.props?.onPress === 'function' && match(n.props)
  && !(n.parent && n.parent.props?.onPress === n.props.onPress));
const press = (node) => act(async () => { node.props.onPress(); });
const tab = (root, label) => pressables(root, (p) => p.accessibilityRole === 'tab'
  && root.root.findAll((n) => n.props === p && n.findAllByType(Text).some((t) => textOf(t) === label)).length > 0)[0];

let navigation;
let probe;
let refresh;
function LookProbe() { probe = useLook(); return null; }
const mount = async (look = 'white', view = 'me') => {
  const root = await renderLook(
    <FamilyViewProvider initialView={view}><LookProbe /><FamilyScreen navigation={navigation} /></FamilyViewProvider>, look,
  );
  await flush();
  return root;
};
const services = () => [
  ...Object.values({ ...FamilyService }), ...Object.values({ ...RequestsService }), ...Object.values({ ...FamilyOfferService }),
].filter((f) => typeof f === 'function' && f.mock);
const requestCount = () => refresh.mock.calls.length + services().reduce((n, f) => n + f.mock.calls.length, 0) + (global.fetch?.mock?.calls.length ?? 0);
const storageWrites = () => ['setItem', 'removeItem', 'multiSet', 'multiRemove', 'mergeItem', 'clear']
  .flatMap((m) => AsyncStorage[m].mock.calls.map((c) => ({ m, key: Array.isArray(c[0]) ? String(c[0][0]) : String(c[0]) })));

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn(() => Promise.reject(new Error('Family must not call fetch')));
  navigation = { navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) };
  useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Layla', lastName: 'Hassan', avatarUrl: null }, accessToken: 'tok' });
  refresh = jest.fn();
  useFamilyTree.mockReturnValue({
    branchData, listData, peopleData: { people: [] }, unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh, clearTree: jest.fn(),
  });
  FamilyService.getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  RequestsService.getSent.mockResolvedValue([]);
  RequestsService.findFamilyLink.mockResolvedValue(null);
  FamilyService.getEveryone.mockResolvedValue(rows);
  FamilyService.getMemoryCounts.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(async () => { await unmountAll(); delete global.fetch; jest.restoreAllMocks(); });

describe('wording: counts and relationships only (FR-017)', () => {
  const sweep = async (root, where) => {
    const texts = allTexts(root).filter((t) => t.trim() !== '');
    expect(texts.length).toBeGreaterThan(3);
    const labels = root.root.findAll((n) => typeof n.props?.accessibilityLabel === 'string' && n.props.accessibilityLabel.trim() !== '')
      .map((n) => n.props.accessibilityLabel);
    [...texts, ...labels].forEach((text) => FORBIDDEN.forEach((word) => {
      if (text.toLowerCase().includes(word)) throw new Error(`${where} says "${text}", which contains the forbidden word "${word}"`);
    }));
    return texts;
  };

  it('Branch (every household open) and the header', async () => {
    const root = await mount('white', 'me');
    for (let i = 0; i < 10; i += 1) {
      const closed = pressables(root, (p) => p.testID === 'household-toggle' && p.accessibilityState?.expanded === false);
      if (!closed.length) break;
      await press(closed[0]);
    }
    const texts = await sweep(root, 'Branch');
    expect(texts).toEqual(expect.arrayContaining(['Your Family', 'Everyone you share your story with.', "Layla's Family", '3 people']));
  });

  it('List (every household open)', async () => {
    const root = await mount('white', 'list');
    for (const c of pressables(root, (p) => p.testID === 'family-list-chevron')) await press(c);
    await sweep(root, 'List');
  });

  it('Everyone, on White and on Dark', async () => {
    for (const look of ['white', 'dark']) {
      const root = await mount(look, 'members');
      const texts = await sweep(root, `Everyone (${look})`);
      expect(texts).toEqual(expect.arrayContaining(['3 people', 'Close family · 1', 'Other family · 2']));
      await unmountAll();
    }
  });
});

describe('nothing is stored and nothing new is requested (FR-015, FR-018)', () => {
  it('writes nothing to storage when a household opens and closes, a person is selected, the view changes and the look changes', async () => {
    const root = await mount('white', 'me');
    const toggles = () => pressables(root, (p) => p.testID === 'household-toggle');
    await press(toggles()[1]);
    await press(toggles()[1]);
    await press(pressables(root, (p) => p.accessibilityLabel === 'Child0 Hassan')[0]);
    for (const label of ['List', 'Everyone', 'Branch']) { await press(tab(root, label)); await flush(); }
    expect(storageWrites()).toEqual([]);
    // the look switch: the only write is the look's own, existing key, and Family adds none
    AsyncStorage.setItem.mockClear();
    await act(async () => { probe.setLook('dark'); });
    await flush();
    expect(probe.look).toBe('dark');
    await press(toggles()[2]);
    await press(tab(root, 'List')); await flush();
    expect(storageWrites().filter((w) => w.key !== '@footprint/theme')).toEqual([]);
  });

  it('sends no request when a household opens or closes, a person is selected, or the look changes', async () => {
    const root = await mount('white', 'me');
    const before = requestCount();
    expect(before).toBeGreaterThan(0); // the counter does see the screen's own loading requests
    const toggles = () => pressables(root, (p) => p.testID === 'household-toggle');
    await press(toggles()[1]);
    await press(toggles()[1]);
    await press(pressables(root, (p) => p.accessibilityLabel === 'Child0 Hassan')[0]);
    await act(async () => { probe.setLook('dark'); });
    await flush();
    await press(toggles()[0]);
    expect(requestCount()).toBe(before);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('078 final review (SC-006): opening and closing a couple\'s relatives on List sends no request', async () => {
    const root = await mount('white', 'list');
    const before = requestCount();
    const chevrons = () => pressables(root, (p) => p.testID === 'family-list-chevron');
    expect(chevrons().length).toBeGreaterThan(1);
    await press(chevrons()[1]);
    await press(chevrons()[1]);
    await press(chevrons()[0]);
    await flush();
    expect(requestCount()).toBe(before);
    expect(refresh).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('switching between Branch and List sends nothing; Everyone loads its people once, as it always did', async () => {
    const root = await mount('white', 'me');
    const before = requestCount();
    const everyoneCalls = () => FamilyService.getEveryone.mock.calls.length;
    for (const label of ['List', 'Branch', 'List', 'Branch']) { await press(tab(root, label)); await flush(); }
    expect(requestCount()).toBe(before);
    expect(everyoneCalls()).toBe(0);
    await press(tab(root, 'Everyone')); await flush();
    expect(everyoneCalls()).toBe(1);
    const after = requestCount();
    await press(tab(root, 'Branch')); await flush();
    expect(requestCount()).toBe(after);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
