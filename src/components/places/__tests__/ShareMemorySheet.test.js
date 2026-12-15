/**
 * 053 T017 (contracts/screens.md "Share sheet", FR-013, research.md R7/R10):
 *
 *  - exactly the four real actions -- Share link, Copy link, Then & Now, Save photo (own only)
 *  - the three invented rows ("Send to...", "Send in Message", "Send via Email") are gone
 *  - Share link / Copy link carry the fixed sentence + the `/memory/:entryId` link, never a
 *    caption and never a photo address
 *  - Save photo asks the server for a fresh address *every* press, never a cached one, and
 *    only reports success once the download and the library write have both resolved
 */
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
import { Share, Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import ShareMemorySheet, { SHARE_SENTENCE, shareUrl, shareText } from '../ShareMemorySheet';
import { MediaApi } from '../../../api/MediaApi';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';

global.IS_REACT_ACT_ENVIRONMENT = true;

const OWN_MEMORY = {
  entryId: 'entry-1',
  caption: 'A day at the lake',
  year: 2019,
  isCurrentUser: true,
  media: [{ id: 'media-1', url: 'https://cdn.example.com/stale-stored-address.jpg' }],
};

const OTHERS_MEMORY = {
  entryId: 'entry-2',
  caption: 'Someone else’s memory',
  year: 2020,
  isCurrentUser: false,
  media: [{ id: 'media-2', url: 'https://cdn.example.com/other.jpg' }],
};

const byId = (t, id) => t.root.findAllByProps({ testID: id });
const pressable = (t, id) => byId(t, id).find((n) => typeof n.props?.onPress === 'function');
const hasAction = (t, id) => !!pressable(t, id);
const textsOf = (t) => t.root.findAllByType(require('react-native').Text)
  .map((n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children]))
  .flat()
  .filter((c) => typeof c === 'string');

