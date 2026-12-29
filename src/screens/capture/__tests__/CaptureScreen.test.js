/**
 * 013 T029 / T039 -- `CaptureScreen`, new mode. The heart of User Stories 1 and 2.
 *
 * T039 adds User Story 2 -- **nothing captured is ever lost, and nothing unsaved ever
 * leaves the phone** -- in the four describes at the foot of this file:
 *
 *   - the unsaved memory is written whenever it may be taken away: `AppState` leaving the
 *     foreground, the keyboard leaving a note, and Close (FR-012);
 *   - tapping + reopens it with every piece, of every kind, text and all (FR-013);
 *   - a save that failed stays open, says the memory is still here, and can be **tried
 *     again** -- once, for a save that genuinely did not happen (FR-017, quickstart M5);
 *   - nothing is written as a memory or queued for sync before Save (FR-014, SC-004);
 *   - and a draft left behind by a save whose tidying up failed never comes back as a
 *     phantom unsaved memory.
 *
 * What jest cannot prove, and is not claimed anywhere below: the phone actually locking, a
 * real incoming call, and the operating system force-closing the app. Those are the owner's
 * device checks Q-D1, Q-D2, Q-D3 and Q-D6. What is driven here is the signal the screen sees
 * from each of them -- an `AppState` change -- and the state it has to come back to.
 *
 * T072 adds Phase 9 -- a **Remove** control on every row (FR-036, the owner's answer to
 * question 013-Q1, option B) -- in the last describe of this file: the confirmation and which
 * of its three bodies a piece gets, what a confirmed removal does to the list, to the status
 * line and to the memory that is saved afterwards, and the two things a removal must never do
 * (swallow a failure to record it, or stop a recording that is running).
 *
 * This is the screen the whole feature is for: one memory, any number of notes, voice clips,
 * photos and videos, in any order, each switch one tap away, and nothing lost on the way
 * (FR-002, FR-003). What is pinned down here:
 *
 *   - Type, Voice and Camera are **always** on screen (FR-002), including while a recording
 *     is running and with nothing captured yet;
 *   - Type adds a note piece, or returns to the note already at the end of the list rather
 *     than stacking a second empty one;
 *   - **text typed before tapping Voice is exactly as typed afterwards** (FR-003) -- the
 *     defect this feature exists to remove is that today's composer throws typed text away
 *     when the microphone opens;
 *   - every captured thing becomes a piece **through `CaptureDraftStore.addPiece('new', …)`**
 *     and is stamped by `CaptureLocation.withLocation` first (FR-004);
 *   - rows read kind, local `HH:mm`, and the place or "No place" (FR-004/FR-005), in capture
 *     order;
 *   - the status line is "Draft kept · n pieces" (FR-012, UI contract);
 *   - Save is disabled with zero pieces, and asks only who can see it -- no title, no other
 *     field (FR-010);
 *   - **`clearAfterSave('new')` happens only once `createEntry` has resolved** (FR-016,
 *     quickstart M4); a save that fails leaves the draft alone, and a save that *succeeded*
 *     is never reported as a failure just because the tidying up after it did not finish --
 *     that story ends with the memory written twice;
 *   - **Save waits for a capture still on its way into the draft** (SC-002): stamping a photo
 *     with where it was taken can wait seconds on a cold GPS, and a save inside that window
 *     would commit the memory without it;
 *   - a capture that cannot be kept is reported on screen and leaves earlier pieces intact;
 *   - a permission refusal leaves the other controls working;
 *   - the header is Close (which never discards) · "New memory" · Save, with Discard behind
 *     the overflow and a confirmation (FR-015, UI contract);
 *   - **SC-001's tap count**, counted rather than asserted by hand -- see the last describe.
 *
 * ## Why these mocks, and what each one is faithful to
 *
 * `CaptureDraftStore`, `useJournal`, `CaptureLocation` and the three capture components are
 * mocked (tasks.md T029). Each mock is modelled on the real component's contract, because an
 * unfaithful stand-in here would pass against a screen that could not work:
 *
 *   - **`VoiceRecorderBar`** owns *both* its states -- idle it is the dock's "Voice" button,
 *     recording it is the bar with Stop -- so that FR-006's "one tap" really is one tap. The
 *     mock does the same, with the real component's two testIDs (`voice-record-button`,
 *     `voice-stop-button`), and calls `onRecordingChange(false)` before `onClip`, as the real
 *     `finishClip` does. **`onClip` is called, not awaited**, so a rejected promise from the
 *     screen's handler never reaches it: the "`addPiece` rejects" case below is the screen's
 *     own to catch, and the mock reproduces exactly that (it ignores the return value).
 *   - **`DualShutterCamera`** carries the real testIDs for its four controls, and its Video
 *     button starts on one tap and stops on the next -- so the tap count below is counted
 *     against the real control structure, not an invented one. It has no
 *     `onRecordingChange`: it is full screen and owns its own indicator.
 *   - **`SaveAudienceSheet`** is presentational with `{visible, onChoose, onDismiss}` and
 *     nothing else; the mock offers the same four values on one tap each.
 *   - **`CaptureDraftStore.addPiece`** returns the piece **as stored**, with its `uri` moved
 *     into `documentDirectory/capture-drafts/new/` -- that move is the store's first rule
 *     (`adoptMedia` before the piece is recorded), and both capture components hand up a raw
 *     *cache* uri by design. So the mock rewrites the uri, and the tests below assert that
 *     what reaches the entry is the durable path: a draft pointing at an evicted cache file
 *     is a piece that exists and points at nothing.
 *
 * `buildContentBlocks` is deliberately **not** mocked. It is the single funnel every piece
 * passes through on its way to the server, and its ordering (a run of photos in one block, a
 * note keeping its place) is half of FR-005; a mock would assert only that a function was
 * called.
 *
 * What jest cannot prove: that a real recording survives the phone locking, that the camera
 * behaves on a device, and the tap count as a thumb actually experiences it. Those are the
 * owner's device checks (quickstart Q-D1-Q-D6).
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Alert, AppState, Linking, Text, TextInput } from 'react-native';

// ============================================================
// Mocks
// ============================================================

jest.mock('../../../services/CaptureDraftStore', () => {
  const slotDirectory = (slot) => `file:///documents/capture-drafts/${slot}/`;

  /**
   * The store's rule 1: media is copied somewhere durable *before* the piece is recorded,
   * and the piece comes back pointing at the copy. A piece with no file comes back as it was.
   */
  const stored = (slot, piece) =>
    piece?.uri ? { ...piece, uri: `${slotDirectory(slot)}${piece.localId}` } : piece;

  /**
   * What this stand-in is actually holding, slot by slot: the drafts, not the calls (T057).
   *
   * Half of the edit-mode contract is a **negative** -- nothing is written to the draft store
   * until the first change, and opening Edit and closing it again must leave no `edit` slot at
   * all (round-2 M5). `expect(startEdit).not.toHaveBeenCalled()` would prove only that one
   * function on one mock was not called, and would go on passing if the screen wrote the slot
   * through some other door. So the stand-in keeps the state the real store keeps, and the
   * cases below ask it what is in the slot rather than asking a spy what it was asked.
   *
   * It is deliberately only as faithful as the assertions need: one draft per slot, pieces
   * appended by `addPiece`, text replaced by `updateText`, the slot replaced by `startEdit` and
   * removed by `discard` and `clearAfterSave`. The real store's locking, debouncing, media
   * copying and cold-cache throw are its own file's tests.
   */
  const slots = new Map();

  const store = {
    DraftSlot: { NEW: 'new', EDIT: 'edit' },
    TEXT_DEBOUNCE_MS: 500,
    slotDirectory,
    /**
     * A pure function, so the real one is reproduced rather than stubbed: the screen compares
     * drafts with it, and a stub would make the comparison say whatever the mock felt like.
     * Null for anything unidentifiable, because a null must never match (see the store).
     */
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
    __stored: stored,
    /** Every slot the store is holding a draft for, as a plain object. */
    __slots: () => Object.fromEntries(slots),
    /** An unsaved edit of `entryLocalId` already in the slot, as a previous session left it. */
    __seedEdit: (entryLocalId, pieces, extra = {}) => {
      slots.set('edit', {
        id: 'edit',
        entryLocalId,
        pieces: pieces.map((piece) => ({ ...piece })),
        ...extra,
      });
    },
    __reset: () => {
      slots.clear();
      install();
    },
  };

  /** The default behaviour of every method, as `beforeEach` re-installs it. */
  const install = () => {
    store.load.mockImplementation(async () => null);
    store.addPiece.mockImplementation(async (slot, piece) => {
      const kept = stored(slot, piece);
      const draft = slots.get(slot) ?? { id: slot, entryLocalId: null, pieces: [] };
      slots.set(slot, { ...draft, pieces: [...draft.pieces, kept] });
      return kept;
    });
    // T072 gives `removePiece` its first caller, so the stand-in has to hold what the real one
    // holds rather than answer null. The real one (`CaptureDraftStore.js:373`) commits the row
    // without that piece and hands back the draft as it now stands -- null only when the slot
    // holds no draft at all, and the draft unchanged for a `localId` it does not list, so a
    // double tap cannot fail. FR-036's "the unsaved memory no longer lists the removed piece"
    // is a fact about the draft, not about a spy, so the cases below ask the slot.
    //
    // What it deliberately does **not** reproduce is the file deletion: that the store deletes
    // only media it copied itself, and logs rather than reports a file that will not delete, is
    // its own file's tests (T016/T017).
    store.removePiece.mockImplementation(async (slot, localId) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = {
        ...draft,
        pieces: draft.pieces.filter((piece) => piece.localId !== localId),
      };
      slots.set(slot, next);
      return next;
    });
    // Permissive on a slot it is not holding, as this mock has always been: the real store's
    // deliberate cold-cache throw is driven per-case, by the one case that is about it.
    store.updateText.mockImplementation((slot, localId, content) => {
      const draft = slots.get(slot);
      if (!draft) return null;
      const next = {
        ...draft,
        pieces: draft.pieces.map((piece) =>
          piece.localId === localId ? { ...piece, content } : piece,
        ),
      };
      slots.set(slot, next);
      return next;
    });
    store.flush.mockImplementation(async () => {});
    // Replaces the slot outright, which is how the real one takes a previous edit of a
    // different memory away, folder and all, on its way past.
    // 046: the real store keeps `baseUpdatedAt` with the draft (`CaptureDraftStore.startEdit`),
    // so the stand-in does too -- the cases below ask the slot what it is holding.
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
    // An unsaved edit of a *different* memory is not this one's (the real `getEditFor`).
    store.getEditFor.mockImplementation(async (entryLocalId) => {
      const draft = slots.get('edit');
      return draft && draft.entryLocalId === entryLocalId ? draft : null;
    });
    store.discard.mockImplementation(async (slot) => {
      slots.delete(slot);
    });
    // Reports whether it let a draft go. `true` for the unconditional call the save makes;
    // the conditional call's own refusal is driven per-case where it matters.
    store.clearAfterSave.mockImplementation(async (slot) => {
      slots.delete(slot);
      return true;
    });
  };

  install();

  return { __esModule: true, ...store, default: store };
});

/**
 * FR-014's negative half, kept honest by a mock rather than by a promise.
 *
 * Nothing in the capture path imports the sync machinery today -- `CaptureScreen`,
 * `CaptureDraftStore`, `PieceList`, `CaptureDock` and `journalBlocks` between them name
 * `SyncQueue` nowhere, and nothing but the schema and the store itself touches the
 * `capture_drafts` table, while the push reads `sync_queue` and `journal_entries` (both
 * searched; see the task report). This mock is what turns that from a fact about today into
 * a test: an import added later that enqueues a draft fails here instead of shipping.
 */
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
    SyncOperationType: {
      CREATE_ENTRY: 'CREATE_ENTRY',
      UPDATE_ENTRY: 'UPDATE_ENTRY',
    },
    OperationStatus: { PENDING: 'pending' },
  };
});

jest.mock('../../../services/CaptureLocation', () => {
  /** What the next stamp finds, or null for "the satellites did not cooperate". */
  let place = null;

  // The real one adds `location` only when it has one, and returns the capture untouched
  // when it has not -- so a piece with no place has no `location` key at all.
  const withLocation = jest.fn(async (capture, existing = null) => {
    const found = existing?.lat != null ? existing : place;
    return found ? { ...capture, location: found } : capture;
  });
  const stampLocation = jest.fn(async () => place);

  const api = {
    withLocation,
    stampLocation,
    setCaptureEnabled: jest.fn(),
    isCaptureEnabled: jest.fn(() => true),
    clearCachedLocation: jest.fn(),
    // The phone browser's location problems arrive here (076 T030); the test calls the listener.
    onLocationProblem: jest.fn((listener) => {
      api.__problemListener = listener;
      return () => { api.__problemListener = null; };
    }),
  };

  return {
    __esModule: true,
    ...api,
    default: api,
    __setPlace: (next) => {
      place = next;
    },
  };
});

jest.mock('../../../services/SettingsService', () => {
  const service = {
    getOrCreateDefaultJournal: jest.fn(async () => 'journal-1'),
    getDefaultJournalId: jest.fn(async () => 'journal-1'),
  };
  return { __esModule: true, SettingsService: service, default: service };
});

/**
 * The memory an edit opens (T057). `getEntry` is the only thing this screen asks of the
 * service -- the save goes through `useJournal`, as a new memory's does -- and the real one
 * reaches the repository, SQLite and the file system from a module-scope singleton.
 *
 * What `getEntry` hands back is the row as `JournalRepository.getByLocalId` has it, so the
 * cases below feed it real stored shapes: a photos block whose media item is the server's
 * (`{id, url}` and no `localPath`), a text block with its own `capturedAt`, and the `location`
 * block the old composer wrote.
 */
jest.mock('../../../services/JournalService', () => {
  const service = { getEntry: jest.fn(async () => null) };
  return { __esModule: true, JournalService: service, default: service };
});

/**
 * 098 (fix round after whole-branch review, Critical 1): the edit-mode mount effect now also
 * fetches `locationGuess` fresh from the Hub (`JournalApi.getEntry`, by the memory's own server
 * id) -- the real module reaches `ApiClient` -> `NetworkMonitor` -> `@react-native-community/
 * netinfo`, whose real native module throws on its very first touch under jest
 * ("Cannot read properties of undefined (reading 'isInternetReachable')"), which crashed the
 * first edit-mode mount of whichever describe ran first in this file. `getEntry` resolves to
 * `null` (no guess) by default here -- this file's own cases are about pieces, dates, places and
 * deletion, not about the guess row, which has its own dedicated suite
 * (`CaptureScreen.locationGuess.test.js`).
 */
jest.mock('../../../api/JournalApi', () => ({
  __esModule: true,
  JournalApi: {
    getEntry: jest.fn(async () => null),
    confirmLocationGuess: jest.fn(async () => ({})),
    removeLocationGuess: jest.fn(async () => ({})),
  },
}));

jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  // 067: a real-shaped access token, not a placeholder -- `places/name` 401s without one
  // (see `LocationPicker.placeEditing.test.js` for the regression this test file guards from
  // the host side: the picker must actually be given it).
  useAuth: jest.fn(() => ({
    user: { id: 'user-1' },
    accessToken: 'test-access-token-1',
    isAuthenticated: true,
  })),
}));

jest.mock('../../../hooks/useJournal', () => {
  const createEntry = jest.fn(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
  const updateEntry = jest.fn(async () => ({ localId: 'entry-1' }));
  // 067 T032: Delete memory (FR-002, FR-007) goes through the same hook's own `deleteEntry`,
  // already real and already used elsewhere in the app -- nothing new on the service side.
  const deleteEntry = jest.fn(async () => undefined);
  const useJournal = jest.fn(() => ({
    createEntry,
    updateEntry,
    deleteEntry,
    entries: [],
    loading: false,
    error: null,
  }));
  return {
    __esModule: true,
    useJournal,
    __createEntry: createEntry,
    __updateEntry: updateEntry,
    __deleteEntry: deleteEntry,
  };
});

jest.mock('../../../components/capture/VoiceRecorderBar', () => {
  const ReactLib = require('react');
  const { View, Text, TouchableOpacity } = require('react-native');

  let mounts = 0;
  let latest = null;
  let clips = 0;

  /**
   * Idle it is the dock's Voice button; recording it is the bar with Stop. One component,
   * both states, because a Voice tap that only revealed a bar would make FR-006's one tap
   * two. `onClip` is called and **not** awaited -- a rejected promise from the screen's
   * handler is invisible here, exactly as in the real component.
   */
  const Mock = (props) => {
    const [recording, setRecording] = ReactLib.useState(false);
    latest = props;

    ReactLib.useEffect(() => {
      mounts += 1;
    }, []);

    const start = () => {
      setRecording(true);
      props.onRecordingChange?.(true);
    };

    const stop = () => {
      clips += 1;
      setRecording(false);
      props.onRecordingChange?.(false);
      props.onClip?.({
        uri: `file:///cache/clip-${clips}.m4a`,
        duration: 30 + clips,
        waveform: [0.3, 0.6, 0.2],
        capturedAt: `2026-11-08T0${7 + clips}:00:00.000Z`,
      });
    };

    if (!recording) {
      return (
        <TouchableOpacity testID="voice-record-button" style={props.style} onPress={start}>
          <Text>Voice</Text>
        </TouchableOpacity>
      );
    }

    return (
      <View testID="voice-recorder-bar" style={props.style}>
        <TouchableOpacity testID="voice-stop-button" onPress={stop}>
          <Text>Stop</Text>
        </TouchableOpacity>
      </View>
    );
  };

  Mock.displayName = 'VoiceRecorderBarMock';

  return {
    __esModule: true,
    default: Mock,
    MAX_CLIP_MS: 5 * 60 * 1000,
    __props: () => latest,
    __mounts: () => mounts,
    __reset: () => {
      mounts = 0;
      latest = null;
      clips = 0;
    },
  };
});

jest.mock('../../../components/capture/DualShutterCamera', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  let mounts = 0;
  let latest = null;
  let shots = 0;

  /**
   * The real control structure: Close, Photo, Video, Done, no mode switch. Video starts on
   * one tap and stops on the next, so the tap count is counted against what the real
   * component asks for. There is no `onRecordingChange`: it is full screen and owns its own
   * indicator. `onShot` is called, not awaited.
   */
  const Mock = (props) => {
    const [recording, setRecording] = ReactLib.useState(false);
    latest = props;

    ReactLib.useEffect(() => {
      mounts += 1;
    }, []);

    const photo = () => {
      shots += 1;
      props.onShot?.({
        kind: 'photo',
        uri: `file:///cache/photo-${shots}.jpg`,
        width: 4032,
        height: 3024,
        capturedAt: '2026-11-08T08:57:00.000Z',
      });
    };

    const video = () => {
      if (!recording) {
        setRecording(true);
        return;
      }
      setRecording(false);
      shots += 1;
      // A video carries no width/height: `recordAsync` returns only `{ uri }`.
      props.onShot?.({
        kind: 'video',
        uri: `file:///cache/video-${shots}.mov`,
        duration: 12,
        capturedAt: '2026-11-08T09:00:00.000Z',
      });
    };

    return (
      <View testID="dual-shutter-camera" style={props.style}>
        <TouchableOpacity testID="camera-close-button" onPress={props.onClose} />
        <TouchableOpacity testID="camera-photo-button" onPress={photo} />
        <TouchableOpacity testID="camera-video-button" onPress={video} />
        <TouchableOpacity testID="camera-done-button" onPress={props.onDone} />
      </View>
    );
  };

  Mock.displayName = 'DualShutterCameraMock';

  return {
    __esModule: true,
    default: Mock,
    __props: () => latest,
    __mounts: () => mounts,
    __reset: () => {
      mounts = 0;
      latest = null;
      shots = 0;
    },
  };
});

jest.mock('../../../components/capture/SaveAudienceSheet', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  const AUDIENCE_OPTIONS = [
    { value: 'private', label: 'Only me' },
    { value: 'family', label: 'Family' },
    { value: 'friends', label: 'Friends' },
    { value: 'family_friends', label: 'Family & Friends' },
  ];

  /**
   * `{visible, onChoose, onDismiss, preSelected}`; one tap on an option saves.
   *
   * `preSelected` is surfaced as a testID rather than ignored, because which option opens
   * ticked is now a property of the route this screen was opened on: the Journal quick bar's
   * audience picker travels here (fix round 1 after the whole-branch review, Important 2).
   */
  const Mock = ({ visible, onChoose, onDismiss, preSelected }) => {
    if (!visible) return null;
    return (
      <View testID="audience-sheet">
        <View testID={`audience-sheet-preselected-${preSelected ?? 'none'}`} />
        {AUDIENCE_OPTIONS.map(({ value }) => (
          <TouchableOpacity
            key={value}
            testID={`audience-option-${value}`}
            onPress={() => onChoose?.(value)}
          />
        ))}
        {/* 058 T007: a group tap hands over the group's people as they are at this moment.
            The list is the module's own, so a test can change the group afterwards (FR-006). */}
        <TouchableOpacity
          testID="audience-option-group-cousins"
          onPress={() => onChoose?.({ visibility: 'custom', sharedWith: Mock.cousins })}
        />
        {/* 065 T033: Close family is a named audience the server resolves, not a word. */}
        <TouchableOpacity
          testID="audience-option-close-family"
          onPress={() => onChoose?.({ audienceKind: 'immediate_family' })}
        />
        <TouchableOpacity testID="audience-sheet-cancel-button" onPress={onDismiss} />
      </View>
    );
  };

  Mock.displayName = 'SaveAudienceSheetMock';
  /** The Cousins group's people, as the sheet would read them; mutable on purpose. */
  Mock.cousins = ['user-ana', 'user-ben', 'user-cy'];

  return { __esModule: true, default: Mock, SaveAudienceSheet: Mock, AUDIENCE_OPTIONS };
});

/**
 * 067 T032: a stand-in for the real calendar sheet (`CalendarSheetBody.test.js`/
 * `CalendarSheet.test.js` are its own file's tests). What this screen owes it, and what these
 * cases pin, is the contract its own header documents: it is opened with `anyPastDay: true`
 * (FR-008, "any day up to today"), with the memory's own day and time of day; it reports a pick
 * through `onPick`/`onTimeChange` and **never closes itself** on one (its header: "it does not
 * close itself on a pick") -- the screen's own Done is what returns to Edit memory. The mock
 * reproduces exactly that shape rather than inventing a simpler one, so a screen that could not
 * work against the real component cannot pass against this one either.
 */
jest.mock('../../../components/journal/CalendarSheetBody', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  let latest = null;

  const Mock = (props) => {
    latest = props;
    if (!props.visible) return null;
    return (
      <View testID="calendar-sheet-mock">
        <TouchableOpacity
          testID="calendar-sheet-pick-day"
          onPress={() => props.onPick?.({ kind: 'day', date: Mock.nextDay })}
        />
        <TouchableOpacity
          testID="calendar-sheet-pick-time"
          onPress={() => props.onTimeChange?.(Mock.nextTime)}
        />
        <TouchableOpacity testID="calendar-sheet-close" onPress={() => props.onClose?.()} />
        {/*
          067 T033 round-2 review fix: the real component draws `dateFooter` *inside* its own
          Modal -- a caller's control has nowhere else on a real device to be reachable from,
          since this sheet wraps itself in a real native `Modal` unconditionally (see its own
          `dateFooter` prop comment). The mock has to do the same, or a screen under test could
          render its Done control as an unreachable sibling and this suite would never catch it.
        */}
        {props.dateFooter ?? null}
      </View>
    );
  };

  Mock.displayName = 'CalendarSheetBodyMock';
  /** The day and time one tap of the mock's own controls reports upward, chosen once per test. */
  Mock.nextDay = '2026-12-01';
  Mock.nextTime = { hour: 10, minute: 15 };

  return {
    __esModule: true,
    default: Mock,
    CalendarSheetBody: Mock,
    CALENDAR_SHEET_COLOURS: {},
    __props: () => latest,
    __reset: () => {
      latest = null;
      Mock.nextDay = '2026-12-01';
      Mock.nextTime = { hour: 10, minute: 15 };
    },
  };
});

/**
 * 067 T032: a stand-in for the real place picker (`LocationPicker.geography.test.js` and
 * `LocationPicker.placeEditing.test.js` are its own file's tests). The real component's own
 * contract (see its header) is `onSelect(location)` on Done, `onSelect(null)` then `onClose()`
 * on Remove place, and `onClose()` alone otherwise -- the mock calls exactly those two props in
 * exactly those combinations rather than a shape invented for this screen.
 */
jest.mock('../../../components/map/LocationPicker', () => {
  const ReactLib = require('react');
  const { View, TouchableOpacity } = require('react-native');

  let latest = null;

  const Mock = (props) => {
    latest = props;
    if (!props.visible) return null;
    return (
      <View testID="location-picker-mock">
        <TouchableOpacity
          testID="location-picker-select"
          onPress={() => {
            props.onSelect?.(Mock.nextPlace);
            props.onClose?.();
          }}
        />
        <TouchableOpacity
          testID="location-picker-remove"
          onPress={() => {
            props.onSelect?.(null);
            props.onClose?.();
          }}
        />
        <TouchableOpacity testID="location-picker-close" onPress={() => props.onClose?.()} />
      </View>
    );
  };

  Mock.displayName = 'LocationPickerMock';
  /** The place one tap of the mock's Done reports upward, chosen once per test. */
  Mock.nextPlace = { lat: 48.8566, lng: 2.3522, name: 'Eiffel Tower' };

  return {
    __esModule: true,
    default: Mock,
    LocationPicker: Mock,
    __props: () => latest,
    __reset: () => {
      latest = null;
      Mock.nextPlace = { lat: 48.8566, lng: 2.3522, name: 'Eiffel Tower' };
    },
  };
});

// Task 10: the insets come from the hook (device: top 59, bottom 34), and the library's native
// SafeAreaView is replaced by a marker so the test can prove the screen no longer renders it.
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

// 098 T015: this suite is about capture mechanics, not the location permission ask -- stub it so
// a new-session mount here never reaches the real LocationAskState (its own file's tests cover
// it; `CaptureScreen.ask.test.js` covers that this screen calls it).
jest.mock('../../../services/LocationAskState', () => ({
  __esModule: true,
  default: { askOnce: jest.fn(async () => {}) },
}));

import CaptureDraftStore from '../../../services/CaptureDraftStore';
import { JournalService } from '../../../services/JournalService';
import { SyncQueue } from '../../../sync/SyncQueue';
import CaptureLocation from '../../../services/CaptureLocation';
// The real ones, deliberately: these are the functions the tiles, the gallery and the players
// ask for a source with, so an edit's output is judged by them rather than by a copy of their
// rules (fix round 1, Critical 2).
import { thumbnailSource, fullSizeSource, videoSource } from '../../../utils/mediaSource';
import * as captureLocationModule from '../../../services/CaptureLocation';
import * as journalHook from '../../../hooks/useJournal';
import * as voiceBar from '../../../components/capture/VoiceRecorderBar';
import * as dualCamera from '../../../components/capture/DualShutterCamera';
// 067 T032: the real wording functions, so the Date & time row is judged by the same formatting
// the calendar's own time stepper and the app's "1978" / "July 1978" rendering use -- not a copy
// of their rules kept here.
import { formatPeriodDate } from '../../../utils/periodDate';
import { formatTimeOfDay } from '../../../utils/timeOfDay';
import * as calendarSheetModule from '../../../components/journal/CalendarSheetBody';
import * as locationPickerModule from '../../../components/map/LocationPicker';
import CaptureScreen from '../CaptureScreen';

global.IS_REACT_ACT_ENVIRONMENT = true;

// ============================================================
// Helpers
// ============================================================

/** A place with a name, as an edited memory's piece carries one. */
const ARCADE = { lat: 51.5074, lng: -0.1278, name: 'Old arcade, Bridge St', accuracy: 12 };

const createEntry = journalHook.__createEntry;
const updateEntry = journalHook.__updateEntry;
const deleteEntry = journalHook.__deleteEntry;

