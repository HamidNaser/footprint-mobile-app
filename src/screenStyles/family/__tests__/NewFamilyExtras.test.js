// 088 T016: everything else on today's Family screen, kept in the New look (FR-006, FR-020), through
// the real FamilyScreen: offers and their load error, join notices, the family notice, the cut-short
// note, people placed by a word and the "probably" answers, the unplaced card and link-missing line,
// and someone else's family (no heading row, ViewingBar, loading). White and Dark; same requests as Classic.
jest.setTimeout(30000);

let mockLook = 'white';
const mockCover = '#0066ad';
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
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn(), clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => mockStar.fn }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => null }));
jest.mock('../../../services/FamilyOfferService', () => ({
  getFamilyOffers: jest.fn(), refreshLocalMemories: jest.fn(), shareAll: jest.fn(), shareSome: jest.fn(), dismissOffer: jest.fn(),
}));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(), answerProbable: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../../../screens/FamilyScreen';
import NewFamilyView from '../NewFamilyView';
import StarButton from '../../../components/StarButton';
import { screenStyleColours } from '../../../theme/screenStyleColours';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyOffers, shareAll, dismissOffer } from '../../../services/FamilyOfferService';
import { getFamilyAccess, getFamilyOf, getEveryone, getMemoryCounts, getJoins, answerProbable } from '../../../services/FamilyService';
import { findFamilyLink } from '../../../services/RequestsService';
import { FamilyViewProvider } from '../../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ROWS = [
  { key: 'a', name: 'Sarah K. Naser', userId: 'u-sarah', boxId: 'b-sarah', group: 'close', relationship: 'wife', avatar: null },
  { key: 'b', name: 'Mahmoud Ali Awad', userId: 'u-dad', boxId: 'b-dad', group: 'close', relationship: 'father', avatar: null },
];
const BYWORD = [
  { id: 'p1', name: 'Zaid Khalil Awad', birthYear: 1950, avatar: null, probable: { word: 'AuntOrUncle', viaName: 'Omar' } },
  { id: 'p2', name: 'Rana Awad', avatar: null, probable: { word: 'sister', viaName: null } },
  { id: 'w1', name: 'Nour Awad', relationWord: 'cousin', avatar: null, linkedUserId: 'u-nour' },
];
const UNPLACED = [
  { id: 'x1', name: 'Hand Made', addedByHand: true, ownerId: 'u-me', avatar: null },
  { id: 'x2', name: 'Has Account', hasAccount: true, linkedUserId: 'u-acc', avatar: null },
  { id: 'x3', name: 'Someone Elses', addedByHand: true, ownerId: 'u-other', avatar: null },
];

