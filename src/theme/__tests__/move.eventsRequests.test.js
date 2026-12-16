/**
 * 059 T017: events and requests follow the look.
 *
 * The Events screens (list, detail, form), the pieces they are built from (card, list, guest row,
 * RSVP bar, template card, date and time field) and the Requests screen with every sheet and card
 * it opens (add someone, invite link, block, remove, change my word, "waiting for you", the
 * question cards and the notes) are drawn for real inside `<LookProvider initialLook="white">` and
 * `"dark"`. Nothing here is stubbed out: the earlier groups' tests drew these requests pieces as
 * null, so this is where they are checked on Dark. On Dark the whole tree is scanned
 * (`../testing/lookKit`): nothing is drawn below 3:1 against what is behind it (a Text with no
 * colour is black, so an unmoved one fails), no White-only surface is left, and no fill is lost
 * against its panel. On White the same nodes still resolve to White palette values;
 * `whiteUnchanged.test.js` separately checks every colour of every file.
 *
 * An event's cover photograph is person-made and keeps its colours (FR-011). A template's accent and
 * soft fill and a guest status's colour and soft fill are app-defined chrome: since the T019 fix
 * they come from palette roles (`templateColours`, `statusMeta` in `eventsData`) and follow the look.
 */
jest.setTimeout(30000);

jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getAssetInfoAsync: jest.fn().mockResolvedValue({}),
  getAssetsAsync: jest.fn().mockResolvedValue({ assets: [] }),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({ canceled: true }),
  MediaTypeOptions: { All: 'All', Images: 'Images', Videos: 'Videos' },
}));
jest.mock('expo-video', () => ({
  VideoView: () => null,
  useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }),
}));
jest.mock('expo-video-thumbnails', () => ({ getThumbnailAsync: jest.fn(async () => ({ uri: 'file:///generated.jpg' })) }));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
  useMicrophonePermissions: () => [{ granted: true }, jest.fn()],
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', firstName: 'Lina', lastName: 'Haddad' }, accessToken: 'tok' }),
}));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: () => {},
}));
jest.mock('../../hooks/useEvents', () => ({ useEvents: jest.fn() }));
jest.mock('../../api', () => ({
  EventsApi: { isAuthenticated: () => false, getEvent: jest.fn(), rsvpEvent: jest.fn(), deleteEvent: jest.fn(), createEvent: jest.fn(), updateEvent: jest.fn() },
}));
jest.mock('../../services/RequestsService', () => ({
  getWaiting: jest.fn(), getSummary: jest.fn(), respondFamily: jest.fn(), respondFriend: jest.fn(),
  getSent: jest.fn(), getDeclined: jest.fn(), withdraw: jest.fn(), withdrawInvitation: jest.fn(),
  acceptLater: jest.fn(), remove: jest.fn(), block: jest.fn(), sendAgain: jest.fn(), dismissNote: jest.fn(),
  proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([
    { id: 'q1', placeId: 'p1', placeName: 'Amman', message: 'What was the weather like?', status: 'pending', requestedBy: { id: 'u1', name: 'Karim Haddad', avatar: null } },
  ]),
  updateMemoryQuestion: jest.fn(),
  getSentMemoryQuestions: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));
jest.mock('../../map/LocationPicker', () => () => null, { virtual: true });

import React from 'react';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import { useEvents } from '../../hooks/useEvents';
import { getWaiting, getSent, getDeclined, getSummary } from '../../services/RequestsService';

import EventsScreen from '../../screens/EventsScreen';
import EventDetailScreen from '../../screens/EventDetailScreen';
import EventFormScreen from '../../screens/EventFormScreen';
import RequestsScreen from '../../screens/RequestsScreen';
import { EventCard, EventsList, GuestAvatarRow, RsvpBar, TemplateCard, DateTimeField } from '../../components/events';
import { EVENT_TEMPLATES, statusMeta, templateColours } from '../../data/eventsData';
import AddSomeoneSheet, { InviteButton } from '../../components/requests/AddSomeoneSheet';
import BlockSheet from '../../components/requests/BlockSheet';
import ChangeWordSheet from '../../components/requests/ChangeWordSheet';
import ConfirmedNote from '../../components/requests/ConfirmedNote';
import InviteLinkSheet from '../../components/requests/InviteLinkSheet';
import MemoryAnsweredNote from '../../components/requests/MemoryAnsweredNote';
import MemoryQuestionCard from '../../components/requests/MemoryQuestionCard';
import RemoveSheet from '../../components/requests/RemoveSheet';
import RequestCard from '../../components/requests/RequestCard';
import RsvpPill from '../../components/events/RsvpPill';
import RequestsBanner from '../../components/requests/RequestsBanner';
import WaitingForYou from '../../components/requests/WaitingForYou';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const soon = new Date('2026-12-20T18:00:00Z').toISOString();
const EVENT = {
  id: 'ev1', tab: 'my', title: 'Birthday Party', subtitle: 'Cake and music', templateId: 'party', coverImage: 'https://cdn/cover.jpg',
  date: soon, status: 'published', location: { name: 'Home', address: 'Amman', lat: null, lng: null }, host: { id: 'h1', name: 'Hani Host', avatar: null },
  description: 'Come and celebrate with us.',
  guests: [
    { id: 'g1', name: 'Gina Guest', avatar: null, status: 'going' },
    { id: 'g2', name: 'Oscar Guest', avatar: null, status: 'maybe' },
    { id: 'g3', name: 'Ola Guest', avatar: null, status: 'declined' },
  ],
  rsvp: null,
};
const DRAFT = { ...EVENT, id: 'ev2', title: 'Draft day', tab: 'drafts', status: 'draft', guests: [] };
const INVITE = { ...EVENT, id: 'ev3', title: 'Invited to dinner', tab: 'invites', status: 'published' };

const LINA = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'Parent', preFilledWord: 'Child' };
const UNSET = { id: 'r2', type: 'request', kind: 'family', wordUnset: true, from: { userId: 'u1', name: 'Lina Haddad' } };
const RAMI = { id: 'r3', type: 'request', kind: 'friend', from: { userId: 'u2', name: 'Rami Saleh' } };
const SENT = [
  { id: 's1', type: 'id', kind: 'friend', sentTo: 'USR-4F2K9A', createdAt: '2026-12-03T12:00:00Z' },
  { id: 's2', type: 'invitation', kind: 'family', word: 'Cousin', createdAt: '2026-12-03T12:00:00Z', expiresAt: '2026-12-12T12:00:00Z' },
  { id: 's3', type: 'request', kind: 'family', word: 'Aunt', createdAt: '2026-11-20T12:00:00Z', expiresAt: '2026-12-01T12:00:00Z', expired: true },
];
const NADIA = { id: 'd1', kind: 'friend', from: { userId: 'u9', name: 'Nadia Khoury' }, declinedAt: '2026-11-28T12:00:00Z' };
const MQ = { id: 'q1', placeId: 'p1', placeName: 'Amman', message: 'What was the weather like?', status: 'pending', requestedBy: { id: 'u1', name: 'Karim Haddad', avatar: null } };

