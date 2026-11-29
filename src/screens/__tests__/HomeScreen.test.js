/**
 * 028 T013 -- Home on the phone: one page of the reader's, their family's and their friends'
 * memories and events, under For You · Suggestions · Following and All · Family · Friends ·
 * ★ Favorites, opening on today, failing closed (FR-001 -- FR-009, FR-022 -- FR-024).
 *
 * Replaces `HomeScreen.comingUp.test.js` (013 T066), which pinned the welcome line, the Events
 * quick action and the Coming up card this rewrite removes (FR-002). Carried over from it: the
 * drafts-never-requested case and the no-retry-loop case. Reworded: "with an error, coming back
 * into focus calls refresh" is now "every focus calls `reopen()`; an error adds no second
 * reload". Inverted: "with no error, coming back into focus does not call refresh" -- every focus
 * now calls `reopen()` (FR-014, US2.4).
 *
 * ## What is real and what is stood in for
 *
 * - `useHomeBook` and `useHomeEvents` are **real**, over a mocked `HomeService` and a mocked
 *   `EventsApi` -- so the chips, the 50 cap, the relation labels, the fail-closed connections and
 *   "drafts are never asked for" are the hooks' own answers, not a fixture's.
 * - `usePeopleCalendar` is a **mock** returning the shape the real hook returns: its own
 *   behaviour (opening on today, `reopen()`, loading and failure under `'today'`) is pinned by
 *   `usePeopleCalendar.test.js`; here only what Home does with what it is given is tested. That
 *   is also how a month or a year page is put on screen before the calendar sheet exists (T017).
 * - `buildRows` is the real one, so "placed where the Journal places them" is compared against
 *   the Journal's own row builder.
 * - `JournalEntryCard` is a probe that carries the props it was handed.
 */

jest.setTimeout(30000);

// ---------------------------------------------------------------------------
// Native modules that cannot load under jest (as 019's screen tests).
// ---------------------------------------------------------------------------

jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => ReactLib.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});

jest.mock('react-native-maps', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Stub = (props) => ReactLib.createElement(View, props, props.children);
  return {
    __esModule: true, default: Stub, Marker: Stub, Callout: Stub, Polyline: Stub,
    PROVIDER_GOOGLE: 'google',
  };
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
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    multiRemove: jest.fn(async () => undefined),
    getAllKeys: jest.fn(async () => []),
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

/** The card as a probe: draws nothing, carries the props it was given. */
jest.mock('../../components/journal/JournalEntryCard', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Card = (props) => ReactLib.createElement(View, { testID: `card-${props.entry.localId}` });
  Card.displayName = 'JournalEntryCardProbe';
  return { __esModule: true, JournalEntryCard: Card, default: Card, isOwnMemory: () => false };
});

// ---------------------------------------------------------------------------
// The server and the hooks
// ---------------------------------------------------------------------------

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia', avatarUrl: null }, accessToken: 'token-1' }),
}));

jest.mock('../../services/HomeService', () => {
  class ConnectionsUnavailableError extends Error {}
  return {
    ConnectionsUnavailableError,
    getConnections: jest.fn(),
    getFavourites: jest.fn(async () => []),
    subscribeFavourites: jest.fn(() => () => {}),
    setFavourite: jest.fn(),
    clearHomeCaches: jest.fn(),
  };
});

jest.mock('../../api', () => ({
  EventsApi: { getEvents: jest.fn() },
}));

jest.mock('../../services/JournalCalendarService', () => ({
  getCalendar: jest.fn(),
  getPeriod: jest.fn(),
  getDay: jest.fn(async () => []),
}));

jest.mock('../../hooks/usePeopleCalendar', () => ({
  __esModule: true,
  usePeopleCalendar: jest.fn(),
  default: jest.fn(),
}));

/**
 * `useFocusEffect` runs its effect on mount (React Navigation treats the first mount as a focus)
 * and `__refocus()` runs it again for every mounted screen -- the person coming back to Home from
 * another tab. As `HomeScreen.comingUp.test.js` and `JournalScreen.capture.test.js` mock it.
 */
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __refocus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
    },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { ActivityIndicator, FlatList, Text, TouchableOpacity } from 'react-native';
import { __refocus } from '@react-navigation/native';

import HomeScreen from '../HomeScreen';
import { JournalDateBar } from '../../components/journal/JournalDateBar';
import { getConnections, getFavourites, ConnectionsUnavailableError } from '../../services/HomeService';
import { EventsApi } from '../../api';
import { usePeopleCalendar } from '../../hooks/usePeopleCalendar';
import { buildRows } from '../../utils/calendarModel';
import {
  HOME_CALENDAR_ERROR_TEXT,
  HOME_CONNECTIONS_ERROR_TEXT,
  HOME_EVENTS_ERROR_TEXT,
  HOME_RETRY_BUTTON_TEXT,
  HOME_TODAY_EMPTY_TEXT,
  homeCappedNoteFor,
  homeEmptyLineFor,
} from '../../components/home/homeScreenWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const CardProbe = require('../../components/journal/JournalEntryCard').JournalEntryCard;

const TODAY = '2026-12-02';

const CONNECTIONS = { self: 'me', family: ['mum'], friends: ['lina'] };

const memory = (localId, userId, date = TODAY, overrides = {}) => ({
  localId,
  serverId: `s-${localId}`,
  userId,
  date,
  datePrecision: 'day',
  createdAt: 100,
  contentBlocks: [],
  author: { id: userId, name: userId, avatarUrl: null },
  ...overrides,
});

