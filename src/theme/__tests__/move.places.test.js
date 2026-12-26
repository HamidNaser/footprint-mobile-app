/**
 * 059 T015: Places and the maps follow the look.
 *
 * Every Places screen, sheet and card, and every map marker, frame, caption and control, is drawn
 * inside `<LookProvider initialLook="white">` and `"dark"`. On Dark the whole tree is scanned
 * (`../testing/lookKit`): nothing is drawn at less than 3:1 against what is behind it (a Text with no
 * colour is black, so an unmoved one fails), no White-only surface is left behind and no fill is lost
 * against its panel. On White the same nodes still resolve to White palette values;
 * `whiteUnchanged.test.js` separately checks every colour of every file.
 *
 * Map tiles are not recoloured (FR-011) and are not drawn by jest. What sits ON the tile keeps strong
 * contrast on both looks: map pins and the white ring round a photo marker use `onMedia`, `primary` and
 * the `pin*` roles, which are one value in both palettes, and those are the only White surfaces allowed
 * on Dark below. Marker callouts, map buttons, captions and frames follow the look.
 *
 * The `.web.js` twins are imported by their own path (jest-expo resolves the native file otherwise).
 */
jest.setTimeout(30000);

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
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('react-native-maps', () => {
  const R = require('react');
  const el = (name) => (props) => R.createElement(name, props, props.children);
  const MapView = R.forwardRef((props, ref) => R.createElement('MapView', { ...props, ref: undefined }, props.children));
  return { __esModule: true, default: MapView, Marker: el('Marker'), Callout: el('Callout'), Polyline: el('Polyline'), PROVIDER_GOOGLE: 'google' };
});
jest.mock('@react-navigation/native', () => {
  const R = require('react');
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn(), addListener: jest.fn(() => () => {}) };
  return {
    useFocusEffect: (effect) => R.useEffect(effect, [effect]),
    useNavigation: () => navigation,
    useRoute: () => ({ params: { place: { id: 'niagara', name: 'Niagara Falls', location: { lat: 43.08, lng: -79.07 } } } }),
  };
});
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', name: 'Nadia', avatarUrl: null }, accessToken: 't' }),
}));
// 077: the screen reads places and pictures in one call (getPlacesWithPictures).
jest.mock('../../api/PlacesApi', () => {
  const getPlaces = jest.fn(async () => [{
    id: 'niagara',
    name: 'Niagara Falls',
    subtitle: 'Canada',
    image: null,
    geography: { countryCode: 'CA', country: 'Canada', region: null, city: null },
    status: 'named',
    iWasHere: true,
    photos: [],
    location: { lat: 43.08, lng: -79.07 },
    years: [{
      year: 1994,
      people: [{ userId: 'dad', avatar: null, relations: ['family'], memoryCount: 1 }],
      avatars: [],
      memoryCount: 1,
      hasUntoldStory: true,
    }],
  }]);
  return {
    getPlaces,
    getPlacesWithPictures: jest.fn(async () => ({ places: await getPlaces(), pictures: [] })),
    getPlace: jest.fn(async () => null),
    createMemoryRequest: jest.fn(),
  };
});
jest.mock('../../services/MemoryQuestionsService', () => ({
  getReceivedMemoryQuestions: jest.fn().mockResolvedValue([]),
  updateMemoryQuestion: jest.fn(),
}));
jest.mock('../../hooks/useAskablePeople', () => ({
  useAskablePeople: jest.fn(() => ({
    people: { hasMemoriesHere: [{ id: 'omar', name: 'Omar', avatar: null }], familyAndFriends: [{ id: 'mike', name: 'Mike', avatar: null }] },
    isEmpty: false, isLoading: false, error: null, retry: jest.fn(),
  })),
}));
jest.mock('../../components/media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../components/media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../components/media/MediaPicker', () => ({ pickMedia: jest.fn(), MediaPickerType: { ALL: 'all' } }));
jest.mock('../../components/media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../../services/SettingsService', () => ({
  __esModule: true,
  default: { getOrCreateDefaultJournal: jest.fn(), getTheme: jest.fn(async () => 'white'), addListener: jest.fn(() => () => {}) },
}));
jest.mock('../../api/JournalApi', () => ({ __esModule: true, default: { createEntry: jest.fn() }, JournalApi: {} }));
jest.mock('../../api/MediaApi', () => ({ __esModule: true, default: { uploadMedia: jest.fn() }, MediaApi: { getMedia: jest.fn() } }));
jest.mock('../../services/waitingChanged', () => ({ notifyWaitingChanged: jest.fn(), subscribeWaitingChanged: jest.fn(() => () => {}) }));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../config/web.config', () => ({ getWebBaseUrl: () => 'https://aqrava.com' }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-file-system/legacy', () => ({ cacheDirectory: 'file://cache/', downloadAsync: jest.fn() }));
jest.mock('expo-media-library/legacy', () => ({ requestPermissionsAsync: jest.fn(), saveToLibraryAsync: jest.fn() }));
jest.mock('../../services/LocationService', () => {
  const service = {
    checkPermissions: jest.fn(async () => ({ foreground: 'granted' })),
    requestPermissions: jest.fn(),
    getCurrentLocation: jest.fn(async () => ({ latitude: 48.137, longitude: 11.575 })),
    getRegion: jest.fn(() => ({})),
    reverseGeocode: jest.fn(async () => ({ city: 'Paris', country: 'France', formattedAddress: 'Paris, France' })),
    geocodeAddress: jest.fn(),
  };
  return { __esModule: true, LocationService: service, default: service, PermissionStatus: { GRANTED: 'granted' } };
});
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

