/**
 * 027 T005 -- the Me tab's first screen test (research R9): the harness the later tasks build on.
 *
 * `FamilyScreen` is mounted with react-test-renderer and `useFamilyTree` / `useAuth` stood in for.
 * One smoke test, which passes by design today: with `release/1.0`-shaped `branchData` for one
 * household, the tab shows that household's head.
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
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

// Factories rather than automocks: automocking loads the real modules, which reach AsyncStorage.
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
// Stars reach the network and favourites storage; nothing here is about them.
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, Image } from 'react-native';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { toBranchData, toListData } from '../../services/FamilyService';
import { personRouteParams } from '../familyTapRouting';
import { exampleFamily, marriedBrotherFamily, adapted } from '../../services/testFixtures/familyFixtures';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

/** Every Text element's content, in tree order. */
const allText = (tree) => tree.root.findAllByType(Text).map(textOf);

/** True when some Text on the screen says `content` (exact, or contains it when `partial`). */
const saysSomething = (tree, content, partial = false) =>
  allText(tree).some((t) => (partial ? t.includes(content) : t === content));

/** Text elements whose content is exactly `content`. */
const textByContent = (tree, content) =>
  tree.root.findAll((n) => n.type === Text && textOf(n) === content);

/** Elements carrying `accessibilityLabel` (host nodes only, so each is found once). */
const byLabel = (tree, label) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label);

/** One per drawn box (spouse and children), found by testID. */
const boxLines = (tree) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'branch-box');

const navigation = { navigate: jest.fn() };

/**
 * 078 FR-003/FR-004: Branch draws each household as a card, the first open and the rest closed
 * rows; a closed household's people are drawn as faces only. Opens every closed household, the way
 * a person would, by tapping its row (which selects nobody).
 */
const householdToggles = (tree) =>
  tree.root.findAll((n) => n.props?.testID === 'household-toggle' && typeof n.props.onPress === 'function'
    && !(n.parent && n.parent.props?.onPress === n.props.onPress));
const openAll = async (tree) => {
  for (const t of householdToggles(tree)) {
    if (!t.props.accessibilityState?.expanded) await act(async () => { t.props.onPress(); });
  }
};

const household = {
  id: 'father',
  name: 'Karim Haddad',
  birthYear: 1968,
  avatar: null,
  linkedUserId: 'u-father',
  spouse: { id: 'mother', name: 'Lina Haddad', gender: 'female', avatar: null, linkedUserId: null },
  children: [{ id: 'owner', name: 'Sami Haddad', avatar: null, linkedUserId: 'u-owner' }],
};

const mount = async (hookValue) => {
  useFamilyTree.mockReturnValue({
    branchData: null, listData: null, peopleData: null, isLoading: false, isLive: true, error: null,
    refresh: jest.fn(), ...hookValue,
  });
  let tree;
  await act(async () => { tree = renderer.create(<FamilyScreen navigation={navigation} />); });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 'u-owner', firstName: 'Sami', lastName: 'Haddad', avatarUrl: null } });
});

describe('FamilyScreen Me tab harness', () => {
  it('renders the household head from release/1.0-shaped branchData', async () => {
    const tree = await mount({ branchData: { branches: [household] } });

    // 078: one row per person, the name on one line (it wraps rather than being cut off).
    expect(saysSomething(tree, 'Karim Haddad')).toBe(true);
    expect(textByContent(tree, 'Karim Haddad')).toHaveLength(1);
    expect(byLabel(tree, 'nothing-has-this-label')).toHaveLength(0);
  });
});

describe('Me tab: owner card first, no empty box (FR-001, FR-008)', () => {
  const branchData = () => toBranchData(adapted(exampleFamily()));

  it('shows the owner card first', async () => {
    const tree = await mount({ branchData: branchData() });
    await openAll(tree);
    const names = textByContent(tree, 'Sami Haddad');
    expect(names).toHaveLength(1);
    const firstName = allText(tree).find((t) => t === 'Sami Haddad' || t === 'Karim Haddad');
    expect(firstName).toBe('Sami Haddad');
  });

  it('draws no box beside the owner card', async () => {
    const tree = await mount({ branchData: { branches: [branchData().branches[0]] } });
    expect(saysSomething(tree, 'Children', true)).toBe(false);
    expect(boxLines(tree).length).toBe(0);
  });
});

