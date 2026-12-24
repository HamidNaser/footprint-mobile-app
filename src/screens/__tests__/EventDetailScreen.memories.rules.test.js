/**
 * 070 T055 (FR-009, FR-014, FR-016, FR-017, US1-AS4, US4-AS3, US4-AS4, SC-005) -- what the event screen
 * offers around memories as the event changes. Real EventMemoriesBlock; only the Hub call is mocked.
 * Every "absent" assertion first proves the screen rendered (the title, or a control that must be there).
 * The take-off on an own memory is on the memories page (EventMemoriesScreen.test.js).
 */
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
jest.mock('expo-video-thumbnails', () => ({ getThumbnailAsync: jest.fn(async () => ({ uri: 'file:///g.jpg' })) }));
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
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => {} },
}));
let mockParams = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: jest.fn(), goBack: jest.fn(), getState: () => ({ routeNames: [] }), addListener: () => () => {},
  }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('../../api', () => ({
  EventsApi: { isAuthenticated: () => true, getEvent: jest.fn(), markSeen: jest.fn(() => Promise.resolve()), getEventMemories: jest.fn() },
}));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { EventsApi } from '../../api';
import EventDetailScreen from '../EventDetailScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const soon = new Date(Date.now() + 5 * 86400000).toISOString();
const past = new Date(Date.now() - 5 * 86400000).toISOString();
const EVENT = {
  id: 'ev1', tab: 'my', title: 'Party', templateId: 'party', coverImage: null, date: soon,
  location: { name: 'Hall', address: 'x', lat: null, lng: null },
  host: { id: 'h1', name: 'Mira', avatar: null }, status: 'published', mark: null, cancelledBy: null,
  description: '', guests: [{ id: 'g1', name: 'Sam', status: 'going' }], rsvp: null,
};
const MEMORIES = { total: 2, items: [{ serverId: 'a', localId: 'a', contentBlocks: [] }, { serverId: 'b', localId: 'b', contentBlocks: [] }], nextCursor: null };

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children);
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');

const render = async (event, { event: eventCall, memories } = {}) => {
  mockParams = { eventId: 'ev1', event };
  EventsApi.getEvent.mockResolvedValue(eventCall || event);
  if (memories instanceof Error) EventsApi.getEventMemories.mockRejectedValue(memories);
  else EventsApi.getEventMemories.mockResolvedValue(memories || MEMORIES);
  let tree;
  await act(async () => { tree = renderer.create(<EventDetailScreen />); });
  return tree;
};
const err = (status) => Object.assign(new Error('x'), { status });

beforeEach(() => { jest.clearAllMocks(); });

describe('a cancelled event (FR-014, US4-AS3)', () => {
  it('keeps its memories and "See all" but offers no "+ Add a memory"', async () => {
    const t = texts(await render({ ...EVENT, status: 'cancelled', cancelledBy: { name: 'Mira' } }));
    expect(t).toContain('Party');
    expect(t).toContain('Memories from this day');
    expect(t).toContain('2 memories');
    expect(t).toContain('See all');
    expect(t).not.toContain('+ Add a memory');
  });
});

describe('a published event whose day has passed (FR-016, US4-AS4)', () => {
  it('offers "+ Add a memory" but neither Invite nor Cancel (host view), and Delete follows 069 (guests: no Delete)', async () => {
    const t = texts(await render({ ...EVENT, date: past }));
    expect(t).toContain('Party');
    expect(t).toContain('Share');
    expect(t).toContain('+ Add a memory');
    expect(t).not.toContain('Cancel event');
    expect(t).not.toContain('Invite guests');
    expect(t).not.toContain('Delete');
  });

  it('still offers Invite and Cancel before the day (so the absence above is the rule, not the harness)', async () => {
    const t = texts(await render(EVENT));
    expect(t).toContain('Cancel event');
    expect(t).toContain('+ Add a memory');
  });

  it('Delete follows 069: offered once the event has no guests', async () => {
    const t = texts(await render({ ...EVENT, date: past, guests: [] }));
    expect(t).toContain('Delete');
    expect(t).toContain('+ Add a memory');
  });
});

describe('a draft (FR-017)', () => {
  it('shows no memories block and never asks for memories', async () => {
    const t = texts(await render({ ...EVENT, status: 'draft', tab: 'drafts' }));
    expect(t).toContain('Party');
    expect(t).toContain('Delete');
    expect(t).not.toContain('Memories from this day');
    expect(t).not.toContain('+ Add a memory');
    expect(EventsApi.getEventMemories).not.toHaveBeenCalled();
  });
});

describe('a person who may not see the event (FR-009, US1-AS4)', () => {
  it('an outsider (event 404) gets the removed-event message and no memories block', async () => {
    EventsApi.getEvent.mockRejectedValue(err(404));
    mockParams = { eventId: 'ev1' };
    EventsApi.getEventMemories.mockRejectedValue(err(404));
    let tree;
    await act(async () => { tree = renderer.create(<EventDetailScreen />); });
    expect(tree.root.findByProps({ testID: 'event-not-for-you' })).toBeDefined();
    const t = texts(tree);
    expect(t).not.toContain('Memories from this day');
    expect(t).not.toContain('+ Add a memory');
  });

  it('a guest taken off the list sees the cancelled event but no memories block (memories answer 404)', async () => {
    const t = texts(await render(
      { ...EVENT, tab: 'invites', status: 'cancelled', rsvp: null },
      { memories: err(404) },
    ));
    expect(t).toContain('Party');
    expect(t).toContain('Share invite');
    expect(t).not.toContain('Memories from this day');
    expect(t).not.toContain('See all');
    expect(t).not.toContain('+ Add a memory');
    expect(t).not.toContain('Memories could not be loaded.');
  });

  it('a failed (not 404) memories read shows no memories and says so, offering no add', async () => {
    const t = texts(await render(EVENT, { memories: err(503) }));
    expect(t).toContain('Party');
    expect(t).toContain('Memories could not be loaded.');
    expect(t).not.toContain('+ Add a memory');
  });
});
