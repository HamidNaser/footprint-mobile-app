// 059 T006: White must look exactly as today (FR-002, SC-002, US2 acceptance 2).
//
// For every file recorded in `whiteBaseline.json` (its colours on release/1.0, before any move),
// the colours it draws on White today must be exactly its baseline colours:
//
//   White values of the palette roles the file reads  ∪  colour literals it still keeps
//     ==  its baseline colour set            (all spelled through normaliseColour)
//
// A file not yet moved passes trivially (its literals are the baseline). A file moved onto the
// palette passes only if every role it reads is White-valued as a colour it used before, and every
// colour it used before is still drawn by a role or a kept literal. Because each role has one
// White value shared by every file, a role whose White value changed for one file's sake would
// fail every other file that reads it -- so a role added for one file never changes another's.
//
// How role reads are recognised (`roleReferences` in scripts/colourBaseline.js), by scope, not
// by spelling:
//   1. the first parameter of the function given to `makeStyles(...)`, whatever it is called
//      (by convention `p`): `makeStyles((p) => ({ page: { backgroundColor: p.surface } }))`;
//   2. any variable or parameter named `palette`: `const { palette } = useLook(); palette.text`,
//      or a helper `function navTheme(palette) { ... palette.navCard ... }`;
//   3. a renamed destructure `const { palette: c } = useLook(); c.text`;
//   4. `<anything>.palette.<role>`: `useLook().palette.text`, `look.palette.text`;
//   and on any of those, `x.role`, `x['role']`, and `const { role, other: alias } = x`.
// Reading a palette by a computed name (`p[name]`), a rest destructure, or a property that is not
// a role (a typo) is reported as a problem and fails the file: the guard must see every role.
// Passing a palette along whole (`<Child palette={palette} />`) is fine -- the receiver is checked.
//
// Limit: the check is per file, not per property. A move that uses a role whose White value is
// right for the file but wrong for the purpose (say a text role for a border that happens to share
// the colour) passes here. Role choice is checked by the Dark render tests and by review.
//
// `dynamic` in the baseline lists colours built at run time (`hsl(${hue}, ...)`, `${PRIMARY}15`).
// They are not literals and not in the per-file sets; the colours they are built FROM are, so a
// move such as `${p.warning}20` is covered by the role read.
//
// `implicit` in the baseline lists colours a file drew through a library default rather than a
// literal (React Navigation's DefaultTheme in AppNavigator); they count as part of its baseline.
const fs = require('fs');
const path = require('path');
const { normaliseColour, extractColours, roleReferences } = require('../../../scripts/colourBaseline');
const { palettes, roles } = require('../palettes');
const baseline = require('./whiteBaseline.json');

const ROOT = path.resolve(__dirname, '../../..');
const ROLE_NAMES = new Set(roles);

function refs(source) {
  return roleReferences(source, ROLE_NAMES);
}

describe('roleReferences: which palette roles a file reads', () => {
  it('reads roles through the makeStyles parameter, whatever its name', () => {
    const src = `
      import { makeStyles } from '../theme/makeStyles';
      const useStyles = makeStyles((p) => ({ page: { backgroundColor: p.surface, color: p['text'] } }));
      const other = makeStyles(function (colours) { return { a: { borderColor: colours.line } }; });
    `;
    expect(refs(src)).toEqual({ roles: ['line', 'surface', 'text'], problems: [] });
  });

  it('reads roles through `const { palette } = useLook()` and a renamed destructure', () => {
    const src = `
      function A() { const { palette } = useLook(); return <View style={{ color: palette.danger }} />; }
      function B() { const { palette: c } = useLook(); return <View style={{ color: c.primary }} />; }
      function C() { return <View style={{ color: useLook().palette.warning }} />; }
    `;
    expect(refs(src)).toEqual({ roles: ['danger', 'primary', 'warning'], problems: [] });
  });

  it('reads destructured roles, and a helper whose parameter is named palette', () => {
    const src = `
      function theme(palette) { const { card, line: border } = palette; return { card, border, bg: palette.background }; }
    `;
    expect(refs(src)).toEqual({ roles: ['background', 'card', 'line'], problems: [] });
  });

  it('ignores unrelated objects that happen to be called p', () => {
    const src = `
      const names = people.map((p) => p.text + p.surface);
      const useStyles = makeStyles((p) => ({ a: { color: p.textMuted } }));
    `;
    expect(refs(src).roles).toEqual(['textMuted']);
  });

  it('respects shadowing: an inner `p` is not the palette', () => {
    const src = `
      const useStyles = makeStyles((p) => ({ list: items.map((p) => p.surface), a: { color: p.text } }));
    `;
    expect(refs(src).roles).toEqual(['text']);
  });

  it('reports what it cannot see: computed names, typos and rest destructures', () => {
    const src = `
      const useStyles = makeStyles((p) => ({ a: { color: p[name] }, b: { color: p.textt } }));
      function A() { const { palette } = useLook(); const { text, ...rest } = palette; return text; }
    `;
    const { problems } = refs(src);
    expect(problems).toHaveLength(3);
    expect(problems.join('\n')).toMatch(/computed/);
    expect(problems.join('\n')).toMatch(/textt/);
    expect(problems.join('\n')).toMatch(/rest/);
  });

  it('allows passing a palette along whole', () => {
    const src = `function A() { const { palette } = useLook(); return <Child palette={palette} />; }`;
    expect(refs(src)).toEqual({ roles: [], problems: [] });
  });
});

describe('White is unchanged, file by file (FR-002)', () => {
  const files = Object.keys(baseline.files);
  const implicit = baseline.implicit || {};

  it('covers the files the baseline was taken from', () => {
    expect(files.length).toBeGreaterThanOrEqual(169);
    expect(files).toContain('src/navigation/AppNavigator.js');
  });

  it.each(files)('%s draws exactly its release/1.0 colours on White', (file) => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const { roles: used, problems } = refs(source);
    expect(problems).toEqual([]);

    const drawn = new Set(extractColours(source).colours);
    for (const role of used) drawn.add(normaliseColour(palettes.white[role]));

    const expected = new Set([...baseline.files[file], ...((implicit[file] && implicit[file].colours) || [])]);
    expect([...drawn].sort()).toEqual([...expected].sort());
  });

  it('every file with a run-time colour is still in the baseline and still exists', () => {
    for (const file of Object.keys(baseline.dynamic)) {
      expect(files).toContain(file);
      expect(fs.existsSync(path.join(ROOT, file))).toBe(true);
    }
  });
});
