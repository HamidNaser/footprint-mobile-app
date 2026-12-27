// 096 T010 (FR-006, FR-010, FR-011, FR-013; SC-002; US2-1, US2-2, US2-3): the real New Events
// screen with the real list and card. Marks (New / Changed for guests only, Cancelled beats
// both), pills (answers; Published / Draft; none when cancelled), a tap opens EventDetail, a
// reload on return shows a changed answer, pull to refresh and "Try again" reload the list.
jest.setTimeout(30000);

let mockLook = 'white';
let mockNav;
let mockHandlers;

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
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useFocusEffect: () => {} }));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Hana' } }) }));
jest.mock('../../../hooks/useEvents', () => ({ useEvents: jest.fn() }));

import React from 'react';
import { RefreshControl, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import NewEventsScreen from '../NewEventsScreen';
import { useEvents } from '../../../hooks/useEvents';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ev = (id, tab, extra = {}) => ({ id, title: `T-${id}`, tab, guests: [], ...extra });

// The data source: what the server holds now. `refresh` copies it into what the hook shows.
let source;
let shown;
let error;
const refresh = jest.fn();

function useEventsFake(tab) {
  const [, force] = React.useState(0);
  refresh.mockImplementation(() => {
    shown = { ...source };
    force((n) => n + 1);
  });
  return { events: shown[tab] || [], isLoading: false, error: error ? { message: 'Down', status: 503 } : null, refresh };
}

const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const hosts = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const cards = () => hosts(tree, 'new-event-card');
const inCard = (card, id) => card.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const markOf = (card) => { const m = inCard(card, 'new-event-mark-text'); return m.length ? textOf(m[0]) : null; };
const pillOf = (card) => { const p = inCard(card, 'new-event-pill-text'); return p.length ? textOf(p[0]) : null; };

let tree;
async function mount(tab) {
  await act(async () => {
    tree = renderer.create(
      <NewEventsScreen navigation={mockNav} route={{ name: 'Events', key: 'k', params: tab ? { initialTab: tab } : undefined }} />,
    );
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockLook = 'white';
  error = false;
  mockHandlers = {};
  mockNav = {
    navigate: jest.fn(),
    goBack: jest.fn(),
    addListener: jest.fn((name, fn) => { mockHandlers[name] = fn; return () => {}; }),
  };
  source = { my: [], invites: [], drafts: [] };
  shown = { ...source };
  useEvents.mockImplementation(useEventsFake);
});
afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = null;
});

describe('marks (FR-010, US2-1, US2-2)', () => {
  it('guest events carry New and Changed; cancelled beats both; a plain one has none', async () => {
    source.invites = [
      ev('a', 'invites', { mark: 'new' }),
      ev('b', 'invites', { mark: 'changed' }),
      ev('c', 'invites', { mark: 'new', status: 'cancelled' }),
      ev('d', 'invites', { mark: 'changed', status: 'cancelled' }),
      ev('e', 'invites'),
    ];
    shown = { ...source };
    await mount('invites');
    expect(cards().map(markOf)).toEqual(['New', 'Changed', 'Cancelled', 'Cancelled', null]);
  });

  it('own events never show New or Changed, and a cancelled hosted event has Cancelled and no pill', async () => {
    source.my = [
      ev('m1', 'my', { mark: 'new', status: 'published' }),
      ev('m2', 'my', { mark: 'changed', status: 'published' }),
      ev('m3', 'my', { status: 'cancelled' }),
    ];
    shown = { ...source };
    await mount('my');
    const found = cards();
    expect(found.map(markOf)).toEqual([null, null, 'Cancelled']);
    expect(found.map(pillOf)).toEqual(['Published', 'Published', null]);
  });
});

describe('pills (FR-011, US2-1, US2-2)', () => {
  it('a guest sees Going, Maybe, Can\'t go and Invited', async () => {
    source.invites = [
      ev('g', 'invites', { rsvp: 'going' }),
      ev('y', 'invites', { rsvp: 'maybe' }),
      ev('n', 'invites', { rsvp: 'declined' }),
      ev('i', 'invites', { rsvp: 'invited' }),
      ev('u', 'invites'),
    ];
    shown = { ...source };
    await mount('invites');
    expect(cards().map(pillOf)).toEqual(['Going', 'Maybe', "Can't go", 'Invited', 'Invited']);
  });

  it('a host sees Published or Draft', async () => {
    source.my = [ev('p', 'my', { status: 'published' })];
    source.drafts = [ev('d', 'drafts', { status: 'draft' })];
    shown = { ...source };
    await mount('my');
    expect(cards().map(pillOf)).toEqual(['Published']);
    await act(async () => {
      tree.root.findAll((n) => n.props.testID === 'underline-tab-drafts' && typeof n.props.onPress === 'function')[0].props.onPress();
    });
    expect(cards().map(pillOf)).toEqual(['Draft']);
  });
});

describe('opening, returning and reloading (FR-006, FR-013, US2-3)', () => {
  it('a tap on a card opens EventDetail with the id and the event', async () => {
    source.invites = [ev('a', 'invites'), ev('b', 'invites')];
    shown = { ...source };
    await mount('invites');
    const touchables = tree.root.findAll((n) => typeof n.type !== 'string' && n.props.testID === 'new-event-card'
      && typeof n.props.onPress === 'function');
    // each card is wrapped twice (TouchableOpacity and its inner component): both carry the same onPress
    expect(touchables).toHaveLength(4);
    await act(async () => { touchables[2].props.onPress(); });
    expect(mockNav.navigate).toHaveBeenCalledWith('EventDetail', { eventId: 'b', event: source.invites[1] });
  });

  it('after blur then focus the list reloads and the changed answer shows', async () => {
    source.invites = [ev('a', 'invites', { rsvp: 'invited', mark: 'new' })];
    shown = { ...source };
    await mount('invites');
    expect(pillOf(cards()[0])).toBe('Invited');
    expect(markOf(cards()[0])).toBe('New');
    expect(refresh).not.toHaveBeenCalled();

    source.invites = [ev('a', 'invites', { rsvp: 'going' })];
    await act(async () => { mockHandlers.blur(); });
    await act(async () => { mockHandlers.focus(); });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(pillOf(cards()[0])).toBe('Going');
    expect(markOf(cards()[0])).toBeNull();
  });

  it('the first focus alone does not reload', async () => {
    await mount('invites');
    await act(async () => { mockHandlers.focus(); });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('pull to refresh calls refresh and the list updates', async () => {
    source.my = [ev('m1', 'my', { status: 'published' })];
    shown = { ...source };
    await mount('my');
    expect(cards()).toHaveLength(1);
    source.my = [ev('m1', 'my', { status: 'published' }), ev('m2', 'my', { status: 'draft' })];
    jest.useFakeTimers();
    await act(async () => { tree.root.findByType(RefreshControl).props.onRefresh(); });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(cards()).toHaveLength(2);
    await act(async () => { jest.advanceTimersByTime(600); });
    expect(tree.root.findByType(RefreshControl).props.refreshing).toBe(false);
  });

  it('"Try again" calls refresh and the list updates', async () => {
    error = true;
    await mount('my');
    const texts = tree.root.findAllByType(Text).map(textOf);
    expect(texts).toContain('Try again');
    source.my = [ev('m1', 'my', { status: 'published' })];
    error = false;
    const retry = tree.root.findAll((n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function'
      && n.findAllByType(Text).some((t) => textOf(t) === 'Try again'))[0];
    await act(async () => { retry.props.onPress(); });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(cards()).toHaveLength(1);
  });
});
