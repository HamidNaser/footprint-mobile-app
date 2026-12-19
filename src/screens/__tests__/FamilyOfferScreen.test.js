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
async function mount(extra = {}) {
  let root;
  await act(async () => {
    root = renderer.create(<FamilyOfferScreen navigation={navigation} route={{ params: { personId: 'u-omar', name: 'Omar', ...extra } }} />);
  });
  await flush();
  return root;
}

beforeEach(() => {
  jest.clearAllMocks();
  getFamilyOfferPage.mockReset();
  shareSome.mockReset();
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
    expect(says(root, 'Sharing needs a connection. Nothing was changed.')).toBe(true);
    expect(says(root, 'Share 2')).toBe(true);
    expect(refreshLocalMemories).not.toHaveBeenCalled();
  });

  it('404: says they are no longer in your family and nothing was shared', async () => {
    shareSome.mockRejectedValue(Object.assign(new Error('Request failed (404)'), { shared: 0, status: 404 }));
    const root = await mount();
    await press(root, 'choose-share');
    expect(says(root, 'Omar is not in your family any more. Nothing was shared.')).toBe(true);
    expect(says(root, 'needs a connection')).toBe(false);
  });

  it('503: says your family could not be checked, nothing changed, try again', async () => {
    shareSome.mockRejectedValue(Object.assign(new Error('Request failed (503)'), { shared: 0, status: 503 }));
    const root = await mount();
    await press(root, 'choose-share');
    expect(says(root, 'Could not check your family right now. Nothing was changed. Try again.')).toBe(true);
    expect(says(root, 'needs a connection')).toBe(false);
    expect(says(root, 'Share 2')).toBe(true);
  });

  it('Cancel goes back without sharing', async () => {
    const root = await mount();
    await press(root, 'choose-cancel');
    expect(navigation.goBack).toHaveBeenCalled();
    expect(shareSome).not.toHaveBeenCalled();
  });
});

describe('a token refresh', () => {
  it('does not re-read page 1, re-tick what was unticked, or double the list', async () => {
    let root;
    const element = (token) => {
      useAuth.mockReturnValue({ user: { id: 'u-me' }, accessToken: token });
      return <FamilyOfferScreen navigation={navigation} route={{ params: { personId: 'u-omar', name: 'Omar' } }} />;
    };
    await act(async () => { root = renderer.create(element('tok')); });
    await flush();
    await press(root, 'choose-row-a'); // untick
    await act(async () => { root.update(element('tok-2')); });
    await flush();
    expect(getFamilyOfferPage).toHaveBeenCalledTimes(1);
    expect(byId(root, 'choose-row-a').props.accessibilityState.checked).toBe(false);
    expect(root.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'choose-row-a')).toHaveLength(1);
    expect(says(root, 'Share 1')).toBe(true);
  });

  it('Try again after a failed first read replaces the list and keeps earlier ticks', async () => {
    getFamilyOfferPage.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    const root = await mount();
    await press(root, 'choose-reload');
    expect(root.root.findAllByType(TouchableOpacity).filter((n) => n.props.testID === 'choose-row-a')).toHaveLength(1);
  });
});

describe('offered memories beyond the first page', () => {
  const pages = () => getFamilyOfferPage
    .mockResolvedValueOnce({ offered: [mem('a', 'Beach day'), mem('b', 'Balcony garden')], others: [], nextCursor: '2' })
    .mockResolvedValueOnce({ offered: [mem('c', 'Bread on Friday')], others: [mem('d', 'Football final')], nextCursor: null });

  it('counts every offered memory on the button and says how many more are ticked', async () => {
    pages();
    const root = await mount({ count: 3 });
    expect(says(root, 'Share 3')).toBe(true);
    expect(says(root, '1 more, all ticked')).toBe(true);
  });

  it('an unticked one lowers the count', async () => {
    pages();
    const root = await mount({ count: 3 });
    await press(root, 'choose-row-a');
    expect(says(root, 'Share 2')).toBe(true);
  });

  it('Share pages through the rest first and sends every offered memory that is still ticked', async () => {
    pages();
    shareSome.mockResolvedValue({ shared: 3, failedIds: [] });
    const root = await mount({ count: 3 });
    await press(root, 'choose-share');
    expect(getFamilyOfferPage).toHaveBeenLastCalledWith('u-omar', '2', 'tok');
    expect(shareSome).toHaveBeenCalledWith('u-omar', ['a', 'b', 'c'], 'tok');
  });

  it('does not send an unticked one, and does not tick an other it paged past', async () => {
    pages();
    shareSome.mockResolvedValue({ shared: 2, failedIds: [] });
    const root = await mount({ count: 3 });
    await press(root, 'choose-row-b');
    await press(root, 'choose-share');
    expect(shareSome).toHaveBeenCalledWith('u-omar', ['a', 'c'], 'tok');
  });

  it('if the rest cannot be read, shares nothing and says so', async () => {
    getFamilyOfferPage
      .mockResolvedValueOnce({ offered: [mem('a', 'Beach day')], others: [], nextCursor: '1' })
      .mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503 }));
    const root = await mount({ count: 2 });
    await press(root, 'choose-share');
    expect(shareSome).not.toHaveBeenCalled();
    expect(says(root, 'Nothing was changed')).toBe(true);
  });
});

