/**
 * 053 T024 (contracts/screens.md "Recorded stories"): the recorder's own edit screen shows a
 * locked, non-removable line -- "<name> can always see it." -- when the entry being edited
 * carries a narrator. This screen only ever edits the signed-in account's own entries, and a
 * self-narrated memory never carries a narratorId at all (US3 scenario 3), so the line can only
 * ever describe someone else's story recorded onto this entry.
 *
 * `entry.narratorName` is the local column sync populates off the server's `storyOf.name`
 * (`JournalRepository.createFromServer`/`applyServerUpdate`); this only checks that the editor
 * reads and shows it, not how it got there.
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
// 098 T015: this suite is about the narrator line, not location -- stub the ask-once call so a
// new-entry render here never reaches the real LocationAskState (its own file's tests cover it).
jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { JournalComposeModal } from '../JournalComposeModal';

const ENTRY = {
  localId: 'e1',
  visibility: 'family',
  contentBlocks: [{ type: 'text', content: "Omar's story, recorded by Sara", order: 0 }],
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

describe('the recorder editing an entry that carries a narrator', () => {
  it('shows the locked note once the audience picker is opened', async () => {
    const { tree } = await open({ ...ENTRY, narratorName: 'Omar' });

    await press(byLabel(tree, 'All family'));

    expect(texts(tree)).toContain('Omar can always see it.');
    expect(tree.root.findAllByProps({ testID: 'compose-locked-narrator-note' }).length).toBeGreaterThan(0);
  });

  it('shows nothing when the entry carries no narrator', async () => {
    const { tree } = await open({ ...ENTRY, narratorName: null });

    await press(byLabel(tree, 'All family'));

    expect(texts(tree).some((t) => t.includes('can always see it'))).toBe(false);
  });

  it('shows nothing on a new entry (no entry prop at all)', async () => {
    const { tree } = await open(null);

    await press(byLabel(tree, 'Only Me'));

    expect(texts(tree).some((t) => t.includes('can always see it'))).toBe(false);
  });

  it('does not change what is saved -- the note is informational only', async () => {
    const { TouchableOpacity } = require('react-native');
    const { tree, onSave } = await open({ ...ENTRY, narratorName: 'Omar' });

    await press(byLabel(tree, 'All family'));
    // Whichever touchable's subtree carries the "Save" text -- same lookup as
    // `JournalComposeModal.chosenPeople.test.js`'s own `saveButton` helper.
    const save = tree.root.findAllByType(TouchableOpacity).reverse().find((t) => {
      try {
        return t.findAllByType(Text).some((x) => [].concat(x.props.children).join('') === 'Save');
      } catch { return false; }
    });
    await press(save);

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].visibility).toBe('family');
    expect(onSave.mock.calls[0][0]).not.toHaveProperty('narratorName');
  });
});
