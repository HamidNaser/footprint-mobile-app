/**
 * @jest-environment jsdom
 */
// Feature 076 T027: Save photo in a phone browser downloads the photo through the browser.
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children) };
});

jest.mock('../../../api/MediaApi', () => ({
  MediaApi: { getMedia: jest.fn() },
}));

// The memory preview renders through DerivativeImage, whose display-copy hook reaches the
// shared status poller and would otherwise leave a real background timer running past the
// test that mounted it (DerivativeImage.test.js mocks this the same way, for the same reason).
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});

jest.mock('../../../config/web.config', () => ({
  getWebBaseUrl: () => 'https://aqrava.com',
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file://cache/',
  downloadAsync: jest.fn(),
}));

jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(),
  saveToLibraryAsync: jest.fn(),
}));

import React from 'react';
import { Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import ShareMemorySheet from '../ShareMemorySheet';
import { MediaApi } from '../../../api/MediaApi';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';

global.IS_REACT_ACT_ENVIRONMENT = true;

const OWN_MEMORY = {
  entryId: 'entry-1', caption: 'A day', year: 2019, isCurrentUser: true,
  media: [{ id: 'media-1', url: 'https://cdn.example.com/stale.jpg' }],
};

const pressable = (t, id) => t.root.findAllByProps({ testID: id }).find((n) => typeof n.props?.onPress === 'function');
const press = async (t) => {
  await act(async () => {
    pressable(t, 'save-photo-button').props.onPress();
    await Promise.resolve();
    await Promise.resolve();
  });
};

let restore;
let alertSpy;
beforeEach(() => {
  jest.clearAllMocks();
  restore = jest.replaceProperty(Platform, 'OS', 'web');
  alertSpy = jest.fn();
  window.alert = alertSpy;
  const real = document.createElement.bind(document);
  jest.spyOn(document, 'createElement').mockImplementation((tag) => {
    const el = real(tag);
    if (tag === 'a') el.click = jest.fn();
    return el;
  });
});
afterEach(() => {
  restore.restore();
  jest.restoreAllMocks();
});

describe('Save photo in the phone browser (076 T027)', () => {
  it('downloads through the browser and never touches the phone file system or photo library', async () => {
    MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn.example.com/fresh.jpg' });
    let t;
    act(() => {
      t = renderer.create(<ShareMemorySheet visible memory={OWN_MEMORY} onClose={jest.fn()} />);
    });
    await press(t);
    expect(MediaApi.getMedia).toHaveBeenCalledWith('media-1');
    const anchor = document.createElement.mock.results.map((r) => r.value).find((e) => e.tagName === 'A');
    expect(anchor.href).toBe('https://cdn.example.com/fresh.jpg');
    expect(anchor.click).toHaveBeenCalled();
    expect(FileSystem.downloadAsync).not.toHaveBeenCalled();
    expect(MediaLibrary.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('says plainly when the photo address cannot be fetched', async () => {
    MediaApi.getMedia.mockResolvedValue({});
    let t;
    act(() => {
      t = renderer.create(<ShareMemorySheet visible memory={OWN_MEMORY} onClose={jest.fn()} />);
    });
    await press(t);
    expect(alertSpy).toHaveBeenCalledWith(expect.stringContaining('Could not get this photo right now.'));
  });
});