describe('guards', () => {
  it('Show more cannot be pressed twice at once', async () => {
    let release;
    getFamilyOfferPage
      .mockResolvedValueOnce({ offered: [mem('a', 'Beach day')], others: [], nextCursor: '1' })
      .mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const root = await mount();
    await act(async () => { byId(root, 'choose-more').props.onPress(); });
    await act(async () => { byId(root, 'choose-more').props.onPress(); });
    expect(getFamilyOfferPage).toHaveBeenCalledTimes(2);
    await act(async () => { release({ offered: [], others: [], nextCursor: null }); });
  });

  it('a batch failing part-way does not call the shared ones failed', async () => {
    shareSome.mockRejectedValue(Object.assign(new Error('x'), { shared: 1, sharedIds: ['a'] }));
    const root = await mount();
    await press(root, 'choose-share');
    expect(says(root, 'Shared 1 of 2 with Omar. 1 could not be shared.')).toBe(true);
    shareSome.mockResolvedValue({ shared: 1, failedIds: [] });
    await press(root, 'choose-retry');
    expect(shareSome).toHaveBeenLastCalledWith('u-omar', ['b'], 'tok');
  });

  it('the Choose route is registered, and Choose passes the count', () => {
    const fs = require('fs');
    const nav = fs.readFileSync(require.resolve('../../navigation/AppNavigator.js'), 'utf8');
    expect(nav).toMatch(/name="FamilyOffer"\s+component=\{FamilyOfferScreen\}/);
    const screen = fs.readFileSync(require.resolve('../FamilyScreen.js'), 'utf8');
    expect(screen).toMatch(/navigate\('FamilyOffer', \{[^}]*count:/);
  });
});

describe('a stale count', () => {
  it('is not trusted once every page is read: the button counts what is really there', async () => {
    getFamilyOfferPage.mockResolvedValue({ offered: [mem('a', 'Beach day'), mem('b', 'Balcony garden')], others: [], nextCursor: null });
    const root = await mount({ count: 3 });
    expect(says(root, 'Share 2')).toBe(true);
    expect(says(root, 'more, all ticked')).toBe(false);
  });

  it('with everything unticked, Share does not freeze: it says nothing is left and sends nothing', async () => {
    getFamilyOfferPage.mockResolvedValue({ offered: [mem('a', 'Beach day'), mem('b', 'Balcony garden')], others: [], nextCursor: null });
    const root = await mount({ count: 3 });
    await press(root, 'choose-row-a');
    await press(root, 'choose-row-b');
    await press(root, 'choose-share');
    expect(shareSome).not.toHaveBeenCalled();
    expect(says(root, 'Nothing left to share')).toBe(true);
    expect(says(root, 'Sharing…')).toBe(false);
  });

  it('paging for the rest stops if the server repeats a cursor', async () => {
    getFamilyOfferPage
      .mockResolvedValueOnce({ offered: [mem('a', 'Beach day')], others: [], nextCursor: '1' })
      .mockResolvedValue({ offered: [mem('b', 'Balcony garden')], others: [], nextCursor: '1' });
    shareSome.mockResolvedValue({ shared: 2, failedIds: [] });
    const root = await mount({ count: 2 });
    await press(root, 'choose-share');
    expect(getFamilyOfferPage.mock.calls.length).toBeLessThanOrEqual(3);
    expect(shareSome).toHaveBeenCalledWith('u-omar', ['a', 'b'], 'tok');
  });

  it('cannot share while Show more is loading', async () => {
    let release;
    getFamilyOfferPage
      .mockResolvedValueOnce({ offered: [mem('a', 'Beach day')], others: [], nextCursor: '1' })
      .mockImplementationOnce(() => new Promise((r) => { release = r; }));
    const root = await mount();
    await act(async () => { byId(root, 'choose-more').props.onPress(); });
    expect(byId(root, 'choose-share').props.disabled).toBe(true);
    await act(async () => { release({ offered: [], others: [], nextCursor: null }); });
  });
});