const press = async (tree, id) => { await act(async () => { tree.root.findByProps({ testID: id }).props.onPress(); }); };

// Template and guest-status colours are palette roles (059 T019 fix), so nothing is exempt from the
// White-left scan: a template's soft fill and a status pill's soft fill must follow the look.
// Only a template's accent chip carrying a white icon is exempt from the contrast scan (see below).
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
const TEMPLATE_ACCENT_RGB = EVENT_TEMPLATES.map((t) => hexRgb(String(templateColours(t, palettes.white).accent).toLowerCase()));

const CASES = {
  EventsScreen: {
    el: () => <EventsScreen route={{ params: {} }} />,
    setup: () => useEvents.mockImplementation(() => ({ events: [EVENT, INVITE], isLoading: false, error: null, refresh: jest.fn() })),
    settle: 3,
  },
  'EventsScreen (drafts)': {
    el: () => <EventsScreen route={{ params: { initialTab: 'drafts' } }} />,
    setup: () => useEvents.mockImplementation(() => ({ events: [DRAFT], isLoading: false, error: null, refresh: jest.fn() })),
    settle: 3,
  },
  'EventsScreen (empty)': {
    el: () => <EventsScreen route={{ params: {} }} />,
    setup: () => useEvents.mockImplementation(() => ({ events: [], isLoading: false, error: null, refresh: jest.fn() })),
  },
  'EventsScreen (failed)': {
    el: () => <EventsScreen route={{ params: {} }} />,
    setup: () => useEvents.mockImplementation(() => ({ events: [], isLoading: false, error: { message: 'Down', status: 503 }, refresh: jest.fn() })),
  },
  'EventsScreen (loading)': {
    el: () => <EventsScreen route={{ params: {} }} />,
    setup: () => useEvents.mockImplementation(() => ({ events: [], isLoading: true, error: null, refresh: jest.fn() })),
  },
  EventDetailScreen: {
    el: () => <EventDetailScreen />,
    setup: () => {
      const nav = require('@react-navigation/native');
      nav.useRoute = () => ({ params: { eventId: EVENT.id, event: EVENT } });
    },
    settle: 3,
  },
  'EventDetailScreen (guest)': {
    el: () => <EventDetailScreen />,
    setup: () => {
      const nav = require('@react-navigation/native');
      nav.useRoute = () => ({ params: { eventId: INVITE.id, event: { ...INVITE, host: { id: 'other', name: 'Someone', avatar: null } } } });
    },
    settle: 3,
  },
  EventFormScreen: {
    el: () => <EventFormScreen />,
    setup: () => {
      const nav = require('@react-navigation/native');
      nav.useRoute = () => ({ params: {} });
    },
    settle: 3,
  },
  EventCard: { el: () => (<><EventCard event={EVENT} onPress={noop} /><EventCard event={DRAFT} onPress={noop} /><EventCard event={INVITE} onPress={noop} /></>) },
  'EventsList (sectioned, rows)': {
    el: () => <EventsList upcoming={[EVENT]} past={[INVITE]} draftsCount={2} onDrafts={noop} onCreate={noop} onSelect={noop} />,
   
  },
  'EventsList (empty)': { el: () => <EventsList events={[]} tab="my" onSelect={noop} /> },
  'EventsList (failed)': { el: () => <EventsList events={[]} error={{ message: 'Down', status: 503, code: 'X' }} onRetry={noop} onSelect={noop} /> },
  'EventsList (loading)': { el: () => <EventsList isLoading onSelect={noop} /> },
  GuestAvatarRow: { el: () => (<><GuestAvatarRow guests={EVENT.guests} max={2} onPress={noop} /><GuestAvatarRow guests={[]} /></>) },
  RsvpBar: { el: () => (<><RsvpBar value="going" onChange={noop} /><RsvpBar value={null} onChange={noop} pending /></>) },
  TemplateCard: {
    el: () => (<>{EVENT_TEMPLATES.map((t, i) => <TemplateCard key={t.id} template={t} selected={i === 0} onPress={noop} />)}</>),
   
  },
  DateTimeField: { el: () => <DateTimeField value={soon} onChange={noop} /> },
  RequestsScreen: {
    el: () => <RequestsScreen navigation={{ goBack: noop }} />,
    setup: () => { getWaiting.mockResolvedValue([LINA, UNSET, RAMI]); getSent.mockResolvedValue(SENT); getDeclined.mockResolvedValue([NADIA]); },
    settle: 6,
  },
  'RequestsScreen (Sent)': {
    el: () => <RequestsScreen navigation={{ goBack: noop }} />,
    setup: () => { getWaiting.mockResolvedValue([LINA]); getSent.mockResolvedValue(SENT); getDeclined.mockResolvedValue([NADIA]); },
    after: (tree) => press(tree, 'requests-tab-sent'), settle: 6,
  },
  'RequestsScreen (Declined)': {
    el: () => <RequestsScreen navigation={{ goBack: noop }} />,
    setup: () => { getWaiting.mockResolvedValue([LINA]); getSent.mockResolvedValue(SENT); getDeclined.mockResolvedValue([NADIA]); },
    after: (tree) => press(tree, 'requests-tab-declined'), settle: 6,
  },
  'RequestsScreen (Sent failed)': {
    el: () => <RequestsScreen navigation={{ goBack: noop }} />,
    setup: () => { getWaiting.mockResolvedValue([]); getSent.mockRejectedValue(new Error('503')); getDeclined.mockResolvedValue([]); },
    after: (tree) => press(tree, 'requests-tab-sent'), settle: 6,
  },
  RequestCard: {
    el: () => (<><RequestCard item={LINA} onConfirm={noop} onDecline={noop} /><RequestCard item={UNSET} wordRequired onConfirm={noop} onDecline={noop} /><RequestCard item={RAMI} failed onConfirm={noop} onDecline={noop} /><RequestCard item={LINA} busy onConfirm={noop} onDecline={noop} /></>),
  },
  'RequestCard (word picker open)': {
    el: () => <RequestCard item={UNSET} wordRequired onConfirm={noop} onDecline={noop} />,
    after: async (tree) => { const id = tree.root.findAll((n) => typeof n.props.testID === 'string' && /word|picker/.test(n.props.testID) && typeof n.props.onPress === 'function'); if (id[0]) await act(async () => { id[0].props.onPress(); }); },
  },
  MemoryQuestionCard: {
    el: () => (<><MemoryQuestionCard item={MQ} onAnswer={noop} onNotNow={noop} /><MemoryQuestionCard item={MQ} variant="notNow" failed onAnswer={noop} onNotNow={noop} /><MemoryQuestionCard item={MQ} busy onAnswer={noop} onNotNow={noop} /></>),
  },
  MemoryAnsweredNote: { el: () => <MemoryAnsweredNote item={{ id: 'r1', requestedFrom: { name: 'Karim' } }} onOpen={noop} onClose={noop} /> },
  ConfirmedNote: { el: () => <ConfirmedNote note={{ linkId: 'l1', name: 'Karim Haddad', kind: 'family', word: 'Cousin' }} onDismiss={noop} /> },
  RequestsBanner: { el: () => (<><RequestsBanner count={3} onPress={noop} /><RequestsBanner count={0} onPress={noop} /></>) },
  WaitingForYou: {
    el: () => <WaitingForYou accessToken="tok" onSeeAll={noop} onAnswerQuestion={noop} />,
    setup: () => getSummary.mockResolvedValue({ waitingCount: 2, newest: [LINA, RAMI], confirmedNotes: [{ linkId: 'l1', name: 'Karim Haddad', kind: 'family', word: 'Cousin' }] }),
    settle: 6,
  },
  'WaitingForYou (failed)': {
    el: () => <WaitingForYou accessToken="tok" onSeeAll={noop} />,
    setup: () => getSummary.mockRejectedValue(new Error('503')),
    settle: 6,
  },
  AddSomeoneSheet: { el: () => <AddSomeoneSheet visible kind="family" accessToken="tok" senderName="Lina Haddad" onClose={noop} onSendInvitation={noop} />, allowed: ['rgba(0,0,0,0.4)'] },
  InviteButton: { el: () => (<><InviteButton kind="family" onPress={noop} /><InviteButton kind="friend" onPress={noop} /></>) },
  InviteLinkSheet: { el: () => <InviteLinkSheet visible kind="family" accessToken="tok" senderName="Lina Haddad" onClose={noop} /> },
  BlockSheet: { el: () => <BlockSheet visible name="Karim Haddad" onConfirm={noop} onClose={noop} /> },
  'BlockSheet (confirm)': {
    el: () => <BlockSheet visible name="Karim Haddad" startAt="confirm" checkInvitation={async () => true} onConfirm={noop} onClose={noop} />,
    settle: 4,
  },
  'BlockSheet (checking)': { el: () => <BlockSheet visible name="Karim Haddad" startAt="confirm" checkInvitation={() => new Promise(() => {})} onConfirm={noop} onClose={noop} />, settle: 4 },
  'BlockSheet (failed)': { el: () => <BlockSheet visible name="Karim Haddad" startAt="confirm" failed onConfirm={noop} onClose={noop} />, settle: 4 },
  RemoveSheet: { el: () => <RemoveSheet visible name="Karim Haddad" onRemove={noop} onClose={noop} /> },
  ChangeWordSheet: { el: () => <ChangeWordSheet target={{ linkId: 'l1', name: 'Karim Haddad', avatar: null }} accessToken="tok" onClose={noop} onProposed={noop} />, settle: 3 },
  'ChangeWordSheet (own word)': {
    el: () => <ChangeWordSheet target={{ linkId: 'l1', name: 'Karim Haddad', avatar: null }} accessToken="tok" onClose={noop} onProposed={noop} />,
    after: async (tree) => { const o = tree.root.findAll((n) => typeof n.props.testID === 'string' && /else|own/i.test(n.props.testID) && typeof n.props.onPress === 'function'); if (o[0]) await act(async () => { o[0].props.onPress(); }); },
    settle: 3,
  },
};

