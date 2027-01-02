/**
 * 111 T006 (FR-010, FR-025, research R6): the Family Branch tree's connector colour, computed when
 * drawn and never stored: the look's accent blended over its page, 70% in Light and 65% in Dark
 * (Light #a9846b, Dark #8f7359 from the 103 palette). Pure; no React; no colour literal of its own.
 */
import { screenStyleColours } from './screenStyleColours';

/** How much of the accent the connector takes, per look (anything but 'dark' reads Light). */
export const CONNECTOR_SHARE = Object.freeze({ white: 0.7, dark: 0.65 });

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `share` (0..1) of `colour` laid over `base`, in sRGB, each channel rounded once: '#rrggbb'. */
export function blendOver(base, colour, share) {
  const b = toRgb(base);
  const c = toRgb(colour);
  return `#${b.map((v, i) => Math.round(v + (c[i] - v) * share).toString(16).padStart(2, '0')).join('')}`;
}

/** The connector for a look: the accent over the page. */
export function branchConnector(look) {
  const dark = look === 'dark';
  const colours = screenStyleColours(look);
  return blendOver(colours.page, colours.panel.accent, dark ? CONNECTOR_SHARE.dark : CONNECTOR_SHARE.white);
}

export default branchConnector;
