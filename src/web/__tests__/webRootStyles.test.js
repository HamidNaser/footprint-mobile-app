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

  describe('the viewport meta', () => {
    const viewport = () => document.head.querySelector('meta[name="viewport"]');

    it('keeps what the page already says and adds viewport-fit=cover', () => {
      document.head.innerHTML =
        '<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />';
      applyWebRootStyles(document);
      const content = viewport().getAttribute('content');
      expect(content).toContain('width=device-width');
      expect(content).toContain('initial-scale=1');
      expect(content).toContain('shrink-to-fit=no');
      expect(content).toContain('viewport-fit=cover');
      expect(content).not.toMatch(/user-scalable|maximum-scale/);
    });

    it('adds a viewport meta when the page has none', () => {
      applyWebRootStyles(document);
      expect(document.head.querySelectorAll('meta[name="viewport"]')).toHaveLength(1);
      expect(viewport().getAttribute('content')).toBe('width=device-width, initial-scale=1, viewport-fit=cover');
    });

    it('does not repeat viewport-fit when it is already set, and is safe to call twice', () => {
      document.head.innerHTML = '<meta name="viewport" content="width=device-width, viewport-fit=cover" />';
      applyWebRootStyles(document);
      applyWebRootStyles(document);
      expect(viewport().getAttribute('content').match(/viewport-fit/g)).toHaveLength(1);
    });

    it('changes the viewport fit value if it was set to something else', () => {
      document.head.innerHTML = '<meta name="viewport" content="width=device-width, viewport-fit=auto" />';
      applyWebRootStyles(document);
      expect(viewport().getAttribute('content')).toBe('width=device-width, viewport-fit=cover');
    });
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

  it('leaves the viewport meta alone', () => {
    document.head.innerHTML = '<meta name="viewport" content="width=device-width" />';
    native.applyWebRootStyles(document);
    expect(document.head.querySelector('meta[name="viewport"]').getAttribute('content')).toBe('width=device-width');
  });
});
