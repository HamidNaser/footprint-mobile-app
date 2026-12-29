/**
 * 098 T012/T015 (FR-001, Acceptance Scenario 1 and 5): `CaptureScreen` asks the phone's own
 * permission box, through `LocationAskState.askOnce`, exactly when a NEW (non-edit) capture
 * session starts -- never when the screen opens to edit an existing memory.
 *
 * `LocationAskState.askOnce` is itself the once-ever gate (see its own file's tests), so this
 * suite only has to prove the screen calls it at the right moment, with `isNewEntry` true, and
 * renders no card, banner or modal of its own for it (this repo's convention for "no UI of our
 * own": no new component is rendered alongside the call).
 *
 * The mocks below are the subset of `CaptureScreen.test.js`'s own mocks (same stand-ins, same
 * reasons -- see that file's header) needed to mount the screen in each mode; nothing here
 * drives a capture or a save.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, AppState, Linking, TextInput } from 'react-native';

// ============================================================
// Mocks (shared with CaptureScreen.test.js)
// ============================================================

jest.mock('../../../services/CaptureDraftStore', () => {
  const slots = new Map();
  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory: (slot) => `file:///documents/capture-drafts/${slot}/`,
    draftIdentity: (pieces = []) =>
      pieces.length && pieces.every((piece) => piece?.localId)
        ? pieces.map((piece) => piece.localId).join('|')
        : null,
    load: jest.fn(async () => null),
    addPiece: jest.fn(async (slot, piece) => piece),
    removePiece: jest.fn(async () => null),
    updateText: jest.fn(() => null),
    flush: jest.fn(async () => {}),
    startEdit: jest.fn(async (entryLocalId, pieces = []) => {
      const draft = { id: 'edit', entryLocalId, pieces };
      slots.set('edit', draft);
      return draft;
    }),
    getEditFor: jest.fn(async (entryLocalId) => {
      const draft = slots.get('edit');
      return draft && draft.entryLocalId === entryLocalId ? draft : null;
    }),
    discard: jest.fn(async (slot) => { slots.delete(slot); }),
    clearAfterSave: jest.fn(async (slot) => { slots.delete(slot); return true; }),
    __reset: () => slots.clear(),
  };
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
  const api = {
    withLocation: jest.fn(async (capture) => capture),
    stampLocation: jest.fn(async () => null),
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
  return { __esModule: true, useJournal, __createEntry: createEntry, __updateEntry: updateEntry };
});

jest.mock('../../../components/capture/VoiceRecorderBar', () => ({
  __esModule: true,
  default: () => null,
  MAX_CLIP_MS: 5 * 60 * 1000,
}));

jest.mock('../../../components/capture/DualShutterCamera', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../../../components/capture/SaveAudienceSheet', () => ({
  __esModule: true,
  default: () => null,
  SaveAudienceSheet: () => null,
  AUDIENCE_OPTIONS: [],
}));

jest.mock('../../../components/journal/CalendarSheetBody', () => ({
  __esModule: true,
  default: () => null,
  CalendarSheetBody: () => null,
  CALENDAR_SHEET_COLOURS: {},
}));

jest.mock('../../../components/map/LocationPicker', () => ({
  __esModule: true,
  default: () => null,
  LocationPicker: () => null,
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

jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

import CaptureDraftStore from '../../../services/CaptureDraftStore';
import { JournalService } from '../../../services/JournalService';
import LocationAskState from '../../../services/LocationAskState';
import CaptureScreen from '../CaptureScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ============================================================
// Fixtures and helpers
// ============================================================

/** An imported memory as stored on the phone, just enough for Edit mode to open. */
const existingEntry = (localId) => ({
  localId,
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2019-06-14',
  datePrecision: 'day',
  visibility: 'private',
  syncStatus: 'synced',
  serverUpdatedAt: '2026-12-01T10:00:00.000Z',
  contentBlocks: [],
});

let trees = [];
let navigation;

const render = async (params = { mode: 'new' }) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<CaptureScreen route={{ params }} navigation={navigation} />);
  });
  trees.push(tree);
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  CaptureDraftStore.__reset();
  JournalService.getEntry.mockImplementation(async () => null);

  navigation = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    dispatch: jest.fn(),
    setOptions: jest.fn(),
    getState: jest.fn(() => ({ routeNames: ['Main', 'Capture'] })),
    addListener: jest.fn(() => () => {}),
  };

  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockImplementation(() => {});
  const printWarn = console.warn;
  const printError = console.error;
  const mine = (args) => typeof args[0] === 'string' && args[0].startsWith('[CaptureScreen]');
  jest.spyOn(console, 'warn').mockImplementation((...args) => { if (!mine(args)) printWarn(...args); });
  jest.spyOn(console, 'error').mockImplementation((...args) => { if (!mine(args)) printError(...args); });
});

afterEach(() => {
  trees.forEach((tree) => {
    try {
      act(() => tree.unmount());
    } catch {
      // Already gone.
    }
  });
  trees = [];
  jest.restoreAllMocks();
});

it('asks once, with isNewEntry true, when a new (non-edit) capture session starts', async () => {
  await render({ mode: 'new' });

  expect(LocationAskState.askOnce).toHaveBeenCalledWith(true);
  expect(LocationAskState.askOnce).toHaveBeenCalledTimes(1);
});

it('never asks when the screen opens to edit an existing memory', async () => {
  JournalService.getEntry.mockImplementation(async (id) =>
    id === 'loc-1' ? existingEntry('loc-1') : null,
  );

  await render({ mode: 'edit', entryLocalId: 'loc-1' });

  expect(LocationAskState.askOnce).not.toHaveBeenCalled();
});

it('renders no card, banner or modal of its own for the ask -- it is a side effect only', async () => {
  const tree = await render({ mode: 'new' });

  const ownPermissionUi = tree.root.findAll(
    (n) => typeof n.props?.testID === 'string' && n.props.testID.toLowerCase().includes('permission'),
  );
  expect(ownPermissionUi).toHaveLength(0);
});
