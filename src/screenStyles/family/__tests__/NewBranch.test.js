// 088 T014: the New Branch tab. One card per household ("N people" below when open, a pill when
// closed), today's opening rules and accessible name, the rows' second lines, stars and dots, the
// children's lines (FR-025), the household dots and rail (FR-026), "No family recorded yet.", and
// taps that open the same books with the same params as Classic (FR-022). White and Dark.
jest.setTimeout(30000);

let mockLook = 'white';
const mockCover = '#0066ad';
let mockNav;
let mockListeners;

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialIcons: () => null, FontAwesome: () => null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useFocusEffect: () => {} }));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));
jest.mock('../../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import NewBranch from '../NewBranch';
import NewFamilyView from '../NewFamilyView';
import FamilyScreen from '../../../screens/FamilyScreen';
import StarButton from '../../../components/StarButton';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts } from '../../../services/FamilyService';
import { findFamilyLink } from '../../../services/RequestsService';
import { FamilyViewProvider } from '../../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const kid = (id, name, extra = {}) => ({ id, name, avatar: null, linkedUserId: null, ...extra });
const ME = {
  id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
  spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
  children: [kid('c1', 'Zain Naser', { linkedUserId: 'u-zain' }), kid('c2', 'Layla Naser')],
  linksDown: true,
};
const PARENTS = {
  id: 'dad', name: 'Mahmoud Ali Awad', birthYear: 1960, avatar: null, linkedUserId: 'u-dad',
  spouse: { id: 'mum', name: 'Mona Awad', gender: 'male', avatar: null, linkedUserId: null },
  children: [kid('sis', 'Rana Awad', { with: 'Karim', addedByHand: true, birthYear: 1990, deathYear: 2020 })],
  linksDown: false,
};
const OTHERS = {
  id: 'gp', name: 'Ibrahim Nasser', avatar: null, linkedUserId: null,
  spouse: { id: 'gm', name: 'Huda Nasser', avatar: null, linkedUserId: null },
  children: [],
  linksDown: false,
};

