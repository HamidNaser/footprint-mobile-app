/** 046 T022: the journal card marks later text and voice, and only those. */
jest.setTimeout(30000);
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../EngagementSection', () => ({ EngagementSection: () => null }));
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { JournalEntryCard } from '../JournalEntryCard';

global.IS_REACT_ACT_ENVIRONMENT = true;
const user = { id: 'u1', name: 'Hamid' };
const render = (entry) => {
  let tree;
  act(() => {
    tree = renderer.create(<JournalEntryCard entry={entry} user={user} currentUserId="u1" showEngagement={false} />);
  });
  return tree;
};
const marks = (tree) => tree.root.findAll((n) => n.props?.testID === 'added-later-mark' && typeof n.type === 'string');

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
const base = { id: 'e1', userId: 'u1', createdAt: '2026-10-01T10:00:00Z', date: '2020-03-10', datePrecision: 'day' };

it('marks one later text beside one same-day text in the same memory', () => {
  const tree = render({ ...base, contentBlocks: [
    { type: 'text', content: 'That day', writtenOn: '2020-03-12', addedLater: false },
    { type: 'text', content: 'Years on', writtenOn: '2024-01-01', addedLater: true },
  ] });
  expect(marks(tree)).toHaveLength(1);
  const r = reading(tree);
  expect(r.indexOf('Added later')).toBeGreaterThan(r.indexOf('Years on'));
});

it('marks a later voice clip, judging an unsynced one by its day', () => {
  const tree = render({ ...base, contentBlocks: [
    { type: 'audio', media: [{ localId: 'a', localPath: 'file:///a.m4a' }], writtenOn: '2020-03-13' },
  ] });
  expect(marks(tree)).toHaveLength(1);
});

it('shows nothing on a memory with no later pieces', () => {
  const tree = render({ ...base, contentBlocks: [{ type: 'text', content: 'Hi', writtenOn: '2020-03-11' }] });
  expect(marks(tree)).toHaveLength(0);
});
