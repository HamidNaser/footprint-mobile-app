// 111 T006: the drawing cases are rewritten to design A (see each case's note); the behaviour cases
// are unchanged.
// 088 T014: the New Branch tab. One card per household ("N people" below when open, a pill when
// closed), today's opening rules and accessible name, the rows' second lines, stars and dots, the
// children's lines (FR-025), the household dots and rail (FR-026), "No family recorded yet.", and
// taps that open the same books with the same params as Classic (FR-022). White and Dark.
jest.setTimeout(30000);

let mockLook = 'white';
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
import { Platform, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import NewBranch, { BRANCH_FRAME, useBranchSizes } from '../NewBranch';
import { NewBranchEmpty } from '../NewBranch';
import { NewPersonRow } from '../../../components/newLook/NewPersonRow';
import { branchConnector } from '../../../theme/branchColours';
import NewFamilyView from '../NewFamilyView';
import FamilyScreen from '../../../screens/FamilyScreen';
import StarButton from '../../../components/StarButton';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts } from '../../../services/FamilyService';
import { findFamilyLink } from '../../../services/RequestsService';
import { displayName } from '../../../components/family/households';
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
const layoutEvent = (layout) => ({ nativeEvent: { layout: { x: 0, width: 300, ...layout } } });
const fire = (nodes, layout) => nodes.forEach((n) => { if (typeof n.props.onLayout === 'function') n.props.onLayout(layoutEvent(layout)); });
const withId = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.props.onLayout === 'function');
// 111 T006: the measured layout the tree reads (react-test-renderer lays nothing out): household rows
// 200 apart, each header at 1 (under the card's border) and 60 high; children 64 apart, each row 56 high.
// 111 N3: the tree now adds up the rows' heights and gaps, so each row's height is the step less its
// own gap (A's 8 between cards, B's none): the fake layout stays consistent in both designs.
const ROW_STEP = 200;
const rowHeight = (h) => ROW_STEP - (styleOf(h).marginBottom ?? 0);
const HEADER = { y: 1, height: 60 };
const CHILD_STEP = 64;
const CHILD_ROW = 56;
const measure = async (root) => {
  await act(async () => {
    hosts(root, 'new-household').forEach((h, i) => {
      fire([h], { y: i * ROW_STEP, height: rowHeight(h) });
      fire(withId(h, 'new-household-toggle'), HEADER);
      hosts(h, 'new-branch-children').forEach((list) => {
        hosts(list, 'new-branch-child-item').forEach((item, j) => {
          fire([item], { y: j * CHILD_STEP, height: CHILD_STEP });
          fire(hosts(item, 'new-branch-child'), { y: 0, height: CHILD_ROW });
        });
      });
    });
  });
};
const hiddenFromA11y = (node) => {
  for (let n = node; n; n = n.parent) {
    if (n.props?.accessibilityElementsHidden === true && n.props?.importantForAccessibility === 'no-hide-descendants') return true;
  }
  return false;
};

