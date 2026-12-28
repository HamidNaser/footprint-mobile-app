/**
 * 069 T066 -- EventDetailScreen: the host's Invite guests entry, the guest list with each
 * person's answer and the counts (FR-001, FR-009, US1-AS4), and nothing offered to anyone but the
 * host (US2-AS6). Pictures: a-p-host, a-p-sent, b-p-host.
 */

// `EventDetailScreen` pulls in `components/events`, which pulls in `DateTimeField`, which pulls
// in the whole journal-compose stack (`JournalComposeModal` -> `MediaPicker`) for its own reasons
// unrelated to this screen. None of those native modules load under jest, so they are stubbed
// exactly as `EventsScreen.initialTab.test.js` stubs them for the same import chain.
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
jest.mock('expo-video-thumbnails', () => ({
  getThumbnailAsync: jest.fn(async () => ({ uri: 'file:///generated.jpg' })),
}));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
  useMicrophonePermissions: () => [{ granted: true }, jest.fn()],
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

let mockNetListeners = [];
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (fn) => {
      mockNetListeners.push(fn);
      return () => { mockNetListeners = mockNetListeners.filter((f) => f !== fn); };
    },
  },
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockFocusHandlers = [];
let mockParams = {};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    addListener: (name, handler) => {
      if (name === 'focus') mockFocusHandlers.push(handler);
      return () => {
        mockFocusHandlers = mockFocusHandlers.filter((h) => h !== handler);
      };
    },
  }),
  useRoute: () => ({ params: mockParams }),
}));

const mockGetEvent = jest.fn();
const mockRsvp = jest.fn();
const mockMarkSeen = jest.fn();
const mockCancel = jest.fn();
const mockDelete = jest.fn();
let mockAuthed = false;
jest.mock('../../api', () => ({
  EventsApi: {
    isAuthenticated: () => mockAuthed,
    getEvent: (...a) => mockGetEvent(...a),
    rsvpEvent: (...a) => mockRsvp(...a),
    markSeen: (...a) => mockMarkSeen(...a),
    cancelEvent: (...a) => mockCancel(...a),
    deleteEvent: (...a) => mockDelete(...a),
  },
}));

