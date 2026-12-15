/**
 * 053 T024 (US3 scenario 8-10, contracts/screens.md "Recorded stories"): Delete this story.
 *
 * Shown only to the person the story is about (`storyOf.isMe === true`) -- never to the
 * recorder, who gets no edit here either, and never to anyone else. On confirm it calls the
 * Hub's DELETE directly via `JournalApi.deleteEntry` -- NOT through `SyncEngine`'s offline
 * write queue, which the narrator's phone never holds this entry in to begin with (sync's own
 * pull only ever returns entries the signed-in account owns). On success it closes and tells
 * the caller to reload the place; on failure it says "Couldn't delete it." and offers Try
 * again without losing the open modal.
 */
jest.mock('../../media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props) => ReactLib.createElement(View, { testID: 'derivative-image', ...props }),
  };
});

jest.mock('../../../api/JournalApi', () => ({
  JournalApi: { deleteEntry: jest.fn() },
}));

// The offline write queue -- asserted NOT called, which is the whole point of this task.
jest.mock('../../../sync/SyncQueue', () => ({
  SyncQueue: { enqueue: jest.fn() },
  SyncOperationType: { DELETE_ENTRY: 'delete_entry' },
}));

import React from 'react';
import { Alert, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import MemoryDetailModal from '../MemoryDetailModal';
import { JournalApi } from '../../../api/JournalApi';
import { SyncQueue } from '../../../sync/SyncQueue';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.spyOn(Alert, 'alert').mockImplementation(() => {});

const narratorMemory = {
  id: 'm1',
  entryId: 'm1',
  author: { id: 'sara', name: 'Sara', firstName: 'Sara', relationship: 'friend', avatar: null },
  media: [],
  caption: "Omar's story, recorded by Sara",
  year: 2019,
  date: '2019-06-01',
  isCurrentUser: false,
  storyOf: { id: 'omar', name: 'Omar', isMe: true },
};

const byId = (root, id) => root.findAllByProps({ testID: id });
const pressable = (root, id) => byId(root, id).find((n) => typeof n.props?.onPress === 'function');
const hasAction = (root, id) => !!pressable(root, id);
const textsOf = (root) => root.findAllByType(Text)
  .map((n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children]))
  .flat()
  .filter((c) => typeof c === 'string');

describe('MemoryDetailModal -- Delete this story', () => {
  let tree;
  const mount = (memory, props) => {
    act(() => {
      tree = renderer.create(
        <MemoryDetailModal memory={memory} place={{ name: 'Amman' }} onClose={jest.fn()} {...props} />,
      );
    });
    return tree.root;
  };
  afterEach(() => {
    act(() => tree.unmount());
    jest.clearAllMocks();
  });

  it('is shown only when storyOf.isMe is true', () => {
    const root = mount(narratorMemory);
    expect(hasAction(root, 'memory-detail-delete-story-button')).toBe(true);
  });

  it('is not shown to the recorder (storyOf.isMe false)', () => {
    const recorderMemory = { ...narratorMemory, storyOf: { id: 'omar', name: 'Omar', isMe: false } };
    const root = mount(recorderMemory);
    expect(hasAction(root, 'memory-detail-delete-story-button')).toBe(false);
  });

  it('is not shown when the memory carries no story at all', () => {
    const plain = { ...narratorMemory, storyOf: null };
    const root = mount(plain);
    expect(hasAction(root, 'memory-detail-delete-story-button')).toBe(false);
  });

  it('asks to confirm with the exact contract wording, naming the recorder', () => {
    const root = mount(narratorMemory);
    act(() => pressable(root, 'memory-detail-delete-story-button').props.onPress());

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = Alert.alert.mock.calls[0];
    expect(title).toBe('Delete this story?');
    expect(body).toBe('It is removed for everyone, including Sara. This cannot be undone.');
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete']);
    expect(buttons.find((b) => b.text === 'Delete').style).toBe('destructive');
    expect(JournalApi.deleteEntry).not.toHaveBeenCalled();
  });

  it('on confirm calls the Hub directly, never through the offline sync queue', async () => {
    JournalApi.deleteEntry.mockResolvedValue({});
    const onClose = jest.fn();
    const onDeleted = jest.fn();
    const root = mount(narratorMemory, { onClose, onDeleted });

    act(() => pressable(root, 'memory-detail-delete-story-button').props.onPress());
    const confirm = Alert.alert.mock.calls[0][2].find((b) => b.style === 'destructive');
    await act(async () => { await confirm.onPress(); });

    expect(JournalApi.deleteEntry).toHaveBeenCalledWith('m1');
    expect(SyncQueue.enqueue).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledWith('m1');
  });

  it("on failure shows \"Couldn't delete it.\" and Try again, without closing", async () => {
    JournalApi.deleteEntry.mockRejectedValue(new Error('network down'));
    const onClose = jest.fn();
    const onDeleted = jest.fn();
    const root = mount(narratorMemory, { onClose, onDeleted });

    act(() => pressable(root, 'memory-detail-delete-story-button').props.onPress());
    const confirm = Alert.alert.mock.calls[0][2].find((b) => b.style === 'destructive');
    await act(async () => { await confirm.onPress(); });

    expect(textsOf(root)).toContain("Couldn't delete it.");
    expect(hasAction(root, 'delete-story-retry')).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('Try again re-attempts the delete without asking to confirm again', async () => {
    JournalApi.deleteEntry.mockRejectedValueOnce(new Error('network down'));
    JournalApi.deleteEntry.mockResolvedValueOnce({});
    const onClose = jest.fn();
    const onDeleted = jest.fn();
    const root = mount(narratorMemory, { onClose, onDeleted });

    act(() => pressable(root, 'memory-detail-delete-story-button').props.onPress());
    const confirm = Alert.alert.mock.calls[0][2].find((b) => b.style === 'destructive');
    await act(async () => { await confirm.onPress(); });
    expect(Alert.alert).toHaveBeenCalledTimes(1);

    await act(async () => { await pressable(root, 'delete-story-retry').props.onPress(); });

    expect(Alert.alert).toHaveBeenCalledTimes(1); // still just the one confirm
    expect(JournalApi.deleteEntry).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledWith('m1');
  });
});
