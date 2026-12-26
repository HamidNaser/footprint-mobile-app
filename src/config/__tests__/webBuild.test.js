/**
 * Guard for the phone-browser build (feature 076).
 *
 * The web build must come from app.json alone. metro.config.js must stay exactly as it is:
 * adding web extensions to sourceExts made iOS builds 1-12 bundle the web implementation of
 * every module and show a blank white screen. See the comment in metro.config.js.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..', '..');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const metroSource = fs.readFileSync(path.join(root, 'metro.config.js'), 'utf8');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// Code only: drop block and line comments (the file explains the trap in a comment).
const metroCode = metroSource
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

describe('phone browser build configuration', () => {
  it('app.json exports the web build as a single page on the metro bundler', () => {
    expect(appJson.expo.web.output).toBe('single');
    expect(appJson.expo.web.bundler).toBe('metro');
  });

  it('package.json has a build:web script that exports the web platform', () => {
    expect(packageJson.scripts['build:web']).toBe('expo export --platform web');
  });

  it('metro.config.js does not touch sourceExts or add web extensions', () => {
    expect(metroCode).not.toMatch(/sourceExts\s*=/);
    expect(metroCode).not.toMatch(/\.push\(/);
    expect(metroCode).not.toMatch(/web\.js/);
  });
});
