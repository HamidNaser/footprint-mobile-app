/**
 * 059 T012: Home follows the look. The main page is drawn on White and on Dark with a memory on it,
 * and again with its connections failing (the Try again card). Setup copied from
 * `src/screens/__tests__/HomeScreen.test.js`; the date bar belongs to the Journal group (T013+)
 * so it is a stub here and Dark is scanned for Home's own colours.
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
  const Icon = require('../testing/lookKit').IconStub;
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

import HomeScreen from '../../screens/HomeScreen';
import { JournalDateBar } from '../../components/journal/JournalDateBar';
import { getConnections, getFavourites, ConnectionsUnavailableError } from '../../services/HomeService';
import { EventsApi } from '../../api';
import { usePeopleCalendar } from '../../hooks/usePeopleCalendar';
import { getStoryBacklog } from '../../api/StoryBacklogApi';
import { getSuggestions } from '../../services/SuggestionsService';
import { getAnsweredMemoryQuestions, markMemoryQuestionSeen } from '../../services/MemoryQuestionsService';
import SuggestionsView from '../../components/suggestions/SuggestionsView';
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

jest.mock('../../components/journal/JournalDateBar', () => ({ __esModule: true, JournalDateBar: () => null }));
jest.mock('../../components/events/EventCard', () => ({ __esModule: true, default: () => null }));

const { LookProvider } = require('../LookProvider');
const { scan, unreadable, whiteLeft, norm, IconStub, faintPlaceholders } = require('../testing/lookKit');
const { palettes } = require('../palettes');

let drawn = [];
async function mountLook(look) {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={look}><HomeScreen navigation={{ navigate: jest.fn() }} /></LookProvider>,
    );
  });
  for (let i = 0; i < 6; i += 1) await act(async () => {});
  drawn.push(tree);
  return tree;
}

beforeEach(() => {
  refresh = jest.fn();
  reopen = jest.fn();
  setCalendar({ entries: [memory('m1', 'me')] });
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
afterEach(() => { drawn.forEach((t) => act(() => t.unmount())); drawn = []; });


describe.each([
  ['the page', () => {}],
  ['its failure card', () => { getConnections.mockRejectedValue(new ConnectionsUnavailableError('down')); }],
])('Home, %s', (_name, arrange) => {
  it('on Dark: readable, no White-only surface left', async () => {
    arrange();
    const found = scan(await mountLook('dark'), 'dark');
    expect(found.texts.length).toBeGreaterThan(0);
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
  });

  it('on White: only White palette colours, today\'s page tone', async () => {
    arrange();
    const found = scan(await mountLook('white'), 'white');
    const white = new Set(Object.values(palettes.white).map(norm));
    [...found.backgrounds, ...found.texts.map((t) => t.colour), ...found.icons.map((i) => i.colour)]
      // An avatar's colour is made from the person's name (FR-011), not from a palette.
      .filter((c) => c && !/^hsl/.test(c)).forEach((c) => expect([c, white.has(norm(c))]).toEqual([c, true]));
  });
});

it('Home\'s page and header: #f0f4ff on White, the Dark page on Dark', async () => {
  const w = await mountLook('white');
  const bg = (tree) => scan(tree, 'white').backgrounds;
  expect(bg(w)).toContain('#f0f4ff');
  const d = await mountLook('dark');
  expect(bg(d)).toContain(palettes.dark.backgroundBlue);
  expect(bg(d)).not.toContain('#f0f4ff');
});
