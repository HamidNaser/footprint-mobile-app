// Feature 076: the phone browser build needs a full-height page so the app's fixed bottom tab
// bar sits at the bottom of the phone screen and the page itself never scrolls or bounces.
// Web only: Metro picks this file for the web platform by its own platform resolution, and
// the native app gets the no-op in webRootStyles.js. metro.config.js is deliberately untouched.
const STYLE_ID = 'aqrava-web-root-styles';

const CSS = [
  'html, body, #root { height: 100%; }',
  '@supports (height: 100dvh) { html, body, #root { height: 100dvh; } }',
  'body { margin: 0; overflow: hidden; overscroll-behavior: none; }',
  '#root { display: flex; flex-direction: column; }',
].join('\n');

export function applyWebRootStyles(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.head) return;
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}
