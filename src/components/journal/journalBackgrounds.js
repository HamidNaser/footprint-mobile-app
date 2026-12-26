/**
 * Resolving a saved `backgroundId` to a picture -- feature 073-journal-looks.
 *
 * Extracted verbatim from `JournalBackground.js` (T010) in T013, because the new "Journal look"
 * screen's Background picker has to resolve exactly the same ids the Journal screen draws. Two
 * copies of this would be two catalogues to keep in step, and the first one to go stale would
 * show a different picture on the picker than the Journal itself draws -- so there is one copy,
 * here, and both `JournalBackground` and `JournalLookScreen` read it. Nothing about the rules
 * below changed in the move; the research notes (R5) they came from are reproduced with them.
 *
 *  - A built-in background's id has the shape `<type>-<n>` (e.g. `classic-2`). It is a plain
 *    picture the web site itself serves (`/Fantasy-r4.png`-style), fetched from the web's own
 *    static address (`getWebBaseUrl()`) -- no Hub call, no token, synchronous once matched.
 *    `BUILT_IN_BACKGROUNDS` below is the ordered name+file list `foot-print-web`'s own
 *    `JournalCustomizationSidebar.jsx` (`JOURNALS`, read on `origin/release/1.0`) draws from --
 *    the only place that catalogue exists; there is no backend source for it, so a background
 *    added to the web after this was written is simply unresolved here (the "can't resolve"
 *    path, never a crash) until this list is updated.
 *  - Anything else is an uploaded or a made-journal background, looked up through the same two
 *    list routes the web reads for them (`JournalBackgroundsApi`) with the phone's own bearer
 *    token. Both are `[Authorize(AuthenticationSchemes = HubUserAuth.Scheme)]` on the Hub -- the
 *    same scheme `GET /settings/appearance` uses, which this app already calls successfully
 *    (`LookService`, T007) -- so the token reaching these too is confirmed, not assumed.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { listUploadedBackgrounds, listKeptJournalDesigns } from '../../api/JournalBackgroundsApi';
import { getWebBaseUrl } from '../../config/web.config';

/** `journalType` -> what a person reading the label calls it. Unknown types are capitalised. */
export const TYPE_DISPLAY_NAMES = Object.freeze({ classic: 'Classic', events: 'Events' });

/**
 * The journal types the phone offers, in the order the web's own sidebar lists them
 * (`journalTypes` in `JournalCustomizationSidebar.jsx`, `origin/release/1.0`: Events, then
 * Classic). Both are `available: true` there; the web offers no others.
 */
export const JOURNAL_TYPES = Object.freeze([
  Object.freeze({ id: 'events', name: TYPE_DISPLAY_NAMES.events }),
  Object.freeze({ id: 'classic', name: TYPE_DISPLAY_NAMES.classic }),
]);

/**
 * The built-in backgrounds, in the exact order `foot-print-web`'s `JournalCustomizationSidebar.jsx`
 * (`JOURNALS`, `origin/release/1.0`) lists them -- position, not id, is what names a background
 * there (`journalsFor`: `id: `${type}-${i + 1}``), and "classic" and "events" share this same
 * ordered list under their own id prefix. Only `name` and `src` are needed here; covers, cover
 * colours and the rest of that file's metadata belong to the web's own picker.
 */
export const BUILT_IN_BACKGROUNDS = Object.freeze([
  { name: 'Blue Leaves', src: '/BlueLeaves-r3.png' },
  { name: 'Fantasy', src: '/Fantasy-r4.png' },
  { name: 'Travel', src: '/Travel.png' },
  { name: 'Underwater', src: '/UnderWater.png' },
  { name: 'Space', src: '/Space-r3.png' },
  { name: 'Bee', src: '/Bee-r4.png' },
  { name: 'Bee & Yellow', src: '/BeeYellow-r3.png' },
  { name: 'Heroes', src: '/Heroes-v2.png' },
  { name: 'Sports', src: '/Sports-r3.png' },
  { name: 'Corporate', src: '/Corporate-r3.png' },
  { name: 'War', src: '/WarTheme.png' },
  { name: 'Jungle', src: '/Jungle-r3.png' },
  { name: 'Future', src: '/Future-r4.png' },
  { name: 'Voyager', src: '/Voyager.png' },
  { name: 'Vintage', src: '/Vintage-r4.png' },
  { name: 'Travel (new)', src: '/Travel-v2.png' },
  { name: 'Underwater (new)', src: '/UnderWater-v2.png' },
  { name: 'Cupids (r4)', src: '/Cupids-r4.png' },
  { name: 'Cupids', src: '/Cupids.png' },
  { name: 'Bee (option 1)', src: '/Bee-option1.png' },
]);

