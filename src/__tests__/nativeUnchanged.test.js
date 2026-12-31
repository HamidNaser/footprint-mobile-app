/**
 * Feature 076 T032 (FR-014, SC-006): the installed iOS and Android apps behave exactly as before.
 *
 * Every shared module that the phone-browser work touched (T024-T031) is exercised here with
 * Platform.OS 'ios' and then 'android', through the REAL native files -- nothing about the browser
 * wording is mocked in. Each one must say nothing extra, show no banner, make no extra calls, and
 * keep the names it exports. If one of these fails, the browser work has leaked into the apps.
 */
jest.setTimeout(30000);

import React from 'react';
import { Platform } from 'react-native';
import { create, act } from 'react-test-renderer';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  cacheDirectory: 'file:///cache/',
  EncodingType: { Base64: 'base64', UTF8: 'utf8' },
  readAsStringAsync: jest.fn(async () => 'text'),
  readDirectoryAsync: jest.fn(async () => []),
  downloadAsync: jest.fn(),
  getInfoAsync: jest.fn(async () => ({ exists: true })),
  makeDirectoryAsync: jest.fn(async () => {}),
  copyAsync: jest.fn(async () => {}),
  deleteAsync: jest.fn(async () => {}),
}));
jest.mock('expo-location', () => ({
  Accuracy: { Lowest: 1, Low: 2, Balanced: 3, High: 4, Highest: 5, BestForNavigation: 6 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  hasServicesEnabledAsync: jest.fn(async () => true),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(async () => ({ isConnected: true, type: 'wifi', isInternetReachable: true })),
    addEventListener: jest.fn(() => jest.fn()),
  },
}));
jest.mock('../services/SettingsService', () => ({
  SettingsService: { isSyncEnabled: jest.fn(async () => true), getStorageMode: jest.fn(async () => 'wifi_only') },
  StorageMode: { CLOUD_SYNC: 'cloud_sync', WIFI_ONLY: 'wifi_only', LOCAL_ONLY: 'local_only' },
}));

const mockRows = new Map();
jest.mock('../database', () => ({
  getDatabase: async () => ({
    getFirstAsync: async (text, params) => mockRows.get(params?.[0]) ?? null,
    getAllAsync: async () => [],
    runAsync: async (text, params) => {
      if (/INSERT/i.test(text)) mockRows.set(params[0], { id: params[0], created_at: params[2], updated_at: params[3], pieces_json: params[4], entry_local_id: params[1], base_updated_at: params[5] });
      if (/DELETE/i.test(text)) mockRows.clear();
    },
  }),
}));

const FileSystem = require('expo-file-system/legacy');

const NATIVE_PLATFORMS = ['ios', 'android'];

// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

