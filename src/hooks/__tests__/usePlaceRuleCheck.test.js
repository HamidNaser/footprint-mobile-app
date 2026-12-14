/**
 * 054 T021 -- the phone's place check: only with location already allowed, only while the
 * hidden-details question is open, at most once an hour, nothing logged or kept.
 */
const mockStatus = { current: { checkLocation: true } };
const mockApply = jest.fn();
const mockAuth = { current: { isAuthenticated: true, accessToken: 'tok' } };

jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth.current }));
jest.mock('../../context/PrivacyStatusContext', () => ({
  usePrivacyStatus: () => ({ status: mockStatus.current, apply: mockApply }),
}));
jest.mock('../../services/PrivacyChoicesService', () => ({
  getPlaces: jest.fn(),
  locationCheck: jest.fn(),
}));
jest.mock('expo-location', () => ({
  Accuracy: { Lowest: 1, Low: 2 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

import React from 'react';
import { AppState } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import * as Location from 'expo-location';
import { getPlaces, locationCheck } from '../../services/PrivacyChoicesService';
import { usePlaceRuleCheck, __resetPlaceRuleCheckForTests } from '../usePlaceRuleCheck';

global.IS_REACT_ACT_ENVIRONMENT = true;

const Probe = () => { usePlaceRuleCheck(); return null; };
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });

let listeners;
let consoleSpies;
let mounted;
const mount = async () => {
  let tree;
  await act(async () => { tree = renderer.create(<Probe />); });
  mounted.push(tree);
  await flush();
  return tree;
};
const emit = async (state) => { await act(async () => { listeners.forEach((fn) => fn(state)); }); await flush(); };

beforeEach(() => {
  __resetPlaceRuleCheckForTests();
  jest.clearAllMocks();
  mounted = [];
  mockStatus.current = { checkLocation: true };
  mockAuth.current = { isAuthenticated: true, accessToken: 'tok' };
  listeners = [];
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, fn) => {
    listeners.push(fn);
    return { remove: () => { listeners = listeners.filter((l) => l !== fn); } };
  });
  consoleSpies = ['log', 'warn', 'error', 'info', 'debug'].map((m) => jest.spyOn(console, m).mockImplementation(() => {}));
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true, status: 'granted' });
  Location.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 41.5, longitude: -72.7 } });
  Location.reverseGeocodeAsync.mockResolvedValue([{ isoCountryCode: 'US', region: 'CT' }]);
  getPlaces.mockResolvedValue([
    { code: 'US-CT', name: 'Connecticut' }, { code: 'US-NY', name: 'New York' }, { code: 'FR', name: 'France' },
  ]);
  locationCheck.mockResolvedValue({ due: ['hiddenDetails'], checkLocation: true });
});
afterEach(() => {
  mounted.forEach((t) => t.unmount());
  jest.restoreAllMocks();
});

const neverRequested = () => {
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
};

test('no permission: no position, no request', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, status: 'undetermined' });
  await mount();
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(locationCheck).not.toHaveBeenCalled();
  neverRequested();
});

test('already answered (checkLocation false): nothing', async () => {
  mockStatus.current = { checkLocation: false };
  await mount();
  expect(Location.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(locationCheck).not.toHaveBeenCalled();
});

test('signed out: nothing', async () => {
  mockAuth.current = { isAuthenticated: false, accessToken: null };
  await mount();
  expect(locationCheck).not.toHaveBeenCalled();
});

test('US with region CT sends US-CT, low accuracy, then applies the returned body', async () => {
  await mount();
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: Location.Accuracy.Low });
  expect(locationCheck).toHaveBeenCalledWith('US-CT', 'tok');
  expect(mockApply).toHaveBeenCalledWith({ due: ['hiddenDetails'], checkLocation: true });
  neverRequested();
});

test('US with region Connecticut sends US-CT', async () => {
  Location.reverseGeocodeAsync.mockResolvedValue([{ isoCountryCode: 'US', region: 'Connecticut' }]);
  await mount();
  expect(locationCheck).toHaveBeenCalledWith('US-CT', 'tok');
});

test.each([[''], [null], ['Narnia']])('US with unknown region %p sends nothing', async (region) => {
  Location.reverseGeocodeAsync.mockResolvedValue([{ isoCountryCode: 'US', region }]);
  await mount();
  expect(locationCheck).not.toHaveBeenCalled();
});