const event = (overrides = {}) => ({
  id: 'e1',
  title: 'Family dinner',
  date: `${TODAY}T18:00:00`,
  status: 'published',
  host: { id: 'mum' },
  guests: [{ id: 'me' }],
  location: { name: 'Home' },
  ...overrides,
});

// ---------------------------------------------------------------------------
// The calendar hook's answer, as the real hook shapes it
// ---------------------------------------------------------------------------

let refresh;
let reopen;
let calendarState;

/** The day page on today, ready, holding `entries` -- the real hook's shape. */
function calendar(overrides = {}) {
  const entries = overrides.entries ?? [];
  return {
    index: null,
    indexStatus: 'ready',
    indexError: null,
    picked: null,
    selectedDay: TODAY,
    periodKind: 'day',
    label: null,
    count: entries.length,
    entries,
    pageEntries: entries,
    rows: [],
    stickyIndices: [],
    openMonths: new Set(),
    toggleMonth: jest.fn(),
    pick: jest.fn(),
    step: jest.fn(),
    hasPrevious: false,
    hasNext: false,
    presentIds: null,
    pageStatus: 'ready',
    pageError: null,
    loading: false,
    bookEmpty: false,
    choiceEmpty: false,
    openFailed: false,
    emptyMessage: null,
    hasChoice: false,
    chosenNamesText: '',
    refresh,
    today: TODAY,
    reopen,
    ...overrides,
  };
}

function setCalendar(overrides) {
  calendarState = calendar(overrides);
}

// ---------------------------------------------------------------------------
// Mounting and reading
// ---------------------------------------------------------------------------

let trees = [];

const settle = async (times = 6) => {
  for (let i = 0; i < times; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {});
  }
};

async function mount(navigation = { navigate: jest.fn() }) {
  let tree;
  await act(async () => {
    tree = renderer.create(<HomeScreen navigation={navigation} />);
  });
  await settle();
  trees.push(tree);
  return tree;
}

function textOf(node) {
  const children = Array.isArray(node.props.children)
    ? node.props.children.flat(3)
    : [node.props.children];
  return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
}

const texts = (tree) => tree.root.findAllByType(Text).map(textOf);
const shows = (tree, pattern) => texts(tree).some((t) => (
  typeof pattern === 'string' ? t === pattern : pattern.test(t)
));

const byTestId = (tree, id) => tree.root.findAll((n) => n.props?.testID === id && typeof n.type !== 'string');

const cardIds = (tree) => tree.root.findAllByType(CardProbe).map((c) => c.props.entry.localId);

/** Find a pressable whose own text matches exactly. */
function pressable(tree, label) {
  const found = tree.root.findAll((node) => node.type === TouchableOpacity
    && typeof node.props.onPress === 'function'
    && node.findAllByType(Text).some((t) => textOf(t) === label));
  if (found.length === 0) throw new Error(`No pressable "${label}". Showing: ${JSON.stringify(texts(tree))}`);
  return found[0];
}

const press = async (node) => {
  await act(async () => {
    node.props.onPress();
  });
  await settle();
};

beforeEach(() => {
  refresh = jest.fn();
  reopen = jest.fn();
  setCalendar({});
  usePeopleCalendar.mockImplementation(() => calendarState);
  getConnections.mockReset();
  getConnections.mockResolvedValue(CONNECTIONS);
  getFavourites.mockReset();
  getFavourites.mockResolvedValue([]);
  EventsApi.getEvents.mockReset();
  EventsApi.getEvents.mockResolvedValue([]);
});

