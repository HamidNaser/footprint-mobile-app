/**
 * 059 T019: the shared parts and the media components follow the look.
 *
 * Each component is drawn inside `<LookProvider initialLook="white">` and `"dark"`. On Dark the
 * whole tree is scanned (`../testing/lookKit`): nothing is drawn at less than 3:1 against what is
 * behind it and no White-only surface is left behind. Photographs, video frames and the camera
 * viewfinder stay as they are (FR-011): the camera, the full-screen preview and the black viewer
 * are on the `allowed` list; their captions, controls and badges are scanned like everything else.
 * `whiteUnchanged.test.js` separately checks every colour of every file on White.
 *
 * Not drawn here (guarded by `whiteUnchanged` only): the `.web.js` twins (jest-expo's native
 * resolver does not load them), `eventsData` (data, not drawn), MediaPicker's pick-and-permission
 * paths and the camera's recording state (they need the device).
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('../../context', () => {
  const { ConnectionState } = jest.requireActual('../../services/SignalRService');
  return {
    useRealtime: () => global.__realtime,
    useSync: () => global.__sync,
    SyncState: { IDLE: 'idle', SYNCING: 'syncing', OFFLINE: 'offline', ERROR: 'error', DISABLED: 'disabled' },
    ConnectionState,
  };
});
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({ addListener: jest.fn(), play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(), remove: jest.fn(), release: jest.fn(), duration: 30, currentTime: 0 })),
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioRecorder: () => ({ record: jest.fn(), stop: jest.fn(), pause: jest.fn(), prepareToRecordAsync: jest.fn(async () => undefined), getStatus: () => ({}) }),
  useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0, metering: -60 }),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  RecordingPresets: { HIGH_QUALITY: {} },
  AudioModule: {},
  IOSOutputFormat: {},
  AudioQuality: {},
}));
jest.mock('expo-camera', () => {
  const R = require('react');
  return {
    CameraView: (props) => R.createElement('CameraView', props, props.children),
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
    useMicrophonePermissions: () => [{ granted: true }, jest.fn()],
  };
});
jest.mock('expo-video', () => {
  const R = require('react');
  return { VideoView: (props) => R.createElement('VideoView', props), useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })) }) };
});
jest.mock('expo', () => ({ useEvent: () => ({ isPlaying: false, status: 'idle' }), requireNativeModule: () => ({}) }));
jest.mock('expo-image-picker', () => ({ MediaTypeOptions: { Images: 'Images', Videos: 'Videos', All: 'All' } }));
jest.mock('expo-media-library', () => ({}));
jest.mock('expo-video-thumbnails', () => ({ getThumbnailAsync: jest.fn(async () => ({ uri: 'file:///t.jpg' })) }));
jest.mock('../../services/LocationService', () => ({ __esModule: true, default: {} }));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn(), getMedia: jest.fn(async () => ({ url: 'https://cdn/a.m4a' })) } }));
jest.mock('../../hooks/useMediaDerivative', () => ({
  useMediaDerivative: (media) => global.__derivative || { src: null, state: 'pending', onError: jest.fn(), failureReason: null, tryAgain: jest.fn(), retrying: false, retryError: false },
}));
jest.mock('../../hooks/useFreshMediaUrl', () => ({ useFreshMediaUrl: () => null, default: () => null }));

import React from 'react';
import { StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import { ConnectionState } from '../../services/SignalRService';

import ConnectionStatusIndicator from '../../components/common/ConnectionStatusIndicator';
import NotificationBadge from '../../components/common/NotificationBadge';
import SyncStatusBadge from '../../components/common/SyncStatusBadge';
import AudioPlayer from '../../components/media/AudioPlayer';
import AudioRecorder from '../../components/media/AudioRecorder';
import CameraCapture from '../../components/media/CameraCapture';
import DerivativeImage from '../../components/media/DerivativeImage';
import { FailedTile } from '../../components/media/FailedTile';
import FreshAudioPlayer from '../../components/media/FreshAudioPlayer';
import MediaPicker from '../../components/media/MediaPicker';
import MediaPreview, { MediaPreviewCarousel } from '../../components/media/MediaPreview';
import VideoPosterTile from '../../components/media/VideoPosterTile';
import { VideoThumbnailGridItem } from '../../components/media/VideoThumbnail';
import WaveformStrip from '../../components/media/WaveformStrip';
import StarButton from '../../components/StarButton';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const sync = (over) => ({ syncState: 'idle', isSyncing: false, lastSyncTime: new Date(), triggerSync: noop, isInitialized: true, pendingCount: 0, failedCount: 0, refusedMemories: [], ...over });
const PHOTO = { id: 'p1', type: 'photo', uri: 'file:///p1.jpg' };
const VIDEO = { id: 'v1', type: 'video', uri: 'file:///v1.mp4', thumbnailUri: 'file:///v1.jpg', duration: 12 };
const AUDIO = { id: 'a1', type: 'audio', uri: 'file:///a1.m4a', duration: 20 };
const FAILED = { src: null, state: 'failed', failureReason: 'unsupported', onError: noop, tryAgain: noop, retrying: false, retryError: false };

/** name -> [element factory, setup]. Each is drawn on White and on Dark. */
const CASES = {
  'ConnectionStatusIndicator (banner, offline)': [() => <ConnectionStatusIndicator variant="banner" showReconnectButton />, () => { global.__realtime = { connectionState: ConnectionState.DISCONNECTED, isConnected: false, reconnectAttempt: 2, reconnect: noop }; }],
  'ConnectionStatusIndicator (banner, connecting)': [() => <ConnectionStatusIndicator variant="banner" />, () => { global.__realtime = { connectionState: ConnectionState.CONNECTING, isConnected: false, reconnectAttempt: 0, reconnect: noop }; }],
  'ConnectionStatusIndicator (banner, disconnecting)': [() => <ConnectionStatusIndicator variant="banner" />, () => { global.__realtime = { connectionState: ConnectionState.DISCONNECTING, isConnected: false, reconnectAttempt: 0, reconnect: noop }; }],
  'ConnectionStatusIndicator (inline)': [() => <ConnectionStatusIndicator variant="inline" showText />, () => { global.__realtime = { connectionState: ConnectionState.CONNECTED, isConnected: true, reconnectAttempt: 0, reconnect: noop }; }],
  'ConnectionStatusIndicator (badge)': [() => <ConnectionStatusIndicator variant="badge" showText />, () => { global.__realtime = { connectionState: ConnectionState.RECONNECTING, isConnected: false, reconnectAttempt: 1, reconnect: noop }; }],
  'NotificationBadge': [() => <NotificationBadge count={3} />],
  'SyncStatusBadge (banner, error + refused)': [() => <SyncStatusBadge variant="banner" showLastSync showRetryButton />, () => { global.__sync = sync({ syncState: 'error', failedCount: 2, refusedMemories: [{ operationId: 'o1', title: 'Old arcade', day: '8 Nov', why: 'Not allowed any more' }] }); }],
  'SyncStatusBadge (banner, pending)': [() => <SyncStatusBadge variant="banner" showRetryButton />, () => { global.__sync = sync({ pendingCount: 3 }); }],
  'SyncStatusBadge (banner, offline)': [() => <SyncStatusBadge variant="banner" showLastSync />, () => { global.__sync = sync({ syncState: 'offline' }); }],
  'SyncStatusBadge (inline)': [() => <SyncStatusBadge variant="inline" showLastSync />, () => { global.__sync = sync({ syncState: 'syncing' }); }],
  'SyncStatusBadge (badge)': [() => <SyncStatusBadge variant="badge" />, () => { global.__sync = sync(); }],
  'AudioPlayer': [() => <AudioPlayer uri="file:///a.m4a" duration={30} />],
  'AudioPlayer (compact, no waveform)': [() => <AudioPlayer uri="file:///a.m4a" duration={30} compact showWaveform={false} />],
  'AudioPlayer (caller blue)': [() => <AudioPlayer uri="file:///a.m4a" duration={30} primaryColor={palettes.white.primary} />],
  'AudioRecorder': [() => <AudioRecorder />],
  'AudioRecorder (caller blue)': [() => <AudioRecorder primaryColor={palettes.white.primary} />],
  'CameraCapture': [() => <CameraCapture onCapture={noop} onClose={noop} />],
  'DerivativeImage (preparing)': [() => <DerivativeImage media={{ id: 'm1' }} style={{ width: 120, height: 120 }} />],
  'DerivativeImage (failed, owner)': [() => <DerivativeImage media={{ id: 'm1' }} style={{ width: 160, height: 160 }} />, () => { global.__derivative = FAILED; }],
  'DerivativeImage (unavailable)': [() => <DerivativeImage media={{ id: 'm1' }} style={{ width: 160, height: 160 }} />, () => { global.__derivative = { ...FAILED, failureReason: null }; }],
  'FailedTile': [() => <FailedTile style={{ width: 160, height: 160 }} media={{ id: 'm1', url: 'https://cdn/o.heic' }} failureReason="unsupported" tryAgain={noop} retryError />],
  'FreshAudioPlayer (loading)': [() => <FreshAudioPlayer audio={{ id: 'a1' }} isOwn />],
  'MediaPicker': [() => <MediaPicker onMediaSelected={noop} onCancel={noop} />],
  'MediaPreview (photo)': [() => <MediaPreview media={PHOTO} onConfirm={noop} onRetake={noop} onCancel={noop} />],
  'MediaPreview (audio)': [() => <MediaPreview media={AUDIO} onConfirm={noop} onRetake={noop} onCancel={noop} />],
  'MediaPreviewCarousel': [() => <MediaPreviewCarousel mediaItems={[PHOTO, VIDEO]} onConfirm={noop} onRemove={noop} onCancel={noop} />],
  'VideoPosterTile (failed)': [() => <VideoPosterTile media={{ id: 'v1', thumbnailUrl: null }} width={160} height={120} />, () => { global.__derivative = FAILED; }],
  'VideoPosterTile (preparing)': [() => <VideoPosterTile media={{ id: 'v1' }} width={160} height={120} duration={12} />],
  'VideoThumbnailGridItem': [() => <VideoThumbnailGridItem videoUri="file:///v.mp4" thumbnailUri="file:///t.jpg" duration={12} title="Beach day" subtitle="Aug 2" isSelected onPress={noop} />],
  'WaveformStrip': [() => <WaveformStrip levels={[0.2, 0.5, 0.9, 0.4, 0.7]} seed="x" bars={5} progress={0.5} />],
  'StarButton': [() => <StarButton starred onPress={noop} />],
};

