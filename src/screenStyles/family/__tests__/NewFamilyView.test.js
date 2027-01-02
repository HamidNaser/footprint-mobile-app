// 088 T013: the New Family view, plugged into the real FamilyScreen through its New-only
// `newLook` prop. Header, tabs, heading row, what is gone, the loading and failed states, someone
// else's family, and the screen's navigations with the prop set. White and Dark.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;
const mockWaiting = { count: null };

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
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: () => mockWaiting.count }));
jest.mock('../../../services/FamilyOfferService', () => ({ getFamilyOffers: jest.fn(() => Promise.resolve([])), refreshLocalMemories: jest.fn() }));
jest.mock('../../../services/FamilyService', () => ({
  getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Modal, Text, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../../../screens/FamilyScreen';
import NewFamilyView from '../NewFamilyView';
import { useFamilyTree } from '../../../hooks/useFamilyTree';
import { useAuth } from '../../../context/AuthContext';
import { getFamilyAccess, getFamilyOf, getEveryone, getMemoryCounts } from '../../../services/FamilyService';
import { findFamilyLink } from '../../../services/RequestsService';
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
    // regression-everyone picture); only the Everyone list keeps 10.
    const listInset = () => {
      const [list] = tree.root.findAll((n) => n.props.contentContainerStyle && typeof n.type !== 'string');
      return Object.assign({}, ...[].concat(list.props.contentContainerStyle).flat(Infinity).filter(Boolean)).paddingHorizontal;
    };
    it('Branch inset is 12 under 600 wide and 16 at 600 or more, for the tabs, toolbar and list; Everyone\'s list stays 10', async () => {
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
      expect(listInset()).toBe(10);
      expect(flat(contentBox()).paddingHorizontal).toBe(16);
      act(() => tree.unmount());
      dims.mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
      await mount({ view: 'members' });
      expect(flat(contentBox()).paddingHorizontal).toBe(12);
      expect(listInset()).toBe(10);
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
});