import React from 'react';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';

import PlacesScreen from '../../screens/PlacesScreen';
import PlaceMemoryScreen from '../../screens/PlaceMemoryScreen';
import IWasHereIndicator, { IWasHereBadge, VisitCountBadge, VisitYearsPills } from '../../components/places/IWasHereIndicator';
import MemoryCard from '../../components/places/MemoryCard';
import MemoryDetailModal from '../../components/places/MemoryDetailModal';
import MemoryRequestCard from '../../components/places/MemoryRequestCard';
import PlaceDetailsExplorer from '../../components/places/PlaceDetailsExplorer';
import ShareMemorySheet from '../../components/places/ShareMemorySheet';
import ThenNowComparison from '../../components/places/ThenNowComparison';
import YearMemoriesModal from '../../components/places/YearMemoriesModal';
import PlaceGroupHeader from '../../components/places/PlaceGroupHeader';
import { usePlacesColours, usePlacesStyles, placesColours } from '../../components/places/placesTheme';
import { EntryMarker, ClusterMarker, UserMarker } from '../../components/map/EntryMarker';
import * as EntryMarkerWeb from '../../components/map/EntryMarker.web';
import { JournalMapView } from '../../components/map/JournalMapView';
import * as JournalMapViewWeb from '../../components/map/JournalMapView.web';
import { LocationPicker, LocationDisplay } from '../../components/map/LocationPicker';
import * as LocationPickerWeb from '../../components/map/LocationPicker.web';
import MemoryRouteMap from '../../components/map/MemoryRouteMap';
import MemoryRouteMapWeb from '../../components/map/MemoryRouteMap.web';
import NumberedPin, { PIN_COLOURS, pinColour } from '../../components/map/NumberedPin';
import * as NumberedPinWeb from '../../components/map/NumberedPin.web';
import PlaceMapPreview from '../../components/map/PlaceMapPreview';
import PlaceMapPreviewWeb from '../../components/map/PlaceMapPreview.web';

global.IS_REACT_ACT_ENVIRONMENT = true;

