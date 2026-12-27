// 096 T009 (FR-001, SC-001, US1-1): the Events stub plugs New Events in (084 `phone-plug-in.md`).
// The registry holds { Screen, Preview } and no routes; the wrapped Events screen draws New only
// when the saved choice is New, today's screen (round "+" included) for no choice, Classic, an
// unknown or an unreadable one, and nothing while the choice is still being read. New has no
// add-capture button.
jest.setTimeout(30000);

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

// Native modules the Classic screen's barrel chain reaches (as EventsScreen.route.test.js stubs them).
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
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(T, { testID: `icon-${name}`, style: { color: 'black' } }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useFocusEffect: () => {},
}));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1', name: 'Hana' } }) }));
jest.mock('../../../hooks/useEvents', () => ({
  useEvents: () => ({ events: [], isLoading: false, error: null, refresh: jest.fn() }),
}));

const { ScreenStylesService } = require('../../../services/ScreenStylesService');
const events = require('../../screens/events').default;
const EventsScreen = require('../../../screens/EventsScreen').default;
const NewEventsScreen = require('../NewEventsScreen').default;
const NewEventsPreview = require('../NewEventsPreview').default;
const { getNewScreen, getStackRoutes } = require('../../registry');
const { withScreenStyle } = require('../../withScreenStyle');

global.IS_REACT_ACT_ENVIRONMENT = true;

const EventsRoot = withScreenStyle('events', EventsScreen);
let tree;
const mount = async () => {
  await act(async () => { tree = renderer.create(<EventsRoot navigation={{ navigate: jest.fn(), goBack: jest.fn() }} route={{ params: {} }} />); });
  return tree;
};
const newShown = () => tree.root.findAllByType(NewEventsScreen).length > 0;
const classicShown = () => tree.root.findAllByType(EventsScreen).length > 0;
const plus = () => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'icon-add');

afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the Events stub', () => {
  it('is { Screen, Preview } with no routes, and the registry holds it', () => {
    expect(events.Screen).toBe(NewEventsScreen);
    expect(events.Preview).toBe(NewEventsPreview);
    expect(events.routes).toBeUndefined();
    expect(getNewScreen('events')).toBe(events);
    expect(getStackRoutes('events')).toEqual([]);
  });
});

describe('which screen Events draws', () => {
  beforeEach(() => { ScreenStylesService.isLoaded.mockImplementation(() => true); });
  afterEach(() => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
    ScreenStylesService.isLoaded.mockImplementation(() => true);
  });

  it('New: the New screen, no round "+" and no add-capture button', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((o, id) => (o === 'u-1' && id === 'events' ? 'new' : 'classic'));
    await mount();
    expect(newShown()).toBe(true);
    expect(classicShown()).toBe(false);
    expect(plus()).toHaveLength(0);
    expect(tree.root.findAll((n) => n.props.testID === 'capture-fab')).toHaveLength(0);
  });

  it.each([['classic'], [undefined], [null], ['fancy'], [42], [{}]])('choice %p: today\'s screen with its round "+"', async (choice) => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => choice);
    await mount();
    expect(classicShown()).toBe(true);
    expect(newShown()).toBe(false);
    expect(plus().length).toBeGreaterThan(0);
  });

  it('New for another screen only: Events stays Classic', async () => {
    ScreenStylesService.getCachedScreenStyle.mockImplementation((o, id) => (id === 'friends' ? 'new' : 'classic'));
    await mount();
    expect(classicShown()).toBe(true);
  });

  it('while the saved choice is still being read: nothing', async () => {
    ScreenStylesService.isLoaded.mockImplementation(() => false);
    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'new');
    await mount();
    expect(tree.root.findAllByType(Text)).toHaveLength(0);
  });
});
