/**
 * 059 T012: Home, capture and sign-in follow the look.
 *
 * Each piece is drawn inside `<LookProvider initialLook="white">` and `"dark"`. On Dark the whole
 * tree is scanned (`../testing/lookKit`): no text, icon or input is drawn at less than 3:1
 * against what is behind it (a Text with no colour is black, so an unmoved one fails), and no
 * White-only surface colour is left behind. On White the same nodes still resolve to today's
 * values. `whiteUnchanged.test.js` separately checks every colour of every file of the group.
 *
 * Not drawn here, so only the White guard covers them: VoiceRecorderBar's recording bar, the
 * camera's recording pill and notices, and CaptureScreen's menu.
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

const mockAuth = {
  user: { id: 'me', email: 'a@b.c', name: 'Nadia' },
  accessToken: 'tok',
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
  getPasswordState: jest.fn(),
  changePassword: jest.fn(),
  requestPasswordReset: jest.fn(),
  resetPasswordWithCode: jest.fn(),
  noteDeletionScheduled: jest.fn(),
  dismissDeletionScheduled: jest.fn(),
};
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));
// 068 T038: HomeFilterBar's Suggestions badge now mounts a real NotificationBadge, which reads
// useRealtime unconditionally (even when given an explicit count) -- added here so this mock of
// the whole '../../context' barrel still satisfies it.
jest.mock('../../context', () => ({
  useSync: () => ({ triggerSync: jest.fn(async () => ({ success: true })) }),
  useRealtime: () => ({ isConnected: true, unreadNotificationCount: 0, notifications: [] }),
}));
jest.mock('../../database', () => ({ getDatabase: async () => ({ getFirstAsync: async () => ({ count: 0 }) }) }));
jest.mock('../../api/AccountApi', () => ({
  __esModule: true,
  requestAccountDeletion: jest.fn(),
  getDeletionProofOptions: jest.fn(async () => ({ ok: false })),
  AccountDeletionResult: { PENDING: 'pending', PROOF_FAILED: 'ProofFailed', HIDE_FAILED: 'HideFailed', NETWORK: 'network' },
}));
jest.mock('../../services/AccountWipe', () => ({ wipeLocalAccount: jest.fn(async () => ({ complete: true, failures: [] })) }));
jest.mock('expo-auth-session/providers/google', () => ({ useAuthRequest: () => [{ ready: true }, null, jest.fn()] }));
jest.mock('expo-auth-session/providers/facebook', () => ({ useAuthRequest: () => [null, null, jest.fn()] }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('../../config/oauth.config', () => ({ googleAuthConfig: {}, isGoogleOAuthConfigured: () => true, GOOGLE_SCOPES: [] }));
jest.mock('../../config/web.config', () => ({ privacyPolicyUrl: () => 'https://x/p', termsUrl: () => 'https://x/t' }));
jest.mock('../../context/PrivacyStatusContext', () => ({
  usePrivacyStatus: () => ({ due: ['findability'], apply: jest.fn() }),
}));
jest.mock('../../services/PrivacyChoicesService', () => ({
  getPlaces: jest.fn(async () => [{ code: 'US-CA', name: 'California' }, { code: 'DE', name: 'Germany' }]),
}));
jest.mock('../../api/StoryBacklogApi', () => ({
  getStoryBacklog: jest.fn(async () => ({
    count: 6, skippedCount: 0, latestImportId: 'imp-1', places: [], skipped: [],
    next: { entryId: 'e1', journalId: 'j1', placeName: 'Toronto', date: '2019-06-14', datePrecision: 'day', photoCount: 3, thumbnailUrl: null },
  })),
}));
jest.mock('../../services/openMemoryToWrite', () => ({ openMemoryToWrite: jest.fn() }));
jest.mock('../../services/storyBacklogSession', () => ({ storyBacklogSession: { start: jest.fn() }, writeParams: jest.fn() }));
jest.mock('@react-navigation/native', () => {
  const R = require('react');
  return { useFocusEffect: (effect) => { R.useEffect(() => effect(), [effect]); } };
});
jest.mock('../../services/AudienceService', () => ({
  listGroups: jest.fn(async () => [{ id: 'g1', name: 'Cousins', memberCount: 3 }]),
  groupPeople: jest.fn(async () => []),
  connections: jest.fn(async () => ({ family: [], friends: [] })),
  previewFamily: jest.fn(async () => ({ close: [], all: [], notSet: [] })),
}));
jest.mock('../../components/journal/FreshVoicePlayer', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('../../components/capture/PeopleChooser', () => ({ __esModule: true, default: () => null }));
jest.mock('../../components/events/EventCard', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-audio', () => ({
  useAudioRecorder: () => ({ id: 'r', uri: null, isRecording: false, prepareToRecordAsync: jest.fn(), record: jest.fn(), stop: jest.fn() }),
  useAudioRecorderState: () => ({ isRecording: false, durationMillis: 0, metering: -60 }),
  setAudioModeAsync: jest.fn(async () => undefined),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  IOSOutputFormat: {},
  AudioQuality: {},
}));
let mockCameraGranted = true;
jest.mock('expo-camera', () => {
  const R = require('react');
  return {
    CameraView: (props) => R.createElement('CameraView', props, props.children),
    useCameraPermissions: () => [{ granted: mockCameraGranted, canAskAgain: true }, jest.fn()],
    useMicrophonePermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  };
});

import React from 'react';
import { Text, View } from 'react-native';
import { act } from 'react-test-renderer';
import { renderLook, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';

import HomeChips from '../../components/home/HomeChips';
import HomeFilterBar from '../../components/home/HomeFilterBar';
import HomeEventLine from '../../components/home/HomeEventLine';
import StoryCard from '../../components/home/StoryCard';
import CaptureDock from '../../components/capture/CaptureDock';
import PieceList from '../../components/capture/PieceList';
import VoiceRecorderBar from '../../components/capture/VoiceRecorderBar';
import SaveAudienceSheet from '../../components/capture/SaveAudienceSheet';
import DualShutterCamera from '../../components/capture/DualShutterCamera';
import AccountDeletionDone from '../../components/auth/AccountDeletionDone';
import ForgotPasswordModal from '../../components/auth/ForgotPasswordModal';
import ChoiceQuestionScreen from '../../screens/PrivacyQuestions/ChoiceQuestionScreen';
import LivesInScreen from '../../screens/PrivacyQuestions/LivesInScreen';
import LoginScreen from '../../screens/LoginScreen';
import ChangePasswordScreen from '../../screens/ChangePasswordScreen';
import DeleteAccountScreen from '../../screens/DeleteAccountScreen';
import PrivacyQuestionsGate from '../../screens/PrivacyQuestions/PrivacyQuestionsGate';
import { FINDABILITY } from '../../screens/PrivacyQuestions/wording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const AT = new Date(2026, 10, 8, 9, 1).toISOString();
const PIECES = [
  { localId: 'a', kind: 'text', content: 'A note', capturedAt: AT, location: { name: 'Old arcade' } },
  { localId: 'b', kind: 'audio', uri: 'file:///c.m4a', duration: 31, capturedAt: AT },
  { localId: 'c', kind: 'photo', uri: 'file:///p.jpg', width: 10, height: 10, capturedAt: AT },
  { localId: 'd', kind: 'video', uri: 'file:///v.mov', duration: 12, capturedAt: AT },
];
const noop = () => {};

/** name -> [element factory, extra setup]. Each is drawn on White and on Dark. */
const CASES = {
  HomeChips: () => <HomeChips value="family" onChange={noop} />,
  HomeFilterBar: () => <HomeFilterBar value="foryou" onChange={noop} suggestionsCount={2} />,
  HomeEventLine: () => <HomeEventLine event={{ title: 'Family dinner', date: '2026-12-02T18:00:00' }} />,
  StoryCard: () => <StoryCard navigation={{ navigate: noop }} />,
  CaptureDock: () => <CaptureDock onType={noop} onCamera={noop} voice={<View />} />,
  PieceList: () => <PieceList pieces={PIECES} onRemove={noop} onChangeText={noop} onBlurText={noop} />,
  VoiceRecorderBar: () => <VoiceRecorderBar onClip={noop} />,
  SaveAudienceSheet: () => <SaveAudienceSheet visible onChoose={noop} onDismiss={noop} />,
  DualShutterCamera: () => <DualShutterCamera onShot={noop} onDone={noop} onClose={noop} />,
  'DualShutterCamera (camera refused)': () => <DualShutterCamera onShot={noop} onDone={noop} onClose={noop} />,
  AccountDeletionDone: () => <AccountDeletionDone dueDate="26 December 2026" wiped onFinish={noop} />,
  ForgotPasswordModal: () => <ForgotPasswordModal visible initialEmail="a@b.c" onClose={noop} onDone={noop} />,
  'Privacy question (two buttons)': () => <ChoiceQuestionScreen copy={FINDABILITY} onChoose={noop} saving={false} error onSignOut={noop} />,
  'PrivacyQuestionsGate (the full-screen cover)': () => <PrivacyQuestionsGate />,
  'Privacy question (lives in)': () => <LivesInScreen accessToken="t" onSave={noop} saving={false} error={false} onSignOut={noop} />,
  LoginScreen: () => <LoginScreen />,
  ChangePasswordScreen: () => <ChangePasswordScreen navigation={{ goBack: noop }} />,
  DeleteAccountScreen: () => <DeleteAccountScreen navigation={{ goBack: noop, setOptions: noop }} />,
};

