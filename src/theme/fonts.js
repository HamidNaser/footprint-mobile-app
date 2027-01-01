/**
 * 073 T011: Caveat and Playfair Display, loaded with `expo-font` at app start (FR-011; US4).
 *
 * `journalLook.js`'s `JOURNAL_FONT_FAMILIES` already hard-codes the family names it will ask
 * React Native to draw once Handwriting or Elegant is chosen -- `'Caveat'` and
 * `'PlayfairDisplay'`. That map is written independently of this file and never imports it: it
 * assumes the names it names will have been registered with `expo-font` by the time anything
 * asks React Native to draw them. This file is that registration, and the one thing it must get
 * right is registering the files under THOSE EXACT keys -- `Font.loadAsync`'s object key becomes
 * the family name RN resolves through `fontFamily`, and it has nothing to do with the name the
 * font file or its npm package happens to export. Get the key wrong (say,
 * `Caveat_400Regular`, which is what `@expo-google-fonts/caveat` calls its own export) and
 * `journalLook.js`'s lookup silently finds nothing and falls back to the system default --
 * with no error anywhere, because asking RN for a `fontFamily` it does not have is not a
 * failure RN reports.
 *
 * Default, Serif and Monospace need no files at all -- they are already system fonts
 * (`JOURNAL_FONT_FAMILIES.default/.serif/.monospace`) -- so this module only ever loads the
 * other three (Caveat, Playfair Display, Source Serif 4).
 *
 * Font files: `@expo-google-fonts/caveat`, `@expo-google-fonts/playfair-display` and `@expo-google-fonts/source-serif-4` (all
 * OFL-licensed, from Google Fonts, via Expo's own maintained packages) rather than hand-downloaded
 * `.ttf`s, because the files ship inside the npm package -- reviewable, versioned, and not a
 * binary blob this change would otherwise be introducing from a URL. Only the Regular weight of
 * each is loaded: `journalLook.js`'s `getJournalTextStyle` draws entry text in a single weight
 * per font, so the four bold/italic variants each package also exports are not needed yet.
 *
 * Usage, at app start (see `App.js`):
 *
 *   import { loadJournalFonts } from './src/theme/fonts';
 *   loadJournalFonts(); // fire-and-forget: never awaited before the first render
 *
 * Usage, wherever an entry is drawn:
 *
 *   import { fontFamilyFor, isFontAvailable, useFontsReady } from '../theme/fonts';
 *   const fontsReady = useFontsReady();   // re-renders when a font finishes loading
 *   const style = useMemo(
 *     () => getJournalTextStyle(look, theme, palette, { fontAvailable: isFontAvailable }),
 *     [look, theme, palette, fontsReady],
 *   );
 *   // or, directly, during render:
 *   const family = fontFamilyFor(look.font);
 *
 * ⚠ `useFontsReady` is not optional for anything that caches the answer (a `useMemo`, a style
 * built once). The loadable fonts (Caveat, Playfair Display, Source Serif 4) arrive *after* the first render by design, and a component
 * that never hears about it draws Default for the rest of the session -- see I2 below.
 */
import { useEffect, useState } from 'react';
import * as Font from 'expo-font';
import { Caveat_400Regular } from '@expo-google-fonts/caveat';
import { PlayfairDisplay_400Regular } from '@expo-google-fonts/playfair-display';
import { SourceSerif4_400Regular } from '@expo-google-fonts/source-serif-4/400Regular';
import { JOURNAL_FONT_FAMILIES, DEFAULT_FONT } from './journalLook';

/**
 * The fonts that need files (Handwriting, Elegant, Book serif), each keyed by the exact `JOURNAL_FONT_FAMILIES` id and naming
 * the exact family `Font.loadAsync` registers it under -- which is also the exact string
 * `JOURNAL_FONT_FAMILIES` carries for that id. Keeping that string in one place (rather than
 * writing `'Caveat'`/`'PlayfairDisplay'` out a second time here) is what makes the two files
 * impossible to drift apart silently: a rename in `journalLook.js` changes what this module
 * loads under, too, rather than leaving a stale key that quietly stops matching.
 */
const LOADABLE_FONT_FILES = Object.freeze({
  handwriting: Object.freeze({ [JOURNAL_FONT_FAMILIES.handwriting]: Caveat_400Regular }),
  elegant: Object.freeze({ [JOURNAL_FONT_FAMILIES.elegant]: PlayfairDisplay_400Regular }),
  bookserif: Object.freeze({ [JOURNAL_FONT_FAMILIES.bookserif]: SourceSerif4_400Regular }),
});

/**
 * Whether each loadable font has *finished loading successfully*. Starts `false` for all three --
 * "not yet" and "failed" look the same to a caller, and both mean "draw Default for now" (FR-011).
 * Only this module ever writes to it, and only `markLoaded` does (from `loadJournalFonts`), so a
 * screen cannot put it in an inconsistent state by calling the lookups.
 */
const loaded = { handwriting: false, elegant: false, bookserif: false };

/**
 * Who to tell when `loaded` changes, and a number that changes with it (final review, I2).
 *
 * Without this, the fallback in `isFontAvailable`/`fontFamilyFor` was one-way: a card or a picker
 * that drew while Caveat was still loading asked once, was told "not yet", drew the Default
 * family, and had no reason to ever ask again -- so Handwriting and Elegant could stay Default
 * for the rest of the session. FR-011's fallback means "until it loads", not "instead of
 * loading". It is masked most of the time, because the Hub round trip that brings the account's
 * look is slower than reading a font file off the device and the look's own re-render picks the
 * font up; offline, where the look resolves from AsyncStorage in milliseconds, it is not masked.
 *
 * `version` rather than a boolean, so a listener can be a plain React state setter and still
 * cause a re-render when the *second* font lands after the first (`useFontsReady` below).
 */
