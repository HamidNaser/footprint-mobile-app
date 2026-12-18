/**
 * A memory shared with a hand-picked list opens in the editor reading "Chosen people" and stays
 * that way unless another choice is picked (048 FR-020, contracts/screens.md).
 *
 * After a pull such a memory's word is `custom`. The selector had no entry for it, so it read
 * nothing at all (and the lookup threw); the person has to be able to see what it is shared with
 * and save the words without that changing.
 */

jest.mock('../../media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../media/MediaPicker', () => ({
  MediaPicker: () => null,
  pickMedia: jest.fn(),
  MediaPickerType: {},
}));
jest.mock('../../media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../../map/LocationPicker', () => ({ LocationPicker: () => null, LocationDisplay: () => null }));
jest.mock('../../../services/LocationService', () => ({
  __esModule: true,
  default: {
    checkPermissions: jest.fn().mockResolvedValue({ foreground: 'denied' }),
    extractLocationFromExif: jest.fn(() => null),
  },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TouchableOpacity } from 'react-native';
import { JournalComposeModal } from '../JournalComposeModal';
import { CHOSEN_PEOPLE_LABEL } from '../../requests/requestsWording';

const ENTRY = {
  localId: 'e1',
  visibility: 'custom',
  contentBlocks: [{ type: 'text', content: 'The lake, late on', order: 0 }],
  location: null,
};

async function open(entry = ENTRY) {
  const onSave = jest.fn().mockResolvedValue(undefined);
  let tree;
  await act(async () => {
    tree = create(<JournalComposeModal visible onClose={jest.fn()} onSave={onSave} entry={entry} />);
  });
  return { tree, onSave };
}

const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const press = async (node) => { await act(async () => { node.props.onPress(); }); };
const byLabel = (tree, label) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
// The innermost match: the menu's overlay is a touchable that contains every option's text too.
const optionNamed = (tree, label) =>
  tree.root.findAllByType(TouchableOpacity).reverse().find((t) => {
    try {
      return t.findAllByType(Text).some((x) => [].concat(x.props.children).join('') === label);
    } catch { return false; }
  });
const saveButton = (tree) => optionNamed(tree, 'Save');

describe('the memory editor, for a memory shared with a hand-picked list', () => {
  it('reads Chosen people on the selector', async () => {
    expect(CHOSEN_PEOPLE_LABEL).toBe('Chosen people');
    const { tree } = await open();

    const selector = byLabel(tree, 'Chosen people');
    expect(selector).toBeDefined();

    await press(selector);
    expect(texts(tree)).toContain('Chosen people');
  });

  it('saves the words with the audience unchanged (still custom)', async () => {
    const { tree, onSave } = await open();

    await press(saveButton(tree));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].visibility).toBe('custom');
  });

  it('changes only when another choice is picked', async () => {
    const { tree, onSave } = await open();

    await press(byLabel(tree, 'Chosen people'));
    await press(optionNamed(tree, 'Friends'));
    await press(saveButton(tree));

    expect(onSave.mock.calls[0][0].visibility).toBe('friends');
  });

  it('does not offer Chosen people to a memory that is not shared that way', async () => {
    const { tree } = await open({ ...ENTRY, visibility: 'family' });

    await press(byLabel(tree, 'All family'));

    expect(texts(tree)).not.toContain('Chosen people');
  });
});

describe('the memory editor, for a stored word the selector does not offer', () => {
  it('reads a public memory as public, never as Only Me, and keeps it on save', async () => {
    const { tree, onSave } = await open({ ...ENTRY, visibility: 'public' });

    const selector = byLabel(tree, 'Anyone on the internet');
    expect(selector).toBeDefined();
    expect(byLabel(tree, 'Only Me')).toBeUndefined();

    await press(saveButton(tree));
    expect(onSave.mock.calls[0][0].visibility).toBe('public');
    expect(onSave.mock.calls[0][0].audienceChanged).toBeUndefined();
  });

  it('lists the public state only while it is the current value, and a pick replaces it', async () => {
    const { tree, onSave } = await open({ ...ENTRY, visibility: 'public' });
    await press(byLabel(tree, 'Anyone on the internet'));
    expect(texts(tree)).toContain('Anyone on the internet');
    await press(optionNamed(tree, 'Friends'));
    await press(saveButton(tree));
    expect(onSave.mock.calls[0][0].visibility).toBe('friends');

    const { tree: other } = await open({ ...ENTRY, visibility: 'family' });
    await press(byLabel(other, 'All family'));
    expect(texts(other)).not.toContain('Anyone on the internet');
  });

  it('reads an unknown word neutrally (not Only Me) and keeps it', async () => {
    const { tree, onSave } = await open({ ...ENTRY, visibility: 'galaxy' });
    expect(byLabel(tree, 'Only Me')).toBeUndefined();
    expect(byLabel(tree, 'Shared another way')).toBeDefined();

    await press(saveButton(tree));
    expect(onSave.mock.calls[0][0].visibility).toBe('galaxy');
  });
});