import React from 'react';
import { Text, Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import EventDetailScreen from '../EventDetailScreen';
import { resetPendingAnswers } from '../../data/pendingAnswers';
import { formatEventDate } from '../../data/eventsData';

global.IS_REACT_ACT_ENVIRONMENT = true;

const makeEvent = (overrides = {}) => ({
  id: 'ev1',
  tab: 'my',
  title: 'Grandpa Yusuf’s 80th',
  subtitle: '',
  templateId: 'party',
  coverImage: 'https://cdn/cover.jpg',
  date: new Date('2027-01-09T07:00:00Z').toISOString(),
  location: { name: 'Riverside Hall', address: '12 Mill Lane', lat: null, lng: null },
  host: { id: 'h1', name: 'Mira', avatar: null },
  status: 'published',
  mark: null,
  cancelledBy: null,
  description: '',
  guests: [],
  rsvp: null,
  ...overrides,
});

const FOUR = [
  { id: 'g1', name: 'Lena', avatar: null, status: 'going' },
  { id: 'g2', name: 'Omar', avatar: null, status: 'maybe' },
  { id: 'g3', name: 'Nadia', avatar: null, status: 'declined' },
  { id: 'g4', name: 'Sami', avatar: null, status: 'invited' },
];

const render = async (event) => {
  mockParams = { eventId: event.id, event };
  let tree;
  await act(async () => {
    tree = renderer.create(<EventDetailScreen />);
  });
  return tree;
};

const textOf = (node) => {
  const c = node.props.children;
  return Array.isArray(c) ? c.join('') : c;
};
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');
const findText = (tree, t) => tree.root.findAll((n) => n.type === Text && textOf(n) === t);
const pressByText = async (tree, t) => {
  const node = findText(tree, t)[0];
  let cur = node;
  while (cur && !cur.props.onPress) cur = cur.parent;
  await act(async () => {
    cur.props.onPress();
  });
};

beforeEach(() => {
  mockNavigate.mockClear();
  mockGoBack.mockClear();
  mockGetEvent.mockReset();
  mockRsvp.mockReset();
  mockMarkSeen.mockReset();
  mockMarkSeen.mockResolvedValue(true);
  mockCancel.mockReset();
  mockDelete.mockReset();
  mockFocusHandlers = [];
  mockAuthed = false;
  mockNetListeners = [];
  resetPendingAnswers();
});

describe('Invite guests (FR-001, a-p-host)', () => {
  it('shows an Invite guests button to the host of a published event', async () => {
    const tree = await render(makeEvent());
    expect(findText(tree, 'Invite guests')).toHaveLength(1);
  });

  it('shows it to the host of a draft', async () => {
    const tree = await render(makeEvent({ tab: 'drafts', status: 'draft' }));
    expect(findText(tree, 'Invite guests')).toHaveLength(1);
  });

  it('opens the EventGuests page (not a popup) with the event id and its current guests', async () => {
    const tree = await render(makeEvent({ guests: FOUR }));
    await pressByText(tree, 'Invite guests');
    expect(mockNavigate).toHaveBeenCalledWith('EventGuests', { eventId: 'ev1', guests: FOUR });
  });

  it('does not offer it to a guest', async () => {
    const tree = await render(makeEvent({ tab: 'invites', rsvp: 'invited', guests: FOUR }));
    expect(findText(tree, 'Invite guests')).toHaveLength(0);
  });

  it('does not offer it on a cancelled event', async () => {
    const tree = await render(makeEvent({ status: 'cancelled' }));
    expect(findText(tree, 'Invite guests')).toHaveLength(0);
  });
});

describe('the guest list and the counts (FR-009, US1-AS4, a-p-sent)', () => {
  it('says "No guests yet" with 0 going · 0 invited when nobody is invited', async () => {
    const tree = await render(makeEvent());
    expect(texts(tree)).toContain('0 going · 0 invited');
    expect(texts(tree)).toContain('No guests yet');
  });

  it('shows the going count and the invited total', async () => {
    const tree = await render(makeEvent({ guests: FOUR }));
    expect(texts(tree)).toContain('1 going · 4 invited');
    expect(texts(tree)).not.toContain('No guests yet');
  });

  it('lists every person with their own answer when the Guests card is opened', async () => {
    const tree = await render(makeEvent({ guests: FOUR }));
    await pressByText(tree, '1 going · 4 invited');
    const shown = texts(tree);
    for (const name of ['Lena', 'Omar', 'Nadia', 'Sami']) expect(shown).toContain(name);
    for (const answer of ['Going', 'Maybe', 'Invited']) expect(shown).toContain(answer);
  });

  it('reloads the event when the screen is focused again, so the saved guests appear', async () => {
    mockAuthed = true;
    mockGetEvent.mockResolvedValue(makeEvent({ guests: FOUR }));
    const tree = await render(makeEvent());
    expect(texts(tree)).toContain('0 going · 0 invited');

    await act(async () => {
      await Promise.all(mockFocusHandlers.map((h) => h()));
    });
    expect(mockGetEvent).toHaveBeenCalledWith('ev1');
    expect(texts(tree)).toContain('1 going · 4 invited');
  });
});

describe('an event with no guests is the host\u2019s alone (US2-AS6)', () => {
  it('shows a guest nothing to invite with and no host actions', async () => {
    const tree = await render(makeEvent({ tab: 'invites', rsvp: 'invited' }));
    expect(findText(tree, 'Invite guests')).toHaveLength(0);
    expect(findText(tree, 'Edit')).toHaveLength(0);
    expect(findText(tree, 'Delete')).toHaveLength(0);
  });
});

const GUEST = { tab: 'invites', rsvp: 'invited', mark: 'new', guests: FOUR };
const marksOf = (tree) =>
  tree.root.findAllByType(Text).filter((n) => n.props.testID === 'event-mark').map(textOf);
const rsvpValue = (tree) => tree.root.findAll((n) => typeof n.type !== 'string' && n.props.onChange && 'pending' in n.props)[0].props.value;
const focusAll = async () => {
  await act(async () => {
    await Promise.all(mockFocusHandlers.map((h) => h()));
  });
};
const offlineError = () => Object.assign(new Error('offline'), { isNetworkError: true, code: 'NETWORK_ERROR' });

describe('a guest opens an event: the seen call (FR-006, US2-AS4)', () => {
  it('calls seen once and the New mark goes', async () => {
    mockAuthed = true;
    const tree = await render(makeEvent(GUEST));
    expect(marksOf(tree)).toEqual([]);
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    expect(mockMarkSeen).toHaveBeenCalledWith('ev1');
  });

  it('does not call it again when the screen is focused again', async () => {
    mockAuthed = true;
    mockGetEvent.mockResolvedValue(makeEvent({ ...GUEST, mark: null }));
    await render(makeEvent(GUEST));
    await focusAll();
    await focusAll();
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
  });

  it('calls it when the event arrives from a link with only its id', async () => {
    mockAuthed = true;
    mockGetEvent.mockResolvedValue(makeEvent(GUEST));
    mockParams = { eventId: 'ev1' };
    await act(async () => {
      renderer.create(<EventDetailScreen />);
    });
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    expect(mockMarkSeen).toHaveBeenCalledWith('ev1');
  });

  it('calls it for a guest event that has no mark', async () => {
    mockAuthed = true;
    await render(makeEvent({ ...GUEST, mark: null }));
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
  });

  it('calls it for a guest who was taken off the event (status cancelled), so it leaves their Invites tab', async () => {
    mockAuthed = true;
    const tree = await render(makeEvent({ ...GUEST, status: 'cancelled', mark: null, rsvp: null }));
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    expect(marksOf(tree)).toEqual(['Cancelled']);
  });

  it('never calls it for the host', async () => {
    mockAuthed = true;
    await render(makeEvent({ tab: 'my', guests: FOUR }));
    await render(makeEvent({ tab: 'drafts', status: 'draft' }));
    expect(mockMarkSeen).not.toHaveBeenCalled();
  });

  it('keeps the mark and does not fail when the call fails', async () => {
    mockAuthed = true;
    mockMarkSeen.mockRejectedValue(offlineError());
    const tree = await render(makeEvent(GUEST));
    expect(marksOf(tree)).toEqual(['New']);
  });
});

describe('a cancelled event keeps its badge (FR-013, US4-AS2)', () => {
  it('a guest still sees Cancelled after seen, though the mark is gone', async () => {
    mockAuthed = true;
    const tree = await render(makeEvent({ ...GUEST, status: 'cancelled' }));
    expect(mockMarkSeen).toHaveBeenCalled();
    expect(marksOf(tree)).toEqual(['Cancelled']);
  });

  it('the host sees Cancelled too, and no seen call', async () => {
    mockAuthed = true;
    const tree = await render(makeEvent({ tab: 'my', status: 'cancelled' }));
    expect(marksOf(tree)).toEqual(['Cancelled']);
    expect(mockMarkSeen).not.toHaveBeenCalled();
  });

  it('shows nothing for an ordinary event the guest has seen', async () => {
    mockAuthed = true;
    expect(marksOf(await render(makeEvent({ ...GUEST, mark: null })))).toEqual([]);
  });
});

describe('answers (FR-009, US2-AS5)', () => {
  it('offers Going, Maybe and Can\'t go', async () => {
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    for (const label of ['Going', 'Maybe', 'Can\'t go']) expect(findText(tree, label).length).toBeGreaterThan(0);
    expect(findText(tree, 'Declined')).toHaveLength(0);
  });

  it.each([['Going', 'going'], ['Maybe', 'maybe'], ['Can\'t go', 'declined']])('%s sends %s and the counts update', async (label, value) => {
    mockAuthed = true;
    const answered = { ...makeEvent({ ...GUEST, mark: null }), rsvp: value,
      guests: FOUR.map((g) => (g.id === 'g4' ? { ...g, status: value } : g)) };
    mockRsvp.mockResolvedValue(answered);
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    expect(texts(tree)).toContain('1 going · 4 invited');
    await pressByText(tree, label);
    expect(mockRsvp).toHaveBeenCalledWith('ev1', value);
    expect(rsvpValue(tree)).toBe(value);
    expect(texts(tree)).toContain(value === 'going' ? '2 going · 4 invited' : '1 going · 4 invited');
  });

  it('offline: keeps the answer, says it is not sent yet, and tries again when the screen is focused', async () => {
    mockAuthed = true;
    mockRsvp.mockRejectedValueOnce(offlineError());
    mockGetEvent.mockResolvedValue(makeEvent({ ...GUEST, mark: null }));
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    await pressByText(tree, 'Maybe');
    expect(rsvpValue(tree)).toBe('maybe');
    expect(texts(tree)).toContain('Not sent yet. It will be tried again.');

    mockRsvp.mockResolvedValueOnce({ ...makeEvent({ ...GUEST, mark: null }), rsvp: 'maybe' });
    await focusAll();
    expect(mockRsvp).toHaveBeenCalledTimes(2);
    expect(mockRsvp).toHaveBeenLastCalledWith('ev1', 'maybe');
    expect(texts(tree)).not.toContain('Not sent yet. It will be tried again.');
    expect(rsvpValue(tree)).toBe('maybe');
  });

  it('offline: the guest list still reads from what is already loaded when the reload fails', async () => {
    mockAuthed = true;
    mockGetEvent.mockRejectedValue(offlineError());
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    await focusAll();
    expect(texts(tree)).toContain('1 going · 4 invited');
  });

  it('a refused answer (event_cancelled) is reverted and the refusal is shown readably', async () => {
    mockAuthed = true;
    mockRsvp.mockRejectedValue(Object.assign(new Error('x'), { status: 409, code: 'event_cancelled' }));
    const tree = await render(makeEvent({ ...GUEST, mark: null, rsvp: 'going' }));
    await pressByText(tree, 'Maybe');
    expect(rsvpValue(tree)).toBe('going');
    expect(texts(tree)).toContain('This event is cancelled.');
    await focusAll();
    expect(mockRsvp).toHaveBeenCalledTimes(1);
  });
});

describe('an answer that could not be sent outlives the screen (fix round 1)', () => {
  const reconnect = async () => {
    await act(async () => {
      mockNetListeners.forEach((f) => f({ isConnected: true, isInternetReachable: true }));
    });
  };

  it('answer offline, leave the screen, reconnect: the answer is sent', async () => {
    mockAuthed = true;
    mockRsvp.mockRejectedValueOnce(offlineError());
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    await pressByText(tree, 'Maybe');
    await act(async () => { tree.unmount(); });
    expect(mockRsvp).toHaveBeenCalledTimes(1);

    mockRsvp.mockResolvedValueOnce({ ...makeEvent({ ...GUEST, mark: null }), rsvp: 'maybe' });
    await reconnect();
    expect(mockRsvp).toHaveBeenCalledTimes(2);
    expect(mockRsvp).toHaveBeenLastCalledWith('ev1', 'maybe');
  });

  it('opening the event again sends it and shows the waiting answer', async () => {
    mockAuthed = true;
    mockRsvp.mockRejectedValueOnce(offlineError());
    const first = await render(makeEvent({ ...GUEST, mark: null }));
    await pressByText(first, 'Maybe');
    await act(async () => { first.unmount(); });

    mockRsvp.mockResolvedValueOnce({ ...makeEvent({ ...GUEST, mark: null }), rsvp: 'maybe' });
    const second = await render(makeEvent({ ...GUEST, mark: null }));
    expect(mockRsvp).toHaveBeenCalledTimes(2);
    expect(rsvpValue(second)).toBe('maybe');
  });

  it('had Going, chose Maybe offline, the retry is refused 409: shows Going and the refusal', async () => {
    mockAuthed = true;
    mockRsvp.mockRejectedValueOnce(offlineError());
    mockGetEvent.mockResolvedValue(makeEvent({ ...GUEST, mark: null, rsvp: 'going' }));
    const tree = await render(makeEvent({ ...GUEST, mark: null, rsvp: 'going' }));
    await pressByText(tree, 'Maybe');
    expect(rsvpValue(tree)).toBe('maybe');

    mockRsvp.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 409, code: 'event_cancelled' }));
    await focusAll();
    expect(rsvpValue(tree)).toBe('going');
    expect(texts(tree)).not.toContain('Not sent yet. It will be tried again.');
    expect(texts(tree).some((t) => /cancel/i.test(t))).toBe(true);
  });

  it('a failed seen call is tried again on the next focus', async () => {
    mockAuthed = true;
    mockMarkSeen.mockRejectedValueOnce(offlineError());
    mockGetEvent.mockResolvedValue(makeEvent(GUEST));
    await render(makeEvent(GUEST));
    expect(mockMarkSeen).toHaveBeenCalledTimes(1);
    await focusAll();
    expect(mockMarkSeen).toHaveBeenCalledTimes(2);
    await focusAll();
    expect(mockMarkSeen).toHaveBeenCalledTimes(2);
  });
});

