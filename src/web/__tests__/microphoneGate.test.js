// Feature 076 T029 (FR-009/FR-010): the one place the two recording screens ask "may I record?".
jest.mock('../abilities', () => ({
  checkAbility: jest.fn(),
  permissionDeniedMessage: jest.fn(() => ({ ability: 'microphone', available: false, message: 'Mic is blocked.' })),
}));
const { Platform } = require('react-native');
const { checkAbility, permissionDeniedMessage } = require('../abilities');
const {
  pickAudioMimeType,
  microphoneUnavailableMessage,
  microphoneDeniedMessage,
} = require('../microphoneGate');

describe('pickAudioMimeType (the formats this phone browser can record)', () => {
  const fake = (...supported) => ({ isTypeSupported: (t) => supported.includes(t) });
  it('uses webm where the browser records it (Chrome)', () => {
    expect(pickAudioMimeType(fake('audio/webm', 'audio/webm;codecs=opus'))).toBe('audio/webm');
  });
  it('uses mp4 where webm is not supported (iOS Safari)', () => {
    expect(pickAudioMimeType(fake('audio/mp4'))).toBe('audio/mp4');
  });
  it('returns undefined when nothing is supported or there is no MediaRecorder', () => {
    expect(pickAudioMimeType(fake())).toBeUndefined();
    expect(pickAudioMimeType(undefined)).toBeUndefined();
  });
});

describe('microphoneUnavailableMessage', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
    jest.clearAllMocks();
  });
  it('is the shared message when the browser has no microphone to give', () => {
    Platform.OS = 'web';
    checkAbility.mockReturnValue({ ability: 'microphone', available: false, message: 'No mic here.' });
    expect(microphoneUnavailableMessage()).toBe('No mic here.');
    expect(checkAbility).toHaveBeenCalledWith('microphone');
  });
  it('is empty when the microphone is there', () => {
    Platform.OS = 'web';
    checkAbility.mockReturnValue({ ability: 'microphone', available: true, message: '' });
    expect(microphoneUnavailableMessage()).toBe('');
  });
  it('is empty on the installed apps, which are not asked', () => {
    Platform.OS = 'ios';
    expect(microphoneUnavailableMessage()).toBe('');
    expect(checkAbility).not.toHaveBeenCalled();
  });
});

describe('microphoneDeniedMessage', () => {
  const original = Platform.OS;
  afterEach(() => {
    Platform.OS = original;
  });
  it('says how to allow it, in the browser', () => {
    Platform.OS = 'web';
    expect(microphoneDeniedMessage()).toBe('Mic is blocked.');
    expect(permissionDeniedMessage).toHaveBeenCalledWith('microphone');
  });
  it('is empty on the installed apps, so their own wording stays', () => {
    Platform.OS = 'android';
    expect(microphoneDeniedMessage()).toBe('');
  });
});

describe('the recording format option (no supported type)', () => {
  it('leaves mimeType out of the options so the browser chooses', () => {
    const { webRecordingOptions } = require('../microphoneGate');
    expect(webRecordingOptions({ isTypeSupported: () => false })).toEqual({ bitsPerSecond: 128000 });
    expect(webRecordingOptions({ isTypeSupported: (t) => t === 'audio/mp4' })).toEqual({ mimeType: 'audio/mp4', bitsPerSecond: 128000 });
  });
});
