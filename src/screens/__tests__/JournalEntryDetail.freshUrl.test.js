/**
 * 049 T016 (FR-007, US2-AS4): a voice note or video in one's own memory with a media id and no
 * file on the phone plays the address the server hands back now, not the stored one.
 * Both platform variants, by explicit path (jest never resolves `.web.js` on its own).
 */
const mockUseVideoPlayer = jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }));
jest.mock('expo-video', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => ReactLib.createElement(View, props, props.children),
    useVideoPlayer: (...a) => mockUseVideoPlayer(...a),
  };
});
jest.mock('expo', () => ({ useEvent: () => ({ isPlaying: false }) }));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
// 062: these tests are about the poster / the fresh address. The playable copy is absent here, so
// the original plays as before and only the poster is watched (see the *.playback tests).
jest.mock('../../hooks/useVideoPlayback', () => ({
  useVideoPlayback: () => ({ state: 'absent', url: null, failureReason: null, isOwner: false, tryAgain: () => {}, retrying: false, retryError: false }),
}));
jest.mock('../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn() } }));
jest.mock('../../components/media/AudioPlayer', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Player = ({ uri }) => ReactLib.createElement(View, { testID: 'audio-player-probe', 'data-uri': uri });
  return { __esModule: true, AudioPlayer: Player, default: Player };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { MediaApi } from '../../api/MediaApi';
import { JournalEntryDetail } from '../JournalEntryDetail';
import { JournalEntryDetail as JournalEntryDetailWeb } from '../JournalEntryDetail.web';

global.IS_REACT_ACT_ENVIRONMENT = true;

const STORED = 'https://cdn/old.m4a?sig=dead';
const FRESH = 'https://cdn/new.m4a?sig=live';

const entryWith = (media) => ({
  localId: 'l1', id: 'l1', userId: 'u1', visibility: 'private', syncStatus: 'synced',
  createdAt: Date.now(), date: '2026-11-10',
  contentBlocks: [{ type: 'audio', duration: 5, media }],
});

const trees = [];
const render = async (Screen, entry, props) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<Screen entry={entry} user={{ id: 'u1', name: 'Sam' }} onBack={() => {}} {...props} />);
  });
  trees.push(tree);
  return tree;
};
const urisIn = (tree) =>
  tree.root
    .findAll((n) => n.props?.testID === 'audio-player-probe' && typeof n.type === 'string')
    .map((n) => n.props['data-uri']);

beforeEach(() => MediaApi.getMedia.mockReset());
afterEach(() => { while (trees.length) { const t = trees.pop(); act(() => t.unmount()); } });

describe.each([
  ['native', JournalEntryDetail],
  ['web', JournalEntryDetailWeb],
])('JournalEntryDetail (%s): a voice note in her own memory', (_n, Screen) => {
  it('plays the fresh address the server gives', async () => {
    MediaApi.getMedia.mockResolvedValue({ id: 'a1', url: FRESH });
    const tree = await render(Screen, entryWith([{ id: 'a1', serverUrl: STORED }]), { isOwn: true });
    expect(MediaApi.getMedia).toHaveBeenCalledWith('a1');
    expect(urisIn(tree)).toEqual([FRESH]);
  });

  it('draws an inert loading pill, not nothing, while the fresh address is awaited', async () => {
    MediaApi.getMedia.mockReturnValue(new Promise(() => {}));
    const tree = await render(Screen, entryWith([{ id: 'a1', serverUrl: STORED }]), { isOwn: true });
    expect(tree.root.findAll((n) => n.props?.testID === 'fresh-audio-loading').length).toBeGreaterThan(0);
    expect(urisIn(tree)).toEqual([]);
  });

  it('plays the stored address when the server cannot be asked', async () => {
    MediaApi.getMedia.mockRejectedValue(new Error('offline'));
    const tree = await render(Screen, entryWith([{ id: 'a1', serverUrl: STORED }]), { isOwn: true });
    expect(urisIn(tree)).toEqual([STORED]);
  });

  it('keeps the stored address, without asking, when it is not her own memory', async () => {
    const tree = await render(Screen, entryWith([{ id: 'a1', serverUrl: STORED }]), {});
    expect(MediaApi.getMedia).not.toHaveBeenCalled();
    expect(urisIn(tree)).toEqual([STORED]);
  });

  it('plays the file on the phone, without asking', async () => {
    const tree = await render(Screen, entryWith([{ id: 'a1', serverUrl: STORED, localPath: 'file:///a.m4a' }]), { isOwn: true });
    expect(MediaApi.getMedia).not.toHaveBeenCalled();
    expect(urisIn(tree)).toEqual(['file:///a.m4a']);
  });
});

describe('JournalEntryDetail (native): a video in her own memory', () => {
  it('hands the player the fresh address', async () => {
    mockUseVideoPlayer.mockClear();
    MediaApi.getMedia.mockResolvedValue({ id: 'v1', url: 'https://cdn/new.mp4' });
    const entry = {
      ...entryWith([]),
      contentBlocks: [{ type: 'video', media: [{ id: 'v1', serverUrl: 'https://cdn/old.mp4', thumbnailUri: 'https://cdn/t.jpg' }] }],
    };
    const tree = await render(JournalEntryDetail, entry, { isOwn: true });
    // Open the modal through the thumbnail's own press handler.
    const pressable = tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.findAll((c) => c.props?.showPlayIcon).length > 0,
    )[0];
    expect(pressable).toBeTruthy();
    await act(async () => { pressable.props.onPress(); });
    const sources = mockUseVideoPlayer.mock.calls.map((c) => c[0]?.uri).filter(Boolean);
    expect(MediaApi.getMedia).toHaveBeenCalledWith('v1');
    expect(sources).toContain('https://cdn/new.mp4');
    expect(sources).not.toContain('https://cdn/old.mp4');
  });
});
