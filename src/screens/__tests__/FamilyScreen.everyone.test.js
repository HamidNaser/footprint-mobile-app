/**
 * 065 T014 -- the Everyone tab (was "Members"): the viewer's own family is the merged list of the
 * tree and the confirmed links, grouped Close / Other, with a total; somebody else's family stays a
 * plain list of that tree's people. Rows come from `getEveryone` (T012/T013), stood in here.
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
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import AddSomeoneSheet from '../../components/requests/AddSomeoneSheet';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts } from '../../services/FamilyService';
import { getSent, findFamilyLink } from '../../services/RequestsService';
import { putFamilyOfData } from '../familyOfHandoff';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const row = (over) => ({
  key: 'k', name: 'Someone', avatar: null, relationship: null, notSet: false, group: 'other', note: null,
  count: null, canSetRelationship: false, userId: null, boxId: null, linkId: null, ...over,
});

const OMAR = row({ key: 'u-omar', name: 'Omar', relationship: 'Parent', group: 'close', userId: 'u-omar', boxId: 'b-omar', linkId: 'l1' });
const DANA = row({ key: 'u-dana', name: 'Dana', relationship: 'Cousin', note: 'not in the tree yet', userId: 'u-dana', linkId: 'l2' });
const RAMI = row({ key: 'b-rami', name: 'Rami', note: 'in your tree, no account', boxId: 'b-rami' });
const NOOR = row({ key: 'u-noor', name: 'Noor', notSet: true, note: 'not in the tree yet', userId: 'u-noor', linkId: 'l3', canSetRelationship: true });
const STEP = row({ key: 'u-s', name: 'Sami', relationship: 'StepChild', group: 'close', userId: 'u-s', linkId: 'l4' });
const CUSTOM = row({ key: 'u-g', name: 'Gida', relationship: 'Grandmother', userId: 'u-g', linkId: 'l5' });

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const says = (root, what) => allTexts(root).includes(what);
const byTestId = (root, id) => root.root.findAll((n) => n.props?.testID === id);
let navigation;

async function mountEveryone() {
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView="members"><FamilyScreen navigation={navigation} /></FamilyViewProvider>,
    );
  });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), push: jest.fn() };
  useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Me', lastName: 'Self', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData: { branches: [] }, listData: { families: [] }, peopleData: { people: [] },
    isLoading: false, error: null, refresh: jest.fn(), clearTree: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true });
  getSent.mockResolvedValue([]);
  findFamilyLink.mockResolvedValue(null);
  getEveryone.mockResolvedValue([OMAR, DANA, RAMI, NOOR]);
  getMemoryCounts.mockResolvedValue({ 'u-omar': 5, 'u-dana': 3, 'u-noor': 0 });
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the tab', () => {
  it('is called Everyone, not Members', async () => {
    const root = await mountEveryone();
    expect(says(root, 'Everyone')).toBe(true);
    expect(says(root, 'Members')).toBe(false);
  });
});

describe('your own family: the merged list', () => {
  it('loads with the signed-in token and shows the total number of people', async () => {
    const root = await mountEveryone();
    expect(getEveryone).toHaveBeenCalledWith('tok');
    expect(says(root, '4 people')).toBe(true);
  });

  it('says "1 person" for one', async () => {
    getEveryone.mockResolvedValue([OMAR]);
    expect(says(await mountEveryone(), '1 person')).toBe(true);
  });

  it('puts close family under "Close family · N" and the rest under "Other family · N", once each (078 FR-006)', async () => {
    const texts = allTexts(await mountEveryone());
    const close = texts.indexOf('Close family · 1');
    const other = texts.indexOf('Other family · 3');
    expect(close).toBeGreaterThan(-1);
    expect(other).toBeGreaterThan(close);
    for (const name of ['Omar']) expect(texts.indexOf(name)).toBeGreaterThan(close);
    expect(texts.indexOf('Omar')).toBeLessThan(other);
    for (const name of ['Dana', 'Rami', 'Noor']) expect(texts.indexOf(name)).toBeGreaterThan(other);
    expect(texts.filter((t) => t === 'Omar')).toHaveLength(1);
  });

  it('leaves out a heading with nobody under it', async () => {
    getEveryone.mockResolvedValue([DANA]);
    const root = await mountEveryone();
    expect(allTexts(root).some((t) => t.startsWith('Close family'))).toBe(false);
    expect(says(root, 'Other family · 1')).toBe(true);
  });

  it('shows the relationship in the app\'s wording, and a custom word as typed', async () => {
    getEveryone.mockResolvedValue([OMAR, STEP, CUSTOM]);
    const root = await mountEveryone();
    expect(says(root, 'Parent')).toBe(true);
    expect(says(root, 'Step-child')).toBe(true);
    expect(says(root, 'Grandmother')).toBe(true);
  });

  it('says "Relationship not set" for a link with no word, and nothing for a box with no link', async () => {
    const root = await mountEveryone();
    expect(allTexts(root).filter((t) => t === 'Relationship not set')).toHaveLength(1);
    const ramiRow = byTestId(root, 'everyone-row-b-rami')[0];
    // (the avatar initial and the icons are Texts too)
    const rami = ramiRow.findAllByType(Text).map(textOf);
    expect(rami).toEqual(expect.arrayContaining(['Rami', 'in your tree, no account']));
    expect(rami.filter((t) => !['R', 'Rami', 'in your tree, no account', 'ellipsis-vertical', 'chevron-forward'].includes(t))).toEqual([]);
  });

  it('shows the not-in-the-tree and no-account notes', async () => {
    const root = await mountEveryone();
    expect(allTexts(root).filter((t) => t === 'not in the tree yet')).toHaveLength(2);
    expect(says(root, 'in your tree, no account')).toBe(true);
  });

  it('gives a person with no name a fallback rather than a blank', async () => {
    getEveryone.mockResolvedValue([row({ key: 'u-x', name: '', userId: 'u-x', linkId: 'lx', relationship: 'Cousin' })]);
    const root = await mountEveryone();
    expect(byTestId(root, 'everyone-row-u-x')[0].findAllByType(Text).map(textOf)).toContain('Unknown');
  });

  it('tapping a tree person opens their journal as the old Members tab did; the menu button is there', async () => {
    const root = await mountEveryone();
    const omar = byTestId(root, 'everyone-row-u-omar')[0];
    await act(async () => { omar.props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', expect.objectContaining({ userId: 'u-omar' }));
    const labels = root.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === 'person-menu-button')
      .map((b) => b.props.accessibilityLabel);
    expect(labels).toContain('More options for Omar');
    expect(labels).toContain('More options for Rami');
  });
});

describe('memory counts', () => {
  it('asks once, with the token and every account id (not boxes without an account)', async () => {
    await mountEveryone();
    expect(getMemoryCounts).toHaveBeenCalledTimes(1);
    expect(getMemoryCounts).toHaveBeenCalledWith('tok', ['u-omar', 'u-dana', 'u-noor']);
  });

  it('shows each count on its row, and none on a person with no account', async () => {
    const root = await mountEveryone();
    const texts = (key) => byTestId(root, `everyone-row-${key}`)[0].findAllByType(Text).map(textOf);
    expect(texts('u-dana')).toContain('3 shared with you');
    expect(texts('u-omar')).toContain('5 shared with you');
    expect(texts('u-noor')).toContain('0 shared with you');
    expect(texts('b-rami').some((t) => /shared with you/.test(t))).toBe(false);
  });

  it('shows no count at all, and invents none, when the count request fails; the list still shows', async () => {
    getMemoryCounts.mockRejectedValue(new Error('503'));
    const root = await mountEveryone();
    expect(says(root, 'Dana')).toBe(true);
    expect(allTexts(root).some((t) => /shared with you/.test(t))).toBe(false);
  });

  it('shows no count for an id the answer left out', async () => {
    getMemoryCounts.mockResolvedValue({ 'u-dana': 3 });
    const root = await mountEveryone();
    const omar = byTestId(root, 'everyone-row-u-omar')[0].findAllByType(Text).map(textOf);
    expect(omar.some((t) => /shared with you/.test(t))).toBe(false);
  });

  it('is not asked for when there is nobody with an account', async () => {
    getEveryone.mockResolvedValue([RAMI]);
    await mountEveryone();
    expect(getMemoryCounts).not.toHaveBeenCalled();
  });
});

describe('opening a person', () => {
  it('opens a linked person with no tree box on their journal, from the account id alone', async () => {
    const root = await mountEveryone();
    await act(async () => { byTestId(root, 'everyone-row-u-dana')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', expect.objectContaining({
      userId: 'u-dana',
      person: expect.objectContaining({ id: 'u-dana', name: 'Dana' }),
      isGroup: false,
      relationship: 'Cousin',
      relationshipNotSet: false,
      notInTree: true,
      linkId: 'l2',
    }));
  });

  it('passes on that the relationship is not set, and the link, for a later "Set relationship"', async () => {
    const root = await mountEveryone();
    await act(async () => { byTestId(root, 'everyone-row-u-noor')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', expect.objectContaining({
      userId: 'u-noor', relationship: null, relationshipNotSet: true, notInTree: true, linkId: 'l3',
      canSetRelationship: true,
    }));
  });

  it('tells a tree person with an account apart: it is not "not in the tree"', async () => {
    const root = await mountEveryone();
    await act(async () => { byTestId(root, 'everyone-row-u-omar')[0].props.onPress(); });
    const params = navigation.navigate.mock.calls[0][1];
    expect(params).toEqual(expect.objectContaining({ userId: 'u-omar', relationship: 'Parent', notInTree: false, linkId: 'l1' }));
  });

  it('keeps a tree person with no account opening as before (userId null)', async () => {
    const root = await mountEveryone();
    await act(async () => { byTestId(root, 'everyone-row-b-rami')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', expect.objectContaining({ userId: null }));
  });
});

describe('no family yet', () => {
  beforeEach(() => getEveryone.mockResolvedValue([]));

  it('says so and offers the existing way to add family', async () => {
    const root = await mountEveryone();
    expect(says(root, 'No family yet')).toBe(true);
    expect(says(root, '0 people')).toBe(false);
    const add = byTestId(root, 'everyone-add-family')[0];
    expect(root.root.findByType(AddSomeoneSheet).props.visible).toBe(false);
    await act(async () => { add.props.onPress(); });
    expect(root.root.findByType(AddSomeoneSheet).props.visible).toBe(true);
  });
});

describe('the list cannot be loaded', () => {
  it('shows an error with a retry and no names', async () => {
    getEveryone.mockRejectedValue(new Error('down'));
    const root = await mountEveryone();
    expect(says(root, "Couldn't load your family")).toBe(true);
    expect(says(root, 'Omar')).toBe(false);
    expect(says(root, 'No family yet')).toBe(false);

    getEveryone.mockResolvedValue([OMAR]);
    await act(async () => { byTestId(root, 'everyone-retry')[0].props.onPress(); });
    await flush();
    expect(says(root, 'Omar')).toBe(true);
    expect(says(root, "Couldn't load your family")).toBe(false);
  });
});

describe("somebody else's family", () => {
  it('is a plain list of that tree\'s people: no groups, no total, and the viewer\'s links are not asked for', async () => {
    putFamilyOfData('u-owner', {
      status: 'ok', ownerUserId: 'u-owner', ownerName: 'Salma', sharedAs: 'family', members: [],
      branch: { branches: [] }, list: { families: [] },
      people: { people: [{ id: 'b-yusuf', name: 'Yusuf', birthYear: 1938, avatar: null, linkedUserId: 'u-yusuf' }] },
    });
    let root;
    await act(async () => {
      root = renderer.create(
        <FamilyViewProvider initialView="members">
          <FamilyScreen navigation={navigation} route={{ name: 'FamilyOf', key: 'k', params: { userId: 'u-owner', firstName: 'Salma' } }} />
        </FamilyViewProvider>,
      );
    });
    await flush();
    expect(says(root, 'Yusuf')).toBe(true);
    expect(allTexts(root).some((t) => t.startsWith('Close family'))).toBe(false);
    expect(allTexts(root).some((t) => t.startsWith('Other family'))).toBe(false);
    expect(allTexts(root).some((t) => /\d+ (people|person)/.test(t))).toBe(false);
    expect(getEveryone).not.toHaveBeenCalled();
    expect(getMemoryCounts).not.toHaveBeenCalled();
  });
});
