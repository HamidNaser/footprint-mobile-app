/**
 * storyBacklogSession (046) -- the list a writing session works through.
 *
 * Held in a module, not in a screen, because Next replaces the writing screen
 * (`navigation.replace`) and a screen's state goes with it. Loaded when writing starts; after
 * that Next is picked here, from the list plus the ids written or skipped since, so it works
 * offline and before a save has synced (SC-002).
 *
 * Order (data-model.md): memory date newest first, then id -- newest first as well, which is how
 * the Hub orders ObjectIds (`JournalsController.StoryBacklog.NextAsync`: `r.Id < after`). A
 * memory's "next" is the first one still to write sorting after its (date, id), wrapping to the
 * newest. The current memory is never its own Next.
 *
 * Skipped memories (the backlog's `skipped`) are never offered: Next is only "still to write".
 */

import { getStoryBacklog } from '../api/StoryBacklogApi';
import { formatPeriodDate } from '../utils/periodDate';

/** Sorted newest first by (date, id); null until loaded. */
let list = null;
/** Ids written or skipped since the list was loaded. */
const done = new Set();
/**
 * Ids written on this phone (090 R5). Unlike `done`, `start()` keeps it: the server keeps listing a
 * memory until the saved words sync, so each re-read would otherwise show it again. Cleared only by
 * `reset()` (sign-out).
 */
const written = new Set();
/** The load in flight, so two callers share one request. */
let loading = null;

/** True when `a` sorts before `b`: date newest first, then id newest first. */
const sortsBefore = (a, b) => {
  if (a.date !== b.date) return (a.date ?? '') > (b.date ?? '');
  return (a.entryId ?? '') > (b.entryId ?? '');
};

const compare = (a, b) => {
  if (sortsBefore(a, b)) return -1;
  if (sortsBefore(b, a)) return 1;
  return 0;
};

/** Begin a session from a backlog response (the list screen may hand one over it already has). */
function start(backlog) {
  const memories = (backlog?.places ?? []).flatMap((place) => place?.memories ?? []);
  list = memories.filter((memory) => memory?.entryId).slice().sort(compare);
  done.clear();
}

function isLoaded() {
  return list !== null;
}

/** Load the list if this session has none yet. Throws on failure; the session stays unloaded. */
async function ensureLoaded() {
  if (list) return;
  if (!loading) {
    loading = (async () => {
      try {
        const backlog = await getStoryBacklog();
        start(backlog);
      } finally {
        loading = null;
      }
    })();
  }
  await loading;
}

function memories() {
  return list ? list.slice() : [];
}

function find(entryId) {
  return list?.find((memory) => memory.entryId === entryId) ?? null;
}

function markWritten(entryId) {
  if (!entryId) return;
  done.add(entryId);
  written.add(entryId);
}

/** True for a memory written on this phone since sign-in, whatever the server still lists. */
function isWritten(entryId) {
  return written.has(entryId);
}

function markSkipped(entryId) {
  if (entryId) done.add(entryId);
}

/** A listed memory the server no longer has (deleted elsewhere): never offered again. */
function markGone(entryId) {
  if (entryId) done.add(entryId);
}

function isDone(entryId) {
  return done.has(entryId);
}

/**
 * The memory to open after `current` (an id, or `{entryId, date}`), or null when nothing else is
 * left to write.
 */
function nextAfter(current) {
  if (!list) return null;
  const currentId = typeof current === 'string' ? current : current?.entryId;
  const anchor =
    find(currentId) ??
    (typeof current === 'object' && current?.date ? { entryId: currentId, date: current.date } : null);

  const candidates = list.filter(
    // `written` too (090 final review): `start()` clears `done` on every re-read, and the server
    // keeps listing a memory written here until its words sync.
    (memory) =>
      memory.entryId !== currentId && !done.has(memory.entryId) && !written.has(memory.entryId),
  );
  if (candidates.length === 0) return null;
  if (!anchor) return candidates[0];
  return candidates.find((memory) => sortsBefore(anchor, memory)) ?? candidates[0];
}

function reset() {
  list = null;
  loading = null;
  done.clear();
  written.clear();
}

/**
 * "place · date · N photos", the line the writing page shows above its question. Display only:
 * it is never saved as anybody's words (FR-010, FR-015).
 */
export function memoryLine(memory) {
  if (!memory) return null;
  const place = memory.placeName || 'Unknown place';
  const date = formatPeriodDate(memory.date, memory.datePrecision);
  const count = Number(memory.photoCount) || 0;
  const photos = `${count} ${count === 1 ? 'photo' : 'photos'}`;
  return [place, date, photos].filter(Boolean).join(' · ');
}

/**
 * The route params that open `memory` (a backlog item) for writing, once `openMemoryToWrite` has
 * found or stored its local row. One shape, used by the list and by Next, so the writing page is
 * always opened the same way.
 */
export function writeParams(entry, memory) {
  return {
    mode: 'edit',
    entryLocalId: entry.localId,
    writeMode: true,
    serverEntryId: memory.entryId,
    memory,
  };
}

export const storyBacklogSession = {
  start,
  isLoaded,
  ensureLoaded,
  memories,
  find,
  markWritten,
  isWritten,
  markSkipped,
  markGone,
  isDone,
  nextAfter,
  reset,
};

export default storyBacklogSession;
