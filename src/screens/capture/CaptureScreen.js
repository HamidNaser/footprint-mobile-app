/**
 * CaptureScreen (013 T030) -- one memory, captured on the move.
 *
 * This is User Story 1: a note, voice clips, photos and videos in one memory, in any order,
 * each switch one tap away, and nothing lost on the way (FR-002, FR-003). It replaces the
 * new-memory path of `JournalComposeModal`, which threw typed text away when the microphone
 * opened, needed the microphone held down, and made the camera choose between photo and
 * video before the shutter.
 *
 * It owns the *session* and almost no mechanism. The four pieces of mechanism it composes
 * were each built and reviewed on their own, and the contracts it has to honour are theirs:
 *
 *   - **`CaptureDraftStore`** keeps the unsaved memory. Three of its rules land here:
 *     1. **Every captured piece goes through `addPiece`**, because `addPiece`'s `adoptMedia`
 *        is what copies media somewhere durable *before* the piece is recorded. Both capture
 *        components hand up a raw **cache** uri by design, and a draft pointing at an evicted
 *        cache file is a piece that exists and points at nothing. So the piece this screen
 *        keeps is the one `addPiece` hands back, never the one it handed in.
 *     2. **`updateText` throws on a cold cache**, deliberately, because a keystroke handler
 *        cannot wait for a read. This screen guarantees the slot is in the store's hand
 *        before any keystroke can reach it: a note exists only because `addPiece` or the
 *        mount's `load` put it there.
 *     3. **A failed `persist` leaves the slot unwritten on purpose**, so the draft survives
 *        in hand and the next write retries it. Nothing here may therefore tell anybody a
 *        memory was *lost*: the honest words are that it is **not saved yet**.
 *   - **`VoiceRecorderBar`** is the dock's Voice slot rather than something a Voice tap
 *     reveals -- one tap, not two (FR-006). `onClip` is called and **not awaited**, so a
 *     rejected promise from `handleClip` would vanish: `addCapturedPiece` catches its own
 *     failures. `onRecordingChange(false)` also arrives *during an unmount*, so it must be
 *     safe to receive when the bar is already going.
 *   - **`DualShutterCamera`** is full screen and handles its own camera/microphone refusal
 *     inside the overlay, so it gives this screen no permission callback; the microphone
 *     refusal that *is* this screen's to show comes from the voice bar. The camera is
 *     mounted **over** this screen rather than instead of it, so opening it cannot unmount a
 *     running recording.
 *   - **`SaveAudienceSheet`** is presentational. FR-010's "an edit saves straight away,
 *     keeping its audience, no sheet" is this screen's rule, not the sheet's.
 *
 * **Edit mode is T058**, and it is User Story 4: Edit opens the memory here and Save updates
 * that same memory, never a second one (FR-018, SC-005). It is the same screen with four
 * rules of its own, and each of them is a way of losing something if it is got wrong:
 *
 *   - **A piece the server already holds carries `remote: {id, url}` and no `uri`, and keeps
 *     every address the memory had.** The missing `uri` is the load-bearing half: a second
 *     upload takes a new media id, and the server carries a piece's capture moment across an
 *     edit by matching first on that id and then on its url, so re-uploading a photograph
 *     nobody touched loses the moment and the place it was taken (FR-019, research R3, R7) --
 *     and `buildContentBlocks` turns a piece's `uri` into exactly the `localPath` the upload
 *     path picks up. Keeping the addresses is the other half, and it is just as load-bearing:
 *     an item saved back as `{id, url}` alone has no thumbnail, no display copy and no device
 *     copy, so every tile in that memory draws the grey "Preparing photo…" plate -- for ever,
 *     if the phone is offline. See `pieceFromMediaItem`.
 *   - **The `edit` slot is written on the first change and not before** (FR-013, round-2 M5).
 *     Opening Edit and closing again leaves *nothing*: no draft, and so nothing on the
 *     memory's card claiming an unfinished edit nobody started. `startEdit` is what begins it,
 *     and it is given the memory's own pieces, so the draft starts as the memory is.
 *   - **Save saves at once, keeping the memory's audience, with no sheet** (FR-010, the
 *     owner's round-2 answer). The sheet is for choosing an audience a memory does not have
 *     yet; asking again about one that has one is a question with a wrong answer available.
 *
 *     **053 T024 gap, disclosed here on purpose:** `contracts/screens.md` ("Recorded stories")
 *     expects "the recorder's edit screen, at who can see it" to show a locked, non-removable
 *     "<name> can always see it." line for a narrator recorded onto this entry. This screen --
 *     the real, reachable edit screen since T060 repointed Edit here from
 *     `JournalComposeModal` -- shows no audience UI at all on an edit, by the rule directly
 *     above, so there is nowhere on it to put that line. `JournalComposeModal` still carries the
 *     locked-line wiring (053 T024), but nothing opens it as an edit any more, so that wiring is
 *     unreachable from any real user action. **Net effect: the phone has no screen today where
 *     a recorder can change who sees an existing entry's audience at all**, so US3 scenario 10
 *     ("Sara later changes who can see the story... her edit screen says '<name> can always see
 *     it.'") is not reachable on the phone. This predates 053 (decided by 048's FR-010) and
 *     building a real audience-editor for existing entries is out of this task's scope -- a
 *     separate, larger task. See `task-24-report.md`'s fix report for the full writeup.
 *   - **Everything that is not a piece is carried through, where it was.** A memory can hold a
 *     `location` block -- `entry.location` written out again by the old composer -- which is
 *     not a captured piece and which `JournalEntryDetail` reads as where the memory happened
 *     (`:239`). Rebuilding the memory from its pieces alone would quietly drop it, so blocks
 *     this screen does not turn into pieces are kept, and `blocksForSave` puts them back
 *     between the same pieces they were stored between.
 *
 * Leaving is still leaving (Close keeps the edit), and Discard changes throws away the changes
 * and not the memory (FR-015) -- and **only ever this memory's changes**: there is one `edit`
 * slot, so a Discard that did not check whose edit is in it would delete another memory's
 * unsaved work, media and all. See `handleDiscardConfirmed`.
 *
 * **Durability is T040**, and it is User Story 2: whatever happens mid-capture, what was
 * captured is still here afterwards, private, until the person saves or discards it.
 *
 *   - **The unsaved memory is written whenever it may be taken away** (FR-012). The store
 *     writes after every piece and half a second after the last keystroke by itself; the two
 *     moments it asks its caller for are the keyboard leaving a note and the app leaving the
 *     foreground -- `background` or `inactive`, which is the phone locking, an incoming call
 *     and the app switcher, and the last moment before the operating system may close the app.
 *     Close is a third, for the half second after the last keystroke.
 *   - **A failed save can be tried again** (FR-017), for exactly one failure: a `createEntry`
 *     that rejected. Everything after `createEntry` resolves reports a *saved* memory and
 *     never arms it, because a retry there writes the memory twice -- which is the defect the
 *     save path below is shaped around.
 *   - **A draft left behind by a save whose tidying up failed never comes back as a phantom
 *     unsaved memory** (`draftsLeftAfterSave`) -- and letting one go can never take a piece
 *     captured while the mount was still reading it, because the mount's read and that capture
 *     are both queued on the slot's lock and the capture lands in between. Nothing is let go
 *     once anything has been captured since the screen opened, and the store re-reads and
 *     compares the draft **inside** that lock before it deletes anything.
 *   - **None of it ever leaves the phone** (FR-014, SC-004). Everything captured goes into the
 *     `capture_drafts` slot and nowhere else, and nothing here reaches the sync machinery; the
 *     only write of a memory is `createEntry`, after the person has chosen who can see it.
 *
 * What jest cannot prove, and what is therefore nowhere claimed: the phone actually locking,
 * a real incoming call, and the operating system force-closing the app. Those are the owner's
 * device checks Q-D1, Q-D2, Q-D3 and Q-D6.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  AppState,
  Linking,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';

import CaptureDraftStore, {
  DraftSlot,
  draftIdentity,
} from '../../services/CaptureDraftStore';
import CaptureLocation from '../../services/CaptureLocation';
import LocationAskState from '../../services/LocationAskState';
import { JournalService } from '../../services/JournalService';
import { SettingsService } from '../../services/SettingsService';
import { useAuth } from '../../context/AuthContext';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { useJournal } from '../../hooks/useJournal';
import { buildContentBlocks } from '../../utils/journalBlocks';
import { isWrittenLater, writtenOnAt } from '../../utils/writtenOn';
import { formatPeriodDate } from '../../utils/periodDate';
import { formatTimeOfDay } from '../../utils/timeOfDay';
import CaptureDock from '../../components/capture/CaptureDock';
import PieceList, { kindLabel, placeLabel } from '../../components/capture/PieceList';
import VoiceRecorderBar from '../../components/capture/VoiceRecorderBar';
import DualShutterCamera from '../../components/capture/DualShutterCamera';
import SaveAudienceSheet from '../../components/capture/SaveAudienceSheet';
import { CalendarSheetBody } from '../../components/journal/CalendarSheetBody';
import { LocationPicker } from '../../components/map/LocationPicker';
import LocationGuessRow from '../../components/journal/LocationGuessRow';
import { locationGuessSource } from '../../components/journal/locationGuessSource';
import { JournalApi } from '../../api/JournalApi';

/**
 * A capture that produced nothing, in words that say what was lost and what was not.
 *
 * Every `onCaptureFailed` reason from either component means *no piece was added*, and so
 * does a rejected `addPiece` (a full disk), so one message covers them all -- `reason` is for
 * the person, not for a decision. It names the kind, because "a capture failed" leaves
 * somebody wondering which of the six things they just did is missing.
 */
const lostCaptureMessage = (kind) =>
  `That ${kindLabel(kind).toLowerCase()} wasn’t saved, so it hasn’t been added to this ` +
  'memory. Everything else is still here — try again.';

/**
 * FR-017, and the draft store's deliberate behaviour: a failed write leaves the slot
 * unwritten so the next one retries it, which means the memory **is still on the phone**.
 * Saying it was lost would be false as well as frightening.
 *
 * The instruction to try again is the Try again button beside it rather than words in the
 * sentence, which is what the UI contract asks for ("banner … + Try again").
 */
const SAVE_FAILED_MESSAGE = 'Couldn’t save — your memory is still here.';

/** The microphone refusal the voice bar delegates upward (UI contract). */
const MICROPHONE_DENIED_MESSAGE =
  'Footprint can’t use the microphone, so it can’t record a voice clip. Turn it on in ' +
  'Settings. Typing and the camera still work.';

/**
 * The one outcome FR-012 forbids is typing that reaches no draft. It cannot happen -- a note
 * exists only because the slot was already loaded -- but it is said rather than swallowed,
 * because swallowing it is precisely how it would become invisible.
 */
const TEXT_NOT_KEPT_MESSAGE =
  'What you just typed isn’t being kept yet. Close this screen and open it again, and ' +
  'nothing already captured is lost.';

/**
 * Saving while a recording runs would clear the draft -- its row **and its media folder** --
 * out from under a clip that does not exist yet, and the clip would land in a slot that had
 * just been deleted. SC-002 is zero pieces lost, so the screen asks for the Stop tap rather
 * than racing it. It costs no tap in SC-001's scenario, where Stop comes before Save anyway.
 */
const STOP_RECORDING_FIRST_MESSAGE =
  'You’re still recording. Tap Stop to keep that clip, then save — nothing is lost by ' +
  'waiting.';

/**
 * The same hazard one step earlier, and the one with no visible cue at all.
 *
 * A capture is not a piece until the store has it, and `CaptureLocation.withLocation` waits
 * on a fix first -- up to its four-second timeout on a cold GPS. Photo, Done, Save, Family
 * is three taps, comfortably inside that: `performSave` would build its blocks from a
 * `pieces` the photo is not in yet, save the memory without it, clear the draft the photo was
 * about to be written into, and `goBack()`. The photo is then either deleted with the slot or
 * resurfaces later as a ghost one-piece draft, and nothing says a piece was dropped. SC-002
 * is zero pieces lost, so Save waits a moment and says so.
 */
const CAPTURE_IN_FLIGHT_MESSAGE =
  'Still keeping what you just captured — give it a moment, then save. Nothing is lost by ' +
  'waiting.';

/**
 * Said only when the memory saved and the tidying up after it did not, which is the one way
 * this screen can still be on screen with Save correctly down for good. Without it a person
 * is looking at a screen where Save no longer responds and nothing has been said -- which is
 * indistinguishable from a save that did nothing, and would invite the second tap that
 * `performSave` has just worked to prevent.
 */
const SAVED_MESSAGE =
  'Saved — your memory is on this phone. You can close this screen; there’s no need to ' +
  'save again.';

/**
 * The memory being edited could not be read at all.
 *
 * Said rather than left blank, because an empty capture screen under the title "Edit memory"
 * is indistinguishable from a memory whose pieces have vanished -- and it would invite a Save
 * that replaced the memory with nothing. Nothing has been written, so nothing has been lost,
 * and the sentence says so.
 */
const EDIT_LOAD_FAILED_MESSAGE =
  'Couldn’t open this memory to edit it. Nothing has been changed — close this screen and ' +
  'try again.';

/**
 * FR-036's one failure: the removal could not be **recorded**, so the piece is still part of
 * this memory and the row stays. A row that vanished from the screen but not from the draft
 * would come back on the next open, which is the one outcome worse than a refusal.
 *
 * A removal that *was* recorded and whose media file then could not be deleted is **not** a
 * failure and says nothing: the piece is out, which is what was asked for, and the store logs
 * the orphan rather than reporting it (`CaptureDraftStore.removePiece`).
 */
const REMOVE_FAILED_MESSAGE =
  'Couldn’t remove that piece — it is still part of this memory.';

/**
 * FR-007's one failure: the deletion could not be recorded, so the memory is still in the
 * Journal. Not tested by name here (no case drives `deleteEntry` to reject) -- said anyway, on
 * the same discipline as `REMOVE_FAILED_MESSAGE` beside it: a control that silently does
 * nothing on a failure is indistinguishable from one that is broken.
 */
const DELETE_FAILED_MESSAGE =
  'Couldn’t delete this memory — it is still part of your Journal.';

/**
 * T033: the spec's edge case -- "one of several photos or videos fails to upload: the person is
 * told which" -- named by kind, as every other banner on this screen names what it is about
 * (`lostCaptureMessage`, `REMOVE_FAILED_MESSAGE`). **Never a block on Save**: Task 32's pinned
 * decision (see `'names a piece that failed to upload, and still saves with it present'`,
 * reconciled against the already-pinned `'keeps the flags on a photograph that never uploaded'`
 * case above it) is that Save still proceeds with the piece present, naming the failure rather
 * than blocking it -- there is nothing left to retry for a piece whose local file is also gone,
 * and the phone's save has no synchronous upload step for Save to fail against in the first
 * place.
 */
const uploadFailedBannerText = (kind) =>
  `That ${kindLabel(kind).toLowerCase()} couldn’t be uploaded and is still only on this phone. ` +
  'Save still keeps it named here, or remove it from this memory.';

/**
 * ⚠ **Why getting rid of something is refused while a save is in flight** (SC-002, FR-012).
 *
 * `performSave` builds its blocks and then awaits `createEntry`/`updateEntry`, and inside that
 * await `JournalService._persistMediaBlocks` copies each piece's media out of
 * `capture-drafts/<slot>/` into the app's own folder. A removal landing in that window deletes
 * a file the save is still copying -- and the copy's failure is **swallowed**
 * (`JournalService.js:251-258` keeps the original uri), so the memory is written holding a path
 * into a folder `clearAfterSave` then deletes wholesale. The result is a saved memory with a
 * photograph that can never render and never upload: a piece lost, which is SC-002's own
 * failure mode, through the control that exists to be the safe way of getting rid of one.
 *
 * **Discard and Discard changes are refused in the same window and for the same reason**, and
 * they are worse: `discard` deletes the slot's whole folder rather than one file.
 *
 * The words follow CAPTURE_IN_FLIGHT_MESSAGE's: the window is short, the answer is to wait,
 * and nothing is lost by waiting. Said rather than a control that silently does nothing.
 */
const SAVE_IN_FLIGHT_MESSAGE =
  'Still saving this memory — give it a moment. Nothing is lost by waiting.';

// ============================================================
// 046: write mode -- an imported memory, opened from the story backlog
// ============================================================

/** The question on the writing page. Shown, never saved (FR-010, FR-015). */
const WRITE_QUESTION = 'What do you remember?';
/** Next found nothing else to open: everything was written or skipped (US1-5). */
const NOTHING_LEFT_MESSAGE = 'Nothing left to write — every memory has words or was skipped.';
/** Next found nothing else, and this one is still waiting for words. */
const ONLY_THIS_ONE_MESSAGE = 'This is the only memory still waiting for words.';
/** FR-016: Next needs the list, and it could not be had. */
const NEXT_LOAD_FAILED_MESSAGE =
  'Couldn’t load the memories still to write. Check your connection and try again.';
