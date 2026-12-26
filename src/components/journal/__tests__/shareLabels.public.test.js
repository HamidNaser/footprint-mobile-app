/** 071 T005 (FR-020): a memory shared with everyone on the web reads "Public" with a globe. */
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
import { PUBLIC_AUDIENCE } from '../shareLabels';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = async (visibility) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryCard
        entry={{ localId: 'l1', id: 'l1', userId: 'u1', visibility, syncStatus: 'synced',
          createdAt: Date.now(), contentBlocks: [{ type: 'text', content: 'hi' }] }}
        user={{ id: 'u1', name: 'Sam' }} currentUserId="u1" showEngagement={false} />,
    );
  });
  return tree;
};

describe('Public audience on the card', () => {
  it('is the word Public with a globe', () => {
    expect(PUBLIC_AUDIENCE).toEqual({ icon: 'globe', label: 'Public' });
  });
  it('shows "Public" for a public memory', async () => {
    const tree = await render('public');
    const texts = tree.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).toContain('Public');
    act(() => tree.unmount());
  });
  it('shows no Public label for a private memory', async () => {
    const tree = await render('private');
    const texts = tree.root.findAllByType(Text).map((t) => t.props.children);
    expect(texts).not.toContain('Public');
    act(() => tree.unmount());
  });
});
