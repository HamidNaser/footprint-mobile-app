/**
 * 066 T017 -- the Family screen shows an offer card per undismissed person who lacks older
 * memories (above whichever tab is showing), and "N to share" with Choose on that person's row
 * (kept after No thanks).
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
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../hooks/useConnectionStars', () => ({ useConnectionStars: () => undefined }));
jest.mock('../../services/FamilyService', () => ({ getJoins: jest.fn(async () => []), settledJoinIds: () => new Map(),
  getFamilyAccess: jest.fn(), getFamilyOf: jest.fn(), getEveryone: jest.fn(), getMemoryCounts: jest.fn(),
}));
jest.mock('../../services/FamilyOfferService', () => ({
  getFamilyOffers: jest.fn(), shareAll: jest.fn(), shareSome: jest.fn(), dismissOffer: jest.fn(),
  refreshLocalMemories: jest.fn(() => Promise.resolve()),
}));
jest.mock('../../services/RequestsService', () => ({ block: jest.fn(), getSent: jest.fn(), findFamilyLink: jest.fn() }));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import FamilyScreen from '../FamilyScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { getFamilyAccess, getEveryone, getMemoryCounts } from '../../services/FamilyService';
import { getSent, findFamilyLink } from '../../services/RequestsService';
import { getFamilyOffers, shareAll, dismissOffer, refreshLocalMemories } from '../../services/FamilyOfferService';
import { FamilyViewProvider } from '../../context/FamilyViewContext';

global.IS_REACT_ACT_ENVIRONMENT = true;

const row = (over) => ({
  key: 'k', name: 'Someone', avatar: null, relationship: null, notSet: false, group: 'other', note: null,
  count: null, canSetRelationship: false, userId: null, boxId: null, linkId: null, ...over,
});
const OMAR = row({ key: 'u-omar', name: 'Omar', relationship: 'Parent', group: 'close', userId: 'u-omar', boxId: 'b-omar', linkId: 'l1' });
const HUDA = row({ key: 'u-huda', name: 'Huda', relationship: 'Parent', group: 'close', userId: 'u-huda', linkId: 'l2' });

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const allTexts = (root) => root.root.findAllByType(Text).map(textOf);
const says = (root, what) => allTexts(root).some((t) => t.includes(what));
const byId = (root, id) => root.root.findAllByType(TouchableOpacity).find((n) => n.props.testID === id);
let navigation;

async function mount(initialView = 'members') {
  let root;
  await act(async () => {
    root = renderer.create(
      <FamilyViewProvider initialView={initialView}><FamilyScreen navigation={navigation} /></FamilyViewProvider>,
    );
  });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { navigate: jest.fn(), push: jest.fn() };
  useAuth.mockReturnValue({ user: { id: 'u-me', firstName: 'Me', lastName: 'Self', avatarUrl: null }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({
    branchData: { branches: [] }, listData: { families: [] }, peopleData: { people: [] },
    isLoading: false, error: null, refresh: jest.fn(), clearTree: jest.fn(),
  });
  getFamilyAccess.mockResolvedValue({ status: 'ok', canViewProfile: true, canOpenFamily: true });
  getSent.mockResolvedValue([]);
  findFamilyLink.mockResolvedValue(null);
  getEveryone.mockResolvedValue([OMAR, HUDA]);
  getMemoryCounts.mockResolvedValue({});
  getFamilyOffers.mockResolvedValue([
    { personId: 'u-omar', count: 12, otherCount: 0, dismissed: false },
    { personId: 'u-huda', count: 0, otherCount: 4, dismissed: false },
  ]);
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the offers on the Family screen', () => {
  it('reads the offers with the signed-in token', async () => {
    await mount();
    expect(getFamilyOffers).toHaveBeenCalledWith('tok');
  });

  it('shows a card for a person with memories to share, and none for one with only others', async () => {
    const root = await mount();
    expect(says(root, "Omar doesn't have 12 memories you shared with Family.")).toBe(true);
    expect(says(root, "Huda doesn't have")).toBe(false);
  });

  it('puts "12 to share" on that person\'s row, and Choose on a row with only others', async () => {
    const root = await mount();
    expect(says(root, '12 to share')).toBe(true);
    expect(byId(root, 'family-offer-row-u-omar')).toBeTruthy();
    expect(byId(root, 'family-offer-row-u-huda')).toBeTruthy();
  });

  it('a failed offers read says so with Try again, never "nothing to share", and Try again reads again', async () => {
    getFamilyOffers.mockRejectedValueOnce(Object.assign(new Error('Request failed (503)'), { status: 503 }));
    const root = await mount();
    expect(says(root, "Couldn't check whether any family is missing memories")).toBe(true);
    expect(says(root, "doesn't have")).toBe(false);
    expect(byId(root, 'family-offers-retry')).toBeTruthy();
    await act(async () => { byId(root, 'family-offers-retry').props.onPress(); });
    await flush();
    expect(getFamilyOffers).toHaveBeenCalledTimes(2);
    expect(says(root, "Couldn't check whether")).toBe(false);
    expect(says(root, "Omar doesn't have 12 memories you shared with Family.")).toBe(true);
  });

  it('a malformed offers answer is also said, not drawn as nothing', async () => {
    getFamilyOffers.mockRejectedValueOnce(new Error('Unexpected answer from the server'));
    const root = await mount();
    expect(says(root, "Couldn't check whether any family is missing memories")).toBe(true);
  });

  it('a good offers read shows no such notice', async () => {
    const root = await mount();
    expect(says(root, "Couldn't check whether")).toBe(false);
    expect(byId(root, 'family-offers-retry')).toBeUndefined();
  });

  it('Choose, from the card or the row, goes to the Choose screen for that person', async () => {
    const root = await mount();
    await act(async () => { byId(root, 'family-offer-choose').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('FamilyOffer', { personId: 'u-omar', count: 12, name: 'Omar' });
    navigation.navigate.mockClear();
    await act(async () => { byId(root, 'family-offer-row-u-omar').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('FamilyOffer', { personId: 'u-omar', count: 12, name: 'Omar' });
  });

  it('No thanks removes the card but keeps Choose on the row', async () => {
    dismissOffer.mockResolvedValue(undefined);
    getFamilyOffers.mockResolvedValueOnce([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: false }])
      .mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: true }]);
    const root = await mount();
    await act(async () => { await byId(root, 'family-offer-dismiss').props.onPress(); });
    expect(says(root, "Card removed for good. You can still share from Omar's row.")).toBe(true);
    await act(async () => { await byId(root, 'family-offer-ok').props.onPress(); });
    await flush();
    expect(says(root, "Omar doesn't have")).toBe(false);
    expect(byId(root, 'family-offer-row-u-omar')).toBeTruthy();
  });

  it('after sharing, refreshes the local memories', async () => {
    shareAll.mockResolvedValue({ shared: 12, failedIds: [] });
    const root = await mount();
    await act(async () => { await byId(root, 'family-offer-share-all').props.onPress(); });
    expect(refreshLocalMemories).toHaveBeenCalledTimes(1);
  });

  it('a failed offers read shows no card and no count, and the list still loads', async () => {
    getFamilyOffers.mockRejectedValue(new Error('503'));
    const root = await mount();
    expect(says(root, "doesn't have")).toBe(false);
    expect(says(root, 'to share')).toBe(false);
    expect(says(root, 'Omar')).toBe(true);
  });

  it('a dismissed offer has no card but its row still offers Choose', async () => {
    getFamilyOffers.mockResolvedValue([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: true }]);
    const root = await mount();
    expect(says(root, "Omar doesn't have")).toBe(false);
    expect(says(root, '12 to share')).toBe(true);
  });

  it('shows the card on the tab the screen opens on, not only on Everyone', async () => {
    const root = await mount('me');
    expect(says(root, "Omar doesn't have 12 memories you shared with Family.")).toBe(true);
  });

  it('after a problem, Close reads the offers again and the card starts afresh for what is left', async () => {
    shareAll.mockResolvedValue({ shared: 9, failedIds: ['a', 'b', 'c'] });
    getFamilyOffers.mockResolvedValueOnce([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: false }])
      .mockResolvedValue([{ personId: 'u-omar', count: 3, otherCount: 0, dismissed: false }]);
    const root = await mount('me');
    await act(async () => { await byId(root, 'family-offer-share-all').props.onPress(); });
    expect(says(root, 'Shared 9 of 12 with Omar. 3 could not be shared.')).toBe(true);
    await act(async () => { byId(root, 'family-offer-close').props.onPress(); });
    await flush();
    expect(says(root, "Omar doesn't have 3 memories you shared with Family.")).toBe(true);
    expect(says(root, 'could not be shared')).toBe(false);
  });

  it('after Done, no stale card shows while the offers are read again', async () => {
    shareAll.mockResolvedValue({ shared: 12, failedIds: [] });
    let release;
    getFamilyOffers.mockResolvedValueOnce([{ personId: 'u-omar', count: 12, otherCount: 0, dismissed: false }])
      .mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const root = await mount('me');
    await act(async () => { await byId(root, 'family-offer-share-all').props.onPress(); });
    await act(async () => { byId(root, 'family-offer-done').props.onPress(); });
    await flush();
    expect(byId(root, 'family-offer-share-all')).toBeUndefined();
    expect(says(root, "Omar doesn't have")).toBe(false);
    await act(async () => { release([]); });
    await flush();
    expect(byId(root, 'family-offer-share-all')).toBeUndefined();
  });

  it("Done on one card leaves another card's unread result alone", async () => {
    getFamilyOffers.mockResolvedValue([
      { personId: 'u-omar', count: 12, otherCount: 0, dismissed: false },
      { personId: 'u-huda', count: 5, otherCount: 0, dismissed: false },
    ]);
    shareAll.mockImplementation(async (id) => (id === 'u-huda'
      ? { shared: 3, failedIds: ['x', 'y'] } : { shared: 12, failedIds: [] }));
    const root = await mount('me');
    const buttons = root.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'family-offer-share-all');
    await act(async () => { await buttons[1].props.onPress(); });
    expect(says(root, 'Shared 3 of 5 with Huda. 2 could not be shared.')).toBe(true);
    await act(async () => { await buttons[0].props.onPress(); });
    await act(async () => { byId(root, 'family-offer-done').props.onPress(); });
    await flush();
    expect(says(root, 'Shared 3 of 5 with Huda. 2 could not be shared.')).toBe(true);
  });

  it('reads the names again when the screen comes back into focus, and the card then appears', async () => {
    const listeners = {};
    navigation.addListener = jest.fn((ev, cb) => { listeners[ev] = cb; return () => {}; });
    getEveryone.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([OMAR, HUDA]);
    const root = await mount('me');
    expect(says(root, "Omar doesn't have")).toBe(false);
    await act(async () => { listeners.blur(); });
    await act(async () => { listeners.focus(); });
    await flush();
    expect(says(root, "Omar doesn't have 12 memories you shared with Family.")).toBe(true);
  });

  describe('a card that has left the offer keeps its own count and stays until its own Done', () => {
    const TWO = [
      { personId: 'u-omar', count: 12, otherCount: 0, dismissed: false },
      { personId: 'u-huda', count: 5, otherCount: 0, dismissed: false },
    ];
    const shareBoth = async (root, hudaResult) => {
      shareAll.mockImplementation(async (id) => (id === 'u-huda' ? hudaResult : { shared: 12, failedIds: [] }));
      const buttons = root.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'family-offer-share-all');
      await act(async () => { await buttons[1].props.onPress(); });
      await act(async () => { await buttons[0].props.onPress(); });
      const dones = root.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'family-offer-done');
      await act(async () => { dones[0].props.onPress(); });
      await flush();
    };

    it('Huda fully shared, the reload no longer lists her: her result stays', async () => {
      getFamilyOffers.mockResolvedValueOnce(TWO).mockResolvedValue([]);
      const root = await mount('me');
      await shareBoth(root, { shared: 5, failedIds: [] });
      expect(says(root, 'Shared 5 memories with Huda.')).toBe(true);
    });

    it('Huda 3 of 5, the reload says 2 left: still "Shared 3 of 5 ... 2 could not be shared"', async () => {
      getFamilyOffers.mockResolvedValueOnce(TWO)
        .mockResolvedValue([{ personId: 'u-huda', count: 2, otherCount: 0, dismissed: false }]);
      const root = await mount('me');
      await shareBoth(root, { shared: 3, failedIds: ['x', 'y'] });
      expect(says(root, 'Shared 3 of 5 with Huda. 2 could not be shared.')).toBe(true);
    });

    it('a reload that fails keeps her result card', async () => {
      getFamilyOffers.mockResolvedValueOnce(TWO).mockRejectedValue(new Error('503'));
      const root = await mount('me');
      await shareBoth(root, { shared: 5, failedIds: [] });
      expect(says(root, 'Shared 5 memories with Huda.')).toBe(true);
    });
  });
});
