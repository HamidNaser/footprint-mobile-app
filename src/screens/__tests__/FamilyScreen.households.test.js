/**
 * 078 T036 (US5, FR-003, FR-004, FR-011, FR-013, FR-014): the phone's Family as households.
 *
 * Branch ("Branch" on the phone since T039; it was "Me"): every household -- a couple and their
 * children, exactly as the screen already groups them -- is a card in its own colour, worked out
 * from `palette.primary` with the same hue steps as the web. A closed card is one row: up to five
 * overlapped faces, the household's name and "N people"; tapping that row opens or closes it and
 * selects nobody. The first household is open at start, the selected person's household is open,
 * and nothing about open or closed is stored or kept between visits.
 *
 * List: each couple a coloured card, the first person on top, the second below with the chevron
 * that opens their relatives. Everyone: the total, "Close family · N", "Other family · N", flat
 * rows, no household cards. Selecting a person opens their journal exactly as before; the ⋮ still
 * opens the person sheet.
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
jest.mock('../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Text, StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts } from '../../services/FamilyService';
import { getSent, findFamilyLink } from '../../services/RequestsService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';
import { personRouteParams } from '../familyTapRouting';
import { householdColour, householdTint } from '../../theme/householdColours';
import { white } from '../../theme/palettes';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ---------------------------------------------------------------------------------------------
// The family: three households, as toBranchData shapes them (owner first, then up the line).
// ---------------------------------------------------------------------------------------------
const kid = (id, name, extra = {}) => ({ id, name, avatar: null, linkedUserId: null, ...extra });
const HASSAN = {
  id: 'layla', name: 'Layla Hassan', birthYear: 1994, avatar: 'https://x/layla.jpg', linkedUserId: 'u-me', isMe: true,
  spouse: { id: 'omar', name: 'Omar Hassan', gender: 'male', avatar: null, linkedUserId: 'u-omar' },
  children: [kid('sami', 'Sami Hassan'), kid('nora', 'Nora Hassan', { linkedUserId: 'u-nora' }), kid('hana', 'Hana Hassan'), kid('kareem', 'Kareem Hassan'), kid('rima', 'Rima Hassan')],
  linksDown: true,
};
const AZIZ = {
  id: 'yusuf', name: 'Yusuf Aziz', birthYear: 1966, avatar: null, linkedUserId: 'u-yusuf',
  spouse: { id: 'salma', name: 'Salma Aziz', gender: 'female', avatar: null, linkedUserId: null },
  children: [kid('huda', 'Huda Aziz')],
  linksDown: true,
};
const NASSER = {
  id: 'ibrahim', name: 'Ibrahim Nasser', birthYear: 1940, avatar: null, linkedUserId: null,
  spouse: { id: 'mona', name: 'Mona Nasser', gender: 'female', avatar: null, linkedUserId: null },
  children: [],
  linksDown: false,
};
const branchData = { branches: [HASSAN, AZIZ, NASSER] };

const listData = {
  families: [
    { id: 'layla', name: 'Layla Hassan', role: '', avatar: null, linkedUserId: 'u-me', isMe: true,
      spouse: { id: 'omar', name: 'Omar Hassan', role: 'husband', avatar: null, linkedUserId: 'u-omar' },
      children: [kid('sami', 'Sami Hassan'), kid('nora', 'Nora Hassan', { linkedUserId: 'u-nora' })] },
    { id: 'yusuf', name: 'Yusuf Aziz', role: 'Husband', avatar: null, linkedUserId: 'u-yusuf',
      spouse: { id: 'salma', name: 'Salma Aziz', role: 'wife', avatar: null, linkedUserId: null },
      children: [kid('huda', 'Huda Aziz')] },
  ],
};

// ---------------------------------------------------------------------------------------------
const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const says = (root, what) => allTexts(root).includes(what);
const byTestId = (root, id) => root.root.findAll((n) => typeof n.type === 'string' && n.props?.testID === id);
/** The pressable (composite) node for a testID or accessibilityLabel -- the one tests press. */
const pressable = (root, match) => root.root.findAll((n) => typeof n.props?.onPress === 'function' && match(n.props)
  // a pressable renders a child carrying the same onPress; keep the outermost one only
  && !(n.parent && n.parent.props?.onPress === n.props.onPress));