const flush = () => act(async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const hosts = (root, id) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const styleOf = (node) => StyleSheet.flatten(node.props.style);
const comp = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function' && typeof n.type !== 'string')[0];
const byLabel = (root, label) => root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string')[0];
const press = (node) => act(async () => { node.props.onPress(); });
const rowNamed = (root, name) => hosts(root, 'new-person-row').find((r) => hosts(r, 'new-person-name').some((t) => textOf(t).startsWith(name)));

describe.each(['white', 'dark'])('New Family, everything else kept (%s)', (look) => {
  let tree;
  const colours = () => screenStyleColours(look, mockCover);

  const treeState = (over = {}) => ({
    branchData: { branches: [], byWord: [] }, listData: { families: [] }, peopleData: { people: [] }, unplacedData: [], truncated: false,
    isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(), ...over,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockStar.fn = () => null;
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState());
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue(ROWS);
    getMemoryCounts.mockResolvedValue({});
    getJoins.mockResolvedValue([]);
    getFamilyOffers.mockResolvedValue([]);
    answerProbable.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { act(() => tree?.unmount()); tree = null; jest.restoreAllMocks(); });

  const mount = async ({ newLook = NewFamilyView, route = { name: 'FamilyHome', key: 'k-home' }, view = 'me' } = {}) => {
    await act(async () => {
      tree = renderer.create(
        <FamilyViewProvider initialView={view}>
          <FamilyScreen navigation={mockNav} route={route} newLook={newLook} />
        </FamilyViewProvider>,
      );
    });
    await flush();
    return tree.root;
  };

  describe('offers', () => {
    const OFFERS = [{ personId: 'u-dad', count: 2, otherCount: 0 }];

    it('shows the card with today\'s words and buttons, on Branch and on Everyone', async () => {
      getFamilyOffers.mockResolvedValue(OFFERS);
      for (const view of ['me', 'members']) {
        const root = await mount({ view });
        expect(texts(root)).toContain("Mahmoud doesn't have 2 memories you shared with Family.");
        expect(texts(root)).toEqual(expect.arrayContaining(['Share all 2', 'Choose', 'No thanks']));
        act(() => tree.unmount());
        tree = null;
      }
    });

    it('draws the card in the frame colours', async () => {
      getFamilyOffers.mockResolvedValue(OFFERS);
      const root = await mount();
      const words = root.findAllByType(Text).find((n) => textOf(n).startsWith("Mahmoud doesn't"));
      expect(styleOf(words).color).toBe(colours().panel.text);
      expect(hosts(root, 'new-offer-cards')).toHaveLength(1);
    });

    it('Choose opens FamilyOffer with today\'s params; Share all and No thanks make today\'s requests', async () => {
      getFamilyOffers.mockResolvedValue(OFFERS);
      shareAll.mockResolvedValue({ shared: 2, failedIds: [] });
      dismissOffer.mockResolvedValue(undefined);
      let root = await mount();
      await press(comp(root, 'family-offer-choose'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('FamilyOffer', { personId: 'u-dad', count: 2, name: 'Mahmoud' });
      await press(comp(root, 'family-offer-share-all'));
      await flush();
      expect(shareAll).toHaveBeenCalledWith('u-dad', 'tok');
      expect(texts(root)).toContain('Shared 2 memories with Mahmoud.');
      expect(comp(root, 'family-offer-done')).toBeDefined();
      act(() => tree.unmount());
      root = await mount();
      await press(comp(root, 'family-offer-dismiss'));
      await flush();
      expect(dismissOffer).toHaveBeenCalledWith('u-dad', 'tok');
      expect(texts(root)).toContain("Card removed for good. You can still share from Mahmoud's row.");
    });

    it('a failed read says so, with "Try again" that reads again', async () => {
      getFamilyOffers.mockRejectedValueOnce(new Error('x'));
      const root = await mount();
      expect(texts(root)).toContain("Couldn't check whether any family is missing memories you shared. Nothing was changed.");
      await press(byLabel(root, 'Try again'));
      await flush();
      expect(getFamilyOffers).toHaveBeenCalledTimes(2);
      expect(hosts(root, 'family-offers-failed')).toHaveLength(0);
    });
  });

  describe('join notices, family notice, cut-short note', () => {
    it('one join notice per join not yet kept, with "Look" to JoinedIntoOne', async () => {
      const join = { id: 'j1', kept: false, result: { name: 'Sarah K. Naser' } };
      getJoins.mockResolvedValue([join, { id: 'j2', kept: true, result: { name: 'Kept One' } }]);
      const root = await mount();
      expect(texts(root)).toContain('We joined 2 boxes for Sarah.');
      expect(hosts(root, 'join-notice-j2')).toHaveLength(0);
      await press(byLabel(root, 'Look'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('JoinedIntoOne', { join });
    });

    it('the cut-short note, with "Show someone\'s family" switching to Everyone and gone there', async () => {
      useFamilyTree.mockReturnValue(treeState({ truncated: true }));
      const root = await mount();
      expect(texts(root)).toContain('This family is bigger than what is shown here.');
      expect(texts(root)).toContain("Show someone's family");
      await press(byLabel(root, "Show someone's family"));
      await flush();
      expect(texts(root)).toContain('This family is bigger than what is shown here.');
      expect(byLabel(root, "Show someone's family")).toBeUndefined();
      expect(hosts(root, 'new-everyone')).toHaveLength(1);
    });

    it('the family notice is above the content, in the frame colours', async () => {
      getFamilyOf.mockResolvedValue({ status: 'private' });
      const root = await mount({ route: { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } } });
      const notice = hosts(root, 'family-notice')[0];
      expect(notice).toBeDefined();
      const words = notice.findAllByType(Text)[0];
      expect(textOf(words)).toMatch(/Omar/);
      expect(styleOf(words).color).toBe(colours().panel.text);
    });
  });

  describe('people placed by a word', () => {
    beforeEach(() => { useFamilyTree.mockReturnValue(treeState({ branchData: { branches: [], byWord: BYWORD } })); });

    it('the questions, "Born Y", "worked out from", and today\'s rows with their word', async () => {
      const root = await mount();
      const t = texts(root);
      expect(t).toContain('Zaid, probably your aunt or uncle?');
      expect(t).toContain('Born 1950 · worked out from Omar\'s family');
      expect(t).toContain('Rana, probably your sister?');
      const nour = rowNamed(root, 'Nour');
      expect(nour).toBeDefined();
      expect(texts(nour).join('|')).toMatch(/\(.+\)/);
      expect(texts(root)).not.toContain('No family recorded yet.');
      const q = root.findAllByType(Text).find((n) => textOf(n) === 'Zaid, probably your aunt or uncle?');
      expect(styleOf(q).color).toBe(colours().panel.text);
      expect(hosts(root, 'probable-box')).toHaveLength(2);
    });

    it('tick confirms, cross dismisses, with today\'s request', async () => {
      const root = await mount();
      const box = hosts(root, 'probable-box')[1];
      await press(box.findAll((n) => n.props.testID === 'probable-tick' && typeof n.props.onPress === 'function')[0]);
      expect(answerProbable).toHaveBeenLastCalledWith('tok', 'p2', 'confirmed', undefined);
      await press(box.findAll((n) => n.props.testID === 'probable-cross' && typeof n.props.onPress === 'function')[0]);
      expect(answerProbable).toHaveBeenLastCalledWith('tok', 'p2', 'dismissed');
    });

    it('a neutral word asks Aunt or Uncle first, with a way back', async () => {
      const root = await mount();
      const box = () => hosts(root, 'probable-box')[0];
      await press(box().findAll((n) => n.props.testID === 'probable-tick' && typeof n.props.onPress === 'function')[0]);
      expect(answerProbable).not.toHaveBeenCalled();
      expect(texts(box())).toEqual(expect.arrayContaining(['Aunt', 'Uncle']));
      await press(box().findAll((n) => n.props.testID === 'probable-back' && typeof n.props.onPress === 'function')[0]);
      expect(texts(box())).not.toContain('Aunt');
      await press(box().findAll((n) => n.props.testID === 'probable-tick' && typeof n.props.onPress === 'function')[0]);
      await press(box().findAll((n) => n.props.testID === 'probable-word-Uncle' && typeof n.props.onPress === 'function')[0]);
      expect(answerProbable).toHaveBeenLastCalledWith('tok', 'p1', 'confirmed', 'Uncle');
    });

    it('says today\'s two errors', async () => {
      const root = await mount();
      const tick = () => hosts(root, 'probable-box')[1].findAll((n) => n.props.testID === 'probable-tick' && typeof n.props.onPress === 'function')[0];
      answerProbable.mockRejectedValueOnce(Object.assign(new Error('x'), { offline: true }));
      await press(tick());
      expect(texts(root)).toContain('A connection is needed to answer this. Nothing was saved.');
      answerProbable.mockRejectedValueOnce(new Error('x'));
      await press(tick());
      expect(texts(root)).toContain("Couldn't save your answer. Nothing was changed, try again.");
    });

    it('touch targets are at least 44', async () => {
      const root = await mount();
      for (const id of ['probable-tick', 'probable-cross']) {
        const node = hosts(root, id)[0];
        expect(styleOf(node).width).toBeGreaterThanOrEqual(44);
        expect(styleOf(node).height).toBeGreaterThanOrEqual(44);
      }
    });

    it('someone else\'s family shows them as plain rows, no question', async () => {
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [], byWord: BYWORD }, list: { families: [] }, people: { people: [] }, truncated: false,
      });
      const root = await mount({ route: { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } } });
      expect(hosts(root, 'probable-box')).toHaveLength(0);
      expect(rowNamed(root, 'Zaid')).toBeDefined();
    });
  });

  describe('the unplaced card', () => {
    beforeEach(() => { useFamilyTree.mockReturnValue(treeState({ unplacedData: UNPLACED })); });

    it('the card, its words, and "Place in the tree" only where Classic offers it', async () => {
      const root = await mount();
      const t = texts(root);
      expect(t).toContain('Family, connection not known yet');
      expect(t).toContain('You know they are family. Place them in the tree when you know how.');
      expect(hosts(root, 'unplaced-place-x1')).toHaveLength(1);
      expect(hosts(root, 'unplaced-place-x2')).toHaveLength(1);
      expect(hosts(root, 'unplaced-place-x3')).toHaveLength(0);
      expect(texts(rowNamed(root, 'Hand')).join('|')).toContain('Added by hand, no account');
      expect(styleOf(hosts(root, 'unplaced-place-x1')[0]).minHeight).toBeGreaterThanOrEqual(44);
    });

    it('a hand box goes to the connection page; an account with no link says it could not be found', async () => {
      const root = await mount();
      await press(comp(root, 'unplaced-place-x1'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ place: { id: 'x1', name: 'Hand Made' } }));
      await press(comp(root, 'unplaced-place-x2'));
      await flush();
      expect(texts(root)).toContain('Their connection could not be found right now. Try again later.');
    });

    it('nothing is drawn when nobody is waiting', async () => {
      useFamilyTree.mockReturnValue(treeState());
      const root = await mount();
      expect(hosts(root, 'unplaced-card')).toHaveLength(0);
    });

    it('"No family recorded yet." when you are alone', async () => {
      const root = await mount();
      expect(texts(root)).toContain('No family recorded yet.');
    });
  });

  describe("someone else's family", () => {
    const route = { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } };

    it('has no heading row, and no offers or join notices', async () => {
      getFamilyOffers.mockResolvedValue([{ personId: 'u-dad', count: 2, otherCount: 0 }]);
      getJoins.mockResolvedValue([{ id: 'j1', kept: false, result: { name: 'Sarah' } }]);
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [] }, list: { families: [] }, people: { people: [] }, truncated: true,
      });
      const root = await mount({ route });
      expect(texts(root)).not.toContain('YOUR FAMILY');
      expect(byLabel(root, 'Add a relative')).toBeUndefined();
      expect(texts(root).join('|')).not.toContain('doesn\'t have');
      expect(hosts(root, 'join-notice-j1')).toHaveLength(0);
      // the cut-short note stays, and the viewing bar sits under the tabs
      expect(texts(root)).toContain('This family is bigger than what is shown here.');
      expect(texts(root).some((x) => x.startsWith("Viewing Omar's family"))).toBe(true);
      await press(byLabel(root, '← Back'));
      expect(mockNav.goBack).toHaveBeenCalled();
      await press(byLabel(root, 'My family'));
      expect(mockNav.popToTop).toHaveBeenCalled();
    });

    it('says "Loading Omar\'s family…" meanwhile', async () => {
      getFamilyOf.mockReturnValue(new Promise(() => {}));
      const root = await mount({ route });
      expect(texts(root)).toContain("Loading Omar's family…");
      expect(texts(root)).not.toContain('YOUR FAMILY');
    });

    it('a refused family shows today\'s notice and still the way back', async () => {
      getFamilyOf.mockResolvedValue({ status: 'notFound' });
      const root = await mount({ route });
      expect(hosts(root, 'family-notice')).toHaveLength(1);
      expect(byLabel(root, '← Back')).toBeDefined();
    });
  });

  describe('the same requests as Classic', () => {
    it.each(['me', 'members'])('%s tab: getEveryone, offers, counts, joins are equal', async (view) => {
      getFamilyOffers.mockResolvedValue([{ personId: 'u-dad', count: 2, otherCount: 0 }]);
      getJoins.mockResolvedValue([{ id: 'j1', kept: false, result: { name: 'Sarah' } }]);
      const calls = () => [getEveryone, getFamilyOffers, getMemoryCounts, getJoins, getFamilyAccess].map((f) => f.mock.calls.length);
      await mount({ newLook: null, view });
      const classic = calls();
      act(() => tree.unmount());
      tree = null;
      jest.clearAllMocks();
      await mount({ view });
      expect(calls()).toEqual(classic);
      expect(getEveryone).toHaveBeenCalledWith('tok');
      expect(getFamilyOffers).toHaveBeenCalledWith('tok');
    });
  });
});
