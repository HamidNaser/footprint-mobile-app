import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { getDatabase } from '../database';
import { draftPiecesGoneMessage } from '../web/abilities';

/**
 * The unsaved memory, kept on the phone and nowhere else.
 *
 * Today a capture interrupted part-way is simply gone: durable copies of media are only made at
 * save time (`JournalService._persistMediaBlocks`), so a phone lock, an incoming call or the
 * operating system reclaiming the app takes everything captured with it. This store is what
 * stops that, and it is the load-bearing piece of "nothing captured is ever lost" (FR-012).
 *
 * Four rules matter more than anything else here:
 *
 * 1. **Media is copied somewhere durable before the piece is recorded** (research R7). A piece
 *    pointing at a cache file the system may purge is worse than no piece: it reads as present
 *    and plays as missing. So the copy comes first, and if it fails — storage full — nothing is
 *    persisted, the call rejects, and the pieces already captured are untouched. `removePiece`
 *    is the mirror: the removal is recorded first, then the file goes.
 * 2. **A draft is never visible to the sync machinery** (FR-014, SC-004). It lives in its own
 *    `capture_drafts` table; this file writes to that table and to nothing else, so nothing can
 *    upload a draft or turn it into a memory by itself. The entries table is *read* — only to
 *    know whether an edited memory still exists — and never written.
 * 3. **The draft in hand wins while it is unwritten.** Text is written half a second after the
 *    last keystroke rather than on every one, so for that half second the draft in memory is
 *    ahead of the row. Every read has to be given the newer of the two, or a reader that happens
 *    to land in the gap caches a draft that is behind the database and the next write persists
 *    it over the top of the typing. The test for that is "while it is unwritten", **not** "while
 *    a timer is pending": a write that has started has no timer and has not landed either.
 * 4. **One change to a slot at a time.** Every call that reads the draft, changes it and writes
 *    it back holds the slot's lock for the whole of that, because such a change spans a media
 *    copy and a copy is long. Two taps of Photo in quick succession is the *designed* use of the
 *    camera this store serves (FR-008), and two of them interleaving would lose one photograph
 *    outright. `updateText` and `flush` take no lock — a keystroke handler cannot wait, and
 *    backgrounding is the one moment the app may be killed — which is safe because neither reads
 *    the draft and writes a changed one back: `updateText` only replaces the draft in hand, and
 *    `flush` only asks for the draft in hand to be written now. So a locked call reads the draft
 *    in hand **after** its copy, and carries typing done during the copy rather than overwriting
 *    it. What it must *not* leave until after the copy is any cleanup that could take the slot's
 *    folder with it — see `addPiece`, which settles that before the copy lands in it.
 *
 * A slot and its folder are deleted only **after** the save has succeeded on the phone
 * (FR-016), or when the person discards the draft (FR-015). A `clearAfterSave` that failed can
 * be asked for again on the way back in, and then it names the draft it means
 * (`onlyIfIdentity`): the name is compared with the slot as it stands, inside the slot's lock,
 * so a piece captured between the caller's read and this call is never deleted under it.
 *
 * There are two slots and no more (FR-013): the unsaved new memory and the unsaved edit. The
 * slot id is the table's primary key, so "at most one of each" is the schema's promise rather
 * than this file's. Moving the `edit` slot to a different memory passes through "no draft" on
 * the way, which is what takes the previous memory's media with it.
 *
 * **Writes are the caller's cue, not this file's.** `addPiece`, `removePiece` and `startEdit`
 * write by themselves; text goes through `updateText`; and the capture screen calls `flush` on
 * text blur and on `AppState` → `background`/`inactive`. Nothing here subscribes to `AppState`
 * — the screen that owns the session does.
 */

/** The two slots, by id. There is at most one row of each (FR-013). */
export const DraftSlot = {
  /** The unsaved new memory. */
  NEW: 'new',
  /** The unsaved edit of a memory that is already saved; carries its `entryLocalId`. */
  EDIT: 'edit',
};

