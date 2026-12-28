/**
 * The pinned timezone, checked rather than trusted.
 *
 * `jest.config.js` puts `TZ` in the environment of the process that starts jest, so every worker
 * is born with it (see that file for why anywhere later does not work). This runs in each
 * worker, before any test file's own module code, and asserts that the zone which was *asked
 * for* is the zone V8 is actually in.
 *
 * It exists because the failure mode this guards against is silent and convincing: a pin that
 * does nothing leaves a suite running in the machine's own zone, and a zone-sensitive suite then
 * passes or fails on where the machine happens to be rather than on the code. That is exactly how
 * six test files came to carry an inert `process.env.TZ` pin for months, and how feature 036's
 * three suites passed on a laptop in `America/Chicago` while failing on a UTC runner. A loud
 * failure here costs one clear message; a quiet one costs a day.
 *
 * Deliberately zone-agnostic: it compares against whatever was requested, so
 * `scripts/test-tz.mjs`'s `UTC` and `Pacific/Auckland` runs satisfy it too.
 *
 * ## An unset `TZ` is itself the failure, so it throws too
 *
 * `jest.config.js` *guarantees* `TZ` is in the environment -- its first statement is
 * `process.env.TZ = process.env.TZ || 'America/Los_Angeles'`, and jest reads that file in the
 * main process before any worker spawns. So by the time this line runs, `TZ` can only be unset if
 * the pin was removed or bypassed: the line deleted or reordered, the config moved (back into
 * `package.json`, or to a `jest.config.ts` that jest prefers), or jest started by something that
 * never loads the config at all. Every one of those silently restores the original defect -- the
 * suite running in whatever zone the machine happens to be in -- which is the one thing this file
 * exists to abolish.
 *
 * This guard was first written as `if (requestedZone) { ... }`, which would have skipped itself
 * entirely under exactly that condition: before the config pin existed, `TZ` was never in the
 * environment at all. A guard that disables itself in the failure state it guards against is not a
 * guard. Hence the throw below: the config pin and this check only catch the bug together.
 */
const requestedZone = process.env.TZ;
if (!requestedZone) {
  throw new Error(
    'TZ is not set in this process\'s environment. jest.config.js must put it there before any '
    + 'worker spawns, so an unset TZ means that pin was removed, reordered or bypassed (config '
    + 'moved back into package.json, or a jest.config.ts taking precedence). Without it the suite '
    + 'runs in whatever zone the machine happens to be in, and the zone-sensitive suites pass or '
    + 'fail on geography rather than on the code. See jest.config.js.',
  );
}

// `UTC` is reported back under several names depending on the platform's ICU data, and they
// are the same zone -- the comparison must not fail on an alias.
const UTC_ALIASES = ['utc', 'gmt', 'etc/utc', 'etc/gmt', 'universal', 'zulu', 'z'];
const normaliseZone = (zone) => {
  const lower = String(zone).toLowerCase();
  return UTC_ALIASES.includes(lower) ? 'utc' : lower;
};

const actualZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

if (normaliseZone(actualZone) !== normaliseZone(requestedZone)) {
  throw new Error(
    `Test timezone pin did not take effect: TZ asked for "${requestedZone}" but V8 resolved `
    + `"${actualZone}". TZ must be in this process's environment at spawn (jest.config.js), `
    + 'not assigned from inside a test file -- jest\'s sandboxed process.env never reaches '
    + 'Node\'s real environment store, so such an assignment is silently inert. See '
    + 'jest.config.js.',
  );
}

/**
 * Shared jest setup.
 *
 * `MediaApi` reaches ApiClient -> AsyncStorage, which cannot load under jest. Since 007 the
 * display-copy hook calls `MediaApi.retry`, so every suite that renders a media tile pulled it
 * in. Mock it here once instead of in each suite. A suite that tests MediaApi itself opts out
 * with `jest.unmock('<path>/api/MediaApi')`; a suite may still declare its own `jest.mock`.
 */