describe.each(['white', 'dark'])('New Branch (%s)', (look) => {
  const colours = () => screenStyleColours(look);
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
    // 111 T006: rewritten from "one card per household, headed "X's Family"; open shows "N people"
    // below, closed a pill" (pill when closed, strong edge when open): "N people" is under the name
    // open or closed, never a pill, and both use the same neutral card.
    it('one card per household, headed "X\'s Family", "N people" under the name open or closed, never a pill', async () => {
      const root = await draw(makeModel());
      expect(hosts(root, 'new-household')).toHaveLength(2);
      expect(hosts(root, 'new-household-name').map(textOf)).toEqual(["Hamid's Family", "Mahmoud's Family"]);
      const [first, second] = hosts(root, 'new-household');
      // Open: "4 people" under the name, an up chevron.
      expect(hosts(first, 'new-household-count').map(textOf)).toEqual(['4 people']);
      expect(hosts(first, 'icon-chevron-up')).toHaveLength(1);
      // Closed: "3 people" the same way, a down chevron, nothing of the body.
      expect(hosts(second, 'new-household-count').map(textOf)).toEqual(['3 people']);
      expect(hosts(second, 'icon-chevron-down')).toHaveLength(1);
      expect(rowsOf(second)).toHaveLength(0);
      expect(hosts(root, 'frame-pill')).toHaveLength(0);
      // Both the same neutral frame: no accent ring when open (FR-016).
      const frames = hosts(root, 'new-household-frame').map(styleOf);
      expect(frames.map((f) => f.borderColor)).toEqual([colours().panel.line, colours().panel.line]);
    });

    // 111 T006: rewritten from the same name (the open card's edge differed): both cards are alike.
    it('"1 person" for one; no faces and no colour per household', async () => {
      const lone = { ...ME, spouse: null, children: [], linksDown: false };
      const root = await draw(makeModel({ tree: { branchData: { branches: [lone, OTHERS] } } }));
      expect(hosts(root, 'new-household-count').map(textOf)).toEqual(['1 person', '2 people']);
      const [a, b] = hosts(root, 'new-household-frame').map(styleOf);
      expect(a).toEqual(b);
      expect(a.backgroundColor).toBe(colours().panel.solid);
      expect(hosts(root, 'family-face')).toHaveLength(0);
    });

    // 111 T006 (FR-006, FR-017, FR-016): the household header and design A's card.
    it('design A: one surface card per household, radius 12, 1pt neutral border, no shadow, 8 between cards', async () => {
      const root = await draw(makeModel({ tree: { branchData: { branches: [ME, PARENTS, OTHERS] } } }));
      const frames = hosts(root, 'new-household-frame');
      expect(frames).toHaveLength(3);
      frames.forEach((f) => {
        const st = styleOf(f);
        expect(st).toMatchObject({ borderRadius: 12, borderWidth: 1, borderColor: colours().panel.line, backgroundColor: colours().panel.solid });
        ['shadowOpacity', 'shadowColor', 'elevation'].forEach((k) => expect(st[k]).toBeUndefined());
        // Header and body share this one surface: no inner card or panel.
        expect(hosts(f, 'frame-card')).toHaveLength(0);
        expect(f.findAll((n) => typeof n.type === 'string' && n !== f && styleOf(n)?.backgroundColor === colours().panel.solid)).toHaveLength(0);
      });
      const rows = hosts(root, 'new-household').map(styleOf);
      expect(rows.map((r) => r.marginBottom)).toEqual([8, 8, undefined]);
      expect(BRANCH_FRAME).toEqual({ gutter: 16, cardGap: 8, inset: 12, radius: 12, border: 1 });
    });

    it('the header: min 56, padding 12 / 8, name 17/22 semibold, "N people" 12/16 secondary, chevron 20 in a 44/48 target at the end', async () => {
      const root = await draw(makeModel());
      const target = Platform.OS === 'android' ? 48 : 44;
      hosts(root, 'new-household-toggle').forEach((t) => {
        expect(styleOf(t)).toMatchObject({ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 12, paddingVertical: 8 });
        ['left', 'right', 'paddingLeft', 'paddingRight', 'marginLeft', 'marginRight'].forEach((k) => expect(styleOf(t)[k]).toBeUndefined());
        // No accent anywhere in the header: no ring, no fill.
        expect(styleOf(t).borderColor).toBeUndefined();
        expect(styleOf(t).backgroundColor).toBeUndefined();
      });
      hosts(root, 'new-household-name').forEach((n) => expect(styleOf(n)).toMatchObject({ fontSize: 17, lineHeight: 22, fontWeight: '600', color: colours().panel.text }));
      hosts(root, 'new-household-count').forEach((n) => expect(styleOf(n)).toMatchObject({ fontSize: 12, lineHeight: 16, color: colours().panel.secondary }));
      const chevrons = hosts(root, 'new-household-chevron');
      expect(chevrons).toHaveLength(2);
      chevrons.forEach((c) => {
        expect(styleOf(c)).toMatchObject({ width: target, height: target, alignItems: 'center', justifyContent: 'center' });
        // The chevron is the last thing in the header: at the end side.
        expect(c.parent.children[c.parent.children.length - 1]).toBe(c);
      });
      const icons = [...hosts(root, 'icon-chevron-up'), ...hosts(root, 'icon-chevron-down')];
      icons.forEach((i) => { expect(i.props.width).toBe(20); expect(i.props.height).toBe(20); });
    });

    it('useBranchSizes: the handoff sizes, with the 44 (iOS) / 48 (Android) target', async () => {
      let got;
      function Probe() { got = useBranchSizes(); return null; }
      await act(async () => { tree = renderer.create(<Probe />); });
      expect(got).toEqual({
        header: { minHeight: 56, paddingHorizontal: 12, paddingVertical: 8 },
        name: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
        count: { fontSize: 12, lineHeight: 16 },
        chevron: 20,
        target: Platform.OS === 'android' ? 48 : 44,
        dot: 6,
        dotCentre: 6,
        line: 1.25,
        childrenLabel: { fontSize: 12.5, lineHeight: 17, marginTop: 8, marginBottom: 4 },
        childGutter: 16,
        uprightInset: 4,
        branchGap: 3,
      });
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

    // 111 T016 (approved pictures edge-single / edge-empty): the note is 12.5/17 in the secondary colour, not 11 at 75%.
    it('"No family recorded yet." is 12.5/17 secondary, centred, with no opacity (Branch and the loading draw alike)', async () => {
      const stand = { id: 'u-me', name: 'Hamid Naser', avatar: null, birthYear: null, linkedUserId: 'u-me', isMe: true, spouse: null, children: [], linksDown: false };
      const m = makeModel({ tree: { branchData: { branches: [] }, standInOwner: stand } });
      const check = (root) => {
        const note = root.findAllByType(Text).find((n) => textOf(n) === 'No family recorded yet.');
        const st = styleOf(note);
        expect(st).toMatchObject({ fontSize: 12.5, lineHeight: 17, textAlign: 'center', paddingVertical: 12, color: colours().panel.secondary });
        expect(st.opacity).toBeUndefined();
      };
      check(await draw(m));
      act(() => tree.unmount());
      await act(async () => { tree = renderer.create(<NewBranchEmpty model={m} />); });
      check(tree.root);
    });
  });

  describe('the open card', () => {
    // 111 T006: rewritten from "head, spouse, "Children · N" and the children, each part below a 1px
    // line rule" (rules 6 above and below, circles 32/26): hairlines inset 12, Branch rows, circles 38/34.
    it('head, spouse, "Children · N" and the children; a hairline inset 12 under the header, between adults and before "Children"', async () => {
      const root = await draw(makeModel());
      const [first] = hosts(root, 'new-household');
      expect(hosts(first, 'new-person-name').map(textOf)).toEqual(['Hamid Naser', 'Sarah Naser', 'Zain Naser', 'Layla Naser']);
      expect(hosts(first, 'new-branch-children-label').map(textOf)).toEqual(['Children · 2']);
      const rules = hosts(first, 'new-branch-rule');
      expect(rules).toHaveLength(3); // under the header, between the adults, before "Children"
      // The body is padded 4 and each hairline 8 more at both ends: 12 from the card, as the rows' content.
      const body = hosts(first, 'new-household-body')[0];
      expect(styleOf(body)).toMatchObject({ paddingHorizontal: 4 });
      rules.forEach((r) => {
        expect(styleOf(r)).toEqual({ height: 1, marginStart: 8, marginEnd: 8, backgroundColor: colours().panel.line });
      });
      // Order: hairline, head, hairline, spouse, hairline, "Children · N".
      const parts = ['new-branch-rule', 'new-person-row', 'new-branch-children-label'];
      const order = body.findAll((n) => typeof n.type === 'string' && parts.includes(n.props.testID)
        && !(n.props.testID === 'new-person-row' && hosts(root, 'new-branch-children')[0].findAll((m) => m === n).length)).map((n) => n.props.testID);
      expect(order.slice(0, 6)).toEqual(['new-branch-rule', 'new-person-row', 'new-branch-rule', 'new-person-row', 'new-branch-rule', 'new-branch-children-label']);
      // Branch rows: circles 38, children 34.
      const circles = hosts(first, 'initials-circle').map((c) => styleOf(c).width);
      expect(circles).toEqual([38, 38, 34, 34]);
      hosts(first, 'new-person-press').forEach((p) => expect(styleOf(p).minHeight).toBe(56));
    });

    it('"Children · N" is 12.5/17 secondary, 8 above and 4 below, at the content inset', async () => {
      const root = await draw(makeModel());
      const [label] = hosts(root, 'new-branch-children-label');
      expect(styleOf(label)).toEqual({
        fontSize: 12.5, lineHeight: 17, marginTop: 8, marginBottom: 4, paddingStart: 8, color: colours().panel.secondary,
      });
    });

    // 111 T016 (approved pictures: adult rows 60, rules 61 apart; Maya's open card 344): 4 under each
    // adult row and 4 under the children list; the child rows themselves get nothing extra (Lina 56).
    it('4 under each adult row and under the children list, none under a child row', async () => {
      const root = await draw(makeModel());
      const [first] = hosts(root, 'new-household');
      const adults = hosts(first, 'new-branch-adult');
      expect(adults).toHaveLength(2);
      adults.forEach((a) => {
        expect(styleOf(a)).toEqual({ paddingBottom: 4 });
        expect(hosts(a, 'new-person-row')).toHaveLength(1);
      });
      expect(styleOf(hosts(first, 'new-branch-children')[0])).toMatchObject({ paddingStart: 20, paddingBottom: 4 });
      hosts(first, 'new-branch-child').forEach((c) => expect(styleOf(c)?.paddingBottom).toBeUndefined());
      // A one-person household: its only row has the 4 too.
      act(() => tree.unmount());
      const lone = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, spouse: null, children: [], linksDown: false }] } } }));
      expect(hosts(lone, 'new-branch-adult').map(styleOf)).toEqual([{ paddingBottom: 4 }]);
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

    // 111 T006: rewritten from "a star (today's words, 17px text colour) on every row but your own,
    // under today's conditions": the star is 20, outline secondary / filled accent, in a 44/48 column.
    it('a star (today\'s words, 20, secondary outline or accent fill, in a 44/48 target) on every row but your own, under today\'s conditions', async () => {
      const root = await draw(makeModel());
      // starFor is never asked about you; it decides for everyone else (no account: no star).
      expect(fakeStarFor.mock.calls.map((c) => c[0])).not.toContain('u-me');
      expect(hosts(rowNamed(root, 'Hamid Naser'), 'star-button')).toHaveLength(0);
      const stars = hosts(root, 'star-button');
      expect(stars.map((s) => s.props.accessibilityLabel)).toEqual(['Remove Sarah Naser from Favorites', 'Add Zain Naser to Favorites']);
      expect(hosts(rowNamed(root, 'Sarah Naser'), 'star-button')).toHaveLength(1);
      expect(hosts(rowNamed(root, 'Zain Naser'), 'star-button')).toHaveLength(1);
      const target = Platform.OS === 'android' ? 48 : 44;
      stars.forEach((s) => {
        const glyph = s.findAllByType(Text)[0];
        const on = s.props.accessibilityLabel.startsWith('Remove');
        expect(StyleSheet.flatten(glyph.props.style)).toMatchObject({ fontSize: 20, color: on ? colours().panel.accent : colours().panel.secondary });
        expect(styleOf(s)).toMatchObject({ minWidth: target, minHeight: target });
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

  // 111 T006: the children-lines cases are rewritten from "%i children: every child has its branch;
  // the last upright stops at the middle" (2px pieces inside each row, at 14, percentage offsets): one
  // 1.25 upright in the 16 nested gutter, measured with onLayout, and a branch to each circle.
  describe('children lines (FR-012, FR-013)', () => {
    it.each([1, 2, 6])('%i children: a branch to each child\'s circle (gap 3); the upright ends at the last child\'s centre', async (n) => {
      const kids = Array.from({ length: n }, (_, i) => kid(`k${i}`, `Kid ${'Long name '.repeat(i)}${i}`));
      const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, children: kids, linksDown: false }] } } }));
      await measure(root);
      const connector = branchConnector(look);
      const [list] = hosts(root, 'new-branch-children');
      // 111 T016 (approved pictures): the circle is 32 from the household's inner edge, 16 after the
      // upright (the 16 nested gutter): the list is padded 20 inside the body's 4, and its row pads 8.
      expect(styleOf(list)).toMatchObject({ paddingStart: 20 });
      expect(hosts(root, 'new-branch-child')).toHaveLength(n);
      const branches = hosts(root, 'new-branch-branch');
      expect(branches).toHaveLength(n);
      branches.forEach((b, i) => {
        // From the upright (12 in the body: 16 from the edge) to 3 short of the circle (28 in the body): 13 long, at the child's centre.
        expect(styleOf(b)).toEqual({
          position: 'absolute', start: 12, width: 13, height: 1.25, top: i * CHILD_STEP + CHILD_ROW / 2 - 0.625, backgroundColor: connector,
        });
      });
      const uprights = hosts(root, 'new-branch-upright');
      expect(uprights).toHaveLength(1);
      expect(styleOf(uprights[0])).toEqual({
        position: 'absolute', start: 12, width: 1.25, top: 0, height: (n - 1) * CHILD_STEP + CHILD_ROW / 2, backgroundColor: connector,
      });
      // The lines are drawn after the rows (above a selected row's fill); no borders are used.
      const order = list.children.map((c) => (typeof c === 'string' ? c : c.props.testID));
      expect(order[order.length - 1]).toBe('new-branch-child-lines');
      hosts(root, 'new-branch-child').forEach((row) => expect(styleOf(row)?.borderLeftWidth).toBeUndefined());
    });

    it('no upright before the children are measured; the branches wait unseen', async () => {
      const root = await draw(makeModel());
      expect(hosts(root, 'new-branch-upright')).toHaveLength(0);
      hosts(root, 'new-branch-branch').forEach((b) => expect(styleOf(b).opacity).toBe(0));
    });
  });

  // 111 T006: rewritten from "no line, dot or rail view takes a touch" (the rail ids): the new pieces.
  it('no line, dot or branch view takes a touch, and all are hidden from screen readers', async () => {
    const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, linksDown: true }, PARENTS] } }, people: { selectedId: 'dad' } }));
    await measure(root);
    const ids = ['new-branch-upright', 'new-branch-branch', 'new-branch-dot', 'new-branch-line'];
    const views = ids.flatMap((id) => hosts(root, id));
    expect(views.length).toBeGreaterThanOrEqual(7);
    views.forEach((v) => {
      expect(v.props.pointerEvents).toBe('none');
      expect(hiddenFromA11y(v)).toBe(true);
    });
    // Logical sides only.
    views.forEach((v) => ['left', 'right'].forEach((k) => expect(styleOf(v)[k]).toBeUndefined()));
  });

  // 111 T006: the household-tree cases are rewritten from "household dots and rail (FR-026)" (a 10px
  // dot at a fixed 17, 2px rail halves through a 5 gap): a 6 accent dot at the measured header
  // centre, one 1.25 connector line from dot to dot.
  describe('household dots and line (FR-010)', () => {
    const centre = (i) => i * ROW_STEP + HEADER.y + HEADER.height / 2;

    it('a 6 dot in the full accent at each header\'s centre; a line only where `linksDown`', async () => {
      const a = { ...ME, linksDown: true };
      const b = { ...PARENTS, linksDown: false };
      const c = { ...OTHERS, linksDown: false };
      const root = await draw(makeModel({ tree: { branchData: { branches: [a, b, c] } } }));
      await measure(root);
      const households = hosts(root, 'new-household');
      households.forEach((h) => {
        const [dot] = hosts(h, 'new-branch-dot');
        // 111 T016: centred 6 from the gutter start (the approved pictures); level with the header's measured centre (1 + 60 / 2).
        expect(styleOf(dot)).toEqual({
          position: 'absolute', start: 3, width: 6, height: 6, borderRadius: 3, top: HEADER.y + HEADER.height / 2 - 3, backgroundColor: colours().panel.accent,
        });
        expect(styleOf(hosts(h, 'new-branch-gutter')[0])).toMatchObject({ width: 16 });
      });
      const lines = hosts(root, 'new-branch-line');
      expect(lines).toHaveLength(1);
      expect(styleOf(lines[0])).toEqual({
        position: 'absolute', start: 5.375, width: 1.25, top: centre(0), height: centre(1) - centre(0), backgroundColor: branchConnector(look),
      });
      expect(lines[0].props.testID).toBe('new-branch-line');
    });

    it('none below the last household, even when it `linksDown`', async () => {
      const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...PARENTS, linksDown: false }, { ...ME, linksDown: true }] } } }));
      await measure(root);
      expect(hosts(root, 'new-branch-line')).toHaveLength(0);
    });

    it('a chain with a missing link has no line across it', async () => {
      const root = await draw(makeModel({
        tree: { branchData: { branches: [{ ...ME, linksDown: false }, { ...PARENTS, linksDown: true }, OTHERS] } },
      }));
      await measure(root);
      const lines = hosts(root, 'new-branch-line').map(styleOf);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({ top: centre(1), height: centre(2) - centre(1) });
    });

    it('a single household has a dot only', async () => {
      const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, linksDown: true }] } } }));
      await measure(root);
      expect(hosts(root, 'new-branch-dot')).toHaveLength(1);
      expect(hosts(root, 'new-branch-line')).toHaveLength(0);
    });

    it('positions come from the layout: a taller header moves the dot and the line; before it, nothing shows', async () => {
      const root = await draw(makeModel());
      expect(hosts(root, 'new-branch-line')).toHaveLength(0);
      hosts(root, 'new-branch-dot').forEach((d) => expect(styleOf(d).opacity).toBe(0));
      await measure(root);
      await act(async () => { fire(withId(hosts(root, 'new-household')[0], 'new-household-toggle'), { y: 1, height: 90 }); });
      expect(styleOf(hosts(hosts(root, 'new-household')[0], 'new-branch-dot')[0])).toMatchObject({ top: 1 + 45 - 3 });
      expect(styleOf(hosts(root, 'new-branch-line')[0])).toMatchObject({ top: 46, height: centre(1) - 46 });
      hosts(root, 'new-branch-dot').forEach((d) => expect(styleOf(d).opacity).toBeUndefined());
    });

    // 111 N3: react-native-web reports onLayout only when a view's SIZE changes, so a household that
    // is only pushed down (one above it opened, or its ⋮ actions opened) never reports its new y.
    it.each(['cards', 'open'])('%s: a household above grows and only it reports (as on the web): every dot and line below follows', async (design) => {
      const gap = design === 'cards' ? 8 : 0;
      const H = 192;
      const GROW = 300;
      const root = await draw(makeModel({
        tree: { branchData: { branches: [{ ...ME, linksDown: true }, { ...PARENTS, linksDown: true }, OTHERS] } },
      }));
      await act(async () => { tree.update(<NewBranch model={model} look={design} />); });
      const rows = () => hosts(root, 'new-household');
      await act(async () => {
        rows().forEach((h, i) => {
          fire([h], { y: i * (H + gap), height: H });
          fire(withId(h, 'new-household-toggle'), HEADER);
        });
      });
      const mid = HEADER.y + HEADER.height / 2;
      const before = hosts(root, 'new-branch-line').map(styleOf);
      expect(before).toHaveLength(2);
      expect(before[1]).toMatchObject({ top: (H + gap) + mid, height: H + gap });
      // Only the middle household reports: it grew; its own y did not change. The one below reports nothing.
      await act(async () => { fire([rows()[1]], { y: H + gap, height: H + GROW }); });
      const lines = hosts(root, 'new-branch-line').map(styleOf);
      const top1 = H + gap;
      const top2 = 2 * (H + gap) + GROW;
      // The line above the one that grew is unchanged; the one below it now ends exactly at the moved dot.
      expect(lines[0]).toMatchObject({ top: mid, height: top1 });
      expect(lines[1]).toMatchObject({ top: top1 + mid, height: top2 - top1 });
      expect(lines[1].top + lines[1].height).toBe(top2 + mid);
      // Each dot sits at its header's centre within its row, and the row itself moves down with the layout.
      rows().forEach((h) => expect(styleOf(hosts(h, 'new-branch-dot')[0]).top).toBe(mid - 3));
    });
  });

  // 111 T006: rewritten from "every Text is in the frame text colour": names in primary text, second
  // lines, counts and "Children" in secondary, the star in its state's colour, initials on the accent.
  it('every Text sets a frame colour: primary, secondary, the star\'s accent, or the initials on the accent', async () => {
    const root = await draw(makeModel({ people: { selectedId: 'sis' } }));
    const colors = root.findAllByType(Text).map((t) => StyleSheet.flatten(t.props.style).color);
    expect(colors.length).toBeGreaterThan(10);
    colors.forEach((c) => expect(c).toBeTruthy());
    const allowed = [colours().panel.text, colours().panel.secondary, colours().panel.accent, colours().te.onFilledPill];
    colors.forEach((c) => expect(allowed).toContain(c));
    hosts(root, 'new-person-name').forEach((n) => expect(styleOf(n).color).toBe(colours().panel.text));
  });

  // 111 T008 (T006 review): was "look="cards" is the default, and the same element switches look
  // without losing the open households", which never switched; now split and completed.
  it('look="cards" is the default', async () => {
    const root = await draw(makeModel());
    const implicit = hosts(root, 'new-household-frame').map(styleOf);
    await redraw(model);
    await act(async () => { tree.update(<NewBranch model={model} look="cards" />); });
    expect(hosts(root, 'new-household-frame').map(styleOf)).toEqual(implicit);
    expect(implicit.map((f) => f.borderRadius)).toEqual([12, 12]);
  });

  it('switching cards → open on the same element keeps the open households and the measures (no remount)', async () => {
    const root = await draw(makeModel());
    await act(async () => { toggles(root)[1].props.onPress(); });
    await act(async () => { toggles(root)[0].props.onPress(); });
    const before = toggles(root).map((t) => t.props.accessibilityState.expanded);
    expect(before).toEqual([false, true]);
    await measure(root);
    const dotsBefore = hosts(root, 'new-branch-dot').map(styleOf);
    const linesBefore = hosts(root, 'new-branch-line').map(styleOf);
    await act(async () => { tree.update(<NewBranch model={model} look="open" />); });
    // Really switched: no card now.
    expect(hosts(root, 'new-household-frame').map((f) => styleOf(f).borderWidth)).toEqual([0, 0]);
    expect(toggles(root).map((t) => t.props.accessibilityState.expanded)).toEqual(before);
    // No onLayout fired again, yet the tree is still placed: the state survived, so nothing remounted.
    expect(hosts(root, 'new-branch-dot').map(styleOf).map((d) => d.top)).toEqual(dotsBefore.map((d) => d.top));
    // 111 N3: the line is placed from the kept row heights; B has no 8 gap between households, so it
    // is 8 shorter than in A (with the measures lost there would be no line at all).
    expect(linesBefore).toHaveLength(1);
    expect(hosts(root, 'new-branch-line').map(styleOf)).toEqual([{ ...linesBefore[0], height: linesBefore[0].height - 8 }]);
  });

  // 111 T008 (T006 review): measures are kept per household and per child, not per position.
  it('after the list shifts, each household keeps its own header measure', async () => {
    const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...OTHERS, linksDown: false }, ME, PARENTS] } } }));
    await measure(root);
    // The first household's header is taller.
    await act(async () => { fire(withId(hosts(root, 'new-household')[0], 'new-household-toggle'), { y: 1, height: 90 }); });
    // It leaves; the others move up (their rows report new tops, their headers do not change size).
    await redraw(makeModel({ tree: { branchData: { branches: [ME, PARENTS] } } }));
    await act(async () => {
      hosts(root, 'new-household').forEach((h, i) => fire([h], { y: i * ROW_STEP, height: ROW_STEP - 8 }));
    });
    hosts(root, 'new-branch-dot').forEach((d) => expect(styleOf(d).top).toBe(HEADER.y + HEADER.height / 2 - 3));
    expect(styleOf(hosts(root, 'new-branch-line')[0])).toMatchObject({ top: 31, height: ROW_STEP });
  });

  it('after the children change, each child keeps its own row measure', async () => {
    const kids = [kid('k0', 'Kid A'), kid('k1', 'Kid B'), kid('k2', 'Kid C')];
    const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, children: kids, linksDown: false }] } } }));
    await measure(root);
    // Kid A's row is taller; then Kid A leaves and the others move up (only their tops are reported).
    await act(async () => { fire(hosts(hosts(root, 'new-branch-child-item')[0], 'new-branch-child'), { y: 0, height: 100 }); });
    await redraw(makeModel({ tree: { branchData: { branches: [{ ...ME, children: kids.slice(1), linksDown: false }] } } }));
    await act(async () => {
      hosts(root, 'new-branch-child-item').forEach((item, j) => fire([item], { y: j * CHILD_STEP, height: CHILD_STEP }));
    });
    expect(hosts(root, 'new-branch-branch').map((b) => styleOf(b).top)).toEqual([CHILD_ROW / 2 - 0.625, CHILD_STEP + CHILD_ROW / 2 - 0.625]);
    expect(styleOf(hosts(root, 'new-branch-upright')[0]).height).toBe(CHILD_STEP + CHILD_ROW / 2);
  });

  // 111 N3: as the households, a child pushed down by an earlier child's open actions never reports
  // its new y on react-native-web (onLayout only on a size change): the branches follow the heights.
  it.each(['cards', 'open'])('%s: an earlier child grows and only it reports (as on the web): the branches below and the upright\'s end follow', async (design) => {
    const kids = [kid('k0', 'Kid A'), kid('k1', 'Kid B'), kid('k2', 'Kid C')];
    const root = await draw(makeModel({ tree: { branchData: { branches: [{ ...ME, children: kids, linksDown: false }] } } }));
    await act(async () => { tree.update(<NewBranch model={model} look={design} />); });
    await measure(root);
    const half = CHILD_ROW / 2;
    const branchTops = () => hosts(root, 'new-branch-branch').map((b) => styleOf(b).top);
    expect(branchTops()).toEqual([0, 1, 2].map((j) => j * CHILD_STEP + half - 0.625));
    const GROW = 100;
    // Only the first child item reports (its actions opened below its row); the others report nothing.
    await act(async () => { fire([hosts(root, 'new-branch-child-item')[0]], { y: 0, height: CHILD_STEP + GROW }); });
    expect(branchTops()).toEqual([half - 0.625, CHILD_STEP + GROW + half - 0.625, 2 * CHILD_STEP + GROW + half - 0.625]);
    // The upright still ends at the last child's centre (FR-012), moved by the same difference.
    expect(styleOf(hosts(root, 'new-branch-upright')[0]).height).toBe(2 * CHILD_STEP + GROW + half);
  });

  // 111 T008 (T006 review): the chevron itself sits at the 12 inset on both platforms.
  it.each(['ios', 'android'])('on %s the chevron glyph sits 12 from the end, in its 44/48 target', async (os) => {
    const was = Platform.OS;
    Platform.OS = os;
    try {
      const root = await draw(makeModel());
      const target = os === 'android' ? 48 : 44;
      const headers = hosts(root, 'new-household-toggle');
      hosts(root, 'new-household-chevron').forEach((c, i) => {
        const st = styleOf(c);
        expect(st.width).toBe(target);
        const padEnd = styleOf(headers[i]).paddingHorizontal;
        expect(padEnd + st.marginEnd + (st.width - 20) / 2).toBe(12);
      });
    } finally {
      Platform.OS = was;
    }
  });

  // 111 T008 (FR-018, FR-016, US2): design B, the open tree.
  describe('design B (look="open")', () => {
    const FAMILY = [{ ...ME, linksDown: true }, PARENTS, OTHERS];
    const drawB = (over) => draw(makeModel({ tree: { branchData: { branches: FAMILY } }, ...over }));
    const redrawAs = async (lk) => { await act(async () => { tree.update(<NewBranch model={model} look={lk} />); }); };

    it('no card, border, fill, radius or shadow around any household; the tree is drawn as in A', async () => {
      const root = await drawB();
      await redrawAs('open');
      await measure(root);
      const frames = hosts(root, 'new-household-frame');
      expect(frames).toHaveLength(3);
      frames.forEach((f) => {
        const st = styleOf(f);
        expect(st.borderWidth).toBe(0);
        ['backgroundColor', 'borderColor', 'borderRadius', 'shadowOpacity', 'shadowColor', 'elevation'].forEach((k) => expect(st[k]).toBeUndefined());
      });
      expect(hosts(root, 'frame-card')).toHaveLength(0);
      // Households sit on the page: no gap between them; the separator divides them instead.
      expect(hosts(root, 'new-household').map((h) => styleOf(h).marginBottom)).toEqual([undefined, undefined, undefined]);
      expect(hosts(root, 'new-branch-dot')).toHaveLength(3);
      expect(hosts(root, 'new-branch-line')).toHaveLength(1);
    });

    it('n − 1 separators for n households: a 1pt neutral hairline at the end of each but the last', async () => {
      const root = await drawB();
      await redrawAs('open');
      const households = hosts(root, 'new-household');
      expect(hosts(root, 'new-household-separator')).toHaveLength(2);
      expect(households.map((h) => hosts(h, 'new-household-separator').length)).toEqual([1, 1, 0]);
      hosts(root, 'new-household-separator').forEach((sep) => {
        expect(styleOf(sep)).toEqual({ height: 1, marginStart: 12, marginEnd: 12, backgroundColor: colours().panel.line });
        expect(sep.props.importantForAccessibility).toBe('no-hide-descendants');
      });
      // One household: none.
      act(() => tree.unmount());
      const lone = await draw(makeModel({ tree: { branchData: { branches: [ME] } } }));
      await act(async () => { tree.update(<NewBranch model={model} look="open" />); });
      expect(hosts(lone, 'new-household-separator')).toHaveLength(0);
    });

    it('the separators never cross the tree gutter: they sit in the frame, after the gutter, inset to the content', async () => {
      const root = await drawB();
      await redrawAs('open');
      hosts(root, 'new-household').forEach((h, i) => {
        const [gutter] = hosts(h, 'new-branch-gutter');
        const [frame] = hosts(h, 'new-household-frame');
        const seps = hosts(h, 'new-household-separator');
        seps.forEach((sep) => {
          expect(hosts(gutter, 'new-household-separator')).toHaveLength(0);
          expect(frame.findAll((n) => n === sep)).toHaveLength(1);
          // The header's content starts 12 into the frame; the separator starts there too.
          expect(styleOf(sep).marginStart).toBe(styleOf(hosts(frame, 'new-household-toggle')[0]).paddingHorizontal);
          ['left', 'right', 'width', 'position'].forEach((k) => expect(styleOf(sep)[k]).toBeUndefined());
        });
        expect(styleOf(h).flexDirection).toBe('row');
        expect(h.children.map((c) => c.props.testID)[0]).toBe('new-branch-gutter');
        if (i === 2) expect(seps).toHaveLength(0);
      });
    });

    it('A has no separators', async () => {
      const root = await drawB();
      expect(hosts(root, 'new-household-separator')).toHaveLength(0);
    });

    // 111 T016: rewritten from "the insets are as in A: the frame keeps a 1pt clear edge in place of
    // the border" (padding 1): the approved B picture is header + hairline (closed 61), with no clear edge.
    it('B has no clear edge: no padding on the household frame or the group, as the approved B picture', async () => {
      const root = await drawB();
      await redrawAs('open');
      hosts(root, 'new-household-frame').map(styleOf).forEach((b) => {
        expect(b.borderWidth).toBe(0);
        ['padding', 'paddingHorizontal', 'paddingVertical', 'paddingTop', 'paddingBottom', 'paddingStart', 'paddingEnd'].forEach((k) => expect(b[k]).toBeUndefined());
      });
    });

    it('pressing a header in B uses today\'s feedback only: no pressed style, no scale', async () => {
      const root = await drawB();
      await redrawAs('open');
      toggles(root).forEach((t) => {
        expect(typeof t.props.style).not.toBe('function');
        expect(StyleSheet.flatten(t.props.style).transform).toBeUndefined();
        expect(StyleSheet.flatten(t.props.style).backgroundColor).toBeUndefined();
      });
    });

    // SC-002 / US2-2: the same family and state in both designs, compared piece by piece.
    it('A and B draw the same households, people, counts, order, open state, stars, menus and taps', async () => {
      const snapshot = (root) => ({
        households: hosts(root, 'new-household-name').map(textOf),
        counts: hosts(root, 'new-household-count').map(textOf),
        toggles: toggles(root).map((t) => [t.props.accessibilityLabel, t.props.accessibilityState.expanded]),
        people: rowsOf(root).map((r) => [hosts(r, 'new-person-name').map(textOf)[0], linesTextOf(r) ?? null,
          pressOf(r).props.accessibilityLabel, pressOf(r).props.accessibilityState.selected]),
        stars: hosts(root, 'star-button').map((st) => st.props.accessibilityLabel),
        menus: rowsOf(root).map((r) => dotsOf(r)?.props.accessibilityLabel ?? null),
        circles: hosts(root, 'initials-circle').map((c) => styleOf(c).width),
        children: hosts(root, 'new-branch-children-label').map(textOf),
        dots: hosts(root, 'new-branch-dot').length,
        branches: hosts(root, 'new-branch-branch').length,
      });
      const tapAll = async (root) => {
        for (const r of rowsOf(root)) await act(async () => { pressOf(r).props.onPress(); });
        return [...model.people.onChainCardPress.mock.calls, ...model.people.onMemberPress.mock.calls].map((c) => c[0].id);
      };
      // The same state in both: the second household opened by hand, the sister selected.
      const root = await drawB({ people: { selectedId: 'sis' } });
      await act(async () => { toggles(root)[2].props.onPress(); });
      const a = snapshot(root);
      const aTaps = await tapAll(root);
      act(() => tree.unmount());
      const rootB = await drawB({ people: { selectedId: 'sis' } });
      await redrawAs('open');
      await act(async () => { toggles(rootB)[2].props.onPress(); });
      const b = snapshot(rootB);
      const bTaps = await tapAll(rootB);
      expect(a.people.length).toBeGreaterThan(5);
      expect(a.stars.length).toBeGreaterThan(0);
      expect(b).toEqual(a);
      expect(bTaps).toEqual(aTaps);
      // Only the frame differs.
      expect(hosts(rootB, 'new-household-frame').map((f) => styleOf(f).borderWidth)).toEqual([0, 0, 0]);
    });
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

  // 126 T009 (FR-018): the bottom sheet is for Everyone only; Branch keeps 111's inline panel.
  it('the dots on Branch still draw the inline panel under the person, and no sheet', async () => {
    const root = await mount(NewFamilyView);
    await act(async () => { dotsOf(rowNamed(root, 'Sarah Naser')).props.onPress(); });
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    const row = rowNamed(root, 'Sarah Naser');
    expect(hosts(row, 'person-actions')).toHaveLength(1);
    expect(hosts(root, 'person-actions')).toHaveLength(1);
    expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
    expect(hosts(root, 'everyone-actions-sheet')).toHaveLength(0);
    expect(root.findAllByType(require('react-native').Modal)).toHaveLength(0);
  });
});

