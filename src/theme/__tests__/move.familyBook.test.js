/**
 * 059 T016 (part 3): a person's journal and the family book follow the look.
 *
 * PersonJournalScreen and FamilySummaryScreen are drawn inside `<LookProvider initialLook="white">`
 * and `"dark"`, with the journal's calendar service answering a few memories. The memory card
 * itself (`journal/JournalEntryCard`, moved in T014) is stood in by a probe that draws nothing.
 * On Dark the whole tree is scanned (`../testing/lookKit`): nothing below 3:1 against what is
 * behind it, no White-only surface left, no fill lost against its panel. On White the same nodes
 * still resolve to White palette values.
 */
jest.setTimeout(30000);

jest.mock('expo-video', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { VideoView: (props) => R.createElement(View, props, props.children), useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })) };
});
jest.mock('react-native-maps', () => {
  const R = require('react');
  const { View } = require('react-native');
  const Stub = (props) => R.createElement(View, props, props.children);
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
  const R = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('../../components/journal/JournalEntryCard', () => {
  const R = require('react');
  const { View } = require('react-native');
  const Card = (props) => R.createElement(View, { testID: `card-${props.entry.localId}` });
  return { __esModule: true, JournalEntryCard: Card, default: Card, isOwnMemory: () => false };
});
jest.mock('../../services/JournalCalendarService', () => ({ getCalendar: jest.fn(), getPeriod: jest.fn(), getDay: jest.fn() }));
jest.mock('../../services/SocialService', () => ({
  getJournalBook: jest.fn(),
  getUserEntries: jest.fn(async () => []),
  adaptEntry: (entry) => entry,
  authFetch: jest.fn(),
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-huda' }, accessToken: 'token-1' }) }));

import React from 'react';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import { getCalendar, getPeriod, getDay } from '../../services/JournalCalendarService';
import { getJournalBook } from '../../services/SocialService';

import PersonJournalScreen from '../../screens/PersonJournalScreen';
import FamilySummaryScreen from '../../screens/FamilySummaryScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const HOUSEHOLD = [
  { memberId: 'm-huda', userId: 'u-huda', relation: 'self', name: 'Huda', avatarUrl: null, hasAccount: true },
  { memberId: 'm-karim', userId: 'u-karim', relation: 'spouse', name: 'Karim', avatarUrl: null, hasAccount: true },
];
const memory = (localId, date, createdAt, userId) => ({
  localId, serverId: `s-${localId}`, userId, date, datePrecision: 'day', createdAt, contentBlocks: [],
  author: { id: userId, name: null, avatarUrl: null },
});
const MEMORIES = [
  memory('a', '2026-03-05', 800, 'u-karim'),
  memory('b', '2026-03-10', 900, 'u-karim'),
  memory('c', '2026-03-10', 950, 'u-huda'),
];
const dayOf = (m) => m.date.slice(0, 10);

function serve() {
  const mine = (ids) => MEMORIES.filter((m) => ids.includes(m.userId));
  getCalendar.mockImplementation(async (token, ids) => ({
    authorIds: ids,
    days: mine(ids).map((m) => ({ date: dayOf(m), precision: 'day', count: 1 })),
  }));
  getPeriod.mockImplementation(async (token, { authorIds, from, to }) => mine(authorIds).filter((m) => dayOf(m) >= from && dayOf(m) <= to));
  getDay.mockImplementation(async (token, ids, day) => mine(ids).filter((m) => dayOf(m) === day));
  getJournalBook.mockImplementation(async () => ({
    household: HOUSEHOLD,
    days: [{ date: '2026-03-10', entries: MEMORIES.filter((m) => dayOf(m) === '2026-03-10').map((m) => ({ ...m, memberId: m.userId === 'u-huda' ? 'm-huda' : 'm-karim' })) }],
    oldestDate: '2026-03-10',
    hasMore: false,
  }));
}

const nav = { goBack: jest.fn(), navigate: jest.fn() };
const CASES = {
  'PersonJournalScreen (a person)': {
    el: () => <PersonJournalScreen navigation={nav} route={{ params: { person: { id: 'node-karim', name: 'Karim', avatar: null }, isGroup: false, userId: 'u-karim' } }} />,
    settle: 10,
  },
  'PersonJournalScreen (could not load)': {
    el: () => { getCalendar.mockRejectedValue(new Error('no network')); return <PersonJournalScreen navigation={nav} route={{ params: { person: { id: 'node-karim', name: 'Karim', avatar: null }, isGroup: false, userId: 'u-karim' } }} />; },
    settle: 10,
  },
  FamilySummaryScreen: {
    el: () => <FamilySummaryScreen navigation={nav} route={{ params: { memberId: 'node-head', title: "Huda's Family" } }} />,
    settle: 10,
  },
};

async function draw(name, look) {
  serve();
  const t = await renderLook(CASES[name].el(), look);
  for (let i = 0; i < (CASES[name].settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
  return t;
}

afterEach(async () => { await unmountAll(); jest.clearAllMocks(); });

describe.each(Object.keys(CASES))('%s', (name) => {
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'), 1.15, ['#000000'])).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found, ['#000000', 'rgba(0,0,0,0.4)'])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    expect(white.icons.length).toBe(dark.icons.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    // The journal's own date bar / calendar shade the brand blue at run time (#4361ee darker and lighter).
    values.add('#4361ee15'); values.add('#2543d0'); values.add('#7f9dff');
    // ... and the faces row / date bar's own neutral greys (see move.journalComponents.test.js).
    values.add('#6d7279'); values.add('#c7ccd3'); values.add('#ddd');
    const strays = [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .filter((c) => !values.has(norm(c)) && !/^hsl\(/.test(c));
    expect(strays).toEqual([]);
  });
});

describe('what the tests above cannot see', () => {
  it('draws something on every case', async () => {
    const quiet = [];
    for (const name of Object.keys(CASES)) {
      const found = scan(await draw(name, 'dark'), 'dark');
      if (found.texts.length + found.icons.length + found.backgrounds.length === 0) quiet.push(name);
      await unmountAll();
    }
    expect(quiet).toEqual([]);
  });

  it('the family book: paper page today, the Dark page on Dark', async () => {
    const white = scan(await draw('FamilySummaryScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#faf8f4');
    await unmountAll();
    const dark = scan(await draw('FamilySummaryScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.backgroundPaper));
    expect(dark).not.toContain('#faf8f4');
  });

  it("a person's journal: light page today, the Dark page on Dark", async () => {
    const white = scan(await draw('PersonJournalScreen (a person)', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f8f9fa');
    await unmountAll();
    const dark = scan(await draw('PersonJournalScreen (a person)', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.fillLightPage));
    expect(dark).not.toContain('#f8f9fa');
  });
});
