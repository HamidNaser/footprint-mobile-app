/**
 * 066 T021 (FR-002, US3 scenario 2) -- the author opens a family member's journal and the offer is
 * there: "N of your Family memories are not shared with X", Share all and Choose, no No thanks --
 * and it is still there after No thanks on the Family screen (dismissed is shown). Only Choose when
 * just "others" exist. A failed read shows nothing misleading and never blocks the journal.
 */
jest.setTimeout(30000);

jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { VideoView: (props) => ReactLib.createElement(View, props, props.children), useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })) };
});
jest.mock('react-native-maps', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Stub = (props) => ReactLib.createElement(View, props, props.children);
  return { __esModule: true, default: Stub, Marker: Stub, Callout: Stub, Polyline: Stub, PROVIDER_GOOGLE: 'google' };
});
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
  useMicrophonePermissions: () => [{ granted: true }, jest.fn()],
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  MediaTypeOptions: { All: 'All', Images: 'Images', Videos: 'Videos' },
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAssetInfoAsync: jest.fn(async () => ({})),
  getAssetsAsync: jest.fn(async () => ({ assets: [] })),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined),
    multiRemove: jest.fn(async () => undefined), getAllKeys: jest.fn(async () => []),
  },
}));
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
jest.mock('../../components/journal/JournalEntryCard', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Card = () => ReactLib.createElement(View, null);
  return { __esModule: true, JournalEntryCard: Card, default: Card, isOwnMemory: () => false };
});
jest.mock('../../services/JournalCalendarService', () => ({
  getCalendar: jest.fn(async () => ({ days: [], months: [], years: [] })),
  getPeriod: jest.fn(async () => []),
  getDay: jest.fn(async () => []),
}));
jest.mock('../../services/SocialService', () => ({
  getUserEntries: jest.fn(async () => []),
  adaptEntry: (entry) => entry,
  authFetch: jest.fn(),
}));
jest.mock('../../services/RequestsService', () => ({
  proposeWord: jest.fn(),
  withdrawProposal: jest.fn(),
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me' }, accessToken: 'token-1' }),
}));
jest.mock('../../services/RequestsService', () => ({ proposeWord: jest.fn(), withdrawProposal: jest.fn() }));
jest.mock('../../services/FamilyOfferService', () => ({
  getFamilyOffers: jest.fn(), shareAll: jest.fn(), shareSome: jest.fn(), dismissOffer: jest.fn(),
  refreshLocalMemories: jest.fn(() => Promise.resolve()),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import PersonJournalScreen from '../PersonJournalScreen';
import { getFamilyOffers, shareAll, refreshLocalMemories } from '../../services/FamilyOfferService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ROUTE = {
  person: { id: 'u-omar', name: 'Omar Haddad', avatar: null },
  isGroup: false,
  userId: 'u-omar',
  relationship: 'Father',
  relationshipNotSet: false,
  notInTree: false,
  linkId: 'link-1',
  canSetRelationship: false,
};

let trees = [];
const settle = async (times = 6) => { for (let i = 0; i < times; i += 1) { await act(async () => {}); } };
const mount = async (params) => {
  let tree;
  const nav = { goBack: jest.fn(), navigate: jest.fn(), setParams: jest.fn() };
  await act(async () => {
    tree = renderer.create(<PersonJournalScreen route={{ params }} navigation={nav} />);
  });
  await settle();
  trees.push(tree);
  return { tree, nav };
};
afterEach(() => { trees.forEach((t) => act(() => t.unmount())); trees = []; jest.clearAllMocks(); });

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const allText = (tree) => tree.root.findAllByType(Text).map(textOf).join(' | ');
const has = (tree, id) => tree.root.findAllByProps({ testID: id }).length > 0;
const tap = async (tree, id) => {
  const node = tree.root.findAllByProps({ testID: id }).find((n) => typeof n.props.onPress === 'function');
  await act(async () => { node.props.onPress(); });
  await settle();
};

describe('the offer on a family member\'s journal', () => {
  it('says how many are not shared, with Share all and Choose and no No thanks', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: false }]);
    const { tree } = await mount(ROUTE);
    expect(allText(tree)).toContain('12 of your Family memories are not shared with Omar.');
    expect(has(tree, 'family-offer-share-all')).toBe(true);
    expect(has(tree, 'family-offer-choose')).toBe(true);
    expect(has(tree, 'family-offer-dismiss')).toBe(false);
  });

  it('is still there after No thanks (dismissed is shown)', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: true }]);
    const { tree } = await mount(ROUTE);
    expect(allText(tree)).toContain('12 of your Family memories are not shared with Omar.');
    expect(has(tree, 'family-offer-share-all')).toBe(true);
  });

  it('shows Choose alone when only "others" exist', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 0, otherCount: 4, dismissed: false }]);
    const { tree } = await mount(ROUTE);
    expect(has(tree, 'family-offer-choose')).toBe(true);
    expect(has(tree, 'family-offer-share-all')).toBe(false);
    expect(allText(tree)).not.toMatch(/0 of your Family/);
  });

  it('shows nothing when there is nothing to share, or the person has no offer', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 0, otherCount: 0, dismissed: false }, { personId: 'u-other', count: 3, otherCount: 0 }]);
    const { tree } = await mount(ROUTE);
    expect(has(tree, 'family-offer-choose')).toBe(false);
    expect(allText(tree)).not.toMatch(/not shared with/);
  });

  it('Choose opens the Choose screen for this person', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 2, dismissed: false }]);
    const { tree, nav } = await mount(ROUTE);
    await tap(tree, 'family-offer-choose');
    expect(nav.navigate).toHaveBeenCalledWith('FamilyOffer', { personId: 'u-omar', count: 12, name: 'Omar' });
  });

  it('Share all shares this person\'s memories and refreshes the phone\'s own copy', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: false }]);
    shareAll.mockResolvedValue({ shared: 12, failedIds: [], remaining: 0 });
    const { tree } = await mount(ROUTE);
    await tap(tree, 'family-offer-share-all');
    expect(shareAll).toHaveBeenCalledWith('u-omar', 'token-1');
    expect(refreshLocalMemories).toHaveBeenCalled();
    expect(allText(tree)).toContain('Shared 12 memories with Omar.');
  });

  it('a failed read shows no offer and no "nothing to share", and the journal still opens', async () => {
    getFamilyOffers.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const { tree } = await mount(ROUTE);
    expect(has(tree, 'family-offer-choose')).toBe(false);
    expect(allText(tree)).not.toMatch(/nothing to share|not shared with/i);
    expect(allText(tree)).toContain("Omar Haddad's Journal");
  });

  it('never reads or shows offers on somebody else\'s family', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0 }]);
    const { tree } = await mount({ ...ROUTE, treeOwnerId: 'someone-else' });
    expect(getFamilyOffers).not.toHaveBeenCalled();
    expect(has(tree, 'family-offer-choose')).toBe(false);
  });

  it('never shows it for a group book', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0 }]);
    const { tree } = await mount({ isGroup: true, groupName: 'Household', persons: [{ id: 'u-omar', name: 'Omar', userId: 'u-omar' }] });
    expect(has(tree, 'family-offer-choose')).toBe(false);
  });
});
