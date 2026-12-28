/**
 * 098 T024/T027 (FR-007, FR-010, US3 Acceptance Scenarios 1/5/6; edge case "not shown offline"):
 * wiring tests -- `JournalComposeModal` shows `LocationGuessRow` in the same slot a real place
 * would otherwise show, only when `entry.locationGuess` is present and there is no real place.
 *
 * `LocationGuessRow` itself (the row's own display/visibility rules) is covered by
 * `LocationGuessRow.test.js`; this file is only about the modal's own wiring decision of
 * *when* to render it, following `JournalComposeModal.narratorLocked.test.js`'s own mocking
 * pattern for a suite that is not about location picking.
 */
jest.mock('../../media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../media/MediaPicker', () => ({
  MediaPicker: () => null,
  pickMedia: jest.fn(),
  MediaPickerType: {},
}));
jest.mock('../../media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
// Only `LocationPicker` (the full-screen picker modal) is stubbed -- `LocationDisplay` is left
// real so a real-place entry still exercises the "real place wins" branch genuinely, and
// `LocationGuessRow` itself is never mocked here, the same way `narratorLocked.test.js` leaves
// the component it is actually testing unmocked.
jest.mock('../../map/LocationPicker', () => {
  const actual = jest.requireActual('../../map/LocationPicker');
  return { ...actual, LocationPicker: () => null };
});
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

const GUESS = {
  lat: 41.8781,
  lng: -87.6298,
  name: 'Near Chicago, IL',
  fromEntryId: 'entry-1',
  minutesApart: 12,
};

const BASE_ENTRY = {
  localId: 'e1',
  visibility: 'private',
  contentBlocks: [{ type: 'text', content: 'Hello', order: 0 }],
  location: null,
};

async function open(entry) {
  let tree;
  await act(async () => {
    tree = create(
      <JournalComposeModal visible onClose={jest.fn()} onSave={jest.fn()} entry={entry} />
    );
  });
  return tree;
}

const isHost = (node) => typeof node.type === 'string';
const withTestId = (tree, testID) =>
  tree.root.findAll((node) => isHost(node) && node.props?.testID === testID);

describe('JournalComposeModal: the guess row (098 T027)', () => {
  it('shows the guess row when the entry carries a locationGuess and no real place (Acceptance Scenario 1)', async () => {
    const tree = await open({ ...BASE_ENTRY, locationGuess: GUESS });
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(1);
  });

  it('shows no guess row when the entry has a real place, even if a guess is also present (Acceptance Scenario 6)', async () => {
    const tree = await open({
      ...BASE_ENTRY,
      location: { lat: 1, lng: 2, name: 'Real Place' },
      locationGuess: GUESS,
    });
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
  });

  it('shows no guess row when the entry carries no locationGuess field at all (plain/cached entry)', async () => {
    const tree = await open({ ...BASE_ENTRY });
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
  });

  it('shows no guess row on a new entry (no entry prop at all)', async () => {
    const tree = await open(null);
    expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
  });
});
