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

// viewport-fit=cover lets the page use the whole screen of a notched phone; the safe-area
// insets (env(safe-area-inset-*)) then become real, and the app pads its screens by them, the same
// as the installed app. Whatever else the page's viewport says (width, scale) is kept as it is.
function applyViewportFit(doc) {
  let meta = doc.head.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = doc.createElement('meta');
    meta.setAttribute('name', 'viewport');
    meta.setAttribute('content', 'width=device-width, initial-scale=1');
    doc.head.appendChild(meta);
  }
  const parts = (meta.getAttribute('content') || '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !/^viewport-fit\s*=/.test(part));
  parts.push('viewport-fit=cover');
  meta.setAttribute('content', parts.join(', '));
}

export function applyWebRootStyles(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || !doc.head) return;
  applyViewportFit(doc);
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}
