// 096 T006 (FR-006, FR-013, FR-020; US3-2): the New Events list and its states. Spinner only when
// loading and not refreshing; cards in the given order with the tab; empty state per tab; error
// state with message, `status · code` and "Try again"; pull to refresh wired; bottom padding is
// the safe-area inset + 7, not 100; every colour from the frame's colours and the theme palette.
import React from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { screenStyleColours } from '../../../theme/screenStyleColours';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
const { Ionicons: MockIonicons } = require('@expo/vector-icons');
jest.mock('../NewEventCard', () => {
  const NewEventCard = () => null;
  return { NewEventCard, default: NewEventCard };
});

const { NewEventsList } = require('../NewEventsList');
const { NewEventCard } = require('../NewEventCard');
const { palettes } = require('../../../theme/palettes');
const { NEW_EVENTS_EMPTY } = require('../newEventsWording');

const COVER = '#0066ad';
const strong = () => screenStyleColours(mockLook, COVER).panel.strong;
const mount = (props) => {
  let t;
  act(() => {
    t = renderer.create(<NewEventsList events={[]} tab="my" onSelect={() => {}} {...props} />);
  });
  return t;
};
const textOf = (n) => [].concat(n.props.children).flat(3).filter((x) => typeof x === 'string').join('');
const texts = (t) => t.root.findAll((n) => n.type === Text).map(textOf);
const events = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }];

describe('NewEventsList', () => {
  beforeEach(() => { mockLook = 'white'; });

  it('shows the spinner only when loading and not refreshing', () => {
    const loading = mount({ isLoading: true, refreshing: false });
    const spinner = loading.root.findByType(ActivityIndicator);
    expect(spinner.props.color).toBe(strong());
    expect(loading.root.findAllByType(FlatList)).toHaveLength(0);
    const refreshing = mount({ isLoading: true, refreshing: true, events });
    expect(refreshing.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(refreshing.root.findAllByType(FlatList)).toHaveLength(1);
  });

  it('renders the cards in the given order with the tab and onSelect', () => {
    const onSelect = jest.fn();
    const t = mount({ events, tab: 'invites', onSelect });
    const cards = t.root.findAllByType(NewEventCard);
    expect(cards.map((c) => c.props.event.id)).toEqual(['a', 'b', 'c']);
    cards.forEach((c) => {
      expect(c.props.tab).toBe('invites');
      expect(c.props.onPress).toBe(onSelect);
    });
  });

  it.each(['my', 'invites', 'drafts'])('shows the %s empty state in the frame colours', (tab) => {
    const t = mount({ events: [], tab });
    const cfg = NEW_EVENTS_EMPTY[tab];
    expect(texts(t)).toEqual(expect.arrayContaining([cfg.title, cfg.hint]));
    t.root.findAllByType(Text).forEach((n) => expect(StyleSheet.flatten(n.props.style).color).toBeTruthy());
  });

  it('My events empty hint points at the heading icon', () => {
    expect(texts(mount({ events: [], tab: 'my' }))).toContain('Tap the New event icon above to create your first event.');
  });

  it('shows the error state with message, status · code and Try again', () => {
    const onRetry = jest.fn();
    const t = mount({ events: [], error: { message: 'Boom', status: 503, code: 'DOWN' }, onRetry });
    const all = texts(t);
    expect(all).toEqual(expect.arrayContaining(["Couldn't load events", 'Boom', '503 · DOWN', 'Try again']));
    const btn = t.root.findByType(TouchableOpacity);
    expect(StyleSheet.flatten(btn.props.style).backgroundColor).toBe(strong());
    const label = t.root.findAllByType(Text).find((n) => textOf(n) === 'Try again');
    expect(StyleSheet.flatten(label.props.style).color).toBe(palettes.white.onPrimary);
    act(() => btn.props.onPress());
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('falls back to a generic message and passes the signed-out message through', () => {
    expect(texts(mount({ events: [], error: {} }))).toContain('Something went wrong.');
    expect(texts(mount({ events: [], error: { message: 'Sign in to see your events.' } }))).toContain('Sign in to see your events.');
  });

  it('wires pull to refresh with a set colour', () => {
    const onRefresh = jest.fn();
    const t = mount({ events, refreshing: true, onRefresh });
    const rc = t.root.findByType(RefreshControl);
    expect(rc.props.refreshing).toBe(true);
    expect(rc.props.onRefresh).toBe(onRefresh);
    expect(rc.props.tintColor).toBe(strong());
    expect(rc.props.colors).toEqual([strong()]);
  });

  it('pads the bottom with the safe-area inset + 7, not 100', () => {
    const t = mount({ events });
    const style = StyleSheet.flatten(t.root.findByType(FlatList).props.contentContainerStyle);
    expect(style.paddingBottom).toBe(27);
  });

  it('uses the frame colours on Dark too', () => {
    mockLook = 'dark';
    const t = mount({ events: [], error: { message: 'x' }, onRetry: () => {} });
    const btn = t.root.findByType(TouchableOpacity);
    expect(StyleSheet.flatten(btn.props.style).backgroundColor).toBe(strong());
  });

  it('draws the error icon in the danger colour, the empty icon in the quiet one', () => {
    const err = mount({ events: [], error: { message: 'x' } });
    expect(err.root.findAllByType(MockIonicons)[0].props.color).toBe(palettes.white.eventDangerFaint);
    const empty = mount({ events: [], tab: 'my' });
    expect(empty.root.findAllByType(MockIonicons)[0].props.color).not.toBe(palettes.white.eventDangerFaint);
  });

  it('hides Try again without onRetry', () => {
    const t = mount({ events: [], error: { message: 'x' } });
    expect(t.root.findAllByType(TouchableOpacity)).toHaveLength(0);
    expect(texts(t)).not.toContain('Try again');
  });

  it('has no RefreshControl without onRefresh', () => {
    expect(mount({ events }).root.findAllByType(RefreshControl)).toHaveLength(0);
  });

  it('sets a colour on every Text in the error state', () => {
    const t = mount({ events: [], error: { message: 'x', status: 500, code: 'E' }, onRetry: () => {} });
    const all = t.root.findAllByType(Text);
    expect(all.length).toBeGreaterThan(3);
    all.forEach((n) => expect(StyleSheet.flatten(n.props.style).color).toBeTruthy());
  });

  it('renders the cards when an error comes with rows (Classic behaviour carried over)', () => {
    const t = mount({ events, error: { message: 'x' } });
    expect(t.root.findAllByType(NewEventCard)).toHaveLength(3);
    expect(texts(t)).not.toContain("Couldn't load events");
  });
});