// 111 T009 (FR-014, US4-3, US4-4): the "placed by a word" group (people in the family not on the
// father line, such as Nadia) and the "not placed" group stay below the tree, with no dot or line,
// in the chosen design's frame (A card, B hairline above) and the Branch row, with today's words.
describe.each(['white', 'dark'])('The groups below the tree (%s)', (colourLook) => {
  const { FamilyTreeStyleService } = require('../familyTreeStyle');
  let tree;
  const colours = () => screenStyleColours(colourLook);
  const NADIA = { id: 'nadia', name: 'Nadia Haddad', birthYear: 1955, addedByHand: true, avatar: null, linkedUserId: null };
  const NOUR = { id: 'nour', name: 'Nour Awad', relationWord: 'cousin', birthYear: 1980, avatar: null, linkedUserId: 'u-nour' };
  const ZAID = { id: 'zaid', name: 'Zaid Awad', birthYear: 1950, avatar: null, probable: { word: 'sister', viaName: 'Omar' } };
  const UNPLACED = [
    { id: 'x1', name: 'Hand Made', addedByHand: true, ownerId: 'u-me', avatar: null },
    { id: 'x2', name: 'Has Account', hasAccount: true, linkedUserId: 'u-acc', avatar: null },
  ];
  const treeState = (over = {}) => ({
    branchData: { branches: [{ ...ME, linksDown: true }, PARENTS], byWord: [NADIA, NOUR, ZAID] }, listData: { families: [] },
    peopleData: { people: [] }, unplacedData: UNPLACED, truncated: false, isLoading: false, isLive: true, error: null,
    refresh: jest.fn(), clearTree: jest.fn(), ...over,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = colourLook;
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
  afterEach(() => { act(() => tree?.unmount()); tree = null; jest.restoreAllMocks(); FamilyTreeStyleService.resetForTests(); });

  const mount = async (design) => {
    if (design === 'open') await FamilyTreeStyleService.save('u-me', 'open');
    await act(async () => {
      tree = renderer.create(
        <FamilyViewProvider initialView="me">
          <FamilyScreen navigation={mockNav} route={{ name: 'FamilyHome', key: 'k-home' }} newLook={NewFamilyView} />
        </FamilyViewProvider>,
      );
    });
    await act(async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); });
    await measure(tree.root);
    return tree.root;
  };
  const inside = (node, ancestor) => { for (let n = node; n; n = n.parent) if (n === ancestor) return true; return false; };
  const groupOf = (node) => { let n = node; while (n && !(typeof n.type === 'string' && n.props.testID === 'new-branch-group')) n = n.parent; return n; };

  describe.each([['A', 'cards'], ['B', 'open']])('design %s', (_name, design) => {
    it('Nadia (placed by a word, not on the father line) is below the tree, in the group, with no dot or line', async () => {
      const root = await mount(design);
      const [branch] = hosts(root, 'new-branch');
      const [byWord] = hosts(root, 'new-by-word');
      expect(!!byWord).toBe(true);
      const nadia = rowNamed(root, 'Nadia Haddad');
      expect(!!nadia).toBe(true);
      expect(inside(nadia, branch)).toBe(false);
      expect(inside(nadia, byWord)).toBe(true);
      // Below the tree: drawn after the last household.
      const order = root.findAll((n) => typeof n.type === 'string' && ['new-household', 'new-by-word'].includes(n.props.testID));
      expect(order[order.length - 1] === byWord).toBe(true);
      ['new-branch-dot', 'new-branch-line', 'new-branch-gutter', 'new-branch-branch', 'new-branch-upright'].forEach((id) => {
        expect(hosts(byWord, id)).toHaveLength(0);
      });
      expect(!!groupOf(nadia)).toBe(true);
      // The Branch row: name 15/20 semibold; today's words, no "Born" invented.
      expect(styleOf(hosts(nadia, 'new-person-name')[0])).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '600' });
      expect(linesTextOf(nadia)).toBe('Born 1955 · Added by hand, no account');
      expect(linesTextOf(rowNamed(root, 'Nour Awad'))).toBe('(cousin)');
    });

    it('one group for the people placed by a word, hairlines between its rows, the probable box (with its actions) inside it', async () => {
      const root = await mount(design);
      const [byWord] = hosts(root, 'new-by-word');
      const groups = hosts(byWord, 'new-branch-group');
      expect(groups).toHaveLength(1);
      const rules = hosts(groups[0], 'new-branch-rule');
      expect(rules).toHaveLength(2);
      rules.forEach((r) => expect(styleOf(r).backgroundColor).toBe(colours().panel.line));
      const [box] = hosts(groups[0], 'probable-box');
      expect(!!box).toBe(true);
      expect(hosts(box, 'probable-tick')).toHaveLength(1);
      expect(hosts(box, 'probable-cross')).toHaveLength(1);
      expect(texts(box)).toContain('Zaid, probably your sister?');
      expect(texts(box)).toContain("Born 1950 · worked out from Omar's family");
    });

    it('the not-placed group is in the frame, below the tree, with its header and today\'s words', async () => {
      const root = await mount(design);
      const [card] = hosts(root, 'unplaced-card');
      const group = groupOf(card);
      expect(!!group).toBe(true);
      expect(inside(card, hosts(root, 'new-branch')[0])).toBe(false);
      const title = root.findAllByType(Text).find((n) => textOf(n) === 'Family, connection not known yet');
      const hint = root.findAllByType(Text).find((n) => textOf(n) === 'You know they are family. Place them in the tree when you know how.');
      expect(title.props.accessibilityRole).toBe('header');
      expect(styleOf(title)).toMatchObject({ fontSize: 17, lineHeight: 22, fontWeight: '600', color: colours().panel.text });
      expect(styleOf(hint)).toMatchObject({ fontSize: 12, lineHeight: 16, color: colours().panel.secondary });
      expect(hosts(group, 'new-branch-rule')).toHaveLength(2);
      const hand = rowNamed(root, 'Hand Made');
      expect(styleOf(hosts(hand, 'new-person-name')[0]).fontSize).toBe(15);
      expect(linesTextOf(hand)).toBe('Added by hand, no account');
      expect(hosts(group, 'unplaced-place-x1')).toHaveLength(1);
      expect(hosts(group, 'unplaced-place-x2')).toHaveLength(1);
    });

    it('each group lines up with the households: marginStart 16, the tree gutter', async () => {
      const root = await mount(design);
      const groups = hosts(root, 'new-branch-group');
      expect(groups).toHaveLength(2);
      groups.forEach((g) => expect(styleOf(g).marginStart).toBe(BRANCH_FRAME.gutter));
      groups.forEach((g) => ['left', 'right', 'marginLeft', 'marginRight'].forEach((k) => expect(styleOf(g)[k]).toBeUndefined()));
    });
  });

  it('A: each group is a surface card, radius 12, 1pt neutral border, no shadow, 8 above; no hairline above', async () => {
    const root = await mount('cards');
    hosts(root, 'new-branch-group').forEach((g) => {
      expect(styleOf(g)).toMatchObject({
        borderRadius: 12, borderWidth: 1, borderColor: colours().panel.line, backgroundColor: colours().panel.solid, marginTop: 8,
      });
      ['shadowOpacity', 'elevation'].forEach((k) => expect(styleOf(g)[k]).toBeUndefined());
      expect(hosts(g, 'new-branch-group-hairline')).toHaveLength(0);
    });
    expect(hosts(root, 'frame-card')).toHaveLength(0);
  });

  it('B: no card, border or fill; a 1pt neutral hairline above each group, inset 12, hidden from screen readers', async () => {
    const root = await mount('open');
    hosts(root, 'new-branch-group').forEach((g) => {
      const st = styleOf(g);
      expect(st.borderWidth).toBe(0);
      ['backgroundColor', 'borderColor', 'borderRadius', 'marginTop'].forEach((k) => expect(st[k]).toBeUndefined());
      const [line] = hosts(g, 'new-branch-group-hairline');
      expect(g.children[0].props.testID).toBe('new-branch-group-hairline');
      expect(styleOf(line)).toEqual({ height: 1, marginStart: 12, marginEnd: 12, backgroundColor: colours().panel.line });
      expect(line.props.importantForAccessibility).toBe('no-hide-descendants');
    });
    expect(hosts(root, 'frame-card')).toHaveLength(0);
  });

  // 111 T016: the approved B picture has no 1pt clear edge round a group either.
  it('B: a group has no clear-edge padding', async () => {
    const root = await mount('open');
    hosts(root, 'new-branch-group').forEach((g) => {
      const st = styleOf(g);
      ['padding', 'paddingHorizontal', 'paddingVertical', 'paddingTop', 'paddingBottom', 'paddingStart', 'paddingEnd'].forEach((k) => expect(st[k]).toBeUndefined());
    });
  });

  it('A and B draw the same people and words in the groups', async () => {
    let root = await mount('cards');
    const a = [...hosts(root, 'new-by-word'), ...hosts(root, 'unplaced-card')].map((n) => texts(n));
    act(() => tree.unmount());
    root = await mount('open');
    const b = [...hosts(root, 'new-by-word'), ...hosts(root, 'unplaced-card')].map((n) => texts(n));
    expect(b).toEqual(a);
  });
});

