/**
 * 038 T022 -- the ⋮ on Friends' cards (FR-005, prototype `friends-menu`).
 *
 * `FriendListCard` (List tab) and the Tree tab's `FriendCard` each gain a ⋮, but only for a
 * friend with an account -- a friend with none gets no ⋮ at all (spec Edge Cases: "A friend
 * without an account, if one appears on Friends, gets no ⋮"). Tapping it opens the same
 * `PersonSheet` (T009) as Family, but with a fixed `[{kind: 'viewProfile'}]` row -- friends are
 * always connected (research R9), so there is no access check and no "Show family" row at all
 * (friends are not family-tree people). Tapping View profile navigates to `PersonProfile` with
 * `from: 'Friends'` (T020), and leaves the Friends screen's own tab state untouched so a
 * `goBack` pop returns exactly where the viewer left it.
 */
jest.mock('../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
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

jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/SocialService', () => ({ getFriends: jest.fn() }));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FriendsScreen from '../FriendsScreen';
import { useAuth } from '../../context/AuthContext';
import * as SocialService from '../../services/SocialService';
import { block, getSent } from '../../services/RequestsService';
import { clearFamilyTreeCache } from '../../hooks/useFamilyTree';

global.IS_REACT_ACT_ENVIRONMENT = true;

// A friend with an account (the normal case) and one without (the edge case -- "if one
// appears on Friends" per the spec; getFriends does not produce this today, but the card must
// not assume it never will). Neither has an education/work recorded, so on the Tree tab both
// fall into "Not in a group" -- `lina`, with an education, exists only so at least one category
// renders: `TreeView` draws the ungrouped section only once `categories.length > 0` (its own
// early-return empty state otherwise covers the whole screen, friend cards included).
const samir = { id: 'u-samir', name: 'Samir Nasser', avatar: null, location: null, birthday: null, education: null, work: null };
const guest = { id: null, name: 'No Account Guest', avatar: null, location: null, birthday: null, education: null, work: null };
const lina = { id: 'u-lina', name: 'Lina Barakat', avatar: null, location: null, birthday: null, education: 'MIT', work: null };

let navigation;

beforeEach(() => {
  jest.clearAllMocks();
  block.mockResolvedValue(undefined);
  getSent.mockResolvedValue([]);
  useAuth.mockReturnValue({ user: { id: 'u-hamid', avatarUrl: null }, accessToken: 'tok' });
  navigation = { navigate: jest.fn() };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

async function mount(friends, view) {
  SocialService.getFriends.mockResolvedValue(friends);
  let root;
  await act(async () => { root = renderer.create(<FriendsScreen navigation={navigation} />); });
  await flush();
  if (view) {
    const toggle = root.root.findAll((n) => n.type === Text && n.props.children === view)[0];
    await act(async () => { parentTouchable(toggle).props.onPress(); });
  }
  return root;
}

function parentTouchable(node) {
  let at = node.parent;
  while (at && at.type !== TouchableOpacity) at = at.parent;
  return at;
}

const menuButtons = (root) => root.root.findAll(
  (n) => n.type === TouchableOpacity && n.props.testID === 'friend-menu-button',
);
const menuButtonFor = (root, name) => menuButtons(root).find((b) => b.props.accessibilityLabel.includes(name));

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const includesText = (root, needle) =>
  root.root.findAll((n) => n.type === Text).some((n) => textOf(n).includes(needle));

describe('FriendsScreen menu: a ⋮ only on a friend with an account (FR-005, prototype friends-menu)', () => {
  it('List tab: a friend with an account has a ⋮', async () => {
    const root = await mount([samir]);
    expect(menuButtonFor(root, 'Samir Nasser')).toBeDefined();
  });

  it('List tab: a friend with no account has no ⋮', async () => {
    const root = await mount([guest]);
    expect(menuButtons(root)).toHaveLength(0);
  });

  it('Tree tab (the ungrouped section): same rule holds', async () => {
    const root = await mount([lina, samir, guest], 'Tree');
    expect(menuButtonFor(root, 'Samir Nasser')).toBeDefined();
    expect(menuButtonFor(root, 'Lina Barakat')).toBeDefined();
    expect(menuButtonFor(root, 'No Account Guest')).toBeUndefined();
    expect(menuButtons(root)).toHaveLength(2);
  });
});

describe('FriendsScreen menu: tapping ⋮ opens PersonSheet with View profile only (FR-005)', () => {
  it('opens the sheet with the friend\'s name and exactly one row: View profile, enabled', async () => {
    const root = await mount([samir]);
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();

    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-name')[0].props.children).toBe('Samir Nasser');
    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    expect(viewProfile).toBeDefined();
    expect(viewProfile.props.disabled).toBe(false);
    // Friends aren't family-tree people -- there is no family to show, so no such row at all.
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-showFamily')).toHaveLength(0);
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewDetails')).toHaveLength(0);
  });

  it('closes on Cancel, with nothing navigated', async () => {
    const root = await mount([samir]);
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();
    const cancel = root.root.findAll((n) => n.props?.testID === 'person-sheet-cancel-button')[0];
    await act(async () => { cancel.props.onPress(); });

    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet')).toHaveLength(0);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});

describe('FriendsScreen menu: View profile navigates to PersonProfile with from: Friends (T020), tab kept on return', () => {
  it('List tab: tapping View profile navigates with the account id, the name, and from: Friends, and closes the sheet', async () => {
    const root = await mount([samir]);
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    // The failure Notice (PersonProfileScreen) renders this name as "Can't show
    // ${name}'s profile right now" before the profile loads (FR-025 / phone-screens.md's
    // wording contract) -- it must be Samir's first name only, not the full name the row
    // (and person-sheet-name) shows.
    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', {
      userId: 'u-samir',
      name: 'Samir',
      from: 'Friends',
    });
    expect(root.root.findAll((n) => n.props?.testID === 'person-sheet')).toHaveLength(0);
  });

  it('Tree tab: the tap leaves the Tree tab\'s own content on screen, so a goBack pop returns to it, not List', async () => {
    const root = await mount([lina, samir], 'Tree');
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();

    const viewProfile = root.root.findAll((n) => n.props?.testID === 'person-sheet-row-viewProfile')[0];
    await act(async () => { viewProfile.props.onPress(); });

    expect(navigation.navigate).toHaveBeenCalledWith('PersonProfile', expect.objectContaining({ from: 'Friends' }));
    // The Tree tab's own content (Lina's education group, and Samir in "Not in a group") is
    // still drawn -- the navigate call did not reset `activeView` back to List.
    expect(includesText(root, 'Samir Nasser')).toBe(true);
    expect(includesText(root, 'Lina Barakat')).toBe(true);
    expect(includesText(root, 'Not in a group (1)')).toBe(true);
  });
});

describe('FriendsScreen menu: Block (039 T034, FR-022)', () => {
  const byTestId = (root, id) => root.root.findAll((n) => n.props?.testID === id);

  it("the sheet gains Block; confirming blocks the friend's account and reloads the list", async () => {
    const root = await mount([samir]);
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();
    expect(byTestId(root, 'person-sheet-row-block').length).toBeGreaterThan(0);
    await act(async () => { byTestId(root, 'person-sheet-row-block')[0].props.onPress(); });
    await flush();
    expect(byTestId(root, 'person-sheet')).toHaveLength(0);
    expect(includesText(root, 'Block Samir Nasser?')).toBe(true);
    expect(includesText(root, 'stays visible')).toBe(false);
    SocialService.getFriends.mockClear();
    await act(async () => { byTestId(root, 'block-sheet-confirm')[0].props.onPress(); });
    await flush();
    expect(block).toHaveBeenCalledWith('u-samir', 'tok');
    expect(SocialService.getFriends).toHaveBeenCalled();
  });

  it('048 T027: a successful block clears the saved family tree; a failed one does not', async () => {
    const root = await mount([samir]);
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();
    await act(async () => { byTestId(root, 'person-sheet-row-block')[0].props.onPress(); });
    await flush();
    clearFamilyTreeCache.mockClear();
    block.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    await act(async () => { byTestId(root, 'block-sheet-confirm')[0].props.onPress(); });
    await flush();
    expect(clearFamilyTreeCache).not.toHaveBeenCalled();
    await act(async () => { byTestId(root, 'block-sheet-confirm')[0].props.onPress(); });
    await flush();
    expect(clearFamilyTreeCache).toHaveBeenCalledTimes(1);
  });

  it('an unopened invitation adds the reminder', async () => {
    getSent.mockResolvedValue([{ id: 'i1', type: 'invitation', expired: false }]);
    const root = await mount([samir]);
    await act(async () => { menuButtonFor(root, 'Samir Nasser').props.onPress(); });
    await flush();
    await act(async () => { byTestId(root, 'person-sheet-row-block')[0].props.onPress(); });
    await flush();
    expect(includesText(root, 'Did you send them an invitation? Withdraw it in Sent by you.')).toBe(true);
  });
});
