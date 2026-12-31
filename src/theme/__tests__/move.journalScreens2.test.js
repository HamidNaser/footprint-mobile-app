/**
 * 059 T013 (part 2): the story backlog, import, undated photos and interview screens follow the look.
 * Drawn on White and on Dark and scanned (see move.journalComponents.test.js for what the scan checks).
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
jest.mock('@react-navigation/native', () => {
  const R = require('react');
  return {
    useFocusEffect: (effect) => R.useEffect(effect, [effect]),
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn(), addListener: jest.fn(() => () => {}) }),
    useRoute: () => ({ params: { place: { id: 'swansea', name: 'Swansea' } } }),
  };
});
jest.mock('../../api/StoryBacklogApi', () => ({
  __esModule: true,
  getStoryBacklog: jest.fn(async () => ({
    count: 3, skippedCount: 1, latestImportId: 'imp1', next: null,
    places: [
      { placeId: 'p1', placeName: 'Toronto', memories: [{ entryId: 'a', journalId: 'j1', placeName: 'Toronto', date: '2019-06-14', datePrecision: 'day', photoCount: 22, thumbnailUrl: 'https://cdn/a' }] },
    ],
    skipped: [{ entryId: 's', journalId: 'j1', placeName: 'Montreal', date: '2021-07-03', datePrecision: 'day', photoCount: 17, thumbnailUrl: 'https://cdn/s' }],
  })),
  skipStory: jest.fn(), unskipStory: jest.fn(),
}));
jest.mock('../../services/openMemoryToWrite', () => ({ __esModule: true, openMemoryToWrite: jest.fn(), default: jest.fn() }));
jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getAssetsAsync: jest.fn(async () => ({ assets: [], totalCount: 12, hasNextPage: false, endCursor: null })),
  getAssetInfoAsync: jest.fn(async () => ({})),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAssetInfoAsync: jest.fn(async () => ({})),
  getAssetsAsync: jest.fn(async () => ({ assets: [] })),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  MediaTypeOptions: { All: 'All', Images: 'Images' },
}));
jest.mock('../../api/MediaApi', () => ({ __esModule: true, default: { uploadMedia: jest.fn() }, MediaApi: {} }));
jest.mock('../../api/ImportApi', () => ({
  __esModule: true,
  default: { createBatch: jest.fn(), registerPhotos: jest.fn(), finalizeBatch: jest.fn(), listBatches: jest.fn(), listBatchPhotos: jest.fn() },
}));
jest.mock('../../api/JournalApi', () => ({ __esModule: true, default: { listJournals: jest.fn(async () => [{ id: 'j1', name: 'Family' }]) } }));
jest.mock('../../api/HoldingAreaApi', () => ({
  __esModule: true,
  default: {
    listUndated: jest.fn(async () => ({
      photos: [
        { mediaId: 'm1', url: 'https://cdn/m1', thumbnailUrl: null, originalFileName: 'IMG_1.HEIC', rawLat: null, rawLng: null, importBatchId: 'b1' },
        { mediaId: 'm2', url: 'https://cdn/m2', thumbnailUrl: null, originalFileName: 'IMG_2.HEIC', rawLat: null, rawLng: null, importBatchId: 'b1' },
      ],
      total: 2, locationHints: [], hasMore: false, nextCursor: null,
    })),
    groupUndated: jest.fn(),
  },
}));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../services/DatabaseService', () => ({ __esModule: true, default: { savePhotoMetadata: jest.fn(), confirmPhotoMetadata: jest.fn() } }));
jest.mock('../../utils/resolveImportJournal', () => ({ resolveImportJournal: jest.fn(async () => ({ id: 'j1', name: 'Family', created: false })) }));
jest.mock('../../utils/contentHash', () => ({ contentHash: jest.fn() }));
jest.mock('../../api/PeopleApi', () => {
  const getPeopleSettings = jest.fn(async () => ({ enabled: true }));
  const setPeopleEnabled = jest.fn();
  return { __esModule: true, getPeopleSettings, setPeopleEnabled, default: { getPeopleSettings, setPeopleEnabled } };
});
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me', name: 'Nadia' }, accessToken: 't' }) }));
jest.mock('../../api/PlacesApi', () => ({
  startInterview: jest.fn(async () => ({ id: 'iv1', questions: [], answers: {} })),
  updateInterview: jest.fn(),
  completeInterview: jest.fn(),
  isEntryId: (v) => typeof v === 'string' && /^[0-9a-f]{24}$/i.test(v),
}));
jest.mock('../../hooks/useAskablePeople', () => ({ useAskablePeople: jest.fn(() => ({ people: [{ id: 'p1', name: 'Huda' }], loading: false })) }));

import React from 'react';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import StoryBacklogScreen from '../../screens/StoryBacklogScreen';
import ImportScreen from '../../screens/ImportScreen';
import { ImportRunProvider } from '../../context/ImportRunContext';
import UndatedPhotosScreen from '../../screens/UndatedPhotosScreen';
import InterviewModeScreen from '../../screens/InterviewModeScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;
const nav = { goBack: () => {}, navigate: () => {}, setOptions: () => {}, addListener: () => () => {} };

const CASES = {
  StoryBacklogScreen: () => <StoryBacklogScreen navigation={nav} />,
  // 080 T045: the screen reads the run from ImportRunContext, mounted above it in App.js.
  ImportScreen: () => <ImportRunProvider><ImportScreen navigation={nav} /></ImportRunProvider>,
  UndatedPhotosScreen: () => <UndatedPhotosScreen navigation={nav} route={{ params: {} }} />,
  InterviewModeScreen: () => <InterviewModeScreen />,
};

async function draw(name, look) {
  const tree = await renderLook(CASES[name](), look);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
  return tree;
}

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'))).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    expect(found.texts.length + found.icons.length + found.inputs.length).toBeGreaterThan(0);
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found, ['#000000', 'rgba(0,0,0,0.5)'])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .forEach((c) => expect(values.has(norm(c))).toBe(true));
  });
});

describe('the pages', () => {
  it('Story backlog: White page is #f2f6ff, Dark is the Dark story tint', async () => {
    const white = scan(await draw('StoryBacklogScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f2f6ff');
    const dark = scan(await draw('StoryBacklogScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.storyTint));
    expect(dark).not.toContain('#f2f6ff');
  });
  it('Import: White page is #f2f2f7, Dark is the Dark page', async () => {
    const white = scan(await draw('ImportScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f2f2f7');
    const dark = scan(await draw('ImportScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.background));
  });
});
