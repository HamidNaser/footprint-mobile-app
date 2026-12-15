/**
 * 049 T015 fix 1 (check): after more than 20 hours away the navigator remounts with the route
 * params it had, so EventDetail mounts again with `event` (the list's copy, with the cover and
 * avatar addresses of that time) in its params. It must still ask the server for the event at
 * mount -- through the focus the navigator fires for a newly mounted, focused screen -- so the
 * addresses it shows are fresh ones. Mounted in a real NavigationContainer from an initial state,
 * exactly as the remount does it.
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


const mockEvent = {
  id: 'ev1', tab: 'my', title: 'Birthday Party', subtitle: '', templateId: 'party',
  coverImage: 'https://cdn/cover.jpg?sig=old',
  date: new Date('2026-12-20T18:00:00Z').toISOString(),
  location: { name: '', address: '', lat: null, lng: null },
  host: { id: 'h1', name: 'Hani Host', avatar: null }, description: '', guests: [], rsvp: null,
};

jest.mock('../../api', () => ({
  EventsApi: {
    isAuthenticated: () => true,
    getEvent: jest.fn(async () => null),
    rsvpEvent: jest.fn(),
    deleteEvent: jest.fn(),
  },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import EventDetailScreen from '../EventDetailScreen';
import { EventsApi } from '../../api';

global.IS_REACT_ACT_ENVIRONMENT = true;

const Stack = createNativeStackNavigator();

it('a remounted EventDetail with the event in its params asks the server for it at mount', async () => {
  EventsApi.getEvent.mockResolvedValue({ ...mockEvent, coverImage: 'https://cdn/cover.jpg?sig=new' });
  const initialState = {
    index: 0,
    routes: [{ key: 'EventDetail-1', name: 'EventDetail', params: { eventId: 'ev1', event: mockEvent } }],
  };
  let tree;
  await act(async () => {
    tree = renderer.create(
      <NavigationContainer initialState={initialState}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="EventDetail" component={EventDetailScreen} />
        </Stack.Navigator>
      </NavigationContainer>,
    );
  });
  await act(async () => {});

  expect(EventsApi.getEvent).toHaveBeenCalledWith('ev1');
  await act(async () => { tree.unmount(); });
});
