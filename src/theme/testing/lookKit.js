/**
 * 059: helpers for the move tasks' render tests (T012-T020). Not a test file (it is outside
 * `__tests__`), so jest does not run it.
 *
 *   const tree = await renderLook(<Screen />, 'dark');
 *   const found = scan(tree);                // every text, icon, input and background drawn
 *   expect(unreadable(found)).toEqual([]);   // contrast below 3:1 against what is behind it
 *   expect(whiteLeft(found)).toEqual([]);    // a White-only surface still on screen on Dark
 *
 * `Ionicons` must be mocked as `jest.mock('@expo/vector-icons', () => ({ Ionicons: lookKit.IconStub }))`
 * (a host element named `Icon`, carrying its `color`) so icon colours can be read.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { LookProvider } from '../LookProvider';
import { palettes } from '../palettes';
import { relativeLuminance } from '../journalLook';

/** The Ionicons stand-in: a host `Icon` carrying its props, so `scan` can read `color`. */
export const IconStub = (props) => React.createElement('Icon', props);

const rendered = [];
const whitePlaceholderDrawn = [];
if (typeof afterEach === 'function') {
  afterEach(() => {
    const bad = whitePlaceholderDrawn.splice(0);
    if (bad.length) throw new Error(`on White these inputs pass the placeholderSystem colour instead of leaving it to the platform: ${bad.join(', ')}`);
  });
}

/** Unmount every tree `renderLook` made: call in `afterEach` so no timer or effect outlives its test. */
export async function unmountAll() {
  const trees = rendered.splice(0);
  await act(async () => { trees.forEach((tr) => { try { tr.unmount(); } catch (e) { /* already gone */ } }); });
}

export async function renderLook(element, look) {
  let tree;
  await act(async () => {
    tree = renderer.create(React.createElement(LookProvider, { initialLook: look }, element));
  });
  rendered.push(tree);
  return tree;
}

const NAMED = { white: '#ffffff', black: '#000000', gray: '#808080', grey: '#808080', red: '#ff0000', transparent: 'transparent' };

/** '#rgb' | '#rrggbb' | '#rrggbbaa' | 'rgb(a)(...)' | a name -> [r, g, b, a], or null. */
export function parseColour(value) {
  if (typeof value !== 'string') return null;
  let c = value.trim().toLowerCase();
  if (NAMED[c]) c = NAMED[c];
  if (c === 'transparent') return [0, 0, 0, 0];
  let m = /^#([0-9a-f]{3,8})$/.exec(c);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((x) => x + x).join('');
    if (h.length === 6) h += 'ff';
    if (h.length !== 8) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), n(6) / 255];
  }
  m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (m) {
    const p = m[1].split(',').map((x) => parseFloat(x));
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return null;
}