const listeners = new Set();
let version = 0;

/**
 * Record that `fontId` is now drawable, and tell everyone -- once, and only when it is news.
 * A font that failed, or one that was already loaded, changes nothing anybody draws, so it
 * announces nothing. One listener throwing never stops another, and never escapes
 * `loadJournalFonts` (which must stay unable to reject).
 */
function markLoaded(fontId) {
  if (loaded[fontId]) return;
  loaded[fontId] = true;
  version += 1;
  listeners.forEach((callback) => {
    try {
      callback(version);
    } catch (error) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        // eslint-disable-next-line no-console
        console.warn('[fonts] a font listener threw:', error);
      }
    }
  });
}

/**
 * Subscribe to a font finishing loading. The callback is given the new `fontsVersion()`.
 * Returns an unsubscribe function. For a React component, use `useFontsReady` below instead.
 * @param {(version: number) => void} callback
 * @returns {() => void}
 */
export function addFontsLoadedListener(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

/**
 * A number that changes every time a font becomes drawable, and never otherwise. Of no meaning
 * in itself -- it exists to be compared with its previous value.
 * @returns {number}
 */
export function fontsVersion() {
  return version;
}

/**
 * Re-render this component whenever a journal font finishes loading (final review, I2).
 *
 * Returns `fontsVersion()`. The value is not meant to be read: it is there to be put in a
 * `useMemo`/`useCallback` dependency list beside the look and the theme, so a style computed
 * from `isFontAvailable`/`fontFamilyFor` is recomputed when the answer to those changes.
 * `JournalEntryCard` and `JournalLookScreen` (its preview and its Font picker) use it.
 *
 * The `setToken` inside the effect is not redundant: a font can finish between this component's
 * render and its effect running, and without it that component would miss the only notification
 * it was ever going to get.
 * @returns {number}
 */
export function useFontsReady() {
  const [token, setToken] = useState(fontsVersion);

  useEffect(() => {
    setToken(fontsVersion());
    return addFontsLoadedListener(setToken);
  }, []);

  return token;
}

/**
 * Loads Caveat, Playfair Display and Source Serif 4 (Book serif) with `expo-font`. Call once, at app start, without awaiting
 * it before the first render (US4 acceptance scenario 3: a font not yet loaded draws Default,
 * it does not delay anything). Safe to call more than once -- `expo-font` treats loading an
 * already-loaded family as a no-op -- though the app is expected to call it exactly once.
 *
 * Each font loads independently: one failing (a bad network fetch of the asset, a platform that
 * rejects the file) never stops the other from loading, and this function itself never throws or
 * rejects -- a failure only ever shows up later, as `isFontAvailable`/`fontFamilyFor` continuing
 * to say "not available" for that one font.
 *
 * @returns {Promise<void>}
 */
export async function loadJournalFonts() {
  await Promise.all(
    Object.entries(LOADABLE_FONT_FILES).map(([fontId, files]) =>
      Font.loadAsync(files)
        .then(() => {
          // Through `markLoaded`, not a bare assignment: anything already drawn in the Default
          // family because this font was not ready has to be told it is ready now (I2).
          markLoaded(fontId);
        })
        .catch((error) => {
          // Nothing to record: `loaded[fontId]` is already `false` on the only call that matters
          // (the one at app start), and the assignment that used to sit here could *un-load* a
          // font a second, failing call found already registered -- silently, with no
          // notification, so every screen drawing it would drop to Default at its next render
          // for no reason. The state only ever moves forward now, which is also what
          // `fontsVersion`'s "changes only when a font becomes drawable" relies on.
          if (typeof __DEV__ !== 'undefined' && __DEV__) {
            // eslint-disable-next-line no-console
            console.warn(`[fonts] ${fontId} could not be loaded; drawing the Default font instead.`, error);
          }
        })),
  );
}

/**
 * Whether `fontId` can be drawn right now. `default`/`serif`/`monospace` are always `true` --
 * they are system fonts, nothing to load. `handwriting`/`elegant`/`bookserif` are `true` only once
 * `loadJournalFonts` has resolved that one successfully. Anything else -- an id the phone does
 * not offer, or a non-string -- is `false`, never a thrown error.
 *
 * Shaped to be passed directly as `getJournalTextStyle`'s `options.fontAvailable`
 * (`journalLook.js`).
 *
 * @param {unknown} fontId
 * @returns {boolean}
 */
export function isFontAvailable(fontId) {
  if (!Object.prototype.hasOwnProperty.call(JOURNAL_FONT_FAMILIES, fontId)) return false;
  if (!Object.prototype.hasOwnProperty.call(loaded, fontId)) return true; // default/serif/monospace
  return loaded[fontId] === true;
}

/**
 * The family to draw `fontId` in, right now -- never throws, and never anything but one of the
 * families `JOURNAL_FONT_FAMILIES` names (including `undefined` for Default, which is on
 * purpose: no `fontFamily` override). An id the phone does not offer, a non-string, or
 * Handwriting/Elegant before they have finished loading (or after they failed to) all resolve to
 * the Default family -- the same fallback `journalLook.js`'s own `resolveFont` applies, kept
 * here too so a caller using `fontFamilyFor` directly (a font picker's own preview, say) sees the
 * same answer without routing through `getJournalTextStyle`.
 *
 * This never changes what font id is saved for the account -- it is a pure read of the current
 * load state, nothing here writes to a setting or a store.
 *
 * @param {unknown} fontId
 * @returns {string|undefined}
 */
export function fontFamilyFor(fontId) {
  if (isFontAvailable(fontId)) return JOURNAL_FONT_FAMILIES[fontId];
  return JOURNAL_FONT_FAMILIES[DEFAULT_FONT];
}

export default fontFamilyFor;