// `modern` and `home` are matched too, although neither journal type exists any more (the web
// dropped both layouts entirely) -- a real account can still hold a `modern-<n>`/`home-<n>`
// backgroundId from before that drop, and recognising the shape here is what stops such an id
// being mistaken for an upload and sent through two pointless, always-failing authenticated Hub
// calls before falling back. The phone has no catalogue entries behind either prefix (the web
// never offered a separate background list for them that survived), so one always resolves to
// "cannot resolve" (`resolveBuiltIn` returns `null`) -- immediately, with no network at all,
// which is the whole saving. Mirrors `resolveBackground`'s own `looksBuiltIn` test,
// `foot-print-web/src/context/JournalContext.jsx`, `origin/release/1.0`.
export const BUILT_IN_ID_PATTERN = /^(classic|events|modern|home)-(\d+)$/;

/** Prefixes `BUILT_IN_BACKGROUNDS` actually has catalogue data for. */
const CATALOGUED_PREFIXES = new Set(['classic', 'events']);

/**
 * Positions dropped from the end of the built-in list in the owner's Keep/Drop review
 * (2026-11-08), each mapped to the position of the background that was kept in its place --
 * copied from `foot-print-web`'s own `RETIRED_BACKGROUNDS` (`JournalCustomizationSidebar.jsx`,
 * `origin/release/1.0`: `{ 21: 6, 22: 19 }`, applied in `resolveBackground`/
 * `JournalContext.jsx`). A real account's saved `backgroundId` can still be `classic-21` or
 * `classic-22` -- without this alias those read as "the phone cannot resolve it" even though the
 * web shows a real picture for them today. A retired position is never *offered* by the picker
 * (`builtInBackgroundsFor` lists today's catalogue only); it is only ever resolved.
 */
const RETIRED_BACKGROUND_POSITIONS = { 21: 6, 22: 19 };

export function displayTypeName(journalType) {
  if (!journalType) return null;
  return TYPE_DISPLAY_NAMES[journalType] || (journalType.charAt(0).toUpperCase() + journalType.slice(1));
}

/**
 * `undefined` when `backgroundId` is not shaped like a built-in id at all (so the caller knows
 * to try the uploaded/made-journal lists instead); otherwise the matching catalogue entry, or
 * `null` when the shape matches but the position is outside today's catalogue (an id the phone
 * cannot resolve -- still a "built-in shape", just an unknown one, per FR-008).
 */
export function resolveBuiltIn(backgroundId) {
  const match = BUILT_IN_ID_PATTERN.exec(backgroundId || '');
  if (!match) return undefined;
  const [, prefix, rawPosition] = match;
  // `modern`/`home` match the shape (so such an id is never sent to the Hub as if it were an
  // upload) but carry no catalogue data at all -- always "cannot resolve", never a lookup.
  if (!CATALOGUED_PREFIXES.has(prefix)) return null;
  const position = Number(rawPosition);
  const index = (RETIRED_BACKGROUND_POSITIONS[position] || position) - 1;
  return BUILT_IN_BACKGROUNDS[index] || null;
}

/** The web's own static address for a catalogue entry's picture. */
export function builtInBackgroundUri(entry) {
  return entry ? `${getWebBaseUrl()}${entry.src}` : null;
}

/**
 * The built-in backgrounds a picker should offer for one journal type, as `{id, name, uri}` --
 * today's catalogue, in catalogue order, under that type's own id prefix. The same ordered list
 * backs both types (see `BUILT_IN_BACKGROUNDS`), so position `n` is the same picture under
 * either prefix; that is what lets the Journal look screen keep a chosen picture when the
 * journal type is switched.
 */
