/**
 * @jest-environment jsdom
 */
// Feature 076 T028 (FR-009): the capture screen's camera in a phone browser. A plain photo
// camera where the browser allows it; otherwise the shared message with "Choose a photo instead".
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('../../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'camera', available: true, message: '' })),
  permissionDeniedMessage: jest.fn(() => ({ ability: 'camera', available: false, message: 'Camera is blocked.' })),
  fileUnreadableMessage: () => 'Unreadable file.',
}));
const mockTake = jest.fn();
let mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
const mockRequest = jest.fn();
jest.mock('expo-camera', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    CameraView: R.forwardRef((props, ref) => {
      R.useImperativeHandle(ref, () => ({ takePictureAsync: mockTake }));
      return R.createElement(View, { testID: 'web-camera-preview' });
    }),
    useCameraPermissions: () => [mockPermission, mockRequest],
  };
});
jest.mock('../../media/MediaPicker.web', () => ({
  pickMedia: jest.fn(),
  MediaPickerType: { IMAGES: 'images' },
}));

const { checkAbility } = require('../../../web/abilities');
const { pickMedia } = require('../../media/MediaPicker.web');
const Camera = require('../DualShutterCamera.web').default;

const leaves = (n) =>
  n == null ? [] : typeof n === 'string' ? [n] : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children);
const texts = (r) => leaves(r.toJSON()).join(' | ');
const byId = (r, id) => r.root.findAllByProps({ testID: id }).find((n) => typeof n.props.onPress === 'function');

const mount = async (props = {}) => {
  let r;
  await act(async () => {
    r = createTracked(<Camera onShot={jest.fn()} onDone={jest.fn()} onClose={jest.fn()} {...props} />);
  });
  return r;
};

// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = TestRenderer.create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
  checkAbility.mockReturnValue({ ability: 'camera', available: true, message: '' });
});

describe('DualShutterCamera (web)', () => {
  it('takes a photo with the browser camera and reports one piece', async () => {
    mockTake.mockResolvedValue({ uri: 'data:image/jpeg;base64,AA', width: 640, height: 480 });
    const onShot = jest.fn();
    const r = await mount({ onShot });
    await act(async () => {
      byId(r, 'camera-photo-shutter').props.onPress();
    });
    expect(onShot).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'photo', uri: 'data:image/jpeg;base64,AA', width: 640, height: 480, capturedAt: expect.any(String) }),
    );
  });

  it('tells the screen when a capture produced nothing', async () => {
    mockTake.mockRejectedValue(new Error('no'));
    const onCaptureFailed = jest.fn();
    const r = await mount({ onCaptureFailed });
    await act(async () => {
      byId(r, 'camera-photo-shutter').props.onPress();
    });
    expect(onCaptureFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'photo', reason: 'capture-failed' }));
  });

  it('shows the shared message and Choose a photo instead when the camera is missing or the page is not secure', async () => {
    checkAbility.mockReturnValue({ ability: 'camera', available: false, message: "Your browser can't use the camera here." });
    const r = await mount();
    expect(texts(r)).toContain("Your browser can't use the camera here.");
    expect(r.root.findAllByProps({ testID: 'web-camera-preview' })).toHaveLength(0);
    expect(byId(r, 'camera-choose-photo-button')).toBeTruthy();
    expect(byId(r, 'camera-close-button')).toBeTruthy();
  });

  it('shows the blocked message when the person said no to the camera', async () => {
    // expo-camera on the web always says canAskAgain: true, even after a no.
    mockPermission = { granted: false, canAskAgain: true, status: 'denied' };
    const r = await mount();
    expect(texts(r)).toContain('Camera is blocked.');
    expect(byId(r, 'camera-choose-photo-button')).toBeTruthy();
  });

  it('Choose a photo instead opens the browser chooser and reports each photo, then finishes', async () => {
    checkAbility.mockReturnValue({ ability: 'camera', available: false, message: 'No camera.' });
    pickMedia.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'blob:a', type: 'image', width: 0, height: 0 }, { uri: 'blob:b', type: 'image', width: 0, height: 0 }],
    });
    const onShot = jest.fn();
    const onDone = jest.fn();
    const r = await mount({ onShot, onDone });
    await act(async () => {
      byId(r, 'camera-choose-photo-button').props.onPress();
    });
    expect(onShot).toHaveBeenCalledTimes(2);
    expect(onShot.mock.calls[0][0]).toMatchObject({ kind: 'photo', uri: 'blob:a' });
    expect(onDone).toHaveBeenCalled();
  });

  it('choosing nothing stays on the screen without an error', async () => {
    checkAbility.mockReturnValue({ ability: 'camera', available: false, message: 'No camera.' });
    pickMedia.mockResolvedValue({ canceled: true, assets: null });
    const onShot = jest.fn();
    const onDone = jest.fn();
    const r = await mount({ onShot, onDone });
    await act(async () => {
      byId(r, 'camera-choose-photo-button').props.onPress();
    });
    expect(onShot).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('shows a file the browser could not read as the plain message', async () => {
    checkAbility.mockReturnValue({ ability: 'camera', available: false, message: 'No camera.' });
    pickMedia.mockResolvedValue({ canceled: true, assets: null, error: 'Could not open that file.' });
    const r = await mount();
    await act(async () => {
      byId(r, 'camera-choose-photo-button').props.onPress();
    });
    expect(texts(r)).toContain('Could not open that file.');
  });

  it('on the first visit (permission not yet asked) offers Allow, and shows an unreadable-file message there too', async () => {
    mockPermission = { granted: false, canAskAgain: true, status: 'undetermined' };
    pickMedia.mockResolvedValue({ canceled: true, assets: null, error: 'Could not open that file.' });
    const r = await mount();
    expect(byId(r, 'camera-allow-button')).toBeTruthy();
    await act(async () => {
      byId(r, 'camera-choose-photo-button').props.onPress();
    });
    expect(texts(r)).toContain('Could not open that file.');
  });

  it('has Done in the live camera that finishes, and Close that leaves', async () => {
    const onDone = jest.fn();
    const onClose = jest.fn();
    const r = await mount({ onDone, onClose });
    byId(r, 'camera-done-button').props.onPress();
    byId(r, 'camera-close-button').props.onPress();
    expect(onDone).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