describe('Me tab: order and connectors (FR-004, SC-001)', () => {
  const connectors = (tree) => byLabelOrId(tree, 'branch-connector');
  const byLabelOrId = (tree, id) =>
    tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);

  it('shows owner, father, grandfather in that order for the example family', async () => {
    const tree = await mount({ branchData: toBranchData(adapted(exampleFamily())) });
    // 078: one household per card, in the same order; they share a surname, so each is named by its head.
    expect(householdToggles(tree).map((t) => t.props.accessibilityLabel)).toEqual([
      'Sami Haddad household, 1 person', 'Karim Haddad household, 4 people', 'Yusuf Haddad household, 1 person',
    ]);
    await openAll(tree);
    const order = allText(tree).filter((t) => ['Sami Haddad', 'Karim Haddad', 'Yusuf Haddad'].includes(t));
    expect(order).toEqual(['Sami Haddad', 'Karim Haddad', 'Yusuf Haddad']);
  });

  it('draws two connectors for the example family, none under the grandfather', async () => {
    const tree = await mount({ branchData: toBranchData(adapted(exampleFamily())) });
    expect(connectors(tree).length).toBe(2);
  });

  it('draws the same two connectors with a married brother in the family', async () => {
    const tree = await mount({ branchData: toBranchData(adapted(marriedBrotherFamily())) });
    expect(connectors(tree).length).toBe(2);
  });

  it('draws no connector under a middle card whose linksDown is false', async () => {
    const card = (id, name, linksDown) => ({
      id, name, birthYear: null, avatar: null, linkedUserId: null, spouse: null, children: [], linksDown,
    });
    const tree = await mount({
      branchData: { branches: [card('a', 'Aa Bb', true), card('b', 'Cc Dd', false), card('c', 'Ee Ff', false)] },
    });
    expect(connectors(tree).length).toBe(1);
  });
});

describe('Me tab: boxes and cards without the old faults (FR-007 to FR-011, FR-022, SC-006)', () => {
  const card = (extra = {}) => ({
    id: 'c', name: 'Karim Haddad', birthYear: 1968, avatar: null, linkedUserId: null,
    spouse: null, children: [], linksDown: false, ...extra,
  });
  const kid = (id, name, avatar = null) => ({ id, name, avatar, linkedUserId: null });
  const wife = (gender) => ({ id: 'w', name: 'Lina Haddad', avatar: null, linkedUserId: null, gender });

  it('reads "Children · N" over the children and "Childrens" nowhere', async () => {
    const tree = await mount({ branchData: { branches: [card({ children: [kid('k', 'Omar Haddad')] })] } });
    expect(saysSomething(tree, 'Children · 1')).toBe(true);
    expect(saysSomething(tree, 'Childrens', true)).toBe(false);
  });

  it('shows no "Children" heading in a box with a spouse and no child', async () => {
    const tree = await mount({ branchData: { branches: [card({ spouse: wife('female') })] } });
    expect(boxLines(tree)).toHaveLength(1);
    expect(saysSomething(tree, 'Children')).toBe(false);
  });

  it('draws no box for a card with no spouse and no children', async () => {
    const tree = await mount({ branchData: { branches: [card()] } });
    expect(boxLines(tree)).toHaveLength(0);
  });

  it.each([[null], [0]])('shows no "Born" line when birthYear is %p', async (birthYear) => {
    const tree = await mount({ branchData: { branches: [card({ birthYear })] } });
    expect(allText(tree).some((t) => t.startsWith('Born'))).toBe(false);
  });

  it('shows "Born 1968" when the birth year is known', async () => {
    const tree = await mount({ branchData: { branches: [card()] } });
    expect(saysSomething(tree, 'Born 1968')).toBe(true);
  });

  it.each([
    ['female', '(wife)'],
    ['male', '(husband)'],
  ])('labels a %s spouse %s on its own line', async (gender, label) => {
    const tree = await mount({ branchData: { branches: [card({ spouse: wife(gender) })] } });
    expect(textByContent(tree, label)).toHaveLength(1);
    expect(textByContent(tree, 'Lina Haddad').length).toBeGreaterThan(0);
  });

  it('labels a spouse with no recorded gender with nothing', async () => {
    const tree = await mount({ branchData: { branches: [card({ spouse: wife(null) })] } });
    // The spouse's row is really there, so the missing label is not a missing row.
    expect(textByContent(tree, 'Lina Haddad').length).toBeGreaterThan(0);
    expect(saysSomething(tree, '(', true)).toBe(false);
  });

  it('shows a drawn face, never initials, for a person with no avatar (078 FR-001, R4)', async () => {
    const tree = await mount({
      branchData: { branches: [card({ name: 'Adila Zuhdi Murar', spouse: wife('female'), children: [kid('k', 'Omar Haddad')] })] },
    });
    expect(textByContent(tree, 'AM')).toHaveLength(0);
    expect(textByContent(tree, 'LH')).toHaveLength(0);
    expect(textByContent(tree, 'OH')).toHaveLength(0);
    // Each face is an Image: three on the closed-row face stack, three in the open rows, one header.
    const faces = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'family-face');
    expect(faces).toHaveLength(6);
    expect(tree.root.findAllByType(Image)).toHaveLength(7);
  });

  it('draws no decorative "+" on cards or box rows (039 T048 removed them; Invite family is the way in)', async () => {
    const tree = await mount({
      branchData: { branches: [card({ spouse: wife('female'), children: [kid('k', 'Omar Haddad')] })] },
    });
    expect(textByContent(tree, 'person-add')).toHaveLength(0);
  });
});