const cards = (root) => byTestId(root, 'household-card');
const toggles = (root) => pressable(root, (p) => p.testID === 'household-toggle');
const isOpen = (toggle) => toggle.props.accessibilityState?.expanded === true;
const openStates = (root) => toggles(root).map(isOpen);
const rowFor = (root, label) => pressable(root, (p) => p.accessibilityLabel === label)[0];
// 078 T039: the view switch's tabs carry `selected` too; only people's rows count here.
const selectedRows = (root) => root.root.findAll((n) => typeof n.type === 'string' && n.props?.accessibilityState?.selected === true
  && n.props?.accessibilityRole !== 'tab');
const flat = (node) => StyleSheet.flatten(node.props.style) || {};

let navigation;
let listeners;
async function mount(view = 'me') {
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView={view}><FamilyScreen navigation={navigation} /></FamilyViewProvider>,
    );
  });
  await flush();
  return root;
}
const press = (node) => act(async () => { node.props.onPress(); });
/** Leave Family (another tab, or a pushed screen) and come back. */
const leaveAndReturn = async () => {
  await act(async () => { listeners.blur?.forEach((fn) => fn()); });
  await act(async () => { listeners.focus?.forEach((fn) => fn()); });
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  listeners = {};
  navigation = {
    navigate: jest.fn(),
    push: jest.fn(),
    addListener: jest.fn((name, fn) => {
      (listeners[name] = listeners[name] || []).push(fn);
      return () => { listeners[name] = listeners[name].filter((f) => f !== fn); };
    }),
  };
  useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Layla', lastName: 'Hassan', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData, listData, peopleData: { people: [] }, unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
  getSent.mockResolvedValue([]);
  findFamilyLink.mockResolvedValue(null);
  getEveryone.mockResolvedValue([]);
  getMemoryCounts.mockResolvedValue({});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the views the phone has (FR-011)', () => {
  it('offers List, Branch and Everyone, and no Tree', async () => {
    const root = await mount();
    expect(says(root, 'List')).toBe(true);
    // 078 T039: "Me" is now "Branch" (neither wording test pins "Me")
    expect(says(root, 'Branch')).toBe(true);
    expect(says(root, 'Me')).toBe(false);
    expect(says(root, 'Everyone')).toBe(true);
    expect(allTexts(root).some((t) => /tree/i.test(t) && t.length < 20)).toBe(false);
  });
});

