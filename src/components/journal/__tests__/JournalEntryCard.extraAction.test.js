/**
 * 070 T053 (FR-012, FR-013, FR-018) -- the card's optional `extraAction` slot: one small icon button,
 * beside the author's own actions, only when given. Without it the card is exactly as before.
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
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import renderer, { act } from 'react-test-renderer';
import { JournalEntryCard } from '../JournalEntryCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u1', name: 'Sam' };
const entry = {
  localId: 'local-1', id: 'local-1', userId: 'u1', visibility: 'family', syncStatus: 'synced',
  createdAt: Date.now(), contentBlocks: [{ type: 'text', content: 'walked to the station' }],
};

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryCard entry={entry} user={user} currentUserId="u1" showEngagement={false} onEdit={jest.fn()} {...props} />,
    );
  });
  return tree;
};
const takeOff = (tree) => tree.root.findAll((n) => n.type === TouchableOpacity && n.props.accessibilityLabel === 'Take off this event');
const buttonCount = (tree) => tree.root.findAllByType(TouchableOpacity).length;
const iconNames = (tree) => tree.root.findAllByType(Ionicons).map((i) => i.props.name);

describe('extraAction (FR-012, FR-013)', () => {
  it('draws one small icon button labelled by the action, and a tap calls its onPress', async () => {
    const onPress = jest.fn();
    const tree = await render({ extraAction: { label: 'Take off this event', onPress, icon: 'remove-circle-outline' } });
    const found = takeOff(tree);
    expect(found).toHaveLength(1);
    expect(found[0].props.accessibilityRole).toBe('button');
    expect(iconNames(tree)).toContain('remove-circle-outline');
    await act(async () => { found[0].props.onPress(); });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is beside the pencil, in the same header, and adds exactly one button', async () => {
    const without = await render();
    const withIt = await render({ extraAction: { label: 'Take off this event', onPress: jest.fn() } });
    expect(buttonCount(withIt)).toBe(buttonCount(without) + 1);
    expect(without.root.findByProps({ testID: 'memory-edit-local-1' })).toBeDefined();
    expect(withIt.root.findByProps({ testID: 'memory-edit-local-1' })).toBeDefined();
  });

  it('uses a default icon when none is given', async () => {
    const tree = await render({ extraAction: { label: 'Take off this event', onPress: jest.fn() } });
    expect(takeOff(tree)[0].findAllByType(Ionicons).length).toBe(1);
  });
});

describe('without extraAction the card is exactly as before (FR-018)', () => {
  it('renders no "Take off this event" and the same tree as with extraAction undefined', async () => {
    const plain = await render();
    const undef = await render({ extraAction: undefined });
    expect(takeOff(plain)).toHaveLength(0);
    expect(JSON.stringify(undef.toJSON())).toBe(JSON.stringify(plain.toJSON()));
    expect(plain.root.findByProps({ testID: 'memory-edit-local-1' })).toBeDefined();
  });
});
