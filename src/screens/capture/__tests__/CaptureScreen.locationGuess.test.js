/**
 * 098 (fix round after whole-branch review, Critical 1): the guess row's three actions, wired
 * into `CaptureScreen`'s own edit-mode Place row -- the screen a real tap on "Edit" actually
 * reaches (`JournalScreen.js` navigates to `Capture`, `mode: 'edit'`; `JournalComposeModal.js`,
 * where Tasks 13/14 first built this, is never opened with an `entry` prop by any real screen).
 *
 * 098 (final whole-branch review, Important 2): that modal-hosted wiring was dead code AND a
 * second, behaviourally different implementation of these same three actions (it committed
 * immediately via `JournalApi.updateEntry`, while this screen's own copy below correctly defers
 * to the screen's own Save) -- a maintenance trap. It has been deleted from
 * `JournalComposeModal.js`, along with its own tests (`JournalComposeModal.locationGuess.test.js`
 * and `LocationGuessRow.actions.test.js`, both removed). This file -- `CaptureScreen`'s own real,
 * reachable wiring -- is now the single home for the feature, reusing the same `JournalApi`
 * methods and the same `LocationGuessRow` component rather than rebuilding either.
 *
 * `locationGuess` is "Shown, never stored on the phone" (data-model.md) -- the local read this
 * screen already does for everything else (`JournalService.getEntry`) never carries it, so this
 * screen fetches it fresh from the Hub, by the memory's own server id, in the same edit-mode
 * mount effect that reads everything else (see `CaptureScreen.js`'s own comment there). The
 * fixture below plays both parts: `JournalService.getEntry` (local, no guess) and
 * `JournalApi.getEntry` (fresh, the guess).
 *
 * Confirm and remove are direct Hub calls (`JournalApi.confirmLocationGuess`/
 * `removeLocationGuess`), same as `JournalComposeModal`'s own. Change reuses
 * `handlePlaceSelected` -- the exact handler the screen's own ordinary Place row's picker
 * already uses -- so it defers to this screen's own Save (`performSave`, built from this
 * screen's own live `pieces`/date/time state) rather than committing anything itself. This is
 * this task's fix-round answer to Important 1 (a stale snapshot risk) for this screen: it
 * never takes a snapshot of anything in the first place.
 *
 * Mocking follows `CaptureScreen.test.js`'s own established conventions as closely as
 * possible (`CaptureDraftStore`, `JournalService`, `useJournal`, the real-contract
 * `LocationPicker` stand-in) rather than inventing a second style; `VoiceRecorderBar`,
 * `DualShutterCamera`, `SaveAudienceSheet` and `CalendarSheetBody` are trivial stand-ins here
 * because none of their own controls are exercised by a single case in this file.
 */

jest.mock('../../../services/CaptureDraftStore', () => {
  const slotDirectory = (slot) => `file:///documents/capture-drafts/${slot}/`;
  const stored = (slot, piece) =>
    piece?.uri ? { ...piece, uri: `${slotDirectory(slot)}${piece.localId}` } : piece;
  const slots = new Map();

  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory,
    draftIdentity: (pieces = []) =>
      pieces.length && pieces.every((piece) => piece?.localId)
        ? pieces.map((piece) => piece.localId).join('|')
        : null,
    load: jest.fn(),
    addPiece: jest.fn(),
    removePiece: jest.fn(),
    updateText: jest.fn(),
    flush: jest.fn(),
    startEdit: jest.fn(),
    getEditFor: jest.fn(),
    discard: jest.fn(),
    clearAfterSave: jest.fn(),
    __slots: () => Object.fromEntries(slots),
    __reset: () => {
      slots.clear();
      install();
    },
  };

  const install = () => {
    store.load.mockImplementation(async () => null);
    store.addPiece.mockImplementation(async (slot, piece) => {
      const kept = stored(slot, piece);
      const draft = slots.get(slot) ?? { id: slot, entryLocalId: null, pieces: [] };
      slots.set(slot, { ...draft, pieces: [...draft.pieces, kept] });
      return kept;
    });
    store.removePiece.mockImplementation(async (slot, localId) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = { ...draft, pieces: draft.pieces.filter((piece) => piece.localId !== localId) };
      slots.set(slot, next);
      return next;
    });
    store.updateText.mockImplementation((slot, localId, content) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = {
        ...draft,
        pieces: draft.pieces.map((piece) => (piece.localId === localId ? { ...piece, content } : piece)),
      };
      slots.set(slot, next);
      return next;
    });
    store.flush.mockImplementation(async () => {});
    store.startEdit.mockImplementation(async (entryLocalId, pieces = [], options = {}) => {
      const draft = {
        id: 'edit',
        entryLocalId,
        pieces: pieces.map((piece) => ({ ...piece })),
        baseUpdatedAt: options.baseUpdatedAt ?? null,
      };
      slots.set('edit', draft);
      return draft;
    });
    store.getEditFor.mockImplementation(async (entryLocalId) => {
      const draft = slots.get('edit');
      return draft && draft.entryLocalId === entryLocalId ? draft : null;
    });
    store.discard.mockImplementation(async (slot) => {
      slots.delete(slot);
    });
    store.clearAfterSave.mockImplementation(async (slot) => {
      slots.delete(slot);
      return true;
    });
  };

  install();

  return { __esModule: true, ...store, default: store };
});