export function builtInBackgroundsFor(journalType) {
  const prefix = CATALOGUED_PREFIXES.has(journalType) ? journalType : JOURNAL_TYPES[0].id;
  return BUILT_IN_BACKGROUNDS.map((entry, index) => ({
    id: `${prefix}-${index + 1}`,
    name: entry.name,
    uri: builtInBackgroundUri(entry),
  }));
}

/**
 * The same picture's id under another journal type, or `null` when `backgroundId` is not a
 * built-in of today's catalogue (an upload, a made journal, a retired or unknown position --
 * none of which is tied to a type at all, so none of which should be rewritten).
 *
 * ⚠ This is for a **live pick**, where somebody is looking at a picture and switches the
 * journal type under it: keeping the position keeps the picture they can see. It is NOT the
 * rule for a mismatched pair read back from the account -- that is `resolveBackgroundForType`,
 * which mirrors the web so the two clients draw the same thing. A `modern-5`/`home-5` id reads
 * as position 5 here, which is only ever right because the caller has just been asked for
 * position 5; `resolveBackgroundForType` deliberately sends the same id to the type's first
 * background instead, as the web does.
 */
export function builtInIdForType(backgroundId, journalType) {
  const match = BUILT_IN_ID_PATTERN.exec(backgroundId || '');
  if (!match) return null;
  const position = Number(match[2]);
  if (!CATALOGUED_PREFIXES.has(journalType)) return null;
  if (!(position >= 1 && position <= BUILT_IN_BACKGROUNDS.length)) return null;
  return `${journalType}-${position}`;
}

/**
 * The background a saved `{journalType, backgroundId}` pair actually *means*, when the two do
 * not go together -- `foot-print-web`'s own `resolveBackground` (`JournalContext.jsx`,
 * `origin/release/1.0`), mirrored rule for rule so the phone shows exactly the picture the web
 * shows for the same saved pair, and so writing the answer back changes what nobody draws.
 *
 * 073 T013 fix round 1 (I2). The first draft of this screen repaired a mismatched pair by
 * keeping the *position* under the new prefix -- `{events, classic-2}` became `events-2`
 * (Fantasy). That was wrong about the web, which draws **`events-1` (Blue Leaves)** for that
 * pair: its `resolveBackground` only honours the retired alias when the prefix matches the
 * type, and otherwise falls through to `builtIns[0].id`. Keeping the position would therefore
 * have *changed* what the website draws the first time somebody pressed Save on the phone.
 *
 * The rules, in the web's own order:
 *  1. an id that is one of this type's own built-ins is kept;
 *  2. an id that is not built-in-shaped at all is kept -- an upload or a made journal belongs
 *     to no type, and the lists that would confirm it have not arrived yet;
 *  3. a retired position **of this same type** goes to the position kept in its place
 *     (`classic-21` under `classic` -> `classic-6`);
 *  4. anything else built-in-shaped -- another type's id, a `modern-`/`home-` id from a layout
 *     that no longer exists, a position past the end of the catalogue -- becomes this type's
 *     first background.
 *
 * @param {string|null|undefined} backgroundId
 * @param {string} journalType a type this phone offers; anything else is read as the first one
 * @returns {string|null} the id to show and to save, or `null` for no id at all
 */
export function resolveBackgroundForType(backgroundId, journalType) {
  const type = CATALOGUED_PREFIXES.has(journalType) ? journalType : JOURNAL_TYPES[0].id;
  if (!backgroundId) return null;

  const match = BUILT_IN_ID_PATTERN.exec(backgroundId);
  if (!match) return backgroundId;

  const [, prefix, rawPosition] = match;
  const position = Number(rawPosition);
  if (prefix === type && position >= 1 && position <= BUILT_IN_BACKGROUNDS.length) {
    return backgroundId;
  }
  const retired = prefix === type ? RETIRED_BACKGROUND_POSITIONS[position] : undefined;
  if (retired && BUILT_IN_BACKGROUNDS[retired - 1]) return `${type}-${retired}`;
  return `${type}-1`;
}

/**
 * The saved id resolved through the uploaded and made-journal lists (research R5). Either list
 * failing (offline, a 401, a 500) does not stop the other from being tried; both failing hands
 * back `null` -- the caller's job to fall back on, never this function's to throw past.
 * @returns {Promise<{url: string|null, name: string}|null>}
 */
