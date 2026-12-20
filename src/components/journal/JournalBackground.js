/**
 * JournalBackground -- feature 073-journal-looks (073 T010, FR-008, FR-012, US2 scenarios 3-5).
 *
 * The account's saved background picture, drawn **around** the Journal's entry cards -- in the
 * space above, below and between them -- never inside or on top of one. `children` (the list of
 * `JournalEntryCard`s, which stays solid per T009) is rendered exactly as given, as a normal
 * sibling in front of the picture; this file never reads or changes anything about the card
 * itself. A small pill names the saved journal type and background ("Classic · Fantasy" --
 * draft wording, not FR-bound), built from the two saved ids alone, so it still shows even when
 * the picture could not be found or drawn.
 *
 * Resolving the picture (research R5, verified at build 2026-12-19):
 *  - A built-in background's id has the shape `<type>-<n>` (e.g. `classic-2`). It is a plain
 *    picture the web site itself serves (`/Fantasy-r4.png`-style), fetched from the web's own
 *    static address (`getWebBaseUrl()`) -- no Hub call, no token, synchronous once matched.
 *    `BUILT_IN_BACKGROUNDS` below is the ordered name+file list `foot-print-web`'s own
 *    `JournalCustomizationSidebar.jsx` (`JOURNALS`, read on `origin/release/1.0`) draws from --
 *    the only place that catalogue exists; there is no backend source for it, so a background
 *    added to the web after this was written is simply unresolved here (the "can't resolve"
 *    path below, never a crash) until this list is updated.
 *  - Anything else is an uploaded or a made-journal background, looked up through the same two
 *    list routes the web reads for them (`JournalBackgroundsApi`) with the phone's own bearer
 *    token. Both are `[Authorize(AuthenticationSchemes = HubUserAuth.Scheme)]` on the Hub -- the
 *    same scheme `GET /settings/appearance` uses, which this app already calls successfully
 *    (`LookService`, T007) -- so the token reaching these too is confirmed, not assumed.
 *
 * On any failure to show the picture -- an id that matches neither source, a failed list call,
 * offline, or the image itself failing to download -- this draws nothing (the screen's own
 * plain background shows through) but keeps the label, since the label reads only the saved
 * ids, never whether the picture loaded (FR-008). The closed journal and the phone's own
 * White/Dark theme machinery (`useLook`/`LookProvider`) are not touched by this file at all --
 * this component only reads the palette the same way every other screen does, for its own pill.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { listUploadedBackgrounds, listKeptJournalDesigns } from '../../api/JournalBackgroundsApi';
import { getWebBaseUrl } from '../../config/web.config';
import { makeStyles } from '../../theme/makeStyles';

/** `journalType` -> what a person reading the label calls it. Unknown types are capitalised. */
const TYPE_DISPLAY_NAMES = { classic: 'Classic', events: 'Events' };

/**
 * The built-in backgrounds, in the exact order `foot-print-web`'s `JournalCustomizationSidebar.jsx`
 * (`JOURNALS`, `origin/release/1.0`) lists them -- position, not id, is what names a background
 * there (`journalsFor`: `id: `${type}-${i + 1}``), and "classic" and "events" share this same
 * ordered list under their own id prefix. Only `name` and `src` are needed here; covers, cover
 * colours and the rest of that file's metadata belong to the web's own picker, not this label.
 */
const BUILT_IN_BACKGROUNDS = [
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
];

// `modern` and `home` are matched too, although neither journal type exists any more (the web
// dropped both layouts entirely) -- a real account can still hold a `modern-<n>`/`home-<n>`
// backgroundId from before that drop, and recognising the shape here is what stops such an id
// being mistaken for an upload and sent through two pointless, always-failing authenticated Hub
// calls before falling back. The phone has no catalogue entries behind either prefix (the web
// never offered a separate background list for them that survived), so one always resolves to
// "cannot resolve" (`resolveBuiltIn` returns `null`) -- immediately, with no network at all,
// which is the whole saving. Mirrors `resolveBackground`'s own `looksBuiltIn` test,
// `foot-print-web/src/context/JournalContext.jsx`, `origin/release/1.0`.
const BUILT_IN_ID_PATTERN = /^(classic|events|modern|home)-(\d+)$/;

/** Prefixes `BUILT_IN_BACKGROUNDS` actually has catalogue data for. */
const CATALOGUED_PREFIXES = new Set(['classic', 'events']);

