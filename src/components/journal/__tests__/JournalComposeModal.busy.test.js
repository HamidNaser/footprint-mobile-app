/**
 * 049 T015 (FR-007): the journal's compose sheet lives inside the Journal tab, not on a route of
 * its own, so the route check of the 20-hour link refresh cannot see it. It holds the busy
 * registry while it is open instead, and lets go when it closes.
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
// 098 T015: this suite is about the busy registry, not location -- stub the ask-once call so a
// new-entry render here never reaches the real LocationAskState (its own file's tests cover it).
jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { JournalComposeModal } from '../JournalComposeModal';
import { reasons, resetForTests } from '../../../services/busyRegistry';

beforeEach(() => resetForTests());

it('holds the busy registry while open, and releases it when closed and when unmounted', async () => {
  const props = { onClose: jest.fn(), onSave: jest.fn() };
  let tree;
  await act(async () => { tree = create(<JournalComposeModal visible={false} {...props} />); });
  expect(reasons()).toEqual([]);

  await act(async () => { tree.update(<JournalComposeModal visible {...props} />); });
  expect(reasons()).toEqual(['compose']);

  await act(async () => { tree.update(<JournalComposeModal visible={false} {...props} />); });
  expect(reasons()).toEqual([]);

  await act(async () => { tree.update(<JournalComposeModal visible {...props} />); });
  await act(async () => { tree.unmount(); });
  expect(reasons()).toEqual([]);
});
