// 092 T008 (FR-002 to FR-005, FR-018, FR-019, FR-020, FR-025, SC-002, SC-005, SC-006): the New
// Friends screen, plugged into the real FriendsScreen through its New-only `newLook` prop. Header,
// tabs, heading row (Invite a friend, Requests with today's waiting count), what is gone, the
// loading, failed, empty and "nothing to group by" states, pull to refresh on both tabs, the silent
// reload on focus, and the colours in White and Dark with two covers.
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
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}`, style: { color: 'black' } }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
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
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../services/SocialService', () => ({ getFriends: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFriendLinkId: jest.fn() }));
jest.mock('../../../services/ProfileService', () => ({ removeFriend: jest.fn() }));
jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
const mockUseWaitingCount = jest.fn(() => mockWaiting.count);
jest.mock('../../../hooks/useWaitingCount', () => ({ useWaitingCount: (...args) => mockUseWaitingCount(...args) }));

import React from 'react';
import { ActivityIndicator, Modal, RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FriendsScreen from '../../../screens/FriendsScreen';
import NewFriendsView from '../NewFriendsView';
import { useAuth } from '../../../context/AuthContext';
import { getFriends } from '../../../services/SocialService';
import { RoundIconButton } from '../../frame/RoundIconButton';
import { screenStyleColours } from '../../../theme/screenStyleColours';

global.IS_REACT_ACT_ENVIRONMENT = true;

const LINA = { id: 'u-lina', name: 'Lina Haddad', avatar: null, location: 'Amman', birthday: null, education: 'University of Jordan', work: null };
const PRIYA = { id: 'u-priya', name: 'Priya Shah', avatar: null, location: 'Seattle', birthday: 'March 4', education: 'MIT', work: 'Microsoft' };
const SAM = { id: 'u-sam', name: 'Sam Lee', avatar: null, location: 'Boston', birthday: null, education: null, work: null };
const NOEL = { id: 'u-noel', name: 'Noel Park', avatar: null, location: null, birthday: null, education: null, work: null };

const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const hostsById = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const has = (tree, id) => hostsById(tree, id).length > 0;
const byLabel = (tree, label) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function'
  && typeof n.type !== 'string')[0];
const roundButtons = (tree) => tree.root.findAllByType(RoundIconButton);
const press = (node) => act(async () => { node.props.onPress(); });
const flat = (node) => StyleSheet.flatten(node.props.style) || {};
const tabLabels = (tree) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab')
  .map((t) => texts({ root: t }).join(''));
const selected = (tree, id) => hostsById(tree, `underline-tab-${id}`)[0].props.accessibilityState.selected;
const chooseTab = (tree, id) => act(async () => {
  tree.root.findAll((n) => n.props.testID === `underline-tab-${id}` && typeof n.props.onPress === 'function')[0].props.onPress();
});
/** Is `node` inside the screen's ScrollView, and does that ScrollView carry a RefreshControl? */
const inRefreshableScroll = (node) => {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === ScrollView) return Boolean(p.props.refreshControl && p.props.refreshControl.type === RefreshControl);
  }
  return false;
};
const refreshControl = (tree) => {
  const scrolls = tree.root.findAllByType(ScrollView).filter((s) => s.props.refreshControl);
  expect(scrolls).toHaveLength(1);
  return scrolls[0].props.refreshControl;
};

let tree;
let focusListeners;
async function mount() {
  await act(async () => {
    tree = renderer.create(<FriendsScreen navigation={mockNav} route={{ name: 'FriendsHome', key: 'k-friends' }} newLook={NewFriendsView} />);
  });
  await flush();
  return tree;
}
const focus = async () => {
  await act(async () => { focusListeners.forEach((fn) => fn()); });
  await flush();
};

function setUp(look) {
  jest.clearAllMocks();
  mockLook = look;
  mockWaiting.count = null;
  focusListeners = [];
  mockNav = {
    navigate: jest.fn(), push: jest.fn(), goBack: jest.fn(),
    addListener: jest.fn((event, fn) => {
      if (event === 'focus') focusListeners.push(fn);
      return () => { focusListeners = focusListeners.filter((f) => f !== fn); };
    }),
  };
  useAuth.mockReturnValue({ user: { id: 'u-me', name: 'Hamid Naser', avatarUrl: null }, accessToken: 'tok' });
  getFriends.mockResolvedValue([PRIYA, LINA]);
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
}

describe.each(['white', 'dark'])('New Friends view (%s)', (look) => {
  beforeEach(() => { setUp(look); });
  afterEach(() => { act(() => tree?.unmount()); tree = undefined; jest.restoreAllMocks(); });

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
    it('says "Friends" in the script, and its calendar, bell and picture behave as the frame', async () => {
      await mount();
      expect(has(tree, 'new-friends')).toBe(true);
      const [title] = hostsById(tree, 'new-header-title');
      expect(textOf(title)).toBe('Friends');
      expect([].concat(title.props.style).flat(3).filter(Boolean).some((s) => s.fontFamily === 'DancingScript')).toBe(true);
      await press(byLabel(tree, 'Events'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('Events');
      const bell = tree.root.findAll((n) => n.props.accessibilityLabel === 'Notifications' && typeof n.type !== 'string')[0];
      expect(bell).toBeTruthy();
      expect(bell.props.onPress).toBeUndefined();
      await press(byLabel(tree, 'My Profile'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('Profile');
    });
  });

  describe('tabs', () => {
    it('are List then Tree; List is chosen and shows the cards', async () => {
      await mount();
      expect(tabLabels(tree)).toEqual(['List', 'Tree']);
      expect(selected(tree, 'list')).toBe(true);
      expect(selected(tree, 'tree')).toBe(false);
      expect(has(tree, 'friend-card-list')).toBe(true);
      expect(has(tree, 'friends-tree-you')).toBe(false);
    });

    it('Tree switches to the tree, and List back', async () => {
      await mount();
      await chooseTab(tree, 'tree');
      expect(selected(tree, 'tree')).toBe(true);
      expect(has(tree, 'friends-tree-you')).toBe(true);
      expect(has(tree, 'friend-card-list')).toBe(false);
      expect(texts(tree)).toContain('University of Jordan');
      await chooseTab(tree, 'list');
      expect(has(tree, 'friend-card-list')).toBe(true);
    });

    it('a friend card opens the journal with Classic\'s parameters; a group header opens the group journal', async () => {
      await mount();
      await press(byLabel(tree, 'Priya Shah'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('PersonJournal', {
        person: { id: 'u-priya', name: 'Priya Shah', avatar: null }, isGroup: false, sourceType: 'friend',
      });
      await chooseTab(tree, 'tree');
      const header = tree.root.findAll((n) => typeof n.props.onPress === 'function' && typeof n.type !== 'string'
        && n.props.accessibilityLabel && String(n.props.accessibilityLabel).startsWith('MIT'))[0];
      expect(header).toBeTruthy();
      await press(header);
      expect(mockNav.navigate).toHaveBeenLastCalledWith('PersonJournal', expect.objectContaining({
        isGroup: true, groupName: 'MIT Friends', sourceType: 'friend',
      }));
    });
  });

  describe('heading row', () => {
    it('"YOUR FRIENDS" and two round icons in order, which open Invite and Requests', async () => {
      await mount();
      expect(texts(tree)).toContain('YOUR FRIENDS');
      expect(roundButtons(tree).map((b) => b.props.label)).toEqual(['Invite a friend', 'Requests']);
      await press(byLabel(tree, 'Invite a friend'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewInvite', { kind: 'friend' });
      await press(byLabel(tree, 'Requests'));
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewRequests', { returnTab: 'Friends' });
    });

    it('the count is today\'s useWaitingCount(accessToken, navigation), in the badge and in the name', async () => {
      mockWaiting.count = 3;
      await mount();
      expect(mockUseWaitingCount).toHaveBeenCalledWith('tok', mockNav);
      const requests = byLabel(tree, 'Requests, 3 waiting');
      expect(requests).toBeTruthy();
      const [badge] = requests.findAll((n) => typeof n.type === 'string' && n.props.testID === 'round-icon-button-badge');
      expect(texts({ root: badge })).toEqual(['3']);
      await press(requests);
      expect(mockNav.navigate).toHaveBeenLastCalledWith('NewRequests', { returnTab: 'Friends' });
    });

    it.each([null, 0])('no badge when the count is %p', async (count) => {
      mockWaiting.count = count;
      await mount();
      expect(byLabel(tree, 'Requests')).toBeTruthy();
      expect(has(tree, 'round-icon-button-badge')).toBe(false);
    });
  });

  it('has no full-width Invite, no location or capture button, no star words of its own, no sheet or Modal', async () => {
    await mount();
    expect(has(tree, 'invite-friend-button')).toBe(false);
    expect(has(tree, 'icon-location')).toBe(false);
    expect(has(tree, 'icon-add')).toBe(false);
    expect(has(tree, 'add-someone-modal')).toBe(false);
    expect(has(tree, 'friend-menu-button')).toBe(false);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    // Header, tabs and heading row only once; the old title row is gone.
    expect(hostsById(tree, 'new-header')).toHaveLength(1);
    expect(hostsById(tree, 'underline-tabs')).toHaveLength(1);
    expect(tree.root.findByType(require('../../frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBeFalsy(); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    expect(hostsById(tree, 'heading-row')).toHaveLength(1);
  });

  describe('states', () => {
    it('loading: header, tabs and heading row, with the spinner below', async () => {
      getFriends.mockReturnValue(new Promise(() => {}));
      await mount();
      expect(has(tree, 'new-header')).toBe(true);
      expect(has(tree, 'underline-tabs')).toBe(true);
      expect(has(tree, 'heading-row')).toBe(true);
      const spinners = tree.root.findAllByType(ActivityIndicator);
      expect(spinners).toHaveLength(1);
      expect(has(tree, 'friend-card-list')).toBe(false);
    });

    it.each(['list', 'tree'])('failed with nothing loaded (%s): today\'s texts, inside the pull-to-refresh scroll', async (tab) => {
      getFriends.mockRejectedValue(new Error('down'));
      await mount();
      if (tab === 'tree') await chooseTab(tree, 'tree');
      expect(texts(tree)).toContain('Couldn’t load your friends');
      expect(texts(tree)).toContain('Check your connection and pull down to try again.');
      const [title] = tree.root.findAllByType(Text).filter((n) => textOf(n) === 'Couldn’t load your friends');
      expect(inRefreshableScroll(title)).toBe(true);
      expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    });

    it.each(['list', 'tree'])('no friends (%s): "No friends yet", inside the pull-to-refresh scroll', async (tab) => {
      getFriends.mockResolvedValue([]);
      await mount();
      if (tab === 'tree') await chooseTab(tree, 'tree');
      expect(texts(tree)).toContain('No friends yet');
      expect(texts(tree)).toContain('People you connect with will appear here.');
      const [title] = tree.root.findAllByType(Text).filter((n) => textOf(n) === 'No friends yet');
      expect(inRefreshableScroll(title)).toBe(true);
      expect(texts(tree)).not.toContain('Nothing to group by yet');
    });

    it('friends with no school or workplace: Tree says "Nothing to group by yet"; List still shows them', async () => {
      getFriends.mockResolvedValue([SAM, NOEL]);
      await mount();
      expect(texts(tree)).not.toContain('Nothing to group by yet');
      expect(texts(tree)).toContain('Sam Lee');
      expect(texts(tree)).toContain('Noel Park');
      await chooseTab(tree, 'tree');
      expect(texts(tree)).toContain('Nothing to group by yet');
      expect(texts(tree)).toContain('Groups come from where your friends studied and work. None of them has recorded either yet.');
      const [title] = tree.root.findAllByType(Text).filter((n) => textOf(n) === 'Nothing to group by yet');
      expect(inRefreshableScroll(title)).toBe(true);
      expect(texts(tree)).not.toContain('No friends yet');
    });
  });

  describe('pull to refresh', () => {
    it.each(['list', 'tree'])('the %s sits in a ScrollView whose RefreshControl reads the friends again', async (tab) => {
      await mount();
      if (tab === 'tree') await chooseTab(tree, 'tree');
      const anchor = hostsById(tree, tab === 'list' ? 'friend-card-list' : 'friends-tree-you')[0];
      expect(inRefreshableScroll(anchor)).toBe(true);
      const control = refreshControl(tree);
      expect(control.props.refreshing).toBe(false);
      getFriends.mockClear();
      await act(async () => { await control.props.onRefresh(); });
      expect(getFriends).toHaveBeenCalledTimes(1);
    });

    it('shows the refreshing state while the read is under way, and no spinner over the list', async () => {
      await mount();
      let resolve;
      getFriends.mockReturnValue(new Promise((r) => { resolve = r; }));
      act(() => { refreshControl(tree).props.onRefresh(); });
      await flush();
      expect(refreshControl(tree).props.refreshing).toBe(true);
      expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
      await act(async () => { resolve([PRIYA, LINA]); });
      await flush();
      expect(refreshControl(tree).props.refreshing).toBe(false);
    });

    it('a failed refresh keeps the list shown', async () => {
      await mount();
      getFriends.mockRejectedValue(new Error('down'));
      await act(async () => { await refreshControl(tree).props.onRefresh(); });
      await flush();
      expect(texts(tree)).toContain('Priya Shah');
      expect(texts(tree)).not.toContain('Couldn’t load your friends');
    });
  });

  describe('reload on focus', () => {
    it('reads the friends again, silently, when the screen takes focus after the first load', async () => {
      await mount();
      expect(getFriends).toHaveBeenCalledTimes(1);
      let resolve;
      getFriends.mockReturnValue(new Promise((r) => { resolve = r; }));
      await focus();
      expect(getFriends).toHaveBeenCalledTimes(2);
      // Silent: no spinner, no refreshing state; the list stays.
      expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
      expect(refreshControl(tree).props.refreshing).toBe(false);
      expect(texts(tree)).toContain('Priya Shah');
      await act(async () => { resolve([PRIYA, LINA, SAM]); });
      await flush();
      expect(texts(tree)).toContain('Sam Lee');
    });

    it('a focus before the first load has finished does not read twice', async () => {
      let resolve;
      getFriends.mockReturnValue(new Promise((r) => { resolve = r; }));
      await mount();
      await focus();
      expect(getFriends).toHaveBeenCalledTimes(1);
      await act(async () => { resolve([PRIYA]); });
      await flush();
    });

    it('a failed reload keeps the list shown', async () => {
      await mount();
      getFriends.mockRejectedValue(new Error('down'));
      await focus();
      expect(getFriends).toHaveBeenCalledTimes(2);
      expect(texts(tree)).toContain('Priya Shah');
      expect(texts(tree)).not.toContain('Couldn’t load your friends');
    });

    it('stops listening when the screen goes away', async () => {
      await mount();
      expect(focusListeners.length).toBeGreaterThan(0);
      act(() => tree.unmount());
      tree = undefined;
      expect(focusListeners).toHaveLength(0);
    });
  });
});

// sRGB relative luminance (0 black .. 1 white); the same "light" threshold as 088's familyColours test.
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const LIGHT = 0.35;
const fillsOf = (root) => {
  const out = [];
  root.findAll(() => true).forEach((n) => {
    const bg = n.props.style ? flat(n).backgroundColor : undefined;
    if (typeof bg === 'string') out.push(bg);
    if (typeof n.props.stopColor === 'string') out.push(n.props.stopColor);
  });
  return out;
};

describe.each(['white', 'dark'])('New Friends colours (%s)', (look) => {
  describe('fixed colours', () => {
    let colours;
    beforeEach(() => { setUp(look); colours = screenStyleColours(look); });
    afterEach(() => { act(() => tree?.unmount()); tree = undefined; jest.restoreAllMocks(); });

    it('page, cards, lines and texts are the frame\'s values on both tabs', async () => {
      await mount();
      expect(flat(hostsById(tree, 'new-friends')[0]).backgroundColor).toBe(colours.page);
      const cards = hostsById(tree, 'frame-card').map(flat);
      expect(cards.length).toBeGreaterThan(0);
      cards.forEach((c) => expect([colours.panel.line, colours.panel.strongEdge]).toContain(c.borderColor));
      expect(flat(hostsById(tree, 'heading-row-title')[0]).color).toBe(colours.panel.text);
      await chooseTab(tree, 'tree');
      const stops = tree.root.findAll((n) => n.props.stopColor).map((n) => n.props.stopColor);
      stops.forEach((c) => expect([...colours.panel.card, ...colours.panel.openCard]).toContain(c));
    });

    it('the spinner, the pull-to-refresh and the state texts use the frame colours', async () => {
      getFriends.mockReturnValue(new Promise(() => {}));
      await mount();
      expect(tree.root.findAllByType(ActivityIndicator)[0].props.color).toBe(colours.panel.strong);
      act(() => tree.unmount());
      getFriends.mockResolvedValue([]);
      await mount();
      const control = refreshControl(tree);
      expect(control.props.tintColor).toBe(colours.panel.strong);
      expect(control.props.colors).toEqual([colours.panel.strong]);
      const [title] = tree.root.findAllByType(Text).filter((n) => textOf(n) === 'No friends yet');
      expect(flat(title).color).toBe(colours.panel.text);
    });

    if (look === 'dark') {
      it('Dark never shows a light card or fill, on either tab', async () => {
        await mount();
        const check = () => fillsOf(tree.root)
          .filter((c) => /^#[0-9a-f]{6}$/i.test(c))
          // 103 T002: Dark's accent is a light fill by design (buttons, the chosen mark), not a card.
          .filter((c) => c.toLowerCase() !== colours.panel.strong.toLowerCase())
          .forEach((c) => expect(luminance(c)).toBeLessThan(LIGHT));
        check();
        await chooseTab(tree, 'tree');
        check();
      });
    }
  });
});

// 092 T013 (FR-017, SC-002, SC-003): the three dots open today's "View profile", "Remove" and
// "Block" inline under the friend (List card, Tree box row, the ungrouped row), one at a time, with
// no sheet, Modal or dimmed background. Rows equal Classic's sheet for the same friend. Remove keeps
// both reasons, "Are you sure", the result (still shown after the list reloads), the failure and
// Cancel, through the screen's removeFriendNow. Block keeps its explanation, the reminder, the
// failure and Cancel; the family tree cache is cleared only on success and the list is reloaded.
describe.each(['white', 'dark'])('New Friends inline person actions (%s)', (look) => {
  const { findFriendLinkId, block, getSent } = require('../../../services/RequestsService');
  const { removeFriend } = require('../../../services/ProfileService');
  const { clearFamilyTreeCache } = require('../../../hooks/useFamilyTree');

  beforeEach(() => {
    setUp(look);
    findFriendLinkId.mockResolvedValue('fl-priya');
    removeFriend.mockResolvedValue({ stillConnected: null });
    block.mockResolvedValue(undefined);
    getSent.mockResolvedValue([]);
  });
  afterEach(() => { act(() => tree?.unmount()); tree = undefined; jest.restoreAllMocks(); });

  const SHEETS = ['person-sheet', 'remove-sheet', 'block-person-sheet', 'block-sheet'];
  const dotsFor = (name) => tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
    && n.props.accessibilityLabel === `More options for ${name}`)[0];
  const openAreas = () => hostsById(tree, 'person-actions');
  const anyArea = () => ['person-actions', 'inline-remove', 'inline-remove-done', 'inline-block'].flatMap((id) => hostsById(tree, id));
  const pressId = async (id) => {
    const node = tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && n.props.testID === id)[0];
    expect(node).toBeTruthy();
    await act(async () => { await node.props.onPress(); });
    await flush();
  };
  const openDots = async (name, index = 0) => {
    const all = tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
      && n.props.accessibilityLabel === `More options for ${name}`);
    await act(async () => { all[index].props.onPress(); });
    await flush();
  };
  /** The nearest host whose testID is one of `ids`, above `node`. */
  const holder = (node, ids) => {
    for (let p = node.parent; p; p = p.parent) if (typeof p.type === 'string' && ids.includes(p.props.testID)) return p;
    return null;
  };
  const namesIn = (node) => node.findAll((n) => typeof n.type === 'string' && n.props.testID === 'new-person-name').map(textOf);
  const rowsOfArea = () => {
    const seen = new Map();
    openAreas()[0].findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
      && /^person-actions-row-/.test(n.props.testID || ''))
      .forEach((n) => {
        const kind = n.props.testID.replace('person-actions-row-', '');
        if (!seen.has(kind)) seen.set(kind, { kind, label: n.props.accessibilityLabel, disabled: !!n.props.disabled });
      });
    return [...seen.values()];
  };
  const noOverlay = () => {
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    SHEETS.forEach((id) => expect(has(tree, id)).toBe(false));
  };

  it('List: dots on every friend with an account; they open the three rows under that card, as Classic\'s sheet', async () => {
    // Classic's sheet for the same friend.
    await act(async () => {
      tree = renderer.create(<FriendsScreen navigation={mockNav} route={{ name: 'FriendsHome', key: 'k' }} />);
    });
    await flush();
    const classicDots = tree.root.findAll((n) => n.props.testID === 'friend-menu-button' && typeof n.props.onPress === 'function')[0];
    await act(async () => { classicDots.props.onPress(); });
    const classic = [];
    tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
      && /^person-sheet-row-[a-zA-Z]+$/.test(n.props.testID || ''))
      .forEach((n) => {
        const kind = n.props.testID.replace('person-sheet-row-', '');
        if (!classic.some((r) => r.kind === kind)) classic.push({ kind, label: n.props.accessibilityLabel, disabled: !!n.props.disabled });
      });
    act(() => tree.unmount());

    await mount();
    expect(dotsFor('Priya Shah')).toBeTruthy();
    expect(dotsFor('Lina Haddad')).toBeTruthy();
    expect(anyArea()).toHaveLength(0);
    await openDots('Priya Shah');
    expect(openAreas()).toHaveLength(1);
    const card = holder(openAreas()[0], ['frame-card']);
    expect(namesIn(card)).toEqual(['Priya Shah']);
    expect(rowsOfArea()).toEqual([
      { kind: 'viewProfile', label: 'View profile', disabled: false },
      { kind: 'removeFriend', label: 'Remove', disabled: false },
      { kind: 'block', label: 'Block', disabled: false },
    ]);
    expect(rowsOfArea()).toEqual(classic);
    noOverlay();
  });

  it('one list at a time: another friend\'s dots move it, the same dots close it, a tab change closes it', async () => {
    await mount();
    await openDots('Priya Shah');
    await openDots('Lina Haddad');
    expect(openAreas()).toHaveLength(1);
    expect(namesIn(holder(openAreas()[0], ['frame-card']))).toEqual(['Lina Haddad']);
    await openDots('Lina Haddad');
    expect(anyArea()).toHaveLength(0);

    await openDots('Priya Shah');
    await chooseTab(tree, 'tree');
    expect(anyArea()).toHaveLength(0);
    await chooseTab(tree, 'list');
    expect(anyArea()).toHaveLength(0);
  });

  it('Tree: under the box row tapped only (the same friend in another box stays closed), and under the ungrouped row', async () => {
    getFriends.mockResolvedValue([PRIYA, LINA, NOEL]);
    await mount();
    await chooseTab(tree, 'tree');
    // Priya is in the MIT box and the Microsoft box.
    const priyaDots = tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
      && n.props.accessibilityLabel === 'More options for Priya Shah');
    expect(priyaDots.length).toBeGreaterThanOrEqual(2);
    await openDots('Priya Shah', 0);
    expect(openAreas()).toHaveLength(1);
    const row = holder(openAreas()[0], ['friends-tree-friend']);
    expect(namesIn(row)).toEqual(['Priya Shah']);
    expect(holder(openAreas()[0], ['friends-tree-box'])).toBeTruthy();
    expect(rowsOfArea().map((r) => r.label)).toEqual(['View profile', 'Remove', 'Block']);
    noOverlay();

    await openDots('Noel Park');
    expect(openAreas()).toHaveLength(1);
    expect(holder(openAreas()[0], ['friends-tree-ungrouped'])).toBeTruthy();
    expect(namesIn(holder(openAreas()[0], ['friends-tree-friend']))).toEqual(['Noel Park']);
  });

  it('Cancel closes the list', async () => {
    await mount();
    await openDots('Priya Shah');
    await pressId('person-actions-cancel');
    expect(anyArea()).toHaveLength(0);
  });

  it('View profile opens PersonProfile as today (viewProfile) and closes the list', async () => {
    await mount();
    await openDots('Priya Shah');
    await pressId('person-actions-row-viewProfile');
    expect(mockNav.navigate).toHaveBeenLastCalledWith('PersonProfile', { userId: 'u-priya', name: 'Priya', from: 'Friends' });
    expect(anyArea()).toHaveLength(0);
  });

  it('Remove, "End the connection": removeFriendNow\'s request, tree cache cleared, list reloaded; the result stays until Done', async () => {
    await mount();
    await openDots('Priya Shah');
    await pressId('person-actions-row-removeFriend');
    expect(hostsById(tree, 'inline-remove')).toHaveLength(1);
    expect(holder(hostsById(tree, 'inline-remove')[0], ['frame-card'])).toBeTruthy();
    expect(texts(tree)).toContain('Remove Priya Shah?');
    expect(texts(tree)).toContain('Priya isn\'t told which you pick.');
    expect(texts(tree)).toContain('I added the wrong person');
    expect(texts(tree)).toContain('End the connection');
    noOverlay();

    getFriends.mockClear();
    getFriends.mockResolvedValue([LINA]);
    await pressId('inline-remove-ended');
    expect(findFriendLinkId).toHaveBeenCalledWith('u-priya', 'tok');
    expect(removeFriend).toHaveBeenCalledWith('tok', 'fl-priya', 'ended');
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
    expect(getFriends).toHaveBeenCalledTimes(1);
    // The list has been read again without Priya, but the result is still shown under her card.
    expect(hostsById(tree, 'inline-remove-done')).toHaveLength(1);
    expect(texts(tree)).toContain('Removed. You both keep what was already shared.');
    noOverlay();
    await pressId('inline-remove-done-button');
    expect(anyArea()).toHaveLength(0);
    expect(texts(tree)).not.toContain('Priya Shah');
    expect(texts(tree)).toContain('Lina Haddad');
  });

  it('Remove, "I added the wrong person": "Are you sure", Back, then Yes sends wrong_person', async () => {
    await mount();
    await openDots('Priya Shah');
    await pressId('person-actions-row-removeFriend');
    await pressId('inline-remove-wrong');
    expect(texts(tree)).toContain('Are you sure it was the wrong person?');
    await pressId('inline-remove-back');
    expect(texts(tree)).toContain('Remove Priya Shah?');
    await pressId('inline-remove-wrong');
    await pressId('inline-remove-yes');
    expect(removeFriend).toHaveBeenCalledWith('tok', 'fl-priya', 'wrong_person');
    expect(texts(tree)).toContain('Removed. You won\'t see each other\'s memories.');
  });

  it('Remove failure: today\'s failure line, nothing cleared or reloaded; Cancel closes', async () => {
    await mount();
    removeFriend.mockRejectedValue(new Error('down'));
    getFriends.mockClear();
    await openDots('Priya Shah');
    await pressId('person-actions-row-removeFriend');
    await pressId('inline-remove-ended');
    expect(hostsById(tree, 'inline-remove-failed')).toHaveLength(1);
    expect(texts(tree)).toContain('Couldn\'t remove \u2014 try again');
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
    expect(getFriends).not.toHaveBeenCalled();
    await pressId('inline-remove-cancel');
    expect(anyArea()).toHaveLength(0);
    expect(texts(tree)).toContain('Priya Shah');
  });

  it('Block: explanation, the Sent by you reminder; blocks the friend, clears the tree cache, reloads and closes', async () => {
    getSent.mockResolvedValue([{ type: 'invitation', expired: false }]);
    await mount();
    await openDots('Priya Shah');
    await pressId('person-actions-row-block');
    expect(hostsById(tree, 'inline-block')).toHaveLength(1);
    expect(holder(hostsById(tree, 'inline-block')[0], ['frame-card'])).toBeTruthy();
    expect(texts(tree)).toContain('Block Priya Shah?');
    expect(texts(tree)).toContain('You won\'t see each other\'s memories or comments, and Priya can\'t find you or send you requests. Priya isn\'t told.');
    expect(texts(tree)).toContain('Did you send them an invitation? Withdraw it in Sent by you.');
    noOverlay();

    getFriends.mockClear();
    getFriends.mockResolvedValue([LINA]);
    await pressId('inline-block-confirm');
    expect(block).toHaveBeenCalledWith('u-priya', 'tok');
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
    expect(getFriends).toHaveBeenCalledTimes(1);
    expect(anyArea()).toHaveLength(0);
    expect(texts(tree)).not.toContain('Priya Shah');
  });

  it('Block failure: today\'s failure line, the tree cache is not cleared and nothing reloads; Cancel closes', async () => {
    await mount();
    block.mockRejectedValue(new Error('down'));
    getFriends.mockClear();
    await openDots('Priya Shah');
    await pressId('person-actions-row-block');
    expect(texts(tree)).not.toContain('Did you send them an invitation? Withdraw it in Sent by you.');
    await pressId('inline-block-confirm');
    expect(hostsById(tree, 'inline-block-failed')).toHaveLength(1);
    expect(texts(tree)).toContain('Couldn\'t block \u2014 try again');
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
    expect(getFriends).not.toHaveBeenCalled();
    await pressId('inline-block-cancel');
    expect(anyArea()).toHaveLength(0);
  });

  it('Block from a Tree box row acts on that friend', async () => {
    await mount();
    await chooseTab(tree, 'tree');
    await openDots('Lina Haddad');
    await pressId('person-actions-row-block');
    await pressId('inline-block-confirm');
    expect(block).toHaveBeenCalledWith('u-lina', 'tok');
  });

  it('SC-003: every action of today\'s friend menu is reachable from both tabs', async () => {
    await mount();
    for (const tab of ['list', 'tree']) {
      await chooseTab(tree, tab);
      await openDots('Priya Shah');
      expect(rowsOfArea().map((r) => r.kind)).toEqual(['viewProfile', 'removeFriend', 'block']);
      expect(rowsOfArea().every((r) => !r.disabled)).toBe(true);
      await openDots('Priya Shah');
    }
  });
});