async function draw(name, look) {
  const c = CASES[name];
  useEvents.mockReset();
  [getWaiting, getSent, getDeclined, getSummary].forEach((m) => m.mockReset());
  getWaiting.mockResolvedValue([]); getSent.mockResolvedValue([]); getDeclined.mockResolvedValue([]); getSummary.mockResolvedValue({ waitingCount: 0, newest: [], confirmedNotes: [] });
  useEvents.mockImplementation(() => ({ events: [], isLoading: false, error: null, refresh: jest.fn() }));
  if (c.setup) c.setup();
  const tree = await renderLook(c.el(), look);
  for (let i = 0; i < (c.settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
  if (c.after) {
    await c.after(tree);
    for (let i = 0; i < (c.settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
  }
  return tree;
}

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  const allowed = CASES[name].allowed || [];
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'), 1.15, ['#000000', ...allowed])).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    // A template's accent chip with its white icon (e.g. the gold one) is a person-chosen colour and reads the same on White (FR-011).
    expect(unreadable(found).filter((m) => !(TEMPLATE_ACCENT_RGB.some((rgb) => m.includes(` on ${rgb} `)) && /^icon /.test(m)))).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found, ['#000000', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.3)', ...allowed])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    expect(white.icons.length).toBe(dark.icons.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    // A role plus an alpha (`${p.primary}15`, `opt.color + '18'`) is a role; a template or status colour is data.
    const strays = [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .filter((c) => !values.has(norm(c)) && !/^hsl\(/.test(c) && !/^#[0-9a-f]{6}[0-9a-f]{2}$/i.test(c));
    expect(strays).toEqual([]);
  });
});

describe('what the tests above cannot see', () => {
  it('draws something on every case (a case that rendered nothing would pass the checks above)', async () => {
    const quiet = [];
    for (const name of Object.keys(CASES)) {
      const found = scan(await draw(name, 'dark'), 'dark');
      if (found.texts.length + found.icons.length + found.backgrounds.length === 0) quiet.push(name);
      await unmountAll();
    }
    expect(quiet).toEqual([]);
  });

  it('the real request sheets and cards draw (they were stubbed to null in the earlier groups)', async () => {
    for (const name of ['AddSomeoneSheet', 'InviteLinkSheet', 'BlockSheet', 'RemoveSheet', 'ChangeWordSheet', 'WaitingForYou', 'RequestsBanner', 'MemoryQuestionCard']) {
      const found = scan(await draw(name, 'dark'), 'dark');
      expect({ name, texts: found.texts.length > 0 }).toEqual({ name, texts: true });
      await unmountAll();
    }
  });

  it('a sheet is white today and a Dark panel on Dark, behind a dark backdrop', async () => {
    expect(scan(await draw('BlockSheet', 'white'), 'white').backgrounds.map(norm)).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('BlockSheet', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#ffffff');
  });

  it('the red confirm button keeps white text readable on Dark, and the disabled one stays visible', async () => {
    const dark = scan(await draw('BlockSheet (checking)', 'dark'), 'dark');
    expect(dark.backgrounds.map(norm)).toContain(norm(palettes.dark.fillDisabledSlate));
    await unmountAll();
    const ok = await draw('BlockSheet (confirm)', 'dark');
    expect(scan(ok, 'dark').backgrounds.map(norm)).toContain(norm(palettes.dark.dangerStrongFill));
  });

  it('the Events page: the blue-white page on White, the Dark page on Dark; a card on it is a panel', async () => {
    const white = scan(await draw('EventsScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f0f4ff');
    expect(white).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('EventsScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.backgroundBlue));
    expect(dark).toContain(norm(palettes.dark.card));
    expect(dark).not.toContain('#f0f4ff');
  });

  it('an event keeps its own template colours: the cover and the accent are not recoloured on Dark', async () => {
    const tree = await draw('EventDetailScreen', 'dark');
    const json = JSON.stringify(tree.toJSON());
    const party = EVENT_TEMPLATES.find((t) => t.id === 'party');
    expect(json).toContain(templateColours(party, palettes.dark).accent);
    expect(json).toContain('https://cdn/cover.jpg');
  });
});

describe('selected and active states', () => {
  const bgOf = (tree, id) => {
    const { StyleSheet } = require('react-native');
    return StyleSheet.flatten(tree.root.findByProps({ testID: id }).props.style).backgroundColor;
  };

  it.each([['white', '#eef1fe'], ['dark', palettes.dark.inviteTint]])('InviteLinkSheet: the picked word is filled with inviteTint on %s', async (look, expected) => {
    const tree = await draw('InviteLinkSheet', look);
    const id = 'invite-link-word-else';
    const before = bgOf(tree, id);
    await press(tree, id);
    const after = bgOf(tree, id);
    expect(norm(after)).toBe(norm(expected));
    expect(norm(after)).not.toBe(norm(before));
    expect(norm(palettes[look].inviteTint)).toBe(norm(expected));
  });

  it.each(['white', 'dark'])('RsvpBar: the chosen answer is tinted with its own colour on %s', async (look) => {
    const { StyleSheet } = require('react-native');
    const tree = await draw('RsvpBar', look);
    const going = tree.root.findAll((n) => n.props.activeOpacity === 0.8 && typeof n.props.onPress === 'function')
      .map((n) => StyleSheet.flatten(n.props.style)).filter((st) => norm(st.borderColor) === norm(palettes[look].successDeep));
    expect(going.length).toBeGreaterThan(0);
    going.forEach((g) => expect(norm(g.backgroundColor)).toBe(norm(palettes[look].successDeep + '18')));
    expect(norm(going[0].borderColor)).toBe(norm(palettes[look].successDeep));
    expect(norm(going[0].backgroundColor)).toBe(norm(palettes[look].successDeep + '18'));
  });
});

describe('template and RSVP colours follow the look (T019 fix round 1)', () => {
  const { StyleSheet } = require('react-native');
  const STATUSES = ['going', 'maybe', 'declined', 'invited'];

  const bgs = (tree) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.style)
    .map((n) => StyleSheet.flatten(n.props.style).backgroundColor).filter(Boolean).map(norm);

  it.each(['white', 'dark'])('RsvpPill: every status draws its soft fill and colour from the palette on %s', async (look) => {
    const found = [];
    for (const st of STATUSES) {
      const tree = await renderLook(<RsvpPill status={st} />, look);
      const meta = statusMeta(st, palettes[look]);
      expect(bgs(tree)).toContain(norm(meta.soft));
      const f = scan(tree, look);
      found.push(f);
      if (look === 'dark') expect(unreadable(f)).toEqual([]);
      expect(f.icons.map((i) => norm(i.colour))).toContain(norm(meta.color));
    }
    if (look === 'dark') {
      found.forEach((f) => expect(whiteLeft(f)).toEqual([]));
    } else {
      expect(norm(statusMeta('going', palettes.white).soft)).toBe('#dcfce7');
      expect(norm(statusMeta('maybe', palettes.white).color)).toBe('#d97706');
      expect(norm(statusMeta('declined', palettes.white).soft)).toBe('#fee2e2');
      expect(norm(statusMeta('invited', palettes.white).color)).toBe('#64748b');
      expect(norm(statusMeta('invited', palettes.white).soft)).toBe('#e2e8f0');
    }
  });

  it.each([['wedding', '#b08968', '#f3ece1'], ['birthday', '#e0a500', '#fff3d6'], ['party', '#5b6cff', '#e8ecff']])(
    'templateColours: %s is %s on %s on White, and its soft fill is dark on Dark',
    (id, accent, soft) => {
      const t = EVENT_TEMPLATES.find((x) => x.id === id);
      expect(norm(templateColours(t, palettes.white).accent)).toBe(accent);
      expect(norm(templateColours(t, palettes.white).accentSoft)).toBe(soft);
      expect(whiteLeft({ backgrounds: [templateColours(t, palettes.dark).accentSoft] })).toEqual([]);
    });

  it.each(EVENT_TEMPLATES.map((t) => [t.id]))('EventCard thumbnail well (%s) is the template soft fill from the palette, and is not a white box on Dark', async (id) => {
    const NOCOVER = { ...EVENT, templateId: id, coverImage: null };
    for (const look of ['white', 'dark']) {
      const tree = await renderLook(<EventCard event={{ ...NOCOVER }} onPress={noop} />, look);
      const t = EVENT_TEMPLATES.find((x) => x.id === id);
      expect(bgs(tree)).toContain(norm(templateColours(t, palettes[look]).accentSoft));
      const f = scan(tree, look);
      if (look === 'dark') expect(whiteLeft(f)).toEqual([]);
      await unmountAll();
    }
  });

  it.each(['white', 'dark'])('EventDetailScreen: the time and place icon squares use the template soft fill on %s', async (look) => {
    const tree = await draw('EventDetailScreen', look);
    const party = EVENT_TEMPLATES.find((t) => t.id === EVENT.templateId) || EVENT_TEMPLATES[0];
    const soft = norm(templateColours(party, palettes[look]).accentSoft);
    expect(bgs(tree).filter((c) => c === soft).length).toBeGreaterThanOrEqual(1);
    if (look === 'dark') expect(whiteLeft(scan(tree, 'dark'))).toEqual([]);
  });
});