export async function resolveCustomBackground(backgroundId) {
  const found = (await listCustomBackgrounds()).find((b) => b.id === backgroundId);
  return found ? { url: found.uri, name: found.name } : null;
}

/**
 * Every background of this person's own -- their uploads first, then the journals they have
 * made -- as `{id, name, uri}`, for a picker to list and for `resolveCustomBackground` to search.
 * Never throws and never rejects: either list failing (offline, a 401, a 500) leaves the other's
 * entries, and both failing is an empty list, which reads as "nothing of your own to show" --
 * the same plain fallback T010 already takes for a picture it cannot resolve (FR-008).
 * @returns {Promise<Array<{id: string, name: string, uri: string|null}>>}
 */
let inFlightCustomBackgrounds = null;

export async function listCustomBackgrounds() {
  // Callers in the same tick share one pair of requests. The Journal look screen asks twice at
  // once -- the Background picker wants the whole list, and the preview's own
  // `useResolvedBackground` wants one id out of it -- and without this that is four Hub calls on
  // one mount instead of two. Only an *in-flight* request is shared, never a settled one: this
  // is not a cache, so the next mount still reads a list that may have gained an upload since.
  if (!inFlightCustomBackgrounds) {
    inFlightCustomBackgrounds = fetchCustomBackgrounds()
      .finally(() => { inFlightCustomBackgrounds = null; });
  }
  return inFlightCustomBackgrounds;
}

async function fetchCustomBackgrounds() {
  const [uploadedResult, madeResult] = await Promise.allSettled([
    listUploadedBackgrounds(),
    listKeptJournalDesigns(),
  ]);

  const uploaded = uploadedResult.status === 'fulfilled' ? uploadedResult.value : [];
  const made = madeResult.status === 'fulfilled' ? madeResult.value : [];

  return [
    ...(uploaded || []).map((b) => ({ id: b.id, name: b.name, uri: b.url || null })),
    // A made journal still being made, or made before pictures existed, carries no
    // `backgroundUrl` yet -- the name is still known and still shown (FR-008).
    ...(made || []).map((m) => ({
      id: m.id,
      name: m.name,
      uri: m.backgroundStatus === 'ready' && m.backgroundUrl ? m.backgroundUrl : null,
    })),
  ];
}

/**
 * A saved `backgroundId` as `{uri, name}`, ready to draw -- the built-in catalogue when the id
 * has that shape (no network at all), the person's own uploads and made journals otherwise.
 * `uri` is `null` whenever no picture can be shown; `name` falls back to the id itself, since
 * the label is built from the saved id alone and must survive a picture that cannot be found
 * (FR-008).
 *
 * Used by `JournalBackground` (the Journal screen's own picture) and by the Journal look
 * screen's live preview, so the two can never disagree about what an id means.
 */
export function useResolvedBackground(backgroundId) {
  const [resolved, setResolved] = useState(null);
  const requestIdRef = useRef(0);

  const builtIn = useMemo(() => resolveBuiltIn(backgroundId), [backgroundId]);
  const isBuiltInShape = builtIn !== undefined;

  useEffect(() => {
    if (!backgroundId || isBuiltInShape) {
      setResolved(null);
      return undefined;
    }

    let cancelled = false;
    const requestId = ++requestIdRef.current;

    resolveCustomBackground(backgroundId)
      .then((found) => {
        if (cancelled || requestIdRef.current !== requestId) return;
        setResolved(found);
      })
      .catch(() => {
        // resolveCustomBackground does not itself throw (Promise.allSettled), but a failure
        // here must still never reach the screen as an error (FR-008) -- plain fallback.
        if (cancelled || requestIdRef.current !== requestId) return;
        setResolved(null);
      });

    return () => {
      cancelled = true;
    };
  }, [backgroundId, isBuiltInShape]);

  return {
    isBuiltInShape,
    name: isBuiltInShape
      ? (builtIn ? builtIn.name : backgroundId)
      : (resolved?.name || backgroundId),
    uri: isBuiltInShape ? builtInBackgroundUri(builtIn) : (resolved?.url || null),
  };
}