/** FR-016: the next memory could not be fetched to this phone. */
const NEXT_OPEN_FAILED_MESSAGE =
  'Couldn’t open the next memory. Check your connection and try again.';
/** FR-016: Skip did not reach the server, so nothing was skipped. */
const SKIP_FAILED_MESSAGE =
  'Couldn’t skip this memory — check your connection and try again.';

/**
 * Where Back to the list goes: the list screen (T013's `StoryBacklog` route) when it is
 * registered, and back otherwise.
 */
const STORY_BACKLOG_ROUTE = 'StoryBacklog';

/**
 * The save sheet's choice, as the fields `createEntry` takes (058 FR-002, FR-006).
 *
 * 065: Close family arrives as `{audienceKind: 'immediate_family'}` and is passed on as the kind
 * alone: the memory holds it until the server turns it into people, so no word and no list travel
 * with it.
 *
 * A word (`'family'`, ...) is `{visibility}`; a group's people arrive as
 * `{visibility: 'custom', sharedWith: [ids]}` and the list is **copied here**, at the tap, so
 * whatever later happens to the group -- or to the array the sheet handed over -- cannot change
 * who this memory is for. The copy is what a retry reuses, so a retry sends the same people.
 */
const audienceOfSheetChoice = (choice) =>
  choice !== null && typeof choice === 'object' && choice.audienceKind
    ? { audienceKind: choice.audienceKind }
    : choice !== null && typeof choice === 'object'
    ? {
        visibility: choice.visibility,
        sharedWith: Array.isArray(choice.sharedWith) ? [...choice.sharedWith] : choice.sharedWith,
      }
    : { visibility: choice };

/**
 * The write-mode modules, loaded on first use. They reach `ApiClient` and the sync engine, which
 * an ordinary capture never needs; a static import would load both (and AsyncStorage) for every
 * memory made on this screen.
 */
const storyWriting = () => ({
  ...require('../../services/storyBacklogSession'),
  ...require('../../services/openMemoryToWrite'),
  ...require('../../api/StoryBacklogApi'),
});

/** Whether a memory's pieces hold words: a non-blank note or a voice clip (data-model). */
const holdsWords = (pieces) =>
  pieces.some(
    (piece) =>
      (piece.kind === 'text' && (piece.content ?? '').trim() !== '') || piece.kind === 'audio',
  );

/**
 * What the confirmation says about **this** piece, because one wording cannot be true of all
 * three (UI contract, *Remove, on every row*). ⚠ **Origin wins over kind**, and the three are
 * checked in the contract's own order, so no piece falls between two of them.
 *
 * The first turns on `fromSavedMemory`, the mark both piece builders stamp: of a piece the
 * memory already holds nothing is deleted and nothing is irreversible, because the memory
 * itself is unchanged until Save and Discard changes would put the piece back. It is checked
 * first because a photograph and a clip the memory holds *have* media, so the second body's
 * words would fit them on kind alone -- and would be false.
 *
 * The second turns on the store's own `ownsMedia` predicate (`CaptureDraftStore.js:168`),
 * reproduced here because it is private to the store: it is exactly the test the store applies
 * when it decides whether to delete the file, so the sentence promises what the removal will
 * actually do rather than what its kind suggests.
 *
 * The third is the rest, and it is where a note lands: there is no media to delete, and
 * promising to delete one is a promise about something that does not exist.
 */
const removalBodyFor = (slot, piece) => {
  if (piece?.fromSavedMemory) {
    return 'It is taken out of this memory when you save. Nothing is deleted from this phone.';
  }
  const storeOwnsTheFile =
    !!piece?.uri && !piece.remote && piece.uri.startsWith(CaptureDraftStore.slotDirectory(slot));
  if (storeOwnsTheFile) {
    return (
      'It is taken out of this memory, and its photo, video or recording is deleted from ' +
      'this phone. This cannot be undone.'
    );
  }
  return 'It is taken out of this memory. This cannot be undone.';
};

/** "Draft kept · n pieces" (UI contract), in English for one. */
const statusLineFor = (count) => `Draft kept · ${count} ${count === 1 ? 'piece' : 'pieces'}`;

/** "Changes kept" (UI contract): an edit, once anything in it has changed. */
const EDIT_STATUS_LINE = 'Changes kept';

/**
 * The block types that carry media, and the kind each of their media items is.
 *
 * A `Map` rather than an object literal for the reason `memoryPieces.js` gives: a plain
 * `KINDS[block.type]` is a prototype-chain lookup, so a block whose type is `'constructor'`
 * would resolve to a truthy *function*, be read as a media block, and travel on as the
 * piece's kind.
 */
const MEDIA_BLOCK_KINDS = new Map([
  ['photos', 'photo'],
  ['video', 'video'],
  ['audio', 'audio'],
]);

/**
 * One piece from one media item of one block (FR-018, FR-019).
 *
 * **`remote: {id, url}` is the signal, and `savedItem` is the item.** The signal is what says
 * "the server holds this file": `CaptureDraftStore.adoptMedia` refuses to copy it,
 * `buildContentBlocks` writes it out by its server id and url, and nothing turns it into an
 * upload. The piece's own `uri` must stay unset for that -- `adoptMedia` copies `piece.uri`,
 * and `buildContentBlocks`' *local* branch writes it out as the item's `localPath` -- because a
 * second upload takes a new media id, and the server carries a piece's capture moment across an
 * edit by matching on that id and then on its url, so the moment and the place of a piece
 * nobody touched would be lost (research R3, R7).
 *
 * **But the signal is not the whole item, and reducing it to the signal breaks the render**
 * (fix round 1, Critical 2). An uploaded item carries two rendition addresses and the device's
 * own copy as well as its url (`SyncEngine._applyUploadedMediaToEntry`), and every tile reads
 * those: `thumbnailSource` reads `localPath, thumbnailUrl, thumbnailUri`, `fullSizeSource`
 * reads `localPath, displayUrl, displayUri`. Saved back as `{id, url}` alone, a photograph has
 * none of them -- and `DatabaseService._normalizeContentBlocks` deliberately leaves
 * `thumbnailUrl` null for an item that has a media id and no thumbnail, so the tile draws the
 * grey "Preparing photo…" plate and waits for the poller. Offline the poller stays quiet, so
 * the plate never resolves; and the lost `localPath` cannot be restored by any pull, so a
 * memory that rendered instantly from this phone's own copy becomes network-dependent. So the
 * whole item is carried in `savedItem` and written back out underneath the piece's own values.
 *
 * **Carrying `localPath` is safe, and it is what fixes the offline case.** Both upload gates
 * read a server address as proof the server holds the file and decline on it *before* they look
 * at a path -- `JournalService._queueMediaBlockForUpload` (`:884`, `if (item?.serverUrl ||
 * item?.url) continue;`) and `SyncEngine._isUnuploadedItem` (`:658`,
 * `(localPath || uri) && !mediaId && !(serverUrl || url)`) -- so an item carrying both signals
 * is skipped by both, and `SyncEngine._planEntryMedia` (`:699`) strips `localPath` from what
 * goes on the wire. `JournalService._persistMediaBlocks` does read `item.localPath`, but
 * through `FileService.persist`, which returns a path already inside `documentDirectory/media/`
 * untouched (`FileService.js:240-244`, `:228-230`) -- so there is no copy either.
 *
 * `sourceUri` is **display only**: the address this piece can be read from now, for the rows'
 * voice player (FR-020), which cannot use `uri` for the reason above. Nothing that uploads,
 * copies or deletes reads it, and `buildContentBlocks` never writes it out.
 *
 * `location` falls back to the block's, as `memoryPieces.expand` does: a photos or video block
 * written before this feature carries the place on the block alone, and reading the item only
 * would turn a piece that has a place into one that has none.
 */
function pieceFromMediaItem(kind, block, item) {
  const heldByTheServer = !!(item.id || item.mediaId || item.url || item.serverUrl);

  return {
    localId: item.localId ?? uuidv4(),
    kind,
    // Which block this piece came out of, so the rebuilt block keeps its id (see
    // `blocksFromPieces`). `ConflictResolver._mergeContentBlocks` keys on `block.id`.
    ...(block.id ? { blockId: block.id } : {}),
    // Contract C3: a media item's time is its own, and a block with media carries none.
    capturedAt: item.capturedAt ?? null,
    location: item.location ?? block.location ?? null,
    ...(item.width != null ? { width: item.width } : {}),
    ...(item.height != null ? { height: item.height } : {}),
    // A clip's length and levels sit on the block (`journalBlocks.js`); a video's are on the
    // item, with the block as the fallback the old composer's shape needs.
    ...(kind === 'audio'
      ? { duration: block.duration ?? item.duration, waveform: block.waveform, ...writingOfBlock(block) }
      : {}),
    ...(kind === 'video' ? { duration: item.duration ?? block.duration } : {}),
    // The item as the memory already has it, carried back on save so an edit cannot erase an
    // address or a flag the phone put there -- `uploadFailed`/`missingFile` included, which is
    // what makes a tile say "Photo couldn't be uploaded" (`SyncEngine._planEntryMedia:710`).
    savedItem: { ...item },
    // Where this piece came from, which is what FR-036's confirmation says something different
    // about: nothing of it is deleted from the phone, and Discard changes would put it back, so
    // "this cannot be undone" is false of it. Stamped unconditionally here and in
    // `piecesOfEntry`'s text branch -- which is the branch that needs it, and says why.
    //
    // ⚠ A carrier, like `savedItem` and `blockId`, and **it never goes on the wire**:
    // `buildContentBlocks` names the fields it writes out one by one and this is not one of
    // them. It must stay that way, because `mediaItemFor` spreads `savedItem` back out
    // underneath the piece's own values -- so a mark that reached the server once would be read
    // back into `savedItem` on the next edit and re-sent for ever, on this memory and on every
    // other one edited after it.
    fromSavedMemory: true,
    ...(heldByTheServer
      ? {
        remote: {
          id: item.id ?? item.mediaId ?? null,
          url: item.url ?? item.serverUrl ?? null,
        },
        ...(item.localPath || item.serverUrl || item.url
          ? { sourceUri: item.localPath || item.serverUrl || item.url }
          : {}),
      }
      : { uri: item.localPath ?? item.uri }),
  };
}

/**
 * A stored text or audio block's `writtenOn` and `addedLater`, for the piece rebuilt from it
 * (046 FR-012). Each is omitted when the block has none -- a block stored before 046 stays
 * undated, as the server keeps it -- and `buildContentBlocks` writes both back out unchanged.
 */
function writingOfBlock(block) {
  return {
    ...(block?.writtenOn ? { writtenOn: block.writtenOn } : {}),
    ...(typeof block?.addedLater === 'boolean' ? { addedLater: block.addedLater } : {}),
  };
}

/** The kinds whose pieces are WRITTEN -- typed or spoken -- and so carry `writtenOn` (046). */
const WRITTEN_KINDS = new Set(['text', 'audio']);

/**
 * A saved memory, as the pieces this screen edits plus the blocks that are not pieces.
 *
 * **Both halves are returned, and both are needed.** A `location` block is `entry.location`
 * written out again: the card draws nothing for it, it is not something anybody captured, and
 * `memoryPieces` deliberately leaves it out of the numbering -- but `JournalEntryDetail` reads
 * it as where the memory happened (`:239`), so rebuilding the memory from its pieces alone
 * would quietly delete the only record of that for a memory whose `location` column is empty.
 * The same goes for a block of a type this app has never heard of, and for a media block whose
 * `media` is not a usable list: part of somebody's memory, and not this screen's to drop.
 *
 * Each carried block is kept with **how many pieces stood before it**, so `blocksForSave` can
 * put it back where the memory had it rather than at the end (fix round 1, Minor 7).
 *
 * @param {object} entry the saved memory, as `JournalRepository.getByLocalId` hands it back
 * @returns {{pieces: object[], carried: {block: object, piecesBefore: number}[]}} the pieces in
 *   stored order, and the blocks that are not pieces, in stored order
 */
function piecesOfEntry(entry) {
  const pieces = [];
  const carried = [];

  (Array.isArray(entry?.contentBlocks) ? entry.contentBlocks : []).forEach((block) => {
    if (!block) return;

    if (block.type === 'text') {
      pieces.push({
        // A text block carries no `localId` of its own (`journalBlocks.js` emits none), and
        // every reader here needs one -- the list's key, `updateText`, `draftIdentity`. It is
        // never sent anywhere: the text builder does not write it out.
        localId: block.localId ?? uuidv4(),
        kind: 'text',
        ...(block.id ? { blockId: block.id } : {}),
        content: block.content ?? '',
        // A block with no media is where its own capture time is a recorded fact (contract C3).
        capturedAt: block.capturedAt ?? null,
        location: block.location ?? null,
        // When the words were written, and the server's "Added later" mark (046 FR-012): carried
        // back out unchanged, so an edit never re-dates words written before it.
        ...writingOfBlock(block),
        // The same mark `pieceFromMediaItem` stamps, and this is the branch that needs it:
        // `remote`, `savedItem` and `sourceUri` are media-only, so a note rebuilt from a
        // stored text block carries none of them and is indistinguishable by its own fields
        // from one typed a moment ago -- and `blockId` is written only where the stored block
        // had an id, so it is nearly but not quite the same predicate. It sits on the piece
        // rather than being worked out when Remove is tapped because the `edit` slot is
        // persisted: an unfinished edit reopened after a force-close is restored from the
        // draft row, with no entry to re-derive anything from (data-model, *Piece*).
        fromSavedMemory: true,
      });
      return;
    }

    const kind = MEDIA_BLOCK_KINDS.get(block.type);
    const media = kind && Array.isArray(block.media) ? block.media.filter(Boolean) : [];

    if (!media.length) {
      carried.push({ block, piecesBefore: pieces.length });
      return;
    }

    media.forEach((item) => pieces.push(pieceFromMediaItem(kind, block, item)));
  });

  return { pieces, carried };
}

/**
 * The memory as it will be saved: its pieces, as blocks, with the blocks that are not pieces
 * back in their places.
 *
 * Built in segments rather than appended at the end, because a block that is not a piece is
 * still *somewhere* in the memory, and moving it is a change nobody asked for. Each carried
 * block was recorded with the number of pieces that stood before it, so the pieces split there
 * and the block goes between the two halves. Splitting also keeps a run of photographs from
 * merging *across* a block that was stored between them.
 *
 * `buildContentBlocks` is called per segment rather than once over everything: it is pure, and
 * it is the only thing that knows how a run of pieces becomes blocks -- counting that out here
 * would get it wrong for a note left blank, which it drops.
 */
function blocksForSave(pieces, carried) {
  const blocks = [];
  let from = 0;

  carried.forEach(({ block, piecesBefore }) => {
    // Clamped and monotonic, which is what keeps this safe against a stale `piecesBefore`: the
    // carried blocks come in stored order, so `from` never goes backwards, and `pieces.length`
    // is the far end.
    //
    // ⚠ **A `piecesBefore` can now be stale in both directions.** Until T073 pieces were only
    // ever added, and always at the end; FR-036's Remove takes them out as well, and nothing
    // adjusts `carriedBlocksRef` when one goes. The clamp still cannot throw and cannot drop a
    // piece -- a count larger than the list is pulled back to the end of it -- but a carried
    // block stored *between* two pieces slides later in the memory when a piece before it is
    // removed: the count it was stored with now reaches past a piece that used to follow it,
    // so that piece ends up before it. A block stored last, which is where the old composer
    // writes its `location`, is unaffected: the clamp puts it after whatever is left.
    const upto = Math.min(Math.max(piecesBefore, from), pieces.length);
    blocks.push(...buildContentBlocks(pieces.slice(from, upto)), block);
    from = upto;
  });

  blocks.push(...buildContentBlocks(pieces.slice(from)));
  return blocks;
}

/**
 * Put a stored list of pieces *underneath* whatever has been captured since it was asked for,
 * never over the top of it.
 *
 * Both mounts read from somewhere slow -- the draft store's table, or the memory's row -- and
 * every capture button is live for the whole of that read. The store appends a capture to the
 * draft it finds, so the slot's order is the stored pieces and then the new one; a plain
 * replacement would take that piece off the screen while leaving it in the slot, where Save
 * would build the memory without it and then let the whole slot go, deleting it (fix round 1).
 */
function restoreUnderCaptures(setPieces, stored) {
  setPieces((previous) => {
    const restored = new Set(stored.map((piece) => piece.localId));
    return [...stored, ...previous.filter((piece) => !restored.has(piece.localId))];
  });
}