describe('Branch: households as cards (FR-003, US1.1, US5.1)', () => {
  it('draws one card per household, in the order the screen groups them (owner first, then up the line)', async () => {
    const root = await mount();
    expect(cards(root)).toHaveLength(3);
    expect(toggles(root).map((t) => t.props.accessibilityLabel)).toEqual([
      "Layla's Family, 7 people", "Yusuf's Family, 3 people", "Ibrahim's Family, 2 people",
    ]);
  });

  it('opens the first household at start and keeps the others closed rows', async () => {
    const root = await mount();
    expect(openStates(root)).toEqual([true, false, false]);
    // The first household's people are rows; a closed household's people are not.
    expect(rowFor(root, 'Omar Hassan, husband')).toBeTruthy();
    expect(rowFor(root, 'Nora Hassan')).toBeTruthy();
    expect(rowFor(root, 'Salma Aziz, wife')).toBeUndefined();
    expect(rowFor(root, 'Huda Aziz')).toBeUndefined();
  });

  it('shows on each row the household name, "N people" and at most five overlapped faces', async () => {
    const root = await mount();
    expect(says(root, "Layla's Family")).toBe(true);
    expect(says(root, '7 people')).toBe(true);
    expect(says(root, "Yusuf's Family")).toBe(true);
    expect(says(root, '3 people')).toBe(true);
    expect(says(root, '2 people')).toBe(true);
    const rows = byTestId(root, 'household-faces');
    expect(rows).toHaveLength(3);
    const facesIn = (row) => row.findAll((n) => typeof n.type === 'string' && n.props?.testID === 'family-face');
    expect(rows.map((r) => facesIn(r).length)).toEqual([5, 3, 2]);
  });

  it('labels one person "1 person"', async () => {
    useFamilyTree.mockReturnValue({
      ...useFamilyTree(), branchData: { branches: [{ ...NASSER, spouse: null }] },
    });
    const root = await mount();
    expect(says(root, '1 person')).toBe(true);
  });

  it('when open shows the couple as two rows, then "Children · N" with the children on a branch line', async () => {
    const root = await mount();
    const first = cards(root)[0];
    const outer = (n) => typeof n.props?.onPress === 'function' && !(n.parent && n.parent.props?.onPress === n.props.onPress);
    const inFirst = (label) => first.findAll((n) => n.props?.accessibilityLabel === label && outer(n));
    expect(inFirst('Layla Hassan, born 1994')).toHaveLength(1);
    expect(inFirst('Omar Hassan, husband')).toHaveLength(1);
    expect(first.findAll((n) => n.type === Text && textOf(n) === 'Children · 5')).toHaveLength(1);
    const line = first.findAll((n) => typeof n.type === 'string' && n.props?.testID === 'household-children');
    expect(line).toHaveLength(1);
    ['Sami Hassan', 'Nora Hassan', 'Hana Hassan', 'Kareem Hassan', 'Rima Hassan'].forEach((name) => {
      expect(line[0].findAll((n) => n.props?.accessibilityLabel === name && outer(n))).toHaveLength(1);
    });
  });

  it('078 final review (P2): shows the birth year on the partner and child rows where the loaded family has one', async () => {
    useFamilyTree.mockReturnValue({
      branchData, listData, unplacedData: [], truncated: false,
      // the people the screen already loaded (toMembersData): every placed person's birth year
      peopleData: { people: [
        { id: 'layla', name: 'Layla Hassan', birthYear: 1994 }, { id: 'omar', name: 'Omar Hassan', birthYear: 1991 },
        { id: 'sami', name: 'Sami Hassan', birthYear: 2018 }, { id: 'nora', name: 'Nora Hassan', birthYear: 2020 },
        { id: 'hana', name: 'Hana Hassan', birthYear: null },
      ] },
      isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(),
    });
    const root = await mount();
    const textsIn = (label) => rowFor(root, label).findAll((n) => n.type === Text).map(textOf);
    expect(textsIn('Omar Hassan, husband')).toContain('Born 1991');
    expect(textsIn('Sami Hassan')).toContain('Born 2018');
    expect(textsIn('Nora Hassan')).toContain('Born 2020');
    // no year loaded, no line
    expect(textsIn('Hana Hassan').some((t) => t.startsWith('Born'))).toBe(false);
    // the head's own line, as before, once
    expect(allTexts(root).filter((t) => t === 'Born 1994')).toHaveLength(1);
  });

  it('draws no "Children" heading for a couple with no children', async () => {
    const root = await mount();
    await press(toggles(root)[2]);
    const nasser = cards(root)[2];
    expect(nasser.findAll((n) => n.type === Text && textOf(n).startsWith('Children'))).toHaveLength(0);
    expect(rowFor(root, 'Mona Nasser, wife')).toBeTruthy();
  });

  it('gives every person a drawn face or their photo, never initials (FR-001)', async () => {
    const root = await mount();
    expect(says(root, 'LH')).toBe(false);
    expect(says(root, 'OH')).toBe(false);
    const faces = byTestId(root, 'family-face');
    expect(faces.length).toBeGreaterThan(0);
  });
});

describe('Branch: household colours from palette.primary (FR-008, US5.1)', () => {
  it('colours each card by its position with householdColour(palette.primary), tinted with householdTint', async () => {
    const root = await mount();
    cards(root).forEach((card, i) => {
      const colour = householdColour(white.primary, i, white.surface);
      const style = flat(card);
      expect(style.backgroundColor).toBe(householdTint(colour, white.surface));
      expect(style.borderColor).toBe(colour);
    });
    expect(new Set(cards(root).map((c) => flat(c).borderColor)).size).toBe(3);
  });

  it('rings each face in its household colour', async () => {
    const root = await mount();
    const colour0 = householdColour(white.primary, 0, white.surface);
    const faces = cards(root)[0].findAll((n) => typeof n.type === 'string' && n.props?.testID === 'family-face');
    expect(faces.length).toBeGreaterThan(0);
    faces.forEach((f) => expect(flat(f).borderColor).toBe(colour0));
    const colour1 = householdColour(white.primary, 1, white.surface);
    cards(root)[1].findAll((n) => typeof n.type === 'string' && n.props?.testID === 'family-face')
      .forEach((f) => expect(flat(f).borderColor).toBe(colour1));
  });
});

