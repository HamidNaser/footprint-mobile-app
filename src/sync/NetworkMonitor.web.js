/**
 * Network Monitor, web side (feature 076, FR-009, US4).
 *
 * Same surface as `NetworkMonitor.js`, but the connection comes from the browser itself:
 * `navigator.onLine` and the window's `online` / `offline` events. Nothing here is stored. When
 * the browser says it is offline the status carries the plain "You're offline" notice from the
 * browser-ability wording, so every screen says it the same way.
 *
 * Native keeps using NetInfo (NetworkMonitor.js); Metro picks this file only for the web build.
 */
import { SettingsService, StorageMode } from '../services/SettingsService';
import { checkAbility } from '../web/abilities';

export const NetworkState = {
  ONLINE: 'online',
  OFFLINE: 'offline',
  WIFI: 'wifi',
  CELLULAR: 'cellular',
  UNKNOWN: 'unknown',
};

export const ConnectionQuality = {
  EXCELLENT: 'excellent',
  GOOD: 'good',
  FAIR: 'fair',
  POOR: 'poor',
  NONE: 'none',
};

const browserOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;

// A NetInfo-shaped state, so listeners written for the app read it unchanged.
const readState = () => {
  const online = browserOnline();
  return { type: online ? 'unknown' : 'none', isConnected: online, isInternetReachable: online };
};

function connectionType() {
  return typeof navigator !== 'undefined' ? navigator.connection?.type : undefined;
}

class NetworkMonitorClass {
  constructor() {
    this._listeners = new Set();
    this._persistent = new Set(); // listeners that outlive destroy() (the on-screen notice)
    this._initialized = false;
    this._attached = false;
    this._currentState = null;
    this._onBrowserEvent = () => {
      const previous = this._currentState;
      this._currentState = readState();
      this._notifyListeners(this._currentState, previous);
    };
  }

  async initialize() {
    if (this._initialized) return;
    this._currentState = readState();
    if (typeof window !== 'undefined' && !this._attached) {
      window.addEventListener('online', this._onBrowserEvent);
      window.addEventListener('offline', this._onBrowserEvent);
      this._attached = true;
    }
    this._initialized = true;
  }

  destroy() {
    this._listeners.forEach((cb) => {
      if (!this._persistent.has(cb)) this._listeners.delete(cb);
    });
    // The on-screen notice keeps listening after a sync teardown; only let go when nobody is left.
    if (this._listeners.size === 0) this._detach();
    this._initialized = this._attached;
  }

  _detach() {
    if (this._attached && typeof window !== 'undefined') {
      window.removeEventListener('online', this._onBrowserEvent);
      window.removeEventListener('offline', this._onBrowserEvent);
    }
    this._attached = false;
    this._currentState = null;
  }

  getCurrentState() {
    return this._currentState || readState();
  }

  // The browser always knows, so this is right even before initialize() has run.
  isOnline() {
    return this.getCurrentState().isConnected === true;
  }

  isOffline() {
    return !this.isOnline();
  }

  // Most browsers do not say which kind of network they are on. When one does
  // (navigator.connection.type), it is believed; when it does not, wifi is NOT claimed, so a
  // "wifi only" person's mobile data is never used by guess.
  isWifi() {
    const type = connectionType();
    return type === 'wifi' || type === 'ethernet';
  }

  isCellular() {
    return connectionType() === 'cellular';
  }

  getNetworkState() {
    return this.isOnline() ? NetworkState.ONLINE : NetworkState.OFFLINE;
  }

  getConnectionQuality() {
    return this.isOnline() ? ConnectionQuality.GOOD : ConnectionQuality.NONE;
  }

  async shouldSync() {
    if (!(await SettingsService.isSyncEnabled())) return false;
    if (this.isOffline()) return false;
    const mode = await SettingsService.getStorageMode();
    if (mode === StorageMode.CLOUD_SYNC) return true;
    // "Wifi only" needs a browser that says it is on wifi; an unknown network does not sync.
    return mode === StorageMode.WIFI_ONLY && this.isWifi();
  }

  async shouldUploadMedia() {
    return this.shouldSync();
  }

  async getNetworkStatus() {
    if (this.isOffline()) {
      return {
        status: 'offline',
        message: checkAbility('connection').message,
        canSync: false,
        icon: 'cloud-offline-outline',
      };
    }
    const storageMode = await SettingsService.getStorageMode();
    if (storageMode === StorageMode.LOCAL_ONLY) {
      return {
        status: 'local',
        message: 'Local only mode - data stays on device',
        canSync: false,
        icon: 'phone-portrait-outline',
      };
    }
    return {
      status: 'online',
      message: 'Connected',
      canSync: await this.shouldSync(),
      icon: 'globe-outline',
    };
  }

  addListener(callback, { persistent = false } = {}) {
    this._listeners.add(callback);
    if (persistent) this._persistent.add(callback);
    callback(this.getCurrentState(), null);
    return () => {
      this._listeners.delete(callback);
      this._persistent.delete(callback);
    };
  }

  addConnectionListener(onOnline, onOffline) {
    return this.addListener((newState, previousState) => {
      const wasOnline = previousState?.isConnected === true;
      const isNowOnline = newState.isConnected === true;
      if (!wasOnline && isNowOnline) {
        onOnline?.();
      } else if (wasOnline && !isNowOnline) {
        onOffline?.();
      }
    });
  }

  waitForConnection(timeoutMs = 30000) {
    return new Promise((resolve) => {
      if (this.isOnline()) {
        resolve(true);
        return;
      }
      let unsubscribe;
      let timeoutId;
      const done = (value) => {
        if (unsubscribe) unsubscribe();
        if (timeoutId) clearTimeout(timeoutId);
        resolve(value);
      };
      if (timeoutMs > 0) timeoutId = setTimeout(() => done(false), timeoutMs);
      unsubscribe = this.addConnectionListener(() => done(true), null);
    });
  }

  _notifyListeners(newState, previousState) {
    this._listeners.forEach((callback) => {
      try {
        callback(newState, previousState);
      } catch (error) {
        console.error('[NetworkMonitor] Listener error:', error);
      }
    });
  }
}

export const NetworkMonitor = new NetworkMonitorClass();
export default NetworkMonitor;