const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const hosts = (root, id) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const styleOf = (node) => StyleSheet.flatten(node.props.style);
const toggles = (root) => root.findAll((n) => n.props.testID === 'new-household-toggle' && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string');
const rowsOf = (root) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'new-person-row');
const rowNamed = (root, name) => rowsOf(root).find((r) => hosts(r, 'new-person-name').some((t) => textOf(t) === name));
const pressOf = (row) => row.findAll((n) => n.props.testID === 'new-person-press' && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string')[0];
const dotsOf = (row) => row.findAll((n) => n.props.testID === 'new-person-dots' && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string')[0];
const linesTextOf = (row) => hosts(row, 'new-person-lines').map(textOf)[0];

describe.each(['white', 'dark'])('New Branch (%s)', (look) => {
  const colours = () => screenStyleColours(look, mockCover);
  let tree;
  let starred;
  let model;

  const fakeStarFor = jest.fn((userId, name, style, glyphStyle) => (userId
    ? <StarButton starred={starred.has(userId)} name={name} style={style} glyphStyle={glyphStyle} onPress={() => {}} /> : null));

  const makeModel = (over = {}) => ({
    tree: { branchData: { branches: [ME, PARENTS] }, standInOwner: null, birthYears: new Map(), ...over.tree },
    people: {
      selectedId: null, starFor: fakeStarFor, onChainCardPress: jest.fn(), onMemberPress: jest.fn(), ...over.people,
    },
    menu: { open: jest.fn(), ...over.menu },
    everyone: { everyoneReload: 0, ...over.everyone },
  });

  const draw = async (m) => {
    model = m;
    await act(async () => { tree = renderer.create(<NewBranch model={m} />); });
    return tree.root;
  };
  const redraw = async (m) => {
    model = m;
    await act(async () => { tree.update(<NewBranch model={m} />); });
  };

  beforeEach(() => {
    mockLook = look;
    starred = new Set(['u-sarah']);
    fakeStarFor.mockClear();
  });
  afterEach(() => { act(() => tree?.unmount()); tree = null; });

  describe('household cards', () => {
    it('one card per household, headed "X\'s Family"; open shows "N people" below, closed a pill', async () => {
      const root = await draw(makeModel());
      expect(hosts(root, 'new-household')).toHaveLength(2);
      expect(hosts(root, 'new-household-name').map(textOf)).toEqual(["Hamid's Family", "Mahmoud's Family"]);
      const [first, second] = hosts(root, 'new-household');
      // Open: "4 people" below the name, an up chevron, no pill, the strong edge.
      expect(hosts(first, 'new-household-count').map(textOf)).toEqual(['4 people']);
      expect(hosts(first, 'frame-pill')).toHaveLength(0);
      expect(hosts(first, 'icon-chevron-up')).toHaveLength(1);
      expect(styleOf(hosts(first, 'frame-card')[0]).borderColor).toBe(colours().panel.strongEdge);
      // Closed: an "N people" pill and a down chevron, nothing of the body.
      expect(hosts(second, 'new-household-count')).toHaveLength(0);
      expect(hosts(second, 'frame-pill-label').map(textOf)).toEqual(['3 people']);
      expect(hosts(second, 'icon-chevron-down')).toHaveLength(1);
      expect(rowsOf(second)).toHaveLength(0);
      expect(styleOf(hosts(second, 'frame-card')[0]).borderColor).toBe(colours().panel.line);
    });

    it('"1 person" for one; no faces and no colour per household', async () => {
      const lone = { ...ME, spouse: null, children: [], linksDown: false };
      const root = await draw(makeModel({ tree: { branchData: { branches: [lone, OTHERS] } } }));
      expect(hosts(root, 'new-household-count').map(textOf)).toEqual(['1 person']);
      const [a, b] = hosts(root, 'frame-card').map(styleOf);
      // Only the open card's edge differs; both are the frame's own colours.
      expect([a.borderColor, b.borderColor]).toEqual([colours().panel.strongEdge, colours().panel.line]);
      expect(hosts(root, 'family-face')).toHaveLength(0);
    });

    it('the accessible name is "X\'s Family, N people" with the expanded state', async () => {
      const root = await draw(makeModel());
      expect(toggles(root).map((t) => [t.props.accessibilityLabel, t.props.accessibilityState.expanded])).toEqual([
        ["Hamid's Family, 4 people", true], ["Mahmoud's Family, 3 people", false],
      ]);
    });

    it('the first starts open; the selected person\'s too; a toggle opens or closes and selects nobody', async () => {
      const root = await draw(makeModel({ people: { selectedId: 'sis' } }));
      expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual([true, true]);
      await act(async () => { toggles(root)[0].props.onPress(); });
      expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual([false, true]);
      expect(model.people.onChainCardPress).not.toHaveBeenCalled();
      expect(model.people.onMemberPress).not.toHaveBeenCalled();
    });

    it('resets to the starting rule on return (a new visit)', async () => {
      const root = await draw(makeModel());
      await act(async () => { toggles(root)[0].props.onPress(); });
      await act(async () => { toggles(root)[1].props.onPress(); });
      expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual([false, true]);
      await redraw(makeModel({ everyone: { everyoneReload: 1 } }));
      expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual([true, false]);
    });

    it('a stand-in owner when the tree has nobody, and "No family recorded yet." when alone', async () => {
      const stand = { id: 'u-me', name: 'Hamid Naser', avatar: null, birthYear: null, linkedUserId: 'u-me', isMe: true, spouse: null, children: [], linksDown: false };
      const root = await draw(makeModel({ tree: { branchData: { branches: [] }, standInOwner: stand } }));
      expect(hosts(root, 'new-household-name').map(textOf)).toEqual(["Hamid's Family"]);
      expect(texts(root)).toContain('No family recorded yet.');
    });

    it('no "No family recorded yet." with a family, or with people placed by a word', async () => {
      let root = await draw(makeModel());
      expect(texts(root)).not.toContain('No family recorded yet.');
      act(() => tree.unmount());
      const lone = { ...ME, spouse: null, children: [], linksDown: false };
      root = await draw(makeModel({ tree: { branchData: { branches: [lone], byWord: [{ id: 'x', name: 'X' }] } } }));
      expect(texts(root)).not.toContain('No family recorded yet.');
    });
  });

  describe('the open card', () => {
    it('head, spouse, "Children · N" and the children, each part below a 1px line rule', async () => {
      const root = await draw(makeModel());
      const [first] = hosts(root, 'new-household');
      expect(hosts(first, 'new-person-name').map(textOf)).toEqual(['Hamid Naser', 'Sarah Naser', 'Zain Naser', 'Layla Naser']);
      expect(hosts(first, 'new-branch-children-label').map(textOf)).toEqual(['Children · 2']);
      const rules = hosts(first, 'new-branch-rule');
      expect(rules).toHaveLength(3); // under the header, under the head, under the spouse
      rules.forEach((r) => {
        expect(styleOf(r)).toMatchObject({ height: 1, marginVertical: 6, backgroundColor: colours().panel.line });
      });
      // Children are smaller circles.
      const circles = hosts(first, 'initials-circle').map((c) => styleOf(c).width);
      expect(circles).toEqual([32, 32, 26, 26]);
    });

    it('every second-line form: years, "(wife) · Born Y", "(husband)", "with X", "Added by hand, no account"', async () => {
      const years = new Map([['sp', 1996], ['c1', 2021]]);
      const root = await draw(makeModel({ tree: { birthYears: years }, people: { selectedId: 'sis' } }));
      expect(linesTextOf(rowNamed(root, 'Hamid Naser'))).toBe('Born 1994');
      expect(linesTextOf(rowNamed(root, 'Sarah Naser'))).toBe('(wife) · Born 1996');
      expect(linesTextOf(rowNamed(root, 'Zain Naser'))).toBe('Born 2021');
      expect(linesTextOf(rowNamed(root, 'Layla Naser'))).toBeUndefined();
      expect(linesTextOf(rowNamed(root, 'Mahmoud A. Awad'))).toBe('Born 1960');
      expect(linesTextOf(rowNamed(root, 'Mona Awad'))).toBe('(husband)');
      expect(linesTextOf(rowNamed(root, 'Rana Awad'))).toBe('Born 1990, died 2020 · with Karim · Added by hand, no account');
    });

    it('a spouse with no gender has no word; a missing part leaves no stray "·"', async () => {
      const root = await draw(makeModel({ tree: { branchData: { branches: [OTHERS] } } }));
      expect(linesTextOf(rowNamed(root, 'Ibrahim Nasser'))).toBeUndefined();
      expect(linesTextOf(rowNamed(root, 'Huda Nasser'))).toBeUndefined();
      expect(hosts(root, 'new-branch-children-label')).toHaveLength(0);
    });

    it('a star (today\'s words, 17px text colour) on every row but your own, under today\'s conditions', async () => {
      const root = await draw(makeModel());
      // starFor is never asked about you; it decides for everyone else (no account: no star).
      expect(fakeStarFor.mock.calls.map((c) => c[0])).not.toContain('u-me');
      expect(hosts(rowNamed(root, 'Hamid Naser'), 'star-button')).toHaveLength(0);
      const stars = hosts(root, 'star-button');
      expect(stars.map((s) => s.props.accessibilityLabel)).toEqual(['Remove Sarah Naser from Favorites', 'Add Zain Naser to Favorites']);
      expect(hosts(rowNamed(root, 'Sarah Naser'), 'star-button')).toHaveLength(1);
      expect(hosts(rowNamed(root, 'Zain Naser'), 'star-button')).toHaveLength(1);
      stars.forEach((s) => {
        const glyph = s.findAllByType(Text)[0];
        expect(StyleSheet.flatten(glyph.props.style)).toMatchObject({ fontSize: 17, color: colours().panel.text });
        expect(styleOf(s)).toMatchObject({ minWidth: 44, minHeight: 44 });
      });
      // One stable glyph style for every star.
      const glyphStyles = fakeStarFor.mock.calls.map((c) => c[3]);
      expect(new Set(glyphStyles).size).toBe(1);
      expect(hosts(rowNamed(root, 'Layla Naser'), 'star-button')).toHaveLength(0);
    });

    it('no stars while connections are unknown', async () => {
      const root = await draw(makeModel({ people: { starFor: undefined } }));
      expect(hosts(root, 'star-button')).toHaveLength(0);
    });

    it('three dots on every row but your own; they open the person\'s actions', async () => {
      const root = await draw(makeModel());
      expect(dotsOf(rowNamed(root, 'Hamid Naser'))).toBeUndefined();
      const others = ['Sarah Naser', 'Zain Naser', 'Layla Naser'];
      others.forEach((n) => expect(dotsOf(rowNamed(root, n)).props.accessibilityLabel).toBe(`More options for ${n}`));
      await act(async () => { dotsOf(rowNamed(root, 'Zain Naser')).props.onPress(); });
      expect(model.menu.open).toHaveBeenCalledWith(ME.children[0]);
      expect(model.people.onMemberPress).not.toHaveBeenCalled();
    });

    it('taps: the head uses the card handler, the spouse and children the member handler', async () => {
      const root = await draw(makeModel());
      await act(async () => { pressOf(rowNamed(root, 'Hamid Naser')).props.onPress(); });
      expect(model.people.onChainCardPress).toHaveBeenCalledWith(ME);
      await act(async () => { pressOf(rowNamed(root, 'Sarah Naser')).props.onPress(); });
      expect(model.people.onMemberPress).toHaveBeenLastCalledWith(ME.spouse);
      await act(async () => { pressOf(rowNamed(root, 'Layla Naser')).props.onPress(); });
      expect(model.people.onMemberPress).toHaveBeenLastCalledWith(ME.children[1]);
    });

    it('a selected row shows as selected', async () => {
      const root = await draw(makeModel({ people: { selectedId: 'c1' } }));
      const row = rowNamed(root, 'Zain Naser');
      expect(styleOf(row)).toMatchObject({ backgroundColor: colours().panel.selected, borderColor: colours().panel.strongEdge });
      expect(pressOf(row).props.accessibilityState).toEqual({ selected: true });
      expect(pressOf(rowNamed(root, 'Layla Naser')).props.accessibilityState).toEqual({ selected: false });
    });

    it('shows the short name as today; the star and dots keep the full name', async () => {
      const root = await draw(makeModel({ people: { selectedId: 'dad' } }));
      const row = rowNamed(root, 'Mahmoud A. Awad');
      expect(row).toBeTruthy();
      expect(texts(root)).not.toContain('Mahmoud Ali Awad');
      expect(dotsOf(row).props.accessibilityLabel).toBe('More options for Mahmoud Ali Awad');
      expect(fakeStarFor.mock.calls.find((c) => c[0] === 'u-dad')[1]).toBe('Mahmoud Ali Awad');
      expect(hosts(row, 'star-button')[0].props.accessibilityLabel).toBe('Add Mahmoud Ali Awad to Favorites');
    });
  });

  describe('children lines (FR-025)', () => {
    it.each([1, 2, 6])('%i children: every child has its branch; the last upright stops at the middle', async (n) => {
      const kids = Array.from({ length: n }, (_, i) => kid(`k${i}`, `Kid ${'Long name '.repeat(i)}${i}`));
      const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, children: kids, linksDown: false }] } } }));
      const rows = hosts(root, 'new-branch-child');
      expect(rows).toHaveLength(n);
      const connector = colours().panel.connector;
      rows.forEach((row, i) => {
        const last = i === n - 1;
        expect(styleOf(row)).toMatchObject({ paddingLeft: 24, paddingVertical: 4 });
        // Every child: one branch at half height, 2px, from 14, 18 long (14 + 18 = the circle at 32).
        const branches = hosts(row, 'new-branch-branch');
        expect(branches).toHaveLength(1);
        expect(styleOf(branches[0])).toEqual({
          position: 'absolute', left: 14, top: '50%', marginTop: -1, width: 18, height: 2, backgroundColor: connector,
        });
        // Every child: one upright at 14, 2px, from -1; full height, or the last to the middle plus 2.
        expect(hosts(row, 'new-branch-upright')).toHaveLength(last ? 0 : 1);
        expect(hosts(row, 'new-branch-upright-last')).toHaveLength(last ? 1 : 0);
        const upright = hosts(row, last ? 'new-branch-upright-last' : 'new-branch-upright')[0];
        expect(styleOf(upright)).toEqual(last
          ? { position: 'absolute', left: 14, top: -1, bottom: '50%', marginBottom: -2, width: 2, backgroundColor: connector }
          : { position: 'absolute', left: 14, top: -1, bottom: 0, width: 2, backgroundColor: connector });
        // The child's row sits inside the line piece's row, drawn first, so the line views come
        // after it and are drawn above it (a selected row's fill never hides the branch).
        expect(rowsOf(row)).toHaveLength(1);
        const order = row.children.map((c) => (typeof c === 'string' ? c : c.props.testID));
        expect(order[0]).toBeUndefined(); // the NewPersonRow element (a composite, no testID prop)
        expect(order.slice(1)).toEqual([last ? 'new-branch-upright-last' : 'new-branch-upright', 'new-branch-branch']);
      });
      // No borders are used for any line.
      rows.forEach((row) => expect(styleOf(row).borderLeftWidth).toBeUndefined());
    });
  });

  it('no line, dot or rail view takes a touch', async () => {
    const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, linksDown: true }, PARENTS] } }, people: { selectedId: 'dad' } }));
    const ids = ['new-branch-upright', 'new-branch-upright-last', 'new-branch-branch', 'new-branch-dot', 'new-branch-rail-above', 'new-branch-rail-below'];
    const views = ids.flatMap((id) => hosts(root, id));
    expect(views.length).toBeGreaterThanOrEqual(7);
    views.forEach((v) => expect(v.props.pointerEvents).toBe('none'));
  });

  describe('household dots and rail (FR-026)', () => {
    it('a 10px dot at each household; a rail only where `linksDown`', async () => {
      const a = { ...ME, linksDown: true };
      const b = { ...PARENTS, linksDown: false };
      const c = { ...OTHERS, linksDown: false };
      const root = await draw(makeModel({ tree: { branchData: { branches: [a, b, c] } } }));
      const households = hosts(root, 'new-household');
      const connector = colours().panel.connector;
      households.forEach((h) => {
        const [dot] = hosts(h, 'new-branch-dot');
        expect(styleOf(dot)).toMatchObject({ width: 10, height: 10, borderRadius: 5, backgroundColor: connector });
      });
      const pieces = households.map((h) => [hosts(h, 'new-branch-rail-above').length, hosts(h, 'new-branch-rail-below').length]);
      expect(pieces).toEqual([[0, 1], [1, 0], [0, 0]]);
      const below = styleOf(hosts(households[0], 'new-branch-rail-below')[0]);
      const above = styleOf(hosts(households[1], 'new-branch-rail-above')[0]);
      // Solid 2px, the same left, meeting at the dot's centre; below runs to the row's bottom, which
      // includes the gap between cards, and above starts at the next row's top: unbroken.
      expect(below).toMatchObject({ width: 2, backgroundColor: connector });
      expect(above).toMatchObject({ width: 2, top: 0, backgroundColor: connector });
      expect(above.left).toBe(below.left);
      const dot = styleOf(hosts(households[0], 'new-branch-dot')[0]);
      expect(below.top).toBe(dot.top + 5);
      expect(above.height).toBe(dot.top + 5);
      expect(below.left + 1).toBe(dot.left + 5);
      expect(styleOf(households[0]).paddingBottom).toBe(5);
      expect(styleOf(households[2]).paddingBottom).toBeUndefined();
      // The gutter stretches to the card, not into the row's 5px padding: the rail below reaches
      // past the gutter by exactly that gap, to the row's outer edge, where the next rail starts.
      expect(below.bottom).toBe(-styleOf(households[0]).paddingBottom);
    });

    it('a rail below the last household stops at its own edge (no gap follows)', async () => {
      const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...PARENTS, linksDown: false }, { ...ME, linksDown: true }] } } }));
      const last = hosts(root, 'new-household')[1];
      expect(styleOf(hosts(last, 'new-branch-rail-below')[0]).bottom).toBe(0);
    });

    it('a chain with a missing link has no line across the gap', async () => {
      const root = await draw(makeModel({
        tree: { branchData: { branches: [{ ...ME, linksDown: false }, { ...PARENTS, linksDown: true }, OTHERS] } },
      }));
      const pieces = hosts(root, 'new-household').map((h) => [hosts(h, 'new-branch-rail-above').length, hosts(h, 'new-branch-rail-below').length]);
      expect(pieces).toEqual([[0, 0], [0, 1], [1, 0]]);
    });

    it('a single household has a dot only', async () => {
      const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, linksDown: false }] } } }));
      expect(hosts(root, 'new-branch-dot')).toHaveLength(1);
      expect(hosts(root, 'new-branch-rail-above')).toHaveLength(0);
      expect(hosts(root, 'new-branch-rail-below')).toHaveLength(0);
    });
  });

  it('every Text is in the frame text colour', async () => {
    const root = await draw(makeModel({ people: { selectedId: 'sis' } }));
    const colors = root.findAllByType(Text).map((t) => StyleSheet.flatten(t.props.style).color);
    expect(colors.length).toBeGreaterThan(10);
    expect(new Set(colors)).toEqual(new Set([colours().panel.text]));
  });
});

