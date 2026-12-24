// 076: WebBrowser.maybeCompleteAuthSession() is called once, at the root (App.js, web only).
// No file under src/ may call it, or on web it would run several times and the root call
// would mean nothing.
const fs = require('fs');
const path = require('path');

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : walk(p);
    return /\.(js|jsx|ts|tsx)$/.test(e.name) ? [p] : [];
  });

it('no source file under src/ calls maybeCompleteAuthSession', () => {
  const offenders = walk(path.join(__dirname, '..')).filter((f) =>
    /maybeCompleteAuthSession\s*\(/.test(fs.readFileSync(f, 'utf8')),
  );
  expect(offenders).toEqual([]);
});

it('App.js calls it, on web only', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', '..', 'App.js'), 'utf8');
  expect(app).toMatch(/Platform\.OS === 'web'\)\s*\{\s*WebBrowser\.maybeCompleteAuthSession\(\)/);
});