test('non-US FR sends FR', async () => {
  Location.reverseGeocodeAsync.mockResolvedValue([{ isoCountryCode: 'FR', region: 'Bretagne' }]);
  await mount();
  expect(locationCheck).toHaveBeenCalledWith('FR', 'tok');
});

test('country not in the catalog sends nothing', async () => {
  Location.reverseGeocodeAsync.mockResolvedValue([{ isoCountryCode: 'ZZ', region: 'x' }]);
  await mount();
  expect(locationCheck).not.toHaveBeenCalled();
});

test('geocode throws: nothing sent, no crash', async () => {
  Location.reverseGeocodeAsync.mockRejectedValue(new Error('boom'));
  await mount();
  expect(locationCheck).not.toHaveBeenCalled();
});

test('app in the background: no run; becoming active runs', async () => {
  AppState.currentState = 'background';
  await mount();
  expect(Location.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  await emit('active');
  expect(locationCheck).toHaveBeenCalledTimes(1);
});

test('second activation within an hour: no second run; after an hour: runs again', async () => {
  const now = jest.spyOn(Date, 'now');
  now.mockReturnValue(1_000_000);
  await mount();
  expect(locationCheck).toHaveBeenCalledTimes(1);
  now.mockReturnValue(1_000_000 + 30 * 60 * 1000);
  await emit('active');
  expect(locationCheck).toHaveBeenCalledTimes(1);
  now.mockReturnValue(1_000_000 + 61 * 60 * 1000);
  await emit('active');
  expect(locationCheck).toHaveBeenCalledTimes(2);
});

test('writes nothing to the console', async () => {
  const now = jest.spyOn(Date, 'now');
  now.mockReturnValue(5_000_000);
  await mount();
  Location.reverseGeocodeAsync.mockRejectedValue(new Error('boom'));
  now.mockReturnValue(5_000_000 + 2 * 60 * 60 * 1000);
  await emit('active');
  expect(Location.reverseGeocodeAsync).toHaveBeenCalledTimes(2);
  consoleSpies.forEach((s) => expect(s).not.toHaveBeenCalled());
});

describe('throttle only counts completed checks', () => {
  const HOUR = 60 * 60 * 1000;

  test('a geocode failure then re-activation within the hour retries', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1_000_000);
    Location.reverseGeocodeAsync.mockRejectedValueOnce(new Error('boom'));
    await mount();
    expect(locationCheck).not.toHaveBeenCalled();
    now.mockReturnValue(1_000_000 + 5 * 60 * 1000);
    await emit('active');
    expect(locationCheck).toHaveBeenCalledTimes(1);
  });

  test('no permission, then granted, then re-activation within the hour checks', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(2_000_000);
    Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false });
    await mount();
    expect(locationCheck).not.toHaveBeenCalled();
    Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
    now.mockReturnValue(2_000_000 + 5 * 60 * 1000);
    await emit('active');
    expect(locationCheck).toHaveBeenCalledTimes(1);
  });

  test('a completed check then re-activation within the hour does not re-run', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(3_000_000);
    await mount();
    now.mockReturnValue(3_000_000 + 5 * 60 * 1000);
    await emit('active');
    expect(locationCheck).toHaveBeenCalledTimes(1);
  });

  test('a position with no rule place counts as completed', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(4_000_000);
    Location.reverseGeocodeAsync.mockResolvedValue([{ isoCountryCode: 'ZZ', region: 'x' }]);
    await mount();
    now.mockReturnValue(4_000_000 + 5 * 60 * 1000);
    await emit('active');
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  });

  test('sign-out then sign-in resets the throttle', async () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(6_000_000);
    const tree = await mount();
    expect(locationCheck).toHaveBeenCalledTimes(1);
    mockAuth.current = { isAuthenticated: false, accessToken: null };
    await act(async () => { tree.update(<Probe />); });
    await flush();
    mockAuth.current = { isAuthenticated: true, accessToken: 'tok2' };
    now.mockReturnValue(6_000_000 + 5 * 60 * 1000);
    await act(async () => { tree.update(<Probe />); });
    await flush();
    expect(locationCheck).toHaveBeenCalledTimes(2);
    expect(getPlaces).toHaveBeenCalledTimes(2);
  });
});