/**
 * Half a second after the last keystroke, which is what FR-012 asks for. Short enough that a
 * person who stops typing and locks the phone loses nothing, long enough that typing a sentence
 * is one write rather than forty.
 */
export const TEXT_DEBOUNCE_MS = 500;

// 076: a browser has no document directory (it is null), so no copy is made and no file is deleted.
// A piece keeps the blob address the browser gave it, which lasts for this visit.
const isWeb = () => Platform.OS === 'web';

/** A blob address is dead after a reload: reading it fails. Anything else is taken as readable. */
async function blobIsReadable(uri) {
  if (typeof fetch !== 'function') return true;
  try {
    await fetch(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * 076 (FR-009): on the phone browser, a draft restored from storage may hold photos or recordings
 * whose blob address died with the old page. Those pieces are dropped from what is handed back and
 * reported once (`droppedPieces`, `droppedMessage`, handed back beside the draft and never kept on
 * the cached draft), so a restored draft never shows broken pieces silently. The stored row is
 * rewritten without the dead pieces, so the next visit has nothing left to report.
 * @returns {Promise<{draft: object, dropped: number}>}
 */
async function withoutDeadBlobs(draft) {
  const checks = await Promise.all(
    draft.pieces.map((piece) =>
      !piece?.remote && typeof piece?.uri === 'string' && piece.uri.startsWith('blob:')
        ? blobIsReadable(piece.uri)
        : true
    )
  );
  const pieces = draft.pieces.filter((_, i) => checks[i]);
  const dropped = draft.pieces.length - pieces.length;
  if (dropped === 0) return { draft, dropped: 0 };
  return { draft: { ...draft, pieces }, dropped };
}

const DRAFTS_ROOT = `${FileSystem.documentDirectory}capture-drafts/`;

/** Where a slot's media lives. Durable: under `documentDirectory`, never the cache. */
export const slotDirectory = (slot) => `${DRAFTS_ROOT}${slot}/`;

/**
 * The draft each slot currently holds, so a keystroke does not cost a read. Rebuilt by `load`,
 * which is what makes a restart transparent: the database is the record, this is only a copy.
 */
const cache = new Map();

/**
 * The slots whose cached draft has not reached the database yet — pending behind the debounce,
 * in flight, or left behind by a write that failed. While a slot is in here the cache is the
 * newer of the two and every read is given it (rule 3 above).
 */
const unwritten = new Set();

/** The pending debounced write per slot, so the next keystroke can restart its clock. */
const timers = new Map();

/**
 * The tail of each slot's write chain. Writes for one slot are serialised: two of them racing
 * could otherwise land in either order, and an older draft landing last would undo the newer.
 */
const writeChains = new Map();

/**
 * The tail of each slot's lock queue — the same chaining idea one level up, around a whole
 * read-modify-write rather than around a single write.
 */
const locks = new Map();

const ignore = () => {};

/**
 * Run `task` once nothing else is changing this slot.
 *
 * Held by every call that reads the draft, changes it and writes it back. The lock is released
 * when the task settles, whether it resolved or threw, and the stored tail never rejects, so one
 * failed call cannot wedge the slot.
 */
function withSlotLock(slot, task) {
  const previous = locks.get(slot) ?? Promise.resolve();
  const run = previous.then(task);
  locks.set(slot, run.then(ignore, ignore));
  return run;
}

const nowIso = () => new Date().toISOString();

/**
 * @throws SyntaxError if `pieces_json` is not JSON. Deliberately unguarded: the column is only
 *   ever written by `persist` from `JSON.stringify`, so unparseable content means the row was
 *   corrupted underneath us, and silently treating that as "no draft" would destroy a memory
 *   somebody is in the middle of making. Better to fail loudly where it can be seen.
 */
function fromRow(row) {
  return {
    id: row.id,
    entryLocalId: row.entry_local_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pieces: JSON.parse(row.pieces_json),
    // 046: which server copy an edit's pieces were read from. Null for a new memory and for a
    // draft kept before schema v10 -- and a draft with none sends none.
    baseUpdatedAt: row.base_updated_at ?? null,
  };
}

const emptyDraft = (slot, entryLocalId = null) => {
  const now = nowIso();
  return { id: slot, entryLocalId, createdAt: now, updatedAt: now, pieces: [], baseUpdatedAt: null };
};

/**
 * The extension of a captured file, so a copied photo is still recognisably a photo.
 *
 * Returns `''` for an address with no extension in its last segment — an Android
 * `content://media/...` picker URI, for instance. The copy still succeeds and the piece still
 * plays, because every reader goes by the piece's `kind`; only the file name is less obvious.
 */
function extensionOf(uri) {
  const name = String(uri).split('?')[0].split('/').pop() || '';
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot) : '';
}

async function ensureSlotDirectory(slot) {
  const directory = slotDirectory(slot);
  const info = await FileSystem.getInfoAsync(directory);
  if (!info?.exists) {
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
  }
  return directory;
}

/** True when this store copied the piece's file, and so is the one to delete it. */
function ownsMedia(slot, piece) {
  if (isWeb()) return false;
  return !!piece?.uri && !piece.remote && piece.uri.startsWith(slotDirectory(slot));
}

/**
 * Take a durable copy of a piece's media, before anything is recorded about it.
 *
 * Remote media — an existing server item in an edit — is neither copied nor re-uploaded even
 * when the phone has a local file for it in hand, because the server's copy is the real one. A
 * file already inside the slot's folder is left where it is.
 *
 * @throws whatever the copy threw (a full disk, a vanished source). The caller records nothing.
 */
async function adoptMedia(slot, piece) {
  if (!piece?.uri || piece.remote || isWeb()) {
    return piece;
  }

  const directory = await ensureSlotDirectory(slot);
  if (piece.uri.startsWith(directory)) {
    return piece;
  }

  const to = `${directory}${piece.localId}${extensionOf(piece.uri)}`;
  await FileSystem.copyAsync({ from: piece.uri, to });
  return { ...piece, uri: to };
}

/** One row per slot, by primary key: a draft is rewritten, never accumulated (FR-013). */
async function persist(draft) {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO capture_drafts
       (id, entry_local_id, created_at, updated_at, pieces_json, base_updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       entry_local_id = excluded.entry_local_id,
       updated_at = excluded.updated_at,
       pieces_json = excluded.pieces_json,
       base_updated_at = excluded.base_updated_at`,
    [
      draft.id,
      draft.entryLocalId ?? null,
      draft.createdAt,
      draft.updatedAt,
      JSON.stringify(draft.pieces),
      draft.baseUpdatedAt ?? null,
    ]
  );
}

/**
 * Write whatever the slot holds, behind anything already writing for it.
 *
 * The slot stops being unwritten only once the draft that landed is still the one in hand — an
 * identity check, which is a version check here because every change makes a new object. So a
 * keystroke during a write leaves the slot unwritten, as it should.
 */
function writeSlot(slot) {
  const previous = writeChains.get(slot) ?? Promise.resolve();
  const queued = previous.catch(() => {}).then(async () => {
    const draft = cache.get(slot);
    if (!draft) {
      return; // discarded while this write waited its turn: there is nothing to write
    }
    await persist(draft);
    if (cache.get(slot) === draft) {
      unwritten.delete(slot);
    }
  });

  writeChains.set(slot, queued);
  return queued;
}

/**
 * Take the draft as the slot's current state and write it.
 *
 * The cache is set *before* the write, never after: in between, the row would be ahead of the
 * cache, and a read landing there would be handed the stale copy — the same hole in the other
 * direction.
 */
async function commit(slot, draft) {
  cache.set(slot, draft);
  unwritten.add(slot);
  cancelPendingWrite(slot); // this write carries whatever the debounce was waiting to save
  await writeSlot(slot);
  return draft;
}

function cancelPendingWrite(slot) {
  const pending = timers.get(slot);
  if (pending) {
    clearTimeout(pending);
    timers.delete(slot);
  }
}

/** Whether the memory an edit belongs to is still there — here, or on another device. */
async function editIsLive(db, entryLocalId) {
  if (!entryLocalId) {
    return false;
  }
  const entry = await db.getFirstAsync(
    'SELECT local_id FROM journal_entries WHERE local_id = ? AND deleted_at IS NULL',
    [entryLocalId]
  );
  return !!entry;
}

/**
 * The unsaved memory in a slot, or null if there is none.
 *
 * An `edit` slot that is no longer an edit of anything — its memory deleted here or on another
 * device, or a row that names no memory at all — is discarded with its folder on the way past,
 * rather than offered as an edit of nothing (FR-013). That is the only cleanup this store does
 * by itself.
 *
 * @param {'new'|'edit'} slot
 * @returns {Promise<{id: string, entryLocalId: string|null, createdAt: string,
 *   updatedAt: string, pieces: object[], baseUpdatedAt: string|null}|null>}
 */
export function load(slot) {
  return withSlotLock(slot, async () => {
    // Not cleared on the way in: a first read inside addPiece or removePiece leaves its count here.
    const draft = await loadHeld(slot);
    const dropped = justDropped.get(slot) ?? 0;
    justDropped.delete(slot);
    // The notice rides beside the draft for this one answer; the cached draft never carries it.
    return draft && dropped > 0
      ? { ...draft, droppedPieces: dropped, droppedMessage: draftPiecesGoneMessage(dropped) }
      : draft;
  });
}

/** How many dead pieces the load in progress let go of, per slot (reported once, never stored). */
const justDropped = new Map();

/** `load`, with the slot's lock already held. */
async function loadHeld(slot) {
  const db = await getDatabase();
  const row = await db.getFirstAsync('SELECT * FROM capture_drafts WHERE id = ?', [slot]);

  // The draft in hand wins while it is unwritten: the row is then behind it, or not there yet.
  const inHand = unwritten.has(slot) ? cache.get(slot) ?? null : null;
  let draft = inHand ?? (row ? fromRow(row) : null);
  let dropped = 0;
  // A draft read from the row (a fresh visit) may point at blob addresses the old page took with it.
  if (draft && !inHand && isWeb()) {
    ({ draft, dropped } = await withoutDeadBlobs(draft));
    if (dropped > 0) {
      // Let the dead pieces go from the stored row too, so they are reported once, not every visit.
      try {
        await persist(draft);
      } catch {
        // The row keeps them; the next visit drops them again. Nothing is lost by that.
      }
    }
  }

  if (!draft) {
    cache.delete(slot);
    unwritten.delete(slot);
    return null;
  }

  if (slot === DraftSlot.EDIT && !(await editIsLive(db, draft.entryLocalId))) {
    await removeHeld(slot);
    return null;
  }

  cache.set(slot, draft);
  if (dropped > 0) justDropped.set(slot, dropped);
  return draft;
}

/**
 * Record one captured piece, media and all.
 *
 * The copy happens before the piece is recorded, and the piece is recorded only once the copy has
 * succeeded, so the stored draft never points at a file that was never made durable (research R7).
 *
 * Three steps, and the order of all three matters:
 *
 * 1. **Settle the slot first**, with nothing in hand. `load` is what discards an `edit` slot whose
 *    memory has gone, **and it deletes the slot's folder** — the folder the copy is about to land
 *    in. Left until after the copy, it would take the copy with it and the piece would be recorded
 *    pointing at a file that had just been deleted: rule 1 exactly inverted.
 * 2. **Copy.**
 * 3. **Read the draft in hand last**, after the copy. A copy is long enough for the person to have
 *    typed into a note meanwhile, and a draft snapshotted beforehand would throw that typing away
 *    — the lock cannot help there, because `updateText` is synchronous and takes none. Nothing is
 *    awaited between this read and the write, so the two are one step.
 *
 * @param {'new'|'edit'} slot
 * @param {object} piece - a `Piece` (data-model); `uri` is where it was captured, if anywhere
 * @returns {Promise<object>} the piece as stored, with `uri` pointing at the durable copy
 */
export function addPiece(slot, piece) {
  return withSlotLock(slot, () => addPieceHeld(slot, piece));
}

async function addPieceHeld(slot, piece) {
  // Step 1: settle the slot before the copy. `loadHeld` is the only thing here that can delete
  // this slot's folder, and the copy is about to land in it.
  if (!cache.has(slot)) {
    await loadHeld(slot);
  }

  // Step 2.
  const stored = await adoptMedia(slot, piece);

  // Step 3: the draft as it stands now, which is where any typing during the copy went.
  const draft = cache.get(slot) ?? emptyDraft(slot);

  await commit(slot, {
    ...draft,
    pieces: [...draft.pieces, stored],
    updatedAt: nowIso(),
  });
  return stored;
}

/**
 * Take a piece back out of the draft — `spec.md`'s edit scenario is "adds or removes pieces",
 * and FR-013 counts a removal as the change that makes an edit unsaved.
 *
 * The removal is recorded before the file goes, which is the mirror of the capture rule: a draft
 * must never list a piece whose media has already been deleted. Only a file this store copied
 * into the slot's folder is deleted — never the server's copy of a remote item, and never a
 * camera-roll original this store merely read.
 *
 * @returns {Promise<object|null>} the draft as it now stands, or null if the slot holds none
 */
export function removePiece(slot, localId) {
  return withSlotLock(slot, () => removePieceHeld(slot, localId));
}

async function removePieceHeld(slot, localId) {
  const draft = cache.get(slot) ?? (await loadHeld(slot));
  if (!draft) {
    return null;
  }

  const piece = draft.pieces.find((candidate) => candidate.localId === localId);
  if (!piece) {
    return draft;
  }

  const next = await commit(slot, {
    ...draft,
    pieces: draft.pieces.filter((candidate) => candidate.localId !== localId),
    updatedAt: nowIso(),
  });

  if (ownsMedia(slot, piece)) {
    try {
      await FileSystem.deleteAsync(piece.uri, { idempotent: true });
    } catch (error) {
      // An unreachable file nobody lists is harmless; reporting a removal that did happen is not.
      console.warn('[CaptureDraftStore] Could not delete a removed piece\'s file:', error);
    }
  }

  return next;
}

/**
 * A text piece's content changed. The draft is written within half a second of the last
 * keystroke (FR-012); a keystroke before then restarts the clock.
 *
 * Deliberately **not** behind the slot's lock, and deliberately synchronous: a keystroke handler
 * cannot wait, and typing must never queue behind a photograph being copied. What makes that safe
 * is that it only changes the draft in hand — and the locked calls read the draft after their
 * copy, so they pick this up rather than overwrite it.
 *
 * @throws Error if the slot has not been loaded. Returning quietly would throw the typing away
 *   where nobody could see it happen, which is the one outcome FR-012 forbids.
 * @returns {object} the draft as it now stands
 */
export function updateText(slot, localId, content) {
  const draft = cache.get(slot);
  if (!draft) {
    throw new Error(
      `[CaptureDraftStore] No draft in hand for the '${slot}' slot: call load, addPiece or ` +
        'startEdit before updateText, or the typing goes nowhere.'
    );
  }

  const next = {
    ...draft,
    pieces: draft.pieces.map((piece) => (piece.localId === localId ? { ...piece, content } : piece)),
    updatedAt: nowIso(),
  };
  cache.set(slot, next);
  unwritten.add(slot);

  cancelPendingWrite(slot);
  timers.set(
    slot,
    setTimeout(() => {
      timers.delete(slot);
      writeSlot(slot).catch((error) => {
        // The slot stays unwritten, so the next flush -- blur, backgrounding -- tries again.
        console.warn('[CaptureDraftStore] Debounced draft write failed:', error);
      });
    }, TEXT_DEBOUNCE_MS)
  );

  return next;
}

/**
 * Write the slot now, cancelling any pending debounced write. What text blur and `AppState` →
 * `background`/`inactive` call, so leaving the foreground loses nothing (FR-012).
 *
 * Not behind the slot's lock either, and for a sharper reason than `updateText`: backgrounding is
 * the one moment the operating system may kill the app, so a flush must not wait behind a
 * photograph being copied. Safe unlocked because it never changes the draft — it only asks for
 * whatever the draft in hand is to be written now rather than in a moment, through the same
 * serialised chain every other write goes through.
 *
 * A slot with nothing unwritten is already safe, and writing it again would be a write for
 * nothing.
 */
export async function flush(slot) {
  cancelPendingWrite(slot);
  if (unwritten.has(slot)) {
    await writeSlot(slot);
  }
}

/**
 * Begin keeping an unsaved edit of a memory that is already saved.
 *
 * Call this on the **first change**, not when Edit opens: opening Edit and closing without
 * changing anything must leave nothing behind (FR-013).
 *
 * Starting an edit of a **different** memory takes the previous one away first, folder and all —
 * the lifecycle passes through "no draft", and that is what stops one memory's photographs
 * sitting in another memory's draft folder. Starting one for the **same** memory keeps its draft
 * and its media, and keeps the creation time it already had, so the row and the draft in hand
 * never disagree about when the edit began.
 *
 * @param {string} entryLocalId - the memory being edited
 * @param {object[]} pieces - the memory's pieces as loaded; remote media is kept by its server
 *   `id`/`url` and is never copied or re-uploaded
 * @param {{baseUpdatedAt?: string|null}} [options] - the server `updatedAt` of the copy those
 *   pieces were read from (046 stale-save rule), kept with the draft and sent with its save
 */
export function startEdit(entryLocalId, pieces = [], { baseUpdatedAt = null } = {}) {
  return withSlotLock(DraftSlot.EDIT, () => startEditHeld(entryLocalId, pieces, baseUpdatedAt));
}

async function startEditHeld(entryLocalId, pieces, baseUpdatedAt) {
  // Asked of the draft, not of the row: the draft in hand wins while it is unwritten, and a
  // previous edit whose write failed is exactly that — no row, but a previous edit all the same,
  // with its media sitting in the folder this one is about to use.
  const existing = await loadHeld(DraftSlot.EDIT);
  const continuing = !!existing && existing.entryLocalId === entryLocalId;

  if (existing && !continuing) {
    await removeHeld(DraftSlot.EDIT);
  }

  return commit(DraftSlot.EDIT, {
    id: DraftSlot.EDIT,
    entryLocalId,
    createdAt: continuing ? existing.createdAt : nowIso(),
    updatedAt: nowIso(),
    pieces,
    // Goes with the pieces it describes: `pieces` replaces the slot's, so this does too.
    baseUpdatedAt: baseUpdatedAt ?? null,
  });
}

/**
 * The unsaved edit of this memory, or null — what the Journal card's "Unfinished edit —
 * continue" and Edit ask. An unsaved edit of a *different* memory is not this one's.
 */
export function getEditFor(entryLocalId) {
  return withSlotLock(DraftSlot.EDIT, async () => {
    const draft = await loadHeld(DraftSlot.EDIT);
    return draft && draft.entryLocalId === entryLocalId ? draft : null;
  });
}

async function removeHeld(slot) {
  cancelPendingWrite(slot);
  cache.delete(slot);
  unwritten.delete(slot);

  // Nothing can queue a *new* write behind this, and each of the four writers is stopped by a
  // different thing, so they are worth naming one at a time: `commit` only ever runs holding this
  // slot's lock, which this call holds; the debounced write has just been cancelled; `flush`
  // writes only a slot that is unwritten, which the line above cleared; and `updateText`, the one
  // thing that would schedule a fresh debounce, throws with no draft in hand, which the line
  // above also cleared.
  //
  // What that leaves is a write already under way, which none of the above can touch. Awaiting
  // the chain is for exactly that one: without it, a persist in flight would land behind the
  // DELETE and resurrect the row.
  await (writeChains.get(slot) ?? Promise.resolve()).catch(() => {});
  writeChains.delete(slot);

  const db = await getDatabase();
  await db.runAsync('DELETE FROM capture_drafts WHERE id = ?', [slot]);

  try {
    if (!isWeb()) await FileSystem.deleteAsync(slotDirectory(slot), { idempotent: true });
  } catch (error) {
    // The row is the record, and it has gone. Files nobody lists are unreachable rather than
    // harmful, whereas rejecting here would report an error for a save that succeeded — and the
    // person would save again and end up with the memory twice.
    console.warn('[CaptureDraftStore] Could not delete a draft folder:', error);
  }
}

/**
 * Throw the unsaved memory away, pieces and media together (FR-015). The caller confirms with
 * the person first — this does not ask.
 */
export function discard(slot) {
  return withSlotLock(slot, () => removeHeld(slot));
}

/**
 * A draft's pieces as one value two drafts can be compared by — or **null** if any piece carries
 * no `localId`, because then there is nothing to compare and a guess here is a guess about
 * whether to delete somebody's memory. A null never matches anything, so an unidentifiable draft
 * is simply left where it is.
 *
 * Order is part of it: capture order *is* the memory's order (FR-005), so the same pieces in a
 * different order are a different draft.
 *
 * @param {object[]} [pieces]
 * @returns {string|null}
 */
export function draftIdentity(pieces = []) {
  return pieces.length && pieces.every((piece) => piece?.localId)
    ? pieces.map((piece) => piece.localId).join('|')
    : null;
}

/**
 * Let go of the draft because the memory has been saved on the phone. Call it only once
 * `createEntry` / `updateEntry` has resolved: a save that failed must leave the draft exactly
 * where it was (FR-016).
 *
 * **`onlyIfIdentity` is for the second caller**, which is not the save at all: it is the
 * reconciliation on the way back in. `clearAfterSave` can fail on its own account — it opens the
 * database and runs a `DELETE` — and what it leaves behind then is a draft row for a memory that
 * is already in the Journal. The capture screen remembers which draft that was and asks for it to
 * be let go the next time, and **that** call must let go of nothing else: any other draft in the
 * slot is somebody's unsaved memory, and letting one go takes its pieces and their media with it.
 *
 * It is a parameter here, and not a comparison the caller makes before calling, because the
 * comparison and the delete have to be one step and this is the only place they can be. Every
 * call that changes a slot queues on the slot's lock, so a capture taken while the caller's `load`
 * was still in flight lands **between** that read and this delete: compared outside, the delete
 * would take a piece captured afterwards — and its media — with it, which is SC-002's zero pieces
 * lost, lost. Compared in here, it is read after that capture has landed, and the draft no longer
 * matches, so nothing is deleted.
 *
 * @param {'new'|'edit'} slot
 * @param {{onlyIfIdentity?: string|null}} [options] - when `onlyIfIdentity` is given, the draft is
 *   let go only if `draftIdentity` of the draft actually in the slot equals it
 * @returns {Promise<boolean>} whether a draft was let go
 */
export function clearAfterSave(slot, options = {}) {
  const conditional = Object.prototype.hasOwnProperty.call(options, 'onlyIfIdentity');
  return withSlotLock(slot, async () => {
    if (conditional) {
      // Read inside the lock, so this is the slot as it stands now rather than as the caller
      // last saw it. `loadHeld` is also what gives the draft in hand precedence over the row,
      // which matters here: typing is half a second ahead of the database.
      const draft = await loadHeld(slot);
      const identity = draftIdentity(draft?.pieces);
      if (identity === null || identity !== options.onlyIfIdentity) {
        return false;
      }
    }
    await removeHeld(slot);
    return true;
  });
}

/**
 * Let go of **every** unsaved memory — both slots, their rows, their media, and the copies this
 * module holds in memory. For the sign-out and account-switch wipe, and nothing else.
 *
 * FR-014 is that an unsaved memory stays private to the phone, and `SyncBootstrap`'s
 * `teardownLocalData` (sign-out) and `ensureFreshLocalStore` (account switch) exist so that no
 * data bleeds across sessions. A draft left behind by either of them is read by the very next
 * mount of the capture screen -- `load('new')` restores the pieces, the media is still on disk,
 * Save is enabled, and `performSave` writes the entry under the **new** user's id. So one
 * person's unsaved note, photographs and voice clip were shown to the next person to sign in on
 * that phone, and could be saved into their journal and shared from it.
 *
 * Three things have to go, and leaving any one of them out leaves the hole open:
 *
 * 1. **The rows.** `DELETE FROM capture_drafts`, both slots at once -- not `removeHeld` per
 *    slot, which would also delete each slot's folder separately and read the entries table on
 *    the way past for no reason.
 * 2. **The media.** One delete of the drafts root takes every slot's folder with it. Idempotent,
 *    so a phone that has never captured anything (no root at all) is not an error.
 *
 *    ⚠ **Attempted whether or not the rows went** (fix round 2). It used to sit after the row
 *    delete and depend on it, so a `DELETE` that rejected -- a locked database, or a store whose
 *    tables were never created -- took the media delete with it, and the previous account's
 *    photographs and voice clips stayed on disk. The table drop in
 *    `DatabaseService.clearLocalData` removes the rows regardless, so nothing in the app could
 *    still *read* those files; but a person's media bytes were left at rest on a phone handed to
 *    the next, which is the same concern one step down. Both halves are now attempted and the
 *    first failure is the one reported.
 *
 *    The **order** is unchanged and still deliberate: the row goes first, as it does in
 *    `removeHeld` and `removePiece`, because a draft that lists a piece whose media has already
 *    been deleted reads as present and plays as missing -- rule 1 above calls that worse than no
 *    piece. Only the row delete's veto over the media delete is gone.
 * 3. **The copies in memory.** `cache` and `unwritten` are module state and outlive a sign-out:
 *    the bundle is not reloaded, so the next account runs with the same module instance. A slot
 *    that was still unwritten (a debounced keystroke, or a write that failed) is handed back by
 *    `loadHeld` *in preference to the row* -- by design, rule 3 in this file's header -- so
 *    clearing only the row would leave exactly the draft that was never saved readable.
 *
 * Both slot locks are held for the whole of it, in a fixed order, so a capture in flight cannot
 * land between the steps; and a write already under way is awaited before the delete, or it
 * would land behind the `DELETE` and resurrect the row (the same hazard `removeHeld` names).
 *
 * @returns {Promise<void>} rejects if the database delete or the folder delete failed, so the
 *   caller can say the wipe was incomplete rather than assume it worked.
 */
export function clearAllDrafts() {
  const slots = Object.values(DraftSlot);

  return withSlotLock(DraftSlot.NEW, () =>
    withSlotLock(DraftSlot.EDIT, async () => {
      slots.forEach(cancelPendingWrite);
      cache.clear();
      unwritten.clear();

      await Promise.all(
        slots.map((slot) => (writeChains.get(slot) ?? Promise.resolve()).catch(() => {}))
      );
      slots.forEach((slot) => writeChains.delete(slot));

      // Both halves are attempted, whichever fails. The first failure is what the caller is
      // told about, so a row delete that failed is not masked by a media delete that failed
      // after it.
      let failure = null;

      try {
        const db = await getDatabase();
        await db.runAsync('DELETE FROM capture_drafts');
      } catch (error) {
        failure = error;
      }

      try {
        if (!isWeb()) await FileSystem.deleteAsync(DRAFTS_ROOT, { idempotent: true });
      } catch (error) {
        if (!failure) failure = error;
      }

      if (failure) throw failure;
    })
  );
}

export default {
  DraftSlot,
  TEXT_DEBOUNCE_MS,
  slotDirectory,
  clearAllDrafts,
  load,
  addPiece,
  removePiece,
  updateText,
  flush,
  startEdit,
  getEditFor,
  discard,
  clearAfterSave,
  draftIdentity,
};
