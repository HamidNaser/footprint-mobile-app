/**
 * 071 T007 (FR-001, FR-006) — the audience icon beside the pencil, own memories only.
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
import { Ionicons } from '@expo/vector-icons';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u1', name: 'Sam' };

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'synced',
  createdAt: Date.now(),
  contentBlocks: [{ type: 'text', content: 'walked to the station' }],
  ...overrides,
});

const trees = [];

const render = async (entry, props = {}) => {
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

const find = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function');
const iconOf = (node) => node.findByType(Ionicons).props.name;
const texts = (tree) =>
  tree.root.findAll((n) => n.type === 'Text').map((n) => [].concat(n.props.children).join(''));

describe('JournalEntryCard audience icon (071 T007)', () => {
  it.each([
    ['private', 'lock-closed'],
    ['immediate_family', 'people-outline'],
    ['family', 'people-outline'],
    ['friends', 'people-outline'],
    ['family_friends', 'globe-outline'],
    ['public', 'globe'],
  ])('shows the %s icon on an own memory', async (visibility, icon) => {
    const tree = await render(entryWith({ visibility }), { onChangeAudience: jest.fn() });
    const [btn] = find(tree, 'memory-audience-local-1');
    expect(btn).toBeDefined();
    expect(iconOf(btn)).toBe(icon);
    expect(btn.props.accessibilityLabel).toBe('Change who can see this memory');
  });

  it('shows the people icon for chosen people and keeps the text "3 people"', async () => {
    const tree = await render(
      entryWith({ visibility: 'custom', sharedWith: ['a', 'b', 'c'] }),
      { onChangeAudience: jest.fn(), onEdit: jest.fn() },
    );
    const [btn] = find(tree, 'memory-audience-local-1');
    expect(iconOf(btn)).toBe('people-outline');
    expect(texts(tree)).toContain('3 people');
    expect(find(tree, 'memory-edit-local-1').length).toBeGreaterThan(0);
  });

  it('shows people for a memory waiting to go to Close family', async () => {
    const tree = await render(entryWith({ visibility: 'private', pendingAudienceKind: 'immediate_family' }), { onChangeAudience: jest.fn() });
    expect(iconOf(find(tree, 'memory-audience-local-1')[0])).toBe('people-outline');
  });

  it.each([
    ['an unmapped visibility', { visibility: 'mystery' }],
    ['custom with no list', { visibility: 'custom', sharedWith: null }],
  ])('keeps a neutral button for %s', async (_n, over) => {
    const tree = await render(entryWith(over), { onChangeAudience: jest.fn() });
    const [btn] = find(tree, 'memory-audience-local-1');
    expect(iconOf(btn)).toBe('ellipsis-horizontal-circle-outline');
    expect(btn.props.accessibilityLabel).toBe('Change who can see this memory');
  });

  it('calls onChangeAudience with the entry on tap', async () => {
    const onChangeAudience = jest.fn();
    const entry = entryWith();
    const tree = await render(entry, { onChangeAudience });
    act(() => find(tree, 'memory-audience-local-1')[0].props.onPress());
    expect(onChangeAudience).toHaveBeenCalledWith(entry);
  });

  it('is absent without the prop', async () => {
    const tree = await render(entryWith(), { onEdit: jest.fn() });
    expect(find(tree, 'memory-audience-local-1')).toHaveLength(0);
  });

  it("is absent on somebody else's memory", async () => {
    const tree = await render(entryWith({ userId: 'u2' }), { onChangeAudience: jest.fn() });
    expect(find(tree, 'memory-audience-local-1')).toHaveLength(0);
  });

  it('is absent on a read-only copy', async () => {
    const tree = await render(entryWith({ readOnly: true }), { onChangeAudience: jest.fn() });
    expect(find(tree, 'memory-audience-local-1')).toHaveLength(0);
  });
});
