import {
  stampLocation,
  withLocation,
  setCaptureEnabled,
  clearCachedLocation,
} from '../CaptureLocation';
import LocationService from '../LocationService';
import LocationAskState from '../LocationAskState';

jest.mock('../LocationService', () => ({
  __esModule: true,
  default: {
    getCurrentLocation: jest.fn(),
    getLastKnownLocation: jest.fn(),
  },
  LocationAccuracy: { BALANCED: 'balanced' },
}));

// The Settings switch (098, Task 3/`LocationAskState`). Defaulted to on in every `beforeEach`
// below, same as `getLastKnownLocation`'s default -- most tests here are not about the switch.
jest.mock('../LocationAskState', () => ({
  __esModule: true,
  default: {
    isEnabled: jest.fn(),
  },
}));

/**
 * Decision 10: everything captured should know where it happened.
 *
 * The rules worth guarding are all about what happens when the satellites do not
 * cooperate. A memory must save regardless — losing a grandparent's voice because the GPS
 * was cold would be an absurd trade.
 */
describe('CaptureLocation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearCachedLocation();
    setCaptureEnabled(true);
    LocationService.getLastKnownLocation.mockResolvedValue(null);
    LocationAskState.isEnabled.mockResolvedValue(true);
  });

  it('stamps a capture with where the device is', async () => {
    LocationService.getCurrentLocation.mockResolvedValue({
      latitude: 51.62, longitude: -3.94, accuracy: 12,
    });

    expect(await stampLocation()).toEqual({
      lat: 51.62, lng: -3.94, accuracy: 12, capturedAt: expect.any(String),
    });
  });

  it('returns null rather than throwing when there is no fix', async () => {
    // Permission refused, indoors, aeroplane mode, a cold start. All expected, none of
    // them a reason to fail a save.
    LocationService.getCurrentLocation.mockRejectedValue(new Error('permission denied'));

    await expect(stampLocation()).resolves.toBeNull();
  });

  it('falls back to a stale fix rather than nothing', async () => {
    // Somewhere approximately right is far more useful to a timeline than a memory that
    // happened nowhere.
    LocationService.getCurrentLocation.mockRejectedValue(new Error('timed out'));
    LocationService.getLastKnownLocation.mockResolvedValue({
      latitude: 38.62, longitude: -90.19, accuracy: 800,
    });

    expect(await stampLocation()).toEqual({
      lat: 38.62, lng: -90.19, accuracy: 800, capturedAt: expect.any(String),
    });
  });

  it('reuses one fix across a burst instead of waking the GPS repeatedly', async () => {
    // Eight photographs in a row is one place, not eight fixes.
    LocationService.getCurrentLocation.mockResolvedValue({
      latitude: 1, longitude: 2, accuracy: 5,
    });

    for (let i = 0; i < 8; i += 1) await stampLocation();

    expect(LocationService.getCurrentLocation).toHaveBeenCalledTimes(1);
  });

  it('asks again once the cache has expired', async () => {
    LocationService.getCurrentLocation.mockResolvedValue({
      latitude: 1, longitude: 2, accuracy: 5,
    });
    await stampLocation();

    clearCachedLocation();
    await stampLocation();

    expect(LocationService.getCurrentLocation).toHaveBeenCalledTimes(2);
  });

  it('captures nothing and asks for nothing when the setting is off', async () => {
    // Off must mean no permission prompt either, not merely a discarded result.
    setCaptureEnabled(false);

    expect(await stampLocation()).toBeNull();
    expect(LocationService.getCurrentLocation).not.toHaveBeenCalled();
  });

  it('refuses a half-formed coordinate', async () => {
    // A latitude with no longitude is not a place, and storing it would put a memory on
    // the prime meridian.
    LocationService.getCurrentLocation.mockResolvedValue({ latitude: 51.62 });

    expect(await stampLocation()).toBeNull();
  });

  describe('withLocation', () => {
    it("keeps a photograph's own EXIF coordinate over the device's", async () => {
      // Where the shutter actually fell. For an imported or older photograph that may be
      // years and continents from where the phone is standing now.
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 51.62, longitude: -3.94, accuracy: 10,
      });

      const stamped = await withLocation(
        { uri: 'old.jpg' },
        { lat: 48.85, lng: 2.35 },
      );

      expect(stamped.location).toEqual({ lat: 48.85, lng: 2.35 });
      expect(LocationService.getCurrentLocation).not.toHaveBeenCalled();
    });

    it('falls back to the device when the capture knows nothing', async () => {
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 51.62, longitude: -3.94, accuracy: 10,
      });

      const stamped = await withLocation({ uri: 'note.m4a' });

      expect(stamped.location).toEqual({
        lat: 51.62, lng: -3.94, accuracy: 10, capturedAt: expect.any(String),
      });
    });

    it('leaves the capture untouched when nowhere can be established', async () => {
      // No location key at all, rather than location: null, so nothing downstream has to
      // distinguish "we tried" from "we did not".
      LocationService.getCurrentLocation.mockRejectedValue(new Error('no signal'));

      const stamped = await withLocation({ uri: 'note.m4a' });

      expect(stamped).toEqual({ uri: 'note.m4a' });
      expect('location' in stamped).toBe(false);
    });

    it('never loses the capture itself', async () => {
      LocationService.getCurrentLocation.mockRejectedValue(new Error('boom'));

      const stamped = await withLocation({ uri: 'precious.m4a', duration: 42 });

      expect(stamped.uri).toBe('precious.m4a');
      expect(stamped.duration).toBe(42);
    });
  });

  describe('capturedAt (098 T004/T008)', () => {
    // FR-016 (capture-time half): every captured place is sent with the date and time the
    // position was taken, not when stampLocation happened to be called.
    it("uses the live fix's own timestamp, not the time stampLocation was called", async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(999_999);
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 51.62, longitude: -3.94, accuracy: 12, timestamp: 1_700_000_000_000,
      });

      const result = await stampLocation();

      expect(result.capturedAt).toBe(new Date(1_700_000_000_000).toISOString());
      nowSpy.mockRestore();
    });

    it("uses the last-known fix's own timestamp when it falls back to one", async () => {
      LocationService.getCurrentLocation.mockRejectedValue(new Error('timed out'));
      LocationService.getLastKnownLocation.mockResolvedValue({
        latitude: 38.62, longitude: -90.19, accuracy: 800, timestamp: 1_690_000_000_000,
      });

      const result = await stampLocation();

      expect(result.capturedAt).toBe(new Date(1_690_000_000_000).toISOString());
    });

    it('still returns a usable capturedAt when the fix carries no timestamp at all', async () => {
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 1, longitude: 2, accuracy: 5,
      });

      const result = await stampLocation();

      expect(typeof result.capturedAt).toBe('string');
      expect(Number.isNaN(Date.parse(result.capturedAt))).toBe(false);
    });

    it('reuses the cached capturedAt across a burst, not a fresh one on every call', async () => {
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000);
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 1, longitude: 2, accuracy: 5,
      });

      const first = await stampLocation();
      nowSpy.mockReturnValue(2_000); // still well inside CACHE_TTL_MS
      const second = await stampLocation();

      expect(second.capturedAt).toBe(first.capturedAt);
      nowSpy.mockRestore();
    });
  });

  describe('reading the Settings switch from LocationAskState (098 T004/T008)', () => {
    // Task 3 builds `LocationAskState` separately; this guards only that `CaptureLocation`
    // consults it and reacts to what it says, not `LocationAskState`'s own storage behaviour.
    it('captures nothing, and asks the device for nothing, when the switch reads off', async () => {
      LocationAskState.isEnabled.mockResolvedValue(false);
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 1, longitude: 2, accuracy: 5,
      });

      expect(await stampLocation()).toBeNull();
      expect(LocationService.getCurrentLocation).not.toHaveBeenCalled();
    });

    it('reflects the switch flipping off mid-session, with no app restart', async () => {
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 1, longitude: 2, accuracy: 5,
      });

      expect(await stampLocation()).not.toBeNull();

      clearCachedLocation(); // isolate the switch from the module's own 2-minute cache
      LocationAskState.isEnabled.mockResolvedValue(false);

      expect(await stampLocation()).toBeNull();
    });

    it('reflects the switch flipping back on mid-session, with no app restart', async () => {
      LocationAskState.isEnabled.mockResolvedValue(false);
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 1, longitude: 2, accuracy: 5,
      });

      expect(await stampLocation()).toBeNull();

      LocationAskState.isEnabled.mockResolvedValue(true);

      expect(await stampLocation()).not.toBeNull();
    });

    it('fails closed -- captures nothing -- when the switch read itself rejects (code review fix)', async () => {
      // Code review (098 T004/T008): the switch might actually be off, and a read that rejects
      // (lock contention, a corrupted store, a concurrent AccountWipe sweep) must not be treated
      // as "on" -- that would let capture resume right after someone turned it off, violating
      // FR-006. This costs nothing against FR-005 (never block saving): the catch returns
      // synchronously, exactly as fast as returning true was.
      LocationAskState.isEnabled.mockRejectedValue(new Error('storage unavailable'));
      LocationService.getCurrentLocation.mockResolvedValue({
        latitude: 1, longitude: 2, accuracy: 5,
      });

      expect(await stampLocation()).toBeNull();
      expect(LocationService.getCurrentLocation).not.toHaveBeenCalled();
    });
  });
});