afterEach(() => {
  trees.forEach((tree) => act(() => tree.unmount()));
  trees = [];
  jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// The parts of Home (FR-001 -- FR-004)
// ---------------------------------------------------------------------------

describe('the parts of Home', () => {
  it('draws header, view bar, chips, date bar and page, top to bottom', async () => {
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    const order = [];
    tree.root.findAll((node) => {
      if (typeof node.type === 'string') return false;
      const id = node.props?.testID;
      let part = null;
      if (id === 'home-header') part = 'header';
      else if (id === 'home-view-foryou') part = 'views';
      else if (id === 'home-chip-all') part = 'chips';
      else if (node.type === JournalDateBar) part = 'dateBar';
      else if (node.type === FlatList) part = 'page';
      // One element is several test-renderer nodes deep, each carrying the same testID.
      if (part && order[order.length - 1] !== part) order.push(part);
      return false;
    });
    expect(order).toEqual(['header', 'views', 'chips', 'dateBar', 'page']);
    expect(shows(tree, 'Home')).toBe(true);
  });

  it('shows no welcome line, no Coming up card and no Events button (FR-002)', async () => {
    const tree = await mount();

    expect(shows(tree, /Welcome to FootPrint/)).toBe(false);
    expect(shows(tree, /Your personal journal awaits/)).toBe(false);
    expect(shows(tree, /^Coming up$/)).toBe(false);
    expect(shows(tree, /^Events$/)).toBe(false);
    expect(shows(tree, /Create & manage invitations/)).toBe(false);
  });

  it('opens Events from the calendar icon, and Profile from the picture', async () => {
    const navigate = jest.fn();
    const tree = await mount({ navigate });

    await press(byTestId(tree, 'home-events-button')[0]);
    expect(navigate).toHaveBeenCalledWith('Events');

    await press(byTestId(tree, 'home-profile-button')[0]);
    expect(navigate).toHaveBeenCalledWith('Profile');
  });

  it('keeps the header, the view bar, the chips and the date bar outside the scrolling list (FR-004)', async () => {
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    const list = tree.root.findByType(FlatList);
    ['home-header', 'home-view-foryou', 'home-chip-all'].forEach((id) => {
      expect(byTestId(tree, id).length).toBeGreaterThan(0);
      expect(list.findAll((n) => n.props?.testID === id)).toHaveLength(0);
    });
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(1);
    expect(list.findAllByType(JournalDateBar)).toHaveLength(0);
  });

  it('opens on For You; Suggestions and Following say they are coming soon and show nothing else (FR-003)', async () => {
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();
    expect(cardIds(tree)).toEqual(['m1']);

    await press(byTestId(tree, 'home-view-suggestions')[0]);
    expect(shows(tree, /coming soon/i)).toBe(true);
    expect(cardIds(tree)).toEqual([]);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(0);
    expect(byTestId(tree, 'home-chip-all')).toHaveLength(0);

    await press(byTestId(tree, 'home-view-following')[0]);
    expect(shows(tree, 'Following is coming soon.')).toBe(true);
    expect(cardIds(tree)).toEqual([]);

    await press(byTestId(tree, 'home-view-foryou')[0]);
    expect(cardIds(tree)).toEqual(['m1']);
  });
});

// ---------------------------------------------------------------------------
// The page (FR-005 -- FR-009)
// ---------------------------------------------------------------------------

describe('the page', () => {
  it('hands the calendar the book people by id, nobody chosen, opening on today', async () => {
    await mount();

    const [options] = usePeopleCalendar.mock.calls[usePeopleCalendar.mock.calls.length - 1];
    expect(options.people).toEqual([{ id: 'me' }, { id: 'mum' }, { id: 'lina' }]);
    expect(options.chosen).toEqual([]);
    expect(options.openOn).toBe('today');
  });

  it('draws each memory as on the Journal, labelled Me, Family or Friend (FR-007, US1.1)', async () => {
    setCalendar({
      entries: [memory('mine', 'me'), memory('mums', 'mum'), memory('linas', 'lina')],
    });
    const tree = await mount();

    const labels = Object.fromEntries(tree.root.findAllByType(CardProbe)
      .map((c) => [c.props.entry.localId, c.props.relationLabel]));
    expect(labels).toEqual({ mine: 'Me', mums: 'Family', linas: 'Friend' });
  });

  it('draws an event as one line after the day\'s memories, opening in place (FR-008, US1.2)', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    setCalendar({ entries: [memory('m1', 'me'), memory('m2', 'mum')] });
    const tree = await mount();

    const order = [];
    tree.root.findAll((node) => {
      if (node.type === CardProbe) order.push(node.props.entry.localId);
      else if (node.props?.testID === 'home-event-line' && node.type === TouchableOpacity) order.push('event');
      return false;
    });
    expect(order).toEqual(['m1', 'm2', 'event']);

    const line = tree.root.find((n) => n.type === TouchableOpacity && n.props.testID === 'home-event-line');
    await press(line);
    expect(byTestId(tree, 'home-event-card').length).toBeGreaterThan(0);
    expect(shows(tree, /^(Delete|Edit|Share)$/)).toBe(false);
    await press(line);
    expect(byTestId(tree, 'home-event-card')).toHaveLength(0);
  });

  it('never asks for drafts, so a drafted event never appears (US1.3, carried over)', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'drafts'
      ? [event({ id: 'd1', title: 'Draft', status: 'draft' })]
      : []));
    const tree = await mount();

    expect(EventsApi.getEvents).toHaveBeenCalled();
    EventsApi.getEvents.mock.calls.forEach(([tab]) => expect(tab).not.toBe('drafts'));
    expect(shows(tree, 'Draft')).toBe(false);
  });

  it('places a month-only memory where the Journal does on a month page (FR-009, US1.4)', async () => {
    const page = [
      memory('nov-01-month', 'mum', '2026-11-01', { datePrecision: 'month', createdAt: 50 }),
      memory('nov-03', 'me', '2026-11-03'),
      memory('nov-20', 'lina', '2026-11-20'),
    ];
    const picked = { kind: 'month', year: 2026, month: 11 };
    setCalendar({ picked, periodKind: 'month', label: 'November 2026', entries: [], pageEntries: page });
    const tree = await mount();

    const journal = buildRows(page, picked, new Set()).rows
      .filter((r) => r.kind === 'entry').map((r) => r.key);
    expect(cardIds(tree)).toEqual(journal);
    expect(cardIds(tree)[cardIds(tree).length - 1]).toBe('nov-01-month');
  });

  it('places a year-only memory where the Journal does on a year page (FR-009, US1.4)', async () => {
    const page = [
      memory('mar', 'me', '2026-03-05'),
      memory('year-only', 'mum', '2026-07-13', { datePrecision: 'year' }),
    ];
    const picked = { kind: 'year', year: 2026 };
    const headings = buildRows(page, picked, new Set()).rows.map((r) => r.key);
    const openMonths = new Set(headings);
    setCalendar({ picked, periodKind: 'year', label: '2026', entries: [], pageEntries: page, openMonths });
    const tree = await mount();

    const journal = buildRows(page, picked, openMonths).rows
      .filter((r) => r.kind === 'entry').map((r) => r.key);
    expect(journal).toEqual(['mar', 'year-only']);
    expect(cardIds(tree)).toEqual(journal);
  });
});

// ---------------------------------------------------------------------------
// Loading and failing closed (FR-022 -- FR-024, SC-004)
// ---------------------------------------------------------------------------

