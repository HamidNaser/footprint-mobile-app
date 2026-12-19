/**
 * 069 final review fix: the Hub refuses turning a published event back into a draft
 * (409 event_published), so editing a published event never offers the Publish switch.
 */
jest.mock('expo-media-library', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-video', () => ({ VideoView: () => null, useVideoPlayer: () => ({}) }));
jest.mock('expo-video-thumbnails', () => ({}));
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{}, jest.fn()], useMicrophonePermissions: () => [{}, jest.fn()] }));
jest.mock('@react-native-community/datetimepicker', () => () => null);

import { buildInitialForm, canChoosePublish } from '../EventFormScreen';

describe('EventFormScreen publish rule', () => {
  it('an edited published event keeps publish true and does not offer the switch', () => {
    const event = { status: 'published', title: 'x', location: {} };
    expect(buildInitialForm(event).publish).toBe(true);
    expect(canChoosePublish(true, event)).toBe(false);
  });
  it('a draft being edited, and a new event, offer the switch', () => {
    expect(canChoosePublish(true, { status: 'draft' })).toBe(true);
    expect(canChoosePublish(false, null)).toBe(true);
  });
});