const author = (relationship) => ({ id: `u-${relationship}`, name: 'Sam', firstName: 'Sam', relationship, avatar: 'https://cdn/a.png' });
const memory = (over = {}) => ({
  id: 'm1', entryId: 'm1', author: author('cousin'), media: [{ id: 'media-1', uri: 'https://cdn/1' }, { id: 'media-2', uri: 'https://cdn/2' }],
  caption: 'A day at the lake', year: 2019, date: '2019-06-01', isCurrentUser: false, hasStory: true, storyPrompt: 'Tell us more', ...over,
});
const own = memory({ id: 'm2', entryId: 'm2', author: { id: 'me', name: 'Nadia', firstName: 'Nadia', relationship: 'self', avatar: null }, isCurrentUser: true });
const place = {
  id: 'niagara', name: 'Niagara Falls', location: { lat: 43.08, lng: -79.07 },
  years: [{ year: 2019, memories: [memory(), own], people: [{ userId: 'u1', avatar: null }] }, { year: 1994, memories: [memory({ id: 'm3', entryId: 'm3', year: 1994 })] }],
};
const entryWithLocation = {
  id: 'e1', createdAt: '2026-01-01T00:00:00Z', location: { lat: 1, lng: 2, name: 'Marienplatz' },
  contentBlocks: [{ type: 'text', content: 'hi' }],
};
const routeEntry = {
  contentBlocks: [
    { type: 'text', content: 'got the bus', capturedAt: null, location: { lat: 51.5001, lng: -0.1401 } },
    { type: 'photos', media: [{ id: 'p1', capturedAt: null, location: { lat: 51.501, lng: -0.1401 } }] },
    { type: 'text', content: 'no place', capturedAt: null, location: null },
  ],
};

function PlacesColoursProbe() {
  const c = usePlacesColours();
  const s = usePlacesStyles();
  const R = require('react');
  const { View, Text } = require('react-native');
  return R.createElement(View, { style: { backgroundColor: c.SURFACE_COLOR } },
    R.createElement(View, { style: s.memoryBadge }, R.createElement(Text, { style: s.memoryBadgeText }, '3')),
    R.createElement(Text, { style: { color: c.TEXT_COLOR } }, 'text'),
    R.createElement(Text, { style: { color: c.TEXT_MUTED } }, 'muted'),
    R.createElement(Text, { style: { color: c.PRIMARY_TEXT } }, 'link'));
}