let trees = [];
let navigation;
let focusSpy;
let warnSpy;
let errorSpy;
/**
 * Every tap the test makes, counted. SC-001 is a budget on taps, so the only honest way to
 * check it is to count them as they are made rather than to re-derive the number by hand.
 */
let taps = 0;

const render = async (params = { mode: 'new' }) => {
  let tree;
  await act(async () => {
    // Awaited: `@expo/vector-icons` loads its font asynchronously and sets state when it
    // resolves, and the mount reads the draft store.
    tree = renderer.create(<CaptureScreen route={{ params }} navigation={navigation} />);
  });
  trees.push(tree);
  return tree;
};

const nodeAt = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];

const has = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID).length > 0;

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

const textAt = (tree, testID) => {
  const node = nodeAt(tree, testID);
  if (!node) return undefined;
  const { children } = node.props;
  return Array.isArray(children) ? children.join('') : String(children);
};

/**
 * The blocks one `updateEntry` call was given, and one block of a given type out of them.
 *
 * Module-scoped rather than local to one describe: both the "editing a saved memory (FR-018)"
 * block and 067 T032's "Date & time, Place and Delete memory" block are edit-mode suites that
 * read what reached `updateEntry`, and sibling `describe` callbacks do not share each other's
 * local closures -- a declaration inside one is a `ReferenceError` waiting in the other the
 * moment a case gets far enough to call it (found by code review, round 2).
 */
const blocksSent = (call = 0) => updateEntry.mock.calls[call][1].contentBlocks;

const blockOfType = (blocks, type) => blocks.find((block) => block.type === type);

/** One tap, counted. */
const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  taps += 1;
  await act(async () => {
    target.props.onPress();
  });
};

/** The keyboard leaving a note, which is one of FR-012's write triggers (research R7). */
const blur = async (tree, testID) => {
  const input = tree.root.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onBlur === 'function',
  )[0];
  expect(input).toBeDefined();
  await act(async () => {
    input.props.onBlur();
  });
};

const type = async (tree, testID, value) => {
  const input = tree.root.findAll(
    (n) => n.props?.testID === testID && typeof n.props?.onChangeText === 'function',
  )[0];
  expect(input).toBeDefined();
  await act(async () => {
    input.props.onChangeText(value);
  });
};

/**
 * Every text field on screen, by testID. De-duplicated, because a React Native composite
 * and the host element it renders both carry the props, so `findAll` sees each twice.
 */
const inputs = (tree) =>
  Array.from(
    new Set(
      tree.root
        .findAll((n) => typeof n.props?.testID === 'string' && n.props?.onChangeText)
        .map((n) => n.props.testID),
    ),
  );

const valueAt = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && n.props?.onChangeText)[0]?.props?.value;

/** Every row on screen, as `kind | time | place`, in order. */
const rows = (tree) =>
  Array.from(
    new Set(
      tree.root
        .findAll(
          (n) => typeof n.props?.testID === 'string' && /^piece-row-\d+$/.test(n.props.testID),
        )
        .map((n) => n.props.testID),
    ),
  )
    .map((testID) => Number(testID.replace('piece-row-', '')))
    .sort((a, b) => a - b)
    .map((index) =>
      [
        textAt(tree, `piece-kind-${index}`),
        textAt(tree, `piece-time-${index}`),
        textAt(tree, `piece-place-${index}`),
      ].join(' | '),
    );

/**
 * Every `AppState` listener the screen registered, and the subscription it was handed back.
 * The phone locking, a call arriving and the app switcher are all this one event, and it is
 * the only one of FR-012's triggers jest can drive at all (the lock screen itself is the
 * owner's device check Q-D1).
 */
let appStateListeners = [];
let appStateSubscriptions = [];

/** The app changes state, the way `AppState` delivers it. */
const appStateGoes = async (next) => {
  const listeners = appStateListeners.filter(({ type: event }) => event === 'change');
  expect(listeners.length).toBeGreaterThan(0);
  await act(async () => {
    listeners.forEach(({ listener }) => listener(next));
  });
};

/** A promise the test resolves or rejects when it chooses. */
const deferred = () => {
  let settle;
  let fail;
  const promise = new Promise((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  return { promise, settle, fail };
};

// ============================================================
// The saved memory an edit opens
// ============================================================

/**
 * One memory, one fixture, shared by the two describes that open it for editing -- T057's
 * (FR-018) and T072's Remove cases (FR-036).
 *
 * At file scope on purpose. These were T057's own locals until T072 needed the same memory, and
 * a second copy of them is the kind of duplication that goes wrong silently: a change to one
 * copy leaves the other describe asserting a shape nothing else in the app produces, and both
 * suites still pass. Nothing moved to get them here -- every describe below resolves them by
 * scope and reads exactly as it did.
 */

/** A local instant, so the expected `HH:mm` is the same in every timezone. */
const momentAt = (hour, minute) => new Date(2026, 10, 8, hour, minute).toISOString();

/**
 * The photograph as an uploaded item really is, every address included.
 *
 * This is exactly what `SyncEngine._applyUploadedMediaToEntry` (`:1326-1336`) leaves on an
 * item once its upload lands: the server's id twice over, the original's url twice over, the
 * two rendition addresses -- and **the device's own copy**, which it never removes. Each one
 * is read by something: `thumbnailSource` reads `localPath, thumbnailUrl, thumbnailUri`,
 * `fullSizeSource` reads `localPath, displayUrl, displayUri`, and the voice pill and the
 * video player read `localPath || serverUrl`. An edit that drops them is fix round 1's
 * Critical 2.
 */
const REMOTE_PHOTO = {
  localId: 'm-photo',
  id: 'media-1',
  mediaId: 'media-1',
  url: 'https://media.example/photo-1.jpg',
  serverUrl: 'https://media.example/photo-1.jpg',
  thumbnailUrl: 'https://media.example/photo-1-thumb.jpg',
  displayUrl: 'https://media.example/photo-1-display.jpg',
  localPath: 'file:///documents/media/photo-1.jpg',
  width: 4032,
  height: 3024,
  capturedAt: momentAt(8, 57),
  location: ARCADE,
};

const REMOTE_CLIP = {
  localId: 'm-clip',
  id: 'media-2',
  mediaId: 'media-2',
  url: 'https://media.example/clip-1.m4a',
  serverUrl: 'https://media.example/clip-1.m4a',
  localPath: 'file:///documents/media/clip-1.m4a',
  capturedAt: momentAt(9, 3),
};

/**
 * The memory's blocks, in the shapes that really reach SQLite: a photos block, a text block
 * carrying its own `capturedAt` (contract C3), an audio block whose duration and waveform
 * sit on the block rather than on the item, and the `location` block the old composer
 * appends -- which is `entry.location` written out again, is not a piece, and which
 * `JournalEntryDetail` reads as the memory's place (`:239`).
 */
const SAVED_BLOCKS = [
  { id: 'b1', type: 'photos', media: [REMOTE_PHOTO], location: ARCADE },
  {
    id: 'b2',
    type: 'text',
    content: 'The arcade still smells the same.',
    capturedAt: momentAt(9, 1),
    location: ARCADE,
  },
  { id: 'b3', type: 'audio', media: [REMOTE_CLIP], duration: 31, waveform: [0.2, 0.5] },
  { id: 'b4', type: 'location', lat: 51.5074, lng: -0.1278, name: 'Old arcade, Bridge St' },
];

const ENTRY_LOCAL_ID = 'entry-7';

const savedEntry = (overrides = {}) => ({
  localId: ENTRY_LOCAL_ID,
  journalId: 'journal-1',
  userId: 'user-1',
  date: '2026-11-08',
  visibility: 'family_friends',
  serverId: 'srv-7',
  shareState: null,
  syncStatus: 'synced',
  contentBlocks: SAVED_BLOCKS.map((block) => ({ ...block })),
  ...overrides,
});

/** Edit, as the Journal opens it: the mode, the memory's local id, and nothing else. */
const openEdit = async (overrides) => {
  JournalService.getEntry.mockImplementation(async (localId) =>
    localId === ENTRY_LOCAL_ID ? savedEntry(overrides) : null,
  );
  return render({ mode: 'edit', entryLocalId: ENTRY_LOCAL_ID });
};

/**
 * The three rows of the saved memory, in its stored order.
 *
 * ⚠ **067 T033 fix (FR-016):** the clip's own place used to read `'Voice clip | 09:03 | No
 * place'` here -- correct before this feature, when nothing hid it. FR-016 ("The phone's Edit
 * memory screen MUST NOT show the per-piece 'No place' line") is specifically about this screen,
 * every one of this constant's callers opens it in edit mode (`openEdit`), and the new case this
 * same file pins a few describes down (`'hides the per-piece "No place" line...'`) asserts the
 * opposite of the old text for the identical fixture and the identical row. Updated to the empty
 * string the hidden line now joins as (`rows`' own `.join(' | ')`, which reads a missing node as
 * nothing rather than the word `'undefined'`), rather than leaving a stale literal that FR-016's
 * own implementation cannot make true.
 */
const SAVED_ROWS = [
  'Photo | 08:57 | Old arcade, Bridge St',
  'Note | 09:01 | Old arcade, Bridge St',
  'Voice clip | 09:03 | ',
];

beforeEach(() => {
  jest.clearAllMocks();
  voiceBar.__reset();
  dualCamera.__reset();
  calendarSheetModule.__reset();
  locationPickerModule.__reset();
  captureLocationModule.__setPlace(null);

  // The stand-in draft store, emptied and its default behaviour re-installed. Both halves
  // matter: `jest.clearAllMocks()` clears the calls but not the implementations, and the
  // drafts the stand-in is holding are state of its own that no mock bookkeeping touches.
  CaptureDraftStore.__reset();
  createEntry.mockImplementation(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
  updateEntry.mockImplementation(async () => ({ localId: 'entry-7' }));
  deleteEntry.mockImplementation(async () => undefined);
  JournalService.getEntry.mockImplementation(async () => null);

  navigation = { goBack: jest.fn(), navigate: jest.fn(), setOptions: jest.fn() };
  taps = 0;

  appStateListeners = [];
  appStateSubscriptions = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((event, listener) => {
    const subscription = { remove: jest.fn() };
    appStateListeners.push({ type: event, listener });
    appStateSubscriptions.push(subscription);
    return subscription;
  });

  // Real focus on a mocked native input does nothing useful, and this is how the test can
  // see *which* input the screen asked for (`spy.mock.instances[i].props.testID`).
  focusSpy = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockImplementation(() => {});

  // A third of this suite drives a failure on purpose, and the screen logs each one, so a
  // plain run would bury the result in its own expected output. The screen's own lines are
  // captured and asserted on where they matter; **everything else still prints**, so React's
  // "not wrapped in act" warnings -- which arrive through `console.error` -- stay visible.
  const printWarn = console.warn;
  const printError = console.error;
  const mine = (args) => typeof args[0] === 'string' && args[0].startsWith('[CaptureScreen]');
  warnSpy = jest.spyOn(console, 'warn').mockImplementation((...args) => {
    if (!mine(args)) printWarn(...args);
  });
  errorSpy = jest.spyOn(console, 'error').mockImplementation((...args) => {
    if (!mine(args)) printError(...args);
  });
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

// ============================================================
// FR-002 -- the dock is always there
// ============================================================

describe('CaptureScreen: Type, Voice and Camera are always visible (FR-002)', () => {
  it('shows all three with nothing captured yet', async () => {
    const tree = await render();

    expect(has(tree, 'capture-dock')).toBe(true);
    expect(pressable(tree, 'capture-type-button')).toBeDefined();
    expect(pressable(tree, 'voice-record-button')).toBeDefined();
    expect(pressable(tree, 'capture-camera-button')).toBeDefined();
  });

  it('keeps all three while a recording is running', async () => {
    const tree = await render();

    await tap(tree, 'voice-record-button');

    // The bar has taken the Voice slot, and Type and Camera are still there and still live.
    expect(has(tree, 'voice-recorder-bar')).toBe(true);
    expect(pressable(tree, 'capture-type-button').props.disabled).toBeFalsy();
    expect(pressable(tree, 'capture-camera-button').props.disabled).toBeFalsy();
  });

  /**
   * 013 T054 (fix round 1). A saved clip's row carries a play control, and playing asks the one
   * shared audio session for `allowsRecording: false` -- the very call `VoiceRecorderBar` uses
   * to *release* the session when a clip is finished. The rows sit in a plain `ScrollView`
   * directly above the dock, so a thumb reaches one easily while the bar is recording, and the
   * recording would end mid-sentence. FR-007 is about recording surviving the lock screen;
   * being stopped by a tap in the app's own UI is worse than that.
   */
  it('deadens a saved clip\'s play control while a recording is running (FR-007)', async () => {
    const tree = await render();

    // One clip recorded and kept, so there is a row with a player on it...
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    expect(pressable(tree, 'piece-player-0-toggle').props.disabled).toBeFalsy();

    // ...and now a second recording is running over it.
    await tap(tree, 'voice-record-button');

    expect(has(tree, 'voice-recorder-bar')).toBe(true);
    expect(pressable(tree, 'piece-player-0-toggle').props.disabled).toBe(true);

    // It comes back the moment the recording is over.
    await tap(tree, 'voice-stop-button');
    expect(pressable(tree, 'piece-player-0-toggle').props.disabled).toBeFalsy();
  });

  it('mounts the voice component once, and never remounts it', async () => {
    const tree = await render();

    expect(voiceBar.__mounts()).toBe(1);

    // A remount is not cosmetic: the recorder, the elapsed time and the audio session all
    // live inside that component, so moving it in the tree would end the recording it is in
    // the middle of. The recording bar is therefore a restyle of the same element, and the
    // camera is an overlay over this screen rather than a replacement for it.
    await tap(tree, 'voice-record-button');
    expect(voiceBar.__mounts()).toBe(1);

    await tap(tree, 'capture-camera-button');
    expect(voiceBar.__mounts()).toBe(1);

    await tap(tree, 'camera-close-button');
    expect(voiceBar.__mounts()).toBe(1);
  });
});

// ============================================================
// Type
// ============================================================

describe('CaptureScreen: Type adds a note, or goes back to the last one', () => {
  it('adds a text piece through the draft store, and focuses it', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');

    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    const [slot, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(slot).toBe('new');
    expect(piece.kind).toBe('text');
    expect(piece.content).toBe('');
    expect(typeof piece.localId).toBe('string');
    expect(piece.localId.length).toBeGreaterThan(0);
    // An instant, never a civil date (FR-004, constitution).
    expect(piece.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    expect(valueAt(tree, 'piece-note-input-0')).toBe('');
    expect(focusSpy.mock.instances.map((i) => i?.props?.testID)).toContain('piece-note-input-0');
  });

  it('focuses the note already at the end instead of stacking a second empty one', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    focusSpy.mockClear();

    await tap(tree, 'capture-type-button');

    // No second note, and the keyboard goes back to the one that is there.
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    expect(rows(tree)).toHaveLength(1);
    expect(focusSpy.mock.instances.map((i) => i?.props?.testID)).toContain('piece-note-input-0');
  });

  it('adds a second note when the last piece is not a note, keeping capture order (FR-005)', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    await tap(tree, 'capture-type-button');

    // note, clip, note -- the note keeps its place rather than being hoisted to the top.
    expect(
      CaptureDraftStore.addPiece.mock.calls.map(([, piece]) => piece.kind),
    ).toEqual(['text', 'audio', 'text']);
    expect(rows(tree)).toHaveLength(3);
    expect(textAt(tree, 'piece-kind-0')).toMatch(/note/i);
    expect(textAt(tree, 'piece-kind-1')).toMatch(/voice/i);
    expect(textAt(tree, 'piece-kind-2')).toMatch(/note/i);
  });

  it('leaves one note, not two, when Type is double-tapped', async () => {
    const tree = await render();
    const button = pressable(tree, 'capture-type-button');

    // Both presses land before the first `addPiece` has resolved, so neither can see the
    // note the other is adding. Not counted through `tap()`: this is one intent, mis-hit.
    await act(async () => {
      button.props.onPress();
      button.props.onPress();
    });

    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    expect(rows(tree)).toHaveLength(1);
  });

  it('keeps every keystroke in the draft store (FR-012)', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');

    const localId = CaptureDraftStore.addPiece.mock.calls[0][1].localId;
    expect(CaptureDraftStore.updateText).toHaveBeenLastCalledWith('new', localId, 'On the 34 bus');
    expect(valueAt(tree, 'piece-note-input-0')).toBe('On the 34 bus');
  });
});

// ============================================================
// FR-003 -- switching loses nothing
// ============================================================

describe('CaptureScreen: switching between typing, voice and camera loses nothing (FR-003)', () => {
  it('leaves text typed before Voice exactly as typed', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus, almost at Market Sq');

    await tap(tree, 'voice-record-button');

    // The defect this feature removes: today's composer discards typed text when the
    // microphone opens. Recording has started and the note is untouched.
    expect(has(tree, 'voice-recorder-bar')).toBe(true);
    expect(valueAt(tree, 'piece-note-input-0')).toBe('On the 34 bus, almost at Market Sq');

    await tap(tree, 'voice-stop-button');

    expect(valueAt(tree, 'piece-note-input-0')).toBe('On the 34 bus, almost at Market Sq');
    expect(rows(tree)[0]).toMatch(/note/i);
  });

  it('leaves text typed before the camera exactly as typed, and the pieces in order', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Street band by the fountain');

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');

    expect(valueAt(tree, 'piece-note-input-0')).toBe('Street band by the fountain');
    expect(rows(tree)).toHaveLength(2);
    expect(textAt(tree, 'piece-kind-1')).toMatch(/photo/i);
    // Back on the capture screen: the camera is an overlay, not a replacement.
    expect(has(tree, 'dual-shutter-camera')).toBe(false);
    expect(has(tree, 'capture-dock')).toBe(true);
  });

  /**
   * Important 5 of the whole-branch review. `PieceList` is told about a running recording so a
   * playback tap cannot steal the one audio session; opening the camera and tapping **Video**
   * does the same thing one level out, because `recordAsync` asks for the microphone. The clip
   * is finalised with the part already recorded (US2-2), so nothing is lost -- but it is a
   * silent truncation caused by a tap in our own interface.
   *
   * The screen's job is to tell the camera. What "told" means on screen -- the dim shutter, the
   * refusal to record if it is reached anyway, and the line saying why -- is
   * `DualShutterCamera.test.js`'s.
   */
  it('tells the camera a voice clip is recording, so Video cannot cut it short (FR-007)', async () => {
    const tree = await render();

    // A clip already kept, so the row-level guard can be seen too: both are live at once, not
    // one instead of the other.
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    await tap(tree, 'voice-record-button');

    await tap(tree, 'capture-camera-button');

    expect(has(tree, 'dual-shutter-camera')).toBe(true);
    expect(dualCamera.__props().voiceRecording).toBe(true);
    expect(pressable(tree, 'piece-player-0-toggle').props.disabled).toBe(true);
  });

  it('gives Video back once the clip is finished, with the camera still open', async () => {
    const tree = await render();

    await tap(tree, 'voice-record-button');
    await tap(tree, 'capture-camera-button');
    expect(dualCamera.__props().voiceRecording).toBe(true);

    await tap(tree, 'voice-stop-button');

    expect(dualCamera.__props().voiceRecording).toBe(false);
  });

  it('says nothing about a recording when there is none', async () => {
    const tree = await render();

    await tap(tree, 'capture-camera-button');

    expect(dualCamera.__props().voiceRecording).toBe(false);
  });
});

// ============================================================
// FR-004 -- every piece goes through the store, stamped with its place
// ============================================================

describe('CaptureScreen: every capture becomes a piece through the store (FR-004)', () => {
  it('adds a clip through addPiece, stamped by CaptureLocation.withLocation', async () => {
    captureLocationModule.__setPlace(ARCADE);
    const tree = await render();

    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(CaptureLocation.withLocation).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);

    const [slot, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(slot).toBe('new');
    expect(piece.kind).toBe('audio');
    // The stamp reached the store, which can only be true if it happened first.
    expect(piece.location).toEqual(ARCADE);
    expect(piece.capturedAt).toBe('2026-11-08T08:00:00.000Z'); // the start instant, in seconds
    expect(piece.duration).toBe(31);
    expect(piece.waveform).toEqual([0.3, 0.6, 0.2]);
    expect(piece.uri).toBe('file:///cache/clip-1.m4a');
  });

  it('adds a photo and a video through addPiece, each stamped', async () => {
    captureLocationModule.__setPlace(ARCADE);
    const tree = await render();

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-video-button');
    await tap(tree, 'camera-video-button');

    expect(CaptureLocation.withLocation).toHaveBeenCalledTimes(2);
    const added = CaptureDraftStore.addPiece.mock.calls.map(([, piece]) => piece);

    expect(added.map((piece) => piece.kind)).toEqual(['photo', 'video']);
    expect(added[0]).toMatchObject({
      uri: 'file:///cache/photo-1.jpg',
      width: 4032,
      height: 3024,
      capturedAt: '2026-11-08T08:57:00.000Z',
      location: ARCADE,
    });
    expect(added[1]).toMatchObject({
      uri: 'file:///cache/video-2.mov',
      duration: 12,
      capturedAt: '2026-11-08T09:00:00.000Z',
      location: ARCADE,
    });
    // `recordAsync` returns only `{uri}`, so a video piece carries no dimensions at all.
    expect(added[1].width).toBeUndefined();
    expect(added[1].height).toBeUndefined();
  });

  it('keeps the piece the store returns, so the memory never points at a cache file', async () => {
    const tree = await render();

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    // `addPiece`'s `adoptMedia` copies the file somewhere durable *before* the piece is
    // recorded, and hands back the piece pointing at the copy. A screen that kept the raw
    // cache uri it handed in would store a piece that exists and points at nothing once the
    // system purges the cache.
    const localId = CaptureDraftStore.addPiece.mock.calls[0][1].localId;
    const blocks = createEntry.mock.calls[0][0].contentBlocks;
    expect(blocks[0].media[0].localPath).toBe(
      `file:///documents/capture-drafts/new/${localId}`,
    );
    expect(JSON.stringify(blocks)).not.toContain('file:///cache/');
  });

  it('keeps a piece with no place, with no location at all (edge case: no fix)', async () => {
    captureLocationModule.__setPlace(null);
    const tree = await render();

    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    const [, piece] = CaptureDraftStore.addPiece.mock.calls[0];
    expect(piece.location).toBeUndefined();
    expect(rows(tree)).toHaveLength(1);
  });
});

// ============================================================
// FR-004/FR-005 -- the rows
// ============================================================

describe('CaptureScreen: rows read kind, local time and place (FR-004, FR-005)', () => {
  it('shows each kind, a zero-padded local HH:mm, and the place name', async () => {
    const tree = await render();

    // Built from local time, so the expected string holds in any zone the suite runs in.
    const morning = new Date(2026, 10, 8, 8, 41).toISOString();
    const evening = new Date(2026, 10, 8, 21, 7).toISOString();

    await act(async () => {
      voiceBar.__props().onClip({
        uri: 'file:///cache/clip-a.m4a',
        duration: 48,
        waveform: [],
        capturedAt: morning,
      });
    });
    captureLocationModule.__setPlace(ARCADE);
    await act(async () => {
      voiceBar.__props().onClip({
        uri: 'file:///cache/clip-b.m4a',
        duration: 31,
        waveform: [],
        capturedAt: evening,
      });
    });

    expect(textAt(tree, 'piece-time-0')).toBe('08:41');
    expect(textAt(tree, 'piece-time-1')).toBe('21:07');
    expect(textAt(tree, 'piece-place-0')).toBe('No place');
    expect(textAt(tree, 'piece-place-1')).toBe('Old arcade, Bridge St');
    expect(textAt(tree, 'piece-kind-0')).toMatch(/voice/i);
  });

  it('reads the instant, not a slice of the string: two spellings of one moment agree', async () => {
    const tree = await render();

    // The same instant, written two ways. A row built by slicing characters out of the
    // string would show 23:41 for the first and 18:11 for the second.
    await act(async () => {
      voiceBar.__props().onClip({
        uri: 'file:///cache/clip-a.m4a',
        duration: 1,
        waveform: [],
        capturedAt: '2026-11-08T23:41:00.000+05:30',
      });
    });
    await act(async () => {
      voiceBar.__props().onClip({
        uri: 'file:///cache/clip-b.m4a',
        duration: 1,
        waveform: [],
        capturedAt: '2026-11-08T18:11:00.000Z',
      });
    });

    expect(textAt(tree, 'piece-time-0')).toBe(textAt(tree, 'piece-time-1'));
  });

  it('says a place was recorded when there is a coordinate but no name yet', async () => {
    // Capture stamps `{lat, lng, accuracy}`; a name only arrives with a place that has one
    // (an edited memory's block). "No place" would be untrue here -- the place *was* kept.
    captureLocationModule.__setPlace({ lat: 51.5074, lng: -0.1278, accuracy: 9 });
    const tree = await render();

    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(textAt(tree, 'piece-place-0')).toBe('Place recorded');
    expect(textAt(tree, 'piece-place-0')).not.toBe('No place');
  });

  it('shows --:-- rather than a wrong time when a piece carries no usable instant', async () => {
    // A draft written by an older build, or by some other producer, can reach this list with
    // no `capturedAt` at all or with something a `Date` cannot read. Both are shown as "no
    // time known" rather than as the epoch, which would read as 1 January 1970 at 00:00 --
    // a time the row would present as fact.
    CaptureDraftStore.load.mockImplementation(async () => ({
      id: 'new',
      entryLocalId: null,
      createdAt: '2026-11-08T08:00:00.000Z',
      updatedAt: '2026-11-08T08:00:00.000Z',
      pieces: [
        { localId: 'p1', kind: 'photo', uri: 'file:///documents/capture-drafts/new/p1.jpg' },
        {
          localId: 'p2',
          kind: 'photo',
          uri: 'file:///documents/capture-drafts/new/p2.jpg',
          capturedAt: 'the afternoon',
        },
      ],
    }));

    const tree = await render();

    expect(textAt(tree, 'piece-time-0')).toBe('--:--');
    expect(textAt(tree, 'piece-time-1')).toBe('--:--');
  });

  it('lists pieces in capture order, with no kind grouping (FR-005)', async () => {
    const tree = await render();

    // Sam's walk: note, clip, photo, photo, video, clip.
    await tap(tree, 'capture-type-button');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-video-button');
    await tap(tree, 'camera-video-button');
    await tap(tree, 'camera-done-button');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(
      rows(tree).map((row) => row.split(' | ')[0].toLowerCase()),
    ).toEqual(['note', 'voice clip', 'photo', 'photo', 'video', 'voice clip']);
  });
});

// ============================================================
// FR-012 -- the status line
// ============================================================

describe('CaptureScreen: the status line says the draft is kept (FR-012)', () => {
  it('reads "Draft kept · n pieces", counting up with every piece', async () => {
    const tree = await render();

    // Nothing captured is no draft: the lifecycle in data-model.md starts at the first
    // piece, so there is nothing to reassure anyone about yet.
    expect(has(tree, 'capture-status-line')).toBe(false);

    await tap(tree, 'capture-type-button');
    expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 1 piece');

    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 2 pieces');

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');
    expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 3 pieces');
  });
});

// ============================================================
// The header (UI contract)
// ============================================================

describe('CaptureScreen: the header (UI contract)', () => {
  it('is Close, "New memory" and Save', async () => {
    const tree = await render();

    expect(textAt(tree, 'capture-title')).toBe('New memory');
    expect(pressable(tree, 'capture-close-button')).toBeDefined();
    expect(pressable(tree, 'capture-save-button')).toBeDefined();
  });

  it('disables Save with zero pieces, and enables it with one', async () => {
    const tree = await render();

    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(true);
    expect(nodeAt(tree, 'capture-save-button').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    // And it really does nothing: the sheet is a save, and there is nothing to save.
    await tap(tree, 'capture-save-button');
    expect(has(tree, 'audience-sheet')).toBe(false);

    await tap(tree, 'capture-type-button');
    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(false);
  });

  it('never discards on Close -- it only leaves', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-close-button');

    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('offers Discard behind the overflow, and asks before throwing anything away (FR-015)', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-overflow-button');
    await tap(tree, 'capture-discard-button');

    // Asked, not done.
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();

    const [, , buttons] = Alert.alert.mock.calls[0];
    const confirm = buttons.find((button) => button.style === 'destructive');
    expect(confirm).toBeDefined();
    await act(async () => {
      confirm.onPress();
    });

    expect(CaptureDraftStore.discard).toHaveBeenCalledWith('new');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

// ============================================================
// FR-010 / FR-016 -- saving
// ============================================================

describe('CaptureScreen: Save asks only who can see it (FR-010)', () => {
  /**
   * Fix round 1 after the whole-branch review, Important 2 -- the audience the person chose
   * somewhere else is not silently replaced by a wider one.
   *
   * The Journal's quick bar has its own "Who can see this?" picker. Somebody who opened it,
   * picked **Only me**, and tapped Send used to arrive here at a sheet pre-selecting **Family**:
   * their choice discarded, and the replacement wider than what they asked for, which is the
   * unsafe direction of this project's "sharing fails closed" rule. The bar now sends the
   * audience as a route parameter and this screen hands it to the sheet.
   *
   * Still a pre-selection and nothing more: no audience is sent without a tap, which the
   * dismissal cases further down this file keep pinned.
   */
  it('pre-selects the audience the route carried, not Family (the quick bar picker)', async () => {
    const tree = await render({ mode: 'new', audience: 'private' });

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-save-button');

    expect(has(tree, 'audience-sheet')).toBe(true);
    expect(has(tree, 'audience-sheet-preselected-private')).toBe(true);
    expect(has(tree, 'audience-sheet-preselected-family')).toBe(false);
  });

  it('carries each of the four, so one value is not special-cased', async () => {
    for (const audience of ['private', 'family', 'friends', 'family_friends']) {
      const tree = await render({ mode: 'new', audience });
      await tap(tree, 'capture-type-button');
      await type(tree, 'piece-note-input-0', 'note');
      await tap(tree, 'capture-save-button');

      expect({ audience, ticked: has(tree, `audience-sheet-preselected-${audience}`) }).toEqual({
        audience,
        ticked: true,
      });
    }
  });

  it('leaves the sheet to its own default when the route carried no audience (the + over every tab)', async () => {
    const tree = await render({ mode: 'new' });

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-save-button');

    // Nothing is passed, rather than 'family' passed from here: FR-010's pre-selection is the
    // sheet's own rule, and saying it twice is how the two drift apart.
    expect(has(tree, 'audience-sheet-preselected-none')).toBe(true);
  });

  it('a carried audience still saves nothing until an option is tapped (FR-011)', async () => {
    const tree = await render({ mode: 'new', audience: 'private' });

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-sheet-cancel-button');

    expect(createEntry).not.toHaveBeenCalled();
  });

  it('opens the sheet, and Family saves with the Family audience and no title', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');

    // No field anywhere but the note itself: no title is asked for, before or after Save.
    expect(inputs(tree)).toEqual(['piece-note-input-0']);

    await tap(tree, 'capture-save-button');
    expect(has(tree, 'audience-sheet')).toBe(true);
    expect(createEntry).not.toHaveBeenCalled();
    expect(inputs(tree)).toEqual(['piece-note-input-0']);

    await tap(tree, 'audience-option-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    const entryData = createEntry.mock.calls[0][0];
    expect(entryData.visibility).toBe('family');
    expect(entryData.title).toBeUndefined();
    expect(entryData.contentBlocks).toEqual([
      {
        type: 'text',
        content: 'On the 34 bus',
        location: undefined,
        capturedAt: CaptureDraftStore.addPiece.mock.calls[0][1].capturedAt,
        // 046 FR-012: the local day the note was written, stamped at capture.
        writtenOn: CaptureDraftStore.addPiece.mock.calls[0][1].writtenOn,
      },
    ]);
  });

  it('sends exactly the blocks buildContentBlocks makes of the pieces, in capture order', async () => {
    captureLocationModule.__setPlace(ARCADE);
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    const { contentBlocks } = createEntry.mock.calls[0][0];
    // The note keeps its place (never hoisted), the two photos become one block, the clip
    // follows -- and every media item carries its own capture time.
    expect(contentBlocks.map((block) => block.type)).toEqual(['text', 'photos', 'audio']);
    expect(contentBlocks[1].media).toHaveLength(2);
    expect(contentBlocks[1].media.every((item) => item.capturedAt)).toBe(true);
    expect(contentBlocks[2].capturedAt).toBeUndefined(); // a block with media carries none
  });

  it('passes the four audience values through untouched', async () => {
    for (const value of ['private', 'family', 'friends', 'family_friends']) {
      createEntry.mockClear();
      const tree = await render();
      await tap(tree, 'capture-type-button');
      await tap(tree, 'capture-save-button');
      await tap(tree, `audience-option-${value}`);
      expect(createEntry.mock.calls[0][0].visibility).toBe(value);
    }
  });

  // 058 T008 (FR-002, US1 acceptance 2): one tap on a group saves the memory for exactly that
  // group's people and nobody else.
  it('saves for exactly the people of the chosen group when a group is tapped', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-group-cousins');

    expect(createEntry).toHaveBeenCalledTimes(1);
    const entryData = createEntry.mock.calls[0][0];
    expect(entryData.visibility).toBe('custom');
    expect(entryData.sharedWith).toEqual(['user-ana', 'user-ben', 'user-cy']);
  });

  // 065 T033: Close family reaches createEntry as the kind alone -- no word, no list.
  it('saves a Close family choice as the audience kind and nothing else', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-close-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    const entryData = createEntry.mock.calls[0][0];
    expect(entryData.audienceKind).toBe('immediate_family');
    expect(entryData).not.toHaveProperty('visibility');
    expect(entryData).not.toHaveProperty('sharedWith');
  });

  // 058 T008 (FR-006, US1 acceptance 3): the people are fixed when the memory is saved. A list
  // the sheet hands over is copied, so a later change to the group cannot reach it.
  it('fixes the chosen people at the moment of saving', async () => {
    const SaveAudienceSheet = jest.requireMock(
      '../../../components/capture/SaveAudienceSheet',
    ).default;
    const original = SaveAudienceSheet.cousins;
    try {
      SaveAudienceSheet.cousins = ['user-ana', 'user-ben', 'user-cy'];
      const tree = await render();
      await tap(tree, 'capture-type-button');
      await tap(tree, 'capture-save-button');
      await tap(tree, 'audience-option-group-cousins');

      SaveAudienceSheet.cousins.push('user-dee');

      expect(createEntry.mock.calls[0][0].sharedWith).toEqual(['user-ana', 'user-ben', 'user-cy']);
    } finally {
      SaveAudienceSheet.cousins = original;
    }
  });

  it('will not start a save while a recording is still running', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await tap(tree, 'voice-record-button');

    // The clip does not exist until Stop, and a save that completed first would clear the
    // draft -- row and media folder together -- out from under the clip still being
    // recorded. SC-002 is zero pieces lost, so the screen says what to do instead of
    // racing. It costs no tap in the Sam scenario: she taps Stop before Save anyway.
    await tap(tree, 'capture-save-button');

    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(createEntry).not.toHaveBeenCalled();
    expect(textAt(tree, 'capture-capture-error')).toMatch(/still recording|stop/i);

    await tap(tree, 'voice-stop-button');
    await tap(tree, 'capture-save-button');
    expect(has(tree, 'audience-sheet')).toBe(true);
  });

  it('will not start a save while a capture is still on its way into the draft', async () => {
    const tree = await render();

    // One note, so Save is live at all.
    await tap(tree, 'capture-type-button');

    // A cold GPS: `CaptureLocation.withLocation` waits up to its four-second fix timeout
    // before the piece is even offered to the store, so there is a window of seconds between
    // the shutter and the photo existing as a piece.
    const fix = deferred();
    CaptureLocation.withLocation.mockImplementationOnce(async (capture) => {
      await fix.promise;
      return capture;
    });

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');

    // The photo has been taken and is in `pieces` nowhere.
    expect(rows(tree)).toHaveLength(1);

    // Photo -> Done -> Save -> Family is three taps, comfortably inside that window. A save
    // that went ahead here would build its blocks from a `pieces` without the photo, save the
    // memory without it, clear the draft the photo was about to be written into, and close
    // the screen -- and nothing would say a piece had been dropped. SC-002 is zero pieces
    // lost, so Save waits and says so, the same shape as the recording guard above.
    await tap(tree, 'capture-save-button');

    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(createEntry).not.toHaveBeenCalled();
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(textAt(tree, 'capture-capture-error')).toMatch(/moment|still keeping/i);

    // And it costs no tap in the Sam walk: the moment the stamp lands the photo is a piece,
    // Save works as it always does, and the memory carries the photo.
    await act(async () => {
      fix.settle(null);
    });
    expect(rows(tree)).toHaveLength(2);

    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(createEntry.mock.calls[0][0].contentBlocks.map((block) => block.type)).toEqual([
      'photos',
    ]);
  });

  it('saves nothing when the sheet is dismissed (FR-011, sharing fails closed)', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-sheet-cancel-button');

    expect(createEntry).not.toHaveBeenCalled();
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(has(tree, 'audience-sheet')).toBe(false);
    // Still there, with everything on it.
    expect(rows(tree)).toHaveLength(1);
  });
});

describe('CaptureScreen: the draft is let go only after the memory is saved (FR-016, M4)', () => {
  it('does not clear the draft until createEntry has resolved', async () => {
    const save = deferred();
    createEntry.mockImplementation(() => save.promise);

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    // The save is in flight. FR-016 is an *ordering*: the unsaved memory is the only copy
    // there is until the phone has written the real one, so clearing it here -- or in
    // parallel with the write -- is the one move that can lose a memory outright.
    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();

    await act(async () => {
      save.settle({ localId: 'entry-1', date: '2026-11-08' });
    });

    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledWith('new');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('leaves the draft alone when the save fails, and says the memory is still here', async () => {
    const save = deferred();
    createEntry.mockImplementation(() => save.promise);

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    await act(async () => {
      save.fail(new Error('disk full'));
    });

    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
    // The screen stays, with everything on it, and says so (FR-017).
    expect(valueAt(tree, 'piece-note-input-0')).toBe('On the 34 bus');
    expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);
    expect(textAt(tree, 'capture-save-error')).not.toMatch(/lost|gone/i);
    // And a developer can see what actually went wrong, not only the person holding it.
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('[CaptureScreen]'),
      expect.any(Error),
    );
  });

  it('does not claim the save failed when only letting the draft go failed', async () => {
    // `clearAfterSave` runs after the memory is on the phone, and it can still fail on its
    // own account -- opening the database, the `DELETE`. Reporting that as "Couldn't save"
    // would be false, and it would hand Save back for a memory that is already saved: the
    // next tap writes a second copy of it.
    CaptureDraftStore.clearAfterSave.mockRejectedValueOnce(new Error('database is locked'));

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    // Nothing on screen says the save failed, because it did not.
    expect(has(tree, 'capture-save-error')).toBe(false);
    // Save is not re-armed: a second tap would be a second memory.
    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(true);
    await tap(tree, 'capture-save-button');
    expect(createEntry).toHaveBeenCalledTimes(1);
    // They are told the memory is saved, rather than left looking at a Save that no longer
    // responds and nothing said -- which is indistinguishable from a save that did nothing.
    expect(textAt(tree, 'capture-saved-notice')).toMatch(/saved/i);
    expect(textAt(tree, 'capture-saved-notice')).toMatch(/no.{0,6} need to save again/i);
    // The person still leaves, because their memory really was saved.
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    // And a developer can see what was left behind.
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('[CaptureScreen]'),
      expect.any(Error),
    );
  });

  it('does not claim the save failed when only closing the screen failed', async () => {
    navigation.goBack.mockImplementation(() => {
      throw new Error('no route to go back to');
    });

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
    expect(has(tree, 'capture-save-error')).toBe(false);
    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(true);
    await tap(tree, 'capture-save-button');
    expect(createEntry).toHaveBeenCalledTimes(1);
    // This is the one path that leaves the person on this screen with Save correctly down
    // for good, so it is the one that most needs to say what happened.
    expect(textAt(tree, 'capture-saved-notice')).toMatch(/saved/i);
  });

  it('says nothing about saving at all until a save has actually happened', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');

    expect(has(tree, 'capture-saved-notice')).toBe(false);
    expect(has(tree, 'capture-save-error')).toBe(false);

    // And the ordinary save, where everything works, leaves without a banner at all.
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(has(tree, 'capture-saved-notice')).toBe(false);
    expect(has(tree, 'capture-save-error')).toBe(false);
  });

  it('refuses the save rather than dropping a piece it cannot build, draft intact', async () => {
    // `buildContentBlocks` throws on a kind it does not recognise rather than dropping the
    // piece, because a silent drop is the one failure shape that makes a loss invisible.
    // The first caller has to let that refusal stand: catching it and saving anyway would
    // turn the throw into a drop with extra steps.
    CaptureDraftStore.load.mockImplementation(async () => ({
      id: 'new',
      entryLocalId: null,
      createdAt: '2026-11-08T08:00:00.000Z',
      updatedAt: '2026-11-08T08:00:00.000Z',
      pieces: [
        {
          localId: 'p1',
          kind: 'image', // not one of the four; a producer elsewhere called a photo this
          uri: 'file:///documents/capture-drafts/new/p1.jpg',
          capturedAt: '2026-11-08T08:41:00.000Z',
        },
      ],
    }));

    const tree = await render();
    expect(rows(tree)).toHaveLength(1);

    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(createEntry).not.toHaveBeenCalled();
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);
    expect(rows(tree)).toHaveLength(1);
  });
});

