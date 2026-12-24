// Feature 076 T029 (FR-009/FR-010): the Voice button in a phone browser. Checks the microphone
// first; if it is missing or blocked, the person is told (typing keeps working) and nothing records.
import React from 'react';
import renderer, { act } from 'react-test-renderer';

const mockRecorder = { prepareToRecordAsync: jest.fn(async () => {}), record: jest.fn(), stop: jest.fn(), getStatus: jest.fn(() => ({})), uri: null };
const mockPermission = jest.fn(async () => ({ granted: true }));
jest.mock('expo-audio', () => ({
  useAudioRecorder: jest.fn(() => mockRecorder),
  useAudioRecorderState: jest.fn(() => ({ isRecording: false, durationMillis: 0 })),
  setAudioModeAsync: jest.fn(async () => {}),
  requestRecordingPermissionsAsync: (...a) => mockPermission(...a),
  IOSOutputFormat: { MPEG4AAC: 'aac' },
  AudioQuality: { MEDIUM: 'medium' },
}));
jest.mock('../../../web/microphoneGate', () => ({
  webRecordingOptions: jest.fn(() => ({ mimeType: 'audio/mp4', bitsPerSecond: 128000 })),
  microphoneUnavailableMessage: jest.fn(() => ''),
  microphoneDeniedMessage: jest.fn(() => 'Mic is blocked.'),
}));

const { useAudioRecorder } = require('expo-audio');
const gate = require('../../../web/microphoneGate');
const VoiceRecorderBar = require('../VoiceRecorderBar').default;

const tapVoice = async (tree) => {
  const btn = tree.root.findAll((n) => n.props?.testID === 'voice-record-button' && typeof n.props.onPress === 'function')[0];
  await act(async () => {
    await btn.props.onPress();
  });
};
const mount = (props) => {
  let tree;
  act(() => {
    tree = createTracked(<VoiceRecorderBar onClip={jest.fn()} {...props} />);
  });
  return tree;
};

// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = renderer.create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

beforeEach(() => {
  jest.clearAllMocks();
  gate.microphoneUnavailableMessage.mockReturnValue('');
  mockPermission.mockResolvedValue({ granted: true });
});

it('records in the format the browser supports', () => {
  mount({});
  expect(useAudioRecorder.mock.calls[0][0].web.mimeType).toBe('audio/mp4');
});

it('shows the message and does not ask for the microphone when the browser has none', async () => {
  gate.microphoneUnavailableMessage.mockReturnValue('No mic here.');
  const onPermissionDenied = jest.fn();
  const tree = mount({ onPermissionDenied });
  await tapVoice(tree);
  expect(onPermissionDenied).toHaveBeenCalledWith('No mic here.');
  expect(mockPermission).not.toHaveBeenCalled();
  expect(mockRecorder.record).not.toHaveBeenCalled();
});

it('says how to allow it when the person says no, and the button stays', async () => {
  mockPermission.mockResolvedValue({ granted: false });
  const onPermissionDenied = jest.fn();
  const tree = mount({ onPermissionDenied });
  await tapVoice(tree);
  expect(onPermissionDenied).toHaveBeenCalledWith('Mic is blocked.');
  expect(mockRecorder.record).not.toHaveBeenCalled();
  expect(tree.root.findAll((n) => n.props?.testID === 'voice-record-button').length).toBeGreaterThan(0);
});

it('on the installed apps the denial still carries no argument', async () => {
  gate.microphoneDeniedMessage.mockReturnValue('');
  mockPermission.mockResolvedValue({ granted: false });
  const onPermissionDenied = jest.fn();
  const tree = mount({ onPermissionDenied });
  await tapVoice(tree);
  expect(onPermissionDenied).toHaveBeenCalledWith();
});
