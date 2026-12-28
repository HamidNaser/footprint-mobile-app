/**
 * 098 T025 (FR-008, FR-009, US3 Acceptance Scenarios 2/3/4, SC-004): failing tests, written
 * first per TDD, for the guess row's three actions as `JournalComposeModal` wires real handlers
 * into `LocationGuessRow`'s existing `onConfirm`/`onChange`/`onRemove` props. Task 13's row
 * itself is unchanged in shape (`LocationGuessRow.test.js` covers its own display/visibility;
 * `JournalComposeModal.locationGuess.test.js` covers when the row shows at all) -- this file is
 * about what happens when a tap actually goes somewhere.
 *
 * Confirm and remove call the Hub directly (`JournalApi.confirmLocationGuess`/
 * `removeLocationGuess`), the same "bypass the offline write queue" idiom
 * `MemoryDetailModal`'s own `handleDeleteStory` already uses for an action with no equivalent
 * queued operation (contracts/phone-contract.md: "The phone calls POST .../confirm and DELETE
 * .../location-guess"). Change opens the existing full-screen `LocationPicker` (`fullScreen`,
 * matching `CaptureScreen.js`'s own usage) and, on Done only, calls the existing
 * `JournalApi.updateEntry` with the picked place -- Cancel, and the picker's own "Remove place"
 * (which reports `onSelect(null)`, per that component's own contract), make no API call at all
 * and leave the guess exactly as it was.
 *
 * After a successful confirm/remove/change, the row must be gone without a second server round
 * trip: this suite checks the modal's own state updates immediately from data it already has
 * (the guess's own place, or the picker's own pick) rather than waiting on a re-fetch.
 */