jest.mock('../../../sync/SyncQueue', () => {
  const queue = {
    enqueue: jest.fn(async () => {}),
    enqueueBatch: jest.fn(async () => {}),
    getPendingOperations: jest.fn(async () => []),
    hasPendingOperations: jest.fn(async () => false),
  };
  return {
    __esModule: true,
    SyncQueue: queue,
    default: queue,
    SyncOperationType: { CREATE_ENTRY: 'CREATE_ENTRY', UPDATE_ENTRY: 'UPDATE_ENTRY' },
    OperationStatus: { PENDING: 'pending' },
  };
});

jest.mock('../../../services/CaptureLocation', () => {
  const withLocation = jest.fn(async (capture) => capture);
  const stampLocation = jest.fn(async () => null);
  const api = {
    withLocation,
    stampLocation,
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
    onLocationProblem: jest.fn(() => () => {}),
  };
  return { __esModule: true, ...api, default: api };
});

jest.mock('../../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  };
  return { __esModule: true, SettingsService: service, default: service };
});

/** The local read -- never carries `locationGuess` (data-model.md), by construction here. */
jest.mock('../../../services/JournalService', () => {
  const service = { getEntry: jest.fn(async () => null) };
  return { __esModule: true, JournalService: service, default: service };
});

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({
    user: { id: 'user-1' },
    accessToken: 'test-access-token-1',
    isAuthenticated: true,
  })),
}));

jest.mock('../../../hooks/useJournal', () => {
  const createEntry = jest.fn(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
  const updateEntry = jest.fn(async () => ({ localId: 'entry-1' }));
  const deleteEntry = jest.fn(async () => undefined);
  const useJournal = jest.fn(() => ({
    createEntry,
    updateEntry,
    deleteEntry,
    entries: [],
    loading: false,
    error: null,
  }));
  return { __esModule: true, useJournal, __createEntry: createEntry, __updateEntry: updateEntry, __deleteEntry: deleteEntry };
});

jest.mock('../../../components/capture/VoiceRecorderBar', () => {
  const Mock = () => null;
  Mock.displayName = 'VoiceRecorderBarMock';
  return { __esModule: true, default: Mock, MAX_CLIP_MS: 5 * 60 * 1000 };
});

jest.mock('../../../components/capture/DualShutterCamera', () => {
  const Mock = () => null;
  Mock.displayName = 'DualShutterCameraMock';
  return { __esModule: true, default: Mock };
});

jest.mock('../../../components/capture/SaveAudienceSheet', () => {
  const Mock = () => null;
  Mock.displayName = 'SaveAudienceSheetMock';
  return { __esModule: true, default: Mock, SaveAudienceSheet: Mock, AUDIENCE_OPTIONS: [] };
});

jest.mock('../../../components/journal/CalendarSheetBody', () => {
  const Mock = () => null;
  Mock.displayName = 'CalendarSheetBodyMock';
  return { __esModule: true, default: Mock, CalendarSheetBody: Mock, CALENDAR_SHEET_COLOURS: {} };
});

/**
 * The real component's own contract (see its header): `onSelect(location)` then `onClose()` on
 * Done, `onSelect(null)` then `onClose()` on its own "Remove place", `onClose()` alone on
 * Cancel/X -- the same `CaptureScreen.test.js` stand-in uses for the ordinary Place picker.
 * `CaptureScreen.js` renders **two** instances of this component (the ordinary Place picker and
 * the guess's own "change" picker); this mock renders whichever one has `visible` true, which
 * is never both at once in any case below.
 */
jest.mock('../../../components/map/LocationPicker', () => {
  const ReactLib = require('react');
  const { View, Text, TouchableOpacity } = require('react-native');

  const Mock = (props) => {
    if (!props.visible) return null;
    return ReactLib.createElement(
      View,
      { testID: 'location-picker-mock' },
      ReactLib.createElement(TouchableOpacity, {
        testID: 'location-picker-select',
        onPress: () => {
          props.onSelect?.(Mock.nextPlace);
          props.onClose?.();
        },
      }),
      ReactLib.createElement(TouchableOpacity, {
        testID: 'location-picker-remove',
        onPress: () => {
          props.onSelect?.(null);
          props.onClose?.();
        },
      }),
      ReactLib.createElement(TouchableOpacity, {
        testID: 'location-picker-close',
        onPress: () => props.onClose?.(),
      }),
      // So a case can tell which seed this particular open used, without a single "latest"
      // slot being overwritten by whichever of the two instances rendered last -- a `Text`, so
      // this file's own `texts()` helper (shared with every other assertion here) can read it.
      ReactLib.createElement(
        Text,
        { testID: 'location-picker-initial-location' },
        JSON.stringify(props.initialLocation ?? null),
      ),
    );
  };

  Mock.displayName = 'LocationPickerMock';
  Mock.nextPlace = { lat: 48.8566, lng: 2.3522, name: 'Eiffel Tower' };

  return { __esModule: true, default: Mock, LocationPicker: Mock };
});

jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
    SafeAreaView: (props) => ReactLib.createElement(View, { ...props, testID: 'lib-safe-area-view' }),
  };
});

