/**
 * 049 T016 (FR-007, US2-AS4): the inline voice players -- the feed card, the Timeline memory
 * panel, and an existing clip on the capture screen's edit -- play a fresh address for the
 * owner's own voice note, and the stored address for anyone else's.
 */
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn(), retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../EngagementSection', () => ({ EngagementSection: () => null }));
jest.mock('../VoicePlayer', () => {
  const R = require('react');
  const P = (props) => R.createElement('VoiceProbe', props);
  return { __esModule: true, default: P };
});
jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioProbe', props) };
});
jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { MediaApi } from '../../../api/MediaApi';
import { JournalEntryCard } from '../JournalEntryCard';
import PieceList from '../../capture/PieceList';

global.IS_REACT_ACT_ENVIRONMENT = true;

const STORED = 'https://cdn/old.m4a?sig=dead';
const FRESH = 'https://cdn/new.m4a?sig=live';
const entry = (userId) => ({
  id: 'e1', localId: 'e1', userId, createdAt: '2026-10-01T10:00:00Z',
  contentBlocks: [{ type: 'audio', duration: 5, media: [{ id: 'a1', serverUrl: STORED }] }],
});
const mount = async (el) => {
  let tree;
  await act(async () => { tree = renderer.create(el); });
  return tree;
};
const probeUris = (tree, type) => tree.root.findAll((n) => n.type === type).map((n) => n.props.uri);

beforeEach(() => MediaApi.getMedia.mockReset());

describe('JournalEntryCard voice', () => {
  const card = (e) => <JournalEntryCard entry={e} user={{ id: 'u1', name: 'H' }} currentUserId="u1" showEngagement={false} />;
  it('her own clip plays the fresh address', async () => {
    MediaApi.getMedia.mockResolvedValue({ url: FRESH });
    expect(probeUris(await mount(card(entry('u1'))), 'VoiceProbe')).toEqual([FRESH]);
    expect(MediaApi.getMedia).toHaveBeenCalledWith('a1');
  });
  it("someone else's clip keeps the stored address and asks nothing", async () => {
    expect(probeUris(await mount(card(entry('u2'))), 'VoiceProbe')).toEqual([STORED]);
    expect(MediaApi.getMedia).not.toHaveBeenCalled();
  });
  it('falls back to the stored address when the ask fails', async () => {
    MediaApi.getMedia.mockRejectedValue(new Error('offline'));
    expect(probeUris(await mount(card(entry('u1'))), 'VoiceProbe')).toEqual([STORED]);
  });
});

describe('PieceList existing clip on an edit', () => {
  const piece = (extra) => ({ localId: 'p1', kind: 'audio', capturedAt: new Date().toISOString(), duration: 5, ...extra });
  const list = (p) => <PieceList pieces={[p, { localId: 'p2', kind: 'text', capturedAt: new Date().toISOString(), content: 'x' }]} />;
  it('plays the fresh address for a clip the memory already holds', async () => {
    MediaApi.getMedia.mockResolvedValue({ url: FRESH });
    const tree = await mount(list(piece({ remote: { id: 'a1', url: STORED }, sourceUri: STORED })));
    expect(probeUris(tree, 'VoiceProbe')).toEqual([FRESH]);
  });
  it('a clip just recorded plays its file and asks nothing', async () => {
    const tree = await mount(list(piece({ uri: 'file:///a.m4a' })));
    expect(probeUris(tree, 'VoiceProbe')).toEqual(['file:///a.m4a']);
    expect(MediaApi.getMedia).not.toHaveBeenCalled();
  });
});
