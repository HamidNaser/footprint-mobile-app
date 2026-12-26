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

/**
 * The card as a probe: draws nothing, carries the props it was given.
 *
 * `isOwnMemory` was a stub returning `false` unconditionally -- harmless while nothing in this
 * file imported it for real, but `useOpenMemoryEdit` does (067 round 2's own defence-in-depth
 * ownership check), and a module mock replaces the whole module, stub included, for every
 * import of it anywhere in this file's dependency tree. Given the real rule instead: nothing
 * above ever asserted on the stub's `false` (checked -- the only reference to `isOwnMemory` in
 * this file is this line), so there was nothing relying on the old behaviour to preserve.
 */
jest.mock('../../components/journal/JournalEntryCard', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Card = (props) => ReactLib.createElement(View, { testID: `card-${props.entry.localId}` });
  Card.displayName = 'JournalEntryCardProbe';
  const isOwnMemory = (entry, currentUserId) => (
    !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId)
  );
  return { __esModule: true, JournalEntryCard: Card, default: Card, isOwnMemory };
});

// ---------------------------------------------------------------------------
// The server and the hooks
// ---------------------------------------------------------------------------

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia', avatarUrl: null }, accessToken: 'token-1' }),
}));

// 068 T038: HomeFilterBar's Suggestions badge now mounts a real NotificationBadge, which reads
// useRealtime unconditionally (even when given an explicit count), so Home's render tree needs it.
jest.mock('../../context', () => ({
  useRealtime: () => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }),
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

/** 037 T025: Suggestions asks the server; on by default here, `{ off: true }` per test. */
jest.mock('../../services/SuggestionsService', () => ({
  getSuggestions: jest.fn(async () => ({ off: false, suggestions: [] })),
  later: jest.fn(),
  dismiss: jest.fn(),
}));

/** 046 T014: the imported-memories card reads the story backlog; none by default. */
jest.mock('../../api/StoryBacklogApi', () => ({ getStoryBacklog: jest.fn() }));
jest.mock('../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));

/**
 * 053 T010: WaitingForYou (inside Suggestions) and useWaitingCount (the Suggestions chip) both
 * also read the Hub's own memory-request questions -- not this file's concern, kept empty and
 * settled so every count and card here stays the Users-only one these tests already assert.
 */
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
  getAnsweredMemoryQuestions: jest.fn().mockResolvedValue([]),
  markMemoryQuestionSeen: jest.fn(),
}));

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
 * 067 whole-branch review, round 2: `useOpenMemoryEdit` (the pencil's handler, wired into this
 * screen via `onEdit`) reads these two services -- never touched by `HomeScreen` itself, so
 * mocking them here is inert for every other test in this file. `getDatabase`/`CaptureDraftStore`
 * going unmocked would otherwise try to open a real database and the real filesystem the moment
 * the hook is exercised.
 */
jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: {
    getEntryByLocalId: jest.fn(async () => null),
    getEntryByServerId: jest.fn(async () => null),
  },
}));
jest.mock('../../services/CaptureDraftStore', () => ({
  __esModule: true,
  default: { load: jest.fn(async () => null), discard: jest.fn(async () => {}) },
  DraftSlot: { EDIT: 'edit', NEW: 'new' },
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
import { ActivityIndicator, Alert, FlatList, Text, TouchableOpacity } from 'react-native';
import { __refocus } from '@react-navigation/native';
import { DatabaseService } from '../../services/DatabaseService';

import HomeScreen from '../HomeScreen';
import { JournalDateBar } from '../../components/journal/JournalDateBar';
import { getConnections, getFavourites, ConnectionsUnavailableError } from '../../services/HomeService';
import { EventsApi } from '../../api';
import { usePeopleCalendar } from '../../hooks/usePeopleCalendar';
import { getStoryBacklog } from '../../api/StoryBacklogApi';
import { getSuggestions } from '../../services/SuggestionsService';
import { getAnsweredMemoryQuestions, markMemoryQuestionSeen } from '../../services/MemoryQuestionsService';
import SuggestionsView from '../../components/suggestions/SuggestionsView';
import { NotificationBadge } from '../../components/common/NotificationBadge';
import { buildRows } from '../../utils/calendarModel';
import {
  HOME_CALENDAR_ERROR_TEXT,
  HOME_CONNECTIONS_ERROR_TEXT,
  HOME_EVENTS_ERROR_TEXT,
  HOME_RETRY_BUTTON_TEXT,
  HOME_TODAY_EMPTY_TEXT,
  homeCappedNoteFor,
  homeEmptyLineFor,
  homeShowingText,
  HOME_SHOW_EVERYONE_TEXT,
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
  getStoryBacklog.mockReset();
  getStoryBacklog.mockResolvedValue({ count: 0, skippedCount: 0, latestImportId: null, next: null, places: [], skipped: [] });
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

  it('opens on For You; Suggestions shows the suggestions; Following says it is coming soon (FR-003, 037 FR-027)', async () => {
    setCalendar({ entries: [memory('m1', 'me')] });
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    expect(cardIds(tree)).toEqual(['m1']);
    expect(tree.root.findAllByType(SuggestionsView)).toHaveLength(0);

    await press(byTestId(tree, 'home-view-suggestions')[0]);
    expect(tree.root.findAllByType(SuggestionsView)).toHaveLength(1);
    expect(getSuggestions).toHaveBeenCalledWith('main', 'token-1');
    expect(shows(tree, /coming soon/i)).toBe(false);
    expect(cardIds(tree)).toEqual([]);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(0);
    expect(byTestId(tree, 'home-chip-all')).toHaveLength(0);

    // The empty invitation opens Profile, where the missing detail is added (FR-029).
    await press(byTestId(tree, 'suggestions-empty-invite')[0]);
    expect(navigation.navigate).toHaveBeenCalledWith('Profile');

    await press(byTestId(tree, 'home-view-following')[0]);
    expect(shows(tree, 'Following is coming soon.')).toBe(true);
    expect(tree.root.findAllByType(SuggestionsView)).toHaveLength(0);
    expect(cardIds(tree)).toEqual([]);

    await press(byTestId(tree, 'home-view-foryou')[0]);
    expect(cardIds(tree)).toEqual(['m1']);
  });

  it('Answer on a Hub question (the Home note, 053 T011) opens PlaceMemory locked to the asker', async () => {
    setCalendar({ entries: [memory('m1', 'me')] });
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    await press(byTestId(tree, 'home-view-suggestions')[0]);

    // SuggestionsView has no navigation of its own (it is also mounted on the web-less phone's
    // Requests screen directly): Home hands it the real destination, which this pins.
    const suggestionsView = tree.root.findByType(SuggestionsView);
    const item = { id: 'q1', placeId: 'place-9', placeName: 'Amman', requestedBy: { id: 'u9', name: 'Karim' } };
    await act(async () => { suggestionsView.props.onAnswerQuestion(item); });

    expect(navigation.navigate).toHaveBeenCalledWith('PlaceMemory', {
      place: { id: 'place-9', name: 'Amman' },
      lockedPerson: { userId: 'u9', name: 'Karim' },
      answersRequestId: 'q1',
    });
  });

  it('with suggestions switched off on the server, Suggestions keeps its coming-soon note (037)', async () => {
    getSuggestions.mockResolvedValueOnce({ off: true, suggestions: [] });
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    await press(byTestId(tree, 'home-view-suggestions')[0]);
    expect(shows(tree, 'Suggestions is coming soon.')).toBe(true);
    expect(byTestId(tree, 'home-coming-soon').length).toBeGreaterThan(0);
    expect(cardIds(tree)).toEqual([]);
    expect(byTestId(tree, 'home-chip-all')).toHaveLength(0);
  });

  describe('the Home note: an answered sent question (053 T011 fix, independent review, Critical 2, US2 5)', () => {
    it('shows "<name> answered your question." with Open, above the page, on every view', async () => {
      getAnsweredMemoryQuestions.mockResolvedValueOnce([
        { id: 'r1', requestedFrom: { id: 'u8', name: 'Rami' }, answerEntryId: 'e1' },
      ]);
      setCalendar({ entries: [memory('m1', 'me')] });
      const tree = await mount();

      expect(shows(tree, 'Rami answered your question.')).toBe(true);
      expect(byTestId(tree, 'memory-answered-note-open-r1').length).toBeGreaterThan(0);

      // Still there on Suggestions: the note is not tied to one view.
      await press(byTestId(tree, 'home-view-suggestions')[0]);
      expect(shows(tree, 'Rami answered your question.')).toBe(true);
    });

    it('draws no note when nothing is answered-and-unseen', async () => {
      setCalendar({ entries: [memory('m1', 'me')] });
      const tree = await mount();
      expect(shows(tree, /answered your question\./)).toBe(false);
    });

    it('Open navigates to the Journal to read the answered memory (contracts/journal-open.md)', async () => {
      getAnsweredMemoryQuestions.mockResolvedValueOnce([
        { id: 'r1', requestedFrom: { id: 'u8', name: 'Rami' }, answerEntryId: 'e1' },
      ]);
      setCalendar({ entries: [memory('m1', 'me')] });
      const navigation = { navigate: jest.fn() };
      const tree = await mount(navigation);

      await press(byTestId(tree, 'memory-answered-note-open-r1')[0]);
      expect(navigation.navigate).toHaveBeenCalledWith('Journal', {
        openMemory: expect.objectContaining({ entryId: 'e1', returnTo: 'Home' }),
      });
    });

    it('close marks it seen and the note leaves at once', async () => {
      getAnsweredMemoryQuestions.mockResolvedValueOnce([
        { id: 'r1', requestedFrom: { id: 'u8', name: 'Rami' }, answerEntryId: 'e1' },
      ]);
      markMemoryQuestionSeen.mockResolvedValueOnce(null);
      setCalendar({ entries: [memory('m1', 'me')] });
      const tree = await mount();
      expect(byTestId(tree, 'memory-answered-note-close-r1').length).toBeGreaterThan(0);

      await press(byTestId(tree, 'memory-answered-note-close-r1')[0]);

      expect(markMemoryQuestionSeen).toHaveBeenCalledWith('r1', 'token-1');
      expect(byTestId(tree, 'memory-answered-note-close-r1')).toHaveLength(0);
      expect(shows(tree, 'Rami answered your question.')).toBe(false);
    });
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

  it('re-reads who the chips cover on a later focus, so a removed person drops out (048)', async () => {
    await mount();
    const calls = getConnections.mock.calls.length;
    await act(async () => {
      __refocus();
    });
    await settle();
    expect(getConnections.mock.calls.length).toBeGreaterThan(calls);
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

// Tightened by T019 now that the row exists: no `FacesRow` at all, and none of its faces.
const noFaces = (tree) => (
  tree.root.findAllByType(require('../../components/journal/FacesRow').FacesRow).length === 0
  && byTestId(tree, 'home-faces').length === 0
  && tree.root.findAll((n) => /^faces-row-/.test(String(n.props?.testID ?? ''))).length === 0
);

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

// ---------------------------------------------------------------------------
// 028 T019 -- the faces row, narrowing on screen, Show everyone (US4; FR-016 -- FR-019, R7)
// ---------------------------------------------------------------------------

describe('T019: the faces row', () => {
  const { FacesRow } = require('../../components/journal/FacesRow');
  const CalendarListHeading = require('../../components/journal/CalendarListHeading').default;

  const NOVEMBER = { kind: 'month', year: 2026, month: 11 };

  const person = (id, name) => ({ id, name, avatarUrl: `https://img/${id}.jpg` });
  const by = (p, localId, date = TODAY, overrides = {}) => memory(localId, p.id, date, {
    author: { id: p.id, name: p.name, avatarUrl: p.avatarUrl }, ...overrides,
  });

  const facesRow = (tree) => tree.root.findAllByType(FacesRow)[0];
  /** The faces drawn, in order, by user id. */
  const faceIds = (tree) => tree.root
    .findAll((n) => n.type === TouchableOpacity && /^faces-row-face-/.test(String(n.props.testID)))
    .map((n) => n.props.testID.replace('faces-row-face-', ''));
  const countOf = (tree, id) => textOf(tree.root.find((n) => n.type === Text && n.props.testID === `faces-row-count-${id}`));
  const tap = (tree, id) => press(tree.root.find((n) => n.type === TouchableOpacity && n.props.testID === id));
  const tapFace = (tree, id) => tap(tree, `faces-row-face-${id}`);
  const has = (tree, id) => tree.root.findAll((n) => n.type === TouchableOpacity && n.props.testID === id).length > 0;
  const pageRows = (tree) => tree.root.findAllByType(FlatList)[0].props.data.map((row) => {
    if (row.kind === 'dayHeading' || row.kind === 'monthHeading') return `h:${row.key}`;
    const entry = row.kind === 'entry' ? row.entry : row;
    return entry.localId;
  });
  /** The memories in the list's data -- the list draws only its first window under test. */
  const pageMemories = (tree) => pageRows(tree).filter((id) => !id.startsWith('h:') && !id.startsWith('event-'));
  const barFacesPage = (tree) => {
    const order = [];
    tree.root.findAll((n) => {
      if (n.type === JournalDateBar) order.push('bar');
      else if (n.type === FacesRow) order.push('faces');
      else if (n.type === FlatList) order.push('page');
      return false;
    });
    return order;
  };
  const rerender = async (tree, navigation) => {
    await act(async () => { tree.update(<HomeScreen navigation={navigation} />); });
    await settle();
  };

  // Four people today: me twice, mum, lina, sami once each.
  const ME = person('me', 'Nadia');
  const MUM = person('mum', 'Mum');
  const LINA = person('lina', 'Lina');
  const SAMI = person('sami', 'Sami');
  const today4 = () => [by(MUM, 't-mum'), by(ME, 't-me1'), by(LINA, 't-lina'), by(ME, 't-me2'), by(SAMI, 't-sami')];

  /**
   * November with 23 people: the busiest five are Mum (6), Omar (5), Lina (4), Tarek (3),
   * Yara (2); the other eighteen, Rana and Karim among them, have one memory each. Rana's is on
   * the 21st, Karim's on the 28th; the 5th holds only others' memories; the 12th holds others'
   * memories and an event; the 25th holds only an event. 38 memories in all.
   */
  const RANA = person('rana', 'Rana');
  const KARIM = person('karim', 'Karim');
  const OMAR = person('omar', 'Omar');
  const TAREK = person('tarek', 'Tarek');
  const YARA = person('yara', 'Yara');
  const ONES = ['adam', 'fadi', 'rafi', 'maya', 'ziad', 'noor', 'hana', 'sara', 'jad', 'leila', 'tala', 'rami', 'dina', 'hadi', 'sami', 'me']
    .map((id) => person(id, id[0].toUpperCase() + id.slice(1)));
  const november = (month = '11') => {
    const page = [];
    const many = (p, n, day) => {
      for (let i = 0; i < n; i += 1) page.push(by(p, `${p.id}-${i}`, `2026-${month}-${day}`));
    };
    many(MUM, 6, '05');
    many(OMAR, 5, '05');
    many(LINA, 4, '12');
    many(TAREK, 3, '12');
    many(YARA, 2, '05');
    ONES.forEach((p) => many(p, 1, '12'));
    many(RANA, 1, '21');
    many(KARIM, 1, '28');
    return page;
  };
  const setNovember = (overrides = {}) => setCalendar({
    picked: NOVEMBER, periodKind: 'month', label: 'November 2026', entries: [], pageEntries: november(), ...overrides,
  });
  const novemberEvents = () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites'
      ? [
        event({ id: 'dinner', date: '2026-11-12T18:00:00' }),
        event({ id: 'club', title: 'Book club', date: '2026-11-25T18:00:00' }),
      ]
      : []));
  };

  it('four people today: four faces, each with its count, and no "+N" (US4.1, FR-016)', async () => {
    setCalendar({ entries: today4() });
    const tree = await mount();

    expect(faceIds(tree)).toHaveLength(4);
    expect(faceIds(tree)[0]).toBe('me');
    expect([...faceIds(tree)].sort()).toEqual(['lina', 'me', 'mum', 'sami']);
    expect(countOf(tree, 'me')).toBe('2');
    expect(countOf(tree, 'mum')).toBe('1');
    expect(has(tree, 'faces-row-more')).toBe(false);
  });

  it('hands FacesRow the people as { id, name, avatarUrl } from their memories, busiest, five, nothing dimmed (R7)', async () => {
    setCalendar({ entries: today4() });
    const tree = await mount();

    const row = facesRow(tree);
    expect(row.props.order).toBe('busiest');
    expect(row.props.collapseAfter).toBe(5);
    expect(row.props.presentIds ?? null).toBeNull();
    expect(row.props.people).toContainEqual({ id: 'lina', name: 'Lina', avatarUrl: 'https://img/lina.jpg' });
    expect(row.props.people).toHaveLength(4);
    expect([...row.props.counts.entries()].sort()).toEqual([['lina', 1], ['me', 2], ['mum', 1], ['sami', 1]]);
  });

  it('sits between the date bar and the page', async () => {
    setCalendar({ entries: today4() });
    const tree = await mount();
    expect(barFacesPage(tree)).toEqual(['bar', 'faces', 'page']);
  });

  it('a member without an account never appears as a face', async () => {
    setCalendar({ entries: [...today4(), memory('orphan', null, TODAY, { author: { id: null, name: 'Grandpa' } })] });
    const tree = await mount();

    expect([...faceIds(tree)].sort()).toEqual(['lina', 'me', 'mum', 'sami']);
    expect(facesRow(tree).props.people.every((p) => p.id)).toBe(true);
    expect(shows(tree, 'Grandpa')).toBe(false);
  });

  it('draws a face for a memory whose author has no name, without failing', async () => {
    setCalendar({ entries: [memory('anon', 'ghost', TODAY, { author: null })] });
    const tree = await mount();

    expect(faceIds(tree)).toEqual(['ghost']);
    expect(cardIds(tree)).toEqual(['anon']);
  });

  it('23 in November: the busiest five and "+18" (US4.2)', async () => {
    setNovember();
    const tree = await mount();

    expect(faceIds(tree)).toEqual(['mum', 'omar', 'lina', 'tarek', 'yara']);
    expect(shows(tree, '+18')).toBe(true);
    expect(countOf(tree, 'mum')).toBe('6');
  });

  it('"+18" opens all 23 in place with names; the date bar does not move; "⌃ Less" closes (US4.3, FR-018)', async () => {
    setNovember();
    const tree = await mount();
    const barBefore = tree.root.findByType(JournalDateBar);

    await tap(tree, 'faces-row-more');
    expect(faceIds(tree)).toHaveLength(23);
    expect(shows(tree, 'Rana')).toBe(true);
    expect(shows(tree, 'Karim')).toBe(true);
    expect(tree.root.findByType(JournalDateBar)).toBe(barBefore);
    expect(barFacesPage(tree)).toEqual(['bar', 'faces', 'page']);

    await tap(tree, 'faces-row-less');
    expect(faceIds(tree)).toHaveLength(5);
  });

  it('choosing Rana and Karim shows only their memories at once, every event stays, other days go (US4.4, FR-017)', async () => {
    novemberEvents();
    setNovember();
    const tree = await mount();
    const callsBefore = usePeopleCalendar.mock.calls.length;

    await tap(tree, 'faces-row-more');
    await tapFace(tree, 'rana');
    await tapFace(tree, 'karim');

    expect(pageRows(tree)).toEqual([
      'h:2026-11-12', 'event-dinner',
      'h:2026-11-21', 'rana-0',
      'h:2026-11-25', 'event-club',
      'h:2026-11-28', 'karim-0',
    ]);
    expect([...cardIds(tree)].sort()).toEqual(['karim-0', 'rana-0']);
    expect(byTestId(tree, 'home-event-line').length).toBeGreaterThanOrEqual(2);
    expect(tree.root.findAllByType(CalendarListHeading).map((h) => h.props.label).join('|')).not.toMatch(/\b5\b/);
    // "Showing Rana and Karim · Show everyone", in homeScreenWording's own words.
    expect(homeShowingText(['Rana', 'Karim'])).toBe('Showing Rana and Karim');
    expect(shows(tree, homeShowingText(['Rana', 'Karim']))).toBe(true);
    expect(pressable(tree, HOME_SHOW_EVERYONE_TEXT).props.testID).toBe('faces-row-show-everyone');
    // The hook is never told: narrowing is on screen (R7).
    expect(usePeopleCalendar.mock.calls.length).toBeGreaterThan(callsBefore);
    usePeopleCalendar.mock.calls.forEach(([options]) => expect(options.chosen).toEqual([]));
  });

  it('the closed row shows the chosen people first, every face still there with its count', async () => {
    setNovember();
    const tree = await mount();

    await tap(tree, 'faces-row-more');
    await tapFace(tree, 'rana');
    await tapFace(tree, 'karim');
    expect(faceIds(tree)).toHaveLength(23);
    await tap(tree, 'faces-row-less');

    expect([...faceIds(tree).slice(0, 2)].sort()).toEqual(['karim', 'rana']);
    expect(faceIds(tree).slice(2)).toEqual(['mum', 'omar', 'lina']);
    expect(countOf(tree, 'rana')).toBe('1');
    expect(shows(tree, '+18')).toBe(true);
  });

  it("narrows a day page too: only the chosen person's memories, the event stays", async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    setCalendar({ entries: today4() });
    const tree = await mount();

    await tapFace(tree, 'mum');
    expect(cardIds(tree)).toEqual(['t-mum']);
    expect(byTestId(tree, 'home-event-line').length).toBeGreaterThan(0);
    expect(shows(tree, 'Showing Mum')).toBe(true);
    expect(faceIds(tree)).toHaveLength(4);
  });

  it('"Show everyone" brings every memory back (US4.5)', async () => {
    setNovember();
    const tree = await mount();
    await tap(tree, 'faces-row-more');
    await tapFace(tree, 'rana');
    expect(cardIds(tree)).toEqual(['rana-0']);

    await tap(tree, 'faces-row-show-everyone');
    expect(pageMemories(tree)).toHaveLength(38);
    expect(has(tree, 'faces-row-show-everyone')).toBe(false);
  });

  it('moving to another month clears the choice and closes the row (US4.6, FR-019)', async () => {
    setNovember();
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    await tap(tree, 'faces-row-more');
    await tapFace(tree, 'rana');
    expect(cardIds(tree)).toEqual(['rana-0']);

    // ◄ : the hook moves to October, which holds the same people.
    setCalendar({
      picked: { kind: 'month', year: 2026, month: 10 }, periodKind: 'month', label: 'October 2026',
      entries: [], pageEntries: november('10'),
    });
    await rerender(tree, navigation);

    expect(pageMemories(tree)).toHaveLength(38);
    expect(has(tree, 'faces-row-show-everyone')).toBe(false);
    expect(faceIds(tree)).toHaveLength(5);
  });

  it('moving to another day clears the choice (US4.6)', async () => {
    setCalendar({ entries: today4() });
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    await tapFace(tree, 'mum');
    expect(cardIds(tree)).toEqual(['t-mum']);

    setCalendar({ selectedDay: '2026-12-01', entries: today4().map((m) => ({ ...m, date: '2026-12-01' })) });
    await rerender(tree, navigation);

    expect(cardIds(tree)).toHaveLength(5);
    expect(has(tree, 'faces-row-show-everyone')).toBe(false);
  });

  it('moving to another year clears the choice (US4.6)', async () => {
    const page = november();
    const openMonths = new Set(['2026-11']);
    setCalendar({ picked: { kind: 'year', year: 2026 }, periodKind: 'year', label: '2026', entries: [], pageEntries: page, openMonths });
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    await tapFace(tree, 'mum');
    expect(cardIds(tree)).toHaveLength(6);

    setCalendar({
      picked: { kind: 'year', year: 2025 }, periodKind: 'year', label: '2025', entries: [],
      pageEntries: page.map((m) => ({ ...m, date: m.date.replace('2026', '2025') })), openMonths: new Set(['2025-11']),
    });
    await rerender(tree, navigation);
    expect(has(tree, 'faces-row-show-everyone')).toBe(false);
  });

  it('opening and closing a month on a year page keeps the choice', async () => {
    const page = november();
    const picked = { kind: 'year', year: 2026 };
    setCalendar({ picked, periodKind: 'year', label: '2026', entries: [], pageEntries: page, openMonths: new Set(['2026-11']) });
    const navigation = { navigate: jest.fn() };
    const tree = await mount(navigation);
    await tapFace(tree, 'mum');
    expect(cardIds(tree)).toHaveLength(6);

    setCalendar({ picked, periodKind: 'year', label: '2026', entries: [], pageEntries: page, openMonths: new Set() });
    await rerender(tree, navigation);
    expect(has(tree, 'faces-row-show-everyone')).toBe(true);
  });

  it('a chip change clears the choice and closes the row', async () => {
    setNovember();
    const tree = await mount();
    await tap(tree, 'faces-row-more');
    await tapFace(tree, 'rana');
    expect(cardIds(tree)).toEqual(['rana-0']);

    await tap(tree, 'home-chip-family');
    expect(pageMemories(tree)).toHaveLength(38);
    expect(has(tree, 'faces-row-show-everyone')).toBe(false);
    expect(faceIds(tree)).toHaveLength(5);
  });

  it('no faces while the page loads or after it failed', async () => {
    setCalendar({ entries: today4(), count: null, pageStatus: 'loading' });
    let tree = await mount();
    expect(noFaces(tree)).toBe(true);

    setCalendar({ entries: today4(), loading: true, count: null, pageStatus: 'loading' });
    tree = await mount();
    expect(noFaces(tree)).toBe(true);

    setCalendar({ entries: today4(), count: null, pageStatus: 'failed', pageError: new Error('503') });
    tree = await mount();
    expect(noFaces(tree)).toBe(true);

    setCalendar({ entries: today4(), openFailed: true });
    tree = await mount();
    expect(noFaces(tree)).toBe(true);
  });

  it('no faces on a today holding only an event', async () => {
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? [event()] : []));
    setCalendar({ entries: [] });
    const tree = await mount();
    expect(byTestId(tree, 'home-event-line').length).toBeGreaterThan(0);
    expect(noFaces(tree)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 028 T024 -- ★ Favorites, and what each chip covers (US5; FR-005, FR-011a, FR-022)
// ---------------------------------------------------------------------------

/**
 * Over the mocked calendar: who each chip hands the calendar, ★ Favorites' empty line and its
 * failure. The connections overlap on purpose -- `aunt` is both family and a friend -- so
 * "Friends = friends not also family" and the de-duplication are the screen's real answer.
 */
describe('T024: the chips and ★ Favorites (mocked calendar)', () => {
  const HomeServiceMock = require('../../services/HomeService');
  const OVERLAP = { self: 'me', family: ['mum', 'aunt'], friends: ['lina', 'aunt', 'omar'] };

  /** The people the calendar was last handed, by id. */
  const lastPeople = () => {
    const [options] = usePeopleCalendar.mock.calls[usePeopleCalendar.mock.calls.length - 1];
    return options.people.map((p) => p.id);
  };
  const choose = async (tree, chip) => press(byTestId(tree, `home-chip-${chip}`)[0]);

  it("All, Family and Friends cover exactly research R4's people (US5.5, FR-005)", async () => {
    getConnections.mockResolvedValue(OVERLAP);
    const tree = await mount();

    expect(lastPeople()).toEqual(['me', 'mum', 'aunt', 'lina', 'omar']);
    await choose(tree, 'family');
    expect(lastPeople()).toEqual(['mum', 'aunt']);
    await choose(tree, 'friends');
    expect(lastPeople()).toEqual(['lina', 'omar']);
    await choose(tree, 'all');
    expect(lastPeople()).toEqual(['me', 'mum', 'aunt', 'lina', 'omar']);
  });

  it('★ Favorites covers only the starred people still connected (FR-005)', async () => {
    getConnections.mockResolvedValue(OVERLAP);
    getFavourites.mockResolvedValue(['omar', 'gone', 'mum']);
    const tree = await mount();

    await choose(tree, 'favorites');
    expect(lastPeople()).toEqual(['mum', 'omar']);
  });

  it('with nobody starred, ★ Favorites says so as the web does, and draws no book (US5.4)', async () => {
    getFavourites.mockResolvedValue([]);
    setCalendar({ entries: [memory('m1', 'me')] });
    const tree = await mount();

    await choose(tree, 'favorites');
    expect(homeEmptyLineFor('favorites')).toBe('Star people on Family or Friends to see their memories here.');
    expect(shows(tree, 'Star people on Family or Friends to see their memories here.')).toBe(true);
    expect(cardIds(tree)).toEqual([]);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(0);
  });

  it('favourites that cannot be read: the message and Try again on ★ only; Try again recovers (FR-022)', async () => {
    getFavourites.mockRejectedValue(new Error('500'));
    setCalendar({ entries: [memory('m1', 'me'), memory('m2', 'mum')] });
    const tree = await mount();

    await choose(tree, 'favorites');
    expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(true);
    expect(shows(tree, homeEmptyLineFor('favorites'))).toBe(false);
    expect(cardIds(tree)).toEqual([]);

    // The other chips still work.
    for (const chip of ['all', 'family', 'friends']) {
      // eslint-disable-next-line no-await-in-loop
      await choose(tree, chip);
      expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(false);
      expect(cardIds(tree)).toEqual(['m1', 'm2']);
    }

    await choose(tree, 'favorites');
    expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(true);
    getFavourites.mockResolvedValue(['mum']);
    await press(pressable(tree, HOME_RETRY_BUTTON_TEXT));
    expect(shows(tree, HOME_CONNECTIONS_ERROR_TEXT)).toBe(false);
    expect(lastPeople()).toEqual(['mum']);
    expect(tree.root.findAllByType(JournalDateBar)).toHaveLength(1);
  });

  /**
   * The favourites through the **real** `HomeService` cache, over a mocked `authFetch`: the
   * Family screen's star is `useFavourites().toggle` -> `setFavourite(id, true)`, called here
   * directly, with the server answering 204.
   */
  describe('starring on Family, then back to Home', () => {
    const actual = jest.requireActual('../../services/HomeService');
    const SocialService = require('../../services/SocialService');
    let authFetchSpy;

    beforeEach(() => {
      actual.clearHomeCaches();
      authFetchSpy = jest.spyOn(SocialService, 'authFetch').mockImplementation(async (path) => {
        if (path === '/favourites') return { favouriteUserIds: [] };
        return undefined; // 204
      });
      HomeServiceMock.getFavourites.mockImplementation(actual.getFavourites);
      HomeServiceMock.subscribeFavourites.mockImplementation(actual.subscribeFavourites);
    });

    afterEach(() => {
      authFetchSpy.mockRestore();
      actual.clearHomeCaches();
      HomeServiceMock.subscribeFavourites.mockImplementation(() => () => {});
    });

    const backToHome = async () => {
      await act(async () => {
        __refocus();
      });
      await settle();
    };

    it('left on ★ Favorites with nobody starred: Mum starred on Family shows on return (US5)', async () => {
      setCalendar({ entries: [memory('m-mum', 'mum')] });
      const tree = await mount();
      await choose(tree, 'favorites');
      expect(shows(tree, homeEmptyLineFor('favorites'))).toBe(true);

      // To Family, star Mum, back to Home.
      await act(async () => {
        await actual.setFavourite('mum', true, 'token-1');
      });
      await backToHome();

      expect(authFetchSpy).toHaveBeenCalledWith('/favourites/mum', 'token-1', { method: 'PUT' });
      expect(shows(tree, homeEmptyLineFor('favorites'))).toBe(false);
      expect(lastPeople()).toEqual(['mum']);
      expect(cardIds(tree)).toEqual(['m-mum']);
    });

    it('starred on Family before ★ Favorites was ever chosen: choosing it shows Mum', async () => {
      setCalendar({ entries: [memory('m-mum', 'mum')] });
      const tree = await mount();

      await act(async () => {
        await actual.getFavourites('token-1'); // the Family screen read the list
        await actual.setFavourite('mum', true, 'token-1');
      });
      await backToHome();

      await choose(tree, 'favorites');
      expect(lastPeople()).toEqual(['mum']);
      expect(cardIds(tree)).toEqual(['m-mum']);
    });
  });
});

/**
 * A chip change over the **real** calendar (FR-011a, US5.6), clock on Wednesday 2 December 2026:
 *
 * - Monday 30 November: Lina's memory only (a friend).
 * - Friday 27 November: Mum's "Family lunch" -- an event, no memory.
 * - Friday 20 November: Mum's memory.
 *
 * So from Monday, Family's nearest earlier day with something is the 27th, which only its event
 * makes so: landing there proves the events' days take part in the move.
 */
describe('T024: a chip change keeps or moves the page (the real calendar, FR-011a)', () => {
  const { getCalendar, getDay } = require('../../services/JournalCalendarService');
  const realHook = jest.requireActual('../../hooks/usePeopleCalendar').usePeopleCalendar;

  const FAKE_DATE_ONLY = {
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame',
      'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate',
      'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout',
    ],
  };

  const MONDAY = '2026-11-30';
  const LUNCH_DAY = '2026-11-27';
  const MUM_DAY = '2026-11-20';
  const LUNCH = event({
    id: 'lunch', title: 'Family lunch', date: `${LUNCH_DAY}T13:00:00`, host: { id: 'mum' },
  });

  let byDay;
  let invites;
  const authoredBy = (ids, list) => list.filter((m) => ids.includes(m.userId));
  const dateShown = (tree) => tree.root.findByType(JournalDateBar).props.date;
  const tap = async (tree, which) => {
    await act(async () => {
      tree.root.findByType(JournalDateBar).props[which]();
    });
    await settle();
  };
  const choose = async (tree, chip) => press(byTestId(tree, `home-chip-${chip}`)[0]);

  beforeEach(() => {
    jest.useFakeTimers(FAKE_DATE_ONLY);
    jest.setSystemTime(new Date(2026, 11, 2, 12, 0));
    byDay = {
      [MONDAY]: [memory('lina-mon', 'lina', MONDAY)],
      [MUM_DAY]: [memory('mum-20', 'mum', MUM_DAY)],
    };
    invites = [LUNCH];
    usePeopleCalendar.mockImplementation(realHook);
    getCalendar.mockImplementation(async (token, ids) => ({
      authorIds: ids,
      days: Object.entries(byDay)
        .map(([date, list]) => [date, authoredBy(ids, list)])
        .filter(([, list]) => list.length > 0)
        .map(([date, list]) => ({ date, precision: 'day', count: list.length })),
    }));
    getDay.mockImplementation(async (token, ids, day) => authoredBy(ids, byDay[day] ?? []));
    EventsApi.getEvents.mockImplementation(async (tab) => (tab === 'invites' ? invites : []));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("on a Monday with friends' memories only, Family moves to the nearest earlier day with a family memory or event (US5.6)", async () => {
    const tree = await mount();
    await tap(tree, 'onPrevious');
    expect(dateShown(tree)).toBe(MONDAY);
    expect(cardIds(tree)).toEqual(['lina-mon']);

    await choose(tree, 'family');
    expect(dateShown(tree)).toBe(LUNCH_DAY);
    expect(shows(tree, 'Family lunch')).toBe(true);
    expect(cardIds(tree)).toEqual([]);
  });

  it('with nothing earlier for Family, it moves to the nearest later day with something (FR-011a)', async () => {
    invites = [event({ id: 'later', title: 'Mum visits', date: '2026-12-04T10:00:00', host: { id: 'mum' } })];
    delete byDay[MUM_DAY];
    const tree = await mount();
    await tap(tree, 'onPrevious');
    expect(dateShown(tree)).toBe(MONDAY);

    await choose(tree, 'family');
    expect(dateShown(tree)).toBe('2026-12-04');
    expect(shows(tree, 'Mum visits')).toBe(true);
  });

  it('keeps the day when the new chip has something there (FR-011a)', async () => {
    byDay[MONDAY].push(memory('mum-mon', 'mum', MONDAY));
    const tree = await mount();
    await tap(tree, 'onPrevious');
    expect(dateShown(tree)).toBe(MONDAY);

    await choose(tree, 'family');
    expect(dateShown(tree)).toBe(MONDAY);
    expect(cardIds(tree)).toEqual(['mum-mon']);
  });

  it('on today, choosing Family stays on today (US5.6)', async () => {
    byDay[TODAY] = [memory('lina-today', 'lina', TODAY)];
    const tree = await mount();
    expect(dateShown(tree)).toBe(TODAY);
    expect(cardIds(tree)).toEqual(['lina-today']);

    await choose(tree, 'family');
    expect(dateShown(tree)).toBe(TODAY);
    expect(cardIds(tree)).toEqual([]);
    expect(shows(tree, HOME_TODAY_EMPTY_TEXT)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 039 final review item 2 (SC-006): the Suggestions count follows an answer made on Home
// ---------------------------------------------------------------------------

describe('the Suggestions count (039 SC-006)', () => {
  const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u-lina', name: 'Lina Haddad', avatarUrl: null }, theirWord: 'Parent', preFilledWord: 'Child' };
  const RAMI = { id: 'r2', type: 'request', kind: 'friend', from: { userId: 'u-rami', name: 'Rami Saleh', avatarUrl: null } };
  const json = (body, status = 200) => ({ ok: status < 300, status, json: async () => body });
  let waiting;
  const savedFetch = global.fetch;

  beforeEach(() => {
    waiting = [LINA, RAMI];
    global.fetch = jest.fn(async (url, init = {}) => {
      if (String(url).endsWith('/requests/summary')) {
        return json({ waitingCount: waiting.length, newest: waiting.slice(0, 2), confirmedNotes: [] });
      }
      if (init.method === 'POST' && /\/respond$/.test(String(url))) {
        waiting = waiting.filter((w) => !String(url).includes(`/${w.id}/`));
        return json({ status: 'connected' });
      }
      if (init.method === 'POST' && /\/blocks\//.test(String(url))) {
        waiting = waiting.filter((w) => !String(url).endsWith(`/${w.from.userId}`));
        return json(null, 204);
      }
      return json({}, 404);
    });
  });
  afterEach(() => { global.fetch = savedFetch; });

  // 068 T038: the waiting count moved off the chip's inline label and onto a NotificationBadge
  // (`chip` used to read "Suggestions 2" off the one Text node; now it reads the badge's count).
  const chip = (tree) => {
    const badges = byTestId(tree, 'home-view-suggestions')[0].findAllByType(NotificationBadge);
    return badges.length ? badges[0].props.count : undefined;
  };

  it('drops by one when a request is answered in Waiting for you on Home', async () => {
    const tree = await mount({ navigate: jest.fn(), addListener: jest.fn(() => () => {}) });
    expect(chip(tree)).toBe(2);
    await press(byTestId(tree, 'home-view-suggestions')[0]);
    await press(byTestId(tree, 'request-confirm-r1')[0]);
    expect(chip(tree)).toBe(1);
  });

  it('drops when the sender is blocked from the card', async () => {
    const tree = await mount({ navigate: jest.fn(), addListener: jest.fn(() => () => {}) });
    await press(byTestId(tree, 'home-view-suggestions')[0]);
    await press(byTestId(tree, 'request-more-r2')[0]);
    await press(byTestId(tree, 'block-sheet-block')[0]);
    await press(byTestId(tree, 'block-sheet-confirm')[0]);
    expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/blocks\/u-rami$/), expect.objectContaining({ method: 'POST' }));
    expect(chip(tree)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// 046 T014: the card for imported memories that still need words (FR-005)
// ---------------------------------------------------------------------------

describe('T014: the imported-memories card', () => {
  const storyBacklog = (o = {}) => ({
    count: 6, skippedCount: 0, latestImportId: 'imp-1', places: [], skipped: [],
    next: { entryId: 'e1', journalId: 'j1', placeName: 'Toronto', date: '2019-06-14', datePrecision: 'day', photoCount: 3 },
    ...o,
  });

  it('sits under the filter chips, with the count, the next memory and the four actions', async () => {
    getStoryBacklog.mockResolvedValue(storyBacklog());
    const tree = await mount();

    const order = [];
    tree.root.findAll((node) => {
      const id = node.props?.testID;
      const part = id === 'home-chip-all' ? 'chips' : id === 'home-story-card' ? 'storyCard' : null;
      if (part && typeof node.type !== 'string' && order[order.length - 1] !== part) order.push(part);
      return false;
    });
    expect(order).toEqual(['chips', 'storyCard']);
    expect(shows(tree, '6 memories have no story yet')).toBe(true);
    expect(shows(tree, /Toronto/)).toBe(true);
    for (const label of ['Write it', 'See all', 'Later', 'Don’t show again']) {
      expect(shows(tree, label)).toBe(true);
    }
  });

  it('See all opens the list', async () => {
    getStoryBacklog.mockResolvedValue(storyBacklog());
    const navigate = jest.fn();
    const tree = await mount({ navigate });
    await press(pressable(tree, 'See all'));
    expect(navigate).toHaveBeenCalledWith('StoryBacklog');
  });

  it('draws no card when nothing is left, and none (and no error) when the load fails', async () => {
    const none = await mount();
    expect(byTestId(none, 'home-story-card')).toHaveLength(0);

    getStoryBacklog.mockRejectedValue(new Error('offline'));
    const failed = await mount();
    expect(byTestId(failed, 'home-story-card')).toHaveLength(0);
    expect(shows(failed, /Couldn.t load/)).toBe(false);
  });

  it('re-reads when Home is focused again, so the count is the current one (FR-002)', async () => {
    getStoryBacklog.mockResolvedValue(storyBacklog());
    const tree = await mount();
    expect(shows(tree, '6 memories have no story yet')).toBe(true);

    getStoryBacklog.mockResolvedValue(storyBacklog({ count: 5 }));
    await act(async () => { __refocus(); });
    await settle();
    expect(shows(tree, '5 memories have no story yet')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 067 whole-branch review, round 2 -- the pencil's `onEdit` actually opens the right memory
// ---------------------------------------------------------------------------

/**
 * `useOpenMemoryEdit` (the hook `onEdit` is wired to below `renderMemory` in `HomeScreen.js`) is
 * unit-tested on its own in `useOpenMemoryEdit.test.js`; this is the one seam that file cannot
 * reach -- that this screen actually hands the hook a real `(entry) => ...` and that tapping the
 * card's own pencil (simulated here by invoking the probe's `onEdit` prop directly, exactly as
 * `JournalEntryCard`'s real pencil does with `onPress={() => onEdit?.(entry)}`) drives it all
 * the way to `navigation.navigate`.
 *
 * The entry below is deliberately **not** built with the `memory()` helper above, whose
 * `serverId: 's-${localId}'` never collides with its own `localId` -- that shape could never
 * reproduce the bug this round of fixes closes. Every entry Home actually renders comes through
 * `JournalCalendarService.getDay`/`getPeriod` -> `SocialService.adaptEntry`, which sets
 * `localId: entry.id, serverId: entry.id`: the *same* server id in both fields, never a real
 * local-DB id. `ownMemoryFromServer` below is that shape, named for what it is.
 */
/**
 * The probe (`CardProbe`, registered above) only stamps its rendered `View` with
 * `testID={card-${localId}}` -- it does not forward that `testID` to the composite itself, so
 * `findByProps({ testID })` matches the inner host `View` (whose own props are just that one
 * `testID`), not the composite carrying the rest of what `HomeScreen` passed in. `cardIds`
 * above sidesteps this by going through `findAllByType(CardProbe)`; this does the same, then
 * narrows by the entry it was handed.
 */
const cardFor = (tree, localId) => tree.root
  .findAllByType(CardProbe)
  .find((c) => c.props.entry.localId === localId);

describe("067 round 2: the pencil's onEdit resolves the real local row before opening Capture", () => {
  const ownMemoryFromServer = (overrides = {}) => ({
    localId: 'server-77',
    serverId: 'server-77',
    userId: 'me',
    date: TODAY,
    datePrecision: 'day',
    createdAt: 100,
    contentBlocks: [],
    author: { id: 'me', name: 'me', avatarUrl: null },
    ...overrides,
  });

  beforeEach(() => {
    DatabaseService.getEntryByLocalId.mockReset().mockResolvedValue(null);
    DatabaseService.getEntryByServerId.mockReset().mockResolvedValue(null);
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    Alert.alert.mockRestore();
  });

  it('opens Capture with the real local id, not the server id Home’s own entries carry', async () => {
    // The phone has synced this memory down already, under a device-generated local id that has
    // nothing to do with the server's.
    DatabaseService.getEntryByServerId.mockImplementation(async (serverId) => (
      serverId === 'server-77'
        ? { localId: 'real-local-99', serverId: 'server-77', userId: 'me' }
        : null
    ));

    const entry = ownMemoryFromServer();
    setCalendar({ entries: [entry] });
    const navigate = jest.fn();
    const tree = await mount({ navigate });
    const card = cardFor(tree, 'server-77');

    await act(async () => {
      await card.props.onEdit(entry);
    });

    expect(DatabaseService.getEntryByLocalId).toHaveBeenCalledWith('server-77');
    expect(DatabaseService.getEntryByServerId).toHaveBeenCalledWith('server-77');
    expect(navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'real-local-99' });
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('withholds editing, rather than opening Capture to a dead end, when the phone has no local copy of this memory', async () => {
    // Neither lookup finds a row -- this device has never synced this memory down at all.
    const entry = ownMemoryFromServer();
    setCalendar({ entries: [entry] });
    const navigate = jest.fn();
    const tree = await mount({ navigate });
    const card = cardFor(tree, 'server-77');

    await act(async () => {
      await card.props.onEdit(entry);
    });

    expect(navigate).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Could not open that edit',
      expect.stringMatching(/hasn.t finished syncing/),
    );
  });
});