// `mapSurfaces`: White that is meant to stay White on Dark because it is drawn on a map tile.
const MAP_WHITE = ['#ffffff'];
const CASES = {
  PlacesScreen: { el: () => <PlacesScreen />, settle: 4 },
  PlaceMemoryScreen: { el: () => <PlaceMemoryScreen />, settle: 2 },
  IWasHereIndicator: {
    el: () => (<>
      <IWasHereIndicator isHere years={[2019, 2020]} visitCount={2} />
      <IWasHereBadge />
      <VisitCountBadge count={3} />
      <VisitYearsPills years={[2019, 2020, 2021, 2022]} />
    </>),
  },
  'MemoryCard (default, with a relationship)': { el: () => <MemoryCard memory={memory()} onPress={() => {}} onAskAbout={() => {}} /> },
  'MemoryCard (own memory)': { el: () => <MemoryCard memory={own} onPress={() => {}} /> },
  'MemoryCard (compact)': { el: () => <MemoryCard memory={memory({ author: author('grandmother') })} variant="compact" onPress={() => {}} /> },
  'MemoryCard (grid)': { el: () => <MemoryCard memory={memory({ author: author('uncle') })} variant="grid" onPress={() => {}} /> },
  'MemoryDetailModal': { el: () => <MemoryDetailModal memory={memory({ author: author('father') })} place={{ name: 'Amman' }} placeMemories={[memory(), memory({ id: 'm9', year: 2010 })]} onClose={() => {}} /> },
  'MemoryDetailModal (own)': { el: () => <MemoryDetailModal memory={own} place={{ name: 'Amman' }} onClose={() => {}} onDeleteStory={() => {}} /> },
  MemoryRequestCard: { el: () => <MemoryRequestCard visible place={place} onClose={() => {}} /> },
  PlaceDetailsExplorer: { el: () => <PlaceDetailsExplorer memories={[memory(), own, memory({ id: 'm4', year: 2015, author: author('friend') })]} selectedPeopleIds={['u-cousin']} onSelectPeople={() => {}} onOpenMemory={() => {}} /> },
  // The Twitter share circle is white on #1da1f2 (2.8:1) today and keeps both, a brand colour.
  ShareMemorySheet: { el: () => <ShareMemorySheet visible memory={memory()} onClose={() => {}} onThenNow={() => {}} />, sameAsWhite: ['share-social'] },
  ThenNowComparison: { el: () => <ThenNowComparison thenMemory={memory({ year: 1994 })} nowMemory={memory({ id: 'm5', year: 2022 })} placeName="Niagara" onClose={() => {}} onShare={() => {}} />, allowed: ['#000000', 'rgba(0,0,0,0.7)', '#ffffff'] },
  YearMemoriesModal: { el: () => <YearMemoriesModal visible place={place} year={2019} onClose={() => {}} onAddMemory={() => {}} onStartInterview={() => {}} /> },
  PlaceGroupHeader: { el: () => (<><PlaceGroupHeader name="Canada" count={4} level={0} expanded onPress={() => {}} /><PlaceGroupHeader name="Ontario" count={1} level={1} /></>) },
  'placesTheme (colours and badge)': { el: () => <PlacesColoursProbe /> },
  // Maps: tiles are not drawn here. The photo marker keeps its white ring/plate over the tile.
  'EntryMarker (photo, callout)': { el: () => <EntryMarker entry={{ ...entryWithLocation, contentBlocks: [{ type: 'photos', media: [{ id: 'm1', thumbnailUrl: 'https://cdn/t' }] }] }} />, allowed: MAP_WHITE },
  'EntryMarker (icon, cluster, user)': { el: () => (<><EntryMarker entry={entryWithLocation} /><ClusterMarker count={3} coordinate={{ latitude: 1, longitude: 2 }} /><UserMarker coordinate={{ latitude: 1, longitude: 2 }} /></>), allowed: MAP_WHITE },
  JournalMapView: { el: () => <JournalMapView entries={[entryWithLocation]} />, allowed: MAP_WHITE },
  LocationPicker: { el: () => <LocationPicker visible title="Pick" initialLocation={{ latitude: 48.1, longitude: 11.5 }} onClose={() => {}} onSelect={() => {}} />, allowed: MAP_WHITE, settle: 4 },
  LocationDisplay: { el: () => <><LocationDisplay location={{ name: 'Paris', city: 'Paris' }} onPress={() => {}} onRemove={() => {}} /><LocationDisplay location={null} onPress={() => {}} /></> },
  MemoryRouteMap: { el: () => <MemoryRouteMap entry={routeEntry} />, allowed: MAP_WHITE },
  NumberedPin: { el: () => (<><NumberedPin numbers={[1]} kind="text" lat={1} lng={2} /><NumberedPin numbers={[2, 3]} kind="audio" lat={1} lng={2} /><NumberedPin numbers={[4]} kind="photo" lat={1} lng={2} /><NumberedPin numbers={[5]} kind="video" lat={1} lng={2} /><NumberedPin numbers={[6]} kind="mystery" lat={1} lng={2} /></>), allowed: MAP_WHITE },
  // The pin is drawn on the map tile (kept strong on both looks); jest draws the frame behind it.
  PlaceMapPreview: { el: () => <PlaceMapPreview lat={43.08} lng={-79.07} />, sameAsWhite: ['location'] },
  // Web twins
  'EntryMarker.web': { el: () => (<><EntryMarkerWeb.EntryMarker entry={entryWithLocation} /><EntryMarkerWeb.ClusterMarker count={3} /><EntryMarkerWeb.UserMarker /></>) },
  // The empty-map placeholder icon is a faint decoration, fainter still on White (#c7c7cc on #f5f5f7).
  'JournalMapView.web': { el: () => <JournalMapViewWeb.JournalMapView entries={[]} />, sameAsWhite: ['map-outline'] },
  'LocationPicker.web': { el: () => (<><LocationPickerWeb.LocationPicker visible title="Pick" onClose={() => {}} onSelect={() => {}} /><LocationPickerWeb.LocationDisplay location={{ name: 'Paris' }} onPress={() => {}} onRemove={() => {}} /></>) },
  'MemoryRouteMap.web': { el: () => <MemoryRouteMapWeb entry={routeEntry} /> },
  'NumberedPin.web': { el: () => <NumberedPinWeb.default numbers={[1]} kind="text" lat={1} lng={2} /> },
  'PlaceMapPreview.web': { el: () => <PlaceMapPreviewWeb lat={43.08} lng={-79.07} /> },
};

