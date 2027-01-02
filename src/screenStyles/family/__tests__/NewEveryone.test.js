// 088 T015: the New Everyone tab, through the real FamilyScreen. "N people", the two groups, one
// card per person with every part of FR-021, the offer link, star, three dots (only with a box),
// chevron; loading, failed, "No family yet" with its button to NewInvite; someone else's family
// ("Born Y · location"); the same book params as Classic (FR-022); the same requests as Classic.
// White and Dark.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;
const mockStar = { fn: null };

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
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => mockStar.fn }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));
jest.mock('../../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(), refreshLocalMemories: jest.fn() }));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn(), proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../../services/ProfileService', () => ({ deleteFamilyLink: jest.fn() }));

import React from 'react';
import { I18nManager, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../../../screens/FamilyScreen';
import NewFamilyView from '../NewFamilyView';
import StarButton from '../../../components/StarButton';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyOffers } from '../../../services/FamilyOfferService';
import { getFamilyAccess, getFamilyOf, getEveryone, getMemoryCounts } from '../../../services/FamilyService';
import { findFamilyLink } from '../../../services/RequestsService';
import { FamilyViewProvider } from '../../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ROWS = [
  { key: 'a', name: 'Sarah K. Naser', userId: 'u-sarah', boxId: 'b-sarah', group: 'close', relationship: 'wife', avatar: null },
  { key: 'b', name: 'Mahmoud Ali Awad', userId: 'u-dad', boxId: 'b-dad', group: 'close', relationship: 'father', note: 'Lives in Amman', avatar: null },
  { key: 'c', name: 'Hamid Naser', userId: 'u-me', boxId: 'b-me', group: 'close', relationship: null, avatar: null },
  { key: 'd', name: 'Akram Awad', userId: null, boxId: 'b-akram', group: 'close', relationship: 'brother', avatar: null },
  { key: 'e', name: 'Khalil Murar', userId: 'u-khalil', boxId: null, group: 'other', notSet: true, linkId: 'l-1', canSetRelationship: true, proposedWord: 'uncle', avatar: null },
  { key: 'f', name: 'Lone Link', userId: null, boxId: null, group: 'other', avatar: null },
];
const TREE = { people: [{ id: 'b-sarah', name: 'Sarah K. Naser' }] };

const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const hosts = (root, id) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const styleOf = (node) => StyleSheet.flatten(node.props.style);
const rowsOf = (root) => hosts(root, 'new-person-row');
const rowNamed = (root, name) => rowsOf(root).find((r) => hosts(r, 'new-person-name').some((t) => textOf(t).startsWith(name)));
const comp = (row, id) => row.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function' && typeof n.type !== 'string')[0];
const linesOf = (row) => hosts(row, 'new-person-lines').map(textOf)[0];
const byLabel = (root, label) => root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string')[0];
const press = (node) => act(async () => { node.props.onPress(); });

