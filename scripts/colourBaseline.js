/**
 * 059 T002: reads the colours a source file uses, so the White look can be proved unchanged.
 *
 * `src/theme/__tests__/whiteBaseline.json` was written by this script from `release/1.0`, before
 * any screen was moved onto the palettes. `whiteUnchanged.test.js` (T006) uses the same
 * `normaliseColour` so the baseline and the palette's White values are compared like for like.
 *
 * What counts as a colour: only string values in the code (string literals, the fixed parts of
 * template literals, and JSX attribute strings), parsed with Babel, so comments and on-screen
 * prose (JSX text) are never read.
 *   - hex `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` anywhere inside a string value;
 *   - `rgb(...)` / `rgba(...)` with literal numbers anywhere inside a string value;
 *   - a named CSS colour only when it is the WHOLE string (`'white'`, `"transparent"`), so a word
 *     in a sentence is never taken for a colour.
 * Colours built at run time (`hsl(${hue}, ...)`, `${colour}33`) are not literals and are listed
 * under `dynamic` instead.
 *
 * Normalisation (`normaliseColour`):
 *   - hex: lower case; 3- and 4-digit forms expanded (`#FFF` -> `#ffffff`, `#0008` -> `#00000088`);
 *   - rgb/rgba: lower case, spaces removed, each number written as JavaScript prints it
 *     (`rgba(0, 0, 0, .50)` -> `rgba(0,0,0,0.5)`);
 *   - named: `white` -> `#ffffff`, `black` -> `#000000`, `gray`/`grey` -> `#808080`, and the
 *     other CSS names to their hex; `transparent` stays `transparent`.
 * Two spellings that draw the same pixel therefore compare equal; two different shades never do.
 *
 * Known limits: the NAMED table covers only the names listed in it, so any other CSS colour name is
 * not recognised; and named colours inside compound strings (`'1px solid white'`) are not detected,
 * because a name counts only when it is the whole string.
 *
 * Usage: node scripts/colourBaseline.js <git-ref> <list> > out.json
 *   <list> is a file with one path per line, or an earlier baseline JSON whose `files` keys are
 *   reused (to regenerate: node scripts/colourBaseline.js origin/release/1.0
 *   src/theme/__tests__/whiteBaseline.json).
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');

const NAMED = {
  white: '#ffffff',
  black: '#000000',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  pink: '#ffc0cb',
  gold: '#ffd700',
  navy: '#000080',
  teal: '#008080',
  cyan: '#00ffff',
  magenta: '#ff00ff',
  brown: '#a52a2a',
  whitesmoke: '#f5f5f5',
  transparent: 'transparent',
};

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_])/g;
const RGB = /rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.]+\s*)?\)/gi;

function normaliseColour(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  const lower = v.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(NAMED, lower)) return NAMED[lower];
  if (/^#[0-9a-f]+$/.test(lower)) {
    const h = lower.slice(1);
    if (h.length === 3 || h.length === 4) return '#' + [...h].map((c) => c + c).join('');
    if (h.length === 6 || h.length === 8) return lower;
    return null;
  }
  const m = /^(rgba?)\((.*)\)$/.exec(lower.replace(/\s+/g, ''));
  if (m) {
    const parts = m[2].split(',').map((n) => String(Number(n)));
    if (parts.some((p) => p === 'NaN')) return null;
    return `${m[1]}(${parts.join(',')})`;
  }
  return null;
}

/** Every string value in the source, with whether it is a whole literal. */
function stringValues(ast) {
  const out = [];
  const dynamic = [];
  const seen = new Set();
  (function walk(node) {
    if (!node || typeof node.type !== 'string' || seen.has(node)) return;
    seen.add(node);
    if (node.type === 'StringLiteral') out.push(node.value);
    else if (node.type === 'TemplateLiteral') {
      if (node.expressions.length === 0) out.push(node.quasis[0].value.cooked);
      else {
        node.quasis.forEach((q) => out.push(q.value.cooked, /* partial */ null));
        const raw = node.quasis.map((q) => q.value.raw).join('${…}');
        if (/^\s*(?:hsla?|rgba?)\(|^#|^\$\{…\}[0-9a-fA-F]{2}$/.test(raw)) dynamic.push(raw);
      }
    } else if (node.type === 'JSXText') return;
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'leadingComments' || key === 'trailingComments' || key === 'innerComments') continue;
      const child = node[key];
      if (Array.isArray(child)) child.forEach(walk);
      else if (child && typeof child === 'object') walk(child);
    }
  })(ast.program);
  return { values: out, dynamic };
}