describe('the invite link (FR-010, FR-011, US3-AS1, AS2, AS3, AS5, SC-004; a-p-host, a-p-invites)', () => {
  const { Share, View } = require('react-native');
  const WEB_LINK = 'https://aqrava.com/events?e=ev1';
  const APP_LINK = 'footprint://events/ev1';
  const NOT_FOR_YOU = 'This invitation isn’t available — it may not be for you, or it was removed';
  let shareSpy;
  beforeEach(() => { shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({}); });
  afterEach(() => { shareSpy.mockRestore(); });

  it('a guest tapping Share invite shares the web link and the app link', async () => {
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    await pressByText(tree, 'Share invite');
    expect(shareSpy).toHaveBeenCalledTimes(1);
    const { message } = shareSpy.mock.calls[0][0];
    expect(message).toContain(WEB_LINK);
    expect(message).toContain(APP_LINK);
  });

  it('the host Share button shares the same two links', async () => {
    const tree = await render(makeEvent({ tab: 'my', guests: FOUR }));
    await pressByText(tree, 'Share');
    expect(shareSpy).toHaveBeenCalledTimes(1);
    const { message } = shareSpy.mock.calls[0][0];
    expect(message).toContain(WEB_LINK);
    expect(message).toContain(APP_LINK);
  });

  it('the host and the guest share exactly the same links', async () => {
    const links = (m) => m.match(/(https?:\/\/\S+|footprint:\/\/\S+)/g);
    const host = await render(makeEvent({ tab: 'my', guests: FOUR }));
    await pressByText(host, 'Share');
    const guest = await render(makeEvent({ ...GUEST, mark: null }));
    await pressByText(guest, 'Share invite');
    expect(links(shareSpy.mock.calls[0][0].message)).toEqual(links(shareSpy.mock.calls[1][0].message));
  });

  it('an invited person opening from the link (id only) lands on the invitation, ready to answer', async () => {
    mockAuthed = true;
    mockGetEvent.mockResolvedValue(makeEvent({ ...GUEST, mark: null }));
    mockParams = { eventId: 'ev1' };
    let tree;
    await act(async () => { tree = renderer.create(<EventDetailScreen />); });
    expect(mockGetEvent).toHaveBeenCalledWith('ev1');
    expect(texts(tree)).toContain('Grandpa Yusuf’s 80th');
    ['Going', 'Maybe', 'Can\'t go'].forEach((t) => expect(findText(tree, t).length).toBeGreaterThan(0));
    expect(findText(tree, NOT_FOR_YOU)).toHaveLength(0);
  });

  describe.each([
    ['an outsider', 404],
    ['a removed event', 404],
    ['an unknown id', 404],
  ])('%s', (_name, status) => {
    it('sees only the not-for-you message, nothing about the event', async () => {
      mockAuthed = true;
      mockGetEvent.mockRejectedValue(Object.assign(new Error('Not Found'), { status }));
      mockParams = { eventId: 'ev1' };
      let tree;
      await act(async () => { tree = renderer.create(<EventDetailScreen />); });
      expect(texts(tree).filter((t) => /[A-Za-z]/.test(t))).toEqual([NOT_FOR_YOU]);
      expect(tree.root.findAll((n) => n.props?.testID === 'event-not-for-you').length).toBeGreaterThan(0);
      expect(findText(tree, 'Share invite')).toHaveLength(0);
      expect(findText(tree, 'Going')).toHaveLength(0);
      expect(mockMarkSeen).not.toHaveBeenCalled();
    });
  });

  it('the three cases look identical', async () => {
    mockAuthed = true;
    mockParams = { eventId: 'ev1' };
    const shots = [];
    for (const id of ['ev1', 'gone', 'nope']) {
      mockParams = { eventId: id };
      mockGetEvent.mockRejectedValue(Object.assign(new Error('Not Found'), { status: 404 }));
      let tree;
      await act(async () => { tree = renderer.create(<EventDetailScreen />); });
      shots.push(JSON.stringify(tree.toJSON()));
    }
    expect(new Set(shots).size).toBe(1);
  });

  it('a 404 replaces a stale event passed in the route: nothing about it stays on screen', async () => {
    mockAuthed = true;
    mockGetEvent.mockRejectedValue(Object.assign(new Error('Not Found'), { status: 404 }));
    const tree = await render(makeEvent({ ...GUEST, mark: null }));
    await focusAll();
    expect(texts(tree).filter((t) => /[A-Za-z]/.test(t))).toEqual([NOT_FOR_YOU]);
    expect(JSON.stringify(tree.toJSON())).not.toContain('Riverside Hall');
    expect(JSON.stringify(tree.toJSON())).not.toContain('Mira');
  });

  it('opened from a link while offline: a connection-needed message, no spinner, retried on focus', async () => {
    const { ActivityIndicator } = require('react-native');
    mockAuthed = true;
    mockGetEvent.mockRejectedValueOnce(offlineError());
    mockParams = { eventId: 'ev1' };
    let tree;
    await act(async () => { tree = renderer.create(<EventDetailScreen />); });
    expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props?.testID === 'event-load-failed').length).toBeGreaterThan(0);
    expect(texts(tree).join(' ')).toMatch(/connection is needed/i);
    mockGetEvent.mockResolvedValueOnce(makeEvent());
    await focusAll();
    expect(tree.root.findAll((n) => n.props?.testID === 'event-load-failed')).toHaveLength(0);
    expect(findText(tree, 'Riverside Hall').length + texts(tree).filter((t) => /Riverside Hall/.test(t)).length).toBeGreaterThan(0);
  });

  it('a failed load offers Try again, which reads the event again (fix round 2)', async () => {
    mockAuthed = true;
    mockGetEvent.mockRejectedValueOnce(offlineError());
    mockParams = { eventId: 'ev1' };
    let tree;
    await act(async () => { tree = renderer.create(<EventDetailScreen />); });
    expect(findText(tree, 'Try again').length).toBeGreaterThan(0);
    mockGetEvent.mockResolvedValueOnce(makeEvent());
    const before = mockGetEvent.mock.calls.length;
    await pressByText(tree, 'Try again');
    expect(mockGetEvent.mock.calls.length).toBeGreaterThan(before);
    expect(tree.root.findAll((n) => n.props?.testID === 'event-load-failed')).toHaveLength(0);
  });

  it('opened from a link with another failure: a could-not-be-loaded message, no spinner', async () => {
    const { ActivityIndicator } = require('react-native');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockAuthed = true;
    mockGetEvent.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));
    mockParams = { eventId: 'ev1' };
    let tree;
    await act(async () => { tree = renderer.create(<EventDetailScreen />); });
    expect(tree.root.findAllByType(ActivityIndicator)).toHaveLength(0);
    expect(texts(tree).join(' ')).toMatch(/could not be loaded.*try again/i);
    warn.mockRestore();
  });

  it('a failure that is not a 404 does not claim the event is unavailable', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockAuthed = true;
    mockGetEvent.mockRejectedValue(offlineError());
    mockParams = { eventId: 'ev1' };
    let tree;
    await act(async () => { tree = renderer.create(<EventDetailScreen />); });
    expect(findText(tree, NOT_FOR_YOU)).toHaveLength(0);
    warn.mockRestore();
  });
});

