/**
 * 059 Phone colours: styles built from the current look's palette.
 *
 *   const useStyles = makeStyles((p) => ({
 *     page: { flex: 1, backgroundColor: p.surface },
 *   }));
 *
 *   function Screen() {
 *     const styles = useStyles();
 *     ...
 *   }
 *
 * Call `makeStyles` once at module level. `useStyles()` returns `StyleSheet.create(fn(palette))`
 * for the palette in force, built once per palette object and reused (a WeakMap keyed by the
 * palette), so a re-render never builds new styles and switching back to a look returns the same
 * object as before. Keyed by palette, not look name, because `PaletteOverride` can give one
 * subtree a different palette under the same look.
 *
 * Convention (checked by `__tests__/whiteUnchanged.test.js`): name the palette argument `p`, and
 * read roles by name (`p.surface`), never computed (`p[name]`).
 */
import { StyleSheet } from 'react-native';
import { useLook } from './LookProvider';

export function makeStyles(build) {
  const cache = new WeakMap();
  return function useStyles() {
    const { palette } = useLook();
    let styles = cache.get(palette);
    if (!styles) {
      styles = StyleSheet.create(build(palette));
      cache.set(palette, styles);
    }
    return styles;
  };
}

export default makeStyles;