describe.each(NATIVE_PLATFORMS)('installed app on %s: nothing from the phone-browser work shows', (os) => {
  let restore;
  beforeEach(() => {
    restore = jest.replaceProperty(Platform, 'OS', os);
    mockRows.clear();
    jest.clearAllMocks();
  });
  afterEach(() => {
    restore.restore();
    delete global.fetch;
  });

  describe('browserAbilities (native file)', () => {
    const native = require('../services/browserAbilities');
    const viaGate = require('../web/abilities');

    it('answers every ability as available, with no message', () => {
      for (const name of native.ABILITIES) {
        expect(native.checkAbility(name)).toEqual({ ability: name, available: true, message: '' });
        expect(viaGate.checkAbility(name)).toEqual({ ability: name, available: true, message: '' });
      }
      expect(native.ABILITIES).toEqual(['camera', 'library', 'files', 'microphone', 'location', 'storage', 'connection']);
    });

    it('has nothing to say after a denied permission or about files, imports, drafts or the recorder', () => {
      expect(native.permissionDeniedMessage('camera').message).toBe('');
      expect(viaGate.permissionDeniedMessage('microphone').message).toBe('');
      expect(viaGate.fileUnreadableMessage()).toBe('');
      expect(viaGate.importUnavailableMessage()).toBe('');
      expect(viaGate.draftPiecesGoneMessage(3)).toBe('');
      expect(viaGate.recorderPanelMessage()).toBe('');
    });
  });

  describe('WebErrorBoundary, NoConnectionBanner', () => {
    it('the boundary hands its children straight back', () => {
      const WebErrorBoundary = require('../components/WebErrorBoundary').default;
      const child = <React.Fragment key="c" />;
      expect(WebErrorBoundary({ children: child })).toBe(child);
    });

    it('the boundary adds nothing around a rendered child', async () => {
      const WebErrorBoundary = require('../components/WebErrorBoundary').default;
      const { Text } = require('react-native');
      let tree;
      await act(async () => {
        tree = createTracked(<WebErrorBoundary><Text>fine</Text></WebErrorBoundary>);
      });
      expect(tree.toJSON()).toEqual({ type: 'Text', props: expect.any(Object), children: ['fine'] });
    });

    it('the banner renders nothing, even with the connection down', async () => {
      const NoConnectionBanner = require('../components/NoConnectionBanner').default;
      expect(NoConnectionBanner()).toBeNull();
      let tree;
      await act(async () => {
        tree = createTracked(<NoConnectionBanner />);
      });
      expect(tree.toJSON()).toBeNull();
    });
  });

  describe('NetworkMonitor (native file)', () => {
    it('keeps its exports, and answers from NetInfo rather than from a browser', async () => {
      const mod = require('../sync/NetworkMonitor');
      expect(Object.keys(mod).sort()).toEqual(['ConnectionQuality', 'NetworkMonitor', 'NetworkState', 'default']);
      for (const m of ['initialize', 'destroy', 'isOnline', 'isOffline', 'isWifi', 'isCellular', 'shouldSync',
        'shouldUploadMedia', 'getNetworkStatus', 'addListener', 'waitForConnection', 'getCurrentState']) {
        expect(typeof mod.NetworkMonitor[m]).toBe('function');
      }
      mod.NetworkMonitor._currentState = { isConnected: true, type: 'cellular' };
      expect(mod.NetworkMonitor.isWifi()).toBe(false);
      expect(mod.NetworkMonitor.isCellular()).toBe(true);
      mod.NetworkMonitor._currentState = { isConnected: true, type: 'wifi' };
      expect(mod.NetworkMonitor.isWifi()).toBe(true);
    });
  });

  describe('LocationService (native file)', () => {
    it('has the same exports and re-exports from locationCore', () => {
      const mod = require('../services/LocationService');
      const core = require('../services/locationCore');
      expect(Object.keys(mod).sort()).toEqual(
        ['LocationAccuracy', 'LocationService', 'PermissionStatus', 'default', 'parseExifLocalDateTime'].sort(),
      );
      expect(mod.PermissionStatus).toBe(core.PermissionStatus);
      expect(mod.parseExifLocalDateTime).toBe(core.parseExifLocalDateTime);
      expect(mod.default).toBe(mod.LocationService);
    });

    it('an asked-for position that is refused fails with a plain error that carries no browser message', async () => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      const { default: service } = require('../services/LocationService');
      let caught;
      try {
        await service.getCurrentLocation({ timeout: 50 });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(Error);
      expect(caught.message).toBe('Location permission not granted');
      expect(caught.userMessage).toBeUndefined();
    });
  });

  describe('CaptureLocation', () => {
    it('reports no problem to anyone when a native fix fails, and gives no place', async () => {
      jest.isolateModules(() => {});
      jest.spyOn(console, 'log').mockImplementation(() => {});
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const capture = require('../services/CaptureLocation');
      const { default: service } = require('../services/LocationService');
      const listener = jest.fn();
      capture.onLocationProblem(listener);
      capture.clearCachedLocation();
      capture.setCaptureEnabled(true);
      jest.spyOn(service, 'getCurrentLocation').mockRejectedValue(new Error('Location permission not granted'));
      jest.spyOn(service, 'getLastKnownLocation').mockResolvedValue(null);
      expect(await capture.stampLocation()).toBeNull();
      expect(listener).not.toHaveBeenCalled();
      // The memory is still saved untouched.
      const item = { kind: 'text' };
      expect(await capture.withLocation(item)).toBe(item);
    });
  });

  describe('CaptureDraftStore', () => {
    it('keeps every piece of a stored draft, with no check of blob addresses and no notice', async () => {
      const store = require('../services/CaptureDraftStore');
      const fetchSpy = jest.fn(async () => {
        throw new TypeError('Failed to fetch');
      });
      global.fetch = fetchSpy;
      const photo = { localId: 'p1', kind: 'photo', capturedAt: '2026-11-08T10:00:00.000Z', location: null, uri: 'blob:http://x/dead' };
      mockRows.set('new', {
        id: 'new', entry_local_id: null, created_at: 't', updated_at: 't', base_updated_at: null,
        pieces_json: JSON.stringify([photo]),
      });
      const draft = await store.load('new');
      expect(draft.pieces).toEqual([photo]);
      expect(draft.droppedPieces).toBeUndefined();
      expect(draft.droppedMessage).toBeUndefined();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(JSON.parse(mockRows.get('new').pieces_json)).toEqual([photo]);
    });

    it('still copies captured media into its own folder, as before', async () => {
      const store = require('../services/CaptureDraftStore');
      const stored = await store.addPiece('new', {
        localId: 'p2', kind: 'photo', capturedAt: '2026-11-08T10:00:00.000Z', location: null, uri: 'file:///cache/a.jpg',
      });
      expect(FileSystem.copyAsync).toHaveBeenCalledTimes(1);
      expect(stored.uri).toBe('file:///documents/capture-drafts/new/p2.jpg');
      await store.discard('new');
    });
  });

  describe('microphoneGate and the recording screens', () => {
    it('says nothing about the microphone', () => {
      const gate = require('../web/microphoneGate');
      expect(gate.microphoneUnavailableMessage()).toBe('');
      expect(gate.microphoneDeniedMessage()).toBe('');
    });

    it('records with the phone own settings plus only a bit rate hint, as the screens pass them', () => {
      const gate = require('../web/microphoneGate');
      expect(gate.webRecordingOptions(undefined)).toEqual({ bitsPerSecond: 128000 });
    });
  });

  describe('FileService and contentHash (native paths)', () => {
    beforeEach(() => {
      global.fetch = jest.fn();
      URL.revokeObjectURL = jest.fn();
      FileSystem.getInfoAsync.mockImplementation(async () => ({ exists: true, size: 12 }));
      FileSystem.readAsStringAsync.mockImplementation(async () => 'text');
      FileSystem.readDirectoryAsync.mockImplementation(async () => []);
      jest.spyOn(console, 'log').mockImplementation(() => {});
      jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
      delete URL.revokeObjectURL;
      console.log.mockRestore();
      console.error.mockRestore();
      FileSystem.getInfoAsync.mockImplementation(async () => ({ exists: true }));
    });

    it('reaches the file system for every call, never fetch or the browser URL calls', async () => {
      const { default: files } = require('../services/FileService');
      files.initialized = false;
      const saved = await files.saveFile('file:///cache/a.jpg', 'image', 'a.jpg');
      expect(FileSystem.copyAsync).toHaveBeenCalledWith({ from: 'file:///cache/a.jpg', to: saved.localPath });
      expect(saved.localPath).toMatch(/^file:\/\//);
      expect(saved.size).toBe(12);

      FileSystem.getInfoAsync.mockClear();
      expect(await files.fileExists('file:///documents/x.jpg')).toBe(true);
      expect(await files.getFileInfo('file:///documents/x.jpg')).toEqual({ exists: true, size: 12 });
      expect(FileSystem.getInfoAsync).toHaveBeenCalledTimes(2);

      await files.deleteFile('blob:http://x/should-not-be-revoked');
      expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(1);
      expect(await files.readAsString('file:///documents/x.txt')).toBe('text');
      expect(FileSystem.readAsStringAsync).toHaveBeenCalledWith('file:///documents/x.txt', { encoding: 'utf8' });
      await files.readAsBase64('file:///documents/x.jpg');
      expect(FileSystem.readAsStringAsync).toHaveBeenLastCalledWith('file:///documents/x.jpg', { encoding: 'base64' });
      const usage = await files.getStorageUsage();
      expect(usage.total).toBe(0);
      expect(FileSystem.readDirectoryAsync).toHaveBeenCalled();

      expect(global.fetch).not.toHaveBeenCalled();
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    });

    it('a missing file is reported as before', async () => {
      const { default: files } = require('../services/FileService');
      FileSystem.getInfoAsync.mockImplementation(async () => ({ exists: false }));
      expect(await files.fileExists('file:///nope')).toBe(false);
      expect(await files.getFileInfo('file:///nope')).toBeNull();
    });

    it('contentHash reads through the file system and never fetches', async () => {
      jest.doMock('expo-crypto', () => ({
        digest: jest.fn(async () => new Uint8Array(32).buffer),
        CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
      }));
      let hash;
      await jest.isolateModulesAsync(async () => {
        const { contentHash } = require('../utils/contentHash');
        const fs2 = require('expo-file-system/legacy');
        fs2.readAsStringAsync.mockResolvedValue('AAAA');
        fs2.getInfoAsync.mockResolvedValue({ exists: true, size: 3 });
        hash = await contentHash('file:///documents/a.jpg');
        expect(fs2.readAsStringAsync).toHaveBeenCalled();
      });
      jest.dontMock('expo-crypto');
      expect(hash).toMatch(/^[0-9a-f]{64}$/);
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });

  describe('the screens and sheets that carry browser wording', () => {
    // These take their wording only from the two gates above, which answer empty natively; none of
    // them may reach the browser files directly. Their own suites cover the native behaviour.
    const fs = require('fs');
    const path = require('path');
    const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    const files = [
      'components/places/ShareMemorySheet.js',
      'screens/ImportScreen.js',
      'screens/InterviewModeScreen.js',
      'components/capture/VoiceRecorderBar.js',
      'components/capture/DualShutterCamera.js',
      'screens/capture/CaptureScreen.js',
    ];
    it.each(files)('%s never imports a .web file', (file) => {
      expect(read(file)).not.toMatch(/from\s+['"][^'"]*\.web['"]/);
    });
  });

  describe('App.js', () => {
    it('shows no banner and no web boundary behaviour on the native tree', () => {
      const source = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'App.js'), 'utf8');
      // The banner is mounted only inside the web branch; native keeps the bare navigator.
      expect(source).toMatch(/Platform\.OS === 'web' \? \([\s\S]*?<NoConnectionBanner \/>[\s\S]*?\) : \(\s*<AppNavigator \/>\s*\)/);
    });
  });
});