jest.mock('./src/api/MediaApi', () => {
  const api = { retry: jest.fn(), status: jest.fn() };
  return { __esModule: true, MediaApi: api, default: api };
});

/**
 * `ScreenStylesService` (082), stubbed to "no saved style, nothing to fetch".
 *
 * The Places screen asks it for the account's style every time it gains focus. Unstubbed, that
 * reaches ApiClient -> NetInfo, whose native module is absent under jest, and it fails an
 * unrelated test after it has finished. Every PlacesScreen suite written before 082 would need
 * the same stub, so it lives here once. A suite that tests the service, or the screen's use of
 * it, opts out with `jest.unmock('<path>/services/ScreenStylesService')`.
 */
jest.mock('./src/services/ScreenStylesService', () => {
  const service = {
    getCachedPlacesStyle: jest.fn(() => 'classic'),
    getCachedScreenStyle: jest.fn(() => 'classic'),
    isLoaded: jest.fn(() => true),
    saveScreenStyle: jest.fn(async (_owner, _screen, value) => value),
    loadCached: jest.fn(async () => {}),
    fetchPlacesStyle: jest.fn(async () => 'classic'),
    savePlacesStyle: jest.fn(async (_owner, style) => style),
    addListener: jest.fn(() => () => {}),
    clear: jest.fn(async () => {}),
  };
  return {
    __esModule: true,
    STYLE_CACHE_KEY: '@footprint/screen_styles',
    PLACES_STYLES: { CLASSIC: 'classic', TREE: 'tree', CARDS: 'cards' },
    DEFAULT_PLACES_STYLE: 'classic',
    SCREEN_IDS: ['home', 'journal', 'family', 'friends', 'timeline', 'events'],
    normalizePlacesStyle: (v) => (['classic', 'tree', 'cards'].includes(v) ? v : 'classic'),
    ScreenStylesService: service,
    default: service,
  };
});

/**
 * `CoverColourService` (084), stubbed to "no cached colour, nothing to fetch", for the same reason
 * as `ScreenStylesService` above: a screen with a New style asks it for the cover colour, and
 * unstubbed that reaches LookService -> ApiClient -> NetInfo, absent under jest. A suite that tests
 * the service, or a screen's use of it, opts out with `jest.unmock('<path>/services/CoverColourService')`.
 */
jest.mock('./src/services/CoverColourService', () => {
  const service = {
    isLoaded: jest.fn(() => true),
    getCachedColour: jest.fn(() => null),
    loadCached: jest.fn(async () => {}),
    refresh: jest.fn(async () => null),
    addListener: jest.fn(() => () => {}),
    clear: jest.fn(async () => {}),
  };
  return {
    __esModule: true,
    COVER_COLOUR_CACHE_KEY: '@footprint/cover_colour',
    CoverColourService: service,
    default: service,
  };
});

/**
 * `scriptFont` (084 T010), stubbed so importing `App.js` (which calls `loadScriptFont()` at load)
 * never reaches the native `expo-font` module, absent under jest. The family reads as not loaded.
 * `src/theme/__tests__/scriptFont.test.js` opts out with `jest.unmock('../scriptFont')`.
 */
jest.mock('./src/theme/scriptFont', () => ({
  __esModule: true,
  SCRIPT_FONT_FAMILY: 'DancingScript',
  loadScriptFont: jest.fn(() => Promise.resolve()),
  useScriptFont: () => undefined,
  default: () => undefined,
}));

