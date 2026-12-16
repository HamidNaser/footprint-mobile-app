/**
 * 059 T023 guard: no screen or component writes a colour of its own.
 *
 * Every file under src/ (and App.js) outside src/theme/ is read with the baseline's own extractor
 * (`scripts/colourBaseline.js`, which parses the syntax tree, so comments and on-screen prose never
 * count). A hex, rgb/rgba or named colour literal, or an hsl/rgb colour built at run time, fails
 * the test unless it is on ALLOWED below, with the colours that are allowed and the reason.
 * Colours belong to the palettes in src/theme/palettes.js (FR-013), so a third look needs no screen
 * change. Test files, __tests__ and __mocks__ are not scanned.
 *
 * The look NAME 'white' is not a colour. A string 'white' is ignored (and nothing else) when it is
 * the value of a property named look/WHITE, is compared with or assigned to a name containing
 * "look", or is the argument of a call whose name contains "look". `backgroundColor: 'white'` still
 * fails. That is done by blanking those literals before the extractor runs, so no whole file is
 * allow-listed for it.
 *
 * To add an entry: it must be something a palette role cannot be (a photograph, the camera, a map,
 * a colour made per person). Anything else gets a role in palettes.js.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const { extractColours } = require('../../../scripts/colourBaseline');

const ROOT = path.resolve(__dirname, '../../..');

// file -> { colours: [normalised literals allowed], dynamic: [run-time colour starts allowed], why }
const ALLOWED = {
  'src/components/Avatar.js': {
    dynamic: ['hsl('],
    why: 'a per-person generated tint with its own dark initials: a self-contained pair, readable on both looks',
  },
  'src/components/timeline/YearCard.js': {
    dynamic: ['hsl('],
    why: 'the year circles take a generated hue per year, a made colour that is the same on both looks',
  },
  'src/components/journal/CalendarPickerModal.web.js': {
    colours: ['rgba(0,0,0,0.15)'],
    why: 'a black drop shadow in a CSS boxShadow string (web only): a shadow is darkness on either look',
  },
  'src/components/journal/JournalEntryCard.js': {
    colours: ['rgba(0,0,0,0.2)'],
    why: 'a black drop shadow in a CSS boxShadow string: a shadow is darkness on either look',
  },
  'src/components/journal/ReactionPicker.js': {
    colours: ['rgba(0,0,0,0.25)'],
    why: 'a black drop shadow in a CSS boxShadow string: a shadow is darkness on either look',
  },
  'src/screens/JournalScreen.old.js': {
    any: true,
    why: 'dead file: imported, required and routed by nothing (git grep for "JournalScreen.old" finds no user); never drawn',
  },
  'src/screens/ProfileScreen.old.js': {
    any: true,
    why: 'dead file: imported, required and routed by nothing (git grep for "ProfileScreen.old" finds no user); never drawn',
  },
};
// Photograph, camera and map frames need no entry: they read palette roles (onMedia, the camera backdrop, ...).

const PARSE_OPTIONS = {
  sourceType: 'module',
  plugins: ['jsx', 'classProperties', 'optionalChaining', 'nullishCoalescingOperator', 'dynamicImport'],
  errorRecovery: true,
};

const LOOKISH = /look/i;
const LABELISH = /^(title|label|name|text|description)$/i; // the word 'White' shown to a person is a label
const nameOf = (n) => {
  if (!n) return '';
  if (n.type === 'Identifier') return n.name;
  if (n.type === 'StringLiteral') return n.value;
  if (n.type === 'MemberExpression' || n.type === 'OptionalMemberExpression') return nameOf(n.property) + '.' + nameOf(n.object);
  if (n.type === 'CallExpression') return nameOf(n.callee);
  return '';
};

/** The source with every look-name 'white' blanked out (same length, so nothing else moves). */
function blankLookNames(source) {
  const ast = parse(source, PARSE_OPTIONS);
  const ranges = [];
  traverse(ast, {
    StringLiteral(p) {
      if (p.node.value.toLowerCase() !== 'white') return;
      const parent = p.parent;
      let ok = false;
      if (parent.type === 'ObjectProperty' && parent.value === p.node) {
        const key = nameOf(parent.key);
        ok = LOOKISH.test(key) || key === 'WHITE' || LABELISH.test(key);
      } else if (parent.type === 'BinaryExpression' || parent.type === 'AssignmentExpression') {
        const other = parent.left === p.node ? parent.right : parent.left;
        ok = LOOKISH.test(nameOf(other));
      } else if (parent.type === 'VariableDeclarator') {
        ok = LOOKISH.test(nameOf(parent.id));
      } else if (parent.type === 'CallExpression' || parent.type === 'OptionalCallExpression') {
        ok = LOOKISH.test(nameOf(parent.callee));
      } else if (parent.type === 'SwitchCase') {
        ok = true;
      }
      if (ok) ranges.push([p.node.start, p.node.end]);
    },
  });
  let out = source;
  for (const [s, e] of ranges.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + '""' + ' '.repeat(e - s - 2) + out.slice(e);
  return out;
}

function scannedFiles() {
  return execFileSync('git', ['ls-files', 'src', 'App.js'], { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter((f) => /\.(js|jsx)$/.test(f))
    .filter((f) => !f.startsWith('src/theme/'))
    .filter((f) => !/(^|\/)(__tests__|__mocks__)\//.test(f) && !/\.test\.jsx?$/.test(f));
}

/** Findings for one source: literal colours, and run-time hsl/rgb colours. */
function findStray(source) {
  const { colours, dynamic } = extractColours(blankLookNames(source));
  return { colours, dynamic: dynamic.filter((d) => /^\s*(?:hsla?|rgba?)\(/.test(d)) };
}

function unexpected(file, source) {
  const { colours, dynamic } = findStray(source);
  const allow = ALLOWED[file];
  if (allow && allow.any) return [];
  return [
    ...colours.filter((c) => !(allow && allow.colours && allow.colours.includes(c))).map((c) => `${file}: ${c}`),
    ...dynamic
      .filter((d) => !(allow && allow.dynamic && allow.dynamic.some((a) => d.trim().startsWith(a))))
      .map((d) => `${file}: run-time ${d}`),
  ];
}

describe('no stray colours outside src/theme (059 T023)', () => {
  const files = scannedFiles();

  it('scans the app (not an empty list)', () => {
    expect(files.length).toBeGreaterThan(200);
    expect(files).toContain('App.js');
    expect(files).toContain('src/screens/SettingsScreen.js');
  });

  it('finds no hex, rgb, hsl or named colour of its own in any screen or component', () => {
    const found = files.flatMap((f) => unexpected(f, fs.readFileSync(path.join(ROOT, f), 'utf8')));
    expect(found).toEqual([]);
  });

  it('allows only files that exist, and each entry still has something to allow', () => {
    for (const [file, allow] of Object.entries(ALLOWED)) {
      expect(files).toContain(file);
      expect(allow.why).toEqual(expect.any(String));
      const { colours, dynamic } = findStray(fs.readFileSync(path.join(ROOT, file), 'utf8'));
      if (allow.any) expect(colours.length + dynamic.length).toBeGreaterThan(0);
      if (allow.colours) allow.colours.forEach((c) => expect(colours).toContain(c));
      if (allow.dynamic) allow.dynamic.forEach((a) => expect(dynamic.some((d) => d.trim().startsWith(a))).toBe(true));
    }
  });

  describe('the detector itself', () => {
    it('flags each kind of stray colour', () => {
      expect(unexpected('src/x.js', "const s = { color: '#abc' };")).toHaveLength(1);
      expect(unexpected('src/x.js', "const s = { color: 'rgba(0, 0, 0, 0.5)' };")).toHaveLength(1);
      expect(unexpected('src/x.js', "const s = { backgroundColor: 'white' };")).toHaveLength(1);
      expect(unexpected('src/x.js', 'const s = (h) => ({ color: `hsl(${h}, 40%, 40%)` });')).toHaveLength(1);
    });
    it('does not read prose or comments, or a look name', () => {
      expect(unexpected('src/x.js', "// colour #ff0000\nconst t = 'Make it white or red';")).toEqual([]);
      expect(unexpected('src/x.js', "const a = look === 'white'; const o = { look: 'white' }; setLook('white'); const E = { WHITE: 'white' };")).toEqual([]);
    });
  });
});
