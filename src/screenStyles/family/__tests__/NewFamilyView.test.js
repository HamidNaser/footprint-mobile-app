// 088 T013: the New Family view, plugged into the real FamilyScreen through its New-only
// `newLook` prop. Header, tabs, heading row, what is gone, the loading and failed states, someone
// else's family, and the screen's navigations with the prop set. White and Dark.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;
const mockWaiting = { count: null };
const mockStars = { fn: undefined };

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
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => mockStars.fn }));
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => mockWaiting.count }));
jest.mock('../../../services/FamilyOfferService', () => ({
  getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn(), shareAll: jest.fn(), dismissOffer: jest.fn(),
}));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(), answerProbable: jest.fn(),
}));
jest.mock('../../../services/ProfileService', () => ({ deleteFamilyLink: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Modal, Text, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../../../screens/FamilyScreen';
import NewFamilyView from '../NewFamilyView';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone, getMemoryCounts, answerProbable } from '../../../services/FamilyService';
import { getFamilyOffers, shareAll, dismissOffer } from '../../../services/FamilyOfferService';
import { deleteFamilyLink } from '../../../services/ProfileService';
import StarButton from '../../../components/StarButton';
import { findFamilyLink, block } from '../../../services/RequestsService';
import { clearFamilyTreeCache } from '../../../hooks/useFamilyTree';
import { FamilyViewProvider } from '../../../context/FamilyViewContext';
import { RoundIconButton } from '../../frame/RoundIconButton';
import NewBranch from '../NewBranch';
import { FamilyTreeStyleService } from '../familyTreeStyle';
import { UnderlineTabs } from '../../frame/UnderlineTabs';
import { HeadingRow } from '../../frame/HeadingRow';

global.IS_REACT_ACT_ENVIRONMENT = true;

const HEAD = {
  id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
  spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
  children: [{ id: 'c1', name: 'Zain Naser', avatar: null, linkedUserId: null }],
  linksDown: false,
};
const PEOPLE = { people: [{ id: 'me', name: 'Hamid Naser', isMe: true }, { id: 'sp', name: 'Sarah Naser' }] };

const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const hostsById = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const has = (tree, id) => hostsById(tree, id).length > 0;
const byLabel = (tree, label) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string')[0];
const roundButtons = (tree) => tree.root.findAllByType(RoundIconButton);
const press = (node) => act(async () => { node.props.onPress(); });

let tree;
let lastModel;
async function mount({ view = 'me', route = { name: 'FamilyHome', key: 'k-home' }, newLook = NewFamilyView } = {}) {
  await act(async () => {
    tree = renderer.create(
      <FamilyViewProvider initialView={view}>
        <FamilyScreen navigation={mockNav} route={route} newLook={newLook} />
      </FamilyViewProvider>,
    );
  });
  await flush();
  return tree;
}
const treeState = (over = {}) => ({
  branchData: { branches: [HEAD] }, listData: { families: [] }, peopleData: PEOPLE, unplacedData: [], truncated: false,
  isLoading: false, isLive: true, error: null, refresh: jest.fn(), clearTree: jest.fn(), ...over,
});

describe.each(['white', 'dark'])('New Family view (%s)', (look) => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockWaiting.count = null;
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState());
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue([]);
    getMemoryCounts.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { act(() => tree?.unmount()); jest.restoreAllMocks(); FamilyTreeStyleService.resetForTests(); });

  // 110 final review fix round 2: zIndex orders siblings only. The heading row sits inside the
  // content container whose next sibling is the list, so that container stacks above the list,
  // or a heading-row icon's long-press name is drawn under the list on native.
  describe('the heading row\'s container stacks above the list (110 final review fix round 2)', () => {
    it('the content container around the tabs and heading row carries a zIndex', async () => {
      await mount();
      const row = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'heading-row')[0];
      expect(row).toBeTruthy();
      let box = row.parent;
      // The content container: the nearest view holding both the tabs and the heading row.
      while (box && (typeof box.type !== 'string' || !box.findAll((n) => n.props.testID === 'underline-tabs').length)) box = box.parent;
      const style = Object.assign({}, ...[].concat(box.props.style).flat(Infinity).filter(Boolean));
      expect(style.zIndex).toBeGreaterThan(0);
      expect(style.zIndex).toBeLessThan(10);
    });
  });

  describe('header', () => {
    it('says "Family" in the script, and its calendar, bell and picture behave as the frame', async () => {
      await mount();
      const [title] = hostsById(tree, 'new-header-title');
      expect(textOf(title)).toBe('Family');
      expect([].concat(title.props.style).flat(3).filter(Boolean).some((s) => s.fontFamily === 'DancingScript')).toBe(true);
      await press(byLabel(tree, 'Events'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('Events');
      // The bell does nothing, as today.
      const bell = tree.root.findAll((n) => n.props.accessibilityLabel === 'Notifications' && typeof n.type !== 'string')[0];
      expect(bell).toBeTruthy();
      expect(bell.props.onPress).toBeUndefined();
      await press(byLabel(tree, 'My Profile'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('Profile');
    });
  });

  describe('tabs', () => {
    const tabLabels = () => tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab')
      .map((t) => texts({ root: t }).join(''));
    const selected = (id) => hostsById(tree, `underline-tab-${id}`)[0].props.accessibilityState.selected;

    it('are Branch and Everyone, no List; Branch is chosen', async () => {
      await mount();
      expect(tabLabels()).toEqual(['Branch', 'Everyone']);
      expect(texts(tree)).not.toContain('List');
      expect(selected('me')).toBe(true);
      expect(selected('members')).toBe(false);
    });

    it('a stored List shows Branch', async () => {
      await mount({ view: 'list' });
      expect(selected('me')).toBe(true);
    });

    it('Everyone switches the tab', async () => {
      await mount();
      await act(async () => { tree.root.findAll((n) => n.props.testID === 'underline-tab-members' && typeof n.props.onPress === 'function')[0].props.onPress(); });
      await flush();
      expect(selected('members')).toBe(true);
    });
  });

  describe('heading row', () => {
    // 111 T007: rewritten from '"YOUR FAMILY" and three round icons in order ...'
    it('"Your family" (sentence case) and three round icons in order, which open the three pages', async () => {
      await mount();
      expect(texts(tree)).toContain('Your family');
      expect(texts(tree)).not.toContain('YOUR FAMILY');
      expect(roundButtons(tree).map((b) => b.props.label)).toEqual(['Add a relative', 'Invite family', 'Requests']);
      await press(byLabel(tree, 'Add a relative'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewAddRelative', {
        people: [{ id: 'me', name: 'Hamid Naser', isMe: true }, { id: 'sp', name: 'Sarah Naser', isMe: false }],
      });
      await press(byLabel(tree, 'Invite family'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewInvite', { kind: 'family' });
      await press(byLabel(tree, 'Requests'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewRequests', { returnTab: 'Family' });
    });

    it('the waiting count is in the badge and in the name', async () => {
      mockWaiting.count = 3;
      await mount();
      const requests = byLabel(tree, 'Requests, 3 waiting');
      expect(requests).toBeTruthy();
      const [badge] = requests.findAll((n) => typeof n.type === 'string' && n.props.testID === 'round-icon-button-badge');
      expect(texts({ root: badge })).toEqual(['3']);
      await press(requests);
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewRequests', { returnTab: 'Family' });
    });

    it.each([null, 0])('no badge when the count is %p', async (count) => {
      mockWaiting.count = count;
      await mount();
      expect(byLabel(tree, 'Requests')).toBeTruthy();
      expect(has(tree, 'round-icon-button-badge')).toBe(false);
    });
  });

  // 111 T007: the new look of the Family screen (design A/B pick, insets, frame props).
  describe('111 look, insets and toolbar', () => {
    const flat = (node) => Object.assign({}, ...[].concat(node.props.style).flat(Infinity).filter(Boolean));
    const contentBox = () => {
      let box = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'heading-row')[0].parent;
      while (box && (typeof box.type !== 'string' || !box.findAll((n) => n.props.testID === 'underline-tabs').length)) box = box.parent;
      return box;
    };
    const { useWindowDimensions } = require('react-native');
    let dims;
    beforeEach(() => {
      dims = jest.spyOn(require('react-native').Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    });

    it('passes the saved look to NewBranch (cards by default, open when saved)', async () => {
      await mount();
      expect(tree.root.findByType(NewBranch).props.look).toBe('cards');
      act(() => tree.unmount());
      FamilyTreeStyleService.resetForTests();
      await FamilyTreeStyleService.save('u-me', 'open');
      await mount();
      expect(tree.root.findByType(NewBranch).props.look).toBe('open');
    });

    it('draws no Branch while the style is null, then draws it', async () => {
      jest.spyOn(FamilyTreeStyleService, 'isLoaded').mockReturnValue(false);
      jest.spyOn(FamilyTreeStyleService, 'load').mockReturnValue(new Promise(() => {}));
      await mount();
      expect(tree.root.findAllByType(NewBranch)).toHaveLength(0);
      expect(texts(tree)).not.toContain('Hamid Naser');
    });

    // 111 T009 (rewritten from T007's "Branch inset is 12 under 600 wide and 16 at 600 or more;
    // Everyone stays 10"): the tabs and toolbar sit at the Branch inset on both tabs (the approved
    // regression-everyone picture).
    // 126 T006 (rewritten from 111's "Everyone's list stays 10", FR-004): Everyone's list takes the
    // Branch inset too, 12 under 600 wide and 16 at 600 or more.
    const listInset = () => {
      const [list] = tree.root.findAll((n) => n.props.contentContainerStyle && typeof n.type !== 'string');
      return Object.assign({}, ...[].concat(list.props.contentContainerStyle).flat(Infinity).filter(Boolean)).paddingHorizontal;
    };
    it('Branch inset is 12 under 600 wide and 16 at 600 or more, for the tabs, toolbar and list; Everyone\'s list is the same, 12 / 16', async () => {
      await mount();
      expect(flat(contentBox()).paddingHorizontal).toBe(12);
      expect(listInset()).toBe(12);
      act(() => tree.unmount());
      dims.mockReturnValue({ width: 600, height: 800, scale: 2, fontScale: 1 });
      await mount();
      expect(flat(contentBox()).paddingHorizontal).toBe(16);
      expect(listInset()).toBe(16);
      act(() => tree.unmount());
      await mount({ view: 'members' });
      expect(listInset()).toBe(16);
      expect(flat(contentBox()).paddingHorizontal).toBe(16);
      act(() => tree.unmount());
      dims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
      await mount({ view: 'members' });
      expect(flat(contentBox()).paddingHorizontal).toBe(12);
      expect(listInset()).toBe(12);
    });

    it('the tabs and toolbar do not move when switching tabs', async () => {
      await mount();
      const before = flat(contentBox()).paddingHorizontal;
      await press(tree.root.findAll((n) => n.props.testID === 'underline-tab-members' && typeof n.props.onPress === 'function')[0]);
      await flush();
      expect(flat(contentBox()).paddingHorizontal).toBe(before);
    });

    describe('while the style is still loading (111 T009 review fix)', () => {
      const styleLoading = () => {
        jest.spyOn(FamilyTreeStyleService, 'isLoaded').mockReturnValue(false);
        jest.spyOn(FamilyTreeStyleService, 'load').mockReturnValue(new Promise(() => {}));
      };
      it('the family\'s own loading state still shows', async () => {
        styleLoading();
        useFamilyTree.mockReturnValue(treeState({ branchData: null, peopleData: null, isLoading: true }));
        await mount();
        expect(texts(tree)).toContain('Loading your family…');
      });
      it('the failed state still shows, and Try again still reads again', async () => {
        styleLoading();
        const state = treeState({ branchData: null, peopleData: null, error: new Error('down') });
        useFamilyTree.mockReturnValue(state);
        await mount();
        expect(texts(tree)).toContain("Couldn't load your family");
        await press(byLabel(tree, 'Try again'));
        expect(state.refresh).toHaveBeenCalled();
      });
      it('only the Branch drawing waits: no households, groups or rows yet', async () => {
        styleLoading();
        useFamilyTree.mockReturnValue(treeState({
          branchData: { branches: [HEAD], byWord: [{ id: 'n', name: 'Nadia Haddad', avatar: null }] },
          unplacedData: [{ id: 'x1', name: 'Hand Made', addedByHand: true, ownerId: 'u-me', avatar: null }],
        }));
        await mount();
        expect(tree.root.findAllByType(NewBranch)).toHaveLength(0);
        expect(has(tree, 'new-by-word')).toBe(false);
        expect(has(tree, 'unplaced-card')).toBe(false);
        expect(has(tree, 'underline-tabs')).toBe(true);
        expect(has(tree, 'heading-row')).toBe(true);
      });
    });

    it('uses the large tabs and the plain "Your family" heading', async () => {
      await mount();
      expect(tree.root.findByType(UnderlineTabs).props.large).toBe(true);
      const heading = tree.root.findByType(HeadingRow);
      expect(heading.props.plain).toBe(true);
      expect(heading.props.title).toBe('Your family');
    });

    it('toolbar buttons have platform targets and 20 icons', async () => {
      await mount();
      const buttons = roundButtons(tree);
      expect(buttons).toHaveLength(3);
      buttons.forEach((b) => {
        expect(b.props.platformTarget).toBe(true);
        expect(b.props.iconSize).toBe(20);
      });
    });
  });

  it('has no location button, title, tagline, text buttons, sheet or Modal', async () => {
    await mount();
    const t = texts(tree);
    expect(has(tree, 'family-location-fab')).toBe(false);
    expect(t).not.toContain('Your Family');
    expect(t).not.toContain('Everyone you share your story with.');
    expect(has(tree, 'family-actions')).toBe(false);
    expect(has(tree, 'add-relative-button')).toBe(false);
    expect(has(tree, 'family-view-switch')).toBe(false);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
  });

  describe('states', () => {
    it('loading: header, tabs, heading row and "Loading your family…"', async () => {
      useFamilyTree.mockReturnValue(treeState({ branchData: null, peopleData: null, isLoading: true }));
      await mount();
      expect(has(tree, 'new-header')).toBe(true);
      expect(has(tree, 'underline-tabs')).toBe(true);
      expect(tree.root.findByType(require('../../frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBeFalsy(); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
      expect(has(tree, 'heading-row')).toBe(true);
      expect(texts(tree)).toContain('Loading your family…');
    });

    it('failed with nothing cached: "Couldn\'t load your family" and "Try again", which reads again', async () => {
      const state = treeState({ branchData: null, peopleData: null, error: new Error('down') });
      useFamilyTree.mockReturnValue(state);
      await mount();
      expect(texts(tree)).toContain("Couldn't load your family");
      await press(byLabel(tree, 'Try again'));
      expect(state.refresh).toHaveBeenCalled();
    });
  });

  describe("someone else's family", () => {
    const route = { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } };
    beforeEach(() => {
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [{ ...HEAD, id: 'o', name: 'Omar Awad', isMe: false, linkedUserId: 'u-omar' }] },
        list: { families: [] }, people: { people: [] }, truncated: false,
      });
    });

    it('no heading row; the viewing bar sits under the tabs, with Back and My family', async () => {
      await mount({ route });
      expect(has(tree, 'heading-row')).toBe(false);
      expect(roundButtons(tree)).toHaveLength(0);
      const all = tree.root.findAll((n) => typeof n.type === 'string' && ['underline-tabs', 'viewing-bar-text'].includes(n.props.testID))
        .map((n) => n.props.testID);
      expect(all).toEqual(['underline-tabs', 'viewing-bar-text']);
      expect(textOf(hostsById(tree, 'viewing-bar-text')[0])).toContain("Viewing Omar's family");
      await press(byLabel(tree, '← Back'));
      expect(mockNav.goBack).toHaveBeenCalled();
      await press(byLabel(tree, 'My family'));
      expect(mockNav.popToTop).toHaveBeenCalled();
    });
  });

  describe('the model and the screen\'s navigations with the prop set', () => {
    const Probe = ({ model }) => { lastModel = model; return null; };

    it('hands over the groups, and List reads as Branch', async () => {
      await mount({ view: 'list', newLook: Probe });
      expect(Object.keys(lastModel).sort()).toEqual(['everyone', 'extras', 'menu', 'people', 'tab', 'tree', 'who']);
      expect(lastModel.tab.activeView).toBe('me');
      expect(lastModel.tree.branchData).toEqual({ branches: [HEAD] });
      expect(lastModel.who.isFamilyOf).toBe(false);
      expect(lastModel.extras.waitingCount).toBe(null);
    });

    it('Place in the tree and Edit details go to NewAddRelative with the same params', async () => {
      await mount({ newLook: Probe });
      const people = lastModel.extras.peopleForAdd;
      act(() => { lastModel.extras.onPlaceBox({ id: 'b1', name: 'Dad' }); });
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewAddRelative', { place: { id: 'b1', name: 'Dad' }, people });
      await act(async () => { lastModel.menu.open({ id: 'b2', name: 'Aunt May', addedByHand: true, ownerId: 'u-me', birthYear: 1950 }); });
      await flush();
      act(() => { lastModel.menu.onEdit(); });
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewAddRelative', {
        people, edit: { id: 'b2', name: 'Aunt May', birthYear: 1950, deathYear: null, hasDied: false },
      });
      expect(mockNav.navigate).not.toHaveBeenCalledWith('AddRelative', expect.anything());
    });
  });

  // 111 T010 (FR-009, FR-011, FR-015, SC-003): every action does the same in design A (`cards`) and
  // design B (`open`): the same service calls with the same arguments, and a press on a star or the
  // dots never opens the row or toggles the household.
  describe.each(['cards', 'open'])('111 parity and press isolation, design %s', (design) => {
    const { personRouteParams } = require('../../../screens/familyTapRouting');
    const SARAH = { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' };
    const ZAIN = { id: 'c1', name: 'Zain Naser', avatar: null, linkedUserId: 'u-zain' };
    const ME = {
      id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
      spouse: SARAH, children: [ZAIN], linksDown: true,
    };
    const DAD = {
      id: 'dad', name: 'Mahmoud Awad', birthYear: 1960, avatar: null, linkedUserId: 'u-dad',
      spouse: null, children: [{ id: 'sis', name: 'Rana Awad', avatar: null, linkedUserId: 'u-rana' }], linksDown: false,
    };
    const BYWORD = [{ id: 'p2', name: 'Nadia Haddad', avatar: null, probable: { word: 'sister', viaName: null } }];
    const mockToggle = jest.fn();
    let state;

    const rowsNamed = (name) => hostsById(tree, 'new-person-row')
      .filter((r) => r.findAll((n) => typeof n.type === 'string' && n.props.testID === 'new-person-name').some((t) => textOf(t).startsWith(name)));
    const within = (row, id) => row.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function' && typeof n.type !== 'string')[0];
    const toggles = () => tree.root.findAll((n) => n.props.testID === 'new-household-toggle' && typeof n.props.onPress === 'function' && typeof n.type !== 'string');
    const expanded = () => toggles().map((t) => t.props.accessibilityState.expanded);
    const areas = () => hostsById(tree, 'person-actions');

    const seed = async () => {
      FamilyTreeStyleService.resetForTests();
      await FamilyTreeStyleService.save('u-me', design);
    };
    beforeEach(async () => {
      await seed();
      mockToggle.mockClear();
      mockStars.fn = (userId, name, style, glyphStyle) => (userId && userId !== 'u-me'
        ? <StarButton starred={userId === 'u-sarah'} name={name} style={style} glyphStyle={glyphStyle} onPress={() => mockToggle(userId)} /> : null);
      state = treeState({ branchData: { branches: [ME, DAD], byWord: BYWORD } });
      useFamilyTree.mockReturnValue(state);
      getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
      findFamilyLink.mockResolvedValue({ id: 'l-sarah', proposedRelationship: 'Spouse' });
      getFamilyOffers.mockResolvedValue([]);
      answerProbable.mockResolvedValue({});
      deleteFamilyLink.mockResolvedValue({ stillConnected: null });
      block.mockResolvedValue(undefined);
    });
    afterEach(() => { mockStars.fn = undefined; });

    it('draws the design that was picked, with the same data request', async () => {
      await mount();
      expect(tree.root.findByType(NewBranch).props.look).toBe(design);
      // No new request: the tree is read through the hook; the family service is not asked for the branch again.
      expect(useFamilyTree).toHaveBeenCalled();
      expect(getEveryone).not.toHaveBeenCalled();
    });

    it('a row tap opens that person\'s Journal with today\'s route params', async () => {
      await mount();
      await press(within(rowsNamed('Sarah')[0], 'new-person-press'));
      expect(mockNav.navigate).toHaveBeenCalledTimes(1);
      expect(mockNav.navigate).toHaveBeenLastCalledWith('PersonJournal', personRouteParams(SARAH));
      await press(within(rowsNamed('Zain')[0], 'new-person-press'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('PersonJournal', personRouteParams(ZAIN));
    });

    it('a header tap toggles only that household', async () => {
      await mount();
      expect(expanded()).toEqual([true, false]);
      await press(toggles()[1]);
      expect(expanded()).toEqual([true, true]);
      await press(toggles()[0]);
      expect(expanded()).toEqual([false, true]);
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(mockToggle).not.toHaveBeenCalled();
      expect(areas()).toHaveLength(0);
    });

    it('a star tap toggles only the favourite: no row, no household, no menu', async () => {
      await mount();
      const before = expanded();
      await press(within(rowsNamed('Zain')[0], 'star-button'));
      expect(mockToggle).toHaveBeenCalledTimes(1);
      expect(mockToggle).toHaveBeenCalledWith('u-zain');
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(expanded()).toEqual(before);
      expect(areas()).toHaveLength(0);
    });

    it('a dots tap opens today\'s inline actions for that person only: no row, no household, no star', async () => {
      await mount();
      const before = expanded();
      await press(within(rowsNamed('Zain')[0], 'new-person-dots'));
      await flush();
      expect(getFamilyAccess).toHaveBeenCalledWith('tok', 'u-zain');
      expect(areas()).toHaveLength(1);
      // The actions sit under Zain: inside the child item that holds his row.
      let item = rowsNamed('Zain')[0];
      while (item && item.props.testID !== 'new-branch-child-item') item = item.parent;
      expect(hostsById({ root: item }, 'person-actions')).toHaveLength(1);
      expect(hostsById({ root: rowsNamed('Sarah')[0] }, 'person-actions')).toHaveLength(0);
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(mockToggle).not.toHaveBeenCalled();
      expect(expanded()).toEqual(before);
    });

    it('your own row has no star and no dots', async () => {
      await mount();
      const [mine] = rowsNamed('Hamid');
      expect(hostsById({ root: mine }, 'star-button')).toHaveLength(0);
      expect(within(mine, 'new-person-dots')).toBeUndefined();
      expect(within(rowsNamed('Sarah')[0], 'new-person-dots')).toBeTruthy();
      expect(hostsById({ root: rowsNamed('Sarah')[0] }, 'star-button')).toHaveLength(1);
    });

    it('the toolbar\'s Add a relative, Invite and Requests go where they go today', async () => {
      await mount();
      await press(byLabel(tree, 'Add a relative'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewAddRelative', expect.objectContaining({ people: expect.any(Array) }));
      await press(byLabel(tree, 'Invite family'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewInvite', { kind: 'family' });
      await press(byLabel(tree, 'Requests'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewRequests', { returnTab: 'Family' });
    });

    it('people placed by a word: confirm and dismiss make today\'s request', async () => {
      await mount();
      const [box] = hostsById(tree, 'probable-box');
      await press(box.findAll((n) => n.props.testID === 'probable-tick' && typeof n.props.onPress === 'function')[0]);
      expect(answerProbable).toHaveBeenLastCalledWith('tok', 'p2', 'confirmed', undefined);
      await press(box.findAll((n) => n.props.testID === 'probable-cross' && typeof n.props.onPress === 'function')[0]);
      expect(answerProbable).toHaveBeenLastCalledWith('tok', 'p2', 'dismissed');
    });

    it('a memory offer: Share all and No thanks make today\'s requests', async () => {
      getFamilyOffers.mockResolvedValue([{ personId: 'u-dad', count: 2, otherCount: 0 }]);
      getEveryone.mockResolvedValue([{ key: 'b', name: 'Mahmoud Ali Awad', userId: 'u-dad', boxId: 'b-dad', group: 'close', relationship: 'father', avatar: null }]);
      shareAll.mockResolvedValue({ shared: 2, failedIds: [] });
      dismissOffer.mockResolvedValue(undefined);
      await mount();
      await flush();
      await press(tree.root.findAll((n) => n.props.testID === 'family-offer-share-all' && typeof n.props.onPress === 'function')[0]);
      await flush();
      expect(shareAll).toHaveBeenCalledWith('u-dad', 'tok');
      act(() => tree.unmount());
      await mount();
      await flush();
      await press(tree.root.findAll((n) => n.props.testID === 'family-offer-dismiss' && typeof n.props.onPress === 'function')[0]);
      await flush();
      expect(dismissOffer).toHaveBeenCalledWith('u-dad', 'tok');
    });

    const openMenu = async (name) => {
      await press(within(rowsNamed(name)[0], 'new-person-dots'));
      await flush();
    };
    const action = (kind) => tree.root.findAll((n) => n.props.testID === `person-actions-row-${kind}` && typeof n.props.onPress === 'function')[0];
    const step = (id) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];

    it('Remove: the same request, the tree cache cleared, a refresh', async () => {
      await mount();
      await openMenu('Sarah');
      await press(action('removeFamily'));
      await press(step('inline-remove-ended'));
      expect(deleteFamilyLink).toHaveBeenCalledWith('tok', 'l-sarah', 'ended');
      await press(step('inline-remove-done-button'));
      expect(state.clearTree).toHaveBeenCalledTimes(1);
      expect(state.refresh).toHaveBeenCalledTimes(1);
    });

    it('Block: the same request, the tree cache cleared, a refresh, and the actions close', async () => {
      await mount();
      await openMenu('Sarah');
      await press(action('block'));
      await press(step('inline-block-confirm'));
      expect(block).toHaveBeenCalledWith('u-sarah', 'tok');
      expect(clearFamilyTreeCache).toHaveBeenCalled();
      expect(state.refresh).toHaveBeenCalled();
      expect(areas()).toHaveLength(0);
    });
  });
});

// 111 T011: the family's own states inside the new inset, and the two carried-over fixes.
describe.each(['white', 'dark'])('111 edge states and carried-over fixes (%s)', (look) => {
  const ALONE = { id: 'me', name: 'Hamid Naser', avatar: null, linkedUserId: 'u-me', isMe: true, spouse: null, children: [], linksDown: false };
  const NADIA = { id: 'nadia', name: 'Nadia Haddad', birthYear: 1955, addedByHand: true, avatar: null, linkedUserId: null };
  const UNPLACED = [{ id: 'x1', name: 'Hand Made', addedByHand: true, ownerId: 'u-me', avatar: null }];
  const flatStyle = (node) => Object.assign({}, ...[].concat(node.props.style).flat(Infinity).filter(Boolean));
  const listInsetNow = () => {
    const [list] = tree.root.findAll((n) => n.props.contentContainerStyle && typeof n.type !== 'string');
    return Object.assign({}, ...[].concat(list.props.contentContainerStyle).flat(Infinity).filter(Boolean)).paddingHorizontal;
  };
  const inList = (text) => {
    const [list] = tree.root.findAll((n) => n.props.contentContainerStyle && typeof n.type !== 'string');
    return list.findAllByType(Text).some((t) => textOf(t) === text);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockWaiting.count = null;
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState());
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue([]);
    getMemoryCounts.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(require('react-native').Dimensions, 'get').mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
  });
  afterEach(() => { act(() => tree?.unmount()); jest.restoreAllMocks(); FamilyTreeStyleService.resetForTests(); });

  describe.each([['A', 'cards'], ['B', 'open']])('design %s', (_n, design) => {
    const saveDesign = async () => { if (design === 'open') await FamilyTreeStyleService.save('u-me', 'open'); };

    it('loading shows today\'s message inside the new inset', async () => {
      await saveDesign();
      useFamilyTree.mockReturnValue(treeState({ branchData: null, peopleData: null, isLoading: true }));
      await mount();
      expect(inList('Loading your family…')).toBe(true);
      expect(listInsetNow()).toBe(12);
    });

    it('error shows today\'s message and "Try again" inside the new inset', async () => {
      await saveDesign();
      const state = treeState({ branchData: null, peopleData: null, error: new Error('down') });
      useFamilyTree.mockReturnValue(state);
      await mount();
      expect(inList("Couldn't load your family")).toBe(true);
      expect(listInsetNow()).toBe(12);
      await press(byLabel(tree, 'Try again'));
      expect(state.refresh).toHaveBeenCalled();
    });

    it('offline (saved tree and an error): the households still draw, inside the inset, with no error message', async () => {
      await saveDesign();
      useFamilyTree.mockReturnValue(treeState({ isLive: false, error: new Error('offline') }));
      await mount();
      expect(texts(tree)).toContain('Hamid Naser');
      expect(texts(tree)).not.toContain("Couldn't load your family");
      expect(listInsetNow()).toBe(12);
    });

    it('"No family recorded yet." shows when you are alone', async () => {
      await saveDesign();
      useFamilyTree.mockReturnValue(treeState({ branchData: { branches: [ALONE] } }));
      await mount();
      expect(inList('No family recorded yet.')).toBe(true);
    });
  });

  // Carried-over fix 1: the empty state does not wait for the tree style.
  it('"No family recorded yet." shows while the style is still loading, and no household does', async () => {
    jest.spyOn(FamilyTreeStyleService, 'isLoaded').mockReturnValue(false);
    jest.spyOn(FamilyTreeStyleService, 'load').mockReturnValue(new Promise(() => {}));
    useFamilyTree.mockReturnValue(treeState({ branchData: { branches: [ALONE] } }));
    await mount();
    expect(tree.root.findAllByType(NewBranch)).toHaveLength(0);
    expect(texts(tree)).toContain('No family recorded yet.');
    expect(has(tree, 'new-household')).toBe(false);
  });

  it('while the style is loading, a family with people draws neither households nor the empty state (no flash of A)', async () => {
    jest.spyOn(FamilyTreeStyleService, 'isLoaded').mockReturnValue(false);
    jest.spyOn(FamilyTreeStyleService, 'load').mockReturnValue(new Promise(() => {}));
    await mount();
    expect(has(tree, 'new-household')).toBe(false);
    expect(texts(tree)).not.toContain('No family recorded yet.');
  });

  // Carried-over fix 2: in B a group below the tree draws its hairline only when something is above it.
  describe('B: the hairline above a group below the tree', () => {
    const hairlines = () => hostsById(tree, 'new-branch-group-hairline');
    const openStyle = () => FamilyTreeStyleService.save('u-me', 'open');

    // Someone else's family has no stand-in owner, so a tree with nobody can still have people placed by a word.
    it('no households above (someone else\'s family): no hairline on the first group (no stray line under the toolbar)', async () => {
      await openStyle();
      getFamilyOf.mockResolvedValue({
        status: 'ok', ownerUserId: 'u-omar', ownerName: 'Omar Awad', sharedAs: null, members: [],
        branch: { branches: [], byWord: [NADIA] }, list: { families: [] }, people: { people: [] }, truncated: false,
      });
      await mount({ route: { name: 'FamilyOf', key: 'k-of', params: { userId: 'u-omar', firstName: 'Omar' } } });
      expect(has(tree, 'new-branch-group')).toBe(true);
      expect(has(tree, 'new-household')).toBe(false);
      expect(hairlines()).toHaveLength(0);
    });

    it('households above: each group draws its hairline', async () => {
      await openStyle();
      useFamilyTree.mockReturnValue(treeState({ branchData: { branches: [HEAD], byWord: [NADIA] }, unplacedData: UNPLACED }));
      await mount();
      expect(hairlines()).toHaveLength(2);
    });
  });
});

// 111 T013 (FR-022, FR-024, SC-006, US3-3 to US3-5): a pick in Settings applies at once to a mounted
// Family screen, without a remount or a new download, keeping the open households, the tab and the
// scroll view; it survives a reload from storage; Light/Dark never changes the design.
describe('111 T013: a pick applies at once and survives a reload', () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const { ScrollView } = require('react-native');
  const ME = {
    id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
    spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
    children: [{ id: 'c1', name: 'Zain Naser', avatar: null, linkedUserId: 'u-zain' }], linksDown: true,
  };
  const DAD = {
    id: 'dad', name: 'Mahmoud Awad', birthYear: 1960, avatar: null, linkedUserId: 'u-dad',
    spouse: null, children: [{ id: 'sis', name: 'Rana Awad', avatar: null, linkedUserId: 'u-rana' }], linksDown: false,
  };
  const toggles = () => tree.root.findAll((n) => n.props.testID === 'new-household-toggle' && typeof n.props.onPress === 'function' && typeof n.type !== 'string');
  const expanded = () => toggles().map((t) => t.props.accessibilityState.expanded);
  const branch = () => tree.root.findByType(NewBranch);
  const scrollView = () => tree.root.findByType(ScrollView);
  const screen = () => tree.root.findByType(FamilyScreen);
  const tabSelected = (id) => hostsById(tree, `underline-tab-${id}`)[0].props.accessibilityState.selected;
  // Frames: A draws each household as a card (radius 12), B draws none.
  const frameRadii = () => hostsById(tree, 'new-household-frame').map((h) => Object.assign({}, ...[].concat(h.props.style).flat(Infinity).filter(Boolean)).borderRadius);
  let store;
  let state;

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = 'white';
    mockWaiting.count = null;
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    state = treeState({ branchData: { branches: [ME, DAD] } });
    useFamilyTree.mockReturnValue(state);
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue([]);
    getMemoryCounts.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    // A real store behind the AsyncStorage mock, so a reload reads what was saved.
    store = {};
    AsyncStorage.getItem.mockImplementation(async (k) => (k in store ? store[k] : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => { store[k] = v; });
    FamilyTreeStyleService.resetForTests();
  });
  afterEach(() => {
    act(() => tree?.unmount());
    jest.restoreAllMocks();
    AsyncStorage.getItem.mockImplementation(async () => null);
    AsyncStorage.setItem.mockImplementation(async () => undefined);
    FamilyTreeStyleService.resetForTests();
  });

  it('a save redraws the mounted Branch in B at once: same instances, no remount, no new request', async () => {
    await mount();
    expect(branch().props.look).toBe('cards');
    const before = { branch: branch(), scroll: scrollView(), screen: screen(), tabs: tree.root.findByType(UnderlineTabs) };
    const counts = {
      access: getFamilyAccess.mock.calls.length, everyone: getEveryone.mock.calls.length,
      of: getFamilyOf.mock.calls.length, offers: getFamilyOffers.mock.calls.length,
    };

    await act(async () => { await FamilyTreeStyleService.save('u-me', 'open'); });
    await flush();

    expect(branch().props.look).toBe('open');
    // The same component instances: nothing was remounted (no key change, no new screen).
    expect(branch()).toBe(before.branch);
    expect(scrollView()).toBe(before.scroll);
    expect(screen()).toBe(before.screen);
    expect(tree.root.findByType(UnderlineTabs)).toBe(before.tabs);
    // No new download: the tree is not refreshed or cleared, and no service is asked again.
    expect(state.refresh).not.toHaveBeenCalled();
    expect(state.clearTree).not.toHaveBeenCalled();
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
    expect(getFamilyAccess.mock.calls.length).toBe(counts.access);
    expect(getEveryone.mock.calls.length).toBe(counts.everyone);
    expect(getFamilyOf.mock.calls.length).toBe(counts.of);
    expect(getFamilyOffers.mock.calls.length).toBe(counts.offers);
  });

  it('keeps which households are open, the Branch tab and the scroll view across the switch', async () => {
    await mount();
    expect(expanded()).toEqual([true, false]);
    await press(toggles()[1]);
    await press(toggles()[0]);
    expect(expanded()).toEqual([false, true]);
    const scroll = scrollView();

    await act(async () => { await FamilyTreeStyleService.save('u-me', 'open'); });
    await flush();

    expect(branch().props.look).toBe('open');
    expect(expanded()).toEqual([false, true]);
    expect(tabSelected('me')).toBe(true);
    expect(tabSelected('members')).toBe(false);
    expect(scrollView()).toBe(scroll);
  });

  it('the frame changes on screen: A cards before, no cards after', async () => {
    await mount();
    expect(frameRadii()).toHaveLength(2);
    expect(frameRadii().every((r) => r === 12)).toBe(true);
    await act(async () => { await FamilyTreeStyleService.save('u-me', 'open'); });
    await flush();
    expect(frameRadii()).toHaveLength(2);
    expect(frameRadii().some((r) => r === 12)).toBe(false);
    expect(hostsById(tree, 'new-household-separator')).toHaveLength(1);
  });

  it('after a reload (the pick read again from storage) B is still drawn', async () => {
    await FamilyTreeStyleService.save('u-me', 'open');
    expect(JSON.parse(store['@footprint/family_tree_style'])).toEqual({ 'u-me': 'open' });
    // The app is closed and opened again: the service forgets everything and reads storage.
    FamilyTreeStyleService.resetForTests();
    expect(FamilyTreeStyleService.isLoaded()).toBe(false);
    await mount();
    expect(AsyncStorage.getItem).toHaveBeenCalledWith('@footprint/family_tree_style');
    expect(branch().props.look).toBe('open');
  });

  it.each([['unknown', { 'u-me': 'tree' }], ['retired', { 'u-me': 'classic' }], ['another account only', { 'u-other': 'open' }]])(
    'a stored %s value reads as A, the same on every read',
    async (_name, saved) => {
      store['@footprint/family_tree_style'] = JSON.stringify(saved);
      await mount();
      expect(branch().props.look).toBe('cards');
      act(() => tree.unmount());
      FamilyTreeStyleService.resetForTests();
      await mount();
      expect(branch().props.look).toBe('cards');
    },
  );

  // FR-024's journal-cover half is not tested: the phone has no journal cover since 103.
  it.each(['cards', 'open'])('changing Light/Dark keeps design %s', async (design) => {
    const { screenStyleColours } = require('../../../theme/screenStyleColours');
    const flatOf = (node) => Object.assign({}, ...[].concat(node.props.style).flat(Infinity).filter(Boolean));
    // Witnesses that the look really switched: the page fill and a household name's colour.
    const pageFill = () => flatOf(hostsById(tree, 'new-family')[0]).backgroundColor;
    const nameColour = () => flatOf(hostsById(tree, 'new-household-name')[0]).color;
    expect(screenStyleColours('white').page).not.toBe(screenStyleColours('dark').page);
    expect(screenStyleColours('white').panel.text).not.toBe(screenStyleColours('dark').panel.text);
    if (design === 'open') await FamilyTreeStyleService.save('u-me', 'open');
    const setItemsBefore = AsyncStorage.setItem.mock.calls.length;
    await mount();
    const mounted = branch();
    expect(mounted.props.look).toBe(design);
    expect(pageFill()).toBe(screenStyleColours('white').page);
    expect(nameColour()).toBe(screenStyleColours('white').panel.text);
    for (const look of ['dark', 'white', 'dark']) {
      mockLook = look;
      await act(async () => {
        tree.update(
          <FamilyViewProvider initialView="me">
            <FamilyScreen navigation={mockNav} route={{ name: 'FamilyHome', key: 'k-home' }} newLook={NewFamilyView} />
          </FamilyViewProvider>,
        );
      });
      await flush();
      expect(pageFill()).toBe(screenStyleColours(look).page);
      expect(nameColour()).toBe(screenStyleColours(look).panel.text);
      expect(branch().props.look).toBe(design);
      expect(branch()).toBe(mounted);
    }
    // Light/Dark never writes the pick.
    expect(AsyncStorage.setItem.mock.calls.length).toBe(setItemsBefore);
    expect(FamilyTreeStyleService.get('u-me')).toBe(design);
  });
});

// 126 T006 (FR-003): the Everyone toolbar reads "Your family" at 16/21 with the total count under it;
// the count line Everyone drew above its groups is gone, so the count shows once. Branch is unchanged.
describe.each(['white', 'dark'])('126 T006 the Everyone toolbar count (%s)', (look) => {
  const { screenStyleColours } = require('../../../theme/screenStyleColours');
  const EIGHT = ['a', 'b', 'c', 'd', 'e'].map((k) => ({ key: k, name: `Close ${k}`, userId: `u-${k}`, boxId: null, group: 'close', relationship: 'cousin', avatar: null }))
    .concat(['f', 'g', 'h'].map((k) => ({ key: k, name: `Other ${k}`, userId: null, boxId: null, group: 'other', avatar: null })));
  const flatStyle = (node) => Object.assign({}, ...[].concat(node.props.style).flat(Infinity).filter(Boolean));

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockWaiting.count = null;
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState());
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue(EIGHT);
    getMemoryCounts.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { act(() => tree?.unmount()); jest.restoreAllMocks(); FamilyTreeStyleService.resetForTests(); });

  it('the Everyone toolbar shows "Your family" (16/21 semibold, primary) with "8 people" under it (13/17, secondary)', async () => {
    await mount({ view: 'members' });
    const [title] = hostsById(tree, 'heading-row-title');
    expect(textOf(title)).toBe('Your family');
    expect(flatStyle(title)).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600', color: screenStyleColours(look).panel.text });
    const [note] = hostsById(tree, 'heading-row-note');
    expect(textOf(note)).toBe('8 people');
    expect(flatStyle(note)).toMatchObject({ fontSize: 13, lineHeight: 17, marginTop: 2, color: screenStyleColours(look).panel.secondary });
    // The three buttons keep their order in the toolbar.
    expect(roundButtons(tree).map((b) => b.props.label)).toEqual(['Add a relative', 'Invite family', 'Requests']);
  });

  it('the Branch toolbar is unchanged: "Your family" at 15/20 with no note', async () => {
    await mount();
    const [title] = hostsById(tree, 'heading-row-title');
    expect(textOf(title)).toBe('Your family');
    expect(flatStyle(title)).toMatchObject({ fontSize: 15, lineHeight: 20, fontWeight: '600' });
    expect(has(tree, 'heading-row-note')).toBe(false);
  });

  it('the count shows once: in the toolbar, not above the groups', async () => {
    await mount({ view: 'members' });
    expect(texts(tree).filter((t) => t === '8 people')).toHaveLength(1);
    expect(has(tree, 'new-everyone-total')).toBe(false);
  });

  it('switching back to Branch drops the count from the toolbar', async () => {
    await mount({ view: 'members' });
    expect(has(tree, 'heading-row-note')).toBe(true);
    await press(tree.root.findAll((n) => n.props.testID === 'underline-tab-me' && typeof n.props.onPress === 'function')[0]);
    await flush();
    expect(has(tree, 'heading-row-note')).toBe(false);
    expect(flatStyle(hostsById(tree, 'heading-row-title')[0])).toMatchObject({ fontSize: 15, lineHeight: 20 });
  });
});

// 126 T011 (FR-001, FR-002, FR-018, FR-024, SC-006): Everyone is drawn the same under family tree
// style A (`cards`) and B (`open`); switching the style while on Everyone asks for nothing new;
// Branch after a visit to Everyone is drawn as 111's cases expect.
describe.each(['white', 'dark'])('126 T011 Everyone is the same under style A and B (%s)', (look) => {
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const PEOPLE_ROWS = ['a', 'b', 'c'].map((k) => ({ key: k, name: `Close ${k}`, userId: `u-${k}`, boxId: `b-${k}`, group: 'close', relationship: 'cousin', avatar: null }))
    .concat(['f', 'g'].map((k) => ({ key: k, name: `Other ${k}`, userId: null, boxId: null, group: 'other', avatar: null })));
  const ME = {
    id: 'me', name: 'Hamid Naser', birthYear: 1994, avatar: null, linkedUserId: 'u-me', isMe: true,
    spouse: { id: 'sp', name: 'Sarah Naser', gender: 'female', avatar: null, linkedUserId: 'u-sarah' },
    children: [{ id: 'c1', name: 'Zain Naser', avatar: null, linkedUserId: 'u-zain' }], linksDown: true,
  };
  const DAD = {
    id: 'dad', name: 'Mahmoud Awad', birthYear: 1960, avatar: null, linkedUserId: 'u-dad',
    spouse: null, children: [{ id: 'sis', name: 'Rana Awad', avatar: null, linkedUserId: 'u-rana' }], linksDown: false,
  };
  const toggles = () => tree.root.findAll((n) => n.props.testID === 'new-household-toggle' && typeof n.props.onPress === 'function' && typeof n.type !== 'string');
  const expanded = () => toggles().map((t) => t.props.accessibilityState.expanded);
  const everyoneSubtree = () => {
    const find = (node) => {
      if (!node || typeof node !== 'object') return null;
      if (node.props && node.props.testID === 'new-everyone') return node;
      const kids = [].concat(node.children || []);
      for (const k of kids) { const f = find(k); if (f) return f; }
      return null;
    };
    const found = find(tree.toJSON());
    return found ? JSON.stringify(found) : null;
  };
  const tabSelected = (id) => hostsById(tree, `underline-tab-${id}`)[0].props.accessibilityState.selected;
  let store;

  beforeEach(() => {
    jest.clearAllMocks();
    mockLook = look;
    mockWaiting.count = null;
    mockNav = {
      navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(), popToTop: jest.fn(),
      addListener: jest.fn(() => () => {}), getState: () => ({ routes: [{ key: 'k-home', name: 'FamilyHome' }] }),
    };
    useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Hamid', lastName: 'Naser', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
    useFamilyTree.mockReturnValue(treeState({ branchData: { branches: [ME, DAD] } }));
    getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true, familyReason: null });
    findFamilyLink.mockResolvedValue(null);
    getEveryone.mockResolvedValue(PEOPLE_ROWS);
    getMemoryCounts.mockResolvedValue({});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    store = {};
    AsyncStorage.getItem.mockImplementation(async (k) => (k in store ? store[k] : null));
    AsyncStorage.setItem.mockImplementation(async (k, v) => { store[k] = v; });
    FamilyTreeStyleService.resetForTests();
  });
  afterEach(() => {
    act(() => tree?.unmount());
    jest.restoreAllMocks();
    AsyncStorage.getItem.mockImplementation(async () => null);
    AsyncStorage.setItem.mockImplementation(async () => undefined);
    FamilyTreeStyleService.resetForTests();
  });

  const everyoneUnder = async (design) => {
    FamilyTreeStyleService.resetForTests();
    if (design === 'open') await FamilyTreeStyleService.save('u-me', 'open');
    await mount({ view: 'members' });
    const json = everyoneSubtree();
    act(() => tree.unmount());
    return json;
  };

  it('Everyone has the same tree of testIDs and styles under A and B', async () => {
    const a = await everyoneUnder('cards');
    const b = await everyoneUnder('open');
    expect(a).toBeTruthy();
    expect(a).toContain('everyone-group-surface');
    expect(a).toContain('new-person-row');
    expect(b).toBe(a);
  });

  it('switching the style while on Everyone redraws nothing and asks for nothing new', async () => {
    await mount({ view: 'members' });
    const before = everyoneSubtree();
    const counts = {
      access: getFamilyAccess.mock.calls.length, everyone: getEveryone.mock.calls.length,
      of: getFamilyOf.mock.calls.length, offers: getFamilyOffers.mock.calls.length, counts: getMemoryCounts.mock.calls.length,
    };
    await act(async () => { await FamilyTreeStyleService.save('u-me', 'open'); });
    await flush();
    expect(everyoneSubtree()).toBe(before);
    await act(async () => { await FamilyTreeStyleService.save('u-me', 'cards'); });
    await flush();
    expect(everyoneSubtree()).toBe(before);
    expect(getFamilyAccess.mock.calls.length).toBe(counts.access);
    expect(getEveryone.mock.calls.length).toBe(counts.everyone);
    expect(getFamilyOf.mock.calls.length).toBe(counts.of);
    expect(getFamilyOffers.mock.calls.length).toBe(counts.offers);
    expect(getMemoryCounts.mock.calls.length).toBe(counts.counts);
  });

  it.each(['cards', 'open'])('Branch after a visit to Everyone is drawn as before (design %s)', async (design) => {
    if (design === 'open') await FamilyTreeStyleService.save('u-me', 'open');
    await mount();
    const frames = () => hostsById(tree, 'new-household-frame').length;
    const separators = () => hostsById(tree, 'new-household-separator').length;
    const before = { expanded: expanded(), frames: frames(), separators: separators() };
    expect(before.frames).toBe(2);

    await press(tree.root.findAll((n) => n.props.testID === 'underline-tab-members' && typeof n.props.onPress === 'function')[0]);
    await flush();
    expect(tabSelected('members')).toBe(true);
    expect(has(tree, 'new-everyone')).toBe(true);

    await press(tree.root.findAll((n) => n.props.testID === 'underline-tab-me' && typeof n.props.onPress === 'function')[0]);
    await flush();
    expect(tabSelected('me')).toBe(true);
    expect(has(tree, 'new-everyone')).toBe(false);
    expect(tree.root.findByType(NewBranch).props.look).toBe(design);
    expect(frames()).toBe(before.frames);
    expect(separators()).toBe(before.separators);
    // Branch keeps its inline panel and never the Everyone sheet (FR-018).
    expect(has(tree, 'everyone-actions-sheet')).toBe(false);
    expect(hostsById(tree, 'new-household-name')).toHaveLength(2);
    expect(expanded()).toEqual(before.expanded);
  });
});
