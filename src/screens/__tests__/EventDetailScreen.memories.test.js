/**
 * 070 T050 -- the event screen's memories block: "See all" and "+ Add a memory" open the registered
 * pages with the event, and the block reads again after the viewer comes back from them (blur, then
 * focus), not on the very first focus.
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
const mockHandlers = {};
let mockRouteNames = ['EventDetail', 'EventMemories', 'AddEventMemory'];
let mockParams = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: jest.fn(),
    getState: () => ({ routeNames: mockRouteNames }),
    addListener: (name, handler) => {
      (mockHandlers[name] = mockHandlers[name] || []).push(handler);
      return () => { mockHandlers[name] = (mockHandlers[name] || []).filter((h) => h !== handler); };
    },
  }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('../../api', () => ({
  EventsApi: { isAuthenticated: () => false, getEvent: jest.fn(), markSeen: jest.fn() },
}));
jest.mock('../../components/events/EventMemoriesBlock', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  return {
    __esModule: true,
    default: (props) => { global.__blockProps = props; return ReactLib.createElement(T, null, `block:${props.refreshKey}`); },
  };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import EventDetailScreen from '../EventDetailScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const EVENT = {
  id: 'ev1', tab: 'my', title: 'Party', templateId: 'party', coverImage: null,
  date: new Date('2027-01-09T07:00:00Z').toISOString(), location: { name: 'Hall', address: 'x', lat: null, lng: null },
  host: { id: 'h1', name: 'Mira', avatar: null }, status: 'published', mark: null, cancelledBy: null,
  description: '', guests: [], rsvp: null,
};

const fire = (name) => Promise.all((mockHandlers[name] || []).map((h) => h()));

const render = async () => {
  mockParams = { eventId: 'ev1', event: EVENT };
  let tree;
  await act(async () => { tree = renderer.create(<EventDetailScreen />); });
  return tree;
};

beforeEach(() => { mockNavigate.mockClear(); Object.keys(mockHandlers).forEach((k) => delete mockHandlers[k]); });

it('opens the memories page and the add page with the event once they are registered', async () => {
  await render();
  global.__blockProps.onSeeAll();
  global.__blockProps.onAdd();
  expect(mockNavigate).toHaveBeenNthCalledWith(1, 'EventMemories', { eventId: 'ev1', event: expect.objectContaining({ id: 'ev1' }) });
  expect(mockNavigate).toHaveBeenNthCalledWith(2, 'AddEventMemory', { eventId: 'ev1', event: expect.objectContaining({ id: 'ev1' }) });
});

it('asks the block to read again after coming back, not on the first focus', async () => {
  const tree = await render();
  await act(async () => { await fire('focus'); });
  expect(global.__blockProps.refreshKey).toBe(0);
  await act(async () => { await fire('blur'); });
  await act(async () => { await fire('focus'); });
  expect(global.__blockProps.refreshKey).toBe(1);
  tree.unmount();
});