/**
 * The fresh-fetch half of this feature (confirm/remove direct calls, and the "shown, never
 * stored on the phone" guess read) -- `updateEntry` is deliberately **not** stubbed here: this
 * screen's own Save goes through `useJournal().updateEntry` above, never `JournalApi.updateEntry`
 * directly, so a case that called it would be proving nothing this screen actually does.
 */
jest.mock('../../../api/JournalApi', () => ({
  JournalApi: {
    getEntry: jest.fn(),
    confirmLocationGuess: jest.fn(),
    removeLocationGuess: jest.fn(),
  },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import { JournalService } from '../../../services/JournalService';
import { JournalApi } from '../../../api/JournalApi';
import * as journalHook from '../../../hooks/useJournal';
import CaptureScreen from '../CaptureScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

const updateEntry = journalHook.__updateEntry;

const ENTRY_LOCAL_ID = 'entry-guess-1';
const SERVER_ID = 'srv-guess-1';

const GUESS = { lat: 41.8781, lng: -87.6298, name: 'Near Chicago, IL', fromEntryId: 'entry-99', minutesApart: 12 };

/** The local row, as `JournalService.getEntry` would really hand it back -- no `locationGuess`. */
const localEntry = (overrides = {}) => ({
  localId: ENTRY_LOCAL_ID,
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-08',
  visibility: 'private',
  serverId: SERVER_ID,
  location: null,
  contentBlocks: [{ id: 'b1', type: 'text', content: 'Hello', capturedAt: '2026-11-08T09:00:00.000Z' }],
  ...overrides,
});

let navigation;

const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <CaptureScreen route={{ params: { mode: 'edit', entryLocalId: ENTRY_LOCAL_ID } }} navigation={navigation} />,
    );
  });
  // Two more flushes: the edit-mode mount effect's own fresh `JournalApi.getEntry` call is
  // chained with `.then()`, deliberately not awaited inside the effect itself (so a slow or
  // failed guess check never holds up pieces being restored) -- these let that chain settle
  // before a case reads `editLocationGuess`'s own effect on the tree.
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await Promise.resolve(); });
  return tree;
};

/**
 * Opens edit mode on the fixture above. `guess` is what the fresh Hub fetch answers with --
 * `undefined` (the default) means no guess at all, matching a memory the Hub has fully resolved
 * or one that never had one.
 */
const openEdit = async ({ entryOverrides = {}, guess } = {}) => {
  JournalService.getEntry.mockImplementation(async (localId) =>
    localId === ENTRY_LOCAL_ID ? localEntry(entryOverrides) : null,
  );
  JournalApi.getEntry.mockImplementation(async (serverId) =>
    serverId === SERVER_ID ? { locationGuess: guess ?? null } : null,
  );
  return render();
};

