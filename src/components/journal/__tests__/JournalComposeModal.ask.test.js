/**
 * 098 T012/T015 (FR-001, Acceptance Scenario 1 and 5): `JournalComposeModal` asks the phone's
 * own permission box, through `LocationAskState.askOnce`, exactly when a NEW entry opens --
 * never while editing an existing one, and never while the modal is closed.
 *
 * `LocationAskState.askOnce` is itself the once-ever gate (already asked, the Settings switch
 * off, or the system permission already settled all resolve to a no-op inside it -- see its own
 * file's tests) -- so this suite only has to prove the screen calls it at the right moment, with
 * `isNewEntry` true, and never renders a card, banner or modal of its own for it (this repo's
 * convention for "no UI of our own": no new component is rendered alongside the call).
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
jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { JournalComposeModal } from '../JournalComposeModal';
import LocationAskState from '../../../services/LocationAskState';

beforeEach(() => {
  LocationAskState.askOnce.mockClear();
});

const EXISTING_ENTRY = {
  contentBlocks: [{ type: 'text', content: 'Already written.' }],
  visibility: 'private',
};

it('asks once, with isNewEntry true, when a new entry opens', async () => {
  let tree;
  await act(async () => {
    tree = create(<JournalComposeModal visible onClose={jest.fn()} onSave={jest.fn()} />);
  });

  expect(LocationAskState.askOnce).toHaveBeenCalledWith(true);
  expect(LocationAskState.askOnce).toHaveBeenCalledTimes(1);

  await act(async () => { tree.unmount(); });
});

it('never asks while editing an existing entry', async () => {
  let tree;
  await act(async () => {
    tree = create(
      <JournalComposeModal visible entry={EXISTING_ENTRY} onClose={jest.fn()} onSave={jest.fn()} />,
    );
  });

  expect(LocationAskState.askOnce).not.toHaveBeenCalled();

  await act(async () => { tree.unmount(); });
});

it('never asks while the modal is closed', async () => {
  let tree;
  await act(async () => {
    tree = create(<JournalComposeModal visible={false} onClose={jest.fn()} onSave={jest.fn()} />);
  });

  expect(LocationAskState.askOnce).not.toHaveBeenCalled();

  await act(async () => { tree.unmount(); });
});

it('asks again each time a new entry is opened (askOnce is itself the once-ever gate)', async () => {
  let tree;
  const props = { onClose: jest.fn(), onSave: jest.fn() };
  await act(async () => { tree = create(<JournalComposeModal visible={false} {...props} />); });
  expect(LocationAskState.askOnce).not.toHaveBeenCalled();

  await act(async () => { tree.update(<JournalComposeModal visible {...props} />); });
  expect(LocationAskState.askOnce).toHaveBeenCalledTimes(1);

  await act(async () => { tree.update(<JournalComposeModal visible={false} {...props} />); });
  await act(async () => { tree.update(<JournalComposeModal visible {...props} />); });
  expect(LocationAskState.askOnce).toHaveBeenCalledTimes(2);

  await act(async () => { tree.unmount(); });
});

it('renders no card, banner or modal of its own for the ask -- it is a side effect only', async () => {
  let tree;
  await act(async () => {
    tree = create(<JournalComposeModal visible onClose={jest.fn()} onSave={jest.fn()} />);
  });

  // The only thing this screen does for FR-001 is call LocationAskState.askOnce; the phone's own
  // permission box is system UI this renderer never sees. Nothing matching an app-rendered
  // permission affordance exists in the tree.
  const ownPermissionUi = tree.root.findAll(
    (n) => typeof n.props?.testID === 'string' && n.props.testID.toLowerCase().includes('permission'),
  );
  expect(ownPermissionUi).toHaveLength(0);

  await act(async () => { tree.unmount(); });
});
