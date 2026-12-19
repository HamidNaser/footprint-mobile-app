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
let mockAuthed = false;
jest.mock('../../api', () => ({
  EventsApi: {
    isAuthenticated: () => mockAuthed,
    getEvent: (...a) => mockGetEvent(...a),
    rsvpEvent: jest.fn(),
    deleteEvent: jest.fn(),
  },
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import EventDetailScreen from '../EventDetailScreen';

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
  mockFocusHandlers = [];
  mockAuthed = false;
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
