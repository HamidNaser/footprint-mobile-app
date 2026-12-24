/**
 * 053 T16 -- InterviewModeScreen: "Record a story".
 *
 * Mounted through a real `@react-navigation/native-stack`, not in isolation -- research R4's bug
 * is specifically that `AppNavigator` registered this screen as a component reading `person`,
 * `place`, `memory`, `onClose` as PROPS it was never given (the real fix is `route.params` and
 * `navigation.goBack()`), which an isolated render driven by hand-built props would never catch:
 * it would happily hand the screen exactly the props it expects and prove nothing about what the
 * navigator actually gives it.
 */

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    ...actual,
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  MediaTypeOptions: { All: 'All', Images: 'Images' },
}));

// Pulled in transitively: InterviewModeScreen -> JournalComposeModal (for VisibilityOptions) ->
// MediaPicker.js -> expo-media-library, which cannot be imported under jest at all (same shape
// as expo-audio/expo-video in jest.setup.js -- it reaches native-only code at module scope).
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAssetInfoAsync: jest.fn(async () => ({})),
  getAssetsAsync: jest.fn(async () => ({ assets: [] })),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));

jest.mock('../../api/MediaApi', () => ({
  __esModule: true,
  default: { uploadMedia: jest.fn() },
}));

// Covers both this screen's direct `isEntryId` import and `interviewSession.js`'s own import of
// the other three -- same resolved module either way.
jest.mock('../../api/PlacesApi', () => ({
  startInterview: jest.fn(),
  updateInterview: jest.fn(),
  completeInterview: jest.fn(),
  isEntryId: (value) => typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value),
}));

const mockPermission = jest.fn(async () => ({ granted: true }));
const mockRecorder = { prepareToRecordAsync: jest.fn(async () => {}), record: jest.fn(), stop: jest.fn(async () => {}), uri: null };
jest.mock('expo-audio', () => ({
  useAudioRecorder: jest.fn(() => mockRecorder),
  setAudioModeAsync: jest.fn(async () => {}),
  requestRecordingPermissionsAsync: (...a) => mockPermission(...a),
  createAudioPlayer: jest.fn(),
  IOSOutputFormat: { MPEG4AAC: 'aac' },
  AudioQuality: { MEDIUM: 'medium', HIGH: 'high', LOW: 'low' },
  useAudioRecorderState: jest.fn(() => ({})),
  useAudioPlayer: jest.fn(() => ({})),
  RecordingPresets: { HIGH_QUALITY: { extension: '.m4a', web: { mimeType: 'audio/webm', bitsPerSecond: 128000 } } },
}));
jest.mock('../../web/microphoneGate', () => ({
  pickAudioMimeType: jest.fn(() => 'audio/mp4'),
  microphoneUnavailableMessage: jest.fn(() => ''),
  microphoneDeniedMessage: jest.fn(() => 'Mic is blocked.'),
}));

jest.mock('../../components/capture/SaveAudienceSheet', () => ({
  __esModule: true,
  default: () => null,
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import InterviewModeScreen from '../InterviewModeScreen';
import { startInterview, updateInterview, completeInterview } from '../../api/PlacesApi';
import { useAudioRecorder } from 'expo-audio';
const gate = require('../../web/microphoneGate');

global.IS_REACT_ACT_ENVIRONMENT = true;

const Stack = createNativeStackNavigator();

const PLACE = { id: 'swansea', name: 'Swansea' };
const REAL_ENTRY_ID = '68c000000000000000000009';

function Behind() {
  return React.createElement(Text, null, 'Behind');
}


let mounted = [];
const find = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];
const open = async () => {
  const navRef = React.createRef();
  let tree;
  await act(async () => {
    tree = renderer.create(React.createElement(NavigationContainer, { ref: navRef },
      React.createElement(Stack.Navigator, null,
        React.createElement(Stack.Screen, { name: 'Behind', component: Behind }),
        React.createElement(Stack.Screen, { name: 'InterviewMode', component: InterviewModeScreen }))));
  });
  mounted.push(tree);
  await act(async () => { navRef.current.navigate('InterviewMode', { person: { id: 'p1', firstName: 'Akram', name: 'Akram Naser' }, place: PLACE, questionCategory: 'landmark' }); });
  await act(async () => { await Promise.resolve(); });
  await act(async () => { tree.root.findAll((n) => n.props?.testID === 'interview-skip-button' && typeof n.props.onPress === 'function')[0].props.onPress(); });
  return tree;
};
const tapRecord = async (tree) => {
  const node = tree.root.findAll((n) => n.props?.testID === 'interview-record-button' && typeof n.props.onPress === 'function')[0];
  await act(async () => { await node.props.onPress(); });
};
const status = (tree) => { const n = find(tree, 'interview-status'); return n && [].concat(n.props.children).join(''); };

beforeEach(() => {
  jest.clearAllMocks();
  startInterview.mockResolvedValue({ id: 'i1' });
  gate.microphoneUnavailableMessage.mockReturnValue('');
  mockPermission.mockResolvedValue({ granted: true });
});
afterEach(() => { act(() => { mounted.forEach((t) => t.unmount()); }); mounted = []; });

describe('InterviewModeScreen recording in a phone browser (076 T029)', () => {
  it('records in the format the browser supports', async () => {
    await open();
    expect(useAudioRecorder.mock.calls[0][0].web.mimeType).toBe('audio/mp4');
  });
  it('shows the message and a typing box instead of a record button when the browser has no microphone', async () => {
    gate.microphoneUnavailableMessage.mockReturnValue('No mic here.');
    const tree = await open();
    expect(find(tree, 'interview-mic-unavailable').props.children).toBe('No mic here.');
    expect(tree.root.findAllByType(require('react-native').TextInput).length).toBeGreaterThan(0);
    expect(find(tree, 'interview-record-button')).toBeUndefined();
    expect(mockRecorder.record).not.toHaveBeenCalled();
  });
  it('says how to allow it when the person says no, and the screen carries on', async () => {
    mockPermission.mockResolvedValue({ granted: false });
    const tree = await open();
    await tapRecord(tree);
    expect(status(tree)).toBe('Mic is blocked.');
    expect(mockRecorder.record).not.toHaveBeenCalled();
    expect(find(tree, 'interview-skip-button')).toBeDefined();
  });
  it('keeps the installed apps own wording when no browser message is given', async () => {
    gate.microphoneDeniedMessage.mockReturnValue('');
    mockPermission.mockResolvedValue({ granted: false });
    const tree = await open();
    await tapRecord(tree);
    expect(status(tree)).toMatch(/Microphone access was blocked/);
  });
});