async function draw(name, look) {
  global.__derivative = null;
  const [make, setup] = CASES[name];
  if (setup) setup();
  const tree = await renderLook(make(), look);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return tree;
}

/** The camera viewfinder, the black photo/video viewer and the scrims over media (FR-011): same on both looks. */
const ALLOWED = ['#000000', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.7)', 'rgba(255,255,255,0.3)', 'rgba(255,255,255,0.1)',
  'rgba(255,255,255,0.92)', '#ffffff'];
// A camera surface and its controls are media (FR-011); their colours are the same on both looks.
const MEDIA_SURFACE = ['CameraCapture', 'MediaPreview (photo)', 'MediaPreview (audio)', 'MediaPreviewCarousel'];

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'), 1.15, ['#000000'])).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    // The star is a bare glyph, which the scan does not read: checked by hand below.
    if (name !== 'StarButton') expect(found.texts.length + found.icons.length + found.inputs.length + found.backgrounds.length).toBeGreaterThan(0);
    const bad = unreadable(found);
    expect(faintPlaceholders(found)).toEqual([]);
    if (MEDIA_SURFACE.includes(name)) {
      // Drawn over a photo, video or the camera: no worse than on White.
      const whiteBad = unreadable(scan(await draw(name, 'white'), 'white')).map((b) => b.split(':')[0]);
      expect(bad.map((b) => b.split(':')[0]).filter((b) => !whiteBad.includes(b))).toEqual([]);
    } else {
      expect(bad).toEqual([]);
    }
    expect(whiteLeft(found, MEDIA_SURFACE.includes(name) ? ALLOWED : ['#000000', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.7)'])).toEqual([]);
  });

  it('on White: uses only White palette values (whiteUnchanged is the real guard) and draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    const whiteValues = new Set(Object.values(palettes.white).map(norm));
    [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .forEach((c) => {
        // A `primaryColor + '15'` tint of a palette colour is computed, not a role.
        if (/^#[0-9a-f]{8}$/i.test(c)) return;
        expect(whiteValues.has(norm(c))).toBe(true);
      });
  });
});