describe('loading and failing closed', () => {
  it('shows the loading state under today\'s date while the index is loading, not the empty-today line', async () => {
    setCalendar({ loading: true, count: null, pageStatus: 'loading' });
    const tree = await mount();

    const bar = tree.root.findByType(JournalDateBar);
    expect(bar.props.date).toBe(TODAY);
    expect(tree.root.findAllByType(ActivityIndicator).length).toBeGreaterThan(0);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });

  it('shows the connections message, Try again, and no memory at all when family and friends cannot be read', async () => {
    getConnections.mockRejectedValue(new ConnectionsUnavailableError('503'));
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(true);
    expect(cardIds(tree)).toEqual([]);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(0);

    getConnections.mockResolvedValue(CONNECTIONS);
    await press(pressable(tree, HOME_RETRY_BUTTON_TEXT));
    expect(getConnections).toHaveBeenCalledTimes(2);
    expect(cardIds(tree)).toEqual(['m1']);
  });

  it('shows a calendar that cannot be read as a failure with Try again, never as empty (FR-023)', async () => {
    setCalendar({ openFailed: true, count: null, pageStatus: 'loading' });
    const tree = await mount();

    expect(shows(tree, HOME_CALENDAR_ERROR_TEXT)).toBe(true);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
    expect(cardIds(tree)).toEqual([]);

    await press(pressable(tree, HOME_RETRY_BUTTON_TEXT));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shows the calendar failure, not the event alone, when a day holding an event cannot be read (FR-023)', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    setCalendar({ entries: [], count: null, pageStatus: 'failed', pageError: new Error('503') });
    const tree = await mount();

    expect(shows(tree, HOME_CALENDAR_ERROR_TEXT)).toBe(true);
    expect(byTestId(tree, 'home-event-line')).toHaveLength(0);
    expect(cardIds(tree)).toEqual([]);

    await press(pressable(tree, HOME_RETRY_BUTTON_TEXT));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shows the loading state, and no event line yet, while a day holding an event is loading', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    setCalendar({ entries: [], count: null, pageStatus: 'loading' });
    const tree = await mount();

    expect(tree.root.findAllByType(ActivityIndicator).length).toBeGreaterThan(0);
    expect(byTestId(tree, 'home-event-line')).toHaveLength(0);
  });

  it('shows the calendar failure, not the event alone, when a month holding an event cannot be read (FR-023)', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    const picked = { kind: 'month', year: 2026, month: 12 };
    setCalendar({
      picked, periodKind: 'month', label: 'December 2026', entries: [], pageEntries: [],
      count: null, pageStatus: 'failed', pageError: new Error('503'),
    });
    const tree = await mount();

    expect(shows(tree, HOME_CALENDAR_ERROR_TEXT)).toBe(true);
    expect(byTestId(tree, 'home-event-line')).toHaveLength(0);
  });

  it('shows the connections message on Favorites alone when the favourites cannot be read (FR-022)', async () => {
    getFavourites.mockRejectedValue(new Error('500'));
    setCalendar({ entries: [memory('m1', 'me'), memory('m2', 'mum')] });
    const tree = await mount();

    expect(cardIds(tree)).toEqual(['m1', 'm2']);

    await press(byTestId(tree, 'home-chip-favorites')[0]);
    expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(true);
    expect(cardIds(tree)).toEqual([]);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(0);

    await press(byTestId(tree, 'home-chip-family')[0]);
    expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(false);
    expect(cardIds(tree)).toEqual(['m1', 'm2']);
  });

  it('keeps the memories and adds one quiet line when events cannot be read', async () => {
    EventsApi.getEvents.mockRejectedValue(new Error('offline'));
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    expect(cardIds(tree)).toEqual(['m1']);
    expect(texts(tree).filter((t) => t === HOME_EVENTS_ERROR_TEXT)).toHaveLength(1);

    const calls = EventsApi.getEvents.mock.calls.length;
    EventsApi.getEvents.mockResolvedValue([]);
    await press(pressable(tree, HOME_RETRY_BUTTON_TEXT));
    expect(EventsApi.getEvents.mock.calls.length).toBeGreaterThan(calls);
    expect(shows(tree, HOME_EVENTS_ERROR_TEXT)).toBe(false);
  });

  it("says All's capped note when 51 people are covered (FR-024)", async () => {
    const friends = Array.from({ length: 50 }, (_, i) => `f${i}`);
    getConnections.mockResolvedValue({ self: 'me', family: [], friends });
    const tree = await mount();

    expect(shows(tree, homeCappedNoteFor('all'))).toBe(true);
    const [options] = usePeopleCalendar.mock.calls[usePeopleCalendar.mock.calls.length - 1];
    expect(options.people).toHaveLength(50);
  });

  it('says the Family chip\'s empty line, and draws no book, when there is no family', async () => {
    getConnections.mockResolvedValue({ self: 'me', family: [], friends: ['lina'] });
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    await press(byTestId(tree, 'home-chip-family')[0]);
    expect(shows(tree, homeEmptyLineFor('family'))).toBe(true);
    expect(cardIds(tree)).toEqual([]);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Coming back to Home (FR-014; carried over, reworded and inverted from comingUp)
// ---------------------------------------------------------------------------

describe('coming back to Home', () => {
  it('every focus calls reopen() -- with no error too (inverted from "does not call refresh")', async () => {
    await mount();
    reopen.mockClear();

    await act(async () => {
      __refocus();
    });
    expect(reopen).toHaveBeenCalledTimes(1);

    await act(async () => {
      __refocus();
    });
    expect(reopen).toHaveBeenCalledTimes(2);
  });

  it('does not reopen on the mount itself, where the book is already opening on today', async () => {
    await mount();
    expect(reopen).not.toHaveBeenCalled();
  });

  it('re-reads the events on a later focus, so a new invitation shows (FR-014)', async () => {
    await mount();
    const calls = EventsApi.getEvents.mock.calls.length;

    await act(async () => {
      __refocus();
    });
    await settle();
    expect(EventsApi.getEvents.mock.calls.length).toBe(calls + 2);
  });

  it('every focus calls reopen(); an error adds no second reload (reworded)', async () => {
    setCalendar({ openFailed: true, count: null });
    await mount();
    reopen.mockClear();
    refresh.mockClear();

    await act(async () => {
      __refocus();
    });
    expect(reopen).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('does not reload in a loop when a load keeps failing (carried over)', async () => {
    const navigation = { navigate: jest.fn() };
    setCalendar({ openFailed: true, count: null });
    const tree = await mount(navigation);
    await act(async () => {
      __refocus();
    });
    reopen.mockClear();
    refresh.mockClear();

    // A brand-new (but still failed) answer from the hook on every render, with the same stable
    // `reopen` -- the shape a repeated identical failure produces. No focus event happens.
    for (let i = 0; i < 3; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => {
        setCalendar({ openFailed: true, count: null, indexError: new Error('down') });
        tree.update(<HomeScreen navigation={navigation} />);
      });
    }

    expect(reopen).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 028 T016 -- Home always opens on today (US2; FR-010, FR-011, FR-014, FR-015, SC-001)
// ---------------------------------------------------------------------------

const noFaces = (tree) => tree.root.findAll((n) => /face/i.test(String(n.props?.testID ?? ''))).length === 0;

describe('T016: what Home hands the calendar, and an empty today', () => {
  it("passes the events' civil days to the calendar as extraDays (R3, FR-011)", async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites'
      ? [event({ id: 'wedding', title: 'Wedding', date: '2026-12-05T15:00:00' })]
      : [event({ id: 'dinner', date: '2026-11-30T18:00:00' })]));
    await mount();

    const [options] = usePeopleCalendar.mock.calls[usePeopleCalendar.mock.calls.length - 1];
    expect([...options.extraDays].sort()).toEqual(['2026-11-30', '2026-12-05']);
  });

  it('keeps the same extraDays array across renders that change nothing', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    const before = usePeopleCalendar.mock.calls[usePeopleCalendar.mock.calls.length - 1][0].extraDays;

    await act(async () => {
      tree.update(<HomeScreen navigation={navigation} />);
    });
    const after = usePeopleCalendar.mock.calls[usePeopleCalendar.mock.calls.length - 1][0].extraDays;
    expect(after).toEqual([TODAY]);
    expect(after).toBe(before);
  });

  it('shows an empty today with its date and "Nothing here yet today.", and no faces (FR-010, US2.1)', async () => {
    setCalendar({ entries: [] });
    const tree = await mount();

    expect(tree.root.findByType(JournalDateBar).props.date).toBe(TODAY);
    expect(texts(tree).filter((t) => t === HOME_TODAY_EMPTY_TEXT)).toHaveLength(1);
    expect(cardIds(tree)).toEqual([]);
    expect(noFaces(tree)).toBe(true);
  });

  it('does not say the empty-today line while the page loads or after it failed (FR-023)', async () => {
    setCalendar({ entries: [], count: null, pageStatus: 'loading' });
    let tree = await mount();
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);

    setCalendar({ entries: [], count: null, pageStatus: 'failed', pageError: new Error('503') });
    tree = await mount();
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });

  it('does not say the empty-today line on a today holding only an event', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    setCalendar({ entries: [] });
    const tree = await mount();

    expect(byTestId(tree, 'home-event-line').length).toBeGreaterThan(0);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });

  it('does not say the empty-today line on a day other than today', async () => {
    setCalendar({ entries: [], selectedDay: '2026-11-29' });
    const tree = await mount();

    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });
});

/**
 * The same screen over the **real** `usePeopleCalendar`, with only the server and the clock
 * faked (`Date` alone, as the hook's own 028 cases fake it), so the arrows, `extraDays`, focus and
 * midnight are the hook and the screen together -- the scenarios as Nadia would live them.
 *
 * The book: Monday 30 November holds two memories, Tuesday 1 December nothing, today (Wednesday
 * 2 December) nothing, and Saturday 5 December an invitation.
 */
describe('T016: Home always opens on today (the real calendar, a mocked clock)', () => {
  const { getCalendar, getDay } = require('../../services/JournalCalendarService');
  const realHook = jest.requireActual('../../hooks/usePeopleCalendar').usePeopleCalendar;

  const FAKE_DATE_ONLY = {
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
      'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  };
  /** Local time on a day of December 2026, from calendar parts, never a date string. */
  const setClock = (day, hour = 12, minute = 0) => {
    jest.setSystemTime(new Date(2026, 11, day, hour, minute));
  };

  const MONDAY = '2026-11-30';
  const SATURDAY = '2026-12-05';
  const WEDDING = event({
    id: 'wedding', title: "Lina's wedding", date: `${SATURDAY}T15:00:00`, host: { id: 'lina' },
  });

  /** The memories each day holds, as the server would answer; the calendar is derived from it. */
  let byDay;
  const calendarRows = () => Object.entries(byDay)
    .filter(([, list]) => list.length > 0)
    .map(([date, list]) => ({ date, precision: 'day', count: list.length }));

  const dateShown = (tree) => tree.root.findByType(JournalDateBar).props.date;
  const tap = async (tree, which) => {
    await act(async () => {
      tree.root.findByType(JournalDateBar).props[which]();
    });
    await settle();
  };
  const refocus = async () => {
    await act(async () => {
      __refocus();
    });
    await settle();
  };

  beforeEach(() => {
    jest.useFakeTimers(FAKE_DATE_ONLY);
    setClock(2); // Wednesday 2 December 2026, midday
    byDay = {
      [MONDAY]: [memory('mon-1', 'mum', MONDAY), memory('mon-2', 'me', MONDAY, { createdAt: 200 })],
    };
    usePeopleCalendar.mockImplementation(realHook);
    getCalendar.mockImplementation(async (token, ids) => ({ authorIds: ids, days: calendarRows() }));
    getDay.mockImplementation(async (token, ids, day) => byDay[day] ?? []);
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [WEDDING] : []));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens on today with nothing in it: the date, "Nothing here yet today.", no faces (US2.1, SC-001)', async () => {
    const tree = await mount();

    expect(dateShown(tree)).toBe(TODAY);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(true);
    expect(cardIds(tree)).toEqual([]);
    expect(noFaces(tree)).toBe(true);
  });

  it('◄ from an empty today skips the empty Tuesday to Monday (US2.2)', async () => {
    const tree = await mount();

    await tap(tree, 'onPrevious');
    expect(dateShown(tree)).toBe(MONDAY);
    expect(cardIds(tree).sort()).toEqual(['mon-1', 'mon-2']);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });

  it("► from today reaches Saturday's invitation line (US2.3, FR-011)", async () => {
    const tree = await mount();
    expect(tree.root.findByType(JournalDateBar).props.hasNext).toBe(true);

    await tap(tree, 'onNext');
    expect(dateShown(tree)).toBe(SATURDAY);
    expect(byTestId(tree, 'home-event-line').length).toBeGreaterThan(0);
    expect(shows(tree, "Lina's wedding")).toBe(true);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });

  it('the arrows stop on the empty today on the way back (FR-011)', async () => {
    const tree = await mount();

    await tap(tree, 'onPrevious');
    expect(dateShown(tree)).toBe(MONDAY);
    await tap(tree, 'onNext');
    expect(dateShown(tree)).toBe(TODAY);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(true);
  });

  it('coming back after mum writes a memory today shows it (US2.4, FR-014)', async () => {
    const tree = await mount();
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(true);

    byDay[TODAY] = [memory('mum-today', 'mum', TODAY)];
    await refocus();

    expect(dateShown(tree)).toBe(TODAY);
    expect(cardIds(tree)).toEqual(['mum-today']);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
  });

  it('leaving from an earlier day and coming back opens on today again (US2.5)', async () => {
    const tree = await mount();
    await tap(tree, 'onPrevious');
    expect(dateShown(tree)).toBe(MONDAY);

    await refocus();
    expect(dateShown(tree)).toBe(TODAY);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(true);
  });

  it('keeps today while reading past midnight; a focus after midnight opens the new today (FR-015, SC-001)', async () => {
    setClock(2, 23, 59);
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    expect(dateShown(tree)).toBe(TODAY);

    setClock(3, 0, 1);
    await act(async () => {
      tree.update(<HomeScreen navigation={navigation} />);
    });
    await settle();
    expect(dateShown(tree)).toBe(TODAY);

    await refocus();
    expect(dateShown(tree)).toBe('2026-12-03');
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(true);
  });

  it('a focus whose load fails is not retried in a loop (FR-014)', async () => {
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    getCalendar.mockRejectedValue(new Error('down'));

    await refocus();
    expect(shows(tree, HOME_CALENDAR_ERROR_TEXT)).toBe(true);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(false);
    const calls = getCalendar.mock.calls.length;

    await settle(12);
    await act(async () => {
      tree.update(<HomeScreen navigation={navigation} />);
    });
    await settle(12);
    expect(getCalendar.mock.calls.length).toBe(calls);
  });
});

// ---------------------------------------------------------------------------
// 028 T017 -- the calendar sheet, month and year pages (US3; FR-012, FR-013, SC-005)
// ---------------------------------------------------------------------------

/**
 * The real `usePeopleCalendar` and the real `CalendarSheet`, over a mocked server and a clock on
 * Wednesday 2 December 2026, midday. The book:
 *
 * - October: the 5th (1 memory) and the 12th (1 memory and the reader's own "Harvest supper").
 * - November: the 3rd (1), the 20th (2, then "Family dinner"), the 25th ("Book club" alone).
 * - December: today, empty; the 5th, "Lina's wedding" alone -- a month with only an event.
 *
 * So the year 2026 holds 5 memories and 4 events; October 2 memories and 1 event.
 */
describe('T017: the calendar sheet, month and year pages (the real calendar)', () => {
  const { getCalendar, getDay, getPeriod } = require('../../services/JournalCalendarService');
  const realHook = jest.requireActual('../../hooks/usePeopleCalendar').usePeopleCalendar;
  const { CalendarSheet, CALENDAR_SHEET_COLOURS } = require('../../components/journal/CalendarSheet');
  const CalendarListHeading = require('../../components/journal/CalendarListHeading').default;
  const { StyleSheet } = require('react-native');

  const FAKE_DATE_ONLY = {
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
      'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  };

  const EVENTS = [
    event({ id: 'harvest', title: 'Harvest supper', date: '2026-10-12T19:00:00', host: { id: 'me' } }),
    event({ id: 'dinner', title: 'Family dinner', date: '2026-11-20T18:00:00', host: { id: 'me' } }),
    event({ id: 'club', title: 'Book club', date: '2026-11-25T20:00:00', host: { id: 'me' } }),
    event({ id: 'wedding', title: "Lina's wedding", date: '2026-12-05T15:00:00', host: { id: 'lina' } }),
  ];

  const byDay = {
    '2026-10-05': [memory('oct-05', 'me', '2026-10-05')],
    '2026-10-12': [memory('oct-12', 'mum', '2026-10-12')],
    '2026-11-03': [memory('nov-03', 'me', '2026-11-03')],
    '2026-11-20': [
      memory('nov-20a', 'mum', '2026-11-20', { createdAt: 100 }),
      memory('nov-20b', 'lina', '2026-11-20', { createdAt: 200 }),
    ],
  };
  const calendarRows = () => Object.entries(byDay)
    .map(([date, list]) => ({ date, precision: 'day', count: list.length }));

  const dateBar = (tree) => tree.root.findByType(JournalDateBar);
  const sheet = (tree) => tree.root.findByType(CalendarSheet);
  const sheetControl = (tree, testID) => tree.root.findAllByType(TouchableOpacity)
    .find((n) => n.props.testID === testID);

  const run = async (fn) => {
    await act(async () => { fn(); });
    await settle();
  };
  const openSheet = (tree) => run(() => dateBar(tree).props.onDatePress());
  const tapSheet = (tree, testID) => {
    const node = sheetControl(tree, testID);
    if (!node) throw new Error(`no control "${testID}"`);
    if (node.props.disabled) throw new Error(`"${testID}" is disabled and cannot be tapped`);
    return run(() => node.props.onPress());
  };
  const pickMonth = async (tree, key) => {
    await openSheet(tree);
    await tapSheet(tree, 'calendar-view-month');
    await tapSheet(tree, `calendar-month-tile-${key}`);
  };
  const pickYear = async (tree, year) => {
    await openSheet(tree);
    await tapSheet(tree, 'calendar-view-year');
    await tapSheet(tree, `calendar-year-tile-${year}`);
  };

  /** The page as one list: headings as `h:<key>`, memories and events by their local id. */
  const pageRows = (tree) => tree.root.findAllByType(FlatList)[0].props.data.map((row) => {
    if (row.kind === 'dayHeading' || row.kind === 'monthHeading') return `h:${row.key}`;
    const entry = row.kind === 'entry' ? row.entry : row;
    return entry.localId;
  });
  const monthHeadings = (tree) => tree.root.findAllByType(CalendarListHeading)
    .filter((h) => h.props.kind === 'monthHeading')
    .map((h) => ({ label: h.props.label, count: h.props.count, open: h.props.open }));
  const heading = (tree, label) => tree.root.findAllByType(CalendarListHeading)
    .find((h) => h.props.label === label);

  beforeEach(() => {
    jest.useFakeTimers(FAKE_DATE_ONLY);
    jest.setSystemTime(new Date(2026, 11, 2, 12, 0));
    usePeopleCalendar.mockImplementation(realHook);
    getCalendar.mockImplementation(async (token, ids) => ({ authorIds: ids, days: calendarRows() }));
    getDay.mockImplementation(async (token, ids, day) => byDay[day] ?? []);
    getPeriod.mockImplementation(async (token, { from, to, precision }) => (precision !== 'month'
      ? []
      : Object.entries(byDay)
        .filter(([date]) => date >= from && date <= to)
        .flatMap(([, list]) => list)));
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'my'
      ? EVENTS.filter((e) => e.host.id === 'me')
      : EVENTS.filter((e) => e.host.id !== 'me')));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens the calendar from the date, on Date, with today ringed although empty (FR-012, US3.4)', async () => {
    const tree = await mount();
    expect(sheet(tree).props.visible).toBe(false);

    await openSheet(tree);
    expect(sheet(tree).props.visible).toBe(true);
    expect(sheet(tree).props.today).toBe(TODAY);
    expect(sheet(tree).props.extraDays).toEqual(expect.arrayContaining(['2026-12-05']));
    expect(sheetControl(tree, 'calendar-view-date').props.accessibilityState?.selected).toBe(true);

    const today = sheetControl(tree, `calendar-day-${TODAY}`);
    expect(today.props.disabled).toBe(true); // faded: nothing on it
    expect(StyleSheet.flatten(today.props.style).borderColor).toBe(CALENDAR_SHEET_COLOURS.today);
    // The wedding's day has something, so it can be picked, and picking it shows the event.
    expect(sheetControl(tree, 'calendar-day-2026-12-05').props.disabled).toBe(false);
    await tapSheet(tree, 'calendar-day-2026-12-05');
    expect(sheet(tree).props.visible).toBe(false);
    expect(dateBar(tree).props.date).toBe('2026-12-05');
    expect(shows(tree, "Lina's wedding")).toBe(true);
  });

  it("on Month, shows each month's memory count and fades empty months, which cannot be picked (US3.1)", async () => {
    const tree = await mount();
    await openSheet(tree);
    await tapSheet(tree, 'calendar-view-month');

    const tileText = (key) => sheetControl(tree, `calendar-month-tile-${key}`)
      .findAllByType(Text).map(textOf);
    expect(tileText('2026-10')).toContain('2');
    expect(tileText('2026-11')).toContain('3');
    expect(sheetControl(tree, 'calendar-month-tile-2026-10').props.disabled).toBe(false);
    expect(sheetControl(tree, 'calendar-month-tile-2026-01').props.disabled).toBe(true);
    // December holds only an event and an empty today: faded, not pickable (R3, US3.1).
    expect(sheetControl(tree, 'calendar-month-tile-2026-12').props.disabled).toBe(true);
  });

  it('► from November reaches December, which holds only an event (FR-011, R3)', async () => {
    const tree = await mount();
    await pickMonth(tree, '2026-11');
    expect(dateBar(tree).props.hasNext).toBe(true);

    await run(() => dateBar(tree).props.onNext());
    expect(dateBar(tree).props.periodKind).toBe('month');
    expect(dateBar(tree).props.label).toMatch(/December/);
    expect(dateBar(tree).props.count).toBe(0);
    expect(pageRows(tree)).toEqual(['h:2026-12-05', 'event-wedding']);
    expect(shows(tree, "Lina's wedding")).toBe(true);
  });

  it('picking November names it and its memory count, and lists it under day headings, events in place (US3.2)', async () => {
    const tree = await mount();
    await pickMonth(tree, '2026-11');

    expect(sheet(tree).props.visible).toBe(false);
    expect(dateBar(tree).props.periodKind).toBe('month');
    expect(dateBar(tree).props.label).toMatch(/November/);
    expect(dateBar(tree).props.label).toMatch(/2026/);
    // Memories only: three, not the five rows that include the two events (FR-013).
    expect(dateBar(tree).props.count).toBe(3);
    expect(pageRows(tree)).toEqual([
      'h:2026-11-03', 'nov-03',
      'h:2026-11-20', 'nov-20a', 'nov-20b', 'event-dinner',
      'h:2026-11-25', 'event-club',
    ]);
    const dayHeadings = tree.root.findAllByType(CalendarListHeading)
      .filter((h) => h.props.kind === 'dayHeading');
    expect(dayHeadings).toHaveLength(3);
    expect(dayHeadings.every((h) => h.props.onPress === undefined)).toBe(true);
  });

  it('gives a day holding only an event its own heading on a month page (R6)', async () => {
    const tree = await mount();
    await pickMonth(tree, '2026-11');

    const rows = pageRows(tree);
    expect(rows.indexOf('h:2026-11-25')).toBe(rows.indexOf('event-club') - 1);
    expect(byTestId(tree, 'home-event-line').length).toBeGreaterThanOrEqual(2);
  });

  it('◄ from November goes to October, the previous month with something', async () => {
    const tree = await mount();
    await pickMonth(tree, '2026-11');

    await run(() => dateBar(tree).props.onPrevious());
    expect(dateBar(tree).props.label).toMatch(/October/);
    expect(dateBar(tree).props.count).toBe(2);
    expect(pageRows(tree)).toEqual([
      'h:2026-10-05', 'oct-05', 'h:2026-10-12', 'oct-12', 'event-harvest',
    ]);
  });

  it('picking 2026 shows month headings counting memories only, the first open (US3.3, R6)', async () => {
    const tree = await mount();
    await pickYear(tree, 2026);

    expect(dateBar(tree).props.periodKind).toBe('year');
    expect(dateBar(tree).props.label).toMatch(/2026/);
    expect(dateBar(tree).props.count).toBe(5);
    const headings = monthHeadings(tree);
    expect(headings.map((h) => h.count)).toEqual([2, 3, 0]);
    expect(headings.map((h) => h.open)).toEqual([true, false, false]);
    // October: 2 memories and 1 event -- the heading says 2.
    expect(heading(tree, headings[0].label).props.count).toBe(2);
    expect(pageRows(tree)).toEqual([
      'h:2026-10', 'h:2026-10-05', 'oct-05', 'h:2026-10-12', 'oct-12', 'event-harvest',
      'h:2026-11', 'h:2026-12',
    ]);
  });

  it('tapping a month heading opens it as a month page and tapping again closes it (US3.3)', async () => {
    const tree = await mount();
    await pickYear(tree, 2026);
    const november = monthHeadings(tree)[1].label;

    await run(() => heading(tree, november).props.onPress());
    expect(heading(tree, november).props.open).toBe(true);
    expect(pageRows(tree)).toEqual([
      'h:2026-10', 'h:2026-10-05', 'oct-05', 'h:2026-10-12', 'oct-12', 'event-harvest',
      'h:2026-11', 'h:2026-11-03', 'nov-03',
      'h:2026-11-20', 'nov-20a', 'nov-20b', 'event-dinner',
      'h:2026-11-25', 'event-club',
      'h:2026-12',
    ]);

    await run(() => heading(tree, november).props.onPress());
    expect(heading(tree, november).props.open).toBe(false);
    expect(pageRows(tree)).not.toContain('nov-03');
  });

  it('opens a month holding only an event like any other, showing its event (controller ruling)', async () => {
    const tree = await mount();
    await pickYear(tree, 2026);
    const december = monthHeadings(tree)[2].label;

    expect(heading(tree, december).props.onPress).toEqual(expect.any(Function));
    await run(() => heading(tree, december).props.onPress());
    expect(heading(tree, december).props.open).toBe(true);
    expect(pageRows(tree).slice(-2)).toEqual(['h:2026-12-05', 'event-wedding']);
  });
});

describe('T017: the calendar sheet waits for the index (mocked calendar)', () => {
  const { CalendarSheet } = require('../../components/journal/CalendarSheet');

  it('does not open a calendar with no index in hand (019 openCalendar rule)', async () => {
    setCalendar({ index: null, indexStatus: 'loading' });
    const tree = await mount();

    await act(async () => {
      tree.root.findByType(JournalDateBar).props.onDatePress();
    });
    await settle();
    expect(tree.root.findByType(CalendarSheet).props.visible).toBe(false);
  });
});
