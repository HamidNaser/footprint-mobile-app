/** 058 T009 (FR-009): the card says how many people a 'custom' memory is for. */
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../EngagementSection', () => ({ EngagementSection: () => null }));
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { JournalEntryCard } from '../JournalEntryCard';
import { ShareState } from '../../../database/schema';

global.IS_REACT_ACT_ENVIRONMENT = true;

const entryWith = (o = {}) => ({
  localId: 'l1', id: 'l1', userId: 'u1', visibility: 'custom', syncStatus: 'synced',
  createdAt: Date.now(), contentBlocks: [{ type: 'text', content: 'hi' }], ...o,
});

const textsOf = async (entry) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryCard entry={entry} user={{ id: 'u1', name: 'Sam' }} currentUserId="u1" showEngagement={false} />,
    );
  });
  const out = tree.root.findAllByType(Text).map((t) =>
    Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children);
  act(() => tree.unmount());
  return out;
};

describe('JournalEntryCard people count', () => {
  it('shows "1 person"', async () => {
    expect(await textsOf(entryWith({ sharedWith: ['a'] }))).toContain('1 person');
  });
  it('shows "N people"', async () => {
    expect(await textsOf(entryWith({ sharedWith: ['a', 'b'] }))).toContain('2 people');
  });
  it('shows nothing when the list is unknown', async () => {
    const t = await textsOf(entryWith({ sharedWith: null }));
    expect(t.some((s) => /person|people|Custom/.test(String(s)))).toBe(false);
  });
  it('"Not shared yet" still wins', async () => {
    const t = await textsOf(entryWith({ sharedWith: ['a'], shareState: ShareState.REFUSED }));
    expect(t).toContain('Not shared yet');
    expect(t).not.toContain('1 person');
  });
});