/**
 * `react-native-maps`, for the same reason and in the same spirit.
 *
 * It is native-only: importing it under jest reaches `TurboModuleRegistry.getEnforcing` and
 * throws `'RNMapsAirModule' could not be found`, which fails the whole suite at import time
 * rather than in a test. Since 013 T050 `JournalEntryCard` renders `MemoryRouteMap`
 * ("Where this happened"), so **every** suite that renders a Journal card -- or reads a file
 * that imports one -- now pulls the module in: `JournalEntryCard.share.test.js`,
 * `JournalEntryCard.media.test.js` and `derivativeSurfaces.test.js` all did the moment the map
 * went into the card. Stubbed here once rather than in each of them, and in each of the ones
 * that come after.
 *
 * Only the exports this app actually imports are stubbed (`MapView` as the default, `Marker`,
 * `Callout`, `Polyline`, `PROVIDER_GOOGLE`); anything else should fail loudly rather than
 * resolve to a silent stub. A suite that needs the props a map or a marker received -- the map
 * tests, which assert on them -- declares its own `jest.mock` as before, and that wins.
 */
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Stub = (props) => React.createElement(View, props, props.children);
  return {
    __esModule: true,
    default: Stub,
    MapView: Stub,
    Marker: Stub,
    Callout: Stub,
    Polyline: Stub,
    PROVIDER_GOOGLE: 'google',
  };
});

/**
 * `expo-audio`, for the third time and the same reason.
 *
 * It **cannot be imported under jest at all**: `ExpoAudio.ts` reaches
 * `AudioModule.AudioPlayer.prototype` at module scope to shim `replace`, and outside a native
 * runtime `AudioModule.AudioPlayer` is undefined -- so the suite dies at *import* time with
 * "Cannot read properties of undefined (reading 'prototype')", before any test runs. Until now
 * the files importing it were leaf components that each suite stubbed by name
 * (`jest.mock('../../media/AudioPlayer', ...)`). Since 013 T054 `VoicePlayer` is in
 * `JournalEntryCard` (the voice pill) and in `PieceList` (the capture screen's audio rows), so
 * **every** suite that renders a Journal card or the capture screen now pulls `expo-audio` in,
 * as do the suites that merely import a file that imports one. Stubbed here once rather than in
 * each of them, and in each of the ones that come after.
 *
 * Only the exports this app actually imports are stubbed, so anything else fails loudly rather
 * than resolving to a silent stub. The player is idle and does nothing: a suite that drives
 * playback or recording -- `VoicePlayer.test.js`, `VoiceRecorderBar.test.js` -- declares its own
 * `jest.mock`, and that wins.
 */
/**
 * `expo-video`, for the fourth time and the same reason.
 *
 * Importing it under jest reaches `VideoPlayer.tsx`'s own module-scope code outside a native
 * runtime and throws "Cannot read properties of undefined (reading 'prototype')" -- at *import*
 * time, before any test runs, exactly like `expo-audio` above. Until 033 T022 the files pulling
 * it in were screens that each already declared their own `jest.mock('expo-video', ...)`
 * (`JournalScreen.*`, `PersonJournalScreen.*`, `EventsScreen.*`, `HomeScreen.test.js`, and
 * others). T022 put `FullScreenMediaViewer` (which imports `expo-video`) behind `YearMedia.js`,
 * which `TimelineScreen.js` already imports unconditionally -- so every suite that renders the
 * Timeline screen now pulls `expo-video` in too, whether or not it ever opens the viewer.
 * Stubbed here once rather than in each of them.
 *
 * The same inert shape the per-suite mocks already use: nothing plays, nothing throws. A suite
 * that drives real playback declares its own `jest.mock('expo-video', ...)`, and that wins.
 */
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => React.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});

