/**
 * 084 T010: Dancing Script, the script face of the New screens' headers (FR-011).
 *
 * The file is the website's own `DancingScript-SemiBold.ttf` (the official static SemiBold,
 * weight 600), copied unchanged to `assets/fonts/` with its licence `OFL.txt`. It is registered
 * with `expo-font` as `DancingScript`. Because the file already is the heavy cut, text drawn in
 * it sets no weight of its own (research R7): React Native cannot choose a weight from a file.
 *
 *   loadScriptFont();                 // App.js, beside loadJournalFonts(); never awaited
 *   const family = useScriptFont();   // 'DancingScript', or undefined (the system font) until loaded
 */
import { useEffect, useState } from 'react';

export const SCRIPT_FONT_FAMILY = 'DancingScript';

let loaded = false;
const listeners = new Set();

function markLoaded() {
  if (loaded) return;
  loaded = true;
  listeners.forEach((callback) => {
    try {
      callback(true);
    } catch (error) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        // eslint-disable-next-line no-console
        console.warn('[scriptFont] a listener threw:', error);
      }
    }
  });
}

/** Loads the font. Never throws and never rejects: a failure leaves the system font in place. */
export async function loadScriptFont() {
  try {
    // Required here, not at the top, so importing this module (App.js does, at load) never touches
    // the native font module until a load is actually asked for; a failure to even require it is
    // caught below like any other.
    // eslint-disable-next-line global-require
    const Font = require('expo-font');
    await Font.loadAsync({
      // eslint-disable-next-line global-require
      [SCRIPT_FONT_FAMILY]: require('../../assets/fonts/DancingScript-SemiBold.ttf'),
    });
    markLoaded();
  } catch (error) {
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      // eslint-disable-next-line no-console
      console.warn('[scriptFont] Dancing Script could not be loaded; drawing the system font.', error);
    }
  }
}

/** The family to draw script text in right now, or undefined until the font has loaded. */
export function useScriptFont() {
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    setReady(loaded);
    listeners.add(setReady);
    return () => { listeners.delete(setReady); };
  }, []);
  return ready ? SCRIPT_FONT_FAMILY : undefined;
}

export default useScriptFont;