const over = (fg, bg) => {
  const a = fg[3];
  return [0, 1, 2].map((i) => Math.round(fg[i] * a + bg[i] * (1 - a))).concat([1]);
};
// 073 T008: the WCAG curve itself now lives in `theme/journalLook.js`, which the app ships (the
// Dark lightening needs it at draw time). This kept its own copy until then; one formula, one
// place. The alpha compositing above stays here -- `journalLook` deliberately takes no alpha.
const lum = ([r, g, b]) => relativeLuminance({ r, g, b });
export function contrast(fg, bg) {
  const a = lum(over(fg, bg));
  const b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** What is behind the page when a screen draws no background of its own. */
const pageFor = (look) => parseColour(palettes[look].background);

/**
 * Every text, icon, text input and background in the tree, with the colour it is drawn in and
 * the background behind it. A Text with no colour anywhere above it is black (the platform
 * default), which is how an unmoved colour shows up on Dark.
 */
export function scan(tree, look = 'dark') {
  const out = { texts: [], icons: [], inputs: [], backgrounds: [], fills: [] };
  const walk = (node, bg, textColour) => {
    if (node == null || typeof node === 'string') return;
    if (Array.isArray(node)) { node.forEach((n) => walk(n, bg, textColour)); return; }
    const style = StyleSheet.flatten(node.props && node.props.style) || {};
    let here = bg;
    if (style.backgroundColor !== undefined) {
      const c = parseColour(style.backgroundColor);
      if (c) here = c[3] === 0 ? bg : over(c, bg);
      out.backgrounds.push(style.backgroundColor);
      if (c && c[3] >= 0.99) out.fills.push({ colour: style.backgroundColor, rgb: c, parent: bg });
    }
    let colourHere = textColour;
    if (node.type === 'Text') {
      if (style.color !== undefined) colourHere = style.color;
      const own = (node.children || []).filter((c) => typeof c === 'string' && c.trim() !== '');
      // Glyph-only text (an emoji logo) draws in its own colours, whatever its `color` says.
      if (own.length && /[\p{L}\p{N}]/u.test(own.join(''))) {
        const fg = parseColour(colourHere === undefined ? '#000000' : colourHere);
        out.texts.push({ text: own.join(''), colour: colourHere === undefined ? null : colourHere, fg, bg: here });
      }
    } else if (node.type === 'TextInput') {
      const fg = parseColour(style.color === undefined ? '#000000' : style.color);
      out.inputs.push({ id: node.props.testID || node.props.placeholder || 'input', colour: style.color ?? null, fg, bg: here,
        placeholder: node.props.placeholderTextColor ?? null, hint: typeof node.props.placeholder === 'string' && node.props.placeholder !== '' });
      // 059 T022 fix: on White a field leaves its placeholder colour to the platform (undefined); drawing the role would
      // lighten the Android hint. Recorded here and failed in the afterEach below, so every White render in every move test checks it.
      if (look === 'white' && node.props.placeholderTextColor !== undefined
        && norm(node.props.placeholderTextColor) === norm(palettes.white.placeholderSystem)) {
        whitePlaceholderDrawn.push(node.props.testID || node.props.placeholder || 'input');
      }
    } else if (node.type === 'Icon' || node.type === 'ActivityIndicator') {
      const fg = parseColour(node.props.color === undefined ? '#000000' : node.props.color);
      out.icons.push({ id: node.props.name || node.type, colour: node.props.color ?? null, fg, bg: here });
    }
    (node.children || []).forEach((c) => walk(c, here, colourHere));
  };
  walk(tree.toJSON(), pageFor(look), undefined);
  return out;
}

/** Anything drawn with less than `min`:1 against what is behind it. */
export function unreadable(found, min = 3) {
  const bad = [];
  const check = (kind, items, label) => items.forEach((i) => {
    if (!i.fg) return;
    const ratio = contrast(i.fg, i.bg);
    if (ratio < min) bad.push(`${kind} ${JSON.stringify(label(i))}: ${i.colour ?? 'default black'} on ${i.bg.slice(0, 3).join(',')} = ${ratio.toFixed(2)}`);
  });
  check('text', found.texts, (i) => i.text.slice(0, 30));
  check('icon', found.icons, (i) => i.id);
  check('input', found.inputs, (i) => i.id);
  return bad;
}

/**
 * 059 T022: placeholders that cannot be read. A TextInput with a placeholder and no
 * `placeholderTextColor` draws the system's light-mode placeholder grey (translucent dark grey,
 * rgba(60,60,67,0.3) on iOS), which vanishes on a dark panel; one with a colour must reach `min`:1.
 */
export const SYSTEM_PLACEHOLDER = 'rgba(60,60,67,0.3)';
export function faintPlaceholders(found, min = 3) {
  return found.inputs
    .filter((i) => i.hint)
    .map((i) => ({ i, ratio: contrast(parseColour(i.placeholder ?? SYSTEM_PLACEHOLDER), i.bg) }))
    .filter(({ ratio }) => ratio < min)
    .map(({ i, ratio }) => `placeholder ${JSON.stringify(i.id)}: ${i.placeholder ?? 'system grey'} on ${i.bg.slice(0, 3).join(',')} = ${ratio.toFixed(2)}`);
}

/**
 * Backgrounds still on a White-only surface colour, or plain/near-white (opaque, luminance over
 * 0.8), on Dark: a white box left behind. A deliberate media surface (a camera control, say) is
 * listed in `allowed`, lower case, as spelled in the style.
 */
export function whiteLeft(found, allowed = []) {
  const white = new Set();
  for (const [role, value] of Object.entries(palettes.white)) {
    if (palettes.dark[role] !== value) white.add(String(value).toLowerCase());
  }
  // A non-white White value that some Dark role also uses (an accent kept on both) is not a leftover.
  Object.values(palettes.dark).forEach((v) => white.delete(String(v).toLowerCase()));
  const nearWhite = (b) => {
    const c = parseColour(b);
    return !!c && c[3] >= 0.99 && lum(c) > 0.8;
  };
  return found.backgrounds.filter((b) => {
    const k = String(b).toLowerCase();
    return (white.has(k) || nearWhite(b)) && !allowed.includes(k);
  });
}

/** The colour, spelled the way the palette spells it, for comparing with today's values. */
export const norm = (c) => (c == null ? c : String(c).toLowerCase().replace(/\s+/g, ''));

/**
 * A fill drawn on a different-coloured parent that the eye cannot tell apart from it: under
 * `min`:1 (default 1.15) but not the identical colour (an identical one is inert, not a slip).
 * A deliberate media surface (black) is listed in `allowed`. Catches an input pill, a selected state or a photo placeholder that vanishes into its panel on Dark.
 */
export function faintFills(found, min = 1.15, allowed = []) {
  return found.fills
    .filter((f) => {
      const same = f.rgb.slice(0, 3).every((v, i) => v === f.parent[i]);
      return !same && contrast(f.rgb, f.parent) < min && !allowed.includes(String(f.colour).toLowerCase());
    })
    .map((f) => `${f.colour} on ${f.parent.slice(0, 3).join(',')} = ${contrast(f.rgb, f.parent).toFixed(2)}`);
}