async function draw(name, look) {
  mockCameraGranted = name !== 'DualShutterCamera (camera refused)';
  mockAuth.getPasswordState.mockResolvedValue({ hasPassword: true, signInWith: ['google'] });
  const tree = await renderLook(CASES[name](), look);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return tree;
}

const flat = (node) => require('react-native').StyleSheet.flatten(node && node.props && node.props.style) || {};
const byTestId = (tree, id) => tree.root.findAll((n) => n.props && n.props.testID === id)[0];

describe.each(Object.keys(CASES))('%s', (name) => {
  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const tree = await draw(name, 'dark');
    const found = scan(tree, 'dark');
    expect(found.texts.length + found.icons.length + found.inputs.length).toBeGreaterThan(0);
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    // The camera's shutter ring and controls are media surfaces (FR-011): plain white there is deliberate.
    const allowed = name.startsWith('DualShutterCamera') ? ['#000000', 'rgba(0,0,0,0.35)', '#ffffff'] : ['#000000', 'rgba(0,0,0,0.35)'];
    expect(whiteLeft(found, allowed)).toEqual([]);
  });

  it('on White: uses only White palette values (whiteUnchanged is the real guard) and draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    // Every colour White draws is a White palette value (never a Dark one that leaked in).
    const whiteValues = new Set(Object.values(palettes.white).map(norm));
    [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .forEach((c) => expect(whiteValues.has(norm(c))).toBe(true));
  });
});

