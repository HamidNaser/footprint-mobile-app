/**
 * @jest-environment jsdom
 */
// Feature 076 T031 (FR-009, US4 acceptance 4): in a phone browser the connection follows the
// browser's own online/offline events, and "offline" is said in plain words.
jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    isSyncEnabled: jest.fn(async () => true),
    getStorageMode: jest.fn(async () => 'cloud_sync'),
  },
  StorageMode: { CLOUD_SYNC: 'cloud_sync', WIFI_ONLY: 'wifi_only', LOCAL_ONLY: 'local_only' },
}));

jest.mock('../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({
    ability: 'connection',
    available: false,
    message: "You're offline. Some things need a connection.",
  })),
}));

function setOnLine(value) {
  Object.defineProperty(navigator, 'onLine', { value, configurable: true });
}
const fire = (name) => window.dispatchEvent(new Event(name));

let monitor;
beforeEach(() => {
  jest.resetModules();
  setOnLine(true);
  monitor = require('../NetworkMonitor.web').NetworkMonitor;
});
afterEach(() => monitor.destroy());

describe('NetworkMonitor (web)', () => {
  it('reads the browser at start: online', async () => {
    await monitor.initialize();
    expect(monitor.isOnline()).toBe(true);
    expect(monitor.isOffline()).toBe(false);
  });

  it('reads the browser at start: offline, even before initialize finishes', async () => {
    setOnLine(false);
    jest.resetModules();
    monitor = require('../NetworkMonitor.web').NetworkMonitor;
    expect(monitor.isOffline()).toBe(true);
    await monitor.initialize();
    expect(monitor.isOffline()).toBe(true);
  });

  it('follows the offline and online events', async () => {
    await monitor.initialize();
    setOnLine(false);
    fire('offline');
    expect(monitor.isOffline()).toBe(true);
    setOnLine(true);
    fire('online');
    expect(monitor.isOnline()).toBe(true);
  });

  it('tells listeners, and gives the current state straight away', async () => {
    await monitor.initialize();
    const seen = [];
    const off = monitor.addListener((s) => seen.push(s.isConnected));
    expect(seen).toEqual([true]);
    setOnLine(false);
    fire('offline');
    expect(seen).toEqual([true, false]);
    off();
    fire('online');
    expect(seen).toEqual([true, false]);
  });

  it('calls the connection listener on each transition', async () => {
    await monitor.initialize();
    const onOnline = jest.fn();
    const onOffline = jest.fn();
    monitor.addConnectionListener(onOnline, onOffline);
    onOnline.mockClear(); // like NetInfo, it reports the state it starts in
    setOnLine(false);
    fire('offline');
    expect(onOffline).toHaveBeenCalledTimes(1);
    setOnLine(true);
    fire('online');
    expect(onOnline).toHaveBeenCalledTimes(1);
  });

  it('shows the plain offline message as the status', async () => {
    await monitor.initialize();
    setOnLine(false);
    fire('offline');
    const status = await monitor.getNetworkStatus();
    expect(status.status).toBe('offline');
    expect(status.canSync).toBe(false);
    expect(status.message).toMatch(/^You're offline\./);
  });

  it('does not sync while offline and does when back online', async () => {
    await monitor.initialize();
    setOnLine(false);
    fire('offline');
    expect(await monitor.shouldSync()).toBe(false);
    setOnLine(true);
    fire('online');
    expect(await monitor.shouldSync()).toBe(true);
  });

  describe('"wifi only" sync mode', () => {
    // Same module instance as the monitor under test (modules are reset before each test).
    const settings = () => require('../../services/SettingsService').SettingsService;
    const setConnection = (value) =>
      Object.defineProperty(navigator, 'connection', { value, configurable: true });
    afterEach(() => {
      delete navigator.connection;
      settings().getStorageMode.mockImplementation(async () => 'cloud_sync');
    });
    const wifiOnly = () => settings().getStorageMode.mockImplementation(async () => 'wifi_only');

    it('syncs on wifi or ethernet', async () => {
      wifiOnly();
      await monitor.initialize();
      setConnection({ type: 'wifi' });
      expect(await monitor.shouldSync()).toBe(true);
      setConnection({ type: 'ethernet' });
      expect(monitor.isWifi()).toBe(true);
      expect(await monitor.shouldSync()).toBe(true);
    });

    it('does not sync on a mobile data plan', async () => {
      wifiOnly();
      await monitor.initialize();
      setConnection({ type: 'cellular' });
      expect(monitor.isCellular()).toBe(true);
      expect(await monitor.shouldSync()).toBe(false);
    });

    it('does not sync when the browser does not say which network it is on', async () => {
      wifiOnly();
      await monitor.initialize();
      expect(monitor.isWifi()).toBe(false);
      expect(await monitor.shouldSync()).toBe(false);
      setConnection({});
      expect(await monitor.shouldSync()).toBe(false);
    });

    it('does not hold back "cloud sync" mode, whatever the network', async () => {
      await monitor.initialize();
      setConnection({ type: 'cellular' });
      expect(await monitor.shouldSync()).toBe(true);
    });
  });

  it('stops listening to the browser on destroy', async () => {
    await monitor.initialize();
    const cb = jest.fn();
    monitor.addListener(cb);
    cb.mockClear();
    monitor.destroy();
    setOnLine(false);
    fire('offline');
    expect(cb).not.toHaveBeenCalled();
  });

  it('waitForConnection resolves when the browser comes back', async () => {
    setOnLine(false);
    await monitor.initialize();
    const waiting = monitor.waitForConnection(1000);
    setOnLine(true);
    fire('online');
    await expect(waiting).resolves.toBe(true);
  });
});

describe('NetworkMonitor (web) persistent listeners', () => {
  it('keeps a persistent listener (the on-screen notice) through destroy', async () => {
    await monitor.initialize();
    const notice = jest.fn();
    const sync = jest.fn();
    monitor.addListener(notice, { persistent: true });
    monitor.addListener(sync);
    notice.mockClear();
    sync.mockClear();
    monitor.destroy();
    setOnLine(false);
    fire('offline');
    expect(notice).toHaveBeenCalledTimes(1);
    expect(sync).not.toHaveBeenCalled();
    monitor.destroy();
  });
});
