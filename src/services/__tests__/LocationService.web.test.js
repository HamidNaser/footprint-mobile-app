/**
 * @jest-environment jsdom
 */
// Feature 076 T030 (FR-009/FR-010, constitution III): the browser's location, with the person's
// permission, on a secure page. Denied or unavailable -> a plain message, never a guessed place.
jest.mock('../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'location', available: true, message: '' })),
  permissionDeniedMessage: jest.fn(() => ({ ability: 'location', available: false, message: 'Location is blocked.' })),
}));
const { checkAbility } = require('../../web/abilities');
const nativeShape = jest.requireActual('../locationCore');
const web = require('../LocationService.web');
const LocationService = web.default;

const fix = { coords: { latitude: 51.62, longitude: -3.94, altitude: null, accuracy: 20 }, timestamp: 123 };
let geo;
beforeEach(() => {
  jest.clearAllMocks();
  checkAbility.mockReturnValue({ ability: 'location', available: true, message: '' });
  geo = { getCurrentPosition: jest.fn((ok) => ok(fix)) };
  Object.defineProperty(global.navigator, 'geolocation', { value: geo, configurable: true });
  Object.defineProperty(global.navigator, 'permissions', { value: undefined, configurable: true });
  LocationService.lastKnownLocation = null;
  LocationService.permissionStatus = 'undetermined';
});

describe('same interface as the installed apps', () => {
  it('exports the same names and methods', () => {
    for (const name of ['LocationAccuracy', 'PermissionStatus', 'parseExifLocalDateTime', 'default', 'LocationService']) {
      expect(web[name]).toBeDefined();
    }
    for (const m of ['requestPermissions', 'checkPermissions', 'isLocationEnabled', 'getCurrentLocation', 'getLastKnownLocation',
      'startWatching', 'stopWatching', 'reverseGeocode', 'geocodeAddress', 'formatAddress', 'calculateDistance', 'formatDistance',
      'extractLocationFromExif', 'getRegion']) {
      expect(typeof LocationService[m]).toBe('function');
    }
    expect(web.parseExifLocalDateTime('2018:07:04 15:22:00')).toBe(nativeShape.parseExifLocalDateTime('2018:07:04 15:22:00'));
  });
});

describe('getCurrentLocation', () => {
  it('returns the browser position in the app shape', async () => {
    await expect(LocationService.getCurrentLocation()).resolves.toEqual({
      latitude: 51.62, longitude: -3.94, altitude: null, accuracy: 20, timestamp: 123,
    });
  });
  it('says how to allow it when the person says no', async () => {
    geo.getCurrentPosition.mockImplementation((_ok, err) => err({ code: 1 }));
    await expect(LocationService.getCurrentLocation()).rejects.toMatchObject({ userMessage: 'Location is blocked.' });
    expect(LocationService.permissionStatus).toBe('denied');
  });
  it('gives the "not available" message when the browser has no location or the page is not secure', async () => {
    checkAbility.mockReturnValue({ ability: 'location', available: false, message: 'No location here.' });
    await expect(LocationService.getCurrentLocation()).rejects.toMatchObject({ userMessage: 'No location here.' });
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
  });
  it('gives the "not available" message when no position can be found or it takes too long', async () => {
    const notFound = /couldn't find where you are/;
    geo.getCurrentPosition.mockImplementation((_ok, err) => err({ code: 2 }));
    await expect(LocationService.getCurrentLocation()).rejects.toMatchObject({ userMessage: expect.stringMatching(notFound) });
    geo.getCurrentPosition.mockImplementation((_ok, err) => err({ code: 3 }));
    await expect(LocationService.getCurrentLocation()).rejects.toMatchObject({ userMessage: expect.stringMatching(notFound) });
  });
});

describe('permissions', () => {
  it('checkPermissions never prompts: undetermined without the Permissions API, and no background', async () => {
    await expect(LocationService.checkPermissions()).resolves.toEqual({ foreground: 'undetermined', background: 'undetermined' });
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
  });
  it('checkPermissions reads the Permissions API when there is one', async () => {
    Object.defineProperty(global.navigator, 'permissions', { value: { query: jest.fn(async () => ({ state: 'granted' })) }, configurable: true });
    await expect(LocationService.checkPermissions()).resolves.toEqual({ foreground: 'granted', background: 'undetermined' });
  });
  it('requestPermissions asks the browser once and never asks for background location', async () => {
    await expect(LocationService.requestPermissions()).resolves.toEqual({ foreground: 'granted', background: 'undetermined' });
    geo.getCurrentPosition.mockImplementation((_ok, err) => err({ code: 1 }));
    await expect(LocationService.requestPermissions()).resolves.toEqual({ foreground: 'denied', background: 'undetermined' });
  });
});

describe('what a browser cannot do is said by returning nothing, never a guess (constitution III)', () => {
  it('has no address lookup', async () => {
    await expect(LocationService.reverseGeocode(1, 2)).resolves.toBeNull();
    await expect(LocationService.geocodeAddress('Swansea')).resolves.toBeNull();
  });
  it('getLastKnownLocation is only what this page already saw, and never prompts', async () => {
    await expect(LocationService.getLastKnownLocation()).resolves.toBeNull();
    await LocationService.getCurrentLocation();
    await expect(LocationService.getLastKnownLocation()).resolves.toMatchObject({ latitude: 51.62 });
  });
});

describe('watching', () => {
  it('uses watchPosition while the page is open and stops cleanly', async () => {
    const clearWatch = jest.fn();
    geo.watchPosition = jest.fn((ok) => { ok(fix); return 7; });
    geo.clearWatch = clearWatch;
    const cb = jest.fn();
    await LocationService.startWatching(cb);
    expect(cb).toHaveBeenCalledWith(expect.objectContaining({ latitude: 51.62 }));
    await LocationService.stopWatching();
    expect(clearWatch).toHaveBeenCalledWith(7);
  });
});