/**
 * Which draft each slot was left holding by a save that worked: slot → `draftIdentity` of the
 * pieces that were saved.
 *
 * Module state, deliberately: what it guards against happens on the **next** mount, so it has
 * to outlive this screen. `clearAfterSave` runs once `createEntry` has resolved and can fail
 * on its own account -- it opens the database and runs a `DELETE` -- and `performSave` will
 * not report that as a failed save, because reporting a successful save as a failure is how a
 * memory gets written twice. What it leaves behind is a draft row for a memory that is already
 * in the Journal, and without this the next tap on + would restore it as an unsaved memory and
 * offer Save for the second copy.
 *
 * **It records the draft, not just the slot**, so that a draft can only ever be let go for being
 * the very one that was saved. Anything else in that slot is somebody's unsaved memory, and the
 * one thing worse than a phantom draft is letting go of a real one.
 *
 * **The comparison itself is not made here.** This is a name to ask by, not a decision: the name
 * goes to `CaptureDraftStore.clearAfterSave(slot, { onlyIfIdentity })`, which re-reads the slot
 * and compares it **inside the slot's lock**, the only place the comparison and the delete are
 * one step. Deciding it out here, from what the mount's `load` returned, would be decided before
 * a capture that queues behind that read and lands before the delete -- and the delete would
 * then take that piece and its media with it. Fix round 1; the race is driven in both suites.
 *
 * What the identity cannot see is **typing into a note that is already there**, which leaves
 * every id exactly as it was -- so `handleChangeText` forgets the slot outright. From the first
 * keystroke after that save, the slot holds something that was never saved.
 *
 * **Its limit, said rather than hidden:** it lives in memory, so it does not survive the app
 * being force-closed between the failed clear and the next +. There the leftover draft comes
 * back, indistinguishable from a genuine unsaved memory, and so it is shown -- the safe
 * direction, since SC-002 is zero pieces lost. Surviving that would mean recording the fact
 * *in* the draft row, which is a change to `CaptureDraftStore`'s slot model that the plan did
 * not anticipate, so it is reported rather than taken.
 */
const draftsLeftAfterSave = new Map();

