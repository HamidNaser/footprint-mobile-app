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
 * for the look in force, built once per look and reused, so a re-render never builds new styles
 * and switching back to a look returns the same object as before.
 *
 * Convention (checked by `__tests__/whiteUnchanged.test.js`): name the palette argument `p`, and
 * read roles by name (`p.surface`), never computed (`p[name]`).
 */
import { StyleSheet } from 'react-native';
import { useLook } from './LookProvider';

export function makeStyles(build) {
  const cache = {};
  return function useStyles() {
    const { look, palette } = useLook();
    if (!cache[look]) cache[look] = StyleSheet.create(build(palette));
    return cache[look];
  };
}

export default makeStyles;
