/** 046 T022: the timeline's memory panel marks later text and voice. */
jest.mock('../../../api/JournalApi', () => ({ JournalApi: { getEntry: jest.fn() } }));
jest.mock('../../journal/JournalEntryCard', () => ({ __esModule: true, isOwnMemory: () => false }));
jest.mock('../../media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import MemoryPanel from '../MemoryPanel';
import { JournalApi } from '../../../api/JournalApi';

global.IS_REACT_ACT_ENVIRONMENT = true;


/** Every string the tree renders, in reading order -- pins where the mark sits (below the words). */
const reading = (tree) => {
  const out = [];
  const walk = (n) => {
    if (n == null) return;
    if (typeof n === 'string') { out.push(n); return; }
    (n.children || []).forEach(walk);
  };
  walk(tree.toJSON());
  return out.join('|');
};

it('marks the later text and voice but not the same-day text of one memory', async () => {
  JournalApi.getEntry.mockResolvedValue({
    id: 'e1', userId: 'u1', date: '2020-03-10',
    contentBlocks: [
      { id: 'b1', type: 'text', content: 'That day', writtenOn: '2020-03-10', addedLater: false },
      { id: 'b2', type: 'text', content: 'Years on', writtenOn: '2024-01-01', addedLater: true },
      { id: 'b3', type: 'audio', media: [{ id: 'm1', url: 'https://x/a.m4a' }], writtenOn: '2024-01-02', addedLater: true },
    ],
  });
  let tree;
  await act(async () => { tree = create(<MemoryPanel entryId="e1" currentUserId="u2" />); });
  const marks = tree.root.findAll((n) => n.props?.testID === 'added-later-mark' && typeof n.type === 'string');
  expect(marks).toHaveLength(2);
  const r = reading(tree);
  expect(r.indexOf('Added later')).toBeGreaterThan(r.indexOf('Years on'));
  expect(r.indexOf('Added later')).toBeLessThan(r.lastIndexOf('Added later'));
});