// 111 T011 (FR-013, SC-005): right-to-left and the edge states, in both designs. Nothing here changes
// an existing case.
describe.each(['white', 'dark'])('Branch edges and right-to-left (%s)', (colourLook) => {
  const { BranchGroup } = require('../NewBranch');
  let tree;
  const FORBIDDEN = /^(left|right|margin(Left|Right)|padding(Left|Right)|border(Left|Right)\w*)$/;
  // Every style key on every host node under `root`, flattened (arrays and nested arrays included).
  const styleKeys = (root) => {
    const keys = new Set();
    root.findAll((n) => typeof n.type === 'string').forEach((n) => {
      Object.keys(StyleSheet.flatten(n.props.style) || {}).forEach((k) => keys.add(k));
    });
    return [...keys];
  };
  const fakeStar = jest.fn((userId, name, style, glyphStyle) => (userId
    ? <StarButton starred={false} name={name} style={style} glyphStyle={glyphStyle} onPress={() => {}} /> : null));
  const modelOf = (branches, over = {}) => ({
    tree: { branchData: { branches, ...over.branchData }, standInOwner: null, birthYears: new Map() },
    people: { selectedId: null, starFor: fakeStar, onChainCardPress: jest.fn(), onMemberPress: jest.fn() },
    menu: { open: jest.fn() },
    everyone: { everyoneReload: 0 },
  });
  const draw = async (element) => {
    await act(async () => { tree = renderer.create(element); });
    return tree.root;
  };
  const AR = 'محمد عبد الرحمن بن سليمان الفاطمي القرشي الهاشمي الكبير';
  const LATIN = 'Bartholomew Maximilian Montgomery-Featherstonehaugh Wolfeschlegelsteinhausen';

  beforeEach(() => { mockLook = colourLook; fakeStar.mockClear(); });
  afterEach(() => { act(() => tree?.unmount()); tree = null; });

  describe.each([['A', 'cards'], ['B', 'open']])('design %s', (_n, design) => {
    const drawBranch = (m) => draw(<NewBranch model={m} look={design} />);

    it('every inset, gutter, line and branch uses start/end: no left/right style keys', async () => {
      const many = [{ ...ME, linksDown: true }, { ...PARENTS, linksDown: true }, OTHERS];
      const root = await drawBranch(modelOf(many));
      await measure(root);
      // Open every household so the body, the children, the upright and the branches are drawn too.
      await act(async () => { toggles(root).filter((t) => !t.props.accessibilityState.expanded).forEach((t) => t.props.onPress()); });
      await measure(root);
      expect(hosts(root, 'new-branch-upright').length).toBeGreaterThan(0);
      expect(hosts(root, 'new-branch-line').length).toBeGreaterThan(0);
      expect(styleKeys(root).filter((k) => FORBIDDEN.test(k))).toEqual([]);
      expect(styleKeys(root)).toEqual(expect.arrayContaining(['start']));
    });

    it('a group below the tree uses start/end too', async () => {
      const root = await draw(<BranchGroup look={design} title="Not placed" hint="help" rows={[<NewPersonRow key="a" branch name="A B" />]} />);
      expect(styleKeys(root).filter((k) => FORBIDDEN.test(k))).toEqual([]);
      expect(styleKeys(root)).toEqual(expect.arrayContaining(['marginStart']));
    });

    it('a single household: the dot only, no line', async () => {
      const root = await drawBranch(modelOf([{ ...ME, linksDown: true }]));
      await measure(root);
      expect(hosts(root, 'new-branch-dot')).toHaveLength(1);
      expect(hosts(root, 'new-branch-line')).toHaveLength(0);
      expect(hosts(root, 'new-branch-tree')).toHaveLength(0);
    });

    it('seven households: all drawn, a line between each pair and none below the last', async () => {
      const seven = Array.from({ length: 7 }, (_, i) => ({
        id: `h${i}`, name: `Person${i} Family${i}`, avatar: null, linkedUserId: null, spouse: null, children: [], linksDown: true,
      }));
      const root = await drawBranch(modelOf(seven));
      await measure(root);
      expect(hosts(root, 'new-household')).toHaveLength(7);
      expect(hosts(root, 'new-branch-dot')).toHaveLength(7);
      const lines = hosts(root, 'new-branch-line').map(styleOf);
      expect(lines).toHaveLength(6);
      const lastCentre = 6 * ROW_STEP + HEADER.y + HEADER.height / 2;
      lines.forEach((l) => expect(l.top + l.height).toBeLessThanOrEqual(lastCentre));
      expect(Math.max(...lines.map((l) => l.top + l.height))).toBe(lastCentre);
    });

    it('a household with no children: no "Children" label and no child lines', async () => {
      const root = await drawBranch(modelOf([OTHERS]));
      await measure(root);
      expect(rowsOf(root)).toHaveLength(2);
      expect(hosts(root, 'new-branch-children-label')).toHaveLength(0);
      expect(hosts(root, 'new-branch-children')).toHaveLength(0);
      ['new-branch-child-lines', 'new-branch-upright', 'new-branch-branch'].forEach((id) => expect(hosts(root, id)).toHaveLength(0));
      expect(texts(root).some((t) => t.startsWith('Children'))).toBe(false);
    });

    it('no photo: solid initials of the first and last word', async () => {
      const person = { ...OTHERS, name: 'Ibrahim Yusuf Nasser' };
      const root = await drawBranch(modelOf([person]));
      const circle = rowNamed(root, 'Ibrahim Nasser') || rowsOf(root)[0];
      const [c] = hosts(circle, 'initials-circle');
      expect(styleOf(c).backgroundColor).toBe(screenStyleColours(colourLook).te.filledPill);
      expect(styleOf(c).borderWidth).toBeUndefined();
      expect(circle.findAllByType(Text).map(textOf)).toContain('IN');
    });

    it('no year: the line is left out and nothing is invented', async () => {
      const root = await drawBranch(modelOf([{ ...OTHERS, spouse: null, children: [kid('k', 'Kid Lone')] }]));
      expect(rowsOf(root)).toHaveLength(2);
      rowsOf(root).forEach((r) => expect(hosts(r, 'new-person-lines')).toHaveLength(0));
      expect(texts(root).some((t) => /Born|died|Died/.test(t))).toBe(false);
    });

    it('long Arabic and Latin names wrap, with the star and the dots still there and pressable', async () => {
      const head = {
        id: 'long', name: LATIN, avatar: null, linkedUserId: 'u-long', spouse: null, linksDown: false,
        children: [kid('ar', AR, { linkedUserId: 'u-ar' })],
      };
      const root = await drawBranch(modelOf([head]));
      const names = hosts(root, 'new-person-name');
      expect(names.map(textOf)).toEqual([displayName(LATIN), displayName(AR)]);
      names.forEach((n) => expect(n.props.numberOfLines).toBeUndefined());
      rowsOf(root).forEach((row) => {
        expect(hosts(row, 'star-button')).toHaveLength(1);
        expect(row.findAll((n) => n.props.testID === 'star-button' && typeof n.props.onPress === 'function' && typeof n.type !== 'string').length).toBeGreaterThan(0);
        expect(typeof dotsOf(row).props.onPress).toBe('function');
        expect(typeof pressOf(row).props.onPress).toBe('function');
      });
    });
  });

  describe('BranchGroup hairline (carried-over fix): B draws it only when something is above', () => {
    const rows = [<NewPersonRow key="a" branch name="A B" />];
    it('B: above (default) draws it; not above leaves it out; A never draws it', async () => {
      let root = await draw(<BranchGroup look="open" rows={rows} />);
      expect(hosts(root, 'new-branch-group-hairline')).toHaveLength(1);
      act(() => tree.unmount());
      root = await draw(<BranchGroup look="open" above={false} rows={rows} />);
      expect(hosts(root, 'new-branch-group-hairline')).toHaveLength(0);
      act(() => tree.unmount());
      root = await draw(<BranchGroup look="cards" above={false} rows={rows} />);
      expect(hosts(root, 'new-branch-group-hairline')).toHaveLength(0);
    });
  });
});