describe('Me tab: the example family end to end (MVP checkpoint)', () => {
  it('shows the father box with the mother, the children and no owner, and no "Born 0"', async () => {
    const tree = await mount({ branchData: toBranchData(adapted(exampleFamily())) });
    await openAll(tree);

    // Owner has no box, the father has one, the grandfather has none.
    expect(boxLines(tree)).toHaveLength(1);
    expect(textByContent(tree, 'Lina Haddad').length).toBeGreaterThan(0);
    expect(textByContent(tree, '(wife)')).toHaveLength(1);
    expect(textByContent(tree, 'Children · 2')).toHaveLength(1);
    expect(textByContent(tree, 'Omar Haddad').length).toBeGreaterThan(0);
    expect(textByContent(tree, 'Dana Haddad').length).toBeGreaterThan(0);
    // The owner is a household of their own, never a row in the father's box.
    expect(textByContent(tree, 'Sami Haddad')).toHaveLength(1);
    expect(boxLines(tree)[0].findAll((n) => n.type === Text && textOf(n) === 'Sami Haddad')).toHaveLength(0);
    expect(allText(tree).some((t) => t.startsWith('Born 0'))).toBe(false);
  });
});

describe('Me tab: what each tap opens (FR-013 to FR-015, FR-021, SC-003)', () => {
  /** Presses the nearest pressable ancestor of the Text whose content satisfies `match`. */
  const pressText = (tree, match) => {
    const text = tree.root.findAll((n) => n.type === Text && match(textOf(n)))[0];
    let node = text;
    while (node && !(typeof node.props.onPress === 'function')) node = node.parent;
    expect(node).toBeTruthy();
    act(() => { node.props.onPress(); });
  };
  const family = () => adapted(exampleFamily());

  it('opens only the owner journal from the owner lone card', async () => {
    const tree = await mount({ branchData: toBranchData(family()) });
    pressText(tree, (t) => t === 'Sami Haddad');
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    const [screen, params] = navigation.navigate.mock.calls[0];
    expect(screen).toBe('PersonJournal');
    expect(params.isGroup).toBe(false);
    expect(params.userId).toBe('u-owner');
  });

  it('opens the household summary from the father card, as today', async () => {
    const tree = await mount({ branchData: toBranchData(family()) });
    await openAll(tree);
    pressText(tree, (t) => t === 'Karim Haddad');
    expect(navigation.navigate).toHaveBeenCalledWith('FamilySummary', expect.objectContaining({ memberId: 'father' }));
  });

  it('opens one person journal from a name in the box', async () => {
    const data = toBranchData(family());
    const tree = await mount({ branchData: data });
    const brother = data.branches.find((b) => b.id === 'father').children.find((c) => c.id === 'brother');
    await openAll(tree);
    pressText(tree, (t) => t === 'Omar Haddad');
    expect(navigation.navigate).toHaveBeenCalledWith('PersonJournal', personRouteParams(brother));
  });

  it('still opens FamilySummary from a lone owner row on the List tab (FR-021)', async () => {
    const tree = await mount({ branchData: toBranchData(family()), listData: toListData(family()) });
    pressText(tree, (t) => t === 'List');
    navigation.navigate.mockClear();
    pressText(tree, (t) => t === 'Sami Haddad');
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    expect(navigation.navigate.mock.calls[0][0]).toBe('FamilySummary');
  });
});

