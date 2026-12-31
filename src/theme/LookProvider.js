/**
 * 059 Phone colours: which look the phone shows, White or Dark (FR-005, FR-006, FR-007).
 *
 *   const { look, palette, setLook } = useLook();
 *
 * - `look` is 'white' or 'dark'; `palette` is `palettes[look]` (same role names in both).
 * - `setLook(next)` repaints at once and saves the choice on this phone through SettingsService
 *   (AsyncStorage key `@footprint/theme`). It is never sent to the server (FR-010, FR-012).
 * - White is the default: nothing stored, the old stored `system`/`light`, an unknown value, or
 *   storage that cannot be read all read as White.
 * - `App.js` reads the look before the first render (`readLook()`, with the splash held) and
 *   passes it as `initialLook`, so a stored Dark never shows a White frame (SC-004). Without
 *   `initialLook` the provider starts White and reads storage itself.
 * - The provider also follows SettingsService's `theme` change listener, so a change saved from
 *   anywhere repaints every open screen.
 * - `useLook()` outside a provider is White, so a component rendered on its own in a test keeps
 *   today's colours.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import SettingsService from '../services/SettingsService';
import { palettes } from './palettes';

export const LOOKS = Object.freeze(['white', 'dark']);
export const DEFAULT_LOOK = 'white';

/** Any stored or passed value -> 'white' | 'dark'. Only 'dark' is Dark; everything else is White. */
export function normaliseLook(value) {
  return value === 'dark' ? 'dark' : DEFAULT_LOOK;
}

/** Reads the saved look. Never throws: an unreadable store reads White. */
export async function readLook() {
  try {
    return normaliseLook(await SettingsService.getTheme());
  } catch (error) {
    return DEFAULT_LOOK;
  }
}

function noop() {}

const WHITE_VALUE = Object.freeze({ look: DEFAULT_LOOK, palette: palettes[DEFAULT_LOOK], setLook: noop });

const LookContext = createContext(WHITE_VALUE);

export function LookProvider({ initialLook, children }) {
  const [look, setLookState] = useState(() => normaliseLook(initialLook));
  // Once the person (or SettingsService) has set a look, a slow first read must not undo it.
  const decided = useRef(initialLook !== undefined);

  useEffect(() => {
    let alive = true;
    if (!decided.current) {
      readLook().then((stored) => {
        if (alive && !decided.current) {
          decided.current = true;
          setLookState(stored);
        }
      });
    }
    const unsubscribe = SettingsService.addListener('theme', (value) => {
      decided.current = true;
      if (alive) setLookState(normaliseLook(value));
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const setLook = useCallback((next) => {
    const value = normaliseLook(next);
    decided.current = true;
    setLookState(value);
    Promise.resolve()
      .then(() => SettingsService.setTheme(value))
      .catch((error) => {
        console.error('[LookProvider] Could not save the look:', error);
      });
  }, []);

  const value = useMemo(() => ({ look, palette: palettes[look], setLook }), [look, setLook]);

  return <LookContext.Provider value={value}>{children}</LookContext.Provider>;
}

/**
 * 094: gives one subtree its own palette under the same look. Below it `useLook()` returns the
 * parent's `look` and `setLook` with `palette`. Context reaches `Modal` content and leaves
 * siblings unchanged. Pass a stable palette object (`makeStyles` caches per palette object).
 */
export function PaletteOverride({ palette, children }) {
  const parent = useContext(LookContext);
  const value = useMemo(
    () => ({ look: parent.look, palette, setLook: parent.setLook }),
    [parent.look, parent.setLook, palette],
  );
  return <LookContext.Provider value={value}>{children}</LookContext.Provider>;
}

export function useLook() {
  return useContext(LookContext);
}

export default LookProvider;