describe('CaptureLocation: a browser location problem is passed on in plain words (076 T030)', () => {
  const { onLocationProblem } = require('../CaptureLocation');
  beforeEach(() => {
    jest.clearAllMocks();
    clearCachedLocation();
    setCaptureEnabled(true);
    LocationService.getLastKnownLocation.mockResolvedValue(null);
    LocationAskState.isEnabled.mockResolvedValue(true);
  });

  it('tells a listener the message, and the capture still carries on with no place', async () => {
    const listener = jest.fn();
    const off = onLocationProblem(listener);
    const error = Object.assign(new Error('denied'), { userMessage: 'Location is blocked.' });
    LocationService.getCurrentLocation.mockRejectedValue(error);

    expect(await withLocation({ id: 'p1' })).toEqual({ id: 'p1' });
    expect(listener).toHaveBeenCalledWith('Location is blocked.');
    off();
  });

  it('says nothing for an ordinary failure (the installed apps keep their silence)', async () => {
    const listener = jest.fn();
    const off = onLocationProblem(listener);
    LocationService.getCurrentLocation.mockRejectedValue(new Error('timed out'));
    expect(await stampLocation()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    off();
  });

  it('stops telling a listener once it has left', async () => {
    const listener = jest.fn();
    onLocationProblem(listener)();
    LocationService.getCurrentLocation.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'm' }));
    await stampLocation();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('CaptureLocation: a problem is reported only when no place is had at all (076 T030 fix)', () => {
  const { onLocationProblem } = require('../CaptureLocation');
  it('stays quiet when the fresh fix failed but a last known place stands in', async () => {
    jest.clearAllMocks();
    clearCachedLocation();
    setCaptureEnabled(true);
    LocationAskState.isEnabled.mockResolvedValue(true);
    const listener = jest.fn();
    const off = onLocationProblem(listener);
    LocationService.getCurrentLocation.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'm' }));
    LocationService.getLastKnownLocation.mockResolvedValue({ latitude: 1, longitude: 2, accuracy: 3 });
    expect(await stampLocation()).toEqual({
      lat: 1, lng: 2, accuracy: 3, capturedAt: expect.any(String),
    });
    expect(listener).not.toHaveBeenCalled();
    off();
  });
});