describe('Branch: open and close (FR-004, US1.2, US1.5)', () => {
  it('opens a closed household by tapping its row, selecting nobody; tapping again closes it', async () => {
    const root = await mount();
    await press(toggles(root)[1]);
    expect(openStates(root)).toEqual([true, true, false]);
    expect(rowFor(root, 'Salma Aziz, wife')).toBeTruthy();
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(selectedRows(root)).toHaveLength(0);

    await press(toggles(root)[1]);
    expect(openStates(root)).toEqual([true, false, false]);
    expect(rowFor(root, 'Salma Aziz, wife')).toBeUndefined();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('closes the first household too', async () => {
    const root = await mount();
    await press(toggles(root)[0]);
    expect(openStates(root)).toEqual([false, false, false]);
    expect(rowFor(root, 'Nora Hassan')).toBeUndefined();
  });

  it('stores nothing about open or closed', async () => {
    const root = await mount();
    AsyncStorage.setItem.mockClear();
    AsyncStorage.multiSet?.mockClear?.();
    await press(toggles(root)[1]);
    await press(toggles(root)[2]);
    await press(toggles(root)[0]);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    if (AsyncStorage.multiSet) expect(AsyncStorage.multiSet).not.toHaveBeenCalled();
  });

  it('is back in its starting state (the first open) after leaving Family and coming back', async () => {
    const root = await mount();
    await press(toggles(root)[0]);
    await press(toggles(root)[2]);
    expect(openStates(root)).toEqual([false, false, true]);
    await leaveAndReturn();
    expect(openStates(root)).toEqual([true, false, false]);
  });

  it('starts afresh on a new visit to the screen', async () => {
    const first = await mount();
    await press(toggles(first)[1]);
    act(() => first.unmount());
    const again = await mount();
    expect(openStates(again)).toEqual([true, false, false]);
  });
});

describe('Branch: selecting a person (FR-013, US1.3, US1.4)', () => {
  it('opens a child\'s journal exactly as today and marks that child selected', async () => {
    const root = await mount();
    await press(rowFor(root, 'Nora Hassan'));
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', personRouteParams(HASSAN.children[1]));
    const selected = selectedRows(root);
    expect(selected.length).toBeGreaterThan(0);
    expect(selected.every((n) => n.props.accessibilityLabel === 'Nora Hassan')).toBe(true);
  });

  it('opens a head\'s household as today (the head card\'s tap)', async () => {
    const root = await mount();
    await press(toggles(root)[1]);
    await press(rowFor(root, 'Yusuf Aziz, born 1966'));
    expect(navigation.navigate).toHaveBeenCalledWith('FamilySummary', expect.objectContaining({ memberId: 'yusuf' }));
  });

  it('keeps the selected person\'s household open when Family shows again', async () => {
    const root = await mount();
    await press(toggles(root)[1]);
    await press(rowFor(root, 'Huda Aziz'));
    // Huda's household is open; close the first, then come back from her journal.
    await press(toggles(root)[0]);
    await leaveAndReturn();
    expect(openStates(root)).toEqual([true, true, false]);
    expect(selectedRows(root).every((n) => n.props.accessibilityLabel === 'Huda Aziz')).toBe(true);
  });
});

describe('Branch: the person menu (FR-014)', () => {
  it('opens the person sheet from a row inside an open household, selecting nobody', async () => {
    const root = await mount();
    const menu = pressable(root, (p) => p.testID === 'person-menu-button' && p.accessibilityLabel === 'More options for Omar Hassan')[0];
    expect(menu).toBeTruthy();
    await press(menu);
    await flush();
    const sheet = root.root.findAll((n) => n.props?.testID === 'person-sheet' && n.props?.visible !== false);
    expect(sheet.length).toBeGreaterThan(0);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('draws no ⋮ on the signed-in person', async () => {
    const root = await mount();
    expect(pressable(root, (p) => p.accessibilityLabel === 'More options for Layla Hassan')).toHaveLength(0);
  });
});

describe('List: couples as coloured cards (FR-005, US3.1, US3.3)', () => {
  it('draws each couple as a card in its household colour, the first person on top and the second below', async () => {
    const root = await mount('list');
    const list = byTestId(root, 'family-list-card');
    expect(list).toHaveLength(2);
    list.forEach((card, i) => {
      const colour = householdColour(white.primary, i, white.surface);
      expect(flat(card).backgroundColor).toBe(householdTint(colour, white.surface));
      expect(flat(card).borderColor).toBe(colour);
    });
    const order = allTexts(root).filter((t) => ['Yusuf Aziz', 'Salma Aziz'].some((n) => t.startsWith(n)));
    expect(order[0].startsWith('Yusuf Aziz')).toBe(true);
    expect(order[1].startsWith('Salma Aziz')).toBe(true);
  });

  it('opens and closes the second person\'s relatives with the chevron, selecting nobody', async () => {
    const root = await mount('list');
    expect(says(root, 'Huda Aziz')).toBe(false);
    const chevrons = pressable(root, (p) => p.testID === 'family-list-chevron');
    expect(chevrons).toHaveLength(2);
    await press(chevrons[1]);
    expect(says(root, 'Huda Aziz')).toBe(true);
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(selectedRows(root)).toHaveLength(0);
    await press(pressable(root, (p) => p.testID === 'family-list-chevron')[1]);
    expect(says(root, 'Huda Aziz')).toBe(false);
  });

  it('opens a person\'s journal from their row exactly as today', async () => {
    const root = await mount('list');
    const salma = pressable(root, (p) => p.accessibilityLabel === 'Salma Aziz, wife')[0];
    await press(salma);
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', personRouteParams(listData.families[1].spouse));
  });

  it('078 final review (P3): people on their own keep their place, as on release, but take no household colour -- the first couple has the first colour, as on the web', async () => {
    const alone = (id, name) => ({ id, name, role: '', avatar: null, linkedUserId: null, spouse: null, children: [] });
    const families = [alone('kareem', 'Kareem Hassan'), alone('hana', 'Hana Hassan'), ...listData.families, alone('samir', 'Samir Aziz')];
    useFamilyTree.mockReturnValue({
      branchData, listData: { families }, peopleData: { people: [] }, unplacedData: [], truncated: false,
      isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(),
    });
    const root = await mount('list');
    const list = byTestId(root, 'family-list-card');
    // who is shown, and their order, as release/1.0 (FR-015)
    expect(list).toHaveLength(5);
    const firstName = (card) => textOf(card.findAll((n) => n.type === Text)[0]);
    expect(list.map(firstName).map((t) => t.split(' (')[0])).toEqual(['Kareem Hassan', 'Hana Hassan', 'Layla Hassan', 'Yusuf Aziz', 'Samir Aziz']);
    // the couples numbered among themselves: Layla's first colour, Yusuf's the second
    [[2, 0], [3, 1]].forEach(([card, index]) => {
      const colour = householdColour(white.primary, index, white.surface);
      expect(flat(list[card]).backgroundColor).toBe(householdTint(colour, white.surface));
      expect(flat(list[card]).borderColor).toBe(colour);
    });
    // a person on their own: a plain card, no household colour
    [0, 1, 4].forEach((card) => {
      expect(flat(list[card]).backgroundColor).toBe(white.surface);
      expect(flat(list[card]).borderColor).toBe(white.lineGrey);
    });
  });

  it('uses drawn faces, ringed in the household colour', async () => {
    const root = await mount('list');
    const colour1 = householdColour(white.primary, 1, white.surface);
    const faces = byTestId(root, 'family-list-card')[1].findAll((n) => typeof n.type === 'string' && n.props?.testID === 'family-face');
    expect(faces.length).toBeGreaterThanOrEqual(2);
    faces.forEach((f) => expect(flat(f).borderColor).toBe(colour1));
  });
});

describe('Everyone: flat rows, no household cards (FR-006, US3.2, US3.3)', () => {
  const row = (over) => ({
    key: 'k', name: 'Someone', avatar: null, relationship: null, notSet: false, group: 'other', note: null,
    canSetRelationship: false, userId: null, boxId: null, linkId: null, ...over,
  });
  const OMAR = row({ key: 'u-omar', name: 'Omar Hassan', relationship: 'Spouse', group: 'close', userId: 'u-omar', boxId: 'omar', linkId: 'l1' });
  const NORA = row({ key: 'u-nora', name: 'Nora Hassan', relationship: 'Daughter', group: 'close', userId: 'u-nora', boxId: 'nora', linkId: 'l2' });
  const YUSUF = row({ key: 'u-yusuf', name: 'Yusuf Aziz', relationship: 'Father', group: 'other', userId: 'u-yusuf', boxId: 'yusuf', linkId: 'l3' });

  beforeEach(() => {
    getEveryone.mockResolvedValue([OMAR, NORA, YUSUF]);
    getMemoryCounts.mockResolvedValue({ 'u-omar': 12, 'u-nora': 7, 'u-yusuf': 18 });
  });

  it('shows the total, then "Close family · N" and "Other family · N", in that order', async () => {
    const root = await mountEveryone();
    const t = allTexts(root);
    expect(t).toContain('3 people');
    const close = t.indexOf('Close family · 2');
    const other = t.indexOf('Other family · 1');
    expect(close).toBeGreaterThan(t.indexOf('3 people'));
    expect(other).toBeGreaterThan(close);
    expect(t.indexOf('Nora Hassan')).toBeGreaterThan(close);
    expect(t.indexOf('Nora Hassan')).toBeLessThan(other);
    expect(t.indexOf('Yusuf Aziz')).toBeGreaterThan(other);
  });

  it('shows face, name, relationship and "N shared with you" on each row, and no household cards', async () => {
    const root = await mountEveryone();
    expect(cards(root)).toHaveLength(0);
    expect(toggles(root)).toHaveLength(0);
    const nora = byTestId(root, 'everyone-row-u-nora')[0];
    const inRow = nora.findAll((n) => n.type === Text).map(textOf);
    expect(inRow).toContain('Nora Hassan');
    expect(inRow).toContain('Daughter');
    expect(inRow).toContain('7 shared with you');
    expect(nora.findAll((n) => typeof n.type === 'string' && n.props?.testID === 'family-face')).toHaveLength(1);
  });

  it('tags the viewer\'s own row "you"', async () => {
    getEveryone.mockResolvedValue([OMAR, row({ key: 'u-me', name: 'Layla Hassan', group: 'close', userId: 'u-me' })]);
    const root = await mountEveryone();
    const mine = byTestId(root, 'everyone-row-u-me')[0].findAll((n) => n.type === Text).map(textOf);
    expect(mine).toContain('you');
    const omar = byTestId(root, 'everyone-row-u-omar')[0].findAll((n) => n.type === Text).map(textOf);
    expect(omar).not.toContain('you');
  });

  it('opens a person\'s journal from their row exactly as today', async () => {
    const root = await mountEveryone();
    await act(async () => { pressable(root, (p) => p.testID === 'everyone-row-u-nora')[0].props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', expect.objectContaining({
      userId: 'u-nora', relationship: 'Daughter', notInTree: false, linkId: 'l2',
    }));
  });

  async function mountEveryone() {
    const root = await mount('members');
    await flush();
    return root;
  }
});

describe('078 final review (P1): the last rows scroll clear of the floating buttons', () => {
  const { ScrollView } = require('react-native');
  for (const view of ['me', 'list', 'members']) {
    it(`${view}: the scroll view's content ends with room above the location button and the "+" below it`, async () => {
      getEveryone.mockResolvedValue([{ key: 'u-omar', name: 'Omar Hassan', avatar: null, relationship: 'Spouse', notSet: false,
        group: 'close', note: null, canSetRelationship: false, userId: 'u-omar', boxId: 'omar', linkId: 'l1' }]);
      const root = await mount(view);
      await flush();
      const [fab] = root.root.findAll((n) => typeof n.type === 'string' && n.props?.testID === 'family-location-fab');
      expect(fab).toBeTruthy();
      const f = flat(fab);
      const fabTop = f.bottom + f.height;
      const scrolls = root.root.findAllByType(ScrollView).filter((s) => s.props.showsVerticalScrollIndicator === false);
      expect(scrolls.length).toBeGreaterThan(0);
      scrolls.forEach((s) => {
        const pad = (StyleSheet.flatten(s.props.contentContainerStyle) || {}).paddingBottom ?? 0;
        expect(pad).toBeGreaterThanOrEqual(fabTop);
      });
    });
  }
});

describe('the same person keeps the same face in every view (FR-014)', () => {
  it('draws Nora with one face id in Branch and List (her account id, else her box id)', async () => {
    const branch = await mount('me');
    // The FamilyFace element itself (composite): its `id` is what picks the drawn face.
    const faceIdIn = (root, name) => root.root.findAll((n) => typeof n.type !== 'string' && n.props?.name === name && 'ringColor' in n.props)
      .map((n) => n.props.id);
    expect(faceIdIn(branch, 'Nora Hassan')).toContain('u-nora');
    expect(faceIdIn(branch, 'Sami Hassan')).toContain('sami');
    // The viewer's own couple starts with its relatives open on List, as today.
    const list = await mount('list');
    expect(faceIdIn(list, 'Nora Hassan')).toContain('u-nora');
  });
});