describe('Dark takes the page from the palette', () => {
  it('Home chips and filter: selected chip is the Dark accent, unselected is a panel, distinguishable from the Dark page', async () => {
    const dark = await renderLook(<HomeChips value="family" onChange={noop} />, 'dark');
    expect(norm(flat(byTestId(dark, 'home-chip-family')).backgroundColor)).toBe(norm(palettes.dark.accent));
    expect(norm(flat(byTestId(dark, 'home-chip-all')).backgroundColor)).not.toBe(norm(palettes.dark.background));
    expect(norm(flat(byTestId(dark, 'home-chip-all')).backgroundColor)).toBe('#16263f');
  });
  it('White chips are exactly today', async () => {
    const white = await renderLook(<HomeChips value="family" onChange={noop} />, 'white');
    expect(norm(flat(byTestId(white, 'home-chip-family')).backgroundColor)).toBe('#007aff');
    expect(norm(flat(byTestId(white, 'home-chip-all')).backgroundColor)).toBe('#f2f2f7');
  });
  it('White dock is exactly today; Dark dock is a Dark panel', async () => {
    const el = <CaptureDock onType={noop} onCamera={noop} voice={<View />} />;
    const white = flat(byTestId(await renderLook(el, 'white'), 'capture-dock'));
    expect([norm(white.backgroundColor), norm(white.borderTopColor)]).toEqual(['#ffffff', '#e5e5ea']);
    const dark = flat(byTestId(await renderLook(el, 'dark'), 'capture-dock'));
    expect(norm(dark.backgroundColor)).toBe(norm(palettes.dark.surface));
  });
  it('the camera keeps its black viewfinder surround on both looks', async () => {
    for (const look of ['white', 'dark']) {
      mockCameraGranted = false;
      const tree = await renderLook(<DualShutterCamera onShot={noop} onDone={noop} onClose={noop} />, look);
      const denied = byTestId(tree, 'camera-permission-denied');
      expect(norm(flat(denied).backgroundColor)).toBe('#000000');
    }
  });
});