const isHost = (node) => typeof node.type === 'string';
const withTestId = (tree, testID) => tree.root.findAll((node) => isHost(node) && node.props?.testID === testID);
const has = (tree, testID) => withTestId(tree, testID).length > 0;
const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];
const texts = (tree) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn(), navigate: jest.fn(), setOptions: jest.fn() };
  updateEntry.mockImplementation(async () => ({ localId: ENTRY_LOCAL_ID }));
  JournalApi.confirmLocationGuess.mockResolvedValue({});
  JournalApi.removeLocationGuess.mockResolvedValue({});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('CaptureScreen: the guess row in the Place row\'s own slot (098, fix round, Critical 1)', () => {
  it('shows the guess row instead of the ordinary Place row when there is a guess and no real place', async () => {
    const tree = await openEdit({ guess: GUESS });

    expect(has(tree, 'location-guess-row')).toBe(true);
    expect(has(tree, 'capture-place-row')).toBe(false);
    expect(texts(tree).join(' | ')).toContain('Near Chicago, IL · guess');
  });

  it('reads the lending entry and says where the guess came from', async () => {
    JournalService.getEntry.mockImplementation(async (localId) =>
      localId === ENTRY_LOCAL_ID ? localEntry() : null,
    );
    JournalApi.getEntry.mockImplementation(async (serverId) => {
      if (serverId === SERVER_ID) return { timeOfDay: '11:40', locationGuess: { ...GUESS, minutesApart: 80 } };
      return serverId === GUESS.fromEntryId ? { timeOfDay: '10:20' } : null;
    });

    const tree = await render();

    expect(texts(tree).join(' | ')).toContain('Placed from your entry at 10:20 am (about 1 h 20 min earlier).');
  });

  it('keeps the guess row, without a source, when the lending entry cannot be read', async () => {
    JournalService.getEntry.mockImplementation(async (localId) =>
      localId === ENTRY_LOCAL_ID ? localEntry() : null,
    );
    JournalApi.getEntry.mockImplementation(async (serverId) => {
      if (serverId === SERVER_ID) return { locationGuess: GUESS };
      throw new Error('offline');
    });

    const tree = await render();

    expect(has(tree, 'location-guess-row')).toBe(true);
    expect(texts(tree).join(' | ')).not.toContain('Placed from');
  });

  it('shows the ordinary Place row when there is no guess at all', async () => {
    const tree = await openEdit();

    expect(has(tree, 'location-guess-row')).toBe(false);
    expect(has(tree, 'capture-place-row')).toBe(true);
  });

  it('shows the ordinary Place row, never the guess, when the memory already has a real place (Acceptance Scenario 6)', async () => {
    const tree = await openEdit({ entryOverrides: { location: { lat: 1, lng: 2, name: 'Real Place' } }, guess: GUESS });

    expect(has(tree, 'location-guess-row')).toBe(false);
    expect(has(tree, 'capture-place-row')).toBe(true);
  });

  describe('Confirm', () => {
    it("calls confirmLocationGuess with the memory's own server id (Acceptance Scenario 2)", async () => {
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-confirm');

      expect(JournalApi.confirmLocationGuess).toHaveBeenCalledWith(SERVER_ID);
    });

    it('shows the guessed place as the real place and the guess is gone, with no second server round trip', async () => {
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-confirm');

      expect(has(tree, 'location-guess-row')).toBe(false);
      expect(has(tree, 'capture-place-row')).toBe(true);
      expect(texts(tree)).toContain('Near Chicago, IL');
    });

    it('does not start an edit draft -- the server already holds this place from the call alone', async () => {
      const tree = await openEdit({ guess: GUESS });
      const CaptureDraftStore = require('../../../services/CaptureDraftStore').default;

      await tap(tree, 'location-guess-confirm');

      expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
    });

    it('on failure leaves the guess row showing', async () => {
      JournalApi.confirmLocationGuess.mockRejectedValue(new Error('network down'));
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-confirm');

      expect(has(tree, 'location-guess-row')).toBe(true);
    });
  });

  describe('Remove', () => {
    it("calls removeLocationGuess with the memory's own server id (Acceptance Scenario 4)", async () => {
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-remove');

      expect(JournalApi.removeLocationGuess).toHaveBeenCalledWith(SERVER_ID);
    });

    it('leaves the memory with no place and shows no guess for it again this session (FR-009)', async () => {
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-remove');

      expect(has(tree, 'location-guess-row')).toBe(false);
      expect(has(tree, 'capture-place-row')).toBe(true);
      expect(texts(tree).some((t) => t.includes('Near Chicago, IL'))).toBe(false);
    });

    it('on failure leaves the guess row showing', async () => {
      JournalApi.removeLocationGuess.mockRejectedValue(new Error('network down'));
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-remove');

      expect(has(tree, 'location-guess-row')).toBe(true);
    });
  });

  describe('Change', () => {
    it('opens the full-screen picker seeded with the guess\'s own place, not the device\'s (Acceptance Scenario 3, FR-008)', async () => {
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-change');

      expect(has(tree, 'location-picker-mock')).toBe(true);
      const seededText = withTestId(tree, 'location-picker-initial-location')[0].props.children;
      const seeded = JSON.parse([].concat(seededText).join(''));
      expect(seeded).toMatchObject({ lat: GUESS.lat, lng: GUESS.lng, name: GUESS.name });
    });

    it(
      "on Done, picks the place through the screen's own existing Place mechanics -- the guess " +
        'is gone, and the next Save sends it (Acceptance Scenario 3)',
      async () => {
        const tree = await openEdit({ guess: GUESS });

        await tap(tree, 'location-guess-change');
        await tap(tree, 'location-picker-select');

        expect(has(tree, 'location-guess-row')).toBe(false);
        expect(has(tree, 'capture-place-row')).toBe(true);
        expect(texts(tree)).toContain('Eiffel Tower');
        // Nothing hit the server yet -- it is still only this screen's own local state.
        expect(updateEntry).not.toHaveBeenCalled();

        await tap(tree, 'capture-save-button');

        expect(updateEntry.mock.calls[0][1]).toMatchObject({
          location: { lat: 48.8566, lng: 2.3522, name: 'Eiffel Tower' },
        });
      },
    );

    it(
      'does not discard a note typed after the guess arrived -- Save still carries it alongside ' +
        'the newly picked place (fix round after whole-branch review, Important 1, applied to ' +
        'this screen too: "change" never takes a snapshot of anything, so there is nothing to ' +
        'go stale)',
      async () => {
        const tree = await openEdit({ guess: GUESS });

        // The fixture's one content block is already a text piece at index 0 -- tapping
        // "Type" here would only refocus it (`CaptureScreen.test.js`'s own "focuses the note
        // already at the end instead of stacking a second empty one"), so this edits it
        // directly instead, exactly as typing into an already-open note does.
        const noteInput = tree.root.findAll(
          (n) => n.props?.testID === 'piece-note-input-0' && typeof n.props?.onChangeText === 'function',
        )[0];
        expect(noteInput).toBeDefined();
        await act(async () => {
          noteInput.props.onChangeText('Typed after the guess, before Save');
        });

        await tap(tree, 'location-guess-change');
        await tap(tree, 'location-picker-select');
        await tap(tree, 'capture-save-button');

        const sentBlocks = updateEntry.mock.calls[0][1].contentBlocks;
        expect(JSON.stringify(sentBlocks)).toContain('Typed after the guess, before Save');
        expect(updateEntry.mock.calls[0][1]).toMatchObject({
          location: { lat: 48.8566, lng: 2.3522, name: 'Eiffel Tower' },
        });
      },
    );

    it('on Cancel, keeps the guess unchanged with no change to Place and no API call at all', async () => {
      const tree = await openEdit({ guess: GUESS });

      await tap(tree, 'location-guess-change');
      await tap(tree, 'location-picker-close');

      expect(has(tree, 'location-guess-row')).toBe(true);
      expect(updateEntry).not.toHaveBeenCalled();
      const CaptureDraftStore = require('../../../services/CaptureDraftStore').default;
      expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
    });

    it(
      "on the picker's own Remove place, keeps the guess unchanged (not in the contract for " +
        'this corner case, so treated the same as Cancel -- never the ordinary Place row\'s own ' +
        '"clear the place this memory never had" path)',
      async () => {
        const tree = await openEdit({ guess: GUESS });

        await tap(tree, 'location-guess-change');
        await tap(tree, 'location-picker-remove');

        expect(has(tree, 'location-guess-row')).toBe(true);
        const CaptureDraftStore = require('../../../services/CaptureDraftStore').default;
        expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
      },
    );
  });
});
