/**
 * @jest-environment jsdom
 */
// Feature 076: full-height page for the phone browser build. The real module is the .web.js
// file, imported by its own path; the native file is a no-op.
const { applyWebRootStyles } = require('../webRootStyles.web');
const native = require('../webRootStyles');

describe('applyWebRootStyles (web)', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
  });

  it('adds one style element with the full-height rules', () => {
    applyWebRootStyles(document);
    const styles = document.head.querySelectorAll('style');
    expect(styles).toHaveLength(1);
    const css = styles[0].textContent;
    expect(css).toMatch(/html,\s*body,\s*#root\s*\{[^}]*height:\s*100%/);
    expect(css).toContain('100dvh');
    expect(css).toContain('overscroll-behavior: none');
    expect(css).toMatch(/body\s*\{[^}]*overflow:\s*hidden/);
  });

  it('is safe to call twice', () => {
    applyWebRootStyles(document);
    applyWebRootStyles(document);
    expect(document.head.querySelectorAll('style')).toHaveLength(1);
  });
});

describe('applyWebRootStyles (native)', () => {
  it('exports a function that does nothing', () => {
    expect(typeof native.applyWebRootStyles).toBe('function');
    expect(native.applyWebRootStyles()).toBeUndefined();
  });

  it('leaves document.head without the style element the web version adds', () => {
    document.head.innerHTML = '';
    native.applyWebRootStyles(document);
    expect(document.head.querySelectorAll('style')).toHaveLength(0);
  });
});