// ---- 069 T080: cancelling, the cancelled banner, the day passed, the delete rule ----------
const dayFromNow = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};
const bannerOf = (tree) =>
  tree.root.findAllByType(Text).filter((n) => n.props.testID === 'event-cancelled-by').map(textOf);
const hostMessageOf = (tree) =>
  tree.root.findAllByType(Text).filter((n) => n.props.testID === 'event-host-message').map(textOf);
const answerBars = (tree) =>
  tree.root.findAll((n) => typeof n.type !== 'string' && n.props.onChange && 'pending' in n.props);
const alertButton = (label) => {
  const buttons = Alert.alert.mock.calls[Alert.alert.mock.calls.length - 1][2];
  return buttons.find((b) => b.text === label);
};
const HOST_WITH_GUESTS = () => makeEvent({ date: dayFromNow(5), guests: FOUR });

describe('Cancel event (FR-013, US4-AS3, a-p-host, a-p-cancel)', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('offers Cancel event instead of Delete on a published event with guests', async () => {
    const tree = await render(HOST_WITH_GUESTS());
    expect(findText(tree, 'Cancel event')).toHaveLength(1);
    expect(findText(tree, 'Delete')).toHaveLength(0);
  });

  it('asks first; Keep event changes nothing', async () => {
    mockAuthed = true;
    const tree = await render(HOST_WITH_GUESTS());
    await pressByText(tree, 'Cancel event');
    expect(Alert.alert).toHaveBeenCalledWith('Cancel this event?', expect.any(String), expect.any(Array));
    expect(mockCancel).not.toHaveBeenCalled();
    await act(async () => { alertButton('Keep event').onPress?.(); });
    expect(mockCancel).not.toHaveBeenCalled();
    expect(bannerOf(tree)).toEqual([]);
  });

  it('confirming cancels it and shows Cancelled by the host with the host actions gone', async () => {
    mockAuthed = true;
    const ev = HOST_WITH_GUESTS();
    mockCancel.mockResolvedValue({ ...ev, status: 'cancelled', cancelledBy: ev.host });
    const tree = await render(ev);
    await pressByText(tree, 'Cancel event');
    await act(async () => { await alertButton('Cancel event').onPress(); });
    expect(mockCancel).toHaveBeenCalledWith('ev1');
    expect(bannerOf(tree)).toEqual(['Cancelled by Mira']);
    expect(marksOf(tree)).toEqual(['Cancelled']);
    expect(findText(tree, 'Cancel event')).toHaveLength(0);
    expect(findText(tree, 'Invite guests')).toHaveLength(0);
    expect(findText(tree, 'Edit')).toHaveLength(0);
    expect(findText(tree, 'Delete')).toHaveLength(0);
  });

  it('offline: says a connection is needed and nothing changes', async () => {
    mockAuthed = true;
    mockCancel.mockRejectedValue(offlineError());
    const tree = await render(HOST_WITH_GUESTS());
    await pressByText(tree, 'Cancel event');
    await act(async () => { await alertButton('Cancel event').onPress(); });
    expect(hostMessageOf(tree)).toEqual(['A connection is needed to cancel an event. Nothing was changed.']);
    expect(bannerOf(tree)).toEqual([]);
  });

  it('a refusal is shown readably', async () => {
    mockAuthed = true;
    mockCancel.mockRejectedValue(Object.assign(new Error('x'), { status: 409, code: 'event_past' }));
    const tree = await render(HOST_WITH_GUESTS());
    await pressByText(tree, 'Cancel event');
    await act(async () => { await alertButton('Cancel event').onPress(); });
    expect(hostMessageOf(tree)).toEqual(['This event has already happened.']);
  });
});

