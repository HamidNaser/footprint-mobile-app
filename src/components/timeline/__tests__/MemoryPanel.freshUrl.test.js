/** 049 T016: the Timeline memory panel's voice note plays a fresh address for her own memory only. */
jest.mock('../../../api/JournalApi', () => ({ JournalApi: { getEntry: jest.fn() } }));
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { getMedia: jest.fn() } }));
jest.mock('../../journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (e, id) => !!id && (e?.userId === id || e?.authorId === id),
}));
jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import MemoryPanel from '../MemoryPanel';
import { JournalApi } from '../../../api/JournalApi';
import { MediaApi } from '../../../api/MediaApi';

global.IS_REACT_ACT_ENVIRONMENT = true;

const raw = {
  id: 'entry-1', journalId: 'j', userId: 'user-author', date: '2019-01-03', datePrecision: 'day',
  createdAt: '2019-01-03T10:00:00.000Z', visibility: 'family', commentsCount: 0,
  contentBlocks: [{ id: 'b2', type: 'audio', duration: 1, media: [{ id: 'm1', url: 'https://cdn/old.m4a' }] }],
};
const uris = async (currentUserId) => {
  let tree;
  await act(async () => { tree = create(<MemoryPanel entryId="entry-1" currentUserId={currentUserId} />); });
  await act(async () => { await Promise.resolve(); });
  return tree.root.findAll((n) => n.type === 'AudioPlayer').map((n) => n.props.uri);
};

beforeEach(() => { JournalApi.getEntry.mockResolvedValue(raw); MediaApi.getMedia.mockReset(); });

it('her own memory: the fresh address', async () => {
  MediaApi.getMedia.mockResolvedValue({ url: 'https://cdn/new.m4a' });
  expect(await uris('user-author')).toEqual(['https://cdn/new.m4a']);
  expect(MediaApi.getMedia).toHaveBeenCalledWith('m1');
});
it("someone else's memory: the stored address, nothing asked", async () => {
  expect(await uris('someone-else')).toEqual(['https://cdn/old.m4a']);
  expect(MediaApi.getMedia).not.toHaveBeenCalled();
});