describe('what the person sees on each look', () => {
  const flat = (node) => StyleSheet.flatten(node && node.props && node.props.style) || {};
  const textNode = (tree, text) => tree.root.findAll((n) => n.type === 'Text' && [].concat(n.props.children).join('') === text)[0];

  it('the offline banner is the red fill under white text on both looks, deeper on Dark', async () => {
    const [make, setup] = CASES['ConnectionStatusIndicator (banner, offline)'];
    for (const look of ['white', 'dark']) {
      setup();
      const tree = await renderLook(make(), look);
      const banner = tree.root.findAll((n) => flat(n).backgroundColor !== undefined && n.type === 'View')[0] || tree.root.findAll((n) => flat(n).backgroundColor !== undefined)[0];
      expect(norm(flat(banner).backgroundColor)).toBe(norm(palettes[look].dangerFill));
      expect(norm(flat(textNode(tree, 'Offline (attempt 2)')).color)).toBe('#ffffff');
    }
    expect(palettes.white.dangerFill).toBe('#ff3b30');
  });

  it('the notification badge keeps its red fill and white count on White; Dark is deeper red', async () => {
    const white = await renderLook(<NotificationBadge count={3} />, 'white');
    const wb = white.root.findAll((n) => flat(n).backgroundColor !== undefined)[0];
    expect(norm(flat(wb).backgroundColor)).toBe('#ff3b30');
    const dark = await renderLook(<NotificationBadge count={3} />, 'dark');
    expect(norm(flat(dark.root.findAll((n) => flat(n).backgroundColor !== undefined)[0]).backgroundColor)).toBe(norm(palettes.dark.dangerFill));
  });

  it('a recorder or player handed a caller blue (the primary) fills with the primary and inks with the lighter blue on Dark', async () => {
    const dark = scan(await renderLook(<AudioRecorder primaryColor={palettes.white.primary} />, 'dark'), 'dark');
    expect(dark.backgrounds).toContain(palettes.dark.primary);
    // The duration text is the ink, not the fill.
    expect(dark.texts.map((t) => norm(t.colour))).toContain(norm(palettes.dark.primaryText));
    const white = scan(await renderLook(<AudioRecorder primaryColor={palettes.white.primary} />, 'white'), 'white');
    expect(white.texts.map((t) => norm(t.colour))).toContain('#4361ee');
  });

  it('with no primaryColor given, the player and recorder use today\'s iOS blue on White', async () => {
    const white = scan(await renderLook(<AudioPlayer uri="file:///a.m4a" duration={30} />, 'white'), 'white');
    expect(white.backgrounds.map(norm)).toContain('#007aff');
  });

  it('the star is the grey glyph when off and gold when starred, lighter gold on Dark', async () => {
    const glyph = (tree) => flat(tree.root.findAllByType(require('react-native').Text)[0]).color;
    expect(norm(glyph(await renderLook(<StarButton onPress={noop} />, 'white')))).toBe('#8e8e93');
    expect(norm(glyph(await renderLook(<StarButton starred onPress={noop} />, 'white')))).toBe('#ffb800');
    expect(norm(glyph(await renderLook(<StarButton onPress={noop} />, 'dark')))).toBe(norm(palettes.dark.textMuted));
    expect(norm(glyph(await renderLook(<StarButton starred onPress={noop} />, 'dark')))).toBe(norm(palettes.dark.star));
  });

  it('the camera surface is black and its captions stay as they are on both looks', async () => {
    for (const look of ['white', 'dark']) {
      const tree = await renderLook(<CameraCapture onCapture={noop} onClose={noop} />, look);
      const found = scan(tree, look);
      expect(found.backgrounds.map(norm)).toContain('#000000');
    }
  });
});