export default function CaptureScreen({ route, navigation }) {
  const styles = useStyles();
  const { palette } = useLook();
  const insets = useSafeAreaInsets();
  const isEditMode = route?.params?.mode === 'edit';
  const entryLocalId = route?.params?.entryLocalId ?? null;
  const slot = isEditMode ? DraftSlot.EDIT : DraftSlot.NEW;
  /**
   * 046 write mode: an imported memory opened from the story backlog (`writeParams`). It is an
   * edit with a page around it -- the line "place · date · N photos", the question, Skip, Next
   * and, after saving, Back to the list. `serverEntryId` is the memory's SERVER id, which the
   * backlog and Skip speak; `entryLocalId` is still the row the edit saves.
   */
  const isWriteMode = isEditMode && route?.params?.writeMode === true;
  const serverEntryId = route?.params?.serverEntryId ?? null;
  const routeMemory = route?.params?.memory ?? null;
  /** 086: the list that opened this page; present means the screen underneath is that list. */
  const writeReturnTo =
    typeof route?.params?.writeReturnTo === 'string' ? route.params.writeReturnTo : null;
  /**
   * An audience the person has **already** chosen somewhere else, for the save sheet to open on.
   *
   * The Journal's quick bar carries its own "Who can see this?" picker, and every one of its
   * three controls sends what the picker was left on (`JournalScreen.openCapture`). Without
   * this, somebody who picked **Only me** there and then tapped Send -- or the camera, or the
   * microphone -- reached a sheet pre-selecting **Family**: their choice discarded, and the
   * replacement *wider* than what they asked for, which is the unsafe direction of this
   * project's "sharing fails closed" rule (fix round 1 after the whole-branch review,
   * Important 2; the camera and microphone in round 2, item 3).
   *
   * `undefined` when nothing carried one -- the + over every tab, for instance -- and then the
   * sheet uses FR-010's own Family. Deliberately not defaulted to `'family'` here: the
   * pre-selection is the sheet's rule, and stating it in two places is how the two drift apart.
   *
   * It is a pre-selection and nothing more. FR-011 still holds: nothing is saved without a tap,
   * and this value is never sent anywhere by itself -- a new memory's audience only ever comes
   * from `handleAudienceChosen`, and an edit sends none at all.
   */
  const carriedAudience = route?.params?.audience;

  const { user, accessToken } = useAuth();
  const [journalId, setJournalId] = useState(null);
  const { createEntry, updateEntry, deleteEntry } = useJournal(journalId, { autoFetch: false });

  /** The memory being captured, in capture order. The array *is* the order (FR-005). */
  const [pieces, setPieces] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAudienceSheetOpen, setIsAudienceSheetOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [captureError, setCaptureError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  /** SAVED_MESSAGE, once the memory is saved and something after it did not finish. */
  const [savedNotice, setSavedNotice] = useState(null);
  /**
   * The audience already chosen for this memory, so Try again does not ask again (FR-017).
   * Null until the sheet has been answered, which is also the only time a save can fail.
   */
  const [chosenAudience, setChosenAudience] = useState(null);
  const [permissionNotice, setPermissionNotice] = useState(null);
  /** Which note should take the keyboard, and a nonce so the same one can be asked twice. */
  const [focusRequest, setFocusRequest] = useState(null);
  /**
   * Whether this edit has become an unsaved edit -- which is what the status line says, and
   * which is true only once a change has reached the draft store (FR-013). Set when the slot
   * is written, not when the keystroke arrives: "Changes kept" is a claim about the phone.
   */
  const [hasEditChanges, setHasEditChanges] = useState(false);
  /**
   * T033: Date & time and Place, as the Edit memory screen's own two rows show them (FR-002,
   * FR-008, FR-009). Both are read once from the memory itself, in the edit-mode mount effect
   * below, and from then on are this screen's own state -- `CalendarSheetBody` and
   * `LocationPicker` are presentational and report a pick upward rather than owning the value
   * (see each component's own header). `null` until the memory has been read; the two rows
   * render in edit mode only, so a new memory never reads them.
   *
   * `editDatePrecision` defaults to `'day'`, matching `formatPeriodDate`'s own "an absent
   * precision renders as a day" rule and `editBasisRef`'s `entry.datePrecision ?? 'day'` a few
   * lines up -- the same memory read twice should not disagree with itself about what an
   * absent precision means.
   */
  const [editDate, setEditDate] = useState(null);
  const [editDatePrecision, setEditDatePrecision] = useState('day');
  const [editTime, setEditTime] = useState(null);
  /**
   * Whether the day or time shown has actually changed from the memory's own (FR-009): Save
   * sends `date`/`datePrecision`/`time` together only when this is true. Set only by
   * `handleCalendarPick`/`handleCalendarTimeChange` -- opening the calendar and leaving it again
   * with no pick never reaches either, so it stays false and nothing travels (FR-009's "unless
   * a day is picked").
   */
  const [dateTimeChanged, setDateTimeChanged] = useState(false);
  /** The memory's own place, as the Place row shows it -- same loading rule as the two above. */
  const [editLocation, setEditLocation] = useState(null);
  /**
   * Whether Place has actually changed, and which way: `'set'` once a new place has been
   * picked, `'removed'` once Remove place has been chosen, `null` while untouched. Read rather
   * than compared against the memory's own value at Save time, because picking the memory's own
   * exact place back is still a change the person made, not a no-op -- and because there is no
   * cheap, reliable equality to compare a place by once reverse-geocoded fields may differ.
   */
  const [locationChange, setLocationChange] = useState(null);
  /** Whether the Date & time full screen (`CalendarSheetBody`, `anyPastDay` mode) is open. */
  const [isDateSheetOpen, setIsDateSheetOpen] = useState(false);
  /** Whether the Place full screen (`LocationPicker`, `fullScreen` mode) is open. */
  const [isPlaceSheetOpen, setIsPlaceSheetOpen] = useState(false);
  /**
   * 098 (fix round after whole-branch review, Critical 1; FR-007, FR-010, US3): the author's own
   * server-worked-out guess for this memory, shown in the Place row's own slot in place of the
   * ordinary "Add place"/place-name row, when there is a guess and no real place yet.
   *
   * `locationGuess` is "Shown, never stored on the phone" (data-model.md) -- the local read this
   * screen already does (`JournalService.getEntry`, below) never carries it, so it is fetched
   * fresh from the Hub by this memory's own server id, once, in the same edit-mode mount effect
   * that reads everything else. `null` until that read resolves (or the memory has no server id
   * yet, or carries no guess) -- the row renders nothing then, same as `LocationGuessRow` itself.
   */
  const [editLocationGuess, setEditLocationGuess] = useState(null);
  /** 098 follow-up: where that guess came from (`locationGuessSource`), or `null` if not known. */
  const [editGuessSource, setEditGuessSource] = useState(null);
  /**
   * This session's own "already acted on the guess" flag (confirm/remove, both direct Hub
   * calls with no local draft of their own -- see each handler's own comment). Confirm also
   * sets `editLocation`, which alone would take the guess row off screen via the "no real
   * place yet" check below, but remove does not, so this flag is read explicitly too.
   */
  const [guessDismissed, setGuessDismissed] = useState(false);
  /**
   * Whether the guess's own full-screen "change" picker is open -- a second, separate
   * `LocationPicker` instance from the ordinary Place row's own (`isPlaceSheetOpen` below),
   * because it is seeded with the guess's own coordinates rather than `editLocation`. Its own
   * `onSelect` is `handlePlaceSelected`, the exact same handler the ordinary Place row's picker
   * already uses -- so "change" defers to this screen's own existing Save mechanics
   * (`editLocation`/`locationChange`/`startEditDraft`) exactly like every other edit here,
   * rather than committing anything to the server itself (fix round after whole-branch review,
   * Important 1: a direct `updateEntry` call here would need to reconstruct this screen's own
   * live `pieces`/date/time state by hand to avoid sending something stale -- reusing the
   * existing mechanics sidesteps that risk entirely rather than re-solving it).
   */
  const [showGuessLocationPicker, setShowGuessLocationPicker] = useState(false);
  /** Write mode: the words are saved, so the page offers Back to the list and Next. */
  const [writeSaved, setWriteSaved] = useState(false);
  /** Write mode: what Skip or Next has to say (a failure, or nothing left). */
  const [writeNotice, setWriteNotice] = useState(null);
  /** Write mode: Next found nothing left, so Back to the list is offered without a save. */
  const [nothingLeft, setNothingLeft] = useState(false);
  const [writeBusy, setWriteBusy] = useState(false);
  /** Skip or Next in flight; a ref so a second tap in the same tick is refused. */
  const writeBusyRef = useRef(false);
  /** Read by the `beforeRemove` listener, which is registered once. */
  const unsavedWordsRef = useRef(false);
  unsavedWordsRef.current = isWriteMode && hasEditChanges && !writeSaved;
  /** Set once leaving has been agreed to, so the question is not asked twice. */
  const leavingAllowedRef = useRef(false);
  /**
   * Skip or Next asked the leave question and the person chose to leave: the `beforeRemove` that
   * their `replace` fires discards the words without asking again. Cleared when they do not
   * navigate after all (a failed fetch, nothing left), so the words stay.
   */
  const leaveConfirmedRef = useRef(false);

  const mountedRef = useRef(true);
  /**
   * The memory being edited, as a promise, so that **the first change can wait for it**.
   *
   * `startEdit` replaces the slot with the pieces it is given, and every capture button is
   * live while the memory is still being read. A Type tap inside that window, answered with
   * the pieces as they stood (none), would write an edit draft holding the new note and not
   * one of the memory's own -- and reopening that draft later would find every existing piece
   * missing from it. A promise rather than state because what reads it is an event handler
   * that has to wait, not a render.
   */
  const savedPiecesRef = useRef(null);
  /**
   * The memory's blocks that are **not** pieces, re-emitted after the pieces on save, so an
   * edit cannot quietly drop part of the memory. See `piecesOfEntry`. Always empty for a new
   * memory, which has nothing to carry.
   */
  const carriedBlocksRef = useRef([]);
  /**
   * What an edit was read from, as a promise: `{baseUpdatedAt, date, datePrecision}` (046).
   *
   * `baseUpdatedAt` is the server `updatedAt` of the copy this edit's pieces came from -- the
   * row's `serverUpdatedAt` **as the editor read it**, or, for an unsaved edit reopened, the one
   * that edit was kept with. It is taken once, here, and never read from the row again: a pull
   * while the editor is open moves the row on, and saving with that later time would tell the
   * server this phone had seen the web's words, so the save could erase them (data-model,
   * stale-save rule). Null when there is none, and then nothing is sent. `date` and
   * `datePrecision` are the memory's own day, for the "no wrong place" rule.
   *
   * A promise for the same reason as `savedPiecesRef`: a change can arrive before the read.
   * Null for a new memory, which is not an edit of any copy.
   */
  const editBasisRef = useRef(null);
  /**
   * Whether the `edit` slot exists and is in the draft store's hand. Until it is, `updateText`
   * has nothing to write into -- it is synchronous and throws on a cold cache, by design -- so
   * a keystroke has to queue behind `startEdit` rather than be thrown away for arriving half a
   * tick early.
   */
  const editDraftLiveRef = useRef(false);
  /** The one `startEdit` for this session, so a second change does not begin a second edit. */
  const editStartRef = useRef(null);
  /**
   * 098: this memory's own server id, read once in the edit-mode mount effect below, purely so
   * `handleGuessConfirm`/`handleGuessRemove` (which fire later, from a tap, long after that
   * effect's own closure is gone) have something to call the Hub with. A ref, not state: it is
   * never rendered, and the memory's server id cannot itself change while this screen is open.
   */
  const editEntryServerIdRef = useRef(null);
  /** A note being added, as a second tap can see it before any render has happened. */
  const typeInFlightRef = useRef(false);
  /**
   * The `localId`s whose removal this screen has accepted, so that no two of them can empty
   * the memory between them (see `handleRemoveConfirmed`).
   *
   * A set rather than a count because what it has to answer is *which* pieces are still part of
   * this memory, asked from a closure whose `pieces` may be a render behind: counting down from
   * a stale length would be wrong in both directions, and an id either is in the set or is not.
   */
  const removingRef = useRef(new Set());
  /**
   * How many removals are between their confirmation and the store having recorded them.
   *
   * The mirror of `capturesInFlightRef`, and it exists for the mirror hazard: Save must not
   * begin while a removal's file delete is still in flight, or the save copies a file the
   * delete then takes (see SAVE_IN_FLIGHT_MESSAGE for the loss, which is the same one in the
   * other direction). ⚠ **Not `removingRef.current.size`**: that set keeps the ids of removals
   * that *worked*, on purpose, so a size test would disable Save for good after the first one.
   * Counted before the first await and released in a `finally`, exactly as the capture count is.
   */
  const removalsInFlightRef = useRef(0);
  /**
   * How many captures are between the shutter and the draft store. Above zero means a piece
   * has been captured that `pieces` does not have yet, so there is nothing safe to build a
   * memory from. A ref rather than state because Save has to see the increment in the same
   * tick as the capture that made it, before any render.
   */
  const capturesInFlightRef = useRef(0);
  /**
   * Whether anything at all has been captured since this screen opened. Set before the first
   * await of the first capture and never cleared, because what reads it is asking "could this
   * slot be holding something the mount's read did not know about?" and once the answer is yes
   * it stays yes. A ref for the same reason as the counter above: the mount's read resolves in
   * a closure that was made with `pieces` empty, so state cannot answer it (fix round 1).
   */
  const capturedSinceMountRef = useRef(false);
  /**
   * Whether a save is between its first line and its outcome. A ref rather than `isSaving`
   * for the same reason as the two above: both of Save's callers are taps, and Try again's
   * second tap in a tick cannot wait for a render -- and two of them would be two memories.
   * Released only where nothing was written (see `performSave`).
   */
  const saveInFlightRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ============================================================
  // The keyboard (013 fix T12)
  // ============================================================

  const pieceScrollRef = useRef(null);
  /** Read by the keyboard handler, which is subscribed once and must not see a stale list. */
  const lastPieceIsNoteRef = useRef(false);
  lastPieceIsNoteRef.current = pieces[pieces.length - 1]?.kind === 'text';
  const [isKeyboardShown, setIsKeyboardShown] = useState(false);

  /**
   * iOS announces the keyboard *before* it moves, so the bottom inset is dropped in step with
   * it; elsewhere only the Did events exist. While it is up the keyboard already covers the
   * home-indicator area, so keeping the inset would leave a gap above it. When it opens with
   * the last piece a note -- which Type makes almost always the one being typed -- the list
   * scrolls to the end so the note stays visible above the keyboard.
   */
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const subscriptions = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => {
        if (mountedRef.current) setIsKeyboardShown(true);
      }),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
        if (mountedRef.current) setIsKeyboardShown(false);
      }),
      Keyboard.addListener('keyboardDidShow', () => {
        if (lastPieceIsNoteRef.current) pieceScrollRef.current?.scrollToEnd?.({ animated: true });
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription?.remove?.());
  }, []);

  /** Which journal a saved memory belongs to, as `JournalScreen` resolves it. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const id = await SettingsService.getOrCreateDefaultJournal(user?.id ?? null);
        if (!cancelled) setJournalId(id);
      } catch (error) {
        // Nothing is shown here: it costs nothing until Save, and Save reports its own
        // failure with the draft left intact rather than guessing at a journal.
        console.warn('[CaptureScreen] could not resolve the default journal', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  /**
   * Write the unsaved memory now (FR-012).
   *
   * Fire-and-forget, and the rejection is caught here, because every caller is a synchronous
   * one with nowhere to await: an `AppState` handler, a `TextInput`'s `onBlur`, and Close.
   *
   * A failure says nothing on screen on purpose. The store leaves the slot unwritten when a
   * write fails, precisely so the next flush retries it, so the memory **is** still on the
   * phone -- and the one thing this screen may never do is tell somebody a memory was lost
   * when it was not.
   */
  const flushDraft = useCallback(
    (reason) => {
      (async () => {
        try {
          await CaptureDraftStore.flush(slot);
        } catch (error) {
          console.warn(
            `[CaptureScreen] the unsaved memory could not be written (${reason}); it is still ` +
              'in the draft store and the next write will retry it',
            error,
          );
        }
      })();
    },
    [slot],
  );

  /**
   * FR-012's "immediately when the app leaves the foreground", which is the trigger that
   * covers the phone locking, an incoming call and the app being closed by the system
   * afterwards: from this screen all three arrive as one `AppState` change, and after it the
   * app may never run again.
   *
   * **Leaving, not arriving.** `active` is the way back, has nothing to save from, and a
   * flush there would be a database write on every unlock. `inactive` is iOS's incoming call
   * and app switcher; `background` is the lock and the switch away (research R7).
   *
   * Not branched on the mode: an edit slot that has had no change is not unwritten, and the
   * store's `flush` does nothing for a slot with nothing to write.
   */
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background' || next === 'inactive') {
        flushDraft(`AppState → ${next}`);
      }
    });
    return () => subscription?.remove?.();
  }, [flushDraft]);

  /**
   * The unsaved memory, if there is one (FR-013: tapping + reopens it).
   *
   * It is also what puts this slot in the draft store's hand before anything can type into
   * it -- `updateText` is synchronous and throws on a cold cache, by design.
   *
   * Edit mode does **not** load here: an edit's pieces come from the memory itself, and its
   * slot is written only on the first change, so that opening Edit and closing unchanged
   * leaves nothing behind (FR-013). The effect below is its mount.
   */
  useEffect(() => {
    if (isEditMode) return undefined;

    // 098 T015 (FR-001, Acceptance Scenario 1/5): ask the phone's own permission box once, as
    // this new (non-edit) capture session starts -- never for Edit, since this effect already
    // returned above for that case. `askOnce` is itself the once-ever gate (already asked, the
    // Settings switch off, or the system permission already settled all resolve to a no-op
    // inside it), so nothing here needs to re-check any of that, and nothing here renders a
    // card, banner or modal of the app's own for it.
    void LocationAskState.askOnce(true);

    let cancelled = false;
    (async () => {
      let draft;
      try {
        draft = await CaptureDraftStore.load(slot);
      } catch (error) {
        console.warn('[CaptureScreen] could not read the unsaved memory', error);
        return;
      }
      if (cancelled) return;
      // 076: on the phone browser, photos or recordings the old page took with it were dropped
      // from the draft; say so in plain words (native never sets this). Said when the draft is
      // really restored -- or when nothing at all is left of it -- never for one let go below.
      if (!draft?.pieces?.length) {
        if (draft?.droppedMessage) setPermissionNotice(draft.droppedMessage);
        return;
      }

      // Is this the very draft the last save already wrote as a memory, left behind only
      // because letting it go failed (see `draftsLeftAfterSave`)? If it is, it is not an
      // unsaved memory: it is let go rather than restored, because restoring it would offer
      // Save for a memory that is already in the Journal.
      //
      // **Not if anything has been captured since this screen opened.** The read above is a
      // cold database read and every capture button is live throughout it, so a photograph or
      // a note can land while it is in flight -- queued on the slot's lock, and so *before*
      // any delete issued from here. Letting go then deletes that piece and the media already
      // copied into the slot's folder, and SC-002 is zero pieces lost. Nothing is deleted and
      // nothing is restored in that case: the already-saved pieces stay in the slot, unoffered
      // and unsaveable from here, and the next mount that opens on a quiet window lets them
      // go. The store re-checks the identity inside the slot's lock as well, which is the only
      // place the comparison and the delete are one step -- so the two guards are independent.
      const identity = draftIdentity(draft.pieces);
      if (identity !== null && draftsLeftAfterSave.get(slot) === identity) {
        if (capturedSinceMountRef.current) {
          // Neither let go nor restored. Not let go, because the slot is no longer only what
          // was read -- it also holds the capture, which a delete would take. Not restored
          // either, because these pieces *are* a memory already in the Journal and putting
          // them back on screen would offer Save for a second copy of it; the person is
          // looking at the piece they have just captured, which is the unsaved memory here.
          // The marker stays, so a later mount with a quiet window still lets them go.
          console.warn(
            '[CaptureScreen] an already-saved draft was found after something was captured ' +
              'in the same window; it is left in the slot rather than deleted under the capture',
          );
          return;
        }
        try {
          const letGo = await CaptureDraftStore.clearAfterSave(slot, {
            onlyIfIdentity: identity,
          });
          if (letGo) {
            draftsLeftAfterSave.delete(slot);
            return;
          }
          // The store found something else in the slot, so this is not the draft that was
          // saved after all. It is restored below, like any other unsaved memory, and the
          // marker is left alone so a later mount can still recognise it.
          //
          // Re-checked after this await like every other one in this effect: the screen can
          // have gone while the store was deciding, and nothing below should then run.
          if (cancelled) return;
        } catch (error) {
          // Still there, and still not an unsaved memory. The next + tries again.
          console.warn(
            '[CaptureScreen] the draft of an already-saved memory still could not be let go',
            error,
          );
          return;
        }
      }

      if (draft.droppedMessage) setPermissionNotice(draft.droppedMessage);
      // Restored *underneath* anything captured while the read was in flight, never over the
      // top of it -- see `restoreUnderCaptures`.
      restoreUnderCaptures(setPieces, draft.pieces);
    })();
    return () => {
      cancelled = true;
    };
  }, [isEditMode, slot]);

  /**
   * Edit mode's mount: the memory, and the unsaved edit of it if there is one (FR-018).
   *
   * Two reads, in this order, and both matter:
   *
   *   1. **`getEditFor`**, which is also the lifecycle's own cleanup: the store discards an
   *      `edit` slot whose memory has gone, folder and all, on its way past (FR-013,
   *      round-2 L2). An unsaved edit of a *different* memory is not this one's and is left
   *      exactly where it is -- asking whether to discard it is the Journal's, not this
   *      screen's (T060) -- and the first change here takes it away, which is `startEdit`'s
   *      documented behaviour.
   *   2. **`JournalService.getEntry`**, for the pieces, for the audience Save keeps, and for
   *      the blocks that are not pieces.
   *
   * **Nothing is written.** No `load`, no `startEdit`: opening Edit and closing again leaves
   * no `edit` slot at all (round-2 M5). The first change is what begins one.
   */
  useEffect(() => {
    if (!isEditMode) return undefined;

    let cancelled = false;

    const reading = (async () => {
      const existing = await CaptureDraftStore.getEditFor(entryLocalId);
      const entry = await JournalService.getEntry(entryLocalId);
      if (!entry) {
        throw new Error(`[CaptureScreen] there is no memory ${entryLocalId} to edit`);
      }
      return { entry, existing, ...piecesOfEntry(entry) };
    })();

    // The memory's own pieces, for the first change to be answered with (see
    // `savedPiecesRef`). The `catch` is not the error handling -- that is below, on the read
    // itself -- it is there so a failed read is not also an unhandled rejection.
    const savedPieces = reading.then(({ pieces: saved }) => saved);
    savedPieces.catch(() => {});
    savedPiecesRef.current = savedPieces;

    // Which copy this edit is of (see `editBasisRef`). An unsaved edit of this memory that is
    // being picked up again was read from an earlier copy, and keeps that one -- or none, for a
    // draft kept before 046, which then sends none.
    const basis = reading.then(({ entry, existing }) => ({
      baseUpdatedAt: existing?.pieces?.length
        ? existing.baseUpdatedAt ?? null
        : entry.serverUpdatedAt ?? null,
      date: entry.date ?? null,
      datePrecision: entry.datePrecision ?? 'day',
    }));
    basis.catch(() => {});
    editBasisRef.current = basis;

    (async () => {
      let memory;
      try {
        memory = await reading;
      } catch (error) {
        console.warn('[CaptureScreen] the memory being edited could not be read', error);
        // Nothing was written and nothing was changed, and the banner says exactly that.
        // `pieces` stays empty, so Save is down and cannot replace the memory with nothing.
        if (!cancelled && mountedRef.current) setCaptureError(EDIT_LOAD_FAILED_MESSAGE);
        return;
      }
      if (cancelled) return;

      carriedBlocksRef.current = memory.carried;

      // T033: the Date & time and Place rows' starting values, read once from the memory
      // itself -- never from `memory.existing`, the possible unsaved edit, which carries only
      // pieces (`CaptureDraftStore`'s slot model has no notion of a date, a time or a place; see
      // `editDate`'s own comment). An unfinished edit therefore still shows the memory's own
      // current date, time and place here, exactly as if nothing had been started yet.
      setEditDate(memory.entry.date ?? null);
      setEditDatePrecision(memory.entry.datePrecision ?? 'day');
      setEditTime(memory.entry.time ?? null);
      setEditLocation(memory.entry.location ?? null);

      // 098 (fix round after whole-branch review, Critical 1): reset this session's own guess
      // state before the fresh-fetch below settles, then fetch `locationGuess` from the Hub
      // directly -- the local read just above (`JournalService.getEntry`) never carries it
      // (data-model.md: "Shown, never stored on the phone"), so there is nothing to read it
      // from here. A memory that has never synced carries no server id yet and so can never
      // carry a guess either; the fetch is skipped rather than attempted with nothing to ask
      // for. Not awaited: a slow or failed guess check must never hold up pieces being restored
      // below, and a failure here is swallowed (logged, not surfaced) -- the row simply does
      // not appear, the same outcome a real "no guess" answer would give.
      setEditLocationGuess(null);
      setEditGuessSource(null);
      setGuessDismissed(false);
      setShowGuessLocationPicker(false);
      editEntryServerIdRef.current = memory.entry.serverId ?? null;
      if (memory.entry.serverId) {
        JournalApi.getEntry(memory.entry.serverId)
          .then((serverEntry) => {
            if (cancelled || !mountedRef.current) return;
            const guess = serverEntry?.locationGuess ?? null;
            setEditLocationGuess(guess);
            if (!guess?.fromEntryId) return undefined;
            // The lending memory is the author's own too; its time is what the note names.
            return JournalApi.getEntry(guess.fromEntryId).then((fromEntry) => {
              if (cancelled || !mountedRef.current) return;
              setEditGuessSource(locationGuessSource(guess, serverEntry, fromEntry));
            });
          })
          .catch((error) => {
            console.warn('[CaptureScreen] could not check for a location guess', error);
          });
      }

      if (memory.existing?.pieces?.length) {
        // An unsaved edit of this very memory (US2-7): it is the newer of the two, and the
        // slot is already in the store's hand, so there is nothing to start.
        editDraftLiveRef.current = true;
        editStartRef.current = Promise.resolve();
        setHasEditChanges(true);
        restoreUnderCaptures(setPieces, memory.existing.pieces);
        return;
      }

      restoreUnderCaptures(setPieces, memory.pieces);
    })();

    return () => {
      cancelled = true;
    };
  }, [entryLocalId, isEditMode]);

  /**
   * Begin keeping this edit on the phone, once, on the first change (FR-013).
   *
   * Everything about it is shaped by one thing: `startEdit` *replaces* the slot's pieces with
   * what it is given, so it must be given the memory's own pieces, and it must therefore wait
   * for them. See `savedPiecesRef`.
   *
   * @returns {Promise<void>} resolved once the slot exists, rejected if it could not be made
   */
  const startEditDraft = useCallback(() => {
    if (!editStartRef.current) {
      const starting = (async () => {
        const saved = await savedPiecesRef.current;
        if (!Array.isArray(saved)) {
          // Refused rather than started empty. `startEdit` replaces the slot with what it is
          // given, so starting one here without the memory's pieces would write an edit that
          // is missing every piece the memory has -- a loss, where a refusal is only a change
          // that was not kept, and said so.
          throw new Error(
            '[CaptureScreen] the memory being edited has not been read yet, so there is ' +
              'nothing to start this edit from',
          );
        }
        // The copy those pieces were read from goes into the draft with them, so an edit kept
        // and reopened later still saves against the copy it was made from.
        const basis = await editBasisRef.current?.catch(() => null);
        await CaptureDraftStore.startEdit(entryLocalId, saved, {
          baseUpdatedAt: basis?.baseUpdatedAt ?? null,
        });
        // Before anything else is told: from here on a keystroke can be written straight.
        editDraftLiveRef.current = true;
        if (mountedRef.current) setHasEditChanges(true);
      })();
      editStartRef.current = starting;
      // Whoever asked for the change reports the failure -- it is their message to show. This
      // only stops an unhandled rejection, and lets the next change try again.
      starting.catch(() => {
        if (editStartRef.current === starting) editStartRef.current = null;
      });
    }
    return editStartRef.current;
  }, [entryLocalId]);

  // ============================================================
  // Capturing
  // ============================================================

  /**
   * Stamp a capture with where it happened and record it, in that order (FR-004).
   *
   * The piece kept on screen is the one the **store** hands back, pointing at the durable
   * copy under `documentDirectory/capture-drafts/<slot>/`, not the cache uri the camera or
   * the recorder handed up.
   *
   * It never rejects. `onClip` and `onShot` are called and not awaited, so a rejection here
   * would reach nobody at all; and the one thing FR-002's "any number of pieces" cannot
   * survive is a lost capture that looks like nothing having happened. A failure leaves every
   * earlier piece untouched, because nothing is appended until the store has it.
   */
  const addCapturedPiece = useCallback(
    async (piece) => {
      // Counted before the first await, released however this ends, so that Save can tell
      // "nothing captured" from "captured, not recorded yet" (CAPTURE_IN_FLIGHT_MESSAGE).
      capturesInFlightRef.current += 1;
      // Before the first await as well, and never unset: from here on this slot may hold
      // something the mount's read did not see, so no draft may be let go for being the one a
      // previous save wrote (see `draftsLeftAfterSave`).
      capturedSinceMountRef.current = true;
      try {
        // A new piece is a change, and an edit becomes an unsaved edit on its first change and
        // not before (FR-013). Before the stamp rather than after it: `withLocation` waits on
        // a fix, up to four seconds on a cold GPS, and the slot has to exist before `addPiece`
        // can put anything in it either way.
        if (isEditMode) await startEditDraft();

        // No wrong place (046): words typed or spoken more than 2 calendar days after the
        // memory's day were not written where the memory happened, so the phone's current
        // position is not put on them. A new memory is today's, so this is edits only.
        const basis = isEditMode ? await editBasisRef.current?.catch(() => null) : null;
        const writtenLongAfter =
          !!basis &&
          WRITTEN_KINDS.has(piece?.kind) &&
          isWrittenLater(piece.writtenOn ?? writtenOnAt(), basis.date, basis.datePrecision);

        const stamped = writtenLongAfter ? piece : await CaptureLocation.withLocation(piece);
        const stored = await CaptureDraftStore.addPiece(slot, stamped);
        if (!mountedRef.current) return null;
        setPieces((previous) => [...previous, stored]);
        // This one line carries three unrelated things, and a success is honest evidence
        // about only two of them. A clip that recorded says nothing about a note whose
        // keystrokes reached no draft, so TEXT_NOT_KEPT_MESSAGE -- the one of the three that
        // means something a person wrote is not being kept -- outlives it. The transient
        // instructions clear, which is what they are for.
        setCaptureError((previous) =>
          previous === TEXT_NOT_KEPT_MESSAGE ? previous : null,
        );
        return stored;
      } catch (error) {
        console.warn('[CaptureScreen] a capture could not be kept', error);
        if (mountedRef.current) setCaptureError(lostCaptureMessage(piece?.kind));
        return null;
      } finally {
        capturesInFlightRef.current -= 1;
      }
    },
    [isEditMode, slot, startEditDraft],
  );

  /**
   * Type: a new note, or back to the note already at the end.
   *
   * Tapping Type twice must not leave an empty note behind the one being written in, and a
   * note is *not* hoisted to the top of the memory (FR-005) -- it is added where the person
   * is, at the end.
   */
  const handleType = useCallback(async () => {
    const last = pieces[pieces.length - 1];
    if (last?.kind === 'text') {
      setFocusRequest((previous) => ({
        localId: last.localId,
        nonce: (previous?.nonce ?? 0) + 1,
      }));
      return;
    }

    // A ref, written synchronously, because a second tap cannot wait for a render: the check
    // above reads `pieces`, which does not contain the note the first tap is still adding, so
    // without this an ordinary double-tap leaves two empty notes -- one of them behind the
    // keyboard. The same guard the capture components keep on their own shutters.
    if (typeInFlightRef.current) return;
    typeInFlightRef.current = true;

    let stored;
    try {
      const capturedAt = new Date();
      stored = await addCapturedPiece({
        localId: uuidv4(),
        kind: 'text',
        content: '',
        // An instant, exactly as the phone's clock reads it (research R8, Principle III).
        capturedAt: capturedAt.toISOString(),
        // The day it was written: the phone's LOCAL calendar day at this moment, not at save
        // and never a UTC date (046 FR-012). Stamped once; no edit rewrites it.
        writtenOn: writtenOnAt(capturedAt),
        // FR-005: words added with "Add more words" (Type, in edit mode) are marked as added
        // later. Correcting the ORIGINAL words is an ordinary edit and never reaches this --
        // `handleChangeText` only ever changes `content` on a piece already on screen, and
        // never sets this flag on it.
        ...(isEditMode ? { addedLater: true } : {}),
      });
    } finally {
      typeInFlightRef.current = false;
    }

    if (stored) {
      setFocusRequest((previous) => ({
        localId: stored.localId,
        nonce: (previous?.nonce ?? 0) + 1,
      }));
    }
  }, [addCapturedPiece, isEditMode, pieces]);

  /**
   * Write some typed words into the slot the store is holding.
   *
   * Never allowed to throw past here: `updateText`'s refusal is the one outcome FR-012
   * forbids being quiet about, and the message for it is the same wherever it comes from.
   */
  const keepTypedText = useCallback(
    (localId, content) => {
      try {
        CaptureDraftStore.updateText(slot, localId, content);
      } catch (error) {
        console.error('[CaptureScreen] the typed text reached no draft', error);
        if (mountedRef.current) setCaptureError(TEXT_NOT_KEPT_MESSAGE);
      }
    },
    [slot],
  );

  /** A keystroke. Synchronous all the way down: typing never waits for a copy. */
  const handleChangeText = useCallback(
    (piece, content) => {
      // A keystroke is the one change a draft's piece identity cannot see, so it is said here
      // outright: from now on this slot holds something that was never saved. See
      // `draftsLeftAfterSave`.
      draftsLeftAfterSave.delete(slot);

      setPieces((previous) =>
        previous.map((candidate) =>
          candidate.localId === piece.localId ? { ...candidate, content } : candidate,
        ),
      );

      if (isEditMode && !editDraftLiveRef.current) {
        // The first keystroke of an edit is what makes it an unsaved edit (FR-013), and there
        // is no slot to write into until `startEdit` has made one. So this one keystroke -- and
        // any that land while that is in flight -- queue behind it, in the order they arrived,
        // rather than being dropped for being half a tick early. The slot is written with the
        // memory's pieces and the words are applied over the top, which is why both calls
        // happen and in that order.
        startEditDraft().then(
          () => keepTypedText(piece.localId, content),
          (error) => {
            console.error('[CaptureScreen] the edit could not be started, so the typed text ' +
              'reached no draft', error);
            if (mountedRef.current) setCaptureError(TEXT_NOT_KEPT_MESSAGE);
          },
        );
        return;
      }

      keepTypedText(piece.localId, content);
    },
    [isEditMode, keepTypedText, slot, startEditDraft],
  );

  /**
   * The keyboard has left a note: the person has stopped typing, so write it now rather than
   * waiting out the store's half-second debounce (FR-012, research R7). This is the caller
   * `PieceList`'s `onBlurText` has been waiting for since T030.
   */
  const handleBlurText = useCallback(() => {
    flushDraft('the keyboard left a note');
  }, [flushDraft]);

  /**
   * What stops **getting rid of something** this instant, in words, or null.
   *
   * Shared by Remove, Discard and Discard changes, because the hazard is theirs jointly: all
   * three delete something the save in flight may still be copying out of the draft folder. See
   * SAVE_IN_FLIGHT_MESSAGE for what that costs. It is the mirror of `saveBlockedMessage`, which
   * is the same guard from the other side -- a save held off while a capture is still landing --
   * and it is said rather than ignored for the same reason: a control that silently does
   * nothing is indistinguishable from one that is broken.
   *
   * `saveInFlightRef` rather than `isSaving` for the reason the ref exists at all: both of
   * these are taps, and a tap in the same tick as Save cannot wait for a render.
   *
   * ⚠ **In flight means in flight.** That ref stays set after a save that *worked*, on purpose,
   * so that Save stays down for good -- but such a save has finished, nothing is being copied
   * out of the draft folder any more, and the screen is only still up because the tidying up
   * after it did not finish. `savedNotice` is this screen's own record of exactly that, so it
   * is what tells the two states apart; without it this would answer "still saving" beside a
   * banner saying the memory is saved, which is the screen contradicting itself.
   */
  const takingAwayBlockedMessage = useCallback(
    () => (saveInFlightRef.current && !savedNotice ? SAVE_IN_FLIGHT_MESSAGE : null),
    [savedNotice],
  );

  /**
   * Take one piece back out of this memory, once the question has been answered (FR-036).
   *
   * Two orderings carry the whole of it:
   *
   *   - **In an edit, the draft is started first**, exactly as a capture does it. `startEdit`
   *     *replaces* the slot with the memory's own pieces, so there is nothing to remove from
   *     until it has run -- and a removal that ran before it would be undone by it, putting
   *     the piece back. A removal is a change like any other, and in an edit it is usually the
   *     first one, which is what makes the edit unsaved (FR-013).
   *   - **The row goes only once the draft no longer lists it.** A row that vanished from the
   *     screen but not from the draft would be back on the next open, so a failure keeps the
   *     row and says so (FR-017) -- and in an edit it leaves the draft `startEdit` had to make
   *     exactly where it is, holding the memory's own pieces, because that draft is the one a
   *     second attempt removes from and this screen does not delete on the way out of an error
   *     (FR-012, SC-002).
   *
   * The piece is taken out of `pieces` **by its `localId`**, never by re-reading the slot: a
   * capture still in flight is in the store's draft and not yet on screen, and replacing the
   * list with what the store hands back would put it on screen a render early -- or, worse,
   * take a piece off the screen that the list had and the store's answer did not.
   *
   * `draftsLeftAfterSave` needs nothing here, unlike a keystroke: a removal changes which
   * pieces the slot lists, so the draft's identity no longer matches the saved one and
   * `clearAfterSave` would refuse it anyway.
   */
  const handleRemoveConfirmed = useCallback(
    async (piece) => {
      // ⚠ **Asked again here, and this is not redundant.** The gate on the tap is only as good
      // as the confirmation being modal: what stops a save beginning between the tap and the
      // answer is that React Native's `Alert` blocks the screen underneath it. That is true
      // today and it is not this screen's to guarantee -- it already renders an in-app sheet of
      // its own (`SaveAudienceSheet`), so a confirmation built the same way would reopen the
      // window with every test still green. Two lines, and the answer is right either way
      // (whole-branch review round 2, point 3).
      const blocked = takingAwayBlockedMessage();
      if (blocked) {
        setCaptureError(blocked);
        return;
      }

      // ⚠ The last-remaining rule, defended where it is decided and not only where the control
      // is drawn. `PieceList` works `canRemove` out at render, so with two pieces both rows
      // carry a control -- and two questions answered in the same moment, before either
      // removal has reached a render, would take both and leave a memory of nothing: the state
      // the rule exists to forbid, and one that cannot be saved.
      //
      // Counted against `removingRef` rather than `pieces.length` alone, because the second of
      // those two answers is a closure made when both pieces were still there. Ids go in
      // synchronously, before the first await, and a **successful** removal leaves its id in:
      // the stale closure it is guarding against still lists the piece, so forgetting it would
      // reopen the window it was added to close. A failed one takes its id back out, so the
      // retry this screen explicitly offers is not refused.
      const remaining = pieces.filter(
        (candidate) => !removingRef.current.has(candidate.localId),
      );
      if (remaining.length <= 1) {
        console.warn(
          '[CaptureScreen] a removal was refused because it would have emptied this memory; ' +
            'getting rid of all of it is Discard',
        );
        return;
      }
      removingRef.current.add(piece.localId);
      // Before the first await and released however this ends, so that Save can tell "nothing
      // is being taken out" from "a removal is recorded but its file has not gone yet" -- the
      // mirror of the capture count, and of this handler's own refusal above.
      removalsInFlightRef.current += 1;

      try {
        if (isEditMode) await startEditDraft();
        const draft = await CaptureDraftStore.removePiece(slot, piece.localId);
        if (!draft) {
          // `null` is the store saying the slot holds no draft at all, so nothing was written
          // and the removal was **not** recorded (data-model, *Removing a piece*). It is the
          // same outcome as a failed write and gets the same words: the row stays rather than
          // vanishing from a screen while the store still lists it. A `localId` the draft does
          // not list is a different answer -- the draft, unchanged -- so a double tap still
          // succeeds quietly.
          throw new Error(
            `[CaptureScreen] the draft store holds no ${slot} draft, so the removal was not ` +
              'recorded',
          );
        }
        if (!mountedRef.current) return;
        setPieces((previous) =>
          previous.filter((candidate) => candidate.localId !== piece.localId),
        );
        // ⚠ **Its own failure, and nothing else.** The banner this screen may have put up for
        // an earlier attempt at this very removal says the piece is still part of the memory;
        // that has just stopped being true, and a false sentence beside a list contradicting it
        // is worse than no sentence (T073 review, Important 1).
        //
        // Deliberately narrower than `addCapturedPiece`'s clear, which takes down anything but
        // TEXT_NOT_KEPT_MESSAGE. That is coherent there -- the row it just added *is* the
        // evidence the retry worked -- and it is not here: removing a note is no evidence about
        // a photograph that failed to be kept, and taking `lostCaptureMessage` down would be
        // this screen quietly forgetting a piece somebody lost (whole-branch review, Minor 3).
        //
        // Both of this screen's own words about a removal, though: the refusal *and* the
        // "still saving" that held an earlier attempt off. A removal that has just gone through
        // is the one thing that makes both of them false.
        setCaptureError((previous) =>
          previous === REMOVE_FAILED_MESSAGE || previous === SAVE_IN_FLIGHT_MESSAGE
            ? null
            : previous,
        );
      } catch (error) {
        console.warn('[CaptureScreen] a piece could not be removed', error);
        // Back out, so the retry the message invites is not refused by the guard above.
        removingRef.current.delete(piece.localId);
        if (mountedRef.current) setCaptureError(REMOVE_FAILED_MESSAGE);
      } finally {
        removalsInFlightRef.current -= 1;
      }
    },
    [isEditMode, pieces, slot, startEditDraft, takingAwayBlockedMessage],
  );

  /**
   * FR-036: removing asks first, because nothing brings a removed piece back -- the same shape
   * as the discard confirmation below, down to the cancel and destructive buttons.
   *
   * The body is chosen from the **piece**, not from the mode: one edit holds pieces the memory
   * already had and pieces captured into that same edit, and the two are true of different
   * things. See `removalBodyFor`.
   */
  const handleRemovePress = useCallback(
    (piece) => {
      // Before the question, not after it: a question answered "Remove" is a promise, and this
      // is a window in which the screen cannot keep it (SC-002).
      const blocked = takingAwayBlockedMessage();
      if (blocked) {
        setCaptureError(blocked);
        return;
      }

      Alert.alert(
        `Remove this ${kindLabel(piece?.kind)}?`,
        removalBodyFor(slot, piece),
        [
          { text: 'Keep it', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              void handleRemoveConfirmed(piece);
            },
          },
        ],
      );
    },
    [handleRemoveConfirmed, slot, takingAwayBlockedMessage],
  );

  /** One clip per recording. `capturedAt` is when recording **started** (research R8). */
  const handleClip = useCallback(
    (clip) => {
      // Not returned: `onClip` ignores it, and `addCapturedPiece` never rejects anyway. An
      // `async` function also cannot throw synchronously, so the bar's 'handler-failed'
      // path -- which exists for a parent that threw -- cannot fire from here.
      void addCapturedPiece({
        localId: uuidv4(),
        kind: 'audio',
        uri: clip?.uri,
        capturedAt: clip?.capturedAt,
        // The LOCAL day the clip was recorded (its own capture instant), never a UTC date
        // (046 FR-012); today if the recorder reported no instant.
        writtenOn: writtenOnAt(clip?.capturedAt ?? undefined) ?? writtenOnAt(),
        duration: clip?.duration,
        waveform: clip?.waveform,
      });
    },
    [addCapturedPiece],
  );

  /** One piece per photo and per video (FR-008). A video carries no width or height. */
  const handleShot = useCallback(
    (shot) => {
      void addCapturedPiece({
        localId: uuidv4(),
        kind: shot?.kind,
        uri: shot?.uri,
        capturedAt: shot?.capturedAt,
        ...(shot?.width != null ? { width: shot.width } : {}),
        ...(shot?.height != null ? { height: shot.height } : {}),
        ...(shot?.kind === 'video' ? { duration: shot?.duration } : {}),
      });
    },
    [addCapturedPiece],
  );

  const handleCaptureFailed = useCallback((failure) => {
    // Reported, never swallowed: the capture is over and no piece was added, whichever
    // reason it carries. The camera's failure always names its `kind`; a failure that
    // somehow did not would rather say "piece" than guess at the wrong one.
    setCaptureError(lostCaptureMessage(failure?.kind));
  }, []);

  const handleVoiceCaptureFailed = useCallback(() => {
    // The voice bar's failure carries no `kind` -- it only records voice.
    setCaptureError(lostCaptureMessage('audio'));
  }, []);

  const handleRecordingChange = useCallback((recording) => {
    // `false` also arrives from the bar's unmount cleanup, so this has to be safe to receive
    // when the bar, or this screen, is already going away.
    if (mountedRef.current) setIsRecording(!!recording);
  }, []);

  // Phone browser (feature 076 T030): when the browser could not give a place (blocked, or not
  // available), say so in plain words. The memory is saved either way, without a place.
  useEffect(() => {
    const off = CaptureLocation.onLocationProblem?.((message) => setPermissionNotice(message));
    return () => off?.();
  }, []);

  const handleMicrophoneDenied = useCallback((message) => {
    // A phone browser sends its own plain-words message; the installed apps send nothing.
    setPermissionNotice(typeof message === 'string' && message ? message : MICROPHONE_DENIED_MESSAGE);
  }, []);

  const openSettings = useCallback(() => {
    Linking.openSettings?.();
  }, []);

  const openCamera = useCallback(() => {
    setIsMenuOpen(false);
    setIsCameraOpen(true);
  }, []);

  const closeCamera = useCallback(() => {
    setIsCameraOpen(false);
  }, []);

  // 013 fix T9: the Journal bar's Camera asks for `open: 'camera'`. Once per screen instance, so
  // closing the camera is not undone by a re-render; edit mode never opens it.
  const openedFromParamRef = useRef(false);
  const openParam = route?.params?.open;
  useEffect(() => {
    if (!openedFromParamRef.current && !isEditMode && openParam === 'camera') {
      openedFromParamRef.current = true;
      openCamera();
    }
  }, [openParam, isEditMode, openCamera]);

  // ============================================================
  // T033: Date & time, Place and Delete memory -- edit mode only (FR-002, FR-008, FR-009,
  // FR-016, FR-017)
  // ============================================================

  const openDateSheet = useCallback(() => setIsDateSheetOpen(true), []);
  const closeDateSheet = useCallback(() => setIsDateSheetOpen(false), []);

  /**
   * A day picked on the calendar (`CalendarSheetBody`'s own `onPick`) takes effect on this row
   * at once -- the sheet's own design, "a tap takes effect at once", and not something this
   * screen adds. This is also the first change for a date/time edit, so it starts the edit draft
   * exactly as a capture or a removal would (FR-013): the row shows the new value whether or not
   * that write has settled yet, because the value shown is this screen's own state and not a
   * read of the draft store.
   */
  const handleCalendarPick = useCallback(
    (period) => {
      if (period?.kind !== 'day') return;
      setEditDate(period.date);
      setEditDatePrecision('day');
      setDateTimeChanged(true);
      void startEditDraft();
    },
    [startEditDraft],
  );

  /** A time-of-day step (`CalendarSheetBody`'s own `onTimeChange`), the same shape as a pick. */
  const handleCalendarTimeChange = useCallback(
    (time) => {
      setEditTime(time);
      setDateTimeChanged(true);
      void startEditDraft();
    },
    [startEditDraft],
  );

  const openPlaceSheet = useCallback(() => setIsPlaceSheetOpen(true), []);
  const closePlaceSheet = useCallback(() => setIsPlaceSheetOpen(false), []);

  /**
   * `LocationPicker`'s own `onSelect`: a place (`{lat, lng, name, ...}`) on Done, or `null` on
   * Remove place -- the same "null means removed" idiom the picker already uses one level out
   * (see its own `handleRemovePlace`). Either way this is a change, so it starts the edit draft.
   */
  const handlePlaceSelected = useCallback(
    (location) => {
      setEditLocation(location ?? null);
      setLocationChange(location ? 'set' : 'removed');
      void startEditDraft();
    },
    [startEditDraft],
  );

  // ============================================================
  // 098 (fix round after whole-branch review, Critical 1): the guess row's own three actions,
  // shown in the Place row's slot in edit mode when there is a guess and no real place yet.
  // Confirm/remove are direct Hub calls (no body, so no risk of a stale local snapshot --
  // the "Important 1" finding does not apply to either); change reuses `handlePlaceSelected`
  // above exactly, so it defers to this screen's own existing Save mechanics instead of
  // committing anything itself. See each handler's own comment.
  // ============================================================

  const openGuessLocationPicker = useCallback(() => setShowGuessLocationPicker(true), []);
  const closeGuessLocationPicker = useCallback(() => setShowGuessLocationPicker(false), []);

  /**
   * Confirm the server's own guess as this memory's real place (FR-008, Acceptance Scenario 2).
   * A direct Hub call, bypassing the draft store entirely -- there is no local edit of this
   * change to queue, the same reasoning `JournalComposeModal.handleGuessConfirm` already uses.
   *
   * `editLocation` is set from the guess's own place, straight away, with no second round trip
   * (the guess object already *is* the place the server just saved) -- but `locationChange` is
   * left untouched: the server already holds this exact place from this call alone, so there is
   * nothing for a later Save to additionally send. `startEditDraft` is not called either, for
   * the same reason -- nothing here is an unsaved local edit waiting on this screen's own Save.
   */
  const handleGuessConfirm = useCallback(async () => {
    const guess = editLocationGuess;
    const entryId = editEntryServerIdRef.current;
    if (!guess || !entryId) return;
    try {
      await JournalApi.confirmLocationGuess(entryId);
      if (mountedRef.current) {
        setEditLocation({ lat: guess.lat, lng: guess.lng, name: guess.name });
        setGuessDismissed(true);
      }
    } catch (error) {
      console.warn('[CaptureScreen] could not confirm this place', error);
      if (mountedRef.current) {
        Alert.alert('Error', "Couldn't confirm this place. Please try again.");
      }
    }
  }, [editLocationGuess]);

  /**
   * Remove the guess for good (FR-009, Acceptance Scenario 4). Same direct-Hub-call reasoning
   * as confirm above -- the contract's own "permanent no-guess mark" means a later read never
   * carries `locationGuess` again, so this only has to stop showing it now.
   */
  const handleGuessRemove = useCallback(async () => {
    const entryId = editEntryServerIdRef.current;
    if (!entryId) return;
    try {
      await JournalApi.removeLocationGuess(entryId);
      if (mountedRef.current) setGuessDismissed(true);
    } catch (error) {
      console.warn('[CaptureScreen] could not remove this guess', error);
      if (mountedRef.current) {
        Alert.alert('Error', "Couldn't remove this guess. Please try again.");
      }
    }
  }, []);

  /**
   * "Change" opens the full-screen picker (FR-008, Acceptance Scenario 3) seeded with the
   * guess's own place -- a second, separate `LocationPicker` instance from the ordinary Place
   * row's own, open on `showGuessLocationPicker` rather than `isPlaceSheetOpen`, so the two
   * never fight over `initialLocation`. Its own `onSelect` is `handlePlaceSelected` (unchanged,
   * reused as-is), so Done is exactly the ordinary Place row's own Done -- `editLocation`/
   * `locationChange` are set and the edit draft starts, and the picked place is sent on this
   * screen's next Save, built from this screen's own live `pieces`/date/time state the same way
   * every other edit here already is (fix round, Important 1: this is what sidesteps a stale
   * snapshot, by never taking a snapshot of anything here at all). Cancel, and the picker's own
   * "Remove place" (`onSelect(null)`, not in the contract for this action and treated the same
   * as Cancel -- the ordinary Place row's own `locationChange = 'removed'` path running here
   * would blank out a place this memory never had), both only close the picker and touch no
   * other state.
   */
  const handleGuessChange = useCallback(() => {
    openGuessLocationPicker();
  }, [openGuessLocationPicker]);

  /**
   * The guess's own picker's `onSelect`. A real place reuses `handlePlaceSelected` exactly (see
   * `handleGuessChange`'s own comment); `null` -- Cancel reports nothing at all, and the
   * picker's own "Remove place" reports `onSelect(null)` -- is deliberately **not** passed
   * through to `handlePlaceSelected`, which would set `locationChange = 'removed'` and send
   * `clearLocation: true` on this memory's next Save even though it never had a place to clear.
   * Neither corner case is in the contract for this action, so both leave no state change at
   * all. (`JournalComposeModal`'s own guess-row wiring was removed as unreachable dead code,
   * per the final whole-branch review -- this screen is now the feature's sole home.)
   */
  const handleGuessLocationSelected = useCallback(
    (location) => {
      if (!location) return;
      handlePlaceSelected(location);
    },
    [handlePlaceSelected],
  );

  /** FR-007: deleting a memory asks first, same shape as Discard's own confirmation. */
  const handleDeleteConfirmed = useCallback(async () => {
    try {
      await deleteEntry(entryLocalId);
    } catch (error) {
      console.warn('[CaptureScreen] the memory could not be deleted', error);
      if (mountedRef.current) setCaptureError(DELETE_FAILED_MESSAGE);
      return;
    }
    navigation?.goBack?.();
  }, [deleteEntry, entryLocalId, navigation]);

  const handleDeletePress = useCallback(() => {
    setIsMenuOpen(false);
    Alert.alert(
      'Delete this memory?',
      'This removes it from your Journal, for everyone it was shared with. This cannot be ' +
        'undone.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void handleDeleteConfirmed();
          },
        },
      ],
    );
  }, [handleDeleteConfirmed]);

  // ============================================================
  // Leaving, discarding, saving
  // ============================================================

  /** Close never discards, in either mode (FR-015, UI contract). Leaving is just leaving. */
  const handleClose = useCallback(() => {
    setIsMenuOpen(false);
    // FR-012 names the screen being closed. The store's debounced write would land by itself
    // -- but only because the store is a module that outlives this screen, which is not a
    // thing to be relying on for the half second after the last keystroke.
    flushDraft('the screen was closed');
    navigation?.goBack?.();
  }, [flushDraft, navigation]);

  const handleDiscardConfirmed = useCallback(async () => {
    // ⚠ Asked again here, for the reason `handleRemoveConfirmed` says at length: the gate on
    // the tap holds only because the confirmation is modal, which is a property of
    // `Alert.alert` and not a promise this screen makes. This one deletes the slot's whole
    // folder, so it is the half with the most to lose.
    const blocked = takingAwayBlockedMessage();
    if (blocked) {
      setCaptureError(blocked);
      return;
    }

    try {
      // ⚠ **Only ever this memory's own unsaved edit.** `discard` is not a row delete:
      // `CaptureDraftStore.removeHeld` also deletes the slot's whole media folder. There is
      // one `edit` slot, so opening Edit on one memory while another memory has an unsaved
      // edit puts somebody else's work in it -- and "Discard changes", whose dialog promises
      // the memory itself is untouched, would delete that edit and every photograph and clip
      // in it. This screen never wrote that slot and it is not ours to throw away.
      //
      // Two independent checks, because the cost of being wrong is somebody's unsaved memory:
      // this session wrote the slot, **and** the slot still names this memory. The second
      // matters because the first is a claim this screen made earlier and the slot is a single
      // row that anything may have moved since. It is the same reasoning `performSave` applies
      // before `clearAfterSave`, which is where it was first written down.
      const ours =
        !isEditMode ||
        (editDraftLiveRef.current && !!(await CaptureDraftStore.getEditFor(entryLocalId)));

      if (ours) {
        await CaptureDraftStore.discard(slot);
      } else {
        // Not an error, and nothing to say on screen: there were no changes of ours to throw
        // away, so leaving is exactly what the person asked for and exactly what happens.
        console.warn(
          '[CaptureScreen] nothing of this edit is in the draft store, so nothing was ' +
            'discarded; the edit slot holds another memory or no memory at all',
        );
      }
    } catch (error) {
      console.warn('[CaptureScreen] the unsaved memory could not be discarded', error);
    }
    // Discard changes was already a confirmed leave; write mode's question is not asked again.
    leavingAllowedRef.current = true;
    navigation?.goBack?.();
  }, [entryLocalId, isEditMode, navigation, slot, takingAwayBlockedMessage]);

  /** FR-015: discarding asks first, and the question says what goes. */
  const handleDiscardPress = useCallback(() => {
    setIsMenuOpen(false);

    // ⚠ The same window as a removal's, and this one takes the slot's whole media folder.
    // `discard` → `removeHeld` deletes `slotDirectory(slot)`, so a Discard confirmed while a
    // save is copying media out of that folder is the loss in SAVE_IN_FLIGHT_MESSAGE several
    // times over. This half pre-dates FR-036 and is fixed with it, because one guard covers
    // both doors and leaving the older one open is the same loss by a different route
    // (whole-branch review, Important 1).
    const blocked = takingAwayBlockedMessage();
    if (blocked) {
      setCaptureError(blocked);
      return;
    }

    Alert.alert(
      isEditMode ? 'Discard your changes?' : 'Discard this memory?',
      isEditMode
        ? 'The changes you have made will be removed from this phone. The memory itself ' +
            'stays exactly as it was.'
        : 'Everything you have captured here will be removed from this phone, media and ' +
            'all. This cannot be undone.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: isEditMode ? 'Discard changes' : 'Discard',
          style: 'destructive',
          onPress: () => {
            void handleDiscardConfirmed();
          },
        },
      ],
    );
  }, [handleDiscardConfirmed, isEditMode, takingAwayBlockedMessage]);

  const canSave = pieces.length > 0 && !isSaving;

  /**
   * The first piece this memory already holds whose file never reached the server -- the flags
   * `SyncEngine._planEntryMedia` leaves on an item it cannot upload, carried straight through on
   * `piece.savedItem` by `pieceFromMediaItem` whatever branch built the rest of the piece (see
   * that function's own header). A piece captured into this session never has one: nothing has
   * tried to upload it yet, so there is nothing here for a newly captured photo or clip to fail.
   */
  const uploadFailedPiece = pieces.find(
    (piece) => !!(piece.savedItem?.uploadFailed || piece.savedItem?.missingFile),
  );

  /**
   * Take down the "still saving" refusal, and only that.
   *
   * It is the one banner on this screen that nothing but the save's own outcome can make false,
   * so it is cleared where the save settles rather than left for the next capture to tidy up --
   * which is what `addCapturedPiece` would eventually do, and far too late. Everything else
   * stays: a lost capture and typing that reached no draft are facts a finished save says
   * nothing about.
   */
  const clearTheWaitForTheSave = useCallback(() => {
    setCaptureError((previous) => (previous === SAVE_IN_FLIGHT_MESSAGE ? null : previous));
  }, []);

  /**
   * Save the memory on the phone, then -- and only then -- let the draft go.
   *
   * Two orderings in here are load-bearing, and both are ways of losing a memory outright if
   * they are the other way round:
   *
   *   - **`clearAfterSave` comes after `createEntry` has resolved** (FR-016, quickstart M4).
   *     Until the phone has written the real memory, the draft is the only copy there is.
   *   - **`buildContentBlocks`' refusal is allowed to surface.** It throws on a piece whose
   *     kind it cannot build rather than dropping it, because a silent drop is the one
   *     failure shape that makes a loss invisible -- the entry saves, the draft is cleared,
   *     nothing logs, and the piece is gone. Catching it here and saving the rest would turn
   *     that throw back into a drop with extra steps, so it lands in the same place as a
   *     failed write: nothing saved, nothing cleared, every piece still on the phone
   *     (data-model's `Save + local write fails → active (unchanged, error shown)`).
   *   - **`createEntry` resolving ends the part that may report a failure.** What follows is
   *     tidying up after a memory that is already on the phone: letting the draft go, and
   *     leaving. Either can fail on its own account -- `clearAfterSave` opens the database
   *     and runs a `DELETE`, and `goBack` depends on there being somewhere to go back to --
   *     and neither failure says anything about the save. Reported as "Couldn't save" it
   *     would be false, it would hand Save back for a memory that is already saved, and the
   *     next tap (or T040's Try again) would write a **second copy** of it. So it is logged
   *     where a developer can see it, Save stays down, and the person leaves, because their
   *     memory really was saved. The draft store already swallows its own file-deletion
   *     failure for exactly this reason.
   */
  const performSave = useCallback(
    /** @param audience `{visibility, sharedWith?}` from the sheet; ignored on an edit. */
    async (audience) => {
      // Synchronous, before any render can carry `isSaving`: both callers are taps, and Try
      // again's second tap in a tick would otherwise be a second memory.
      if (saveInFlightRef.current) return;
      saveInFlightRef.current = true;
      setIsSaving(true);

      try {
        // Everything that is not a piece, back where the memory had it: a `location` block is
        // part of the memory and is not this screen's to drop or to move (see `piecesOfEntry`
        // and `blocksForSave`). Nothing is carried for a new memory, so this is
        // `buildContentBlocks(pieces)` there.
        const contentBlocks = blocksForSave(pieces, carriedBlocksRef.current);

        if (isEditMode) {
          // The same memory, updated (FR-018, SC-005) -- and **only** its content and the
          // audience it already had. Nothing here touches its server id or its `shareState`,
          // so a memory whose share the server refused stays "Not shared" and queues no
          // orphan UPDATE: with no server id the repository queues nothing, and the pending
          // CREATE or a later re-share carries this content (research R15, round-3 L4).
          //
          // With the copy this edit was read from (046 stale-save rule) -- taken when the editor
          // read its pieces and kept with the draft, never re-read from the row now, which a pull
          // may have moved on. None when there is none, and the server then keeps every block
          // changed there since.
          const basis = await editBasisRef.current?.catch(() => null);
          //
          // ⚠ No `visibility` and no `sharedWith` (058 FR-011): the repository keeps the audience
          // the row has when neither is sent. Sending the word read when the editor opened would
          // be stale, and for a memory saved for chosen people it is `'custom'` with no list --
          // which is refused, or would rewrite who can see it.
          await updateEntry(entryLocalId, {
            contentBlocks,
            ...(basis?.baseUpdatedAt ? { baseUpdatedAt: basis.baseUpdatedAt } : {}),
            // T033: date, time and place, sent only when the person actually touched them
            // (FR-009's "unless a day is picked", and the same "send only what changed" rule
            // `baseUpdatedAt` and the audience fields just above already hold to). The day and
            // the time of day travel together, because a time of day read back without the day
            // it was picked for is not something `editTime` ever means alone.
            ...(dateTimeChanged
              ? { date: editDate, datePrecision: editDatePrecision, time: editTime }
              : {}),
            ...(locationChange === 'set' ? { location: editLocation } : {}),
            ...(locationChange === 'removed' ? { clearLocation: true } : {}),
          });
        } else {
          await createEntry({
            userId: user?.id || 'local_user',
            contentBlocks,
            ...audience,
            // No title, and no other field: FR-010 asks for the audience and nothing else. The
            // memory's date is left to default, as every memory saved on this phone does.
          });
        }
      } catch (error) {
        console.error('[CaptureScreen] the memory could not be saved', error);
        // Save is handed back here and only here: nothing was written, so a second tap -- or
        // Try again, which is armed by this same banner -- is a retry rather than a duplicate.
        saveInFlightRef.current = false;
        if (mountedRef.current) {
          setSaveError(SAVE_FAILED_MESSAGE);
          setIsSaving(false);
          // ⚠ And the refusal this save held over Remove and Discard goes with it. Left up it
          // would sit beside "Couldn't save — your memory is still here." and Try again: one
          // banner counselling waiting, the other retrying, and the one counselling waiting
          // false (whole-branch review round 2, point 1).
          clearTheWaitForTheSave();
        }
        return;
      }

      // The save has settled, so nothing is being copied out of the draft folder any more and
      // the refusal that held a removal or a discard off is over. Said here as well as on the
      // failure path, because the success that keeps this screen up -- a tidy-up that did not
      // finish -- would otherwise show "still saving" beside "Saved".
      if (mountedRef.current) clearTheWaitForTheSave();

      // The memory is on the phone. Nothing below may claim otherwise, re-arm Save, or offer
      // Try again -- a retry from here would write the memory a second time.
      try {
        // An edit that changed nothing has no slot, and letting go of a slot this session
        // never wrote would mean deleting whatever is in it -- which, if it is an unsaved edit
        // of another memory, is somebody's unsaved work.
        if (!isEditMode || editDraftLiveRef.current) {
          await CaptureDraftStore.clearAfterSave(slot);
          draftsLeftAfterSave.delete(slot);
        }
      } catch (error) {
        console.warn(
          '[CaptureScreen] the memory saved, but the unsaved copy could not be let go',
          error,
        );
        // The draft row has outlived the memory it was a draft of. Remembered, piece for
        // piece, so the next tap on + lets this draft go instead of offering it as unsaved.
        // An identity of null is not remembered at all: it could never match anything, and a
        // marker that cannot match is a line of state that says nothing.
        const saved = draftIdentity(pieces);
        if (saved !== null) draftsLeftAfterSave.set(slot, saved);
        if (mountedRef.current) setSavedNotice(SAVED_MESSAGE);
      }

      // Write mode stays open: Back to the list and Next are one tap away (SC-002). Save stays
      // down -- `saveInFlightRef` is not released after a save that worked -- and the page turns
      // read-only, so nothing typed after it could be left unsaved. Only words count as written:
      // a save that removed a photograph and added nothing leaves the memory still to write.
      if (isWriteMode) {
        if (holdsWords(pieces)) storyWriting().storyBacklogSession.markWritten(serverEntryId);
        if (mountedRef.current) {
          setHasEditChanges(false);
          setWriteSaved(true);
          setWriteNotice(null);
        }
        return;
      }

      try {
        navigation?.goBack?.();
      } catch (error) {
        console.warn('[CaptureScreen] the memory saved, but the screen could not close', error);
        if (mountedRef.current) setSavedNotice(SAVED_MESSAGE);
      }
    },
    [
      clearTheWaitForTheSave,
      createEntry,
      dateTimeChanged,
      editDate,
      editDatePrecision,
      editLocation,
      editTime,
      entryLocalId,
      isEditMode,
      isWriteMode,
      locationChange,
      navigation,
      pieces,
      serverEntryId,
      slot,
      updateEntry,
      user?.id,
    ],
  );

  /**
   * What stops a save this instant, in words, or null.
   *
   * Shared by Save and Try again, because a retry runs the very same write from the very same
   * `pieces` and so has to wait for the very same things. Both are said rather than ignored: a
   * button that does nothing is indistinguishable from a button that is broken -- and the
   * capture-in-flight one has no visible cue at all.
   */
  const saveBlockedMessage = useCallback(() => {
    if (isRecording) return STOP_RECORDING_FIRST_MESSAGE;
    // Neither `isRecording` nor `pieces.length` can see a capture already taken and still on
    // its way into the draft, and that is the one this screen could lose silently.
    if (capturesInFlightRef.current > 0) return CAPTURE_IN_FLIGHT_MESSAGE;
    // ⚠ And the mirror of `takingAwayBlockedMessage`: a removal that has been confirmed and
    // whose file delete has not finished. Saving into that moment copies a file the delete then
    // takes, which is SAVE_IN_FLIGHT_MESSAGE's loss in the other direction -- and in an edit it
    // is one tap away, because an edit saves with no sheet in between. Said in Save's own
    // capture-in-flight words, which is what the UI contract asks for: the window is short and
    // the answer is to wait.
    if (removalsInFlightRef.current > 0) return CAPTURE_IN_FLIGHT_MESSAGE;
    return null;
  }, [isRecording]);

  /**
   * FR-010: a new memory asks who can see it, in one sheet, and nothing else.
   *
   * **An edit saves straight away, keeping the memory's audience, with no sheet** (the owner's
   * round-2 answer). The sheet exists to choose an audience for a memory that does not have
   * one; a memory being edited has one already, and asking again is a question with a wrong
   * answer available -- including a dismissal, which saves nothing and would make Save on an
   * edit a button that sometimes does nothing.
   */
  const handleSavePress = useCallback(() => {
    if (pieces.length === 0 || isSaving) return;
    setIsMenuOpen(false);

    const blocked = saveBlockedMessage();
    if (blocked) {
      setCaptureError(blocked);
      return;
    }

    setSaveError(null);

    if (isEditMode) {
      void performSave(null);
      return;
    }

    setIsAudienceSheetOpen(true);
  }, [isEditMode, isSaving, performSave, pieces.length, saveBlockedMessage]);

  /** FR-011: a choice saves; a dismissal saves nothing and defaults to nothing. */
  const handleAudienceChosen = useCallback(
    (choice) => {
      setIsAudienceSheetOpen(false);
      // A word or a group's people (058), fixed now: the people are the group's at this tap.
      const audience = audienceOfSheetChoice(choice);
      // Kept so that Try again does not ask the same question about the same memory twice, and
      // sends exactly what this attempt sent.
      setChosenAudience(audience);
      void performSave(audience);
    },
    [performSave],
  );

  /**
   * FR-017's "offer to try again".
   *
   * **It is offered for one failure and one only**: a `createEntry` that rejected, which is
   * the only thing in this file that sets `saveError`. Letting the draft go and closing the
   * screen both happen *after* the memory is on the phone, and both report a saved memory
   * instead -- so a Try again can never be reached for a save that actually happened, and can
   * never write the memory a second time.
   *
   * It does not ask for the audience again: the person has already answered that about this
   * memory, and asking twice would also let a dismissal strand a memory they had already said
   * who could see. On an edit there was never a question -- neither attempt sends an audience,
   * so the memory keeps its own, and the gate is the mode and not an answer never given.
   */
  const handleRetrySave = useCallback(() => {
    if (isSaving) return;
    if (!isEditMode && chosenAudience == null) return;

    const blocked = saveBlockedMessage();
    if (blocked) {
      setCaptureError(blocked);
      return;
    }

    setSaveError(null);
    void performSave(isEditMode ? null : chosenAudience);
  }, [chosenAudience, isEditMode, isSaving, performSave, saveBlockedMessage]);

  const handleAudienceDismissed = useCallback(() => {
    setIsAudienceSheetOpen(false);
  }, []);

  // ============================================================
  // 046: write mode -- Skip, Next, Back to the list, and leaving
  // ============================================================

  /** The backlog item this page is about: from the route, or from the session's list. */
  const writeMemory = isWriteMode
    ? routeMemory ?? storyWriting().storyBacklogSession.find(serverEntryId)
    : null;
  const writeMemoryLine = isWriteMode ? storyWriting().memoryLine(writeMemory) : null;

  /** The list is loaded when writing starts, so Next works offline afterwards. */
  useEffect(() => {
    if (!isWriteMode) return;
    storyWriting()
      .storyBacklogSession.ensureLoaded()
      .catch((error) => {
        // Nothing on screen yet: Next tries again, and says so if it still cannot.
        console.warn('[CaptureScreen] the story backlog could not be loaded', error);
      });
  }, [isWriteMode]);

  /**
   * The leave question (FR-010), asked BEFORE anything a leave would set off -- Skip's server
   * call, Next's fetch -- so "Keep writing" really leaves everything as it was. With no unsaved
   * words it is not asked and `onLeave` runs at once. One helper for Skip, Next and the
   * `beforeRemove` listener, so the question is asked exactly once whichever way the person leaves.
   */
  const confirmLeave = useCallback((onLeave) => {
    if (!unsavedWordsRef.current) {
      onLeave();
      return;
    }
    if (saveInFlightRef.current) {
      setCaptureError(SAVE_IN_FLIGHT_MESSAGE);
      return;
    }
    Alert.alert(
      'Leave without saving?',
      'What you’ve written on this memory isn’t saved yet. If you leave, it will be removed ' +
        'from this phone.',
      [
        { text: 'Keep writing', style: 'cancel' },
        { text: 'Leave without saving', style: 'destructive', onPress: () => onLeave() },
      ],
    );
  }, []);

  /**
   * Next: the following memory still to write, picked from the session list (date newest first,
   * then id; wrapping; skipping what was written or skipped this session), opened on a FRESH
   * screen with `navigation.replace` so pieces of one memory never show under another.
   *
   * Called only once leaving is agreed (`leaveConfirmedRef` set by its callers). Every path that
   * does not navigate clears that agreement, so the words stay on screen, kept, and a later
   * leave asks again.
   */
  const openNext = useCallback(async () => {
    if (writeBusyRef.current) {
      leaveConfirmedRef.current = false;
      return;
    }
    writeBusyRef.current = true;
    setWriteBusy(true);
    setWriteNotice(null);
    let navigated = false;
    try {
      const { storyBacklogSession, openMemoryToWrite, writeParams } = storyWriting();
      try {
        await storyBacklogSession.ensureLoaded();
      } catch (error) {
        console.warn('[CaptureScreen] Next could not load the story backlog', error);
        if (mountedRef.current) setWriteNotice(NEXT_LOAD_FAILED_MESSAGE);
        return;
      }

      // A listed memory may have been deleted elsewhere since the list was loaded: a not-found
      // marks it gone for this session and the following one is tried, at most once per listed
      // memory. Any other failure (offline, a server error) keeps the connection message.
      let next = null;
      let entry = null;
      const attempts = storyBacklogSession.memories().length + 1;
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        next = storyBacklogSession.nextAfter({
          entryId: serverEntryId,
          date: writeMemory?.date ?? null,
        });
        if (!next) {
          if (mountedRef.current) {
            setNothingLeft(true);
            setWriteNotice(
              storyBacklogSession.isDone(serverEntryId) || attempt > 0
                ? NOTHING_LEFT_MESSAGE
                : ONLY_THIS_ONE_MESSAGE,
            );
          }
          return;
        }
        try {
          entry = await openMemoryToWrite(next.entryId);
          break;
        } catch (error) {
          if (error?.status === 404) {
            storyBacklogSession.markGone(next.entryId);
            continue;
          }
          console.warn('[CaptureScreen] Next could not open the next memory', error);
          if (mountedRef.current) setWriteNotice(NEXT_OPEN_FAILED_MESSAGE);
          return;
        }
      }
      if (!entry) {
        if (mountedRef.current) {
          setNothingLeft(true);
          setWriteNotice(NOTHING_LEFT_MESSAGE);
        }
        return;
      }

      navigated = true;
      navigation?.replace?.(
        'Capture',
        writeReturnTo ? { ...writeParams(entry, next), writeReturnTo } : writeParams(entry, next),
      );
    } finally {
      if (!navigated) leaveConfirmedRef.current = false;
      writeBusyRef.current = false;
      if (mountedRef.current) setWriteBusy(false);
    }
  }, [navigation, serverEntryId, writeMemory?.date, writeReturnTo]);

  /** Next, after the leave question when there are unsaved words (M1). */
  const handleNext = useCallback(() => {
    if (writeBusyRef.current) return;
    confirmLeave(() => {
      leaveConfirmedRef.current = true;
      void openNext();
    });
  }, [confirmLeave, openNext]);

  /**
   * Skip, after the leave question when there are unsaved words (I1): "Keep writing" calls
   * nothing. Then the server first, and only if it worked is it recorded and the next memory
   * opened. Offline it says so (FR-016) rather than pretending, and the words stay.
   */
  const skipThenNext = useCallback(async () => {
    if (writeBusyRef.current) return;
    writeBusyRef.current = true;
    setWriteBusy(true);
    setWriteNotice(null);
    const { skipStory, storyBacklogSession } = storyWriting();
    try {
      await skipStory(serverEntryId);
    } catch (error) {
      console.warn('[CaptureScreen] the memory could not be skipped', error);
      if (mountedRef.current) setWriteNotice(SKIP_FAILED_MESSAGE);
      return;
    } finally {
      writeBusyRef.current = false;
      if (mountedRef.current) setWriteBusy(false);
    }
    storyBacklogSession.markSkipped(serverEntryId);
    leaveConfirmedRef.current = true;
    await openNext();
  }, [openNext, serverEntryId]);

  const handleSkip = useCallback(() => {
    if (writeBusyRef.current) return;
    confirmLeave(() => {
      void skipThenNext();
    });
  }, [confirmLeave, skipThenNext]);

  /** Back to the list: the list screen once it is registered (T013), and back until then. */
  const handleBackToList = useCallback(() => {
    // 086: opened from a list that is the screen underneath -- go back to it.
    if (writeReturnTo) {
      navigation?.goBack?.();
      return;
    }
    const routeNames = navigation?.getState?.()?.routeNames ?? [];
    if (routeNames.includes(STORY_BACKLOG_ROUTE)) {
      if (navigation.popTo) navigation.popTo(STORY_BACKLOG_ROUTE);
      else navigation.navigate(STORY_BACKLOG_ROUTE);
      return;
    }
    navigation?.goBack?.();
  }, [navigation, writeReturnTo]);

  /**
   * Only this memory's own unsaved edit, by the same two checks as Discard changes: this session
   * wrote the slot, and the slot still names this memory.
   */
  const discardThisEdit = useCallback(async () => {
    try {
      if (editDraftLiveRef.current && (await CaptureDraftStore.getEditFor(entryLocalId))) {
        await CaptureDraftStore.discard(slot);
      }
    } catch (error) {
      console.warn('[CaptureScreen] the unsaved words could not be discarded', error);
    }
  }, [entryLocalId, slot]);

  /**
   * FR-010: leaving the writing page with unsaved words asks first -- Close and the back gesture
   * here; Skip and Next ask before they start (`confirmLeave`) and arrive with the leave already
   * agreed, so they are not asked twice. The words are discarded only once the screen is really
   * going: there is one edit slot, so words kept here would be replaced, unseen, by the first
   * change on the next memory.
   */
  useEffect(() => {
    if (!isWriteMode || !navigation?.addListener) return undefined;
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (leavingAllowedRef.current || !unsavedWordsRef.current) return;
      event.preventDefault();
      const leave = async () => {
        await discardThisEdit();
        leavingAllowedRef.current = true;
        navigation.dispatch(event.data.action);
      };
      if (leaveConfirmedRef.current) {
        void leave();
        return;
      }
      confirmLeave(() => {
        void leave();
      });
    });
    return unsubscribe;
  }, [confirmLeave, discardThisEdit, isWriteMode, navigation]);

  // ============================================================
  // Render
  // ============================================================

  return (
    // The safe area wraps the *content*, not the screen, so that the camera overlay below
    // can be genuinely full screen: an overlay inside the inset box would leave a white band
    // under the notch and over the home indicator.
    //
    // The insets come from `useSafeAreaInsets` and are applied as padding, not through the
    // library's native `SafeAreaView`: inside a `fullScreenModal` that wrapper sometimes kept a 0
    // top inset, which left the X and Save buttons under the clock where they could not be tapped.
    // The hook returned the right values (top 59, bottom 34) on every render on the device.
    <View style={styles.screen}>
      {/* Around the content only -- never the camera overlay or the sheet below. */}
      <KeyboardAvoidingView
        testID="capture-keyboard-avoider"
        style={styles.safeArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <View
        testID="capture-safe-content"
        style={[
          styles.safeArea,
          { paddingTop: insets.top, paddingBottom: isKeyboardShown ? 0 : insets.bottom },
        ]}
      >
        <View style={styles.header}>
          <TouchableOpacity
            testID="capture-close-button"
            accessibilityRole="button"
            accessibilityLabel="Close without discarding"
            style={styles.headerButton}
            onPress={handleClose}
          >
            <Ionicons name="close" size={26} color={palette.textLabel} />
          </TouchableOpacity>

          <Text testID="capture-title" style={styles.title}>
            {isEditMode ? 'Edit memory' : 'New memory'}
          </Text>

          <View style={styles.headerRight}>
            <TouchableOpacity
              testID="capture-overflow-button"
              accessibilityRole="button"
              accessibilityLabel="More"
              style={styles.headerButton}
              onPress={() => setIsMenuOpen((open) => !open)}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={palette.textLabel} />
            </TouchableOpacity>

            <TouchableOpacity
              testID="capture-save-button"
              accessibilityRole="button"
              accessibilityLabel="Save this memory"
              accessibilityState={{ disabled: !canSave }}
              disabled={!canSave}
              style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
              onPress={handleSavePress}
            >
              <Text style={[styles.saveLabel, !canSave && styles.saveLabelDisabled]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>

        {isMenuOpen && (
          <View testID="capture-overflow-menu" style={styles.menu}>
            <TouchableOpacity
              testID="capture-discard-button"
              accessibilityRole="button"
              accessibilityLabel={isEditMode ? 'Discard changes' : 'Discard this memory'}
              style={styles.menuItem}
              onPress={handleDiscardPress}
            >
              <Ionicons name="trash-outline" size={18} color={palette.record} />
              <Text style={styles.menuItemLabel}>
                {isEditMode ? 'Discard changes' : 'Discard'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/*
          T033: Date & time, Place and Delete memory -- edit mode only (FR-002). Shown above the
          pieces, as the approved prototype places them (screens 07/09/11), and before the status
          line: none of the three is a piece, so none of them belongs under "Draft kept · n
          pieces" / "Changes kept".
        */}
        {isEditMode && (
          <View testID="capture-edit-meta" style={styles.editMeta}>
            <TouchableOpacity
              testID="capture-date-time-row"
              accessibilityRole="button"
              accessibilityLabel="Date and time"
              style={styles.editMetaRow}
              onPress={openDateSheet}
            >
              <Ionicons name="calendar-outline" size={18} color={palette.textLabel} />
              <Text style={styles.editMetaLabel}>Date & time</Text>
              <Text testID="capture-date-time-value" style={styles.editMetaValue} numberOfLines={1}>
                {editDatePrecision === 'day' && editTime
                  ? `${formatPeriodDate(editDate, editDatePrecision)} · ${formatTimeOfDay(editTime.hour, editTime.minute)}`
                  : formatPeriodDate(editDate, editDatePrecision)}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
            </TouchableOpacity>

            {/*
              098 (fix round after whole-branch review, Critical 1; FR-007, FR-010, US3): the
              author's own guess, in this row's own slot, in place of the ordinary Place row --
              never alongside it. `editLocationGuess` is only ever set once this screen's own
              fresh-fetch resolves (see the edit-mode mount effect's own comment); `!editLocation`
              defends "a real place wins" the same way `JournalComposeModal`'s own guess row
              does, on top of 097's server-side guarantee that the two never co-occur;
              `!guessDismissed` is this session's own "already acted on it" flag, needed because
              "remove" alone sets no real place.
            */}
            {editLocationGuess && !editLocation && !guessDismissed ? (
              <LocationGuessRow
                guess={editLocationGuess}
                source={editGuessSource}
                onConfirm={handleGuessConfirm}
                onChange={handleGuessChange}
                onRemove={handleGuessRemove}
              />
            ) : (
              <TouchableOpacity
                testID="capture-place-row"
                accessibilityRole="button"
                accessibilityLabel="Place"
                style={styles.editMetaRow}
                onPress={openPlaceSheet}
              >
                <Ionicons name="location-outline" size={18} color={palette.textLabel} />
                <Text style={styles.editMetaLabel}>Place</Text>
                <Text testID="capture-place-value" style={styles.editMetaValue} numberOfLines={1}>
                  {placeLabel(editLocation)}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              testID="capture-delete-button"
              accessibilityRole="button"
              accessibilityLabel="Delete this memory"
              style={styles.editMetaRow}
              onPress={handleDeletePress}
            >
              <Ionicons name="trash-outline" size={18} color={palette.record} />
              <Text style={styles.editMetaDeleteLabel}>Delete memory</Text>
            </TouchableOpacity>
          </View>
        )}

        {/*
          The status line is the screen's claim that what is on it is being kept. On an edit
          that is true only once something has changed -- before then there is no draft at all,
          and saying "Changes kept" would promise an unsaved edit that does not exist.
        */}
        {pieces.length > 0 && (!isEditMode || hasEditChanges) && (
          <Text testID="capture-status-line" style={styles.status}>
            {isEditMode ? EDIT_STATUS_LINE : statusLineFor(pieces.length)}
          </Text>
        )}

        {savedNotice && (
          <View testID="capture-saved-notice-banner" style={[styles.notice, styles.noticeGood]}>
            <Ionicons name="checkmark-circle-outline" size={18} color={palette.captureSuccessText} />
            <Text testID="capture-saved-notice" style={styles.noticeText}>
              {savedNotice}
            </Text>
          </View>
        )}

        {saveError && (
          <View testID="capture-save-error-banner" style={[styles.notice, styles.noticeBad]}>
            <Ionicons name="alert-circle-outline" size={18} color={palette.dangerTextDeep} />
            <Text testID="capture-save-error" style={styles.noticeText}>
              {saveError}
            </Text>
            <TouchableOpacity
              testID="capture-save-retry-button"
              accessibilityRole="button"
              accessibilityLabel="Try saving again"
              style={styles.noticeButton}
              onPress={handleRetrySave}
            >
              <Text style={styles.noticeButtonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {captureError && (
          <View testID="capture-capture-error-banner" style={[styles.notice, styles.noticeBad]}>
            <Ionicons name="alert-circle-outline" size={18} color={palette.dangerTextDeep} />
            <Text testID="capture-capture-error" style={styles.noticeText}>
              {captureError}
            </Text>
          </View>
        )}

        {permissionNotice && (
          <View testID="capture-permission-notice-banner" style={styles.notice}>
            <Ionicons name="mic-off-outline" size={18} color={palette.captureWarningText} />
            <Text testID="capture-permission-notice" style={styles.noticeText}>
              {permissionNotice}
            </Text>
            {Platform.OS !== 'web' && (
              <TouchableOpacity
                testID="capture-open-settings-button"
                accessibilityRole="button"
                accessibilityLabel="Open Settings"
                style={styles.noticeButton}
                onPress={openSettings}
              >
                <Text style={styles.noticeButtonText}>Open Settings</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {uploadFailedPiece && (
          <View testID="capture-upload-failed-banner-row" style={styles.notice}>
            <Ionicons name="cloud-offline-outline" size={18} color={palette.captureWarningText} />
            <Text testID="capture-upload-failed-banner" style={styles.noticeText}>
              {uploadFailedBannerText(uploadFailedPiece.kind)}
            </Text>
          </View>
        )}

        {isWriteMode && (
          <View testID="write-prompt" style={styles.writePrompt}>
            {!!writeMemoryLine && (
              <Text testID="write-memory-line" style={styles.writeLine}>
                {writeMemoryLine}
              </Text>
            )}
            {!writeSaved && (
              <>
                <Text testID="write-question" style={styles.writeQuestion}>
                  {WRITE_QUESTION}
                </Text>
                <TouchableOpacity
                  testID="write-type-here"
                  accessibilityRole="button"
                  accessibilityLabel="Type what you remember"
                  style={styles.writeTypeHere}
                  onPress={handleType}
                >
                  <Text style={styles.writeTypeHereLabel}>Type here…</Text>
                </TouchableOpacity>
              </>
            )}

            {writeNotice && (
              <View testID="write-notice-banner" style={[styles.notice, styles.writeNotice]}>
                <Ionicons name="information-circle-outline" size={18} color={palette.textLabel} />
                <Text testID="write-notice" style={styles.noticeText}>
                  {writeNotice}
                </Text>
              </View>
            )}

            <View style={styles.writeActions}>
              {writeSaved || nothingLeft ? (
                <TouchableOpacity
                  testID="write-back-to-list-button"
                  accessibilityRole="button"
                  accessibilityLabel="Back to the list"
                  style={styles.writeLink}
                  onPress={handleBackToList}
                >
                  <Text style={styles.writeLinkLabel}>Back to the list</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  testID="write-skip-button"
                  accessibilityRole="button"
                  accessibilityLabel="Skip this memory"
                  accessibilityState={{ disabled: writeBusy || isSaving }}
                  disabled={writeBusy || isSaving}
                  style={styles.writeLink}
                  onPress={handleSkip}
                >
                  <Text style={styles.writeLinkLabel}>Skip</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                testID="write-next-button"
                accessibilityRole="button"
                accessibilityLabel="Next memory"
                accessibilityState={{ disabled: writeBusy || (isSaving && !writeSaved) }}
                disabled={writeBusy || (isSaving && !writeSaved)}
                style={[styles.saveButton, (writeBusy || (isSaving && !writeSaved)) && styles.saveButtonDisabled]}
                onPress={handleNext}
              >
                <Text style={styles.saveLabel}>Next ›</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <ScrollView
          ref={pieceScrollRef}
          testID="capture-piece-scroll"
          style={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {pieces.length === 0 && (
            <Text testID="capture-empty-hint" style={styles.emptyHint}>
              Type, record or photograph whatever is happening. Add as many pieces as you like,
              in any order — nothing is shared until you save.
            </Text>
          )}

          <PieceList
            pieces={pieces}
            readOnly={writeSaved}
            onChangeText={handleChangeText}
            onBlurText={handleBlurText}
            onRemove={handleRemovePress}
            focusRequest={focusRequest}
            // FR-016: the phone's Edit memory screen must not show the per-piece "No place"
            // line. A piece's own real place is unaffected -- see `PieceList`'s own `hideNoPlace`.
            hideNoPlace={isEditMode}
            // ⚠ FR-007. A saved clip's row carries a play control, and playing it would ask the
            // one shared audio session for `allowsRecording: false` -- which is how
            // `VoiceRecorderBar` *releases* the session once a clip is done. Tapping it while
            // the bar below is recording would therefore end that recording mid-sentence, and
            // the bar would read it as an interruption. The rows are in a plain ScrollView
            // right above the dock, so the tap is an easy one to make.
            isRecording={isRecording}
          />
        </ScrollView>

        {!writeSaved && (
        <CaptureDock
          onType={handleType}
          onCamera={openCamera}
          isRecording={isRecording}
          voice={
            <VoiceRecorderBar
              onClip={handleClip}
              onPermissionDenied={handleMicrophoneDenied}
              onCaptureFailed={handleVoiceCaptureFailed}
              onRecordingChange={handleRecordingChange}
              style={isRecording ? styles.recordingBar : undefined}
            />
          }
        />
        )}
      </View>
      </KeyboardAvoidingView>

      {isCameraOpen && (
        // Over this screen, not instead of it: a replacement would unmount the voice bar and
        // end a recording that is still running (FR-007).
        <View testID="capture-camera-overlay" style={styles.cameraOverlay}>
          <DualShutterCamera
            onShot={handleShot}
            onDone={closeCamera}
            onClose={closeCamera}
            onCaptureFailed={handleCaptureFailed}
            // ⚠ FR-007, the same hazard as `PieceList`'s `isRecording` one level out. Video
            // asks `recordAsync` for the microphone, and the one audio session is already held
            // by the bar below, so a Video tap over a running clip interrupts it: the clip is
            // finalised with the part already recorded (US2-2), so nothing is lost -- but it is
            // a silent truncation caused by a tap in our own interface. Only Video is taken
            // away; Photo needs no microphone, and FR-008 makes two quick taps of it the
            // designed use of this camera (review fix, Important 5).
            voiceRecording={isRecording}
          />
        </View>
      )}

      {isDateSheetOpen && (
        // T033: the full screen Date & time's own `anyPastDay` calendar returns to Edit memory
        // on Done, never navigating anywhere else (FR-008) -- `CalendarSheetBody` itself never
        // closes on a pick (see its own header), so every pick lands on `capture-date-time-row`
        // at once and this screen's own Done is what leaves the full screen afterwards.
        //
        // ⚠ `views={['date']}`, deliberately: with no `views` the sheet offers Month and Year
        // tabs too, and `handleCalendarPick` only ever acts on a `'day'` pick -- a Month or Year
        // tap would be a visible control that silently discards its own result. FR-009 is "any
        // day, never a precision change", and T011's web equivalent restricts the same way.
        //
        // `dateFooter` is this screen's own Done, drawn *inside* `CalendarSheetBody`'s own
        // Modal rather than as a sibling -- see that prop's own comment (round-2 review fix:
        // a sibling `View`, however styled, cannot be reached on a real device, because this
        // sheet's Modal presents in its own native layer outside the normal view hierarchy).
        <CalendarSheetBody
          visible
          anyPastDay
          views={['date']}
          picked={editDate ? { kind: 'day', date: editDate } : null}
          time={editTime}
          onPick={handleCalendarPick}
          onTimeChange={handleCalendarTimeChange}
          onClose={closeDateSheet}
          dateFooter={
            <TouchableOpacity
              testID="capture-date-done-button"
              accessibilityRole="button"
              accessibilityLabel="Done choosing the date and time"
              style={styles.pickerDoneButton}
              onPress={closeDateSheet}
            >
              <Text style={styles.pickerDoneLabel}>Done</Text>
            </TouchableOpacity>
          }
        />
      )}

      {isPlaceSheetOpen && (
        // T033: the full screen Place picker returns to Edit memory through its own Done/Close
        // (FR-002) -- `LocationPicker` owns its whole header itself (see its own `Header`), so
        // this screen adds nothing around it, unlike the calendar above.
        <LocationPicker
          visible
          fullScreen
          initialLocation={editLocation}
          onSelect={handlePlaceSelected}
          onClose={closePlaceSheet}
          accessToken={accessToken}
        />
      )}

      {showGuessLocationPicker && (
        // 098 (fix round after whole-branch review, Critical 1, Important 1; FR-008,
        // Acceptance Scenario 3): the guess row's own "change" picker -- a full page, not a
        // pop-up, separate from the ordinary Place picker above only in which flag opens it and
        // what it is seeded with (the guess's own place, not `editLocation`, which is empty
        // while a guess is all there is). Its own `onSelect` goes through
        // `handleGuessLocationSelected`, which reuses `handlePlaceSelected` for a real pick --
        // deferring to this screen's own existing Save mechanics rather than any direct server
        // call, which is what keeps this action from ever sending a stale snapshot of anything.
        <LocationPicker
          visible
          fullScreen
          initialLocation={
            editLocationGuess
              ? { lat: editLocationGuess.lat, lng: editLocationGuess.lng, name: editLocationGuess.name }
              : null
          }
          onSelect={handleGuessLocationSelected}
          onClose={closeGuessLocationPicker}
          accessToken={accessToken}
        />
      )}

      <SaveAudienceSheet
        visible={isAudienceSheetOpen}
        onChoose={handleAudienceChosen}
        onDismiss={handleAudienceDismissed}
        // What the person already chose on the Journal quick bar, if they came that way. See
        // `carriedAudience`.
        preSelected={carriedAudience}
      />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  screen: {
    flex: 1,
    backgroundColor: p.surface,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  headerButton: {
    padding: 8,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    flex: 1,
    marginHorizontal: 8,
    fontSize: 17,
    fontWeight: '700',
    color: p.textLabel,
  },
  saveButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: p.brandFill,
  },
  saveButtonDisabled: {
    backgroundColor: p.line,
  },
  saveLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: p.onPrimary,
  },
  saveLabelDisabled: {
    color: p.textMuted,
  },
  menu: {
    alignSelf: 'flex-end',
    marginRight: 12,
    marginTop: 4,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: p.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.line,
    shadowColor: p.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  menuItemLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.record,
  },
  status: {
    paddingHorizontal: 16,
    paddingTop: 8,
    fontSize: 13,
    color: p.textMuted,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: p.captureWarningTint,
  },
  noticeBad: {
    backgroundColor: p.dangerTint,
  },
  noticeGood: {
    backgroundColor: p.captureSuccessTint,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    color: p.textLabel,
  },
  noticeButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: p.fillInk,
  },
  noticeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: p.onInk,
  },
  body: {
    flex: 1,
  },
  emptyHint: {
    padding: 24,
    fontSize: 15,
    lineHeight: 22,
    color: p.textMuted,
  },
  recordingBar: {
    marginBottom: 8,
  },
  writePrompt: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  writeLine: {
    fontSize: 13,
    color: p.textMuted,
  },
  writeQuestion: {
    marginTop: 6,
    fontSize: 17,
    fontWeight: '700',
    color: p.textLabel,
  },
  writeTypeHere: {
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.line,
  },
  writeTypeHereLabel: {
    fontSize: 15,
    color: p.textMuted,
  },
  writeNotice: {
    marginHorizontal: 0,
  },
  writeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  writeLink: {
    paddingVertical: 8,
  },
  writeLinkLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.brand,
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    elevation: 10,
    backgroundColor: p.mediaBackdrop,
  },
  editMeta: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
    paddingBottom: 4,
  },
  editMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  editMetaLabel: {
    fontSize: 15,
    color: p.textLabel,
  },
  editMetaValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 14,
    color: p.textMuted,
  },
  editMetaDeleteLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.record,
  },
  pickerDoneButton: {
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: p.brandFill,
  },
  pickerDoneLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: p.onPrimary,
  },
}));