// ============================================================
// A capture that could not be kept
// ============================================================

describe('CaptureScreen: a capture that could not be kept is reported, earlier pieces intact', () => {
  it('reports a clip the store could not keep (storage full), and keeps what came before', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'On the 34 bus');

    CaptureDraftStore.addPiece.mockRejectedValueOnce(new Error('ENOSPC: no space left'));

    // `onClip` is called, not awaited, so a rejected promise from the screen's handler never
    // reaches the recorder: this is the screen's own to catch, and it must not take the
    // screen down with it.
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(textAt(tree, 'capture-capture-error')).toMatch(/voice clip/i);
    expect(textAt(tree, 'capture-capture-error')).toMatch(/not been added|wasn|couldn/i);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('[CaptureScreen]'),
      expect.any(Error),
    );

    // Everything captured before is exactly where it was, and the screen still works.
    expect(valueAt(tree, 'piece-note-input-0')).toBe('On the 34 bus');
    expect(rows(tree)).toHaveLength(1);

    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    expect(rows(tree)).toHaveLength(2);
    expect(has(tree, 'capture-capture-error')).toBe(false);
  });

  it('reports a photo the store could not keep, and leaves the earlier photo alone', async () => {
    const tree = await render();

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');

    CaptureDraftStore.addPiece.mockRejectedValueOnce(new Error('ENOSPC: no space left'));
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');

    expect(rows(tree)).toHaveLength(1);
    expect(textAt(tree, 'capture-capture-error')).toMatch(/photo/i);
  });

  it('says so when typing reached no draft, rather than swallowing it', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');

    // `updateText` throws on a cold cache by design, and this screen's mount `load` is what
    // makes that impossible -- but the branch is *said* rather than swallowed, because
    // swallowing it is precisely how typing that is not being kept would stay invisible.
    CaptureDraftStore.updateText.mockImplementationOnce(() => {
      throw new Error('no draft in hand for slot new');
    });

    await type(tree, 'piece-note-input-0', 'On the 34 bus');

    expect(textAt(tree, 'capture-capture-error')).toMatch(/isn.t being kept/i);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('[CaptureScreen]'),
      expect.any(Error),
    );
    // What was typed is still on screen -- it is the draft it has not reached, not the field.
    expect(valueAt(tree, 'piece-note-input-0')).toBe('On the 34 bus');
  });

  it('does not let a successful capture wipe "your typing is not being kept"', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');

    CaptureDraftStore.updateText.mockImplementationOnce(() => {
      throw new Error('no draft in hand for slot new');
    });
    await type(tree, 'piece-note-input-0', 'On the 34 bus');
    expect(textAt(tree, 'capture-capture-error')).toMatch(/isn.t being kept/i);

    // Of the three things this one line carries, typing that reached no draft is the
    // serious one: it is the only one that means something a person wrote is not being
    // kept. A clip recorded afterwards says nothing about the note, so it must not clear it.
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(rows(tree)).toHaveLength(2);
    expect(textAt(tree, 'capture-capture-error')).toMatch(/isn.t being kept/i);
  });

  it('reports a capture the component itself lost, by kind', async () => {
    const tree = await render();

    // Every `onCaptureFailed` reason means no piece was added, so the screen treats them
    // alike; `reason` is for the message, not for a decision.
    await act(async () => {
      voiceBar.__props().onCaptureFailed({
        reason: 'no-file',
        error: null,
        capturedAt: '2026-11-08T08:52:00.000Z',
        duration: 12,
      });
    });

    expect(textAt(tree, 'capture-capture-error')).toMatch(/voice clip/i);
    expect(CaptureDraftStore.addPiece).not.toHaveBeenCalled();
    expect(rows(tree)).toHaveLength(0);

    await tap(tree, 'capture-camera-button');
    await act(async () => {
      dualCamera.__props().onCaptureFailed({
        kind: 'video',
        reason: 'capture-failed',
        error: new Error('no'),
        capturedAt: '2026-11-08T09:00:00.000Z',
        duration: 3,
      });
    });
    await tap(tree, 'camera-done-button');

    expect(textAt(tree, 'capture-capture-error')).toMatch(/video/i);
    expect(rows(tree)).toHaveLength(0);
  });
});

// ============================================================
// A refused permission
// ============================================================

describe('CaptureScreen: a place the browser could not give is said in plain words (076 T030)', () => {
  it('shows the message, and the other buttons keep working', async () => {
    const { Platform } = require('react-native');
    const original = Platform.OS;
    Platform.OS = 'web';
    try {
      const tree = await render();
      expect(CaptureLocation.onLocationProblem).toHaveBeenCalled();
      await act(async () => {
        CaptureLocation.__problemListener('Your browser cannot find where you are here.');
      });
      expect(textAt(tree, 'capture-permission-notice')).toBe('Your browser cannot find where you are here.');
      expect(pressable(tree, 'capture-type-button').props.disabled).toBeFalsy();
    } finally {
      Platform.OS = original;
    }
  });
});

describe('CaptureScreen: the phone browser sends its own microphone message (076 T029)', () => {
  it('shows that message, without an Open Settings button, and Type keeps working', async () => {
    const { Platform } = require('react-native');
    const original = Platform.OS;
    Platform.OS = 'web';
    try {
      const tree = await render();
      await act(async () => {
        voiceBar.__props().onPermissionDenied('The microphone is blocked for this page.');
      });
      expect(textAt(tree, 'capture-permission-notice')).toBe('The microphone is blocked for this page.');
      expect(tree.root.findAll((n) => n.props?.testID === 'capture-open-settings-button')).toHaveLength(0);
      expect(pressable(tree, 'capture-type-button').props.disabled).toBeFalsy();
    } finally {
      Platform.OS = original;
    }
  });
});

describe('CaptureScreen: a refused permission leaves the other buttons working', () => {
  it('says the microphone was refused, and Type and Camera keep working', async () => {
    const tree = await render();

    // `VoiceRecorderBar` delegates the refusal upward (the inline message and Open Settings
    // belong to the screen). `DualShutterCamera` is full screen and handles its own camera
    // refusal inside the overlay, so there is no camera callback to answer here.
    await act(async () => {
      voiceBar.__props().onPermissionDenied();
    });

    expect(textAt(tree, 'capture-permission-notice')).toMatch(/microphone/i);
    await tap(tree, 'capture-open-settings-button');
    expect(Linking.openSettings).toHaveBeenCalledTimes(1);

    expect(pressable(tree, 'capture-type-button').props.disabled).toBeFalsy();
    expect(pressable(tree, 'capture-camera-button').props.disabled).toBeFalsy();
    expect(pressable(tree, 'voice-record-button').props.disabled).toBeFalsy();

    await tap(tree, 'capture-type-button');
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');
    expect(rows(tree)).toHaveLength(2);
  });

  it('leaves the dock live after the camera overlay closes', async () => {
    const tree = await render();

    // The camera's own refusal is shown inside the overlay, which covers the dock while it
    // is up; what the screen owes is that closing it returns a working dock.
    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-close-button');

    expect(has(tree, 'dual-shutter-camera')).toBe(false);
    await tap(tree, 'capture-type-button');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    expect(rows(tree)).toHaveLength(2);
  });
});

// ============================================================
// SC-001 -- the tap count
// ============================================================

describe('CaptureScreen: the Sam scenario costs the taps SC-001 budgets', () => {
  /**
   * SC-001 is a countable requirement, so it is counted: `tap()` increments `taps` on every
   * press this suite makes, and this test asserts the total.
   *
   * The budget is **14 taps** -- "+ once; Voice and stop for each clip (4); Camera, Photo
   * twice, Video start and stop, Done (6); Type (1); Save and the audience (2)". The "+" is
   * `CaptureFab`, which is not on this screen (it is covered in
   * `src/navigation/__tests__/AppNavigator.capture.test.js`), so **13** of the 14 fall here.
   *
   * Every tap below is one tap on a real control: `voice-record-button` and
   * `voice-stop-button` are `VoiceRecorderBar`'s own two testIDs, and
   * `camera-photo-button`, `camera-video-button` and `camera-done-button` are
   * `DualShutterCamera`'s -- each a single `onPress`, with no `onPressIn`, `onPressOut` or
   * `onLongPress` anywhere (their own suites assert that).
   *
   * What this test can actually fail on, which is the point of it: a screen that asked for a
   * title, wanted a confirmation after choosing an audience, needed a mode switch between
   * typing and recording, made Voice a two-step (reveal the bar, then record), or sent the
   * person somewhere else and back for the camera. Any of those costs a tap, and the number
   * below goes up.
   */
  it('takes 13 taps on this screen -- 14 with the + that opened it -- for six pieces', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button'); // 1  Type
    await tap(tree, 'voice-record-button'); // 2  Voice
    await tap(tree, 'voice-stop-button'); //   3  stop
    await tap(tree, 'capture-camera-button'); // 4  Camera
    await tap(tree, 'camera-photo-button'); // 5  Photo
    await tap(tree, 'camera-photo-button'); // 6  Photo
    await tap(tree, 'camera-video-button'); // 7  Video start
    await tap(tree, 'camera-video-button'); // 8  Video stop
    await tap(tree, 'camera-done-button'); //  9  Done
    await tap(tree, 'voice-record-button'); // 10 Voice
    await tap(tree, 'voice-stop-button'); //   11 stop
    await tap(tree, 'capture-save-button'); // 12 Save
    await tap(tree, 'audience-option-family'); // 13 Family

    // SC-001's budget is 14 taps with the "+" that opened this screen included, and the "+"
    // is `CaptureFab`, so 13 of them fall here. An exact count rather than a ceiling: a walk
    // that got *cheaper* would mean one of these controls had gone missing, which is worth
    // failing on too.
    expect(taps).toBe(13);

    // And the taps bought what they were meant to: one memory, six pieces, in order.
    expect(createEntry).toHaveBeenCalledTimes(1);
    const { contentBlocks, visibility } = createEntry.mock.calls[0][0];
    expect(visibility).toBe('family');
    // The note was never typed into, so it is not saved blank; what is left is the first
    // clip, the two photos as one block, the video and the second clip -- in capture order.
    expect(contentBlocks.map((block) => block.type)).toEqual([
      'audio',
      'photos',
      'video',
      'audio',
    ]);
    expect(contentBlocks[1].media).toHaveLength(2);
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(6);
    expect(
      CaptureDraftStore.addPiece.mock.calls.map(([, piece]) => piece.kind),
    ).toEqual(['text', 'audio', 'photo', 'photo', 'video', 'audio']);
  });

  it('needs no navigation and no mode switch in between', async () => {
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');

    // The screen never sent anyone anywhere: one screen, three ways to capture.
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});

// ============================================================
// US2 (T039) -- nothing captured is ever lost, and nothing unsaved ever leaves
// ============================================================

/** A draft as the store hands one back, for the restore cases. */
const storedDraft = (pieces) => ({
  id: 'new',
  entryLocalId: null,
  createdAt: '2026-11-08T08:00:00.000Z',
  updatedAt: '2026-11-08T08:44:00.000Z',
  pieces,
});

/**
 * One of each kind, with the media already pointing where the store put it -- a restored
 * draft's media lives under `documentDirectory/capture-drafts/new/`, never the cache.
 * The instants are built from local time so the expected `HH:mm` holds in any zone.
 */
const FOUR_RESTORED_PIECES = [
  {
    localId: 'p1',
    kind: 'text',
    content: 'Rain on the bus window',
    capturedAt: new Date(2026, 10, 8, 8, 41).toISOString(),
    location: ARCADE,
  },
  {
    localId: 'p2',
    kind: 'audio',
    uri: 'file:///documents/capture-drafts/new/p2.m4a',
    duration: 31,
    waveform: [0.2, 0.7],
    capturedAt: new Date(2026, 10, 8, 8, 42).toISOString(),
  },
  {
    localId: 'p3',
    kind: 'photo',
    uri: 'file:///documents/capture-drafts/new/p3.jpg',
    width: 4032,
    height: 3024,
    capturedAt: new Date(2026, 10, 8, 8, 43).toISOString(),
  },
  {
    localId: 'p4',
    kind: 'video',
    uri: 'file:///documents/capture-drafts/new/p4.mov',
    duration: 12,
    capturedAt: new Date(2026, 10, 8, 8, 44).toISOString(),
  },
];

describe('CaptureScreen: the unsaved memory is written whenever it may be taken away (FR-012)', () => {
  /**
   * FR-012's third trigger: "immediately when the app leaves the foreground". It is the one
   * that covers the phone locking, a call arriving and the app being killed afterwards --
   * from this screen's side all three are the same `AppState` change, and after it the app
   * may never run again.
   *
   * `flush` rather than a write of its own: the store's `flush` cancels the pending debounce
   * and writes whatever the draft in hand is, which is exactly "write it now".
   */
  it('flushes the draft when the app goes to the background', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    CaptureDraftStore.flush.mockClear();

    await appStateGoes('background');

    expect(CaptureDraftStore.flush).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('new');
  });

  // iOS delivers `inactive` for an incoming call and for the app switcher, and a call is
  // US2-2's own scenario. R7 names both states for exactly this reason.
  it('flushes the draft when the app goes inactive (a call, the app switcher)', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    CaptureDraftStore.flush.mockClear();

    await appStateGoes('inactive');

    expect(CaptureDraftStore.flush).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('new');
  });

  // Not "on every AppState change". Coming *back* has nothing to save from, and a flush
  // there would be a database write for every unlock -- and would make the three cases above
  // pass on a listener that could not tell leaving from arriving.
  it('does not flush on the way back to the foreground', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    CaptureDraftStore.flush.mockClear();

    await appStateGoes('active');

    expect(CaptureDraftStore.flush).not.toHaveBeenCalled();
  });

  it('stops listening when the screen goes', async () => {
    const tree = await render();
    expect(appStateSubscriptions).toHaveLength(1);

    await act(async () => {
      tree.unmount();
    });
    trees = trees.filter((t) => t !== tree);

    expect(appStateSubscriptions[0].remove).toHaveBeenCalledTimes(1);
  });

  /**
   * FR-012's second trigger is the debounce, which is the store's. Blur is the companion the
   * store asks its caller for: the keyboard leaving a note is the moment the person has
   * stopped typing, and `PieceList` has carried an unwired `onBlurText` since T030 waiting
   * for this.
   */
  it('flushes the draft when the keyboard leaves a note', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    CaptureDraftStore.flush.mockClear();

    await blur(tree, 'piece-note-input-0');

    expect(CaptureDraftStore.flush).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('new');
  });

  // FR-012 names the screen being closed. The debounced write would land by itself, but only
  // because the store is a module that outlives this screen -- which is not a thing the
  // screen should be relying on for the half second after the last keystroke.
  it('flushes the draft on the way out when Close is tapped', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    CaptureDraftStore.flush.mockClear();

    await tap(tree, 'capture-close-button');

    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('new');
    // And it is still only leaving: Close never discards (UI contract).
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('CaptureScreen: tapping + reopens the unsaved memory with every piece (FR-013)', () => {
  // 076 T031: on the phone browser the store drops photos the old page took with it and says so.
  it('shows the stores plain message when it dropped pieces from a restored draft', async () => {
    CaptureDraftStore.load.mockImplementation(async () => ({
      ...storedDraft(FOUR_RESTORED_PIECES.slice(0, 1)),
      droppedPieces: 1,
      droppedMessage: 'A photo or recording from your draft is gone.',
    }));

    const tree = await render();

    expect(textAt(tree, 'capture-permission-notice')).toBe('A photo or recording from your draft is gone.');
    expect(rows(tree)).toHaveLength(1);
  });

  it('shows the message even when nothing at all is left of the draft', async () => {
    CaptureDraftStore.load.mockImplementation(async () => ({
      ...storedDraft([]),
      droppedPieces: 2,
      droppedMessage: 'Two photos from your draft are gone.',
    }));

    const tree = await render();

    expect(textAt(tree, 'capture-permission-notice')).toBe('Two photos from your draft are gone.');
  });

  // US2-3, and the independent test for this story: a note, a clip and the rest are all
  // back. One of each kind, because a restore that handled only the kinds with media -- or
  // only text -- would be the same loss with a narrower blast radius.
  it('restores every piece of a stored draft, in capture order, text and all', async () => {
    CaptureDraftStore.load.mockImplementation(async () => storedDraft(FOUR_RESTORED_PIECES));

    const tree = await render();

    expect(CaptureDraftStore.load).toHaveBeenCalledWith('new');
    expect(rows(tree)).toEqual([
      'Note | 08:41 | Old arcade, Bridge St',
      'Voice clip | 08:42 | No place',
      'Photo | 08:43 | No place',
      'Video | 08:44 | No place',
    ]);
    // The note's words, not just a note-shaped row.
    expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
    expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 4 pieces');
    // And it is a memory that can be saved, not a read-only ghost.
    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(false);
  });

  // The store's rule 2: `updateText` throws on a cold cache, by design, because a keystroke
  // handler cannot wait for a read. The mount's `load` is what warms it -- so typing into a
  // *restored* note, with no capture in between, is the case that proves the slot is in the
  // store's hand before any keystroke can reach it.
  it('keeps a keystroke typed straight into a restored note', async () => {
    CaptureDraftStore.load.mockImplementation(async () => storedDraft(FOUR_RESTORED_PIECES));

    const tree = await render();
    await type(tree, 'piece-note-input-0', 'Rain on the bus window, still');

    expect(CaptureDraftStore.updateText).toHaveBeenCalledWith(
      'new',
      'p1',
      'Rain on the bus window, still',
    );
    expect(has(tree, 'capture-capture-error')).toBe(false);
  });

  it('shows no unsaved memory, and no status line, when there is none', async () => {
    const tree = await render();

    expect(rows(tree)).toHaveLength(0);
    expect(has(tree, 'capture-status-line')).toBe(false);
    expect(has(tree, 'capture-empty-hint')).toBe(true);
  });

  /**
   * The restore is a cold database read, and every capture button is live for the whole of it
   * (fix round 1).
   *
   * So a photograph or a note can land *while* the read is in flight, and the piece it adds is
   * one the read cannot know about -- the store appends it to the draft the read returned. A
   * restore that simply replaced what was on screen would take that piece off it, leaving a
   * piece that is in the slot and nowhere a person can see. The cost is not cosmetic: Save
   * builds the memory from what is on screen and then lets the whole slot go, so the piece and
   * its media would be deleted having never been saved. SC-002 is zero pieces lost.
   */
  it('keeps a piece captured while the stored draft was still being read', async () => {
    const loading = deferred();
    CaptureDraftStore.load.mockImplementation(() => loading.promise);

    const tree = await render();

    // A note, captured before the read comes back. It is the only piece on screen so far.
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'The arcade lights');

    await act(async () => {
      loading.settle(storedDraft(FOUR_RESTORED_PIECES));
    });

    // Every stored piece is back, and the one captured in the window is still here -- after
    // them, which is the order the slot itself holds them in: the store appended it to the
    // stored draft.
    expect(rows(tree)).toHaveLength(5);
    expect(rows(tree).slice(0, 4)).toEqual([
      'Note | 08:41 | Old arcade, Bridge St',
      'Voice clip | 08:42 | No place',
      'Photo | 08:43 | No place',
      'Video | 08:44 | No place',
    ]);
    expect(rows(tree)[4]).toMatch(/^Note \| \d{2}:\d{2} \| No place$/);
    expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
    expect(valueAt(tree, 'piece-note-input-4')).toBe('The arcade lights');
    expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 5 pieces');
  });
});