function extractColours(source) {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: ['jsx', 'classProperties', 'optionalChaining', 'nullishCoalescingOperator', 'dynamicImport'],
    errorRecovery: true,
  });
  const { values, dynamic } = stringValues(ast);
  const colours = new Set();
  for (let i = 0; i < values.length; i += 1) {
    const s = values[i];
    if (s == null) continue;
    const whole = values[i + 1] !== null; // a quasi followed by null is only part of a template
    if (whole && Object.prototype.hasOwnProperty.call(NAMED, s.trim().toLowerCase()) && s.trim() === s) {
      colours.add(normaliseColour(s));
      continue;
    }
    for (const m of s.match(HEX) || []) colours.add(normaliseColour(m));
    for (const m of s.match(RGB) || []) colours.add(normaliseColour(m));
  }
  colours.delete(null);
  return { colours: [...colours].sort(), dynamic: [...new Set(dynamic)].sort() };
}

const PARSE_OPTIONS = {
  sourceType: 'module',
  plugins: ['jsx', 'classProperties', 'optionalChaining', 'nullishCoalescingOperator', 'dynamicImport'],
  errorRecovery: true,
};

/**
 * 059 T006: the palette roles a source file reads, found by scope (Babel bindings), not by
 * spelling. A palette is:
 *   1. the first parameter of the function given to `makeStyles(...)`;
 *   2. any binding named `palette` (variable, parameter, destructured prop);
 *   3. a binding renamed from a destructured `palette` key (`const { palette: c } = useLook()`);
 *   4. any `<expr>.palette` member (`useLook().palette.text`).
 * On a palette: `x.role`, `x['role']` and `const { role, b: alias } = x` are reads. A computed
 * name, a rest destructure, or a name that is not a role is a problem (the guard cannot see it).
 * Returns `{ roles: sorted unique names, problems: ['line N: ...'] }`.
 */
