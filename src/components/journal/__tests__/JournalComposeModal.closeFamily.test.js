/**
 * 065: the compose modal is a create path, so its audience picker offers Close family too, with the
 * same preview, names, left-out and blocked-when-empty behaviour as the save sheet (shared logic).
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
// 098 T015: this suite is about Close family, not location -- stub the ask-once call so a
// new-entry render here never reaches the real LocationAskState (its own file's tests cover it).
jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));
jest.mock('../../../services/AudienceService', () => ({
  listGroups: jest.fn(),
  groupPeople: jest.fn(),
  connections: jest.fn(),
  previewFamily: jest.fn(),
}));
jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({ accessToken: 'token-1' })),
}));
jest.mock('../../../sync/NetworkMonitor', () => {
  const monitor = { online: true, isOnline: jest.fn(() => monitor.online), addListener: jest.fn(() => () => {}) };
  return { NetworkMonitor: monitor };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { JournalComposeModal } from '../JournalComposeModal';
import { previewFamily } from '../../../services/AudienceService';
import { FAMILY_LINES } from '../../capture/SaveAudienceSheet';
const { NetworkMonitor } = require('../../../sync/NetworkMonitor');

global.IS_REACT_ACT_ENVIRONMENT = true;

const p = (userId, displayName) => ({ userId, displayName });
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const press = async (node) => { await act(async () => { node.props.onPress(); }); };
const byLabel = (tree, label) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const optionNamed = (tree, prefix) =>
  tree.root.findAllByType(TouchableOpacity).reverse().find((t) => {
    try {
      return t.findAllByType(Text).some((x) => [].concat(x.props.children).join('').startsWith(prefix));
    } catch { return false; }
  });
const saveButton = (tree) => optionNamed(tree, 'Save');

async function open(entry = null) {
  const onSave = jest.fn().mockResolvedValue(undefined);
  let tree;
  await act(async () => {
    tree = create(<JournalComposeModal visible onClose={jest.fn()} onSave={onSave} entry={entry} />);
  });
  if (!entry) {
    // A new memory needs something to save.
    await act(async () => { tree.root.findAllByType(TextInput)[0].props.onChangeText('a day out'); });
  }
  return { tree, onSave };
}

beforeEach(() => {
  NetworkMonitor.online = true;
  previewFamily.mockReset();
  previewFamily.mockResolvedValue({
    close: [p('a', 'Omar'), p('b', 'Huda')],
    all: [p('a', 'Omar'), p('b', 'Huda'), p('c', 'Lina')],
    notSet: [{ userId: 'n', name: 'Noor' }],
  });
});

describe('JournalComposeModal offers Close family (065)', () => {
  it('lists Close family and All family, shows count, names and who is left out', async () => {
    const { tree } = await open();
    await press(byLabel(tree, 'Only Me'));
    const all = texts(tree).join(' | ');
    expect(all).toContain('Close family');
    expect(all).toContain('All family');
    expect(all).toContain('2 people');
    expect(all).toContain('Omar');
    expect(all).toContain('Noor');
  });

  it('saves with audienceKind immediate_family and no list', async () => {
    const { tree, onSave } = await open();
    await press(byLabel(tree, 'Only Me'));
    await press(optionNamed(tree, 'Close family'));
    await press(saveButton(tree));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toEqual(
      expect.objectContaining({ audienceKind: 'immediate_family', visibility: 'private' }),
    );
    expect(onSave.mock.calls[0][0].sharedWith).toBeUndefined();
  });

  it('blocks Close family when it would reach nobody, says so, and keeps the earlier pick', async () => {
    previewFamily.mockResolvedValue({ close: [], all: [p('c', 'Lina')], notSet: [] });
    const { tree, onSave } = await open();
    await press(byLabel(tree, 'Only Me'));
    expect(texts(tree).join(' ').toLowerCase()).toContain('choose again');
    await press(optionNamed(tree, 'Close family'));
    await press(saveButton(tree));
    expect(onSave.mock.calls[0][0].audienceKind).toBeUndefined();
    expect(onSave.mock.calls[0][0].visibility).toBe('private');
  });

  it('offline: asks nothing, shows no names or counts, and still saves Close family', async () => {
    NetworkMonitor.online = false;
    const { tree, onSave } = await open();
    await press(byLabel(tree, 'Only Me'));
    expect(previewFamily).not.toHaveBeenCalled();
    expect(texts(tree).join(' ')).not.toMatch(/Omar|people\b/);
    await press(optionNamed(tree, 'Close family'));
    await press(saveButton(tree));
    expect(onSave.mock.calls[0][0].audienceKind).toBe('immediate_family');
  });

  it('online, while the preview is still loading, picking Close family or All family does nothing and says it is checking', async () => {
    previewFamily.mockReturnValue(new Promise(() => {}));
    const { tree, onSave } = await open();
    await press(byLabel(tree, 'Only Me'));
    expect(texts(tree).filter((t) => t === FAMILY_LINES.checking)).toHaveLength(2);
    await press(optionNamed(tree, 'Close family'));
    await press(optionNamed(tree, 'All family'));
    await press(saveButton(tree));
    expect(onSave.mock.calls[0][0].audienceKind).toBeUndefined();
    expect(onSave.mock.calls[0][0].visibility).toBe('private');
  });

  it('does not offer Close family when editing an existing entry', async () => {
    const { tree } = await open({
      localId: 'e1', visibility: 'family', contentBlocks: [{ type: 'text', content: 'x', order: 0 }], location: null,
    });
    await press(byLabel(tree, 'All family'));
    expect(texts(tree)).not.toContain('Close family');
  });
});