describe('Me tab: short names (FR-012, SC-006)', () => {
  const card = (name, extra = {}) => ({
    id: 'c', name, birthYear: null, avatar: null, linkedUserId: null,
    spouse: null, children: [], linksDown: false, ...extra,
  });

  // 078: the head is a row like the others now, so the short name sits on one line (and wraps).
  it('shows "Adila Z. Murar" on a head row', async () => {
    const tree = await mount({ branchData: { branches: [card('Adila Zuhdi Murar')] } });
    expect(textByContent(tree, 'Adila Z. Murar')).toHaveLength(1);
    expect(allText(tree).some((t) => t.includes('Zuhdi'))).toBe(false);
  });

  it('shows "Mahmoud A. Awad" for a four-part name', async () => {
    const tree = await mount({ branchData: { branches: [card('Mahmoud Abdelrahman Naser Awad')] } });
    expect(textByContent(tree, 'Mahmoud A. Awad')).toHaveLength(1);
  });

  it('shows one line and no empty second line for a one-part name', async () => {
    const tree = await mount({ branchData: { branches: [card('Reem')] } });
    expect(textByContent(tree, 'Reem')).toHaveLength(1);
    expect(textByContent(tree, '')).toHaveLength(0);
  });

  it('shows a box row on one line, with the role on its own line', async () => {
    const spouse = { id: 'w', name: 'Lina Yousef Barakat', avatar: null, linkedUserId: null, gender: 'female' };
    const tree = await mount({ branchData: { branches: [card('Karim Haddad', { spouse })] } });
    expect(textByContent(tree, 'Lina Y. Barakat')).toHaveLength(1);
    expect(textByContent(tree, '(wife)')).toHaveLength(1);
    expect(textByContent(tree, 'Lina Yousef Barakat')).toHaveLength(0);
  });

  it('gives each card and row the full recorded name, plus the role or birth year, as its accessibilityLabel', async () => {
    const spouse = { id: 'w', name: 'Lina Yousef Barakat', avatar: null, linkedUserId: null, gender: 'female' };
    const child = { id: 'k', name: 'Omar Faris Haddad', avatar: null, linkedUserId: null };
    const tree = await mount({
      branchData: { branches: [card('Adila Zuhdi Murar', { birthYear: 1968, spouse, children: [child] })] },
    });
    expect(byLabel(tree, 'Adila Zuhdi Murar, born 1968').length).toBeGreaterThan(0);
    expect(byLabel(tree, 'Lina Yousef Barakat, wife').length).toBeGreaterThan(0);
    expect(byLabel(tree, 'Omar Faris Haddad').length).toBeGreaterThan(0);
  });

  it('keeps the full name on the List tab', async () => {
    const listData = { families: [{ id: 'f', name: 'Adila Zuhdi Murar', avatar: null, spouse: null, children: [] }] };
    const tree = await mount({ branchData: { branches: [] }, listData });
    let node = tree.root.findAll((n) => n.type === Text && textOf(n) === 'List')[0];
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    act(() => { node.props.onPress(); });
    expect(saysSomething(tree, 'Adila Zuhdi Murar', true)).toBe(true);
  });
});