function roleReferences(source, roleNames) {
  // Loaded only when needed, so producing the baseline does not depend on it.
  // eslint-disable-next-line global-require
  const traverse = require('@babel/traverse').default;
  const ast = parse(source, PARSE_OPTIONS);
  const found = new Set();
  const problems = [];
  const bindings = new Set();

  const at = (node) => `line ${node.loc ? node.loc.start.line : '?'}`;

  function readKey(node, keyNode, computed) {
    let name = null;
    if (!computed && keyNode.type === 'Identifier') name = keyNode.name;
    else if (keyNode.type === 'StringLiteral') name = keyNode.value;
    if (name === null) {
      problems.push(`${at(node)}: palette read by a computed name`);
      return;
    }
    if (roleNames.has(name)) found.add(name);
    else problems.push(`${at(node)}: "${name}" is not a palette role`);
  }

  /** `palettePath` is an expression that is a palette: record what its parent reads from it. */
  function readUse(palettePath) {
    const parent = palettePath.parentPath;
    if (!parent) return;
    const { node } = parent;
    if ((node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') && node.object === palettePath.node) {
      readKey(node, node.property, node.computed);
    } else if (node.type === 'VariableDeclarator' && node.init === palettePath.node && node.id.type === 'ObjectPattern') {
      for (const prop of node.id.properties) {
        if (prop.type === 'RestElement') problems.push(`${at(prop)}: rest destructure of a palette`);
        else readKey(prop, prop.key, prop.computed);
      }
    }
  }

  function addBinding(scope, name) {
    const binding = scope.getBinding(name);
    if (binding) bindings.add(binding);
  }

  traverse(ast, {
    CallExpression(p) {
      const { callee } = p.node;
      if (callee.type !== 'Identifier' || callee.name !== 'makeStyles') return;
      const fn = p.get('arguments.0');
      if (!fn || !fn.node || !/FunctionExpression$/.test(fn.node.type)) return;
      const param = fn.node.params[0];
      if (param && param.type === 'Identifier') addBinding(fn.scope, param.name);
      else if (param) problems.push(`${at(param)}: makeStyles parameter must be a plain name`);
    },
    Identifier(p) {
      if (p.node.name === 'palette' && p.isBindingIdentifier()) addBinding(p.scope, 'palette');
    },
    ObjectProperty(p) {
      const { key, value, computed } = p.node;
      if (computed || !p.parentPath.isObjectPattern()) return;
      const keyName = key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' ? key.value : null;
      if (keyName === 'palette' && value.type === 'Identifier') addBinding(p.scope, value.name);
    },
    MemberExpression(p) {
      const { property, computed } = p.node;
      if (!computed && property.type === 'Identifier' && property.name === 'palette') readUse(p);
    },
  });

  for (const binding of bindings) binding.referencePaths.forEach(readUse);

  return { roles: [...found].sort(), problems };
}

/**
 * 059 T009: colours a file draws through a library default instead of a literal, so they are not
 * found by `extractColours` but are part of what White looks like today. AppNavigator gives its
 * NavigationContainer no theme on release/1.0, so React Navigation draws its `DefaultTheme`
 * (tab bar, card and page backgrounds, borders). A move that builds that theme from the palette
 * must keep exactly these colours on White. Read from the installed package's own source, with
 * the same extractor, so the record is the library's values and not a copy typed by hand.
 */
const IMPLICIT = {
  'src/navigation/AppNavigator.js': {
    from: '@react-navigation/native DefaultTheme (NavigationContainer drawn with no theme prop)',
    pkg: '@react-navigation/native',
    file: 'lib/module/theming/DefaultTheme.js',
  },
  // 059 T012: a TextInput given no text colour draws the platform default, black. On Dark that is
  // unreadable, so the move gives the field `textStrong`, whose White value is that same black.
  // The file has no #000000 literal, so the black it drew is recorded here (`colours`, no package).
  'src/screens/PrivacyQuestions/LivesInScreen.js': {
    from: 'TextInput default text colour (the Search field sets no colour of its own); and its default placeholder colour (059 T022)',
    colours: ['#000000', 'rgba(60,60,67,0.3)'],
  },
  'src/components/auth/AccountDeletionDone.js': {
    from: 'Text default colour (the title sets no colour of its own)',
    colours: ['#000000'],
  },
  // 059 T018: the place search field's TextInput sets no text colour, so it types in the platform default, black.
  'src/components/profile/PlaceSearchField.js': {
    from: 'TextInput default text colour (the search field sets no colour of its own); and its default placeholder colour (059 T022)',
    colours: ['#000000', 'rgba(60,60,67,0.3)'],
  },
  // 059 T017: the "my own word" TextInput of a word-change card and sheet sets no text colour, so it types in the platform default, black.
  'src/components/requests/ChangeWordSheet.js': {
    from: 'TextInput default text colour (the own-word field sets no colour of its own); and its default placeholder colour (059 T022)',
    colours: ['#000000', 'rgba(60,60,67,0.3)'],
  },
  'src/components/requests/RequestCard.js': {
    from: 'TextInput default text colour (the own-word field sets no colour of its own); and its default placeholder colour (059 T022)',
    colours: ['#000000', 'rgba(60,60,67,0.3)'],
  },
  'src/components/auth/ForgotPasswordModal.js': {
    from: 'TextInput default text colour (the email and code fields set no colour of their own); and its default placeholder colour (059 T022)',
    colours: ['#000000', 'rgba(60,60,67,0.3)'],
  },
  // 059 T022: a TextInput with a placeholder and no placeholderTextColor draws iOS's
  // UIColor.placeholderTextColor, which in the app's forced light interface is rgba(60,60,67,0.3). On Dark
  // that translucent grey vanished, so the field now reads `placeholderSystem`, whose White value is
  // that same colour. Recorded here per file, as T012 did for the default black text.
  'src/components/people/PeopleList.js': {
    from: 'TextInput default placeholder colour (iOS UIColor.placeholderTextColor in the app light interface; the add-a-name field set no placeholderTextColor)',
    colours: ['rgba(60,60,67,0.3)'],
  },
  'src/components/requests/AddSomeoneSheet.js': {
    from: 'TextInput default placeholder colour (iOS UIColor.placeholderTextColor in the app light interface; the identifier and own-word fields set no placeholderTextColor)',
    colours: ['rgba(60,60,67,0.3)'],
  },
  'src/components/requests/InviteLinkSheet.js': {
    from: 'TextInput default placeholder colour (iOS UIColor.placeholderTextColor in the app light interface; the own-word field set no placeholderTextColor)',
    colours: ['rgba(60,60,67,0.3)'],
  },
  'src/components/suggestions/SendRequestSheet.js': {
    from: 'TextInput default placeholder colour (iOS UIColor.placeholderTextColor in the app light interface; the own-word field set no placeholderTextColor)',
    colours: ['rgba(60,60,67,0.3)'],
  },
  'src/screens/FacePersonScreen.js': {
    from: 'TextInput default placeholder colour (iOS UIColor.placeholderTextColor in the app light interface; the add-a-name field set no placeholderTextColor)',
    colours: ['rgba(60,60,67,0.3)'],
  },
  'src/screens/MyPrivacyScreen.js': {
    from: 'TextInput default placeholder colour (iOS UIColor.placeholderTextColor in the app light interface; the place Search field set no placeholderTextColor)',
    colours: ['rgba(60,60,67,0.3)'],
  },
  // 059 T022: PieceList's kind label for a piece of no known kind ('Piece') set no colour: platform black.
  'src/components/capture/PieceList.js': {
    from: 'Text default colour (the kind label of an unknown kind sets no colour of its own)',
    colours: ['#000000'],
  },
};

function implicitColours(root = path.resolve(__dirname, '..')) {
  const out = {};
  for (const [target, { from, pkg, file, colours }] of Object.entries(IMPLICIT)) {
    if (colours) {
      out[target] = { from, source: 'platform default', colours: colours.map(normaliseColour) };
      continue;
    }
    const dir = path.join(root, 'node_modules', ...pkg.split('/'));
    const { version } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    out[target] = { from, source: `${pkg}@${version}/${file}`, colours: extractColours(source).colours };
  }
  return out;
}

function main() {
  const [ref, listFile] = process.argv.slice(2);
  if (!ref || !listFile) {
    process.stderr.write('usage: node scripts/colourBaseline.js <git-ref> <list-file>\n');
    process.exit(2);
  }
  const text = fs.readFileSync(listFile, 'utf8');
  const paths = (listFile.endsWith('.json') ? Object.keys(JSON.parse(text).files) : text.split(/\r?\n/))
    .map((s) => s.trim())
    .filter(Boolean)
    .sort();
  const commit = execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim();
  const files = {};
  const dynamic = {};
  for (const p of paths) {
    const src = execFileSync('git', ['show', `${ref}:${p}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const r = extractColours(src);
    files[p] = r.colours;
    if (r.dynamic.length) dynamic[p] = r.dynamic;
  }
  const out = {
    _about: [
      '059 T002: the colours each file used on release/1.0, before any file was moved onto the palettes.',
      'Written by scripts/colourBaseline.js; compare with its normaliseColour() so both sides are spelled alike.',
      'Normalised: hex lower case with 3/4-digit forms expanded; rgb/rgba lower case without spaces, numbers as JS prints them;',
      'named colours to hex (white #ffffff, black #000000, gray #808080), transparent kept as transparent.',
      'Only string values in code count (comments and JSX text are never read); a named colour only when it is the whole string.',
      '"dynamic" lists colours built at run time, which are not literals and so are not in "files".',
      '"implicit" lists colours a file drew through a library default rather than a literal (059 T009); they are part of its White.',
    ],
    source: { ref, commit },
    files,
    dynamic,
    implicit: implicitColours(),
  };
  process.stdout.write(JSON.stringify(out, null, 2) + '\n');
}

module.exports = { normaliseColour, extractColours, roleReferences, implicitColours, NAMED };

if (require.main === module) main();