describe('the cancelled banner and no answers (FR-012, FR-013, US4-AS1, AS2, EC4, a-p-cancel)', () => {
  const NADIA = { id: 'n1', name: 'Nadia', avatar: null };

  it('a guest sees "Cancelled by <host>" and cannot answer', async () => {
    mockAuthed = true;
    const tree = await render(makeEvent({ ...GUEST, status: 'cancelled', cancelledBy: NADIA }));
    expect(bannerOf(tree)).toEqual(['Cancelled by Nadia']);
    expect(answerBars(tree)).toHaveLength(0);
    expect(findText(tree, 'Going')).toHaveLength(0);
  });

  it('a guest taken off sees it cancelled, with no guests and no answer', async () => {
    mockAuthed = true;
    const tree = await render(makeEvent({
      tab: 'invites', rsvp: null, mark: 'cancelled', status: 'cancelled', guests: [], cancelledBy: NADIA, host: NADIA,
    }));
    expect(bannerOf(tree)).toEqual(['Cancelled by Nadia']);
    expect(marksOf(tree)).toEqual(['Cancelled']);
    expect(answerBars(tree)).toHaveLength(0);
  });

  it('the host sees the banner and only Share is left', async () => {
    const tree = await render(makeEvent({ status: 'cancelled', cancelledBy: { id: 'h1', name: 'Mira', avatar: null }, guests: FOUR }));
    expect(bannerOf(tree)).toEqual(['Cancelled by Mira']);
    for (const t of ['Invite guests', 'Cancel event', 'Edit', 'Delete']) expect(findText(tree, t)).toHaveLength(0);
    expect(findText(tree, 'Share')).toHaveLength(1);
  });

  it('shows no banner on an ordinary event, and a guest still answers it', async () => {
    const tree = await render(makeEvent({ ...GUEST, date: dayFromNow(5) }));
    expect(bannerOf(tree)).toEqual([]);
    expect(answerBars(tree)).toHaveLength(1);
  });
});