// The real screen, Classic beside New: the same taps send the same books and params (FR-022),
// and a household is named the same way.
describe.each(['white', 'dark'])('New Branch in the screen (%s)', (look) => {
  let tree;
  const treeState = () => ({
    branchData: { branches: [ME, PARENTS] }, listData: { families: [] }, peopleData: { people: [] }, unplacedData: [],
    truncated: false, isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(),
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockListeners = {};
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn((name, fn) => { mockListeners[name] = fn; return () => {}; }),
      getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState());
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue([]);
    getMemoryCounts.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { act(() => tree?.unmount()); tree = null; jest.restoreAllMocks(); });

  const mount = async (newLook) => {
    await act(async () => {
      tree = renderer.create(
        <FamilyViewProvider initialView="me">
          <FamilyScreen navigation={mockNav} route={{ name: 'FamilyHome', key: 'k-home' }} newLook={newLook} />
        </FamilyViewProvider>,
      );
    });
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    return tree.root;
  };
  // A Classic pressable renders a child with the same onPress; keep the outermost one only.
  const outermost = (root, match) => root.findAll((n) => typeof n.props.onPress === 'function' && match(n.props)
    && !(n.parent && n.parent.props?.onPress === n.props.onPress));
  const classicRow = (root, name) => outermost(root, (p) => typeof p.accessibilityLabel === 'string'
    && (p.accessibilityLabel === name || p.accessibilityLabel.startsWith(`${name}, `)))[0];

  // Opens the second household too, then taps each person; returns the navigations in order.
  async function tapsIn(newLook) {
    const root = await mount(newLook);
    const toggle = newLook
      ? toggles(root)[1]
      : outermost(root, (p) => p.testID === 'household-toggle')[1];
    await act(async () => { toggle.props.onPress(); });
    const names = ['Hamid Naser', 'Sarah Naser', 'Zain Naser', 'Layla Naser', 'Mahmoud Ali Awad', 'Mona Awad', 'Rana Awad'];
    for (const name of names) {
      const shown = name === 'Mahmoud Ali Awad' ? 'Mahmoud A. Awad' : name;
      const target = newLook ? pressOf(rowNamed(root, shown)) : classicRow(root, name);
      if (!target) throw new Error(`no row for ${name}`);
      await act(async () => { target.props.onPress(); });
    }
    const calls = mockNav.navigate.mock.calls.map((c) => c);
    act(() => tree.unmount());
    tree = null;
    return calls;
  }

  it('every tap opens the same book with the same params as Classic', async () => {
    const classic = await tapsIn(undefined);
    mockNav.navigate.mockClear();
    const fresh = await tapsIn(NewFamilyView);
    expect(classic).toHaveLength(7);
    expect(fresh).toEqual(classic);
  });

  it('a household is named as in Classic', async () => {
    let root = await mount(undefined);
    const classic = root.findAll((n) => n.props.testID === 'household-toggle' && typeof n.type === 'string').map((n) => n.props.accessibilityLabel);
    act(() => tree.unmount());
    root = await mount(NewFamilyView);
    const fresh = hosts(root, 'new-household-toggle').map((n) => n.props.accessibilityLabel);
    expect(fresh).toEqual(classic);
  });

  it('the opening state resets when Family shows again', async () => {
    const root = await mount(NewFamilyView);
    await act(async () => { toggles(root)[0].props.onPress(); });
    expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual([false, false]);
    await act(async () => { mockListeners.blur(); mockListeners.focus(); });
    expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual([true, false]);
  });

  it('the dots open the screen\'s person menu (its existing handler)', async () => {
    const root = await mount(NewFamilyView);
    await act(async () => { dotsOf(rowNamed(root, 'Sarah Naser')).props.onPress(); });
    expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-sarah');
  });
});
