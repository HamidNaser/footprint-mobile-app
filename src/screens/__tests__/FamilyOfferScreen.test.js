/**
 * 066 T019 -- FamilyOfferScreen (Choose): the offered memories ticked, the author's other
 * family memories unticked below, the count on the button, all pages reachable, and a truthful
 * result with Try again (FR-006; US2 scenarios 1-3). A failure is never "nothing to choose".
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
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/FamilyOfferService', () => ({
  getFamilyOfferPage: jest.fn(), shareSome: jest.fn(), refreshLocalMemories: jest.fn(() => Promise.resolve()),
}));

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import FamilyOfferScreen from '../FamilyOfferScreen';
import { useAuth } from '../../context/AuthContext';
import { getFamilyOfferPage, shareSome, refreshLocalMemories } from '../../services/FamilyOfferService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mem = (id, text, date = '2026-06-21') => ({
  entryId: id, journalId: 'j', text, placeName: null, date, datePrecision: 'day', photoCount: 0, thumbnailUrl: null,
});
const textOf = (node) => [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const texts = (root) => root.root.findAllByType(Text).map(textOf);
const says = (root, s) => texts(root).some((t) => t.includes(s));
const byId = (root, id) => root.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === 'function')[0];
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const press = (root, id) => act(async () => { await byId(root, id).props.onPress(); });

let navigation;
async function mount() {
  let root;
  await act(async () => {
    root = renderer.create(<FamilyOfferScreen navigation={navigation} route={{ params: { personId: 'u-omar', name: 'Omar' } }} />);
  });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  useAuth.mockReturnValue({ user: { id: 'u-me' }, accessToken: 'tok' });
  getFamilyOfferPage.mockResolvedValue({
    offered: [mem('a', 'Beach day'), mem('b', 'Balcony garden')],
    others: [mem('c', 'Football final', '2026-02-14')],
    nextCursor: null,
  });
});

describe('the list', () => {
  it('reads the first page with the token and names the person', async () => {
    const root = await mount();
    expect(getFamilyOfferPage).toHaveBeenCalledWith('u-omar', null, 'tok');
    expect(says(root, 'Share with Omar')).toBe(true);
    expect(says(root, 'Beach day')).toBe(true);
  });

  it('ticks the offered memories and leaves the others unticked, under their own heading', async () => {
    const root = await mount();
    expect(byId(root, 'choose-row-a').props.accessibilityState.checked).toBe(true);
    expect(byId(root, 'choose-row-b').props.accessibilityState.checked).toBe(true);
    expect(byId(root, 'choose-row-c').props.accessibilityState.checked).toBe(false);
    const t = texts(root);
    expect(t.indexOf('Others you shared with some family')).toBeGreaterThan(t.findIndex((x) => x.includes('Balcony garden')));
    expect(t.indexOf('Others you shared with some family')).toBeLessThan(t.findIndex((x) => x.includes('Football final')));
  });

  it('shows the ticked count on the button, which follows each tick', async () => {
    const root = await mount();
    expect(says(root, 'Share 2')).toBe(true);
    await press(root, 'choose-row-c');
    expect(says(root, 'Share 3')).toBe(true);
    await press(root, 'choose-row-a');
    expect(says(root, 'Share 2')).toBe(true);
  });

  it('cannot share when nothing is ticked', async () => {
    const root = await mount();
    await press(root, 'choose-row-a');
    await press(root, 'choose-row-b');
    expect(byId(root, 'choose-share').props.disabled).toBe(true);
    await press(root, 'choose-share');
    expect(shareSome).not.toHaveBeenCalled();
  });

  it('reaches every page, keeping the ticks made so far', async () => {
    getFamilyOfferPage
      .mockResolvedValueOnce({ offered: [mem('a', 'Beach day')], others: [], nextCursor: '1' })
      .mockResolvedValueOnce({ offered: [mem('b', 'Balcony garden')], others: [mem('c', 'Football final')], nextCursor: null });
    const root = await mount();
    await press(root, 'choose-row-a'); // untick
    await press(root, 'choose-more');
    expect(getFamilyOfferPage).toHaveBeenLastCalledWith('u-omar', '1', 'tok');
    expect(byId(root, 'choose-row-a').props.accessibilityState.checked).toBe(false);
    expect(byId(root, 'choose-row-b').props.accessibilityState.checked).toBe(true);
    expect(byId(root, 'choose-row-c').props.accessibilityState.checked).toBe(false);
    expect(byId(root, 'choose-more')).toBeUndefined();
  });

  it('a page that cannot be read says so and keeps what is already there', async () => {
    getFamilyOfferPage
      .mockResolvedValueOnce({ offered: [mem('a', 'Beach day')], others: [], nextCursor: '1' })
      .mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    const root = await mount();
    await press(root, 'choose-more');
    expect(says(root, 'Could not load more')).toBe(true);
    expect(says(root, 'Beach day')).toBe(true);
    expect(byId(root, 'choose-more')).toBeTruthy();
  });

  it('shows the date as a day, never as an instant', async () => {
    const root = await mount();
    expect(says(root, '21 Jun 2026')).toBe(true);
    expect(says(root, '14 Feb 2026')).toBe(true);
  });

  it('nothing to choose is said only when the server really answered with nothing', async () => {
    getFamilyOfferPage.mockResolvedValue({ offered: [], others: [], nextCursor: null });
    const root = await mount();
    expect(says(root, 'Nothing to choose')).toBe(true);
  });
});

describe('failures are never "nothing to choose"', () => {
  it.each([
    [503, 'Family cannot be read right now'],
    [404, 'is not in your family'],
    [undefined, 'Check your connection'],
  ])('status %s', async (status, words) => {
    getFamilyOfferPage.mockRejectedValue(Object.assign(new Error('x'), { status }));
    const root = await mount();
    expect(says(root, words)).toBe(true);
    expect(says(root, 'Nothing to choose')).toBe(false);
    expect(byId(root, 'choose-share')).toBeUndefined();
  });

  it('Try again reads the page again', async () => {
    getFamilyOfferPage.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    const root = await mount();
    await press(root, 'choose-reload');
    expect(says(root, 'Beach day')).toBe(true);
  });
});

describe('sharing', () => {
  it('sends exactly the ticked ids, says how many were shared, and refreshes local memories', async () => {
    shareSome.mockResolvedValue({ shared: 3, failedIds: [] });
    const root = await mount();
    await press(root, 'choose-row-c');
    await press(root, 'choose-share');
    expect(shareSome).toHaveBeenCalledWith('u-omar', ['a', 'b', 'c'], 'tok');
    expect(says(root, 'Shared 3 memories with Omar.')).toBe(true);
    expect(refreshLocalMemories).toHaveBeenCalledTimes(1);
    await press(root, 'choose-done');
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('says 2 were shared and 1 was not, and Try again sends only the one that failed', async () => {
    shareSome.mockResolvedValueOnce({ shared: 2, failedIds: ['b'] }).mockResolvedValueOnce({ shared: 1, failedIds: [] });
    const root = await mount();
    await press(root, 'choose-row-c');
    await press(root, 'choose-share');
    expect(says(root, 'Shared 2 of 3 with Omar. 1 could not be shared.')).toBe(true);
    await press(root, 'choose-retry');
    expect(shareSome).toHaveBeenLastCalledWith('u-omar', ['b'], 'tok');
    expect(says(root, 'Shared 3 memories with Omar.')).toBe(true);
  });

  it('offline: says so, changes nothing, and keeps the ticks', async () => {
    shareSome.mockRejectedValue(Object.assign(new Error('Network request failed'), { shared: 0 }));
    const root = await mount();
    await press(root, 'choose-share');
    expect(says(root, 'Could not share. Check your connection and try again. Nothing was changed.')).toBe(true);
    expect(says(root, 'Share 2')).toBe(true);
    expect(refreshLocalMemories).not.toHaveBeenCalled();
  });

  it('Cancel goes back without sharing', async () => {
    const root = await mount();
    await press(root, 'choose-cancel');
    expect(navigation.goBack).toHaveBeenCalled();
    expect(shareSome).not.toHaveBeenCalled();
  });
});
