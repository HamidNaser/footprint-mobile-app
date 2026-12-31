/**
 * LocationAskState (098 T003): the ask-once flag and the Settings switch.
 *
 * FR-001: ask the phone for location permission once, when the switch is on and a new entry
 * is starting. FR-003: never ask a second time after any answer. FR-006: the Settings row is
 * on by default.
 *
 * `asked` is set in storage *before* `LocationService.requestPermissions()` is called, so a
 * crash or app-close mid-box can never cause a second ask (plan.md Design 1).
 */
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
    removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
    multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
  },
}));

jest.mock('../LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn(),
    requestPermissions: jest.fn(),
  },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
}));

// eslint-disable-next-line import/first
import AsyncStorage from '@react-native-async-storage/async-storage';
// eslint-disable-next-line import/first
import LocationService, { PermissionStatus } from '../LocationService';
// eslint-disable-next-line import/first
import LocationAskState from '../LocationAskState';

const ASKED_KEY = '@footprint/locationAsk.asked';
const ENABLED_KEY = '@footprint/locationAsk.enabled';

beforeEach(() => {
  mockStore.clear();
  jest.clearAllMocks();
  // Two tests below deliberately make the system calls fail; this module warns about that
  // by design (matches SettingsService's own pattern), so keep the expected noise out of
  // the test run's output.
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  LocationService.checkPermissions.mockResolvedValue({
    foreground: PermissionStatus.UNDETERMINED,
    background: PermissionStatus.UNDETERMINED,
  });
  LocationService.requestPermissions.mockResolvedValue({
    foreground: PermissionStatus.GRANTED,
    background: PermissionStatus.UNDETERMINED,
  });
});

describe('hasAsked / setAsked', () => {
  it('is false at first', async () => {
    await expect(LocationAskState.hasAsked()).resolves.toBe(false);
  });

  it('is true once set, and persists on the asked key', async () => {
    await LocationAskState.setAsked(true);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(ASKED_KEY, 'true');
    await expect(LocationAskState.hasAsked()).resolves.toBe(true);
  });

  it('is never reset by the app: nothing in this module ever sets it back to false', async () => {
    await LocationAskState.setAsked(true);
    // askOnce() must be a no-op once asked, never flipping the flag back off.
    await LocationAskState.askOnce(true);
    await expect(LocationAskState.hasAsked()).resolves.toBe(true);
  });
});

describe('isEnabled / setEnabled', () => {
  it('defaults to on', async () => {
    await expect(LocationAskState.isEnabled()).resolves.toBe(true);
  });

  it('turns off and persists', async () => {
    await LocationAskState.setEnabled(false);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(ENABLED_KEY, 'false');
    await expect(LocationAskState.isEnabled()).resolves.toBe(false);
  });

  it('turns back on and persists', async () => {
    await LocationAskState.setEnabled(false);
    await LocationAskState.setEnabled(true);
    await expect(LocationAskState.isEnabled()).resolves.toBe(true);
  });
});

describe('askOnce', () => {
  it('asks the system once: sets asked before calling requestPermissions, in that order', async () => {
    const order = [];
    AsyncStorage.setItem.mockImplementation(async (k, v) => {
      if (k === ASKED_KEY) order.push('asked-flag-set');
      mockStore.set(k, v);
    });
    LocationService.requestPermissions.mockImplementation(async () => {
      order.push('system-box-called');
      return { foreground: PermissionStatus.GRANTED, background: PermissionStatus.UNDETERMINED };
    });

    await LocationAskState.askOnce(true);

    expect(order).toEqual(['asked-flag-set', 'system-box-called']);
    expect(LocationService.requestPermissions).toHaveBeenCalledTimes(1);
    await expect(LocationAskState.hasAsked()).resolves.toBe(true);
  });

  it('does nothing when asked is already true', async () => {
    await LocationAskState.setAsked(true);

    await LocationAskState.askOnce(true);

    expect(LocationService.checkPermissions).not.toHaveBeenCalled();
    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
  });

  it('does nothing when the Settings switch is off, and does not mark asked', async () => {
    await LocationAskState.setEnabled(false);

    await LocationAskState.askOnce(true);

    expect(LocationService.checkPermissions).not.toHaveBeenCalled();
    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
    await expect(LocationAskState.hasAsked()).resolves.toBe(false);
  });

  it('does nothing when the system permission is already granted, and does not mark asked', async () => {
    LocationService.checkPermissions.mockResolvedValue({
      foreground: PermissionStatus.GRANTED,
      background: PermissionStatus.UNDETERMINED,
    });

    await LocationAskState.askOnce(true);

    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
    await expect(LocationAskState.hasAsked()).resolves.toBe(false);
  });

  it('does nothing when the system permission is already denied, and does not mark asked', async () => {
    LocationService.checkPermissions.mockResolvedValue({
      foreground: PermissionStatus.DENIED,
      background: PermissionStatus.UNDETERMINED,
    });

    await LocationAskState.askOnce(true);

    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
    await expect(LocationAskState.hasAsked()).resolves.toBe(false);
  });

  it('does nothing when the screen is not a new entry', async () => {
    await LocationAskState.askOnce(false);

    expect(LocationService.checkPermissions).not.toHaveBeenCalled();
    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
    await expect(LocationAskState.hasAsked()).resolves.toBe(false);
  });

  it('does nothing when called with no argument at all (not a new entry by default)', async () => {
    await LocationAskState.askOnce();

    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('calls the system request at most once ever, across many new-entry opens', async () => {
    await LocationAskState.askOnce(true);
    await LocationAskState.askOnce(true);
    await LocationAskState.askOnce(true);

    expect(LocationService.requestPermissions).toHaveBeenCalledTimes(1);
  });

  it('never throws when the system request itself fails', async () => {
    LocationService.requestPermissions.mockRejectedValue(new Error('boom'));

    await expect(LocationAskState.askOnce(true)).resolves.not.toThrow();
    // The flag was still set before the failed call -- never asks again.
    await expect(LocationAskState.hasAsked()).resolves.toBe(true);
  });

  it('never throws when checking the current permission fails', async () => {
    LocationService.checkPermissions.mockRejectedValue(new Error('boom'));

    await expect(LocationAskState.askOnce(true)).resolves.not.toThrow();
    expect(LocationService.requestPermissions).not.toHaveBeenCalled();
  });
});