async function draw(name, look) {
  const tree = await renderLook(CASES[name].el(), look);
  for (let i = 0; i < (CASES[name].settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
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
    expect(unreadable(found).filter((m) => !(CASES[name].sameAsWhite || []).some((k) => m.includes(k)))).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found, ['#000000', 'rgba(0,0,0,0.5)', ...allowed])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    expect(white.icons.length).toBe(dark.icons.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    // `${p.primary}20` (the chosen visibility chip) is a role plus an alpha, not a role.
    values.add('#4361ee20'); values.add('#4361ee15');
    const strays = [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      // A person's avatar colours (hsl, made from their name) are theirs and stay (FR-011).
      .filter((c) => !values.has(norm(c)) && !/^hsl\(/.test(c));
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
    // The web pin draws nothing by design; the web marker twins draw bare views with no colour.
    expect(quiet.filter((n) => !['NumberedPin.web', 'EntryMarker.web'].includes(n))).toEqual([]);
  });

  it('the places theme is the palette: White is today, Dark is the Dark roles', () => {
    expect(placesColours(palettes.white)).toEqual({
      PRIMARY_COLOR: '#4361ee', PRIMARY_TEXT: '#4361ee', SURFACE_COLOR: '#ffffff', TEXT_COLOR: '#333333',
      TEXT_MUTED: '#666666', BORDER_COLOR: '#e0e0e0', BACKGROUND_COLOR: '#f0f4ff',
      // 079 T035: the city tray's colour, the one role 079 adds (placesTray), on purpose; final-review
      // fix: White #ffffff (was #f2f7ff, 1.02:1 on the panel), so the tray shows.
      TRAY_COLOR: '#ffffff',
    });
    expect(placesColours(palettes.dark).SURFACE_COLOR).toBe(palettes.dark.surface);
    expect(placesColours(palettes.dark).PRIMARY_TEXT).toBe(palettes.dark.primaryText);
  });

  it('Places page: White is #f0f4ff, Dark is the Dark page', async () => {
    const white = scan(await draw('PlacesScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f0f4ff');
    await unmountAll();
    const dark = scan(await draw('PlacesScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.backgroundBlue));
    expect(dark).not.toContain('#f0f4ff');
  });

  it('the pin colours are the same on both looks (a pin sits on the map tile)', () => {
    ['text', 'audio', 'photo', 'video'].forEach((kind) => expect(pinColour(kind)).toBe(PIN_COLOURS[kind]));
    expect(PIN_COLOURS).toEqual({ text: '#4361ee', audio: '#8e44ad', photo: '#2f9e6e', video: '#c27c0e' });
    expect(pinColour('mystery')).toBe('#8e8e93');
    ['primary', 'pinAudio', 'pinPhoto', 'pinVideo', 'pinUnknown', 'onMedia'].forEach((role) => expect(palettes.dark[role]).toBe(palettes.white[role]));
  });

  it('the marker callout follows the look: a panel on Dark, white on White', async () => {
    const dark = scan(await draw('EntryMarker (photo, callout)', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.surface));
    await unmountAll();
    const white = scan(await draw('EntryMarker (photo, callout)', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#ffffff');
  });
});
