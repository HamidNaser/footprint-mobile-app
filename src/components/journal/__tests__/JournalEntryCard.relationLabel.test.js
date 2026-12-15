/**
 * 028 T010 -- the optional `relationLabel` prop: a small label beside the author's name saying
 * whose a memory is on Home (FR-007, research R6). Absent, nothing is drawn, so every other
 * screen that renders this card is unchanged.
 */

jest.setTimeout(30000);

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

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u2', name: 'Lina' };

const entry = {
  localId: 'local-1',
  id: 'local-1',
  userId: 'u2',
  visibility: 'friends',
  syncStatus: 'synced',
  createdAt: Date.now(),
  contentBlocks: [{ type: 'text', content: 'walked to the station' }],
};

const trees = [];

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryCard
        entry={entry}
        user={user}
        currentUserId="u1"
        showEngagement={false}
        {...props}
      />,
    );
  });
  trees.push(tree);
  return tree;
};

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
});

const texts = (tree) =>
  tree.root
    .findAllByType(Text)
    .map((t) => (Array.isArray(t.props.children) ? t.props.children.join('') : t.props.children))
    .filter((value) => typeof value === 'string');

const labelNodes = (tree) =>
  tree.root.findAll((node) => node.props?.testID === 'memory-relation-label' && node.type === Text);

describe('JournalEntryCard relationLabel (028 FR-007)', () => {
  it.each(['Me', 'Family', 'Friend'])('draws "%s" beside the name', async (label) => {
    const tree = await render({ relationLabel: label });

    const nodes = labelNodes(tree);
    expect(nodes).toHaveLength(1);
    expect(nodes[0].props.children).toBe(label);

    // Beside the name: both sit in the same row.
    const nameText = tree.root.findAllByType(Text).find((t) => t.props.children === 'Lina');
    expect(nameText.parent).toBe(nodes[0].parent);
  });

  it('draws no label when the prop is absent, and the rest of the card renders as before', async () => {
    const tree = await render();

    expect(labelNodes(tree)).toHaveLength(0);
    expect(texts(tree)).toContain('Lina');
    expect(texts(tree).some((t) => t.includes('walked to the station'))).toBe(true);
    for (const word of ['Me', 'Family', 'Friend']) {
      expect(texts(tree)).not.toContain(word);
    }
  });

  it('still renders the memory when a label is given', async () => {
    const tree = await render({ relationLabel: 'Family' });
    expect(texts(tree)).toContain('Lina');
    expect(texts(tree).some((t) => t.includes('walked to the station'))).toBe(true);
  });

  it('048: a null label (a past sharer) draws nothing and no "null" text', async () => {
    const tree = await render({ relationLabel: null });
    expect(labelNodes(tree)).toHaveLength(0);
    expect(texts(tree)).not.toContain('null');
    expect(texts(tree)).toContain('Lina');
  });
});