/**
 * Positions dropped from the end of the built-in list in the owner's Keep/Drop review
 * (2026-11-08), each mapped to the position of the background that was kept in its place --
 * copied from `foot-print-web`'s own `RETIRED_BACKGROUNDS` (`JournalCustomizationSidebar.jsx`,
 * `origin/release/1.0`: `{ 21: 6, 22: 19 }`, applied in `resolveBackground`/
 * `JournalContext.jsx`). A real account's saved `backgroundId` can still be `classic-21` or
 * `classic-22` -- without this alias those read as "the phone cannot resolve it" even though the
 * web shows a real picture for them today.
 */
const RETIRED_BACKGROUND_POSITIONS = { 21: 6, 22: 19 };

function displayTypeName(journalType) {
  if (!journalType) return null;
  return TYPE_DISPLAY_NAMES[journalType] || (journalType.charAt(0).toUpperCase() + journalType.slice(1));
}

/**
 * `undefined` when `backgroundId` is not shaped like a built-in id at all (so the caller knows
 * to try the uploaded/made-journal lists instead); otherwise the matching catalogue entry, or
 * `null` when the shape matches but the position is outside today's catalogue (an id the phone
 * cannot resolve -- still a "built-in shape", just an unknown one, per FR-008).
 */
function resolveBuiltIn(backgroundId) {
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

/**
 * The saved id resolved through the uploaded and made-journal lists (research R5). Either list
 * failing (offline, a 401, a 500) does not stop the other from being tried; both failing hands
 * back `null` -- the caller's job to fall back on, never this function's to throw past.
 * @returns {Promise<{url: string|null, name: string}|null>}
 */
async function resolveCustomBackground(backgroundId) {
  const [uploadedResult, madeResult] = await Promise.allSettled([
    listUploadedBackgrounds(),
    listKeptJournalDesigns(),
  ]);

  const uploaded = uploadedResult.status === 'fulfilled' ? uploadedResult.value : [];
  const made = madeResult.status === 'fulfilled' ? madeResult.value : [];

  const fromUploaded = (uploaded || []).find((b) => b.id === backgroundId);
  if (fromUploaded) return { url: fromUploaded.url || null, name: fromUploaded.name };

  const fromMade = (made || []).find((m) => m.id === backgroundId);
  if (fromMade) {
    // A made journal still being made, or made before pictures existed, carries no
    // `backgroundUrl` yet -- the name is still known and still shown (FR-008).
    const ready = fromMade.backgroundStatus === 'ready' && fromMade.backgroundUrl;
    return { url: ready ? fromMade.backgroundUrl : null, name: fromMade.name };
  }

  return null;
}

export function JournalBackground({ journalType, backgroundId, children }) {
  const styles = useStyles();
  const [resolved, setResolved] = useState(null);
  const [imageFailed, setImageFailed] = useState(false);
  const requestIdRef = useRef(0);

  const builtIn = useMemo(() => resolveBuiltIn(backgroundId), [backgroundId]);
  const isBuiltInShape = builtIn !== undefined;

  useEffect(() => {
    setImageFailed(false);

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

  const typeName = displayTypeName(journalType);
  const backgroundName = isBuiltInShape
    ? (builtIn ? builtIn.name : backgroundId)
    : (resolved?.name || backgroundId);

  const imageUri = isBuiltInShape
    ? (builtIn ? `${getWebBaseUrl()}${builtIn.src}` : null)
    : (resolved?.url || null);

  const showImage = !!imageUri && !imageFailed;
  const showLabel = !!typeName && !!backgroundId;

  return (
    <View style={styles.container}>
      {showImage && (
        <Image
          testID="journal-background-image"
          source={{ uri: imageUri }}
          style={[StyleSheet.absoluteFill, styles.image]}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      )}
      {showLabel && (
        // I1 (fix round 1): purely informational, drawn over the top of the first card below it
        // -- `pointerEvents="none"` so it never intercepts a tap meant for that card (its own
        // Edit/pencil button sits in the same corner), letting the touch fall through to
        // whatever is actually underneath.
        <View style={styles.labelPill} testID="journal-background-label" pointerEvents="none">
          <Text style={styles.labelText} numberOfLines={1}>
            {`${typeName} · ${backgroundName}`}
          </Text>
        </View>
      )}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    position: 'relative',
  },
  image: {
    zIndex: 0,
  },
  labelPill: {
    position: 'absolute',
    top: 8,
    right: 12,
    zIndex: 2,
    backgroundColor: p.surface,
    borderColor: p.line,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '70%',
  },
  labelText: {
    fontSize: 12,
    color: p.textSecondary,
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
}));

export default JournalBackground;
