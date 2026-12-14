/**
 * 055 T013, User Story 3 item 5 — a signed-in person with no photo sees their initials, never a
 * stranger's face. `EventDetailScreen` shows other people too (the host, and every guest), and
 * every one of them is in scope here, not only the signed-in person: the host avatar and the
 * guest-list rows both drew a plain `Image` falling back to a lego portrait from randomuser.me
 * (`FALLBACK_AVATAR`) whenever a person had no photo. Both now use `components/Avatar`.
 *
 * React Native's `Modal` keeps its children in the render tree regardless of its `visible` prop
 * (visibility is native presentation, not a mount/unmount), so the guest-list modal's rows are
 * reachable here without first tapping the Guests card open.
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

const mockEvent = {
  id: 'ev1',
  tab: 'my',
  title: 'Birthday Party',
  subtitle: '',
  templateId: 'party',
  coverImage: 'https://cdn/cover.jpg',
  date: new Date('2026-12-20T18:00:00Z').toISOString(),
  location: { name: '', address: '', lat: null, lng: null },
  host: { id: 'h1', name: 'Hani Host', avatar: null },
  description: '',
  guests: [
    { id: 'g1', name: 'Gina Guest', avatar: null, status: 'going' },
    { id: 'g2', name: 'Oscar Guest', avatar: 'https://cdn/oscar.jpg', status: 'invited' },
  ],
  rsvp: null,
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => () => {}) }),
  useRoute: () => ({ params: { eventId: mockEvent.id, event: mockEvent } }),
}));

jest.mock('../../api', () => ({
  EventsApi: {
    isAuthenticated: () => false,
    getEvent: jest.fn(),
    rsvpEvent: jest.fn(),
    deleteEvent: jest.fn(),
  },
}));

import React from 'react';
import { Image } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import EventDetailScreen from '../EventDetailScreen';
import Avatar from '../../components/Avatar';

global.IS_REACT_ACT_ENVIRONMENT = true;

// `Avatar` is a plain `memo(...)` component. React gives a simple memo component's fiber the
// inner render function as its type, so `findAllByType` needs the inner function.
const AvatarType = Avatar.type ?? Avatar;

const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<EventDetailScreen />);
  });
  return tree;
};

describe('the host and every guest get components/Avatar, not a stranger photo (055 T013)', () => {
  it('draws the host with initials when there is no photo', async () => {
    const tree = await render();
    const host = tree.root.findAllByType(AvatarType).find((node) => node.props.name === 'Hani Host');
    expect(host).toBeDefined();
    expect(host.props.src).toBeFalsy();
  });

  it('draws a guest with no photo as initials, and a guest with a real photo with it', async () => {
    const tree = await render();

    const gina = tree.root.findAllByType(AvatarType).find((node) => node.props.name === 'Gina Guest');
    expect(gina).toBeDefined();
    expect(gina.props.src).toBeFalsy();

    const oscar = tree.root.findAllByType(AvatarType).find((node) => node.props.name === 'Oscar Guest');
    expect(oscar).toBeDefined();
    expect(oscar.props.src).toBe('https://cdn/oscar.jpg');
  });

  it('never falls back to the old lego-portrait stranger photo, for the host or any guest', async () => {
    const tree = await render();
    const uris = tree.root.findAllByType(Image).map((img) => img.props.source?.uri).filter(Boolean);
    expect(uris.some((uri) => uri.includes('randomuser.me'))).toBe(false);
  });
});