jest.mock('expo-audio', () => {
  const { useMemo } = require('react');

  const IDLE_STATUS = {
    id: 'stub-player',
    playing: false,
    currentTime: 0,
    duration: 0,
    isLoaded: false,
    didJustFinish: false,
    isBuffering: false,
    error: null,
  };

  const makePlayer = () => ({
    id: 'stub-player',
    playing: false,
    currentTime: 0,
    duration: 0,
    currentStatus: IDLE_STATUS,
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(async () => {}),
    replace: jest.fn(),
    remove: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
    removeListener: jest.fn(),
  });

  const makeRecorder = () => ({
    id: 'stub-recorder',
    uri: null,
    isRecording: false,
    prepareToRecordAsync: jest.fn(async () => {}),
    record: jest.fn(),
    stop: jest.fn(async () => {}),
    pause: jest.fn(),
    getStatus: () => ({
      canRecord: false,
      isRecording: false,
      durationMillis: 0,
      mediaServicesDidReset: false,
    }),
  });

  const granted = { granted: true, status: 'granted', canAskAgain: true, expires: 'never' };

  return {
    AudioQuality: { MIN: 0, LOW: 32, MEDIUM: 64, HIGH: 96, MAX: 127 },
    IOSOutputFormat: { MPEG4AAC: 'aac ' },
    RecordingPresets: { HIGH_QUALITY: {}, LOW_QUALITY: {} },
    setAudioModeAsync: jest.fn(async () => {}),
    setIsAudioActiveAsync: jest.fn(async () => {}),
    requestRecordingPermissionsAsync: jest.fn(async () => granted),
    getRecordingPermissionsAsync: jest.fn(async () => granted),
    createAudioPlayer: jest.fn(() => makePlayer()),
    useAudioPlayer: () => useMemo(makePlayer, []),
    useAudioPlayerStatus: () => IDLE_STATUS,
    useAudioRecorder: () => useMemo(makeRecorder, []),
    useAudioRecorderState: () => ({
      canRecord: false,
      isRecording: false,
      durationMillis: 0,
      mediaServicesDidReset: false,
    }),
  };
});

// 048 T027: a block clears the saved family tree (useFamilyTree's AsyncStorage copy), so screens that
// reach that hook import the native module. The package's own in-memory mock stands in; a suite that
// mocks AsyncStorage itself overrides this.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

/**
 * `expo-secure-store`, virtual.
 *
 * Feature 074 US5 (T048/T049): FR-012 moves the phone's sign-in into the phone's protected
 * storage (Keychain on iOS, Keystore-backed on Android) through this package, via a new
 * `SecureTokenStore`. T049 -- a later task -- is what actually adds `expo-secure-store` to
 * `package.json`; T048 (this mock) exists first, RED-phase, because `SecureTokenStore.test.js`
 * has to import it before it is a real dependency at all. A plain `jest.mock('expo-secure-store',
 * factory)` still resolves the real module path and fails the same way; `{ virtual: true }` is
 * what tells jest the module need not exist on disk.
 *
 * Placed in the shared setup, not only in `SecureTokenStore.test.js`, for the same reason
 * `react-native-maps` and `expo-video` are above: any other suite that imports a file which
 * reaches `SecureTokenStore` -- directly or transitively -- would otherwise fail at *import*
 * time, before a single test runs, the moment such a file exists.
 *
 * An in-memory Map stands in for the Keychain/Keystore: `getItemAsync`/`setItemAsync`/
 * `deleteItemAsync` behave like a real key-value store, and `isAvailableAsync` reports
 * available. A suite driving the harder cases -- a write that fails, storage reported
 * unavailable, a read that throws -- declares its own `jest.mock('expo-secure-store', ...)`
 * (as `SecureTokenStore.test.js` does), and that wins over this one.
 */
jest.mock('expo-secure-store', () => {
  const store = new Map();
  return {
    __esModule: true,
    getItemAsync: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    setItemAsync: jest.fn(async (key, value) => { store.set(key, value); }),
    deleteItemAsync: jest.fn(async (key) => { store.delete(key); }),
    isAvailableAsync: jest.fn(async () => true),
  };
}, { virtual: true });

/**
 * 090 T011: expo-media-library, by default.
 *
 * Registering the New Journal makes `screenStyles/registry` import `JournalScreen` and so
 * `MediaPicker`, which imports this package; its real source fails to load under Jest ("Super
 * expression must either be null or a function"). Settings, the navigator and the New screens'
 * suites all import the registry, so the default lives here rather than in sixteen files. A suite
 * that drives the library declares its own `jest.mock('expo-media-library', ...)`, and that wins.
 */
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  getAssetInfoAsync: jest.fn().mockResolvedValue({}),
  getAssetsAsync: jest.fn().mockResolvedValue({ assets: [] }),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