describe('once the day has passed (FR-014, US4-AS4)', () => {
  it('hides Invite guests and Cancel event for the host', async () => {
    const tree = await render(makeEvent({ date: dayFromNow(-2), guests: FOUR }));
    expect(findText(tree, 'Invite guests')).toHaveLength(0);
    expect(findText(tree, 'Cancel event')).toHaveLength(0);
  });

  it('still offers them on the event\u2019s own day', async () => {
    const tree = await render(makeEvent({ date: dayFromNow(0), guests: FOUR }));
    expect(findText(tree, 'Invite guests')).toHaveLength(1);
    expect(findText(tree, 'Cancel event')).toHaveLength(1);
  });

  it('an event with no date is never past', async () => {
    const tree = await render(makeEvent({ date: null, guests: FOUR }));
    expect(findText(tree, 'Invite guests')).toHaveLength(1);
    expect(findText(tree, 'Cancel event')).toHaveLength(1);
  });
});

describe('the delete rule (FR-017)', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('a draft can be deleted and is not cancelled', async () => {
    const tree = await render(makeEvent({ tab: 'drafts', status: 'draft', guests: FOUR }));
    expect(findText(tree, 'Delete')).toHaveLength(1);
    expect(findText(tree, 'Cancel event')).toHaveLength(0);
  });

  it('a published event with no guests can be deleted', async () => {
    const tree = await render(makeEvent({ date: dayFromNow(5) }));
    expect(findText(tree, 'Delete')).toHaveLength(1);
  });

  it('a cancelled event with no guests can be deleted, one with guests cannot', async () => {
    const empty = await render(makeEvent({ status: 'cancelled', guests: [], cancelledBy: { id: 'h1', name: 'Mira', avatar: null } }));
    expect(findText(empty, 'Delete')).toHaveLength(1);
    const full = await render(makeEvent({ status: 'cancelled', guests: FOUR, cancelledBy: { id: 'h1', name: 'Mira', avatar: null } }));
    expect(findText(full, 'Delete')).toHaveLength(0);
  });

  it('a past event with no guests can still be deleted', async () => {
    const tree = await render(makeEvent({ date: dayFromNow(-3) }));
    expect(findText(tree, 'Delete')).toHaveLength(1);
  });

  it('a refused delete (a taken-off guest still counts) shows the readable reason', async () => {
    mockAuthed = true;
    mockDelete.mockRejectedValue(Object.assign(new Error('x'), { status: 409, code: 'event_has_guests' }));
    const tree = await render(makeEvent({ date: dayFromNow(5) }));
    await pressByText(tree, 'Delete');
    await act(async () => { await alertButton('Delete').onPress(); });
    expect(Alert.alert).toHaveBeenLastCalledWith(
      'Could not delete',
      'This event has guests, so it cannot be deleted. Cancel it instead.'
    );
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('offline delete says a connection is needed', async () => {
    mockAuthed = true;
    mockDelete.mockRejectedValue(offlineError());
    const tree = await render(makeEvent({ date: dayFromNow(5) }));
    await pressByText(tree, 'Delete');
    await act(async () => { await alertButton('Delete').onPress(); });
    expect(Alert.alert).toHaveBeenLastCalledWith('Could not delete', 'A connection is needed to delete an event. Nothing was changed.');
  });
});

// ---- 100 T006: no event screen or invite message shows a time (FR-004, US2-AS2) ---------
describe('no time shown anywhere on the event screen (FR-004, US2-AS2)', () => {
  const TIME_PATTERN = /\d{1,2}:\d{2}\s*(AM|PM)/i;

  it('shows the day in the hero and the "When" row, and no text anywhere matches a clock time', async () => {
    const event = makeEvent();
    const tree = await render(event);
    const shown = texts(tree);
    const dayText = formatEventDate(event.date);
    expect(shown.filter((t) => t === dayText).length).toBeGreaterThanOrEqual(2);
    expect(shown.some((t) => TIME_PATTERN.test(t))).toBe(false);
  });

  it('the invite message built by Share/Share invite has no time and no " at "', async () => {
    const { Share } = require('react-native');
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({});
    const tree = await render(makeEvent({ tab: 'my', guests: FOUR }));
    await pressByText(tree, 'Share');
    const { message } = shareSpy.mock.calls[0][0];
    expect(message).not.toContain(' at ');
    expect(TIME_PATTERN.test(message)).toBe(false);
    shareSpy.mockRestore();
  });
});

// ---- 069 T082: nothing promises a reminder it does not give (FR-015, phone side) ---------
describe('no reminder mark or badge (FR-015)', () => {
  const reminderish = (tree) =>
    tree.root.findAll((n) => {
      const id = String(n.props.testID || '') + String(n.props.accessibilityLabel || '');
      const icon = typeof n.props.name === 'string' ? n.props.name : '';
      return /remind|bell|badge/i.test(id) || /^(notifications|alarm)/.test(icon);
    });

  it.each([
    ['host', makeEvent({ guests: FOUR })],
    ['guest', makeEvent({ ...GUEST })],
    ['cancelled guest', makeEvent({ ...GUEST, status: 'cancelled' })],
  ])('the %s view shows no reminder text, bell or count badge', async (_n, ev) => {
    const tree = await render(ev);
    expect(reminderish(tree)).toHaveLength(0);
    expect(texts(tree).filter((t) => /remind/i.test(t))).toHaveLength(0);
    expect(texts(tree)).not.toContain('2');
  });
});