const press = async (t, id) => {
  await act(async () => {
    pressable(t, id).props.onPress();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const mount = (props = {}) => {
  let t;
  act(() => {
    t = renderer.create(
      <ShareMemorySheet visible memory={OWN_MEMORY} onClose={jest.fn()} {...props} />,
    );
  });
  return t;
};

let shareSpy;
let alertSpy;

beforeEach(() => {
  jest.clearAllMocks();
  shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  MediaLibrary.requestPermissionsAsync.mockResolvedValue({ granted: true });
  FileSystem.downloadAsync.mockResolvedValue({ uri: 'file://cache/share-photo-media-1.jpg' });
});

afterEach(() => {
  shareSpy.mockRestore();
  alertSpy.mockRestore();
});

describe('shareUrl / shareText', () => {
  it('links to the shared memory page, built from getWebBaseUrl()', () => {
    expect(shareUrl(OWN_MEMORY)).toBe('https://aqrava.com/memory/entry-1');
  });

  it('is the fixed sentence plus the link, and nothing else -- never a caption or a photo address', () => {
    expect(shareText(OWN_MEMORY)).toBe('A memory on FootPrint https://aqrava.com/memory/entry-1');
    expect(shareText(OWN_MEMORY)).not.toContain(OWN_MEMORY.caption);
    expect(shareText(OWN_MEMORY)).not.toContain(OWN_MEMORY.media[0].url);
  });

  it('SHARE_SENTENCE is exactly the contract words', () => {
    expect(SHARE_SENTENCE).toBe('A memory on FootPrint');
  });
});

describe('which actions are offered', () => {
  it('shows exactly four actions for an own memory: Share link, Copy link, Then & Now, Save photo', () => {
    const t = mount({ memory: OWN_MEMORY });
    expect(hasAction(t, 'share-link-button')).toBe(true);
    expect(hasAction(t, 'copy-link-button')).toBe(true);
    expect(hasAction(t, 'then-now-button')).toBe(true);
    expect(hasAction(t, 'save-photo-button')).toBe(true);
  });

  it('shows exactly three actions for someone else’s memory -- no Save photo', () => {
    const t = mount({ memory: OTHERS_MEMORY });
    expect(hasAction(t, 'share-link-button')).toBe(true);
    expect(hasAction(t, 'copy-link-button')).toBe(true);
    expect(hasAction(t, 'then-now-button')).toBe(true);
    expect(hasAction(t, 'save-photo-button')).toBe(false);
  });

  it('never renders the removed invented rows', () => {
    const t = mount({ memory: OWN_MEMORY });
    const labels = textsOf(t);
    expect(labels).not.toContain('Send to...');
    expect(labels).not.toContain('Send in Message');
    expect(labels).not.toContain('Send via Email');
    expect(labels).not.toContain('Request Family Story');
  });
});

describe('Share link', () => {
  it('shares the fixed sentence and the memory link, nothing else', async () => {
    const t = mount({ memory: OWN_MEMORY });
    await press(t, 'share-link-button');
    expect(shareSpy).toHaveBeenCalledWith({
      message: 'A memory on FootPrint https://aqrava.com/memory/entry-1',
    });
  });
});

describe('Copy link', () => {
  it('copies the exact same text to the clipboard via expo-clipboard', async () => {
    const t = mount({ memory: OWN_MEMORY });
    await press(t, 'copy-link-button');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
      'A memory on FootPrint https://aqrava.com/memory/entry-1',
    );
  });
});

describe('Then & Now', () => {
  it('calls onThenNow with the memory, the same hand-off MemoryDetailModal/PlacesScreen use', async () => {
    const onThenNow = jest.fn();
    const t = mount({ memory: OWN_MEMORY, onThenNow });
    await press(t, 'then-now-button');
    expect(onThenNow).toHaveBeenCalledWith(OWN_MEMORY);
  });
});

describe('Save photo', () => {
  it('asks the server for a fresh address every press, not a cached one', async () => {
    MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn.example.com/fresh-1.jpg' });
    const t = mount({ memory: OWN_MEMORY });

    await press(t, 'save-photo-button');
    expect(MediaApi.getMedia).toHaveBeenCalledTimes(1);
    expect(MediaApi.getMedia).toHaveBeenCalledWith('media-1');

    MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn.example.com/fresh-2.jpg' });
    await press(t, 'save-photo-button');
    expect(MediaApi.getMedia).toHaveBeenCalledTimes(2);

    // Both downloads used the freshly-fetched address, never the memory's stale stored one.
    expect(FileSystem.downloadAsync).toHaveBeenNthCalledWith(
      1, 'https://cdn.example.com/fresh-1.jpg', expect.any(String),
    );
    expect(FileSystem.downloadAsync).toHaveBeenNthCalledWith(
      2, 'https://cdn.example.com/fresh-2.jpg', expect.any(String),
    );
    expect(FileSystem.downloadAsync).not.toHaveBeenCalledWith(
      OWN_MEMORY.media[0].url, expect.anything(),
    );
  });

  it('only reports success after the download and the library save have both resolved', async () => {
    MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn.example.com/fresh.jpg' });
    let resolveSave;
    MediaLibrary.saveToLibraryAsync.mockReturnValue(new Promise((resolve) => { resolveSave = resolve; }));

    const t = mount({ memory: OWN_MEMORY });

    await act(async () => {
      pressable(t, 'save-photo-button').props.onPress();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // The library write has not resolved yet -- no success alert should have fired.
    expect(alertSpy).not.toHaveBeenCalledWith('Saved', expect.any(String));

    await act(async () => {
      resolveSave();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(alertSpy).toHaveBeenCalledWith('Saved', expect.any(String));
  });

  it('does not report success when the library write fails', async () => {
    MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn.example.com/fresh.jpg' });
    MediaLibrary.saveToLibraryAsync.mockRejectedValue(new Error('disk full'));

    const t = mount({ memory: OWN_MEMORY });
    await press(t, 'save-photo-button');

    expect(alertSpy).not.toHaveBeenCalledWith('Saved', expect.any(String));
    expect(alertSpy).toHaveBeenCalledWith('Could not save photo', expect.any(String));
  });
});

it('renders nothing when there is no memory', () => {
  const t = mount({ memory: null });
  expect(t.toJSON()).toBeNull();
});
