/**
 * 069 T068 -- EventsScreen (Invites tab): opening an event a guest has not seen clears its New or
 * Changed mark (FR-006, FR-007), the list shows the marks, and coming back reloads the list.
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
// The same barrel chain also reaches `FullScreenMediaViewer` (expo-video),
// `VideoThumbnail`/capture helpers (expo-video-thumbnails), the camera screen (expo-camera) and
// `CalendarPickerModal` (`@react-native-community/datetimepicker`) -- all native-only, all
// unused by anything this file actually renders.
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

jest.mock('../../hooks/useEvents', () => ({ useEvents: jest.fn() }));

const mockListeners = {};
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  // Spread the real module rather than replacing it outright: if a later change (e.g. T064's
  // extraction) reaches for `useRoute`/`useFocusEffect`/anything else this file doesn't
  // anticipate, the guard should fail on a real assertion, not on a missing-export module
  // error that reads like the screen broke when only this mock is stale.
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    addListener: (name, handler) => {
      mockListeners[name] = mockListeners[name] || [];
      mockListeners[name].push(handler);
      return () => {
        mockListeners[name] = mockListeners[name].filter((h) => h !== handler);
      };
    },
  }),
}));


const mockMarkSeen = jest.fn();
jest.mock('../../api', () => ({
  EventsApi: { markSeen: (...a) => mockMarkSeen(...a), isAuthenticated: () => true },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { useEvents } from '../../hooks/useEvents';
import EventsScreen from '../EventsScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const makeEvent = (overrides) => ({
  id: 'ev1',
  tab: 'invites',
  templateId: 'party',
  title: 'Lake picnic',
  subtitle: '',
  date: '2099-01-16',
  location: { name: 'Riverside Hall', address: '', lat: null, lng: null },
  host: { id: 'h1', name: 'Mira', avatar: null },
  coverImage: '',
  status: 'published',
  mark: null,
  description: '',
  rsvp: 'invited',
  guests: [],
  ...overrides,
});

const refresh = jest.fn();
const render = async (events) => {
  useEvents.mockReturnValue({ events, isLoading: false, error: null, refresh });
  let tree;
  await act(async () => {
    tree = create(<EventsScreen route={{ params: { initialTab: 'invites' } }} />);
  });
  return tree;
};
const cardFor = (tree, title) =>
  tree.root.findAll(
    (n) => n.type === TouchableOpacity && typeof n.props.onPress === 'function'
      && n.findAllByType(Text).some((t) => t.props.children === title)
  )[0];
const marks = (tree) =>
  tree.root.findAllByType(Text).filter((t) => t.props.testID === 'event-mark').map((t) => t.props.children);

beforeEach(() => {
  mockNavigate.mockClear();
  mockMarkSeen.mockReset();
  mockMarkSeen.mockResolvedValue(true);
  refresh.mockClear();
  Object.keys(mockListeners).forEach((k) => delete mockListeners[k]);
});

describe('EventsScreen marks (069)', () => {
  it('shows each event’s mark in the list', async () => {
    const tree = await render([
      makeEvent({ id: 'a', title: 'Lake picnic', mark: 'new' }),
      makeEvent({ id: 'b', title: 'Cousins dinner', mark: 'changed' }),
      makeEvent({ id: 'c', title: 'Garden day', status: 'cancelled' }),
    ]);
    expect(marks(tree)).toEqual(['New', 'Changed', 'Cancelled']);
  });

  it('tells the Hub the event was seen when a guest opens a New or Changed event, then opens it', async () => {
    const tree = await render([makeEvent({ mark: 'new' })]);
    await act(async () => {
      cardFor(tree, 'Lake picnic').props.onPress();
    });
    expect(mockMarkSeen).toHaveBeenCalledWith('ev1');
    expect(mockNavigate).toHaveBeenCalledWith('EventDetail', expect.objectContaining({ eventId: 'ev1' }));
  });

  it('still opens the event when marking it seen fails', async () => {
    mockMarkSeen.mockRejectedValue(new Error('offline'));
    const tree = await render([makeEvent({ mark: 'changed' })]);
    await act(async () => {
      cardFor(tree, 'Lake picnic').props.onPress();
    });
    expect(mockNavigate).toHaveBeenCalledWith('EventDetail', expect.objectContaining({ eventId: 'ev1' }));
  });

  it('does not call markSeen for an unmarked, a cancelled or a hosted event', async () => {
    const tree = await render([
      makeEvent({ id: 'a', title: 'Plain' }),
      makeEvent({ id: 'b', title: 'Gone', status: 'cancelled', mark: 'new' }),
      makeEvent({ id: 'c', title: 'Mine', tab: 'my', mark: 'new' }),
    ]);
    for (const t of ['Plain', 'Gone', 'Mine']) {
      await act(async () => {
        cardFor(tree, t).props.onPress();
      });
    }
    expect(mockMarkSeen).not.toHaveBeenCalled();
  });

  it('reloads the list when the screen comes back into focus after the person left it', async () => {
    await render([makeEvent()]);
    await act(async () => {
      mockListeners.focus.forEach((h) => h());
    });
    expect(refresh).not.toHaveBeenCalled();
    await act(async () => {
      mockListeners.blur.forEach((h) => h());
      mockListeners.focus.forEach((h) => h());
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