jest.mock('../../media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../media/MediaPicker', () => ({
  MediaPicker: () => null,
  pickMedia: jest.fn(),
  MediaPickerType: {},
}));
jest.mock('../../media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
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
jest.mock('../../../api/JournalApi', () => ({
  JournalApi: {
    confirmLocationGuess: jest.fn(),
    removeLocationGuess: jest.fn(),
    updateEntry: jest.fn(),
  },
}));

// `LocationPicker`'s own contract (see that file's header): `onSelect(location)` then
// `onClose()` on Done, `onSelect(null)` then `onClose()` on its own "Remove place", `onClose()`
// alone on Cancel/X -- the same three combinations `CaptureScreen.test.js`'s own stand-in uses.
// `LocationDisplay` (the other export of this module) is left real, the same way
// `JournalComposeModal.locationGuess.test.js` leaves it real, so a confirmed/changed place still
// renders through the genuine component.
jest.mock('../../map/LocationPicker', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');
  const actual = jest.requireActual('../../map/LocationPicker');

  const Mock = (props) => {
    if (!props.visible) return null;
    return ReactLib.createElement(
      View,
      { testID: 'location-picker-mock' },
      ReactLib.createElement(TouchableOpacity, {
        testID: 'location-picker-done',
        onPress: async () => {
          await props.onSelect?.(Mock.nextPlace);
          props.onClose?.();
        },
      }),
      ReactLib.createElement(TouchableOpacity, {
        testID: 'location-picker-remove-place',
        onPress: async () => {
          await props.onSelect?.(null);
          props.onClose?.();
        },
      }),
      ReactLib.createElement(TouchableOpacity, {
        testID: 'location-picker-cancel',
        onPress: () => props.onClose?.(),
      }),
    );
  };
  Mock.nextPlace = { lat: 10.5, lng: 20.5, name: 'Changed Place' };

  return { ...actual, LocationPicker: Mock };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { JournalComposeModal } from '../JournalComposeModal';
import { JournalApi } from '../../../api/JournalApi';

const GUESS = {
  lat: 41.8781,
  lng: -87.6298,
  name: 'Near Chicago, IL',
  fromEntryId: 'entry-1',
  minutesApart: 12,
};

const BASE_ENTRY = {
  serverId: 'srv-1',
  localId: 'e1',
  visibility: 'private',
  contentBlocks: [{ type: 'text', content: 'Hello', order: 0 }],
  location: null,
  locationGuess: GUESS,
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
const texts = (tree) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

/** Presses a host node, awaiting whatever promise its own `onPress` returns (both the row's
 * icons and this file's own `LocationPicker` mock return one). */
async function press(tree, testID) {
  const node = tree.root.findByProps({ testID });
  await act(async () => {
    await node.props.onPress();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('JournalComposeModal: the guess row\'s actions (098 T025/T026)', () => {
  describe('Confirm', () => {
    it('calls confirmLocationGuess with the entry\'s server id (Acceptance Scenario 2)', async () => {
      JournalApi.confirmLocationGuess.mockResolvedValue({});
      const tree = await open(BASE_ENTRY);

      await press(tree, 'location-guess-confirm');

      expect(JournalApi.confirmLocationGuess).toHaveBeenCalledWith('srv-1');
    });

    it('falls back to entry.id when there is no serverId (test-fixture shape)', async () => {
      JournalApi.confirmLocationGuess.mockResolvedValue({});
      const tree = await open({ ...BASE_ENTRY, serverId: undefined, id: 'fixture-1' });

      await press(tree, 'location-guess-confirm');

      expect(JournalApi.confirmLocationGuess).toHaveBeenCalledWith('fixture-1');
    });

    it(
      "shows the guessed place as the entry's real place and the guess is gone, with no " +
        'second server round trip (Acceptance Scenario 2)',
      async () => {
        JournalApi.confirmLocationGuess.mockResolvedValue({});
        const tree = await open(BASE_ENTRY);

        await press(tree, 'location-guess-confirm');

        expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
        expect(texts(tree)).toContain('Near Chicago, IL');
      }
    );

    it('on failure leaves the guess row showing (no silent loss of the guess)', async () => {
      JournalApi.confirmLocationGuess.mockRejectedValue(new Error('network down'));
      const tree = await open(BASE_ENTRY);

      await press(tree, 'location-guess-confirm');

      expect(withTestId(tree, 'location-guess-row')).toHaveLength(1);
    });
  });

  describe('Remove', () => {
    it("calls removeLocationGuess with the entry's server id (Acceptance Scenario 4)", async () => {
      JournalApi.removeLocationGuess.mockResolvedValue({});
      const tree = await open(BASE_ENTRY);

      await press(tree, 'location-guess-remove');

      expect(JournalApi.removeLocationGuess).toHaveBeenCalledWith('srv-1');
    });

    it(
      'leaves the entry with no place and shows no guess for it again this session ' +
        '(Acceptance Scenario 4, FR-009)',
      async () => {
        JournalApi.removeLocationGuess.mockResolvedValue({});
        const tree = await open(BASE_ENTRY);

        await press(tree, 'location-guess-remove');

        expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
        expect(texts(tree).some((t) => t.includes('Near Chicago, IL'))).toBe(false);
      }
    );

    it('on failure leaves the guess row showing', async () => {
      JournalApi.removeLocationGuess.mockRejectedValue(new Error('network down'));
      const tree = await open(BASE_ENTRY);

      await press(tree, 'location-guess-remove');

      expect(withTestId(tree, 'location-guess-row')).toHaveLength(1);
    });
  });

  describe('Change', () => {
    it('opens the full-screen location picker, not a pop-up (Acceptance Scenario 3, FR-008)', async () => {
      const tree = await open(BASE_ENTRY);

      await press(tree, 'location-guess-change');

      expect(withTestId(tree, 'location-picker-mock')).toHaveLength(1);
    });

    it(
      'on Done, saves the picked place as a real place through the existing entry update, ' +
        'and the guess is gone (Acceptance Scenario 3)',
      async () => {
        JournalApi.updateEntry.mockResolvedValue({});
        const tree = await open(BASE_ENTRY);

        await press(tree, 'location-guess-change');
        await press(tree, 'location-picker-done');

        expect(JournalApi.updateEntry).toHaveBeenCalledWith(
          'srv-1',
          expect.objectContaining({
            location: { lat: 10.5, lng: 20.5, name: 'Changed Place' },
          })
        );
        expect(withTestId(tree, 'location-guess-row')).toHaveLength(0);
        expect(texts(tree)).toContain('Changed Place');
      }
    );

    it(
      'builds Done\'s update from the text typed since the modal opened, not the stale ' +
        'entry prop (fix round after whole-branch review, Important 1: no silently ' +
        'discarded edits)',
      async () => {
        JournalApi.updateEntry.mockResolvedValue({});
        const tree = await open(BASE_ENTRY);

        // BASE_ENTRY.contentBlocks seeds the modal's own text state with "Hello" -- then the
        // person keeps typing, with the guess still sitting there unresolved.
        const textInput = tree.root.findByProps({ placeholder: "What's on your mind?" });
        await act(async () => {
          textInput.props.onChangeText('Edited after the guess arrived');
        });

        await press(tree, 'location-guess-change');
        await press(tree, 'location-picker-done');

        const [, payload] = JournalApi.updateEntry.mock.calls[0];
        const sent = JSON.stringify(payload.contentBlocks);
        expect(sent).toContain('Edited after the guess arrived');
        expect(sent).not.toContain('Hello');
      }
    );

    it('on Cancel, keeps the guess unchanged with no API call at all (Acceptance Scenario 3)', async () => {
      const tree = await open(BASE_ENTRY);

      await press(tree, 'location-guess-change');
      await press(tree, 'location-picker-cancel');

      expect(JournalApi.updateEntry).not.toHaveBeenCalled();
      expect(withTestId(tree, 'location-guess-row')).toHaveLength(1);
      expect(texts(tree).join(' | ')).toContain('Near Chicago, IL · guess');
    });

    it(
      "on the picker's own Remove place, makes no API call and keeps the guess (not in the " +
        'contract for this corner case, so treated the same as Cancel)',
      async () => {
        const tree = await open(BASE_ENTRY);

        await press(tree, 'location-guess-change');
        await press(tree, 'location-picker-remove-place');

        expect(JournalApi.updateEntry).not.toHaveBeenCalled();
        expect(withTestId(tree, 'location-guess-row')).toHaveLength(1);
      }
    );
  });
});