describe.each(['white', 'dark'])('New Everyone (%s)', (look) => {
  let tree;
  let starred;
  const colours = () => screenStyleColours(look);

  const treeState = (over = {}) => ({
    branchData: { branches: [] }, listData: { families: [] }, peopleData: TREE, unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(), ...over,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    starred = new Set(['u-sarah']);
    mockStar.fn = (userId, name, style, glyphStyle) => (userId && userId !== 'u-me'
      ? <StarButton starred={starred.has(userId)} name={name} style={style} glyphStyle={glyphStyle} onPress={() => {}} /> : null);
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState());
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue(ROWS);
    getMemoryCounts.mockResolvedValue({ 'u-sarah': 6, 'u-dad': 3, 'u-khalil': 0 });
    getFamilyOffers.mockResolvedValue([{ personId: 'u-dad', count: 2, otherCount: 0 }, { personId: 'u-khalil', count: 0, otherCount: 4 }]);
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { act(() => tree?.unmount()); tree = null; jest.restoreAllMocks(); });

  const mount = async ({ newLook = NewFamilyView, route = { name: 'FamilyHome', key: 'k-home' } } = {}) => {
    await act(async () => {
      tree = renderer.create(
        <FamilyViewProvider initialView="members">
          <FamilyScreen navigation={mockNav} route={route} newLook={newLook} />
        </FamilyViewProvider>,
      );
    });
    await flush();
    return tree.root;
  };

  describe('your own family', () => {
    // 126 T005: rewritten from "headings in capitals": sentence case, 15/20 semibold (FR-005).
    // 126 T006: rewritten from 'says "N people", then the two groups': the count is the toolbar's
    // note under "Your family" (FR-003); no count line above the groups.
    it('the toolbar note says "N people", then the two groups with their counts, headings in sentence case 15/20 semibold', async () => {
      const root = await mount();
      expect(textOf(hosts(root, 'heading-row-note')[0])).toBe('6 people');
      expect(hosts(root, 'new-everyone-total')).toHaveLength(0);
      const t = texts(root);
      expect(t).toContain('Close family · 4');
      expect(t).toContain('Other family · 2');
      for (const label of ['Close family · 4', 'Other family · 2']) {
        const heading = root.findAllByType(Text).find((n) => textOf(n) === label);
        const style = styleOf(heading);
        expect(style).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '600', color: colours().panel.text, paddingTop: 12, paddingBottom: 7 });
        expect(style.textTransform).toBeUndefined();
        expect(style.letterSpacing).toBeUndefined();
      }
      expect(styleOf(hosts(root, 'heading-row-note')[0])).toMatchObject({ fontSize: 13, lineHeight: 17, color: colours().panel.secondary });
      expect(rowsOf(root)).toHaveLength(6);
    });

    // 126 T006: rewritten to read the count in the toolbar note.
    it('one person reads "1 person"', async () => {
      getEveryone.mockResolvedValue([ROWS[0]]);
      const root = await mount();
      expect(textOf(hosts(root, 'heading-row-note')[0])).toBe('1 person');
      expect(texts(root)).not.toContain('Other family · 0');
    });

    // 126 T005: rewritten from "each card": each person is a row inside the group surface, no card per row.
    it('each row inside its group surface: name, you, "Relationship · N shared with you" (present parts only), note', async () => {
      const root = await mount();
      const surfaces = hosts(root, 'everyone-group-surface');
      for (const row of rowsOf(root)) {
        expect(surfaces.some((s) => s.findAll((x) => x === row).length)).toBe(true);
      }
      expect(hosts(hosts(root, 'new-everyone')[0], 'frame-card')).toHaveLength(0);
      expect(linesOf(rowNamed(root, 'Sarah K.'))).toBe('Wife · 6 shared with you');
      const dad = rowNamed(root, 'Mahmoud A.');
      expect(linesOf(dad)).toBe('Father · 3 shared with you');
      expect(texts(dad)).toContain('Lives in Amman');
      expect(texts(rowNamed(root, 'Hamid Naser'))).toContain('Hamid Naser (you)');
      // no count, no relationship: no second line; only the count, no relationship; "not set"
      expect(linesOf(rowNamed(root, 'Akram'))).toBe('Brother');
      expect(linesOf(rowNamed(root, 'Hamid Naser'))).toBeUndefined();
      expect(linesOf(rowNamed(root, 'Khalil'))).toBe('Relationship not set · 0 shared with you');
      const all = texts(root).join('|');
      expect(all).not.toMatch(/^·|\| ·|· \||·\s*$/);
    });

    it('a failed count request shows no number', async () => {
      getMemoryCounts.mockRejectedValue(new Error('x'));
      const root = await mount();
      expect(linesOf(rowNamed(root, 'Sarah K.'))).toBe('Wife');
      expect(texts(root).join('|')).not.toContain('shared with you');
    });

    it('the offer link is where today has it and opens FamilyOffer with today\'s params', async () => {
      const root = await mount();
      const dad = hosts(root, 'family-offer-row-u-dad');
      expect(dad).toHaveLength(1);
      expect(textOf(dad[0].findAllByType(Text)[0])).toBe('2 to share ›');
      expect(textOf(hosts(root, 'family-offer-row-u-khalil')[0].findAllByType(Text)[0])).toBe('Choose ›');
      expect(hosts(root, 'family-offer-row-u-sarah')).toHaveLength(0);
      await press(comp(root, 'family-offer-row-u-dad'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('FamilyOffer', { personId: 'u-dad', count: 2, name: 'Mahmoud' });
      expect(styleOf(hosts(root, 'family-offer-row-u-dad')[0]).minHeight).toBeGreaterThanOrEqual(44);
    });

    it('a star where today shows one (a box with an account, never yourself), filled when on', async () => {
      const root = await mount();
      const stars = (name) => hosts(rowNamed(root, name), 'star-button');
      expect(stars('Sarah K.')).toHaveLength(1);
      expect(stars('Sarah K.')[0].props.accessibilityLabel).toBe('Remove Sarah K. Naser from Favorites');
      expect(stars('Mahmoud')[0].props.accessibilityLabel).toBe('Add Mahmoud Ali Awad to Favorites');
      expect(stars('Hamid')).toHaveLength(0);
      expect(stars('Akram')).toHaveLength(0);
      expect(stars('Khalil')).toHaveLength(0);
      expect(stars('Lone')).toHaveLength(0);
      // filled when on: the starred person's star is the filled glyph and reports selected, the others the outline
      // (the glyph's size and colour are checked in "the star: filled in the accent only for a starred person …").
      expect(stars('Sarah K.')[0].props.accessibilityState).toEqual({ selected: true });
      expect(stars('Mahmoud')[0].props.accessibilityState).toEqual({ selected: false });
      expect(textOf(stars('Sarah K.')[0].findAllByType(Text)[0])).toBe('★');
      expect(textOf(stars('Mahmoud')[0].findAllByType(Text)[0])).toBe('☆');
    });

    it('three dots only with a box, chevron with a box or an account', async () => {
      const root = await mount();
      const dots = (name) => hosts(rowNamed(root, name), 'new-person-dots').length;
      expect(dots('Sarah K.')).toBe(1);
      expect(dots('Akram')).toBe(1);
      expect(dots('Khalil')).toBe(0);
      expect(dots('Lone')).toBe(0);
      const chevrons = (name) => hosts(rowNamed(root, name), 'new-person-chevron').length;
      expect(chevrons('Sarah K.')).toBe(1);
      expect(chevrons('Khalil')).toBe(1);
      expect(chevrons('Lone')).toBe(0);
      // a row with neither cannot be opened
      expect(comp(rowNamed(root, 'Lone'), 'new-person-press')).toBeUndefined();
      await act(async () => { comp(rowNamed(root, 'Sarah K.'), 'new-person-dots').props.onPress(); });
      await flush();
      expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-sarah');
    });

    // 126 T005: rewritten from "text in the text colour": names primary, details and notes secondary,
    // the offer in the accent, the star's glyph secondary or accent (FR-008–FR-010, FR-023).
    it('draws every colour from the frame: names primary, details secondary, the offer in the accent', async () => {
      const root = await mount();
      const { panel } = colours();
      const colour = (n) => styleOf(n)?.color;
      const inRows = root.findAllByType(Text).filter((n) => rowsOf(root).some((r) => r.findAll((x) => x === n).length));
      expect(inRows.length).toBeGreaterThan(0);
      for (const t of inRows) {
        expect([panel.text, panel.secondary, panel.accent]).toContain(colour(t));
      }
      for (const n of hosts(root, 'new-person-name')) expect(colour(n)).toBe(panel.text);
      for (const n of hosts(root, 'new-person-lines')) expect(colour(n)).toBe(panel.secondary);
      expect(colour(hosts(root, 'new-everyone-note')[0])).toBe(panel.secondary);
      expect(colour(hosts(root, 'family-offer-row-u-dad')[0].findAllByType(Text)[0])).toBe(panel.accent);
    });

    // 126 T007: rewritten from "selecting a row marks it selected", which only read the
    // accessibility state. It now also checks the marker on that row only, the fill `panel.selected`
    // and that there is no outline (FR-013, FR-014).
    it('selecting a row marks it selected: the marker on that row only, the panel.selected fill, no outline', async () => {
      const root = await mount();
      const { panel } = colours();
      await press(comp(rowNamed(root, 'Sarah K.'), 'new-person-press'));
      expect(comp(rowNamed(root, 'Sarah K.'), 'new-person-press').props.accessibilityState).toEqual({ selected: true });
      expect(comp(rowNamed(root, 'Mahmoud'), 'new-person-press').props.accessibilityState).toEqual({ selected: false });
      expect(hosts(root, 'new-person-marker')).toHaveLength(1);
      const sarah = rowNamed(root, 'Sarah K.');
      expect(hosts(sarah, 'new-person-marker')).toHaveLength(1);
      expect(styleOf(hosts(sarah, 'new-person-marker')[0]).backgroundColor).toBe(panel.accent);
      expect(hosts(rowNamed(root, 'Mahmoud'), 'new-person-marker')).toHaveLength(0);
      const fill = styleOf(sarah);
      expect(fill.backgroundColor).toBe(panel.selected);
      expect(fill.borderWidth).toBeUndefined();
      expect(fill.borderColor).toBeUndefined();
      const other = styleOf(rowNamed(root, 'Mahmoud'));
      expect(other?.backgroundColor).toBeUndefined();
    });

    // 126 T007 (FR-013): nothing is chosen until a row is opened; no default is invented.
    it('no marker anywhere while nothing has been opened (selectedId null)', async () => {
      const root = await mount();
      expect(rowsOf(root).length).toBeGreaterThan(0);
      expect(hosts(root, 'new-person-marker')).toHaveLength(0);
    });

    // 126 T007: the opened person leaves the list; the marker goes with them.
    it('a selectedId that is no longer in the list shows no marker', async () => {
      const root = await mount();
      await press(comp(rowNamed(root, 'Sarah K.'), 'new-person-press'));
      expect(hosts(root, 'new-person-marker')).toHaveLength(1);
      getEveryone.mockResolvedValue(ROWS.filter((r) => r.boxId !== 'b-sarah'));
      useFamilyTree.mockReturnValue(treeState({ peopleData: { people: [] } }));
      await act(async () => {
        tree.update(
          <FamilyViewProvider initialView="members">
            <FamilyScreen navigation={mockNav} route={{ name: 'FamilyHome', key: 'k-home' }} newLook={NewFamilyView} />
          </FamilyViewProvider>,
        );
      });
      await flush();
      expect(rowNamed(tree.root, 'Sarah K.')).toBeUndefined();
      expect(rowsOf(tree.root).length).toBeGreaterThan(0);
      expect(hosts(tree.root, 'new-person-marker')).toHaveLength(0);
    });

    // 126 T007 (FR-022): the marker sits on the logical start edge, so it mirrors in right-to-left.
    it('under right-to-left the marker uses start, never left or right', async () => {
      const was = I18nManager.isRTL;
      try {
        I18nManager.isRTL = true;
        const root = await mount();
        await press(comp(rowNamed(root, 'Sarah K.'), 'new-person-press'));
        const s = styleOf(hosts(root, 'new-person-marker')[0]);
        expect(s.start).toBe(4);
        expect(s.left).toBeUndefined();
        expect(s.right).toBeUndefined();
      } finally {
        I18nManager.isRTL = was;
      }
    });

    it('rows are read once, with the same requests as Classic', async () => {
      await mount({ newLook: null });
      const classic = [getEveryone.mock.calls.length, getMemoryCounts.mock.calls.length, getFamilyOffers.mock.calls.length];
      act(() => tree.unmount());
      jest.clearAllMocks();
      await mount();
      // 088 T016: New draws the offer cards too (`useOfferCards`), so New makes exactly Classic's requests.
      expect(classic[0]).toBe(2);
      expect([getEveryone.mock.calls.length, getMemoryCounts.mock.calls.length, getFamilyOffers.mock.calls.length]).toEqual(classic);
      expect(getEveryone).toHaveBeenCalledWith('tok');
    });

    it('rows are not read while Branch shows: New reads exactly what Classic reads on Branch', async () => {
      const onBranch = async (newLook) => {
        await act(async () => {
          tree = renderer.create(
            <FamilyViewProvider initialView="me">
              <FamilyScreen navigation={mockNav} route={{ name: 'FamilyHome', key: 'k-home' }} newLook={newLook} />
            </FamilyViewProvider>,
          );
        });
        await flush();
        const calls = [getEveryone.mock.calls.length, getMemoryCounts.mock.calls.length];
        act(() => tree.unmount());
        tree = null;
        jest.clearAllMocks();
        return calls;
      };
      const classic = await onBranch(null);
      // Classic's only Branch read is the offer cards' names; the rows (counts) are not read.
      expect(classic[1]).toBe(0);
      expect(await onBranch(NewFamilyView)).toEqual(classic);
    });
  });

  describe('the group surface (126 T005)', () => {
    const seqOf = (surface) => surface.findAll((n) => typeof n.type === 'string'
      && (n.props.testID === 'new-person-row' || n.props.testID === 'everyone-divider')).map((n) => n.props.testID);

    it('one surface per visible group: card fill, 1pt line border, radius 12, clipped, no shadow', async () => {
      const root = await mount();
      const { panel } = colours();
      const surfaces = hosts(root, 'everyone-group-surface');
      expect(surfaces).toHaveLength(2);
      for (const s of surfaces) {
        const style = styleOf(s);
        expect(style).toMatchObject({
          backgroundColor: panel.card[0], borderWidth: 1, borderColor: panel.line, borderRadius: 12, overflow: 'hidden', marginBottom: 4,
        });
        expect(style.elevation).toBeUndefined();
        expect(style.shadowOpacity).toBeUndefined();
        expect(style.shadowColor).toBeUndefined();
      }
      expect(hosts(surfaces[0], 'new-person-row')).toHaveLength(4);
      expect(hosts(surfaces[1], 'new-person-row')).toHaveLength(2);
    });

    it('only one surface when only one group exists', async () => {
      getEveryone.mockResolvedValue(ROWS.slice(0, 2));
      const root = await mount();
      expect(hosts(root, 'everyone-group-surface')).toHaveLength(1);
      expect(texts(root)).not.toContain('Other family · 0');
    });

    it('dividers only between people: people − 1, none after the last, inset 12, hairline in the line colour', async () => {
      const root = await mount();
      const [close, other] = hosts(root, 'everyone-group-surface');
      expect(seqOf(close)).toEqual(['new-person-row', 'everyone-divider', 'new-person-row', 'everyone-divider', 'new-person-row', 'everyone-divider', 'new-person-row']);
      expect(seqOf(other)).toEqual(['new-person-row', 'everyone-divider', 'new-person-row']);
      for (const d of hosts(root, 'everyone-divider')) {
        expect(styleOf(d)).toMatchObject({ height: StyleSheet.hairlineWidth, backgroundColor: colours().panel.line, marginHorizontal: 12 });
      }
    });

    it('no divider in a one-person group', async () => {
      getEveryone.mockResolvedValue([ROWS[0], ROWS[4]]);
      const root = await mount();
      expect(hosts(root, 'everyone-group-surface')).toHaveLength(2);
      expect(hosts(root, 'everyone-divider')).toHaveLength(0);
    });

    it('a large list: 30 people give 30 rows and 29 dividers', async () => {
      const many = Array.from({ length: 30 }, (_, i) => ({
        key: `k${i}`, name: `Person ${i}`, userId: `u-${i}`, boxId: `b-${i}`, group: 'close', relationship: 'cousin', avatar: null,
      }));
      getEveryone.mockResolvedValue(many);
      getMemoryCounts.mockResolvedValue({});
      getFamilyOffers.mockResolvedValue([]);
      const root = await mount();
      expect(hosts(root, 'everyone-group-surface')).toHaveLength(1);
      expect(rowsOf(root)).toHaveLength(30);
      expect(hosts(root, 'everyone-divider')).toHaveLength(29);
    });

    it('rows take the everyone sizes: circle 38, 16/21 names, 13/17 details, 64 high, padded 8 and start 12, gap 8', async () => {
      const root = await mount();
      const sarah = rowNamed(root, 'Sarah K.');
      expect(styleOf(hosts(sarah, 'initials-circle')[0])).toMatchObject({ width: 38, height: 38, borderRadius: 19 });
      expect(styleOf(hosts(sarah, 'new-person-name')[0])).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600' });
      expect(styleOf(hosts(sarah, 'new-person-lines')[0])).toMatchObject({ fontSize: 13, lineHeight: 17 });
      expect(hosts(sarah, 'new-person-lines')[0].props.numberOfLines).toBeUndefined();
      expect(hosts(sarah, 'new-person-name')[0].props.numberOfLines).toBeUndefined();
      const main = styleOf(hosts(sarah, 'new-person-press')[0]);
      expect(main).toMatchObject({ minHeight: 64, paddingVertical: 8, paddingStart: 12, paddingEnd: 0, gap: 8, minWidth: 0 });
      expect(main.left).toBeUndefined();
      expect(main.paddingLeft).toBeUndefined();
      const note = styleOf(hosts(root, 'new-everyone-note')[0]);
      expect(note).toMatchObject({ fontSize: 13, lineHeight: 17 });
    });

    // 126 final review fix 7: rewritten. Both platforms wrap at the same row width: the basis is set
    // against the iOS 44 control band (Android's three 48 targets take 12 from the name minimum), and
    // the name minimum scales with the system text size. At normal text here (fontScale 1).
    it('the trailing band wraps below when the name column would be under 96 (FR-021)', async () => {
      const dims = jest.spyOn(require('react-native').Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
      let root;
      try { root = await mount(); } finally { dims.mockRestore(); }
      const sarah = rowNamed(root, 'Sarah K.');
      // start 12 + circle 38 + gap 8 + 96 for the name (less 3 x 4 on Android): below that, Yoga moves the star, dots and chevron to a new line.
      const extra = require('react-native').Platform.OS === 'android' ? 3 * (48 - 44) : 0;
      expect(styleOf(hosts(sarah, 'new-person-press')[0])).toMatchObject({ flex: 1, flexBasis: 12 + 38 + 8 + 96 - extra });
      let band = hosts(sarah, 'new-person-press')[0].parent;
      while (typeof band.type !== 'string') band = band.parent;
      expect(styleOf(band)).toMatchObject({ flexWrap: 'wrap', justifyContent: 'flex-end' });
      const target = require('react-native').Platform.OS === 'android' ? 48 : 44;
      expect(styleOf(hosts(sarah, 'new-person-dots')[0])).toMatchObject({ width: target, height: target });
    });

    it('the star: filled in the accent only for a starred person, otherwise an outline in secondary, 20', async () => {
      const root = await mount();
      const { panel } = colours();
      const glyph = (name) => hosts(rowNamed(root, name), 'star-button')[0].findAllByType(Text)[0];
      expect(textOf(glyph('Sarah K.'))).toBe('★');
      expect(styleOf(glyph('Sarah K.'))).toMatchObject({ fontSize: 20, color: panel.accent });
      expect(textOf(glyph('Mahmoud'))).toBe('☆');
      expect(styleOf(glyph('Mahmoud'))).toMatchObject({ fontSize: 20, color: panel.secondary });
    });

    it('the offer line: only where today gives one, on its own line, 14/19 semibold accent, its press only chooses', async () => {
      const root = await mount();
      expect(hosts(root, 'family-offer-row-u-dad')).toHaveLength(1);
      expect(hosts(root, 'family-offer-row-u-khalil')).toHaveLength(1);
      for (const id of ['u-sarah', 'u-me', 'null']) expect(hosts(root, `family-offer-row-${id}`)).toHaveLength(0);
      const offer = hosts(root, 'family-offer-row-u-dad')[0];
      // its own line, under the row's main area (in the children, not the pressable row)
      const dad = rowNamed(root, 'Mahmoud A.');
      expect(hosts(dad, 'new-person-actions')[0].findAll((x) => x === offer)).toHaveLength(1);
      expect(hosts(dad, 'new-person-press')[0].findAll((x) => x === offer)).toHaveLength(0);
      expect(styleOf(offer)).toMatchObject({ paddingStart: 46, alignItems: 'flex-start', minHeight: 44 });
      expect(styleOf(offer).borderWidth).toBeUndefined();
      expect(styleOf(offer).backgroundColor).toBeUndefined();
      expect(styleOf(offer.findAllByType(Text)[0])).toMatchObject({ fontSize: 14, lineHeight: 19, fontWeight: '600', color: colours().panel.accent });
      await press(comp(root, 'family-offer-row-u-dad'));
      expect(mockNav.navigate).toHaveBeenCalledTimes(1);
      expect(mockNav.navigate).toHaveBeenLastCalledWith('FamilyOffer', expect.objectContaining({ personId: 'u-dad' }));
      expect(mockNav.push).not.toHaveBeenCalled();
    });

    it('the offer line keeps a full target (44 iOS / 48 Android) and never overlaps the row (SC-005)', async () => {
      const { Platform } = require('react-native');
      const original = Platform.OS;
      try {
        for (const [os, target] of [['ios', 44], ['android', 48]]) {
          Platform.OS = os;
          const root = await mount();
          const offer = hosts(root, 'family-offer-row-u-dad')[0];
          const style = styleOf(offer);
          expect(style.minHeight).toBe(target);
          for (const key of ['margin', 'marginTop', 'marginVertical', 'marginBottom']) {
            expect(style[key] ?? 0).toBeGreaterThanOrEqual(0);
          }
          const wrapper = hosts(rowNamed(root, 'Mahmoud A.'), 'new-person-actions')[0];
          const ws = styleOf(wrapper);
          for (const key of ['margin', 'marginTop', 'marginVertical', 'marginBottom']) {
            expect(ws[key] ?? 0).toBeGreaterThanOrEqual(0);
          }
          act(() => tree.unmount());
          tree = null;
        }
      } finally {
        Platform.OS = original;
      }
    });

    it('the star and the dots do not open the row', async () => {
      const root = await mount();
      const star = rowNamed(root, 'Sarah K.').findAll((n) => n.props.testID === 'star-button' && typeof n.props.onPress === 'function')[0];
      await act(async () => { star.props.onPress(); });
      await act(async () => { comp(rowNamed(root, 'Sarah K.'), 'new-person-dots').props.onPress(); });
      await flush();
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(mockNav.push).not.toHaveBeenCalled();
    });
  });

  // 126 T009 (FR-015–FR-017): ⋮ on an Everyone row opens the bottom sheet with today's actions.
  describe('the ⋮ sheet (126 T009)', () => {
    const { Ionicons } = require('@expo/vector-icons');
    const { Modal } = require('react-native');
    const sheetOf = (root) => hosts(root, 'everyone-actions-sheet')[0];
    const actionRows = (node) => node.findAll((n) => typeof n.type === 'string' && /^person-actions-row-[a-zA-Z]+$/.test(n.props.testID || ''));
    const openSheet = async (root, name) => {
      await act(async () => { comp(rowNamed(root, name), 'new-person-dots').props.onPress(); });
      await flush();
    };
    const inSheet = (root, id) => sheetOf(root).findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function'
      && typeof n.type !== 'string')[0];

    beforeEach(() => {
      findFamilyLink.mockImplementation(async (userId) => (userId === 'u-sarah' ? { id: 'l-sarah', proposedRelationship: 'Spouse' } : null));
    });

    it('⋮ on Sarah opens the sheet with her name and an icon by each action, and does not open the Journal', async () => {
      const root = await mount();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      await openSheet(root, 'Sarah K.');
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(1);
      const sheet = sheetOf(root);
      expect(texts(sheet)).toContain('Sarah K. Naser');
      const rows = actionRows(sheet);
      expect(rows.map((r) => r.props.testID.replace('person-actions-row-', ''))).toEqual(['viewProfile', 'showFamily', 'changeWord', 'removeFamily', 'block']);
      const icons = {
        viewProfile: 'person-circle-outline', showFamily: 'people-outline', changeWord: 'pricetag-outline', removeFamily: 'person-remove-outline', block: 'ban-outline',
      };
      for (const r of rows) {
        const kind = r.props.testID.replace('person-actions-row-', '');
        expect(r.parent.findAllByType(Ionicons).map((i) => i.props.name)).toEqual([icons[kind]]);
      }
      expect(inSheet(root, 'person-actions-cancel')).toBeTruthy();
      // Nothing is drawn inline under the row on Everyone.
      expect(hosts(rowNamed(root, 'Sarah K.'), 'person-actions')).toHaveLength(0);
      expect(hosts(root, 'person-actions')).toHaveLength(1);
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(mockNav.push).not.toHaveBeenCalled();
    });

    it.each([
      ['Cancel', (root) => inSheet(root, 'person-actions-cancel').props.onPress()],
      ['the backdrop', (root) => comp(root, 'everyone-actions-sheet-backdrop').props.onPress()],
      ['Android Back (onRequestClose)', (root) => root.findAllByType(Modal)[0].props.onRequestClose()],
    ])('%s closes it with no action handler called', async (_l, close) => {
      const { block } = require('../../../services/RequestsService');
      const root = await mount();
      await openSheet(root, 'Sarah K.');
      await act(async () => { close(root); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      expect(hosts(root, 'person-actions')).toHaveLength(0);
      expect(block).not.toHaveBeenCalled();
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(mockNav.push).not.toHaveBeenCalled();
      // It opens again from the same dots.
      await openSheet(root, 'Sarah K.');
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(1);
    });

    it('Remove inside the sheet shows today\'s two choices there', async () => {
      const root = await mount();
      await openSheet(root, 'Sarah K.');
      await act(async () => { inSheet(root, 'person-actions-row-removeFamily').props.onPress(); });
      await flush();
      const sheet = sheetOf(root);
      expect(hosts(sheet, 'inline-remove')).toHaveLength(1);
      expect(hosts(sheet, 'inline-remove-wrong')).toHaveLength(1);
      expect(hosts(sheet, 'inline-remove-ended')).toHaveLength(1);
      expect(hosts(rowNamed(root, 'Sarah K.'), 'inline-remove')).toHaveLength(0);
    });

    it('finishing an action closes the sheet as today\'s panel closes (Block, then View profile)', async () => {
      const { block } = require('../../../services/RequestsService');
      block.mockResolvedValue(undefined);
      const root = await mount();
      await openSheet(root, 'Sarah K.');
      await act(async () => { inSheet(root, 'person-actions-row-block').props.onPress(); });
      await flush();
      expect(hosts(sheetOf(root), 'inline-block')).toHaveLength(1);
      await act(async () => { inSheet(root, 'inline-block-confirm').props.onPress(); });
      await flush();
      expect(block).toHaveBeenCalledWith('u-sarah', 'tok');
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);

      await openSheet(root, 'Sarah K.');
      await act(async () => { inSheet(root, 'person-actions-row-viewProfile').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      expect(mockNav.navigate.mock.calls.length + mockNav.push.mock.calls.length).toBe(1);
    });

    // 126 T009 fix 1: walk through the other actions in the sheet (Independent Test).
    it('Change my word: its steps are in the sheet, the own-word field keeps the keyboard settings; Ask, then Withdraw closes it', async () => {
      const { proposeWord, withdrawProposal } = require('../../../services/RequestsService');
      const { ScrollView } = require('react-native');
      proposeWord.mockResolvedValue(undefined);
      withdrawProposal.mockResolvedValue(undefined);
      // A link with no word waiting, so today's word list shows.
      findFamilyLink.mockImplementation(async (userId) => (userId === 'u-sarah' ? { id: 'l-sarah' } : null));
      const root = await mount();
      await openSheet(root, 'Sarah K.');
      await act(async () => { inSheet(root, 'person-actions-row-changeWord').props.onPress(); });
      await flush();
      expect(hosts(sheetOf(root), 'inline-change-word')).toHaveLength(1);
      expect(hosts(rowNamed(root, 'Sarah K.'), 'inline-change-word')).toHaveLength(0);
      // "Something else": the field is in the sheet's list, which keeps taps and moves above the keyboard.
      await act(async () => { inSheet(root, 'inline-word-option-else').props.onPress(); });
      const field = hosts(sheetOf(root), 'inline-word-own')[0];
      expect(field).toBeTruthy();
      let scroll = field.parent;
      while (scroll && scroll.type !== ScrollView) scroll = scroll.parent;
      expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
      expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
      // Today's word list: pick the first word and ask.
      const first = sheetOf(root).findAll((n) => /^inline-word-option-/.test(n.props.testID || '') && typeof n.props.onPress === 'function'
        && typeof n.type !== 'string')[0];
      await act(async () => { first.props.onPress(); });
      await act(async () => { inSheet(root, 'inline-word-ask').props.onPress(); });
      await flush();
      expect(proposeWord).toHaveBeenCalledTimes(1);
      expect(proposeWord.mock.calls[0][0]).toBe('l-sarah');
      expect(hosts(sheetOf(root), 'inline-word-waiting')).toHaveLength(1);
      await act(async () => { inSheet(root, 'inline-word-withdraw').props.onPress(); });
      await flush();
      expect(withdrawProposal).toHaveBeenCalledWith('l-sarah', 'tok');
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
    });

    it('Show family closes the sheet and goes where today goes (one navigation)', async () => {
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-sarah', ownerName: 'Sarah K. Naser', sharedAs: null, members: [],
        branch: { branches: [] }, list: { families: [] }, people: { people: [] }, truncated: false,
      });
      const root = await mount();
      await openSheet(root, 'Sarah K.');
      await act(async () => { inSheet(root, 'person-actions-row-showFamily').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      expect(mockNav.navigate.mock.calls.length + mockNav.push.mock.calls.length).toBe(1);
    });

    it("View details for a person with no account: today's content in the sheet, and Close closes it", async () => {
      const root = await mount();
      await openSheet(root, 'Akram');
      await act(async () => { inSheet(root, 'person-actions-row-viewDetails').props.onPress(); });
      await flush();
      const details = hosts(sheetOf(root), 'person-actions-details');
      expect(details).toHaveLength(1);
      expect(textOf(hosts(details[0], 'person-actions-details-recorded-by')[0])).toBe('Recorded by Hamid');
      await act(async () => { inSheet(root, 'person-actions-details-close').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      expect(mockNav.navigate).not.toHaveBeenCalled();
    });

    it('Remove (End the connection): the same request, "Removed." in the sheet, and Done closes it with the follow-up', async () => {
      const { deleteFamilyLink } = require('../../../services/ProfileService');
      deleteFamilyLink.mockResolvedValue({ stillConnected: null });
      const state = treeState();
      useFamilyTree.mockReturnValue(state);
      const root = await mount();
      await openSheet(root, 'Sarah K.');
      await act(async () => { inSheet(root, 'person-actions-row-removeFamily').props.onPress(); });
      await act(async () => { inSheet(root, 'inline-remove-ended').props.onPress(); });
      await flush();
      expect(deleteFamilyLink).toHaveBeenCalledWith('tok', 'l-sarah', 'ended');
      expect(hosts(sheetOf(root), 'inline-remove-done')).toHaveLength(1);
      expect(state.refresh).not.toHaveBeenCalled();
      await act(async () => { inSheet(root, 'inline-remove-done-button').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      expect(state.refresh).toHaveBeenCalledTimes(1);
    });
  });

  describe('states', () => {
    it('loading', async () => {
      getEveryone.mockReturnValue(new Promise(() => {}));
      const root = await mount();
      expect(texts(root)).toContain('Loading your family…');
      expect(rowsOf(root)).toHaveLength(0);
    });

    it('failed, with today\'s text and a retry that reads again', async () => {
      getEveryone.mockRejectedValueOnce(new Error('x'));
      const root = await mount();
      expect(texts(root)).toContain("Couldn't load your family");
      const before = getEveryone.mock.calls.length; // the rows' read and, as in Classic, the offer cards'
      await press(byLabel(root, 'Try again'));
      await flush();
      expect(getEveryone).toHaveBeenCalledTimes(before + 1);
      expect(rowsOf(root)).toHaveLength(6);
    });

    it('empty: "No family yet", its hint, and "Add a family member" to NewInvite', async () => {
      getEveryone.mockResolvedValue([]);
      const root = await mount();
      const t = texts(root);
      expect(t).toContain('No family yet');
      expect(t).toContain('When you and a relative confirm a link, they appear here.');
      await press(byLabel(root, 'Add a family member'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewInvite', { kind: 'family' });
      expect(hosts(root, 'new-everyone-total')).toHaveLength(0);
    });

    // 126 final review fix 4 (FR-003): the toolbar's count note shows only with people in the list.
    it('loading, failed and empty show no toolbar note; after a retry that finds people, the count shows', async () => {
      getEveryone.mockReturnValue(new Promise(() => {}));
      let root = await mount();
      expect(texts(root)).toContain('Loading your family…');
      expect(hosts(root, 'heading-row-note')).toHaveLength(0);
      act(() => tree.unmount());

      getEveryone.mockReset();
      getEveryone.mockResolvedValue([]);
      root = await mount();
      expect(texts(root)).toContain('No family yet');
      expect(hosts(root, 'heading-row-note')).toHaveLength(0);
      act(() => tree.unmount());

      getEveryone.mockReset();
      getEveryone.mockRejectedValueOnce(new Error('x'));
      getEveryone.mockResolvedValue(ROWS);
      root = await mount();
      expect(texts(root)).toContain("Couldn't load your family");
      expect(hosts(root, 'heading-row-note')).toHaveLength(0);
      await press(byLabel(root, 'Try again'));
      await flush();
      expect(textOf(hosts(root, 'heading-row-note')[0])).toBe('6 people');
    });
  });

  describe("someone else's family", () => {
    const route = { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } };
    const PEOPLE = {
      people: [
        { id: 'o', name: 'Omar Awad', birthYear: 1970, location: 'Amman', avatar: null, linkedUserId: 'u-omar', isMe: false },
        { id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true },
        { id: 'z', name: 'Zed Awad', avatar: null, linkedUserId: null },
        { id: 'y', name: 'Yara Awad', location: 'Doha', avatar: null, linkedUserId: 'u-yara' },
      ],
    };
    beforeEach(() => {
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [] }, list: { families: [] }, people: PEOPLE, truncated: false,
      });
    });

    it('the same cards with "Born Y · location", today\'s star, dots and chevron, none on yourself', async () => {
      const root = await mount({ route });
      expect(getEveryone).not.toHaveBeenCalled();
      expect(hosts(root, 'new-everyone-total')).toHaveLength(0);
      expect(linesOf(rowNamed(root, 'Omar'))).toBe('Born 1970 · Amman');
      expect(linesOf(rowNamed(root, 'Hamid'))).toBe('Born 1994');
      expect(linesOf(rowNamed(root, 'Zed'))).toBeUndefined();
      expect(linesOf(rowNamed(root, 'Yara'))).toBe('Doha');
      expect(texts(rowNamed(root, 'Hamid'))).toContain('Hamid Naser (you)');
      const me = rowNamed(root, 'Hamid');
      expect(hosts(me, 'star-button')).toHaveLength(0);
      expect(hosts(me, 'new-person-dots')).toHaveLength(0);
      expect(hosts(me, 'new-person-chevron')).toHaveLength(1);
      const omar = rowNamed(root, 'Omar');
      expect(hosts(omar, 'star-button')).toHaveLength(1);
      expect(hosts(omar, 'new-person-dots')).toHaveLength(1);
      expect(hosts(omar, 'new-person-chevron')).toHaveLength(1);
      // 126 T010 (FR-012): one surface, a divider between people only, and the ⋮ opens the sheet.
      expect(hosts(root, 'everyone-group-surface')).toHaveLength(1);
      expect(hosts(root, 'everyone-divider')).toHaveLength(PEOPLE.people.length - 1);
      await act(async () => { comp(omar, 'new-person-dots').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(1);
    });

    it('opens a person from the tree with the same params as Classic, through their family', async () => {
      const taps = async (newLook) => {
        const root = await mount({ newLook, route });
        for (const [name, full] of [['Omar', 'Omar Awad'], ['Hamid', 'Hamid Naser'], ['Zed', 'Zed Awad']]) {
          const target = newLook
            ? comp(rowNamed(root, name), 'new-person-press')
            : root.findAll((n) => typeof n.props.onPress === 'function' && n.props.activeOpacity === 0.7 && n.findAllByType(Text).some((t) => textOf(t).startsWith(full)))
              .slice(-1)[0];
          await act(async () => { target.props.onPress(); });
        }
        const calls = mockNav.navigate.mock.calls.slice();
        act(() => tree.unmount());
        tree = null;
        mockNav.navigate.mockClear();
        return calls;
      };
      const classic = await taps(null);
      const fresh = await taps(NewFamilyView);
      expect(classic).toHaveLength(3);
      expect(classic[0][1]).toHaveProperty('treeOwnerId', 'u-omar');
      expect(fresh).toEqual(classic);
    });

    // 126 T009 (FR-015): someone else's family takes the same sheet, nothing inline.
    it('⋮ on a person opens the sheet with their name; the backdrop closes it', async () => {
      const root = await mount({ route });
      await act(async () => { comp(rowNamed(root, 'Omar'), 'new-person-dots').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(1);
      const sheet = hosts(root, 'everyone-actions-sheet')[0];
      expect(texts(sheet)).toContain('Omar Awad');
      expect(hosts(sheet, 'person-actions')).toHaveLength(1);
      expect(hosts(rowNamed(root, 'Omar'), 'person-actions')).toHaveLength(0);
      await act(async () => { comp(root, 'everyone-actions-sheet-backdrop').props.onPress(); });
      await flush();
      expect(hosts(root, 'everyone-actions-sheet-modal')).toHaveLength(0);
      expect(mockNav.navigate).not.toHaveBeenCalled();
    });

    it('loading and the notice are today\'s', async () => {
      getFamilyOf.mockReturnValue(new Promise(() => {}));
      const root = await mount({ route });
      expect(texts(root)).toContain("Loading Omar's family…");
    });

    it('a tree with nobody says "No family recorded yet"', async () => {
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [] }, list: { families: [] }, people: { people: [] }, truncated: false,
      });
      const root = await mount({ route });
      expect(texts(root)).toContain('No family recorded yet');
    });
  });

  describe('the same books as Classic (FR-022)', () => {
    const tapAll = async (newLook) => {
      const root = await mount({ newLook });
      for (const row of ROWS) {
        const label = row.name;
        const target = newLook
          ? comp(rowNamed(root, label.split(' ')[0]), 'new-person-press')
          : comp(root, `everyone-row-${row.key}`);
        if (!target) continue; // not openable
        await act(async () => { target.props.onPress(); });
      }
      const calls = mockNav.navigate.mock.calls.slice();
      act(() => tree.unmount());
      tree = null;
      mockNav.navigate.mockClear();
      return calls;
    };

    it('every row opens the same book with the same params, set-relationship and not-in-tree included', async () => {
      const classic = await tapAll(null);
      const fresh = await tapAll(NewFamilyView);
      // Lone Link has neither a box nor an account: no tap in either.
      expect(classic).toHaveLength(5);
      expect(classic.find(([, p]) => p.relationshipNotSet)[1]).toMatchObject({ notInTree: true, linkId: 'l-1', canSetRelationship: true, proposedWord: 'uncle' });
      expect(fresh).toEqual(classic);
    });
  });
});

// 126 final review fix 7 (FR-021): the row's basis on both platforms at a 320 phone's 294 surface.
describe('126 final fix 7 useEveryoneSizes row basis', () => {
  const { Platform, Dimensions } = require('react-native');
  const { useEveryoneSizes } = require('../NewEveryone');
  const original = Platform.OS;
  let dims;
  const basisAt = (os, fontScale) => {
    Platform.OS = os;
    dims.mockReturnValue({ width: 320, height: 640, scale: 2, fontScale });
    let sizes;
    function Probe() { sizes = useEveryoneSizes(); return null; }
    let tree;
    act(() => { tree = renderer.create(<Probe />); });
    act(() => tree.unmount());
    return sizes;
  };
  beforeEach(() => { mockLook = 'white'; dims = jest.spyOn(Dimensions, 'get'); });
  afterEach(() => { Platform.OS = original; dims.mockRestore(); });

  it.each([['ios', 44, 154], ['android', 48, 142]])('at normal text on %s the controls stay inline on a 294 surface', (os, target, basis) => {
    const sizes = basisAt(os, 1);
    expect(sizes.target).toBe(target);
    expect(sizes.rowStyle.flexBasis).toBe(basis);
    // The surface of a 320 phone is 294; the three controls take 3 x target; what is left fits the basis.
    expect(294 - 3 * target).toBeGreaterThanOrEqual(sizes.rowStyle.flexBasis);
  });

  it.each(['ios', 'android'])('on %s the basis grows with the text size (the name minimum scales)', (os) => {
    const normal = basisAt(os, 1).rowStyle.flexBasis;
    const large = basisAt(os, 1.5).rowStyle.flexBasis;
    expect(large - normal).toBe(96 * 0.5);
    // At large text the band drops below on a 320 phone before the name column gets narrow.
    const target = os === 'android' ? 48 : 44;
    expect(294 - 3 * target).toBeLessThan(large);
  });
});