describe('CaptureScreen: discarding is the only thing that throws a memory away (FR-015)', () => {
  // The confirmed path is pinned in the header describe above ("offers Discard behind the
  // overflow, and asks before throwing anything away"). This is the branch it does not
  // cover: the person thought better of it, and nothing at all should have happened.
  it('keeps everything when the confirmation is declined', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');

    await tap(tree, 'capture-overflow-button');
    await tap(tree, 'capture-discard-button');

    const [, , buttons] = Alert.alert.mock.calls[0];
    const keep = buttons.find((button) => button.style === 'cancel');
    expect(keep).toBeDefined();
    expect(keep.text).toMatch(/keep/i);
    await act(async () => {
      keep.onPress?.();
    });

    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
  });
});

describe('CaptureScreen: a save that failed can be tried again (FR-017, M5)', () => {
  /** Captures a note with words in it, chooses Family, and fails the save. */
  const failTheSave = async () => {
    const save = deferred();
    createEntry.mockImplementation(() => save.promise);

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    await act(async () => {
      save.fail(new Error('disk full'));
    });
    return tree;
  };

  it('stays open with every piece, says the memory is still here, and offers Try again', async () => {
    const tree = await failTheSave();

    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
    expect(textAt(tree, 'capture-save-error')).toMatch(/couldn.t save/i);
    expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);
    expect(pressable(tree, 'capture-save-retry-button')).toBeDefined();
    // The draft is the only copy of this memory there is, and it is untouched.
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
  });

  // The audience was already chosen, and asking for it again would be asking the same
  // question twice about the same memory -- and would let a dismissal strand a memory the
  // person had already said who could see.
  it('retries with the audience already chosen, without asking again', async () => {
    const tree = await failTheSave();
    createEntry.mockImplementation(async () => ({ localId: 'entry-1', date: '2026-11-08' }));

    await tap(tree, 'capture-save-retry-button');

    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(createEntry).toHaveBeenCalledTimes(2);
    expect(createEntry.mock.calls[1][0].visibility).toBe('family');
    // Same memory, same pieces -- a retry, not a different save.
    expect(createEntry.mock.calls[1][0].contentBlocks).toEqual(
      createEntry.mock.calls[0][0].contentBlocks,
    );
    // And now that it worked, the draft goes and the person leaves.
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledWith('new');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(has(tree, 'capture-save-error')).toBe(false);
  });

  // 058 T008: a retry reuses the very choice the first attempt used -- a group's people stay
  // that group's people, never narrowed or widened to a word.
  it('retries a group choice with the same people, without asking again', async () => {
    const save = deferred();
    createEntry.mockImplementation(() => save.promise);

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-group-cousins');
    await act(async () => {
      save.fail(new Error('disk full'));
    });

    createEntry.mockImplementation(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
    await tap(tree, 'capture-save-retry-button');

    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(createEntry).toHaveBeenCalledTimes(2);
    expect(createEntry.mock.calls[1][0].visibility).toBe('custom');
    expect(createEntry.mock.calls[1][0].sharedWith).toEqual(['user-ana', 'user-ben', 'user-cy']);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('can be tried again more than once, and the banner comes back each time', async () => {
    const tree = await failTheSave();

    createEntry.mockImplementation(async () => {
      throw new Error('still full');
    });
    await tap(tree, 'capture-save-retry-button');
    expect(createEntry).toHaveBeenCalledTimes(2);
    expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);

    createEntry.mockImplementation(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
    await tap(tree, 'capture-save-retry-button');
    expect(createEntry).toHaveBeenCalledTimes(3);
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
  });

  /**
   * The one way Try again could be worse than no Try again: writing the memory twice.
   *
   * Two taps in one tick is the realistic shape. The banner unmounts when the retry starts,
   * so a second tap cannot be *aimed* -- but the handler the first tap is bound to is still
   * live, and `isSaving` is state that no render has carried yet.
   */
  it('writes one memory, not two, when Try again is tapped twice in a tick', async () => {
    const tree = await failTheSave();

    const save = deferred();
    createEntry.mockImplementation(() => save.promise);
    const retry = pressable(tree, 'capture-save-retry-button').props.onPress;

    await act(async () => {
      retry();
      retry();
    });

    expect(createEntry).toHaveBeenCalledTimes(2); // the first attempt, and one retry

    await act(async () => {
      save.settle({ localId: 'entry-1', date: '2026-11-08' });
    });
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
  });

  /**
   * Try again must retry only a save that genuinely did not happen. A `clearAfterSave` that
   * failed happens *after* the memory is on the phone, so offering Try again there would
   * write a second copy of a memory that saved perfectly well -- which is the defect the
   * save path was deliberately built to avoid.
   */
  it('is not offered when the save worked and only the tidying up did not', async () => {
    CaptureDraftStore.clearAfterSave.mockRejectedValueOnce(new Error('database is locked'));

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(has(tree, 'capture-save-error')).toBe(false);
    expect(has(tree, 'capture-save-retry-button')).toBe(false);
    expect(textAt(tree, 'capture-saved-notice')).toMatch(/saved/i);
  });

  it('is not offered when only closing the screen failed', async () => {
    navigation.goBack.mockImplementation(() => {
      throw new Error('no route to go back to');
    });

    const tree = await render();
    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(has(tree, 'capture-save-retry-button')).toBe(false);
    expect(textAt(tree, 'capture-saved-notice')).toMatch(/saved/i);
  });

  /**
   * A retry is the same write as the first attempt, so it has to wait for the same things.
   * This is the invisible one: a photograph taken while the banner was on screen can still
   * be inside `withLocation`'s four-second wait, and a retry that built its blocks now would
   * save the memory without it and then clear the draft the photo was about to land in.
   */
  it('waits for a capture still on its way into the draft, as Save does', async () => {
    const tree = await failTheSave();

    // A cold GPS, the same shape the Save guard's own case uses.
    const fix = deferred();
    CaptureLocation.withLocation.mockImplementationOnce(async (capture) => {
      await fix.promise;
      return capture;
    });
    createEntry.mockClear();

    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button'); // in flight: inside withLocation
    await tap(tree, 'camera-done-button');

    await tap(tree, 'capture-save-retry-button');

    expect(createEntry).not.toHaveBeenCalled();
    expect(textAt(tree, 'capture-capture-error')).toMatch(/moment|still keeping/i);

    // Once the photo has landed, the retry goes through -- with the photo in it.
    await act(async () => {
      fix.settle(null);
    });
    createEntry.mockImplementation(async () => ({ localId: 'entry-1', date: '2026-11-08' }));
    await tap(tree, 'capture-save-retry-button');

    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(createEntry.mock.calls[0][0].contentBlocks.map((block) => block.type)).toEqual([
      'text',
      'photos',
    ]);
  });

  it('will not retry while a recording is still running', async () => {
    const tree = await failTheSave();
    createEntry.mockClear();

    await tap(tree, 'voice-record-button');
    await tap(tree, 'capture-save-retry-button');

    expect(createEntry).not.toHaveBeenCalled();
    expect(textAt(tree, 'capture-capture-error')).toMatch(/tap stop/i);
  });
});

describe('CaptureScreen: an unsaved memory never leaves the phone (FR-014, SC-004)', () => {
  /**
   * SC-004 is **0** unsaved memories ever becoming visible to anyone else or appearing in
   * the Journal without the person choosing Save. FR-014 is the mechanism: an unsaved memory
   * is not uploaded, not shared, and not saved as a memory by itself, *at any time*.
   *
   * A whole session, including every moment that writes the draft -- the pieces, the typing,
   * the backgrounding, the blur, closing, and reopening it afterwards. None of it may write a
   * journal entry or queue anything for sync.
   */
  it('captures a whole memory, and nothing is written as a memory or queued for sync', async () => {
    captureLocationModule.__setPlace(ARCADE);
    const tree = await render();

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');
    await tap(tree, 'capture-camera-button');
    await tap(tree, 'camera-photo-button');
    await tap(tree, 'camera-done-button');
    await blur(tree, 'piece-note-input-0');
    await appStateGoes('background');
    await appStateGoes('active');
    await tap(tree, 'capture-close-button');

    // Three pieces are on the phone, and every one of them went into the draft slot.
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(3);
    expect(CaptureDraftStore.addPiece.mock.calls.every(([slot]) => slot === 'new')).toBe(true);
    expect(CaptureDraftStore.flush.mock.calls.every(([slot]) => slot === 'new')).toBe(true);

    // And nothing has been saved as a memory or handed to the sync machinery.
    expect(createEntry).not.toHaveBeenCalled();
    expect(journalHook.__updateEntry).not.toHaveBeenCalled();
    expect(SyncQueue.enqueue).not.toHaveBeenCalled();
    expect(SyncQueue.enqueueBatch).not.toHaveBeenCalled();
  });

  it('reopens an unsaved memory without making it one', async () => {
    CaptureDraftStore.load.mockImplementation(async () => storedDraft(FOUR_RESTORED_PIECES));

    const tree = await render();
    expect(rows(tree)).toHaveLength(4);
    await appStateGoes('background');

    expect(createEntry).not.toHaveBeenCalled();
    expect(journalHook.__updateEntry).not.toHaveBeenCalled();
    expect(SyncQueue.enqueue).not.toHaveBeenCalled();
    expect(SyncQueue.enqueueBatch).not.toHaveBeenCalled();
  });

  it('writes the memory only once the person has chosen who can see it', async () => {
    const tree = await render();
    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');

    // Save opens the question, and opening the question saves nothing.
    await tap(tree, 'capture-save-button');
    expect(has(tree, 'audience-sheet')).toBe(true);
    expect(createEntry).not.toHaveBeenCalled();

    await tap(tree, 'audience-option-private');
    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(createEntry.mock.calls[0][0].visibility).toBe('private');
  });
});

/**
 * Deliberately the last describe in this file.
 *
 * It is the only one that leaves anything behind between mounts -- the screen has to remember
 * across its own unmount which draft a save already wrote as a memory, because that is
 * precisely what the *next* mount needs to know. Being last means a case that did not tidy up
 * after itself could not reach anything. (It is remembered piece for piece rather than by
 * slot, so a later mount that finds a different draft -- or no draft -- is unaffected anyway;
 * that is the third case below.)
 */
describe('CaptureScreen: a draft left behind by a save that worked does not come back', () => {
  /**
   * Saves one note, with the clearing of the draft failing. Returns the note's `localId`,
   * which is the identity the screen has to recognise the leftover draft by.
   */
  const saveLeavingTheDraftBehind = async (tree) => {
    CaptureDraftStore.clearAfterSave.mockRejectedValueOnce(new Error('database is locked'));

    await tap(tree, 'capture-type-button');
    await type(tree, 'piece-note-input-0', 'Rain on the bus window');
    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    expect(createEntry).toHaveBeenCalledTimes(1);
    expect(textAt(tree, 'capture-saved-notice')).toMatch(/saved/i);
    return CaptureDraftStore.addPiece.mock.calls[0][1].localId;
  };

  /** The leftover row, as the store would hand it back on the next mount. */
  const leftoverNote = (localId, content = 'Rain on the bus window') => [
    {
      localId,
      kind: 'text',
      content,
      capturedAt: new Date(2026, 10, 8, 8, 41).toISOString(),
    },
  ];

  /**
   * The ghost. `clearAfterSave` runs after the memory is on the phone and can fail on its
   * own account, and when it does the draft row outlives the memory it was a draft of. The
   * next tap on + would restore it as an unsaved memory, offer Save, and write the memory a
   * second time -- the person's afternoon in their Journal twice, which is exactly the defect
   * the save path refuses to report a successful save as a failure in order to avoid.
   */
  // 076 review polish: the "pieces are gone" notice belongs to a draft that is actually restored,
  // not to one that is being let go because it was already saved.
  it('says nothing about dropped pieces when the draft is let go as already saved', async () => {
    const first = await render();
    const localId = await saveLeavingTheDraftBehind(first);
    await tap(first, 'capture-close-button');

    CaptureDraftStore.load.mockImplementation(async () => ({
      ...storedDraft(leftoverNote(localId)),
      droppedPieces: 1,
      droppedMessage: 'A photo or recording from your draft is gone.',
    }));
    CaptureDraftStore.clearAfterSave.mockClear();

    const second = await render();

    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalled();
    expect(has(second, 'capture-permission-notice')).toBe(false);
  });

  it('lets it go the next time + is tapped, and offers no phantom unsaved memory', async () => {
    const first = await render();
    const localId = await saveLeavingTheDraftBehind(first);
    await tap(first, 'capture-close-button');

    // The row really is still there, and the store would happily hand it back.
    CaptureDraftStore.load.mockImplementation(async () =>
      storedDraft(leftoverNote(localId)),
    );
    CaptureDraftStore.clearAfterSave.mockClear();

    const second = await render();

    // It is let go rather than restored, and nothing is offered as unsaved. Named piece for
    // piece, and the store re-checks that name inside the slot's lock before it deletes
    // anything -- see the fourth case below, and the store's own suite.
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledWith('new', {
      onlyIfIdentity: localId,
    });
    expect(rows(second)).toHaveLength(0);
    expect(has(second, 'capture-status-line')).toBe(false);
    expect(pressable(second, 'capture-save-button').props.disabled).toBe(true);
  });

  /**
   * The first of the two sides that would lose a memory if they were wrong.
   *
   * The screen stays open after a save whose tidying up failed, so the person can go on
   * typing into the note that is still on it -- and the moment they do, that slot holds
   * something that was never saved. Typing is the shape the piece-for-piece check cannot see
   * on its own, because editing a note that is already there leaves every id exactly as it
   * was.
   */
  it('treats the slot as unsaved again once the person types into it', async () => {
    const first = await render();
    const localId = await saveLeavingTheDraftBehind(first);

    // They carry on writing in the note that is still on screen.
    await type(first, 'piece-note-input-0', 'Rain on the bus window, and the arcade lights');
    await tap(first, 'capture-close-button');

    CaptureDraftStore.load.mockImplementation(async () =>
      storedDraft(leftoverNote(localId, 'Rain on the bus window, and the arcade lights')),
    );
    CaptureDraftStore.clearAfterSave.mockClear();

    const second = await render();

    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(rows(second)).toHaveLength(1);
    expect(valueAt(second, 'piece-note-input-0')).toBe(
      'Rain on the bus window, and the arcade lights',
    );
  });

  /**
   * The second side. Letting go of a draft is irreversible -- it takes the pieces and their
   * media with it -- so "a save left something behind in this slot" is never enough on its
   * own. It has to be *this* draft. Any other draft in that slot is somebody's unsaved
   * memory, and SC-002 is zero pieces lost.
   */
  it('leaves a draft that is not the one that was saved alone', async () => {
    const first = await render();
    await saveLeavingTheDraftBehind(first);
    await tap(first, 'capture-close-button');

    // A different memory in the slot by the time + is tapped again.
    CaptureDraftStore.load.mockImplementation(async () =>
      storedDraft([
        {
          localId: 'a-different-piece',
          kind: 'audio',
          uri: 'file:///documents/capture-drafts/new/p9.m4a',
          duration: 31,
          capturedAt: new Date(2026, 10, 8, 9, 10).toISOString(),
        },
      ]),
    );
    CaptureDraftStore.clearAfterSave.mockClear();

    const second = await render();

    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(rows(second)).toEqual(['Voice clip | 09:10 | No place']);
  });

  /**
   * The window the first case cannot see, and the one that costs a piece (fix round 1).
   *
   * Reading the leftover draft is a cold database read on the way in, and every capture button
   * is live the whole time it is in flight. So: + is tapped, `load` goes out, and before it
   * comes back the person taps Type. That capture queues on the slot's lock, and a let-go
   * decided from what `load` returned would queue *behind* it -- deleting a piece, and any
   * media already copied into the slot's folder, that was captured after the draft the screen
   * was comparing. SC-002 is zero pieces lost.
   *
   * Two things stop it, and this case pins the first: nothing is let go at all once something
   * has been captured since the mount. The second is the store's, because only inside the
   * slot's lock can the comparison and the delete be one step -- "leaves the draft alone when a
   * piece was captured while it was being read" in `CaptureDraftStore.test.js`, which drives
   * the same race against the real database and the real folder.
   */
  it('lets go of nothing when something was captured while the draft was still loading', async () => {
    const first = await render();
    const localId = await saveLeavingTheDraftBehind(first);
    await tap(first, 'capture-close-button');

    // The next mount's read, held in flight: the screen is up and every button works.
    const loading = deferred();
    CaptureDraftStore.load.mockImplementation(() => loading.promise);
    CaptureDraftStore.clearAfterSave.mockClear();
    CaptureDraftStore.addPiece.mockClear();

    const second = await render();

    // A note, captured inside that window and really in the slot. Nothing is typed into it:
    // typing says "this slot holds something that was never saved" by itself, and this case
    // is about the window where nothing has said that.
    await tap(second, 'capture-type-button');
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    const captured = CaptureDraftStore.addPiece.mock.calls[0][1].localId;
    expect(captured).not.toBe(localId);

    // Only now does the read come back, with the draft the save left behind -- piece for
    // piece the one it was comparing against.
    await act(async () => {
      loading.settle(storedDraft(leftoverNote(localId)));
    });

    // Nothing is deleted. The slot holds the saved note *and* the one just captured, and a
    // delete decided on what the read returned would have taken both.
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();

    // What is on screen is the piece captured in the window -- empty, not the saved note's
    // words -- and the already-saved pieces are neither restored nor offered for saving again.
    expect(rows(second)).toHaveLength(1);
    expect(valueAt(second, 'piece-note-input-0')).toBe('');
  });
});

// ============================================================
// T057 -- editing a saved memory in place (US4: FR-018, FR-010, FR-013, FR-012, FR-015,
// FR-017, FR-019)
// ============================================================

/**
 * Edit mode: `{ mode: 'edit', entryLocalId }`.
 *
 * This is the second half of the screen, and the half where the mistakes are expensive in a
 * way the new-memory half's are not. Three of them are what these cases exist to stop:
 *
 *   1. **A second memory.** Save on an edit must update the memory it opened and no other
 *      (FR-018, SC-005). So `createEntry` is asserted *never* called, not merely "called
 *      less".
 *   2. **A re-uploaded piece.** A piece the server already holds comes back carrying
 *      `remote: {id, url}` and **no `uri` of its own**, because a second upload takes a new
 *      media id -- and the server carries a piece's capture moment across an edit by matching
 *      on that id and then on its url, so re-uploading loses the moment and the place of a
 *      piece nobody touched (FR-019, research R3/R7). One field is all it would take, so the
 *      cases below assert the absence of `uri` and `localPath` **on the piece**, and that both
 *      upload gates decline every media item that reaches `updateEntry`.
 *   2b. **A piece that can no longer be drawn.** The mirror of 2, and the easier mistake to
 *      make (fix round 1): reduced to its `{id, url}`, an item loses the thumbnail, the display
 *      copy and the device copy that every tile reads, and the memory's photographs become grey
 *      "Preparing photo…" plates -- permanently, offline. So the item is carried back whole,
 *      and the gates above are what keep that safe.
 *   3. **A draft nobody asked for.** Opening Edit and closing again unchanged must leave
 *      nothing behind: no `edit` slot, and no "Unfinished edit -- continue" on a memory
 *      nobody edited (FR-013, round-2 M5). Asserted against the stand-in store's slots, not
 *      against a spy.
 *
 * And two decisions that are the owner's rather than this screen's, so they are pinned and
 * not re-litigated: Save on an edit saves **straight away**, keeping the memory's own
 * audience, with no sheet (FR-010, round 2); and Close keeps the edit while Discard changes
 * asks first (FR-015).
 */
describe('CaptureScreen: editing a saved memory (FR-018)', () => {
  /**
   * The two upload gates, written as the production code writes them, so these cases assert
   * the **real predicates** rather than the absence of a field that stands in for them:
   *
   *   - `JournalService._queueMediaBlockForUpload` (`:884`) — `if (item?.serverUrl || item?.url) continue;`
   *   - `SyncEngine._isUnuploadedItem` (`:658`) —
   *     `!!((item?.localPath || item?.uri) && !item?.mediaId && !(item?.serverUrl || item?.url))`
   *
   * Both read a server address as proof the server holds the file, which is why an item may
   * carry its device copy *and* its server copy without either gate acting on it (fix round 1:
   * `_queueMediaBlockForUpload` gained the `|| item?.url` half in T055/T056).
   */
  const theUploadQueueSkips = (item) => !!(item?.serverUrl || item?.url);
  const isUnuploadedItem = (item) =>
    !!((item?.localPath || item?.uri) && !item?.mediaId && !(item?.serverUrl || item?.url));

  /** Every media item of every block, flattened. */
  const mediaIn = (blocks) =>
    blocks.flatMap((block) => (Array.isArray(block.media) ? block.media : []));

  // `blocksSent`/`blockOfType` are module-scoped now (see their own comment, near `textAt`) --
  // this block's own cases below use the same two every other edit-mode describe does.

  // --------------------------------------------------------
  // It opens the memory, pieces and all (FR-018)
  // --------------------------------------------------------

  it('opens with the memory pieces in their stored order, text and all', async () => {
    const tree = await openEdit();

    expect(JournalService.getEntry).toHaveBeenCalledWith(ENTRY_LOCAL_ID);
    expect(rows(tree)).toEqual(SAVED_ROWS);
    // The note's words, not just a note-shaped row -- and the note keeps its place in the
    // middle of the memory rather than being hoisted to the top (FR-005).
    expect(valueAt(tree, 'piece-note-input-1')).toBe('The arcade still smells the same.');
    // The `location` block is not a piece: it is the memory's own place written out again,
    // and the card draws nothing for it. A fourth row here would be a pin on the map with
    // nothing in the card to tap.
    expect(rows(tree)).toHaveLength(3);
  });

  it('keeps the server copy of a piece by its id and url, with no local path', async () => {
    const tree = await openEdit();

    // Something changed, so there is a draft to look inside and a save to make.
    await tap(tree, 'capture-type-button');

    const draft = CaptureDraftStore.__slots().edit;
    expect(draft.entryLocalId).toBe(ENTRY_LOCAL_ID);

    const [photo, , clip] = draft.pieces;
    expect(photo).toMatchObject({
      kind: 'photo',
      remote: { id: 'media-1', url: REMOTE_PHOTO.url },
    });
    expect(clip).toMatchObject({
      kind: 'audio',
      remote: { id: 'media-2', url: REMOTE_CLIP.url },
    });

    // ⚠ The one field that would undo all of this, **on the piece itself**. `piece.uri` is
    // what `CaptureDraftStore.adoptMedia` copies and what `buildContentBlocks` writes out as
    // the item's own `localPath` through its *local* branch, so neither may be set on a piece
    // the server holds. The addresses the memory already had travel in `savedItem` instead,
    // where no upload path reads them -- see "keeps every address a photograph can still be
    // read from", which asserts both upload gates decline the item that reaches the entry.
    [photo, clip].forEach((piece) => {
      expect(piece.uri).toBeUndefined();
      expect(piece.localPath).toBeUndefined();
    });

    // And nothing re-copied them into the draft folder either: `addPiece` is what copies
    // media, and the only piece it was given is the note that was just added.
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.addPiece.mock.calls[0][1].kind).toBe('text');

    await tap(tree, 'capture-save-button');

    const sent = blocksSent();
    expect(blockOfType(sent, 'photos').media[0]).toEqual(
      expect.objectContaining({ id: 'media-1', url: REMOTE_PHOTO.url }),
    );
    expect(blockOfType(sent, 'audio').media[0]).toEqual(
      expect.objectContaining({ id: 'media-2', url: REMOTE_CLIP.url }),
    );
    // Every media item that reaches the entry here is one the server already holds -- the
    // piece added in this edit is a note -- and both gates decline every one of them.
    expect(mediaIn(sent)).toHaveLength(2);
    mediaIn(sent).forEach((item) => {
      expect(theUploadQueueSkips(item)).toBe(true);
      expect(isUnuploadedItem(item)).toBe(false);
    });
  });

  // --------------------------------------------------------
  // The slot is written on the first change and not before (FR-013, round-2 M5)
  // --------------------------------------------------------

  it('writes nothing to the draft store while nothing has changed', async () => {
    const tree = await openEdit();

    // Every piece of the memory is on screen, and the store is holding nothing at all.
    expect(rows(tree)).toEqual(SAVED_ROWS);
    expect(CaptureDraftStore.__slots()).toEqual({});
    expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
    expect(CaptureDraftStore.addPiece).not.toHaveBeenCalled();
  });

  it('leaves no edit slot at all when Edit is opened and closed unchanged', async () => {
    const tree = await openEdit();

    await tap(tree, 'capture-close-button');

    // The round-2 M5 outcome, in the only terms that matter: there is no unsaved edit of this
    // memory, so its card says nothing about one and the next Edit opens the memory afresh.
    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('starts the edit on the first keystroke, and keeps the typing in the slot', async () => {
    const tree = await openEdit();

    await type(tree, 'piece-note-input-1', 'The arcade still smells the same. It is louder.');

    // `startEdit` first, with the memory's pieces, so the draft begins as the memory is...
    expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
    const [entryLocalId, piecesGiven] = CaptureDraftStore.startEdit.mock.calls[0];
    expect(entryLocalId).toBe(ENTRY_LOCAL_ID);
    expect(piecesGiven.map((piece) => piece.kind)).toEqual(['photo', 'text', 'audio']);

    // ...and the keystroke goes through `updateText`, after it.
    expect(CaptureDraftStore.updateText).toHaveBeenCalledWith(
      'edit',
      piecesGiven[1].localId,
      'The arcade still smells the same. It is louder.',
    );
    expect(CaptureDraftStore.startEdit.mock.invocationCallOrder[0]).toBeLessThan(
      CaptureDraftStore.updateText.mock.invocationCallOrder[0],
    );

    // What is in the slot is the memory with the new wording in it.
    const draft = CaptureDraftStore.__slots().edit;
    expect(draft.pieces.map((piece) => piece.content)).toEqual([
      undefined,
      'The arcade still smells the same. It is louder.',
      undefined,
    ]);

    // A second keystroke does not start a second edit.
    await type(tree, 'piece-note-input-1', 'The arcade still smells the same. Louder now.');
    expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.__slots().edit.pieces[1].content).toBe(
      'The arcade still smells the same. Louder now.',
    );
    expect(has(tree, 'capture-capture-error')).toBe(false);
  });

  it('starts the edit on the first new piece, and appends it through addPiece', async () => {
    const tree = await openEdit();

    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.startEdit.mock.invocationCallOrder[0]).toBeLessThan(
      CaptureDraftStore.addPiece.mock.invocationCallOrder[0],
    );
    expect(CaptureDraftStore.addPiece).toHaveBeenCalledWith(
      'edit',
      expect.objectContaining({ kind: 'audio' }),
    );

    // The slot holds the memory *and* the new clip, in that order -- not the clip alone.
    expect(CaptureDraftStore.__slots().edit.pieces.map((piece) => piece.kind)).toEqual([
      'photo',
      'text',
      'audio',
      'audio',
    ]);
    expect(rows(tree)).toHaveLength(4);
  });

  /**
   * The window the case above cannot see: every capture button is live while the memory is
   * still being read, and `startEdit` *replaces* the slot's pieces with what it is given. A
   * Type tap inside that window, answered with the pieces as they stood (none), would write
   * an edit draft holding the new note and **none of the memory's own pieces** -- and the next
   * time that draft was reopened, every piece the memory already had would be missing from it.
   */
  it('waits for the memory before starting the edit, so a tap inside the read loses nothing', async () => {
    const reading = deferred();
    JournalService.getEntry.mockImplementation(() => reading.promise);

    const tree = await render({ mode: 'edit', entryLocalId: ENTRY_LOCAL_ID });

    // Type, before the memory has come back. Nothing has been written yet.
    await tap(tree, 'capture-type-button');
    expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();

    await act(async () => {
      reading.settle(savedEntry());
    });

    expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.__slots().edit.pieces.map((piece) => piece.kind)).toEqual([
      'photo',
      'text',
      'audio',
      'text',
    ]);
    expect(rows(tree)).toHaveLength(4);
  });

  // --------------------------------------------------------
  // An unsaved edit of this memory is restored (FR-013, US2-7)
  // --------------------------------------------------------

  it('restores an unsaved edit of this memory instead of the saved pieces', async () => {
    CaptureDraftStore.__seedEdit(ENTRY_LOCAL_ID, [
      {
        localId: 'm-photo',
        kind: 'photo',
        remote: { id: 'media-1', url: REMOTE_PHOTO.url },
        capturedAt: momentAt(8, 57),
        location: ARCADE,
        width: 4032,
        height: 3024,
      },
      {
        localId: 'd-note',
        kind: 'text',
        content: 'Half a thought, left unfinished',
        capturedAt: momentAt(9, 12),
      },
    ]);

    const tree = await openEdit();

    expect(CaptureDraftStore.getEditFor).toHaveBeenCalledWith(ENTRY_LOCAL_ID);
    // 067 T033 fix (FR-016): the restored note's own place used to read "No place" here, like
    // `SAVED_ROWS`'s own fix note explains -- this is Edit memory, and FR-016 hides the line
    // rather than saying so.
    expect(rows(tree)).toEqual([
      'Photo | 08:57 | Old arcade, Bridge St',
      'Note | 09:12 | ',
    ]);
    expect(valueAt(tree, 'piece-note-input-1')).toBe('Half a thought, left unfinished');
    // It was already an unsaved edit before this screen opened, so nothing is started again --
    // and the edit it holds is not replaced by the memory's own pieces.
    expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
    expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');

    // And typing into a restored note reaches the slot: it is in the store's hand already.
    await type(tree, 'piece-note-input-1', 'Half a thought, finished');
    expect(CaptureDraftStore.updateText).toHaveBeenCalledWith(
      'edit',
      'd-note',
      'Half a thought, finished',
    );
    expect(CaptureDraftStore.__slots().edit.pieces[1].content).toBe('Half a thought, finished');
  });

  it('ignores an unsaved edit of a different memory, and takes it away on the first change', async () => {
    CaptureDraftStore.__seedEdit('entry-other', [
      { localId: 'other-1', kind: 'text', content: 'Another half-finished edit' },
    ]);

    const tree = await openEdit();

    // Not this memory's edit, so not restored (FR-013: at most one unsaved edit).
    expect(rows(tree)).toEqual(SAVED_ROWS);

    await tap(tree, 'capture-type-button');

    // The slot now belongs to this memory. The real `startEdit` is what takes the previous
    // one away, folder and all, on its way past.
    expect(CaptureDraftStore.__slots().edit.entryLocalId).toBe(ENTRY_LOCAL_ID);
  });

  // --------------------------------------------------------
  // The edit is written whenever it may be taken away (FR-012, round-2 L1)
  // --------------------------------------------------------

  it('flushes the edit slot when the app leaves the foreground', async () => {
    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and not written yet');
    CaptureDraftStore.flush.mockClear();

    await appStateGoes('background');

    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('edit');
  });

  it('flushes the edit slot when the keyboard leaves a note', async () => {
    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and not written yet');
    CaptureDraftStore.flush.mockClear();

    await blur(tree, 'piece-note-input-1');

    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('edit');
  });

  // --------------------------------------------------------
  // Save (FR-010, owner round 2; FR-018)
  // --------------------------------------------------------

  it('saves straight away, with no audience sheet, keeping the memory own audience', async () => {
    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'The arcade still smells the same. Louder, though.');

    await tap(tree, 'capture-save-button');

    // FR-010: the sheet is for choosing an audience a memory does not have yet. An edit has
    // one already, and asking again is a question with a wrong answer available.
    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(updateEntry).toHaveBeenCalledTimes(1);
    expect(updateEntry.mock.calls[0][0]).toBe(ENTRY_LOCAL_ID);
    // 058 FR-011: an edit sends no audience at all, so the one the memory has stays -- a word
    // read when the editor opened could otherwise turn chosen people back into a word.
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('visibility');
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('sharedWith');
    // FR-018, SC-005: the same memory, updated. Never a second one.
    expect(createEntry).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);

    // The words that were typed are in what was saved, and the memory is still three pieces.
    const sent = blocksSent();
    expect(blockOfType(sent, 'text').content).toBe(
      'The arcade still smells the same. Louder, though.',
    );
    expect(sent.filter((block) => block.type === 'photos')).toHaveLength(1);
    expect(sent.filter((block) => block.type === 'audio')).toHaveLength(1);
  });

  /**
   * 053 T024 gap, pinned so it cannot be fixed by accident on one side only: this screen is
   * the *real* edit screen (Edit has opened here, not `JournalComposeModal`, since T060), and
   * it shows no audience UI at all on an edit -- the test right above asserts exactly that.
   * `contracts/screens.md` ("Recorded stories") expects "the recorder's edit screen, at who
   * can see it" to show a locked "<name> can always see it." line for a narrator recorded onto
   * this entry, and `JournalComposeModal` carries that wiring (053 T024) -- but nothing opens
   * that modal as an edit any more, so the line can never actually appear. This asserts the
   * negative directly: an entry with a narrator, opened here, renders no such line and no
   * audience control at all. If this screen ever grows a real audience editor for existing
   * entries, this test must start failing, and whatever adds that editor must add the locked
   * line too -- see the doc comment above this `describe` block and `task-24-report.md`.
   */
  it('shows no locked narrator line and no audience control on an edit (053 T024 disclosed gap)', async () => {
    const tree = await openEdit({ narratorName: 'Omar' });

    const allText = tree.root
      .findAllByType(Text)
      .map((node) => [].concat(node.props.children).join(''))
      .join(' | ');
    expect(allText).not.toContain('can always see it');
    expect(has(tree, 'audience-sheet')).toBe(false);
  });

  it('keeps every unchanged piece moment and place, and a reworded note too (FR-019)', async () => {
    const tree = await openEdit();

    await type(tree, 'piece-note-input-1', 'The arcade still smells the same. Louder, though.');
    await tap(tree, 'capture-save-button');

    const sent = blocksSent();

    // The photograph nobody touched: same moment, same place, same server copy.
    expect(blockOfType(sent, 'photos').media[0]).toEqual(
      expect.objectContaining({
        capturedAt: REMOTE_PHOTO.capturedAt,
        location: ARCADE,
        width: 4032,
        height: 3024,
      }),
    );
    // The clip nobody touched, down to the length and the levels the row draws.
    expect(blockOfType(sent, 'audio')).toEqual(
      expect.objectContaining({ duration: 31, waveform: [0.2, 0.5] }),
    );
    expect(blockOfType(sent, 'audio').media[0].capturedAt).toBe(REMOTE_CLIP.capturedAt);

    // FR-019's named case: the note's wording changed and its moment did not.
    expect(blockOfType(sent, 'text')).toEqual(
      expect.objectContaining({
        content: 'The arcade still smells the same. Louder, though.',
        capturedAt: momentAt(9, 1),
        location: ARCADE,
      }),
    );

    // And the memory's `location` block -- not a piece, but part of the memory all the same,
    // and what `JournalEntryDetail` falls back to for where it happened -- is still there.
    expect(sent).toContainEqual(SAVED_BLOCKS[3]);
  });

  // 058 FR-011: a memory saved for chosen people stays for exactly those people when edited.
  // Sending its word back ('custom' with no list) would be refused, or worse, rewrite it.
  it('edits a memory saved for chosen people without touching who can see it', async () => {
    const tree = await openEdit({ visibility: 'custom', sharedWith: ['user-ana', 'user-ben'] });
    await type(tree, 'piece-note-input-1', 'Reworded, still for the same two');
    await tap(tree, 'capture-save-button');

    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(updateEntry).toHaveBeenCalledTimes(1);
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('visibility');
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('sharedWith');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('stores an edit of a memory whose share was refused, without re-sharing it', async () => {
    const tree = await openEdit({ serverId: null, shareState: 'refused', syncStatus: 'pending' });

    await type(tree, 'piece-note-input-1', 'Still not shared, and now reworded');
    await tap(tree, 'capture-save-button');

    // Research R15's round-3 L4. The screen changes the content and **nothing else**: no
    // `shareState`, so the card still says "Not shared"; no server id; no re-share. Choosing
    // an audience again is the card's own action, and it is what enqueues the CREATE.
    expect(updateEntry).toHaveBeenCalledTimes(1);
    expect(Object.keys(updateEntry.mock.calls[0][1]).sort()).toEqual(['contentBlocks']);
    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(createEntry).not.toHaveBeenCalled();
    // Nothing on this screen queues anything for the server, in either mode (FR-014).
    expect(SyncQueue.enqueue).not.toHaveBeenCalled();
    expect(SyncQueue.enqueueBatch).not.toHaveBeenCalled();
    // That no UPDATE_ENTRY is queued for a memory with no server id is the repository's rule,
    // and it is driven against the real queue and real SQLite in
    // `JournalRepository.update.test.js` ("queues nothing at all for an edit of a memory whose
    // share the server refused"). It keys on the server id, not on which fields were sent.
  });

  it('does not let the edit draft go until updateEntry has resolved', async () => {
    const save = deferred();
    updateEntry.mockImplementation(() => save.promise);

    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and being saved');
    await tap(tree, 'capture-save-button');

    // FR-016: until the phone has written the memory, the draft is the only copy of the edit.
    expect(updateEntry).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toBeDefined();
    expect(navigation.goBack).not.toHaveBeenCalled();

    await act(async () => {
      save.settle({ localId: ENTRY_LOCAL_ID });
    });

    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledWith('edit');
    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  // --------------------------------------------------------
  // A save that failed (FR-017)
  // --------------------------------------------------------

  it('stays open with the banner and Try again when the update fails, draft intact', async () => {
    updateEntry.mockImplementation(async () => {
      throw new Error('disk full');
    });

    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and the save failed');
    await tap(tree, 'capture-save-button');

    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(rows(tree)).toHaveLength(3);
    expect(valueAt(tree, 'piece-note-input-1')).toBe('Changed, and the save failed');
    expect(textAt(tree, 'capture-save-error')).toMatch(/couldn.t save/i);
    expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);
    expect(textAt(tree, 'capture-save-error')).not.toMatch(/lost|gone/i);
    expect(pressable(tree, 'capture-save-retry-button')).toBeDefined();

    // "Still here" is a claim about the draft, so it is the draft that is checked: the edit is
    // in the slot, with the typing in it, and nothing let it go.
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit.pieces[1].content).toBe(
      'Changed, and the save failed',
    );
  });

  it('tries the update again with the memory own audience, without asking', async () => {
    updateEntry.mockImplementation(async () => {
      throw new Error('disk full');
    });

    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and the save failed');
    await tap(tree, 'capture-save-button');

    updateEntry.mockImplementation(async () => ({ localId: ENTRY_LOCAL_ID }));
    await tap(tree, 'capture-save-retry-button');

    expect(has(tree, 'audience-sheet')).toBe(false);
    expect(updateEntry).toHaveBeenCalledTimes(2);
    expect(updateEntry.mock.calls[1][0]).toBe(ENTRY_LOCAL_ID);
    expect(updateEntry.mock.calls[1][1]).not.toHaveProperty('visibility');
    // A retry, not a different save: the same memory, the same pieces.
    expect(blocksSent(1)).toEqual(blocksSent(0));
    expect(createEntry).not.toHaveBeenCalled();
    expect(CaptureDraftStore.clearAfterSave).toHaveBeenCalledTimes(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(has(tree, 'capture-save-error')).toBe(false);
  });

  // --------------------------------------------------------
  // Leaving, and discarding (FR-015)
  // --------------------------------------------------------

  it('keeps the edit when Close is tapped', async () => {
    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and left for later');

    await tap(tree, 'capture-close-button');

    // Leaving is just leaving: the edit is still on the phone, word for word, for the card's
    // "Unfinished edit -- continue" to reopen.
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit.pieces[1].content).toBe(
      'Changed, and left for later',
    );
    expect(CaptureDraftStore.flush).toHaveBeenCalledWith('edit');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding the changes, and says the memory itself stays', async () => {
    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, and about to be thrown away');

    await tap(tree, 'capture-overflow-button');
    await tap(tree, 'capture-discard-button');

    const [title, body, buttons] = Alert.alert.mock.calls[0];
    expect(title).toMatch(/discard your changes/i);
    // The one thing a person needs to know before answering: the memory is not what goes.
    expect(body).toMatch(/memory itself\s+stays/i);
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();

    const discard = buttons.find((button) => button.style === 'destructive');
    expect(discard.text).toMatch(/discard changes/i);
    await act(async () => {
      discard.onPress?.();
    });

    expect(CaptureDraftStore.discard).toHaveBeenCalledWith('edit');
    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    // Only the changes went: the memory was never touched.
    expect(updateEntry).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  // --------------------------------------------------------
  // What the screen says it is (UI contract)
  // --------------------------------------------------------

  it('is titled "Edit memory", and says "Changes kept" once something has changed', async () => {
    const tree = await openEdit();

    expect(textAt(tree, 'capture-title')).toBe('Edit memory');
    // Nothing has changed yet, so there is nothing kept to say so about: the status line is
    // the claim that an unsaved edit exists, and until the first change none does.
    expect(has(tree, 'capture-status-line')).toBe(false);

    await type(tree, 'piece-note-input-1', 'Changed');

    expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');
    // Not the new-memory line: "Draft kept · 3 pieces" would say a new memory is being made.
    expect(textAt(tree, 'capture-status-line')).not.toMatch(/draft kept/i);
    expect(textAt(tree, 'capture-title')).toBe('Edit memory');
  });

  /**
   * The failure the "never silent" half of FR-017 forbids being quiet about: the memory could
   * not be read at all. An empty capture screen under the title "Edit memory" is
   * indistinguishable from a memory whose pieces have vanished, and it would invite a Save
   * that replaced the memory with nothing.
   */
  it('says so when the memory cannot be read, rather than showing an empty screen', async () => {
    JournalService.getEntry.mockImplementation(async () => null);

    const tree = await render({ mode: 'edit', entryLocalId: 'entry-gone' });

    expect(textAt(tree, 'capture-capture-error')).toMatch(/couldn.t open this memory/i);
    expect(textAt(tree, 'capture-capture-error')).toMatch(/nothing has been changed/i);
    // Nothing was started, and Save cannot replace the memory with an empty one.
    expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toBeUndefined();
    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(true);
  });

  // --------------------------------------------------------
  // Fix round 1 -- the edit slot is not this screen's to delete (Critical 1), the unchanged
  // edit (Important 4), the addresses a piece is read from (Critical 2, Important 3) and what
  // else belongs to the memory (Minor 5, 6, 7)
  // --------------------------------------------------------

  /** An unsaved edit of some *other* memory, sitting in the one `edit` slot there is. */
  const ANOTHER_MEMORYS_EDIT = [
    { localId: 'other-1', kind: 'text', content: 'Half an edit of a different memory' },
    {
      localId: 'other-2',
      kind: 'photo',
      uri: 'file:///documents/capture-drafts/edit/other-2.jpg',
      capturedAt: momentAt(7, 15),
    },
  ];

  /**
   * Critical 1. `CaptureDraftStore.discard` is not a row delete: `removeHeld` also runs
   * `FileSystem.deleteAsync(slotDirectory('edit'))`, which takes the whole folder -- every
   * photograph and clip captured into that slot.
   *
   * So: memory A has an unsaved edit (opened Edit, typed, closed -- the state these very cases
   * create). The person opens Edit on memory B, changes nothing, and taps Discard changes to
   * back out. The dialog promises "The memory itself stays exactly as it was", and A's unsaved
   * edit is deleted with all of its media. Nothing of B's is in that slot; this screen never
   * wrote it. It is the twin of the case `performSave` already guards before `clearAfterSave`.
   */
  it('leaves another memory unsaved edit alone when Discard changes is confirmed unchanged', async () => {
    CaptureDraftStore.__seedEdit('entry-other', ANOTHER_MEMORYS_EDIT);

    const tree = await openEdit();
    expect(rows(tree)).toEqual(SAVED_ROWS);

    await tap(tree, 'capture-overflow-button');
    await tap(tree, 'capture-discard-button');
    const discard = Alert.alert.mock.calls[0][2].find((button) => button.style === 'destructive');
    await act(async () => {
      discard.onPress?.();
    });

    // The other memory's unsaved edit is still there, piece for piece, media and all.
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toEqual({
      id: 'edit',
      entryLocalId: 'entry-other',
      pieces: ANOTHER_MEMORYS_EDIT,
    });
    // And the person still gets what they asked for: out of here, with nothing changed.
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(updateEntry).not.toHaveBeenCalled();
  });

  /**
   * The half of the guard that the slot's own `entryLocalId` cannot cover, and the case that
   * separates the two.
   *
   * The memory is unreadable -- a locked database, not a deleted row -- so the screen shows the
   * "couldn't open this memory" banner with nothing on it. The `edit` slot meanwhile holds an
   * unsaved edit **of this very memory**, read before the failure. So "does the slot name this
   * memory?" says yes, and discarding on the strength of that alone would delete an unsaved
   * edit the person has not been shown and has had no chance to recover, media and all. What
   * says no is the other half: this screen never wrote that slot, and nothing it is displaying
   * came from it.
   */
  it('discards nothing when the memory could not be read, though the slot is this memory own', async () => {
    CaptureDraftStore.__seedEdit(ENTRY_LOCAL_ID, [
      { localId: 'd-1', kind: 'text', content: 'An unsaved edit the screen never got to show' },
      {
        localId: 'd-2',
        kind: 'photo',
        uri: 'file:///documents/capture-drafts/edit/d-2.jpg',
        capturedAt: momentAt(7, 40),
      },
    ]);
    JournalService.getEntry.mockImplementation(async () => {
      throw new Error('database is locked');
    });

    const tree = await render({ mode: 'edit', entryLocalId: ENTRY_LOCAL_ID });

    expect(textAt(tree, 'capture-capture-error')).toMatch(/couldn.t open this memory/i);
    expect(rows(tree)).toHaveLength(0);

    await tap(tree, 'capture-overflow-button');
    await tap(tree, 'capture-discard-button');
    const discard = Alert.alert.mock.calls[0][2].find((button) => button.style === 'destructive');
    await act(async () => {
      discard.onPress?.();
    });

    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit.entryLocalId).toBe(ENTRY_LOCAL_ID);
    expect(CaptureDraftStore.__slots().edit.pieces).toHaveLength(2);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  /**
   * The second half of the same guard. Having written the slot is not proof it is still ours:
   * the slot is a single row, and anything that moves it to another memory between the change
   * and the Discard leaves this screen holding a stale claim on it. Seeded here by moving the
   * slot directly, which is what `startEdit` for another memory would do.
   */
  it('discards nothing when the edit slot has moved to another memory', async () => {
    const tree = await openEdit();
    await type(tree, 'piece-note-input-1', 'Changed, so the slot was ours');
    expect(CaptureDraftStore.__slots().edit.entryLocalId).toBe(ENTRY_LOCAL_ID);

    CaptureDraftStore.__seedEdit('entry-other', ANOTHER_MEMORYS_EDIT);

    await tap(tree, 'capture-overflow-button');
    await tap(tree, 'capture-discard-button');
    const discard = Alert.alert.mock.calls[0][2].find((button) => button.style === 'destructive');
    await act(async () => {
      discard.onPress?.();
    });

    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit.entryLocalId).toBe('entry-other');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  /**
   * Important 4, and the twin hazard on the save path: Save on an edit that changed nothing
   * still saves (FR-010 says it saves straight away), and `clearAfterSave('edit')` would then
   * let go of a slot this session never wrote -- which is the same deletion as above.
   *
   * It is the case the guard at `performSave` exists for, and until now nothing drove it.
   */
  it('leaves another memory unsaved edit alone when an unchanged edit is saved', async () => {
    CaptureDraftStore.__seedEdit('entry-other', ANOTHER_MEMORYS_EDIT);

    const tree = await openEdit();
    await tap(tree, 'capture-save-button');

    // The memory is saved, exactly as FR-010 asks...
    expect(updateEntry).toHaveBeenCalledTimes(1);
    expect(updateEntry.mock.calls[0][0]).toBe(ENTRY_LOCAL_ID);
    expect(createEntry).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    // ...and the slot, which holds somebody else's unsaved edit, is untouched.
    expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();
    expect(CaptureDraftStore.__slots().edit).toEqual({
      id: 'edit',
      entryLocalId: 'entry-other',
      pieces: ANOTHER_MEMORYS_EDIT,
    });
  });

  /**
   * Critical 2. An edit must not cost a photograph the addresses it can be read from.
   *
   * Reduced to `{id, url}`, a photo item has no `localPath`, no `thumbnailUrl` and no
   * `displayUrl`, so `thumbnailSource` and `fullSizeSource` both answer null. The item still
   * has a media id, so `DatabaseService._normalizeContentBlocks` (`:413-414`) deliberately
   * leaves `thumbnailUrl` null -- "no thumbnail means none yet" -- and the tile goes to
   * `useMediaDerivative`'s poller and draws the grey "Preparing photo…" plate. Online that is
   * a flash; **offline the poller stays quiet and backs off** (`mediaStatusPoller.js:104-107`),
   * so every photograph in that memory shows the plate indefinitely. And the lost `localPath`
   * is not recoverable by any pull, so a memory that rendered instantly from the device's own
   * copy is network-dependent from the edit onward. Opening Edit and pressing Save is enough.
   *
   * The real `thumbnailSource` / `fullSizeSource` / `videoSource` are used here, not a copy of
   * their rules: they are what the tiles call.
   */
  it('keeps every address a photograph can still be read from, and queues no upload', async () => {
    const tree = await openEdit();

    await tap(tree, 'capture-save-button');

    const photo = blockOfType(blocksSent(), 'photos').media[0];

    // What the tiles ask for, through the functions they really ask it with.
    expect(thumbnailSource(photo)).not.toBeNull();
    expect(fullSizeSource(photo)).not.toBeNull();
    // The device's own copy first, so the memory still renders with no signal at all.
    expect(photo.localPath).toBe(REMOTE_PHOTO.localPath);
    expect(thumbnailSource(photo)).toBe(REMOTE_PHOTO.localPath);
    expect(photo).toEqual(
      expect.objectContaining({
        id: 'media-1',
        mediaId: 'media-1',
        url: REMOTE_PHOTO.url,
        serverUrl: REMOTE_PHOTO.serverUrl,
        thumbnailUrl: REMOTE_PHOTO.thumbnailUrl,
        displayUrl: REMOTE_PHOTO.displayUrl,
      }),
    );

    // The clip the card plays reads `localPath || serverUrl`, which is `videoSource`'s rule.
    const clip = blockOfType(blocksSent(), 'audio').media[0];
    expect(videoSource(clip)).toBe(REMOTE_CLIP.localPath);

    // ⚠ And carrying the device copy must not make either upload gate act on it. Both read a
    // server address as proof the server holds the file, so both decline -- which is why the
    // two signals may now sit on one item at all (T055/T056 gave the queue its `|| item.url`).
    mediaIn(blocksSent()).forEach((item) => {
      expect(theUploadQueueSkips(item)).toBe(true);
      expect(isUnuploadedItem(item)).toBe(false);
    });
    expect(SyncQueue.enqueue).not.toHaveBeenCalled();
    expect(SyncQueue.enqueueBatch).not.toHaveBeenCalled();
    // Nothing was copied either: media only reaches the draft folder through `addPiece`, and
    // nothing was captured here.
    expect(CaptureDraftStore.addPiece).not.toHaveBeenCalled();
  });

  /**
   * Important 3. T053/T054 landed two tasks ago to make a clip play (FR-020), and in an edit
   * every clip the memory already had read "This voice clip is unavailable" with the control
   * dead -- including clips whose file is still on this phone. `PieceList` hands `VoicePlayer`
   * the piece's `uri`, and a piece the server holds deliberately has none.
   *
   * The real `VoicePlayer` renders here, so the label and the disabled state are its own.
   */
  it('keeps an existing voice clip playable while the memory is open for editing', async () => {
    const tree = await openEdit();

    const toggle = pressable(tree, 'piece-player-2-toggle');
    expect(toggle).toBeDefined();
    expect(toggle.props.disabled).toBeFalsy();
    expect(toggle.props.accessibilityLabel).toBe('Play this voice clip');

    // The piece itself still carries no `uri`: the address it plays from is a display-only
    // field, so nothing can mistake a loaded piece for something captured here.
    await type(tree, 'piece-note-input-1', 'Changed, so there is a draft to look inside');
    const clip = CaptureDraftStore.__slots().edit.pieces[2];
    expect(clip.uri).toBeUndefined();
    expect(clip.sourceUri).toBe(REMOTE_CLIP.localPath);
  });

  /**
   * Minors 5 and 7. A block's `id` is what `ConflictResolver._mergeContentBlocks` (`:462`,
   * `:467`) keys on -- `block.id || JSON.stringify(block)` -- so an edited block and its
   * server twin would key differently and a MERGE resolution would duplicate the memory's
   * blocks. And a block that is not a piece belongs where the memory had it, not at the end.
   */
  it('keeps each block id, and a non-piece block where the memory had it', async () => {
    const tree = await openEdit({
      contentBlocks: [
        { id: 'b0', type: 'location', lat: 51.5074, lng: -0.1278, name: 'Old arcade, Bridge St' },
        { id: 'b1', type: 'photos', media: [REMOTE_PHOTO], location: ARCADE },
        { id: 'b9', type: 'something-this-app-has-never-heard-of', note: 'kept, not dropped' },
        {
          id: 'b2',
          type: 'text',
          content: 'The arcade still smells the same.',
          capturedAt: momentAt(9, 1),
          location: ARCADE,
        },
      ],
    });

    await tap(tree, 'capture-save-button');

    const sent = blocksSent();
    expect(sent.map((block) => block.type)).toEqual([
      'location',
      'photos',
      'something-this-app-has-never-heard-of',
      'text',
    ]);
    expect(sent.map((block) => block.id)).toEqual(['b0', 'b1', 'b9', 'b2']);
    // The two that are not pieces came back exactly as they were stored.
    expect(sent[0]).toEqual({
      id: 'b0',
      type: 'location',
      lat: 51.5074,
      lng: -0.1278,
      name: 'Old arcade, Bridge St',
    });
    expect(sent[2]).toEqual({
      id: 'b9',
      type: 'something-this-app-has-never-heard-of',
      note: 'kept, not dropped',
    });
  });

  /**
   * Important 4 of the whole-branch review, end to end through this screen.
   *
   * A memory that stored **two adjacent single-item `photos` blocks** -- which the web client,
   * an importer, or history can produce -- came back from an edit as *one* block carrying only
   * the first block's id. Two consequences: the grouping changed in a way nobody asked for
   * (FR-021's "today's photo groupings"), and the dropped id is the key
   * `ConflictResolver._mergeContentBlocks` uses, so a MERGE resolution could hold both copies
   * and duplicate the memory's blocks. `journalBlocks.test.js` pins the rule; this pins that an
   * edit of a real memory of that shape goes out unchanged.
   */
  it('does not merge two adjacent stored photo blocks into one, or drop the second id', async () => {
    const secondPhoto = { ...REMOTE_PHOTO, localId: 'm-photo-2', id: 'media-9', mediaId: 'media-9' };
    const tree = await openEdit({
      contentBlocks: [
        { id: 'b1', type: 'photos', media: [REMOTE_PHOTO], location: ARCADE },
        { id: 'b7', type: 'photos', media: [secondPhoto], location: ARCADE },
      ],
    });

    await tap(tree, 'capture-save-button');

    const sent = blocksSent();
    expect(sent.map((block) => block.type)).toEqual(['photos', 'photos']);
    expect(sent.map((block) => block.id)).toEqual(['b1', 'b7']);
    expect(sent.map((block) => block.media.map((item) => item.localId))).toEqual([
      ['m-photo'],
      ['m-photo-2'],
    ]);
  });

  it('keeps a grid the memory stored as one grid as one block', async () => {
    // The converse, so the split above cannot be satisfied by splitting every photograph apart.
    const secondPhoto = { ...REMOTE_PHOTO, localId: 'm-photo-2', id: 'media-9', mediaId: 'media-9' };
    const tree = await openEdit({
      contentBlocks: [
        { id: 'b1', type: 'photos', media: [REMOTE_PHOTO, secondPhoto], location: ARCADE },
      ],
    });

    await tap(tree, 'capture-save-button');

    const sent = blocksSent();
    expect(sent.map((block) => block.type)).toEqual(['photos']);
    expect(sent[0].id).toBe('b1');
    expect(sent[0].media.map((item) => item.localId)).toEqual(['m-photo', 'm-photo-2']);
  });

  /**
   * Minor 6. `SyncEngine._planEntryMedia` (`:710`) flags a photograph whose file has gone, and
   * the card reads those flags to say "Photo couldn't be uploaded". An edit that dropped them
   * would leave the card quietly claiming a photograph is fine when it can never upload.
   */
  it('keeps the flags on a photograph that never uploaded, and its local path', async () => {
    const tree = await openEdit({
      contentBlocks: [
        {
          id: 'b1',
          type: 'photos',
          media: [
            {
              localId: 'm-never-uploaded',
              localPath: 'file:///documents/media/photo-2.jpg',
              uploadFailed: true,
              missingFile: true,
              width: 3024,
              height: 4032,
              capturedAt: momentAt(8, 59),
            },
          ],
        },
      ],
    });

    await tap(tree, 'capture-save-button');

    const photo = blockOfType(blocksSent(), 'photos').media[0];
    expect(photo).toEqual(
      expect.objectContaining({
        localPath: 'file:///documents/media/photo-2.jpg',
        uploadFailed: true,
        missingFile: true,
      }),
    );
    // It has no server copy, so it is still something the upload path should pick up -- the
    // opposite of every other case here, and the reason the gates are asserted rather than a
    // field: this one must stay visible to them.
    expect(photo.id).toBeUndefined();
    expect(theUploadQueueSkips(photo)).toBe(false);
    expect(isUnuploadedItem(photo)).toBe(true);
  });
});

// ============================================================
// 067 T032 -- Date & time, Place and Delete memory on the phone's Edit memory screen
// (FR-002, FR-005, FR-007, FR-008, FR-009, FR-016, FR-017)
// ============================================================

/**
 * This is new ground for the phone: until now `CaptureScreen` could edit a memory's words,
 * photos and videos (T057/T058, the describe above) but had no way at all to change its date,
 * its place, or to delete it outright. 067 adds the three: `Date & time` opens T025's calendar
 * sheet (`CalendarSheetBody`) in `anyPastDay` mode; `Place` opens T027's `LocationPicker` full
 * screen; and Delete memory asks first and then removes the memory through the same
 * `useJournal().deleteEntry` the rest of the app already has (FR-007).
 *
 * Both pickers are mocked above, each to the real component's own contract (see each mock's own
 * comment) rather than a shape invented for this screen -- the same discipline the file's other
 * mocks already hold to.
 *
 * **A fixture decision, stated once rather than left implicit at every call site below:** the
 * saved-memory fixture (`savedEntry`) carries no date, time or place of its own by default --
 * `date: '2026-11-08'` with no explicit `datePrecision` (so `'day'` by the existing fallback),
 * no time of day and no top-level place. The cases that need one pass it as an override:
 * `time: {hour, minute}` (the same civil shape `utils/timeOfDay.js` already uses for the
 * calendar's own stepper) and `location` (the same `{lat, lng, name}` shape `LocationPicker`
 * and `JournalComposeModal` already pass around). `JournalService.getEntry` is the only thing
 * this screen asks for either, so this is purely fixture data and commits this file to nothing
 * about how `date`/`time`/`location` are actually persisted (T036/T037's own ground).
 *
 * **One edge case is decided explicitly below, not narrated and left open.** The spec's "one of
 * several photos or videos fails to upload... the memory is not saved without it unless they
 * remove it" reads, on its own, as Save refusing to proceed at all while the piece is present.
 * But an already-committed and still-passing case two describes up (`'keeps the flags on a
 * photograph that never uploaded, and its local path'`) taps Save with exactly that flag pair
 * (`uploadFailed: true, missingFile: true`) still on the piece and asserts `updateEntry` **was**
 * called -- no block, no confirmation. `missingFile: true` means the local file is gone, so
 * there is nothing left to retry, ever; and the phone's save is local-first and asynchronous
 * (no synchronous upload for Save to fail against, unlike the web's T018). So a fresh failure
 * mid-save and a flag left over from a previous one are, for this flag pair, the identical
 * state -- there is no second, stricter scenario it could additionally mean. The literal
 * "not saved without it" reading would contradict that already-pinned case outright, for the
 * same flags and the same action, so the case below pins the only answer that can agree with
 * it: Save still proceeds with the named piece present (it is *named*, which the pinned case
 * never checks, but never blocked), and a separate case pins that removing it clears the notice
 * and the piece along with it. See each case's own comment.
 */
describe('CaptureScreen: Date & time, Place and Delete memory (FR-002, FR-005, FR-007, FR-008, FR-009, FR-016, FR-017)', () => {
  // --------------------------------------------------------
  // Date & time (FR-008, FR-009)
  // --------------------------------------------------------

  it('shows Date & time with the memory\'s own value, opens the calendar in any-past-day mode, and a pick reaches Save', async () => {
    const tree = await openEdit({ date: '2026-11-08', time: { hour: 15, minute: 40 } });

    expect(textAt(tree, 'capture-date-time-value')).toBe(
      `${formatPeriodDate('2026-11-08', 'day')} · ${formatTimeOfDay(15, 40)}`,
    );

    await tap(tree, 'capture-date-time-row');

    expect(has(tree, 'calendar-sheet-mock')).toBe(true);
    const props = calendarSheetModule.__props();
    // FR-008: any day up to today, never a day after it -- `anyPastDay` is `CalendarSheetBody`'s
    // own name for exactly that rule (see its header).
    expect(props.anyPastDay).toBe(true);
    expect(props.picked).toEqual({ kind: 'day', date: '2026-11-08' });
    expect(props.time).toEqual({ hour: 15, minute: 40 });
    // Round-2 review fix: Month and Year tabs would otherwise show for a precision this row
    // never asks for -- `handleCalendarPick` only ever acts on a `'day'` pick, so an offered
    // Month or Year tap would be a visible control that silently discards its own result
    // (FR-009 is "any day, never a precision change").
    expect(props.views).toEqual(['date']);
    // Round-2 review fix: `CalendarSheetBody` wraps itself in its own native `Modal`
    // unconditionally, which on a real device presents in its own native layer outside the
    // normal view hierarchy -- a sibling control next to it, however styled, cannot be reached.
    // This screen's own Done is therefore passed as `dateFooter` and drawn *inside* whatever
    // `CalendarSheetBody` provides (its own Modal here), not rendered as this screen's sibling --
    // proven structurally by reading it back off the real prop the mock also renders from,
    // rather than only off the tree, which a misplaced sibling could satisfy just as well.
    expect(props.dateFooter).toBeTruthy();
    expect(pressable(tree, 'capture-date-done-button')).toBeDefined();

    await tap(tree, 'calendar-sheet-pick-day');
    await tap(tree, 'calendar-sheet-pick-time');

    // FR-008: picking a day must not open that day's memories -- there is nowhere here it could
    // navigate to even by mistake, since this screen owns the whole picking surface.
    expect(navigation.navigate).not.toHaveBeenCalled();

    await tap(tree, 'capture-date-done-button');

    // Back on Edit memory (FR-002's "full screens that return to Edit memory"), with the new
    // value already showing -- a tap on this calendar takes effect at once (`CalendarSheetBody`'s
    // own design), Done is only how the full screen is left.
    expect(has(tree, 'calendar-sheet-mock')).toBe(false);
    expect(textAt(tree, 'capture-date-time-value')).toBe(
      `${formatPeriodDate('2026-12-01', 'day')} · ${formatTimeOfDay(10, 15)}`,
    );
    expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');

    await tap(tree, 'capture-save-button');

    expect(updateEntry).toHaveBeenCalledTimes(1);
    expect(updateEntry.mock.calls[0][1]).toMatchObject({
      date: '2026-12-01',
      datePrecision: 'day',
      time: { hour: 10, minute: 15 },
    });
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('location');
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('clearLocation');
    expect(createEntry).not.toHaveBeenCalled();
  });

  it('keeps a month-only memory\'s precision when the calendar is opened and closed without a pick (FR-009)', async () => {
    const tree = await openEdit({ date: '2026-03-01', datePrecision: 'month', time: null });

    expect(textAt(tree, 'capture-date-time-value')).toBe(formatPeriodDate('2026-03-01', 'month'));

    await tap(tree, 'capture-date-time-row');
    await tap(tree, 'capture-date-done-button'); // left without picking a day

    expect(textAt(tree, 'capture-date-time-value')).toBe(formatPeriodDate('2026-03-01', 'month'));
    // Nothing has changed, so there is nothing kept to say so about (the same rule the status
    // line already holds to for an untouched piece edit).
    expect(has(tree, 'capture-status-line')).toBe(false);

    await tap(tree, 'capture-save-button');

    // FR-009: a month-only memory keeps its precision *unless a day is picked* -- none was, so
    // neither field travels, exactly as an untouched edit sends neither visibility nor sharedWith.
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('date');
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('datePrecision');
  });

  // --------------------------------------------------------
  // Place (FR-010-shaped, scoped here to FR-002's row and FR-016)
  // --------------------------------------------------------

  it('shows Place with the memory\'s own value, opens the picker full screen, and a pick reaches Save', async () => {
    const tree = await openEdit({ location: ARCADE });

    expect(textAt(tree, 'capture-place-value')).toBe('Old arcade, Bridge St');

    await tap(tree, 'capture-place-row');

    expect(has(tree, 'location-picker-mock')).toBe(true);
    const props = locationPickerModule.__props();
    expect(props.fullScreen).toBe(true);
    expect(props.initialLocation).toEqual(
      expect.objectContaining({ lat: ARCADE.lat, lng: ARCADE.lng, name: ARCADE.name }),
    );
    // 067: the real access token, from `useAuth()` -- `places/name` 401s without one, which
    // is what used to blank the name field on every tap instead of filling it in.
    expect(props.accessToken).toBe('test-access-token-1');

    await tap(tree, 'location-picker-select');

    expect(has(tree, 'location-picker-mock')).toBe(false);
    expect(textAt(tree, 'capture-place-value')).toBe('Eiffel Tower');
    expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');

    await tap(tree, 'capture-save-button');

    expect(updateEntry.mock.calls[0][1]).toMatchObject({
      location: { lat: 48.8566, lng: 2.3522, name: 'Eiffel Tower' },
    });
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('date');
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('datePrecision');
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('clearLocation');
  });

  it('sends clearLocation when Remove place is chosen, and only when the place actually changed', async () => {
    const tree = await openEdit({ location: ARCADE });

    await tap(tree, 'capture-place-row');
    await tap(tree, 'location-picker-remove');

    expect(textAt(tree, 'capture-place-value')).toBe('No place');

    await tap(tree, 'capture-save-button');

    expect(updateEntry.mock.calls[0][1]).toMatchObject({ clearLocation: true });
    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('location');
  });

  it('sends neither date, time nor place when nothing about them changed', async () => {
    const tree = await openEdit({ date: '2026-11-08', time: { hour: 15, minute: 40 }, location: ARCADE });

    // A change elsewhere (an ordinary content edit) is enough to reach Save, with Date & time
    // and Place left exactly as the memory already had them.
    await tap(tree, 'capture-type-button');
    await tap(tree, 'capture-save-button');

    const sent = updateEntry.mock.calls[0][1];
    expect(sent).not.toHaveProperty('date');
    expect(sent).not.toHaveProperty('datePrecision');
    expect(sent).not.toHaveProperty('time');
    expect(sent).not.toHaveProperty('location');
    expect(sent).not.toHaveProperty('clearLocation');
    expect(Object.keys(sent)).toEqual(['contentBlocks']);
  });

  // --------------------------------------------------------
  // The per-piece "No place" line (FR-016)
  // --------------------------------------------------------

  it('hides the per-piece "No place" line, but keeps showing a piece\'s own real place', async () => {
    const tree = await openEdit();

    // The photo and the note each carry the memory's own place (SAVED_BLOCKS/ARCADE).
    expect(textAt(tree, 'piece-place-0')).toBe('Old arcade, Bridge St');
    expect(textAt(tree, 'piece-place-1')).toBe('Old arcade, Bridge St');
    // The clip carries none -- outside Edit memory that reads "No place"
    // (`PieceList.placeLabel`); FR-016 says this screen must not say so.
    expect(textAt(tree, 'piece-place-2')).toBeFalsy();
  });

  // --------------------------------------------------------
  // Delete memory (FR-002, FR-007)
  // --------------------------------------------------------

  it('asks before deleting the memory, and deletes only once confirmed', async () => {
    const tree = await openEdit();

    await tap(tree, 'capture-delete-button');

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const [title, , buttons] = Alert.alert.mock.calls[0];
    expect(title).toMatch(/delete.*memory/i);
    expect(deleteEntry).not.toHaveBeenCalled();

    const keepIt = buttons.find((button) => button.style === 'cancel');
    await act(async () => {
      keepIt.onPress?.();
    });
    expect(deleteEntry).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();

    await tap(tree, 'capture-delete-button');
    const confirmed = Alert.alert.mock.calls[1][2].find((button) => button.style === 'destructive');
    await act(async () => {
      confirmed.onPress();
    });

    expect(deleteEntry).toHaveBeenCalledWith(ENTRY_LOCAL_ID);
    expect(updateEntry).not.toHaveBeenCalled();
    expect(createEntry).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('disables Save, and still offers Delete memory, when the memory has nothing left to save', async () => {
    // Only the carried `location` block -- no words, photo, video or recording (FR-006).
    const tree = await openEdit({ contentBlocks: [SAVED_BLOCKS[3]] });

    expect(rows(tree)).toHaveLength(0);
    expect(pressable(tree, 'capture-save-button').props.disabled).toBe(true);
    expect(pressable(tree, 'capture-delete-button')).toBeDefined();
  });

  // --------------------------------------------------------
  // Cancel changes nothing (FR-002)
  // --------------------------------------------------------

  it('Cancel leaves the memory exactly as it was, after changing date, time and place', async () => {
    const tree = await openEdit({ date: '2026-11-08', time: { hour: 15, minute: 40 }, location: ARCADE });

    await tap(tree, 'capture-date-time-row');
    await tap(tree, 'calendar-sheet-pick-day');
    await tap(tree, 'calendar-sheet-pick-time');
    await tap(tree, 'capture-date-done-button');

    await tap(tree, 'capture-place-row');
    await tap(tree, 'location-picker-remove');

    expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');

    await tap(tree, 'capture-close-button');

    expect(updateEntry).not.toHaveBeenCalled();
    expect(createEntry).not.toHaveBeenCalled();
    expect(deleteEntry).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  // --------------------------------------------------------
  // "Add more words" marks new words as added later (FR-005)
  // --------------------------------------------------------

  it('marks a note typed in edit mode as added later, and leaves a corrected original note alone (FR-005)', async () => {
    const tree = await openEdit();

    await tap(tree, 'capture-type-button');

    const draft = CaptureDraftStore.__slots().edit;
    const added = draft.pieces[draft.pieces.length - 1];
    expect(added.kind).toBe('text');
    expect(added.addedLater).toBe(true);

    // Correcting the ORIGINAL note (row 1, already in the memory) is an ordinary edit and must
    // not be marked as added later.
    await type(tree, 'piece-note-input-1', 'The arcade still smells the same, corrected.');
    const corrected = CaptureDraftStore.__slots().edit.pieces[1];
    expect(corrected.addedLater).toBeFalsy();
  });

  // --------------------------------------------------------
  // A failed save keeps the new fields too (FR-017)
  // --------------------------------------------------------

  it('keeps a changed date, time and place on a failed save, and says it failed', async () => {
    updateEntry.mockImplementation(async () => {
      throw new Error('disk full');
    });
    const tree = await openEdit({ date: '2026-11-08', time: { hour: 15, minute: 40 }, location: ARCADE });

    await tap(tree, 'capture-date-time-row');
    await tap(tree, 'calendar-sheet-pick-day');
    await tap(tree, 'capture-date-done-button');

    await tap(tree, 'capture-place-row');
    await tap(tree, 'location-picker-select');

    await tap(tree, 'capture-save-button');

    expect(textAt(tree, 'capture-save-error')).toMatch(/couldn.t save/i);
    expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);
    expect(navigation.goBack).not.toHaveBeenCalled();
    // What was changed is still showing -- not reverted to the memory's old date and place.
    expect(textAt(tree, 'capture-date-time-value')).toBe(
      `${formatPeriodDate('2026-12-01', 'day')} · ${formatTimeOfDay(15, 40)}`,
    );
    expect(textAt(tree, 'capture-place-value')).toBe('Eiffel Tower');
  });

  // --------------------------------------------------------
  // A piece that failed to upload is named (edge case; see this describe's own header)
  // --------------------------------------------------------

  /**
   * The piece this fixture carries (`uploadFailed: true, missingFile: true`) is the exact
   * combination the prior feature's own pinned case already saves without any block --
   * `'keeps the flags on a photograph that never uploaded, and its local path'`, a few describes
   * up, taps `capture-save-button` with this same flag pair still on the piece and asserts
   * `updateEntry` **was** called. `missingFile: true` means the local file is gone -- there is
   * nothing left to retry, ever -- so a fresh failure during *this* save and a flag left over
   * from a previous one are, for this flag pair, the same state. The phone's save is
   * local-first and asynchronous (no synchronous upload for Save to fail against, unlike the
   * web's T018); there is no second, stricter scenario this combination could additionally mean.
   *
   * So this is the decisive case the spec's edge case is actually about, and it has to agree
   * with that pinned one rather than narrate a choice beside it: tapping Save while the named
   * piece is still present and unremoved **still saves** (b), naming the failure rather than
   * blocking it. A version of this case that instead asserted `updateEntry` was *not* called
   * would contradict the already-pinned test above outright, for the identical flag pair and the
   * identical action.
   */
  it('names a piece that failed to upload, and still saves with it present (consistent with the pinned case above)', async () => {
    const tree = await openEdit({
      contentBlocks: [
        {
          id: 'b1',
          type: 'photos',
          media: [
            {
              localId: 'm-broken',
              localPath: 'file:///documents/media/broken.jpg',
              uploadFailed: true,
              missingFile: true,
              width: 100,
              height: 100,
              capturedAt: momentAt(8, 10),
            },
          ],
        },
        { id: 'b2', type: 'text', content: 'Still a good day', capturedAt: momentAt(8, 20) },
      ],
    });

    // Named, not only flagged: the person can tell *which* piece is the problem.
    expect(textAt(tree, 'capture-upload-failed-banner')).toMatch(/photo/i);

    // The decisive moment: Save, with the broken piece still part of the memory and nobody
    // having removed it.
    await tap(tree, 'capture-save-button');

    expect(updateEntry).toHaveBeenCalledTimes(1);
    const photo = blockOfType(blocksSent(), 'photos').media[0];
    expect(photo).toEqual(
      expect.objectContaining({
        localPath: 'file:///documents/media/broken.jpg',
        uploadFailed: true,
        missingFile: true,
      }),
    );
  });

  it('clears the notice when the failed piece is removed, and still saves', async () => {
    const tree = await openEdit({
      contentBlocks: [
        {
          id: 'b1',
          type: 'photos',
          media: [
            {
              localId: 'm-broken',
              localPath: 'file:///documents/media/broken.jpg',
              uploadFailed: true,
              missingFile: true,
              width: 100,
              height: 100,
              capturedAt: momentAt(8, 10),
            },
          ],
        },
        { id: 'b2', type: 'text', content: 'Still a good day', capturedAt: momentAt(8, 20) },
      ],
    });

    expect(textAt(tree, 'capture-upload-failed-banner')).toMatch(/photo/i);

    await tap(tree, 'piece-remove-0');
    const confirmed = Alert.alert.mock.calls[Alert.alert.mock.calls.length - 1][2]
      .find((button) => button.style === 'destructive');
    await act(async () => {
      confirmed.onPress();
    });

    expect(has(tree, 'capture-upload-failed-banner')).toBe(false);

    await tap(tree, 'capture-save-button');
    expect(updateEntry).toHaveBeenCalledTimes(1);
    // The broken piece went with the removal, not just the banner.
    expect(blockOfType(blocksSent(), 'photos')).toBeUndefined();
  });
});

// ============================================================
// T072 -- Phase 9: a piece can be taken back out (FR-036, and FR-005, FR-007, FR-012,
// FR-013, FR-017, FR-018)
// ============================================================

/**
 * **Remove, on every row.** Added during the build on the owner's answer to question 013-Q1,
 * option B: *"Build it now. Each piece gets a remove control, and removing one makes the edit
 * unsaved like any other change."* `CaptureDraftStore.removePiece` was written and unit-tested
 * in T016/T017 and has had no caller; these cases are the caller.
 *
 * The row's own half -- that there is a control, what it is labelled, and that the last
 * remaining piece has none -- is `PieceList.test.js`. What is pinned here is everything the
 * screen decides:
 *
 *   - **it asks first, and a declined question does nothing at all**: no `removePiece`, no
 *     list change, and in an edit no draft either -- a cancelled removal is not a change, so
 *     it must not be what makes an edit unsaved (FR-013);
 *   - **which of the three bodies that question carries**, which is the subtle half of FR-036
 *     and the reason the three are pinned a case each rather than together. Nothing brings a
 *     piece *this phone captured* back, and a piece *the memory already holds* is not changed
 *     until Save -- so one wording cannot be true of both, and the contract fixes the precedence:
 *     **origin wins over kind**. A photograph the memory already holds must not be told it is
 *     about to be deleted from the phone, and a note must not be promised the deletion of
 *     media it does not have. Both are decided from the **piece's own fields** and never from
 *     the row's index or the screen's mode -- an edit holds both kinds of piece at once, which
 *     is what the two "both kinds in one edit" cases prove. The first body turns on the
 *     `fromSavedMemory` mark the screen stamps on every piece it loads, because the fields that
 *     were already there are media-only and a **note** the memory holds carries none of them;
 *     the second turns on the store's own `ownsMedia`, reproduced below;
 *   - **what a confirmed removal does**: `removePiece(slot, localId)` once, that row gone, the
 *     rest in the order they were captured (FR-005), the unsaved memory no longer listing it
 *     (FR-012), the new-memory status line following the count, and in an edit the first
 *     change -- the edit started *before* the removal, and the line reading "Changes kept"
 *     (FR-013) -- with Save then updating that same memory and never making a second one
 *     (FR-018);
 *   - **a removal that could not be recorded keeps the row and says so** (FR-017). A row that
 *     vanished from the screen but not from the draft would come back on the next open, which
 *     is the one outcome worse than a refusal;
 *   - **a removal while a recording runs is allowed and does not stop it** (FR-007). Unlike
 *     *playing* a clip, removing one touches no audio session -- so the control is live, and
 *     the recording is still running afterwards and still produces its clip.
 *
 * What is deliberately not here: the file the store deletes (and the file it refuses to
 * delete, and the one that will not delete and is logged rather than reported) belongs to
 * `CaptureDraftStore` and is its own file's tests.
 */
describe('CaptureScreen: Remove takes a piece back out (FR-036)', () => {
  /**
   * The three bodies, exactly as `contracts/ui-contract.md` words them, in the contract's own
   * precedence order. Spelled out as constants because *which* of the three a piece gets is
   * the whole of this requirement: a case that matched loosely would pass on two of them.
   */
  const ALREADY_IN_THE_MEMORY =
    'It is taken out of this memory when you save. Nothing is deleted from this phone.';
  const CAPTURED_WITH_MEDIA =
    'It is taken out of this memory, and its photo, video or recording is deleted from this ' +
    'phone. This cannot be undone.';
  const A_NOTE = 'It is taken out of this memory. This cannot be undone.';

  /**
   * `CaptureDraftStore.ownsMedia` (`CaptureDraftStore.js:168`), written as the store writes it:
   *
   *     !!piece?.uri && !piece.remote && piece.uri.startsWith(slotDirectory(slot))
   *
   * It is the real predicate for "this store copied the file, so this store is the one to
   * delete it", which is what the **second** body turns on -- and what every fixture below is
   * checked against, so the cases are judged by the rule the production code uses and not by a
   * paraphrase of it. (The first body turns on `fromSavedMemory`; see the edit describe.)
   */
  const theStoreOwnsTheFile = (slot, piece) =>
    !!piece?.uri && !piece.remote && piece.uri.startsWith(CaptureDraftStore.slotDirectory(slot));

  /**
   * The question just asked, as `Alert.alert` received it.
   *
   * It asserts that one was asked rather than letting the caller's destructuring throw: a
   * `TypeError` reads like a broken test, and "no confirmation was shown" is a finding.
   */
  const lastAsked = () => {
    expect(Alert.alert).toHaveBeenCalled();
    return Alert.alert.mock.calls[Alert.alert.mock.calls.length - 1];
  };

  /**
   * The two buttons, in order, by text and by style. Matched as a whole rather than found by
   * style: a third button, or Remove sitting before Keep it -- which on iOS puts a destructive
   * action where the cancel is expected -- would pass any `find` on `style` alone.
   */
  const expectTheTwoButtons = () => {
    // Asserted before it is walked, for the reason `lastAsked` asserts: an alert raised with no
    // buttons at all is a finding, not a broken test.
    expect(lastAsked()[2]).toBeDefined();
    expect(lastAsked()[2].map((button) => [button.text, button.style])).toEqual([
      ['Keep it', 'cancel'],
      ['Remove', 'destructive'],
    ]);
  };

  /** Keep it -- the cancel button, which must be there and must do nothing. */
  const keepIt = async () => {
    const [, , buttons] = lastAsked();
    const keep = buttons.find((button) => button.style === 'cancel');
    expect(keep).toBeDefined();
    expect(keep.text).toBe('Keep it');
    await act(async () => {
      keep.onPress?.();
    });
  };

  /** Remove -- the destructive button. */
  const confirmRemoval = async () => {
    const [, , buttons] = lastAsked();
    const remove = buttons.find((button) => button.style === 'destructive');
    expect(remove).toBeDefined();
    expect(remove.text).toBe('Remove');
    await act(async () => {
      remove.onPress?.();
    });
  };

  /** Every row's kind, in order: the times of a new memory's pieces are "now". */
  const kinds = (tree) => rows(tree).map((row) => row.split(' | ')[0]);

  /** What one slot's draft lists, by `localId`. */
  const listed = (slot) =>
    (CaptureDraftStore.__slots()[slot]?.pieces ?? []).map((piece) => piece.localId);

  /**
   * The failure that reaches the person, pinned as a whole sentence. Matched rather than
   * compared only so the curly apostrophe in "Couldn't" cannot be the thing that fails.
   */
  const COULD_NOT_REMOVE = /^Couldn.t remove that piece — it is still part of this memory\.$/;

  // --------------------------------------------------------
  // A new memory
  // --------------------------------------------------------

  describe('a new memory', () => {
    /** A note with words in it and a photograph after it: two pieces, so Remove is offered. */
    const noteThenPhoto = async () => {
      const tree = await render();
      await tap(tree, 'capture-type-button');
      await type(tree, 'piece-note-input-0', 'Rain on the bus window');
      await tap(tree, 'capture-camera-button');
      await tap(tree, 'camera-photo-button');
      await tap(tree, 'camera-done-button');
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      return tree;
    };

    it('asks before it removes anything, and a declined question removes nothing', async () => {
      const tree = await noteThenPhoto();

      await tap(tree, 'piece-remove-0');

      // Asked, not done.
      expect(Alert.alert).toHaveBeenCalledTimes(1);
      expect(lastAsked()[0]).toBe('Remove this Note?');
      expectTheTwoButtons();
      expect(CaptureDraftStore.removePiece).not.toHaveBeenCalled();

      await keepIt();

      expect(CaptureDraftStore.removePiece).not.toHaveBeenCalled();
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
      expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 2 pieces');
      expect(listed('new')).toHaveLength(2);
    });

    /**
     * The second body. This photograph is one this phone captured in this session: the store
     * copied it into the slot's folder, so the store is the one that deletes it, and nothing
     * brings it back. The fixture is checked against the store's own `ownsMedia` first, because
     * a piece that failed that test would get this body for the wrong reason.
     */
    it('tells a captured photograph that its file goes with it, and cannot be undone', async () => {
      const tree = await noteThenPhoto();

      const photo = CaptureDraftStore.__slots().new.pieces[1];
      expect(photo.kind).toBe('photo');
      expect(theStoreOwnsTheFile('new', photo)).toBe(true);

      await tap(tree, 'piece-remove-1');

      const [title, body] = lastAsked();
      expect(title).toBe('Remove this Photo?');
      expect(body).toBe(CAPTURED_WITH_MEDIA);
    });

    /**
     * The third. A note has no media, and promising to delete one is a promise about something
     * that does not exist -- so this body says only that the piece goes.
     */
    it('tells a note only that it goes, because it has no media to delete', async () => {
      const tree = await noteThenPhoto();

      const note = CaptureDraftStore.__slots().new.pieces[0];
      expect(note.kind).toBe('text');
      expect(note.uri).toBeUndefined();
      expect(theStoreOwnsTheFile('new', note)).toBe(false);
      // Nothing in a new memory was loaded out of a saved one, so the first body's mark is on
      // nothing here -- this is the third body's own case, uncontested.
      expect(note.fromSavedMemory).toBeUndefined();

      await tap(tree, 'piece-remove-0');

      const [title, body] = lastAsked();
      expect(title).toBe('Remove this Note?');
      expect(body).toBe(A_NOTE);
      // Not the captured-media body: there is no photo, video or recording to delete here.
      expect(body).not.toMatch(/deleted from this phone/i);
    });

    /**
     * US4-4's shape in a new memory: three pieces, the **second** removed, and the other two
     * keeping their order. Nothing is renumbered or re-sorted -- the list order *is* the
     * capture order (FR-005) -- and the unsaved memory on the phone no longer lists the piece
     * either (FR-012), which is what stops it coming back on the next open.
     */
    it('removes the piece asked for, keeps the rest in order, and counts down', async () => {
      const tree = await render();
      await tap(tree, 'capture-type-button');
      await type(tree, 'piece-note-input-0', 'Rain on the bus window');
      await tap(tree, 'voice-record-button');
      await tap(tree, 'voice-stop-button');
      await tap(tree, 'capture-camera-button');
      await tap(tree, 'camera-photo-button');
      await tap(tree, 'camera-done-button');

      expect(kinds(tree)).toEqual(['Note', 'Voice clip', 'Photo']);
      expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 3 pieces');
      const [noteId, clipId, photoId] = listed('new');

      await tap(tree, 'piece-remove-1');
      await confirmRemoval();

      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledWith('new', clipId);
      // The clip is gone and the two around it have closed up in their own order.
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
      expect(nodeAt(tree, 'piece-photo-1')).toBeDefined();
      expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 2 pieces');
      // And the unsaved memory kept on the phone agrees (FR-012).
      expect(listed('new')).toEqual([noteId, photoId]);
    });

    /**
     * FR-017 on this screen, and FR-036's one explicit failure: if the removal cannot be
     * **recorded**, the row stays and the failure is said. A row that vanished from the screen
     * but not from the draft would come back on the next open, so a refusal is the better of
     * the two outcomes -- and a silent one is not on the list at all.
     */
    it('keeps the row and says so when the removal cannot be recorded', async () => {
      const tree = await noteThenPhoto();
      const before = listed('new');
      CaptureDraftStore.removePiece.mockImplementation(async () => {
        throw new Error('the draft could not be written');
      });

      await tap(tree, 'piece-remove-0');
      await confirmRemoval();

      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(textAt(tree, 'capture-capture-error')).toMatch(COULD_NOT_REMOVE);
      // Still part of this memory, exactly as the message says: on screen, with its words, and
      // in the draft.
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      expect(valueAt(tree, 'piece-note-input-0')).toBe('Rain on the bus window');
      expect(listed('new')).toEqual(before);
    });

    /**
     * The recovery from the case above, which is the likely next thing a person does: Remove,
     * the write fails, the banner says the piece is still part of this memory -- and they tap
     * Remove again, and this time it works.
     *
     * **The banner has to go when it does.** Left up, it is a sentence saying a piece is still
     * part of the memory, beside a list that no longer shows it: the screen contradicting
     * itself about the one thing the person just did. It is also the file's own idiom --
     * `addCapturedPiece` clears the transient banner on a success and keeps only
     * `TEXT_NOT_KEPT_MESSAGE`, which is about something else entirely -- and without this a
     * capture that had nothing to do with the removal would clear it while the retry that
     * actually fixed it would not.
     *
     * Added at the independent review's direction (T073 review, Important 1): T072 had no
     * fail-then-retry case, which is why a green suite was not evidence against it.
     */
    it('takes the failure down once the removal it was about has gone through', async () => {
      const tree = await noteThenPhoto();
      const [noteId, photoId] = listed('new');
      // Once, so the second attempt runs the stand-in's real behaviour -- a retry, not a
      // different test.
      CaptureDraftStore.removePiece.mockImplementationOnce(async () => {
        throw new Error('the draft could not be written');
      });

      await tap(tree, 'piece-remove-0');
      await confirmRemoval();

      expect(textAt(tree, 'capture-capture-error')).toMatch(COULD_NOT_REMOVE);
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      expect(listed('new')).toEqual([noteId, photoId]);

      // The same control, the same piece, a second time.
      await tap(tree, 'piece-remove-0');
      await confirmRemoval();

      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(2);
      expect(kinds(tree)).toEqual(['Photo']);
      expect(listed('new')).toEqual([photoId]);
      // The sentence is no longer true of anything, so it is no longer on screen.
      expect(has(tree, 'capture-capture-error')).toBe(false);
      expect(textAt(tree, 'capture-status-line')).toBe('Draft kept · 1 piece');
    });

    /**
     * The other side of the case above, and the limit of it: a removal clears **its own**
     * failure and nothing else.
     *
     * A capture that was lost -- "That voice clip wasn't saved, so it hasn't been added to this
     * memory" -- is a fact about something that is not here, and removing a note says nothing
     * about it. `addCapturedPiece` may clear that message because the row it just added *is*
     * the evidence the retry worked; a removal has no such evidence to offer, and taking the
     * warning down would be the screen quietly forgetting a piece somebody lost.
     *
     * Added at the whole-branch review's direction (Phase 9 review, Minor 3).
     */
    it('leaves a failed capture\'s message alone, because a removal says nothing about it', async () => {
      const tree = await noteThenPhoto();

      await act(async () => {
        voiceBar.__props().onCaptureFailed({
          reason: 'no-file',
          error: null,
          capturedAt: momentAt(9, 20),
          duration: 12,
        });
      });
      const lostTheClip = textAt(tree, 'capture-capture-error');
      expect(lostTheClip).toMatch(/voice clip/i);

      await tap(tree, 'piece-remove-0');
      await confirmRemoval();

      // The removal happened...
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(kinds(tree)).toEqual(['Photo']);
      // ...and the clip nobody managed to keep is still being reported, word for word.
      expect(textAt(tree, 'capture-capture-error')).toBe(lostTheClip);
    });

    /**
     * The invariant the last-remaining rule exists for, defended where it is decided rather
     * than only where it is drawn: **a removal may never empty the memory.** `canRemove` is
     * computed at render, so with two pieces both rows carry a control -- and two confirmations
     * answered in the same moment, before either removal has reached a render, would take both
     * pieces and leave a memory of nothing, which cannot be saved and which Save is disabled
     * for.
     *
     * Both questions are opened and then both answered inside one `act`, which is the window a
     * modal `Alert` makes narrow in practice and does not close in principle.
     *
     * Added at the whole-branch review's direction (Phase 9 review, Minor 2).
     */
    it('never empties the memory, even if two removals are confirmed in the same moment', async () => {
      const tree = await noteThenPhoto();
      const [noteId, photoId] = listed('new');

      await tap(tree, 'piece-remove-0');
      const takeTheNote = lastAsked()[2].find((button) => button.style === 'destructive');
      await tap(tree, 'piece-remove-1');
      const takeThePhoto = lastAsked()[2].find((button) => button.style === 'destructive');

      await act(async () => {
        takeTheNote.onPress();
        takeThePhoto.onPress();
      });

      // One of them went through -- the first -- and the other was refused rather than
      // emptying the memory.
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledWith('new', noteId);
      expect(kinds(tree)).toEqual(['Photo']);
      expect(listed('new')).toEqual([photoId]);
      // And the memory can still be saved, which is the whole point of the rule.
      expect(pressable(tree, 'capture-save-button').props.disabled).toBe(false);
    });

    /**
     * FR-007. Playing a clip would end a running recording -- it asks the one shared audio
     * session for `allowsRecording: false` -- which is why the player's control is deadened
     * while the bar is recording. Removing touches no audio session, so it is **allowed**: the
     * control is live, the removal happens, and the recording is still running afterwards and
     * still hands over its clip. That last part is the real evidence: a recorder that had been
     * torn down would produce nothing.
     */
    it('allows a removal while a recording runs, and the recording carries on', async () => {
      const tree = await noteThenPhoto();

      await tap(tree, 'voice-record-button');
      expect(has(tree, 'voice-recorder-bar')).toBe(true);
      const control = pressable(tree, 'piece-remove-0');
      expect(control).toBeDefined();
      expect(control.props.disabled).toBeFalsy();

      await tap(tree, 'piece-remove-0');
      await confirmRemoval();

      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(kinds(tree)).toEqual(['Photo']);
      // The bar is still recording, in the same element it started in: a remount would have
      // taken the recorder, the elapsed time and the audio session with it.
      expect(has(tree, 'voice-recorder-bar')).toBe(true);
      expect(pressable(tree, 'voice-stop-button')).toBeDefined();
      expect(voiceBar.__mounts()).toBe(1);

      // And the clip it was recording all along is kept.
      await tap(tree, 'voice-stop-button');
      expect(kinds(tree)).toEqual(['Photo', 'Voice clip']);
      expect(CaptureDraftStore.addPiece.mock.calls.at(-1)[1].kind).toBe('audio');
    });
  });

  // --------------------------------------------------------
  // An edit
  // --------------------------------------------------------

  describe('an edit', () => {
    /**
     * The same one memory as T057's describe, from the shared fixture at file scope:
     * `REMOTE_PHOTO` (a photograph the server holds, every address included), the note in the
     * middle of the memory rather than at the top of it, `REMOTE_CLIP`, and the `location`
     * block the old composer appends -- which is not a piece, is read by `JournalEntryDetail`
     * as where the memory happened, and must still be there, in its place, after a piece has
     * been removed.
     *
     * The one thing these cases want that `openEdit` does not do is to check the memory really
     * opened with its three rows before a removal is made against them, so that a case about
     * removing the second piece cannot pass against a screen that showed something else.
     */
    const openEditShowingItsRows = async () => {
      const tree = await openEdit();
      expect(rows(tree)).toEqual(SAVED_ROWS);
      return tree;
    };

    /** The memory's pieces as the screen read them, which is what `startEdit` is given. */
    const piecesAsRead = () => CaptureDraftStore.startEdit.mock.calls[0][1];

    /**
     * Nothing on the wire carries the mark -- not a block, not a media item, not anything
     * nested inside one. The absence *is* the assertion, so it is checked field by field and
     * then over the whole payload as JSON, which also catches a shape nobody predicted.
     */
    const expectNoCarrierIn = (blocks) => {
      blocks.forEach((block) => {
        expect(block.fromSavedMemory).toBeUndefined();
        (Array.isArray(block.media) ? block.media : []).forEach((item) => {
          expect(item.fromSavedMemory).toBeUndefined();
        });
      });
      expect(JSON.stringify(blocks)).not.toMatch(/fromSavedMemory/);
    };

    /**
     * What the first confirm body is allowed to turn on, pinned in one place.
     *
     * Half of it is a fixture guard, and the reason it is a case of its own: this memory's
     * pieces must really be pieces **the store owns no file of**, because a fixture that
     * accidentally carried a `uri` inside the slot's folder would send the photograph down the
     * second body's branch and the cases below would pass or fail for a reason that has nothing
     * to do with the screen.
     *
     * The other half is the mark itself. `remote`, `savedItem` and `sourceUri` are **media
     * only**, so a note rebuilt from a stored text block carries none of them and is
     * indistinguishable from one just typed -- and `blockId` is written only where the stored
     * block had an id, so it is nearly but not quite the same predicate. So the screen stamps
     * `fromSavedMemory: true` on everything its two piece builders build, unconditionally, and
     * that is what the first body reads. It has to sit **on the piece**: the `edit` slot is
     * persisted, and an unfinished edit reopened after a force-close is restored from the draft
     * row with no entry to re-derive anything from.
     */
    it('stamps every piece it loads with fromSavedMemory, and owns no file of any of them', async () => {
      const tree = await openEditShowingItsRows();

      // Something changed, so there is a draft to look inside.
      await type(tree, 'piece-note-input-1', 'Changed, so there is a draft to look inside');
      const [photo, note, clip] = CaptureDraftStore.__slots().edit.pieces;

      expect(photo.remote).toEqual({ id: 'media-1', url: REMOTE_PHOTO.url });
      expect(photo.uri).toBeUndefined();
      expect(photo.sourceUri).toBe(REMOTE_PHOTO.localPath);
      expect(theStoreOwnsTheFile('edit', photo)).toBe(false);

      expect(clip.remote).toEqual({ id: 'media-2', url: REMOTE_CLIP.url });
      expect(clip.uri).toBeUndefined();
      expect(theStoreOwnsTheFile('edit', clip)).toBe(false);

      // The note is a piece of the memory too, and carries no media of any kind -- which is
      // exactly why none of the three fields above can identify it.
      expect(note.kind).toBe('text');
      expect(note.uri).toBeUndefined();
      expect(note.remote).toBeUndefined();
      expect(note.sourceUri).toBeUndefined();

      // So the mark the first confirm body turns on is `fromSavedMemory`, stamped by both of
      // the screen's piece builders on everything they build -- the media pieces and the note
      // alike (`contracts/ui-contract.md` case 1, `data-model.md`'s Piece table).
      expect(photo.fromSavedMemory).toBe(true);
      expect(note.fromSavedMemory).toBe(true);
      expect(clip.fromSavedMemory).toBe(true);

      // And it is a mark of origin, not of mode: a piece captured into this same edit does not
      // carry it. Without this half the stamp could be true of everything and still pass.
      await tap(tree, 'capture-camera-button');
      await tap(tree, 'camera-photo-button');
      await tap(tree, 'camera-done-button');
      const captured = CaptureDraftStore.__slots().edit.pieces[3];
      expect(captured.kind).toBe('photo');
      expect(captured.fromSavedMemory).toBeUndefined();
      expect(theStoreOwnsTheFile('edit', captured)).toBe(true);
    });

    /**
     * The twin of the failed removal at the foot of this describe, and the opposite outcome for
     * the opposite reason: nothing was attempted here, so nothing was started -- no `edit` draft
     * and no status line. There, the attempt had to start the draft before it could fail, so the
     * draft stays and the line reads "Changes kept".
     */
    it('asks before it removes anything, and a declined question starts no edit', async () => {
      const tree = await openEditShowingItsRows();

      await tap(tree, 'piece-remove-0');

      expect(Alert.alert).toHaveBeenCalledTimes(1);
      expect(lastAsked()[0]).toBe('Remove this Photo?');
      expectTheTwoButtons();
      expect(CaptureDraftStore.removePiece).not.toHaveBeenCalled();

      await keepIt();

      expect(CaptureDraftStore.removePiece).not.toHaveBeenCalled();
      expect(rows(tree)).toEqual(SAVED_ROWS);
      // A cancelled removal is not a change, so it must not be the thing that makes this edit
      // unsaved: no draft, and no status line claiming one (FR-013).
      expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
      expect(CaptureDraftStore.__slots().edit).toBeUndefined();
      expect(has(tree, 'capture-status-line')).toBe(false);
    });

    /**
     * The first body, and the precedence that makes it first: **origin wins over kind**. A
     * photograph and a voice clip both *have* media, so the second body's words would fit them
     * on kind alone -- and they would be false. The memory itself is unchanged until Save, and
     * Discard changes would put the piece back, so "this cannot be undone" is not true of it,
     * and nothing of it is deleted from the phone.
     *
     * The note the memory holds is the third kind this applies to, and it is the hard one: it is
     * pinned in the case below, with the note typed in the same edit beside it.
     */
    it('tells a piece the memory already holds that nothing is deleted, whatever its kind', async () => {
      const tree = await openEditShowingItsRows();

      await tap(tree, 'piece-remove-0');
      expect(lastAsked()[0]).toBe('Remove this Photo?');
      expect(lastAsked()[1]).toBe(ALREADY_IN_THE_MEMORY);
      // The sentence FR-036 forbids here, named so the case cannot pass on a body that says it.
      expect(lastAsked()[1]).not.toMatch(/cannot be undone/i);
      await keepIt();

      // The same, for a clip -- the other kind that carries media the server holds.
      await tap(tree, 'piece-remove-2');
      expect(lastAsked()[0]).toBe('Remove this Voice clip?');
      expect(lastAsked()[1]).toBe(ALREADY_IN_THE_MEMORY);
      expect(lastAsked()[1]).not.toMatch(/cannot be undone/i);
    });

    /**
     * **"Whatever its kind, a note included"** -- the case that falls between two bodies if
     * origin is not marked on the piece, and the strongest form of the whole precedence rule.
     *
     * Two notes, in one edit, side by side: one the memory already holds, one typed a tap ago.
     * Same kind, same mode, same list, and neither has any media at all -- so **nothing but
     * where the piece came from can tell them apart**, which is what `fromSavedMemory` is for.
     * The memory's note is not deleted from anywhere and Discard changes would put it back, so
     * "this cannot be undone" is false of it; of the note just typed it is true.
     *
     * A screen that decided on `isEditMode` would give both of them the first body. A screen
     * that decided on kind would give both the third. Only the piece's own origin gets both
     * right, and this case fails for either mistake.
     */
    it('tells a note the memory holds the same as its photographs, and a new note not', async () => {
      const tree = await openEditShowingItsRows();

      // A note typed in this edit, after the three pieces the memory came with.
      await tap(tree, 'capture-type-button');
      await type(tree, 'piece-note-input-3', 'And the carpet is new.');
      expect(rows(tree).map((row) => row.split(' | ')[0])).toEqual([
        'Photo',
        'Note',
        'Voice clip',
        'Note',
      ]);
      const [held, typed] = [1, 3].map((index) => CaptureDraftStore.__slots().edit.pieces[index]);
      expect([held.kind, typed.kind]).toEqual(['text', 'text']);
      expect([held.uri, typed.uri]).toEqual([undefined, undefined]);

      // The memory's own note: taken out when you save, and nothing deleted from this phone.
      await tap(tree, 'piece-remove-1');
      expect(lastAsked()[0]).toBe('Remove this Note?');
      expect(lastAsked()[1]).toBe(ALREADY_IN_THE_MEMORY);
      expect(lastAsked()[1]).not.toMatch(/cannot be undone/i);
      await keepIt();

      // The note typed a moment ago: nothing brings those words back.
      await tap(tree, 'piece-remove-3');
      expect(lastAsked()[0]).toBe('Remove this Note?');
      expect(lastAsked()[1]).toBe(A_NOTE);
      // And still not the captured-media body: a note has no file to delete either way.
      expect(lastAsked()[1]).not.toMatch(/deleted from this phone/i);
    });

    /**
     * Why the wording cannot be decided from the mode, in one render: an edit holds a piece the
     * memory already has **and** a piece this phone has just captured into it, and the two get
     * different bodies. The captured one is checked against the store's own `ownsMedia` first,
     * so the case is about the screen's choice rather than about the fixture.
     */
    it('decides the words from the piece, not the mode: one edit holds both kinds', async () => {
      const tree = await openEditShowingItsRows();

      await tap(tree, 'capture-camera-button');
      await tap(tree, 'camera-photo-button');
      await tap(tree, 'camera-done-button');
      expect(rows(tree)).toHaveLength(4);

      const captured = CaptureDraftStore.__slots().edit.pieces[3];
      expect(captured.kind).toBe('photo');
      expect(theStoreOwnsTheFile('edit', captured)).toBe(true);

      // The photograph the memory already had: nothing is deleted from this phone.
      await tap(tree, 'piece-remove-0');
      expect(lastAsked()[1]).toBe(ALREADY_IN_THE_MEMORY);
      await keepIt();

      // The photograph taken a moment ago, in the same edit: its file goes with it.
      await tap(tree, 'piece-remove-3');
      expect(lastAsked()[0]).toBe('Remove this Photo?');
      expect(lastAsked()[1]).toBe(CAPTURED_WITH_MEDIA);
    });

    /**
     * FR-013: a removal is a change like any other, so it is what starts the edit -- and it
     * must start it **first**. `startEdit` replaces the slot with the memory's own pieces, so a
     * removal that ran before it would be undone by it, and the piece would be back.
     *
     * The order is asserted twice over: by the slot, which is the behaviour (two pieces, not
     * three), and by the call order, which says which call did it.
     */
    it('is the first change: it starts the edit before it removes, and says "Changes kept"', async () => {
      const tree = await openEditShowingItsRows();
      expect(has(tree, 'capture-status-line')).toBe(false);

      await tap(tree, 'piece-remove-1');
      await confirmRemoval();

      expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
      expect(CaptureDraftStore.startEdit.mock.calls[0][0]).toBe(ENTRY_LOCAL_ID);
      // The edit starts as the memory is -- all three of its pieces -- and the removal is then
      // made against that.
      const [photo, note, clip] = piecesAsRead();
      expect(piecesAsRead()).toHaveLength(3);
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledWith('edit', note.localId);
      expect(CaptureDraftStore.startEdit.mock.invocationCallOrder[0]).toBeLessThan(
        CaptureDraftStore.removePiece.mock.invocationCallOrder[0],
      );
      // Which is the same thing said as state: the unsaved edit lists two pieces, in order.
      expect(listed('edit')).toEqual([photo.localId, clip.localId]);

      expect(rows(tree)).toEqual([SAVED_ROWS[0], SAVED_ROWS[2]]);
      expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');
      // Not the new-memory line: "Draft kept · 2 pieces" would say a new memory is being made.
      expect(textAt(tree, 'capture-status-line')).not.toMatch(/draft kept/i);
    });

    /**
     * US4-4's second half (FR-018, SC-005): saving after a removal updates **that same memory**
     * with one fewer piece, keeps the audience it already had -- no sheet, which is the owner's
     * round-2 decision -- and never makes a second memory. The `location` block, which is not a
     * piece, is still there and still where the memory had it.
     */
    it('saves that same memory with the piece gone, its audience kept, and no second memory', async () => {
      const tree = await openEditShowingItsRows();

      await tap(tree, 'piece-remove-1');
      await confirmRemoval();
      await tap(tree, 'capture-save-button');

      // No sheet was asked for, and the memory keeps the audience it had.
      expect(has(tree, 'audience-sheet')).toBe(false);
      expect(updateEntry).toHaveBeenCalledTimes(1);
      expect(updateEntry.mock.calls[0][0]).toBe(ENTRY_LOCAL_ID);
      expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('visibility');
      // One memory, not two (FR-018).
      expect(createEntry).not.toHaveBeenCalled();

      // The note is out of the memory; the two remaining pieces, and the block that is not a
      // piece, are where they were.
      const sent = updateEntry.mock.calls[0][1].contentBlocks;
      expect(sent.map((block) => block.type)).toEqual(['photos', 'audio', 'location']);
      // The two pieces that stayed are the two that stayed -- not some other pair the same
      // shape -- and the block that is not a piece came back exactly as it was stored.
      expect(sent[0].media.map((item) => item.localId)).toEqual(['m-photo']);
      expect(sent[1].media.map((item) => item.localId)).toEqual(['m-clip']);
      expect(sent[2]).toEqual(SAVED_BLOCKS[3]);

      // ⚠ And the mark does not ride out with them. `data-model.md`: `fromSavedMemory` is a
      // carrier, "written out nowhere"; `ui-contract.md`: `buildContentBlocks` never writes it
      // out. The route that would make a leak permanent is `savedItem` --
      // `pieceFromMediaItem` carries the stored item back whole and `mediaItemFor` spreads it
      // underneath the piece's own values, so a mark that reached the wire once would be read
      // back on the next edit and written out again for ever, on this memory and every other.
      expectNoCarrierIn(sent);
    });

    /**
     * The same, for the piece the mark is *only* reachable on through the text branch: a note
     * the memory holds, as the piece that **stays**. `buildContentBlocks`' text branch names
     * its fields one by one today, which is what keeps the mark off the wire -- so this is the
     * case that fails if T073 reaches for a spread instead.
     */
    it('leaves no trace of the mark on a held note it saves', async () => {
      const tree = await openEditShowingItsRows();

      // The clip goes, so the photograph and the note the memory holds are what is saved.
      await tap(tree, 'piece-remove-2');
      await confirmRemoval();
      await tap(tree, 'capture-save-button');

      const sent = updateEntry.mock.calls[0][1].contentBlocks;
      expect(sent.map((block) => block.type)).toEqual(['photos', 'text', 'location']);
      // The note is saved as the memory had it, words, id and moment -- it was never the piece
      // being removed.
      expect(sent[1]).toEqual(
        expect.objectContaining({
          id: 'b2',
          content: 'The arcade still smells the same.',
          capturedAt: momentAt(9, 1),
        }),
      );
      expectNoCarrierIn(sent);
    });

    /**
     * The failure in an edit, where it leaves the screen in a state the contract had to settle.
     *
     * `startEdit` has already run by the time `removePiece` rejects -- it has to, there being no
     * slot to remove from until it has -- so **the `edit` draft stays**, holding the memory's own
     * pieces unchanged, and **the status line reads "Changes kept"** beside the banner. Nothing
     * is torn down on a failure path: this screen's whole promise is that it does not delete on
     * the way out of an error (FR-012, SC-002), and the draft it would delete is the one a second
     * attempt removes from. The line is eager rather than wrong -- the edit *is* open and being
     * kept -- and it is self-healing either way: saving writes the same pieces back, discarding
     * drops the slot.
     *
     * Its twin is the cancelled removal above, which must leave **no** draft and **no** line, for
     * the opposite reason: there, nothing was started, because nothing was attempted. The two
     * read as a pair.
     */
    it('keeps the row, says so, and keeps the edit it had to start to try', async () => {
      const tree = await openEditShowingItsRows();
      CaptureDraftStore.removePiece.mockImplementation(async () => {
        throw new Error('the draft could not be written');
      });

      await tap(tree, 'piece-remove-1');
      await confirmRemoval();

      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(textAt(tree, 'capture-capture-error')).toMatch(COULD_NOT_REMOVE);
      // Still part of this memory: every piece on screen, in order, the note's words included.
      expect(rows(tree)).toEqual(SAVED_ROWS);
      expect(valueAt(tree, 'piece-note-input-1')).toBe('The arcade still smells the same.');

      // The edit the attempt had to start is still there, holding the memory as it stands --
      // all three pieces, none of them removed -- and the line says so.
      expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
      expect(listed('edit')).toEqual(piecesAsRead().map((piece) => piece.localId));
      expect(listed('edit')).toHaveLength(3);
      expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');

      // And the memory itself was not touched either.
      expect(updateEntry).not.toHaveBeenCalled();
    });

    /**
     * The new-memory case's twin (FR-007), in the mode where a removal does one thing more: it
     * is also the edit's first change, so it starts the draft while a recording is running. The
     * recording must survive that too -- and the clip must still land in the edit, not in a new
     * memory's slot.
     */
    it('allows a removal while a recording runs, and the recording carries on', async () => {
      const tree = await openEditShowingItsRows();

      await tap(tree, 'voice-record-button');
      expect(has(tree, 'voice-recorder-bar')).toBe(true);
      const control = pressable(tree, 'piece-remove-1');
      expect(control).toBeDefined();
      expect(control.props.disabled).toBeFalsy();

      await tap(tree, 'piece-remove-1');
      await confirmRemoval();

      // The removal happened, and it started the edit on the way (FR-013).
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(CaptureDraftStore.startEdit).toHaveBeenCalledTimes(1);
      expect(rows(tree)).toEqual([SAVED_ROWS[0], SAVED_ROWS[2]]);
      expect(textAt(tree, 'capture-status-line')).toBe('Changes kept');

      // The bar is still recording, in the same element it started in.
      expect(has(tree, 'voice-recorder-bar')).toBe(true);
      expect(pressable(tree, 'voice-stop-button')).toBeDefined();
      expect(voiceBar.__mounts()).toBe(1);

      // And the clip it was recording all along is kept -- in this memory's edit.
      await tap(tree, 'voice-stop-button');
      expect(rows(tree)).toHaveLength(3);
      const [slot, piece] = CaptureDraftStore.addPiece.mock.calls.at(-1);
      expect([slot, piece.kind]).toEqual(['edit', 'audio']);
      expect(listed('edit')).toHaveLength(3);
    });

    /**
     * **The one scenario the mark exists for**, and the only one that would fail if the
     * decision were ever moved back to load time: an unfinished edit restored from the
     * persisted draft row.
     *
     * Every other case in this describe opens through `openEdit`, which loads the memory -- so
     * a screen that derived "this piece came out of the saved memory" from the entry it had
     * just read would pass all of them. Here the slot already holds an edit (a force-close, a
     * phone that ran out of battery), so `piecesOfEntry`'s pieces are **discarded** in favour
     * of the draft's and there is nothing to re-derive from: the mark has to have been written
     * into the draft row when the pieces were first built. That is why `data-model.md` and
     * `contracts/ui-contract.md` both require it on the piece.
     *
     * The draft holds one of each origin, which is what makes it a discriminator rather than a
     * presence check: the memory's own note (marked, no media of any kind) and a photograph
     * captured into the earlier edit session (unmarked, its file in the slot's folder).
     *
     * Added at the whole-branch review's direction (Phase 9 review, Minor 4).
     */
    it('reads the mark off a restored draft, with no memory load to re-derive it from', async () => {
      CaptureDraftStore.__seedEdit(ENTRY_LOCAL_ID, [
        {
          localId: 'd-note',
          kind: 'text',
          content: 'The arcade still smells the same.',
          capturedAt: momentAt(9, 1),
          blockId: 'b2',
          fromSavedMemory: true,
        },
        {
          localId: 'd-photo',
          kind: 'photo',
          uri: `${CaptureDraftStore.slotDirectory('edit')}d-photo.jpg`,
          capturedAt: momentAt(9, 30),
        },
      ]);

      const tree = await openEdit();

      // Restored, not rebuilt: these are the draft's two pieces, not the memory's three.
      expect(CaptureDraftStore.startEdit).not.toHaveBeenCalled();
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      const [note, photo] = CaptureDraftStore.__slots().edit.pieces;
      expect(note.fromSavedMemory).toBe(true);
      expect(photo.fromSavedMemory).toBeUndefined();
      expect(theStoreOwnsTheFile('edit', photo)).toBe(true);

      // The note the memory holds: nothing of it is deleted, and nothing is irreversible --
      // read off the draft row alone.
      await tap(tree, 'piece-remove-0');
      expect(lastAsked()[0]).toBe('Remove this Note?');
      expect(lastAsked()[1]).toBe(ALREADY_IN_THE_MEMORY);
      await keepIt();

      // The photograph captured into that same edit, before the app went away: its file goes.
      await tap(tree, 'piece-remove-1');
      expect(lastAsked()[1]).toBe(CAPTURED_WITH_MEDIA);
    });
  });

  // --------------------------------------------------------
  // While a save is in flight (SC-002)
  // --------------------------------------------------------

  /**
   * ⚠ **The window in which getting rid of something can lose something.**
   *
   * `performSave` builds its blocks and then awaits `createEntry`/`updateEntry`, and inside
   * that await `JournalService._persistMediaBlocks` copies each piece's media out of
   * `capture-drafts/<slot>/` into the app's own folder. A removal landing there deletes a file
   * the save is still copying: `FileService.persist` throws, `JournalService` swallows it and
   * keeps the original uri, and the memory is written holding a path into a folder
   * `clearAfterSave` then deletes -- a saved memory with a photograph that can never render
   * and never upload. One piece lost, which is SC-002's own failure mode, through the control
   * meant to be safe.
   *
   * **Discard and Discard changes reach the same hole**, by the overflow menu, and worse:
   * `discard` deletes the slot's whole folder. One guard covers both doors, so both are pinned
   * here (`contracts/ui-contract.md`, *Remove, on every row*, the availability bullet).
   *
   * Added at the whole-branch review's direction (Phase 9 review, Important 1).
   */
  describe('while a save is in flight', () => {
    /** The contract's sentence, exactly: the window is short and waiting costs nothing. */
    const STILL_SAVING =
      'Still saving this memory — give it a moment. Nothing is lost by waiting.';

    /**
     * Save's own capture-in-flight sentence, which the contract asks for in the mirror
     * direction too -- a save refused because a removal is still being recorded.
     */
    const STILL_KEEPING =
      'Still keeping what you just captured — give it a moment, then save. Nothing is lost by ' +
      'waiting.';

    /** Two pieces and a save that has started and not finished. */
    const savingTwoPieces = async () => {
      const save = deferred();
      createEntry.mockImplementation(() => save.promise);

      const tree = await render();
      await tap(tree, 'capture-type-button');
      await type(tree, 'piece-note-input-0', 'Rain on the bus window');
      await tap(tree, 'capture-camera-button');
      await tap(tree, 'camera-photo-button');
      await tap(tree, 'camera-done-button');
      expect(kinds(tree)).toEqual(['Note', 'Photo']);

      await tap(tree, 'capture-save-button');
      await tap(tree, 'audience-option-family');
      // In flight: the write has been asked for and has not answered.
      expect(createEntry).toHaveBeenCalledTimes(1);
      expect(CaptureDraftStore.clearAfterSave).not.toHaveBeenCalled();

      return { tree, save };
    };

    it('refuses a removal, and says to wait rather than asking', async () => {
      const { tree } = await savingTwoPieces();
      const before = listed('new');

      await tap(tree, 'piece-remove-0');

      // Not even asked: there is nothing to confirm when the answer is "in a moment".
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(CaptureDraftStore.removePiece).not.toHaveBeenCalled();
      expect(textAt(tree, 'capture-capture-error')).toBe(STILL_SAVING);
      // Both pieces still on screen and still in the draft, media and all.
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
      expect(listed('new')).toEqual(before);
    });

    it('refuses Discard in the same window, with the same message', async () => {
      const { tree } = await savingTwoPieces();

      await tap(tree, 'capture-overflow-button');
      await tap(tree, 'capture-discard-button');

      expect(Alert.alert).not.toHaveBeenCalled();
      // The one that would take the slot's whole folder, media included.
      expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(textAt(tree, 'capture-capture-error')).toBe(STILL_SAVING);
      expect(kinds(tree)).toEqual(['Note', 'Photo']);
    });

    it('lets both through again once the save has settled', async () => {
      const { tree, save } = await savingTwoPieces();

      // The failed save is the settled outcome that leaves this screen up with its pieces --
      // a save that worked goes back, and Save stays down for good.
      await act(async () => {
        save.fail(new Error('disk full'));
      });
      expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);

      await tap(tree, 'piece-remove-0');
      await confirmRemoval();

      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(kinds(tree)).toEqual(['Photo']);

      // And Discard asks its own question again, as it did before the save.
      await tap(tree, 'capture-overflow-button');
      await tap(tree, 'capture-discard-button');
      expect(lastAsked()[0]).toBe('Discard this memory?');
    });

    /**
     * The other way a save settles, and the one that needs saying: a save that **worked**.
     *
     * `saveInFlightRef` stays set after one, deliberately, so that Save stays down for good --
     * but nothing is being copied out of the draft folder any more, and the screen is only
     * still up because the tidying up after the save did not finish (here: `goBack` had
     * nowhere to go). Answering "Still saving this memory — give it a moment" beside the banner
     * saying the memory is saved would be the screen contradicting itself, so the refusal is
     * over when the save is -- **and its message goes with it**.
     *
     * The refusal is made to happen first, so both halves are real: an assertion that the
     * banner is absent proves nothing in a test where nothing ever put one up (whole-branch
     * review round 2, point 1).
     */
    it('stops refusing, and takes its message down, once a save that worked has finished', async () => {
      const { tree, save } = await savingTwoPieces();
      navigation.goBack.mockImplementation(() => {
        throw new Error('nowhere to go back to');
      });

      // Refused first, and the banner is up -- this is the state the rest of the case is about.
      await tap(tree, 'piece-remove-0');
      expect(textAt(tree, 'capture-capture-error')).toBe(STILL_SAVING);

      await act(async () => {
        save.settle({ localId: 'entry-1', date: '2026-11-08' });
      });

      // Saved, and still on screen -- the one state where this screen stays up with Save
      // correctly down for good.
      expect(textAt(tree, 'capture-saved-notice')).toMatch(/your memory is on this phone/i);
      // The refusal was about a save that has finished, so it is not still being said.
      expect(has(tree, 'capture-capture-error')).toBe(false);

      await tap(tree, 'capture-overflow-button');
      await tap(tree, 'capture-discard-button');

      expect(lastAsked()[0]).toBe('Discard this memory?');
    });

    /**
     * The same, on the failure that leaves this screen up with Try again -- which is where the
     * two banners would contradict each other outright.
     *
     * Left up, the screen would show "Still saving this memory — give it a moment. Nothing is
     * lost by waiting." beside "Couldn't save — your memory is still here." and a Try again
     * button: one sentence counselling waiting, the other retrying, and the one counselling
     * waiting false. Only one of the two may be on screen, and it is the true one.
     */
    it('takes its message down when the save fails, so nothing counsels waiting and retrying at once', async () => {
      const { tree, save } = await savingTwoPieces();

      await tap(tree, 'piece-remove-0');
      expect(textAt(tree, 'capture-capture-error')).toBe(STILL_SAVING);

      await act(async () => {
        save.fail(new Error('disk full'));
      });

      // The true one, with its retry.
      expect(textAt(tree, 'capture-save-error')).toMatch(/still here/i);
      expect(pressable(tree, 'capture-save-retry-button')).toBeDefined();
      // And the false one is gone.
      expect(has(tree, 'capture-capture-error')).toBe(false);
    });

    /**
     * ⚠ **The mirror window: a save started while a removal is still being recorded.**
     *
     * The same mechanism in the other direction. A confirmed removal commits the row and then
     * deletes the file; a save beginning in that tail copies the file the delete then takes,
     * `FileService.persist` throws, `JournalService` swallows it and keeps the original uri --
     * and the memory is written holding a path into a folder that is about to go. **An edit
     * saves on one tap with no sheet**, so the moment after a confirmation is a single tap away
     * from it.
     *
     * It is refused in Save's own capture-in-flight words, which is what the UI contract asks
     * for, and it is counted with a count of its own: a count of removals *done* would disable
     * Save for good after the first one (whole-branch review round 2, point 2).
     */
    it('refuses a save while a removal is still being recorded, the same window mirrored', async () => {
      const removal = deferred();
      CaptureDraftStore.removePiece.mockImplementation(() => removal.promise);

      const tree = await openEdit();
      expect(rows(tree)).toEqual(SAVED_ROWS);

      await tap(tree, 'piece-remove-1');
      await confirmRemoval();
      // Asked for and not yet recorded: the row is still on screen, which is the point --
      // nothing about this screen looks busy.
      expect(CaptureDraftStore.removePiece).toHaveBeenCalledTimes(1);
      expect(rows(tree)).toEqual(SAVED_ROWS);

      // One tap, no sheet: the whole of saving an edit.
      await tap(tree, 'capture-save-button');

      expect(updateEntry).not.toHaveBeenCalled();
      expect(textAt(tree, 'capture-capture-error')).toBe(STILL_KEEPING);
      expect(has(tree, 'audience-sheet')).toBe(false);

      // Once the removal is recorded, the save goes through -- with the piece gone.
      await act(async () => {
        removal.settle(CaptureDraftStore.__slots().edit);
      });
      expect(rows(tree)).toEqual([SAVED_ROWS[0], SAVED_ROWS[2]]);

      await tap(tree, 'capture-save-button');
      expect(updateEntry).toHaveBeenCalledTimes(1);
      expect(updateEntry.mock.calls[0][1].contentBlocks.map((block) => block.type)).toEqual([
        'photos',
        'audio',
        'location',
      ]);
    });
  });
});

describe('opening straight into the camera (013 fix T9)', () => {
  it('opens the camera overlay on mount when the route says open: camera, without a tap', async () => {
    const tree = await render({ mode: 'new', open: 'camera' });

    expect(has(tree, 'capture-camera-overlay')).toBe(true);
  });

  it('does not open the camera when the route does not ask for it', async () => {
    const tree = await render({ mode: 'new' });

    expect(has(tree, 'capture-camera-overlay')).toBe(false);
  });

  it('opens it only once: closing it does not reopen it on a re-render', async () => {
    const tree = await render({ mode: 'new', open: 'camera' });
    await tap(tree, 'camera-close-button');
    expect(has(tree, 'capture-camera-overlay')).toBe(false);

    await act(async () => {
      tree.update(
        <CaptureScreen route={{ params: { mode: 'new', open: 'camera' } }} navigation={navigation} />,
      );
    });

    expect(has(tree, 'capture-camera-overlay')).toBe(false);
  });

  it('ignores open in edit mode', async () => {
    const tree = await render({ mode: 'edit', entryLocalId: 'e1', open: 'camera' });

    expect(has(tree, 'capture-camera-overlay')).toBe(false);
  });
});

describe('CaptureScreen: the header never sits under the status bar', () => {
  it('pads the content by the hook insets on the first render, with no native SafeAreaView', async () => {
    const { StyleSheet } = require('react-native');
    const tree = await render({ mode: 'new' });

    const content = nodeAt(tree, 'capture-safe-content');
    expect(content).toBeDefined();
    const style = StyleSheet.flatten(content.props.style);
    expect(style.paddingTop).toBe(59);
    expect(style.paddingBottom).toBe(34);
    expect(has(tree, 'lib-safe-area-view')).toBe(false);
  });
});

describe('CaptureScreen: the keyboard never covers the note being typed (013 fix T12)', () => {
  const { Keyboard, Platform, StyleSheet } = require('react-native');
  let handlers;
  let originalOS;
  let spy;

  beforeEach(() => {
    handlers = {};
    originalOS = Platform.OS;
    spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, fn) => {
      (handlers[name] = handlers[name] || []).push(fn);
      return { remove: jest.fn(() => { handlers[name] = handlers[name].filter((f) => f !== fn); }) };
    });
  });

  afterEach(() => {
    Platform.OS = originalOS;
    spy.mockRestore();
  });

  const fire = async (name) => {
    await act(async () => {
      (handlers[name] || []).forEach((fn) => fn({}));
    });
  };

  it('wraps the safe content, and not the camera overlay, in a padding KeyboardAvoidingView on iOS', async () => {
    Platform.OS = 'ios';
    const tree = await render({ mode: 'new', open: 'camera' });

    const avoider = nodeAt(tree, 'capture-keyboard-avoider');
    expect(avoider).toBeDefined();
    expect(avoider.props.behavior).toBe('padding');
    const inside = (id) => avoider.findAll((n) => n.props?.testID === id).length > 0;
    expect(inside('capture-piece-scroll')).toBe(true);
    expect(inside('capture-type-button')).toBe(true);
    expect(inside('capture-camera-overlay')).toBe(false);
  });

  it('scrolls the piece list to the end when the keyboard shows and the last piece is a note', async () => {
    Platform.OS = 'ios';
    const tree = await render({ mode: 'new' });
    await tap(tree, 'capture-type-button');

    const scroll = nodeAt(tree, 'capture-piece-scroll');
    const scrollToEnd = jest.fn();
    scroll.instance.scrollToEnd = scrollToEnd;

    await fire('keyboardDidShow');
    expect(scrollToEnd).toHaveBeenCalledWith({ animated: true });
  });

  it('does not scroll when the last piece is not a note', async () => {
    Platform.OS = 'ios';
    const tree = await render({ mode: 'new' });
    await tap(tree, 'capture-type-button');
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    const scrollToEnd = jest.fn();
    nodeAt(tree, 'capture-piece-scroll').instance.scrollToEnd = scrollToEnd;

    await fire('keyboardDidShow');
    expect(scrollToEnd).not.toHaveBeenCalled();
  });

  it('drops the bottom inset while the keyboard is up and restores it after (iOS will events)', async () => {
    Platform.OS = 'ios';
    const tree = await render({ mode: 'new' });
    const padding = () =>
      StyleSheet.flatten(nodeAt(tree, 'capture-safe-content').props.style).paddingBottom;

    expect(padding()).toBe(34);
    await fire('keyboardWillShow');
    expect(padding()).toBe(0);
    await fire('keyboardWillHide');
    expect(padding()).toBe(34);
  });

  it('removes every keyboard listener on unmount', async () => {
    Platform.OS = 'ios';
    const tree = await render({ mode: 'new' });
    const subs = spy.mock.results.map((r) => r.value);
    expect(subs.length).toBeGreaterThan(0);
    await act(async () => { tree.unmount(); });
    subs.forEach((s) => expect(s.remove).toHaveBeenCalled());
  });
});

// ============================================================
// 046 -- when words were written, and the copy an edit was read from (FR-012)
// ============================================================

describe('CaptureScreen: writtenOn and baseUpdatedAt (046 FR-012, stale-save rule)', () => {
  const T0 = '2026-12-01T10:00:00.000Z'; // an older session's copy
  const T1 = '2026-12-10T08:00:00.000Z'; // the copy the editor reads
  const T2 = '2026-12-11T09:00:00.000Z'; // the copy a later pull writes into the row
  const pad = (n) => String(n).padStart(2, '0');
  const localToday = () => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  };
  const textBlocks = (blocks) => blocks.filter((block) => block.type === 'text');

  /** The saved memory with its text block dated and marked as the server sends it. */
  const writtenEntry = (overrides = {}) => ({
    serverUpdatedAt: T1,
    contentBlocks: SAVED_BLOCKS.map((block) =>
      block.type === 'text' ? { ...block, writtenOn: '2026-11-08', addedLater: false } : { ...block },
    ),
    ...overrides,
  });

  const addNote = async (tree, words, index) => {
    await tap(tree, 'capture-type-button');
    await type(tree, `piece-note-input-${index}`, words);
  };

  it('stamps a new note and a new voice clip with the local day they were captured', async () => {
    const tree = await render();

    await addNote(tree, 'On the 34 bus', 0);
    await tap(tree, 'voice-record-button');
    await tap(tree, 'voice-stop-button');

    const [note, clip] = CaptureDraftStore.__slots().new.pieces;
    expect(note.writtenOn).toBe(localToday());
    // The clip's own capture instant (recording start), read as a LOCAL day.
    expect(clip.writtenOn).toBe('2026-11-08');

    await tap(tree, 'capture-save-button');
    await tap(tree, 'audience-option-family');

    const sent = createEntry.mock.calls[0][0];
    expect(textBlocks(sent.contentBlocks)[0].writtenOn).toBe(localToday());
    expect(sent.contentBlocks.find((block) => block.type === 'audio').writtenOn).toBe('2026-11-08');
    // A new memory is not an edit of any copy: no base.
    expect(sent).not.toHaveProperty('baseUpdatedAt');
  });

  it('saves with the copy the editor READ, although a pull has since moved the row on', async () => {
    const tree = await openEdit(writtenEntry());

    // A pull lands while the editor is open: the row now has the web's words, at T2.
    JournalService.getEntry.mockImplementation(async () => savedEntry(writtenEntry({
      serverUpdatedAt: T2,
      contentBlocks: [
        ...writtenEntry().contentBlocks,
        { id: 'b-web', type: 'text', content: 'Added on the web', writtenOn: '2026-12-11' },
      ],
    })));

    await addNote(tree, 'Written on the phone', 3);
    expect(CaptureDraftStore.__slots().edit.baseUpdatedAt).toBe(T1);

    await tap(tree, 'capture-save-button');

    const [localId, updates] = updateEntry.mock.calls[0];
    expect(localId).toBe(ENTRY_LOCAL_ID);
    // T1, not T2: the Hub keeps the web's words, which this copy never saw.
    expect(updates.baseUpdatedAt).toBe(T1);

    const [stored, added] = textBlocks(updates.contentBlocks);
    // The stored note keeps its id, its writing day and its mark -- an edit never re-dates it.
    expect(stored).toMatchObject({ id: 'b2', writtenOn: '2026-11-08', addedLater: false });
    expect(added).toMatchObject({ content: 'Written on the phone', writtenOn: localToday() });
    expect(added).not.toHaveProperty('id');
  });

  it('saves an unsaved edit reopened later with the base it was kept with', async () => {
    CaptureDraftStore.__seedEdit(
      ENTRY_LOCAL_ID,
      [{ localId: 't-kept', kind: 'text', content: 'From last time', blockId: 'b2', writtenOn: '2026-11-08' }],
      { baseUpdatedAt: T0 },
    );
    const tree = await openEdit(writtenEntry());

    await tap(tree, 'capture-save-button');

    expect(updateEntry.mock.calls[0][1].baseUpdatedAt).toBe(T0);
  });

  it('sends no base for a kept edit that has none, never the row\'s', async () => {
    CaptureDraftStore.__seedEdit(ENTRY_LOCAL_ID, [
      { localId: 't-kept', kind: 'text', content: 'From an older app', blockId: 'b2' },
    ]);
    const tree = await openEdit(writtenEntry());

    await tap(tree, 'capture-save-button');

    expect(updateEntry.mock.calls[0][1]).not.toHaveProperty('baseUpdatedAt');
  });

  it('does not stamp where the phone is now on words written years after the memory', async () => {
    captureLocationModule.__setPlace(ARCADE);
    const tree = await openEdit(writtenEntry({ date: '2019-03-01' }));

    await addNote(tree, 'Remembering it now', 3);

    const added = CaptureDraftStore.__slots().edit.pieces[3];
    expect(added.writtenOn).toBe(localToday());
    expect(added.location ?? null).toBeNull();
    expect(CaptureLocation.withLocation).not.toHaveBeenCalled();
  });

  it('still stamps it on words written within 2 days of the memory', async () => {
    captureLocationModule.__setPlace(ARCADE);
    const tree = await openEdit(writtenEntry({ date: localToday() }));

    await addNote(tree, 'Same day', 3);

    expect(CaptureDraftStore.__slots().edit.pieces[3].location).toEqual(ARCADE);
  });
});