describe('Me tab: never blank (FR-001, FR-017 to FR-020, SC-007, contract C5)', () => {
  const pressByText = (tree, content) => {
    let node = tree.root.findAll((n) => n.type === Text && textOf(n) === content)[0];
    expect(node).toBeTruthy();
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    expect(node).toBeTruthy();
    act(() => { node.props.onPress(); });
  };
  const lone = (extra = {}) => ({
    id: 'u-owner', name: 'Sami Haddad', birthYear: null, avatar: null, linkedUserId: 'u-owner',
    isMe: true, spouse: null, children: [], linksDown: false, ...extra,
  });

  it('says "Loading your family…" while loading with no data', async () => {
    const tree = await mount({ branchData: null, isLoading: true });
    expect(saysSomething(tree, 'Loading your family…')).toBe(true);
    expect(byLabel(tree, 'Sami Haddad')).toHaveLength(0);
    expect(saysSomething(tree, 'No family recorded yet.')).toBe(false);
  });

  it('says "Couldn\'t load your family" with "Try again", which calls refresh once', async () => {
    const refresh = jest.fn();
    const tree = await mount({ branchData: null, isLoading: false, error: 'x', refresh });
    expect(saysSomething(tree, "Couldn't load your family")).toBe(true);
    pressByText(tree, 'Try again');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shows the failure and the button again when the retry fails too', async () => {
    const refresh = jest.fn();
    const tree = await mount({ branchData: null, isLoading: false, error: 'x', refresh });
    pressByText(tree, 'Try again');
    useFamilyTree.mockReturnValue({
      branchData: null, listData: null, peopleData: null, isLoading: false, isLive: true, error: 'x', refresh,
    });
    await act(async () => { tree.update(<FamilyScreen navigation={navigation} />); });
    expect(saysSomething(tree, "Couldn't load your family")).toBe(true);
    expect(textByContent(tree, 'Try again')).toHaveLength(1);
  });

  it('keeps the cards, with no failure text, when a refresh fails after data was shown', async () => {
    const tree = await mount({ branchData: { branches: [household] }, error: 'x' });
    expect(saysSomething(tree, 'Karim Haddad')).toBe(true);
    expect(saysSomething(tree, "Couldn't load your family")).toBe(false);
    expect(saysSomething(tree, 'Try again')).toBe(false);
  });

  it.each([
    ['empty branches', { branchData: { branches: [] } }],
    ['no data, no error, not loading', { branchData: null, isLoading: false, error: null }],
  ])('shows the owner from the account and "No family recorded yet." (%s)', async (_n, hook) => {
    const tree = await mount(hook);
    expect(saysSomething(tree, 'Sami Haddad')).toBe(true);
    expect(textByContent(tree, 'SH')).toHaveLength(0); // 078: a drawn face, never initials
    expect(byLabel(tree, 'Sami Haddad').length).toBeGreaterThan(0);
    expect(saysSomething(tree, 'No family recorded yet.')).toBe(true);
    const all = allText(tree);
    expect(all.indexOf('Sami Haddad')).toBeLessThan(all.indexOf('No family recorded yet.'));
  });

  it('shows the owner card alone with "No family recorded yet."', async () => {
    const tree = await mount({ branchData: { branches: [lone()] } });
    expect(saysSomething(tree, 'Sami Haddad')).toBe(true);
    expect(saysSomething(tree, 'No family recorded yet.')).toBe(true);
  });

  it('shows no "No family recorded yet." when there is family', async () => {
    const tree = await mount({ branchData: { branches: [household] } });
    expect(saysSomething(tree, 'No family recorded yet.')).toBe(false);
  });

  it('opens the owner journal when the stand-in card is pressed', async () => {
    const tree = await mount({ branchData: { branches: [] } });
    pressByText(tree, 'Sami Haddad');
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    const [screen, params] = navigation.navigate.mock.calls[0];
    expect(screen).toBe('PersonJournal');
    expect(params.userId).toBe('u-owner');
  });
});
