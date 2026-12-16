/**
 * 059 guard: every `styles.<key>` read in a file that builds its styles with `makeStyles(...)`
 * (or `StyleSheet.create`) must be a key that style object defines. A moved file once read
 * `styles.inviteTint` (a palette role, not a style key), which is undefined, so the selected row
 * silently lost its fill on White and Dark. Nothing else catches that: React Native ignores an
 * undefined style.
 *
 * Handles several style hooks/sheets per file (resolved by scope, so two components may each have
 * their own `styles`), `styles.x`, `styles['x']` and `const { x } = styles`. Computed access with a
 * non-literal key, and style objects whose keys cannot be read statically (a spread, a returned
 * variable), are skipped.
 */
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.resolve(__dirname, '..', '..', '..');

function sources() {
  const out = [path.join(ROOT, 'App.js')].filter((f) => fs.existsSync(f));
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== '__tests__' && e.name !== '__mocks__' && e.name !== 'node_modules') walk(full); }
      else if (/\.(js|jsx)$/.test(e.name) && !/\.test\.jsx?$/.test(e.name)) out.push(full);
    }
  };
  walk(path.join(ROOT, 'src'));
  return out;
}

const isCall = (n, name) => n && n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === name;
const isStyleSheetCreate = (n) => n && n.type === 'CallExpression' && n.callee.type === 'MemberExpression'
  && n.callee.object.type === 'Identifier' && n.callee.object.name === 'StyleSheet' && n.callee.property.name === 'create';

/** The keys of an object expression, or null when they cannot be read statically (spread, computed). */
function keysOf(obj) {
  if (!obj || obj.type !== 'ObjectExpression') return null;
  const keys = new Set();
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty' && p.type !== 'ObjectMethod') return null;
    if (p.computed) return null;
    if (p.key.type === 'Identifier') keys.add(p.key.name);
    else if (p.key.type === 'StringLiteral' || p.key.type === 'NumericLiteral') keys.add(String(p.key.value));
    else return null;
  }
  return keys;
}

function returnedObject(fn) {
  if (!fn || (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression')) return null;
  let b = fn.body;
  if (b.type === 'BlockStatement') {
    const ret = b.body.filter((s) => s.type === 'ReturnStatement');
    if (ret.length !== 1) return null;
    b = ret[0].argument;
  }
  while (b && (b.type === 'ParenthesizedExpression' || b.type === 'TSAsExpression')) b = b.expression;
  return b;
}

/** Every undefined style key read in `code`: [{ object, key, line }]. Also returns how many style objects were checked. */
function findUndefinedKeys(code) {
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'], errorRecovery: true });
  // hook name -> keys (null when unreadable); module-level `const useStyles = makeStyles(...)` and `const s = StyleSheet.create(...)`
  const hooks = new Map();
  const sheets = new Map();
  traverse(ast, {
    VariableDeclarator(p) {
      const { id, init } = p.node;
      if (id.type !== 'Identifier' || !init) return;
      if (isCall(init, 'makeStyles')) hooks.set(id.name, keysOf(returnedObject(init.arguments[0])));
      else if (isStyleSheetCreate(init)) sheets.set(p.scope.getBinding(id.name), keysOf(init.arguments[0]));
    },
  });
  const hits = [];
  let checked = 0;
  const check = (binding, keys, key, line, name) => {
    if (!keys || key == null) return;
    checked += 1;
    if (!keys.has(key)) hits.push({ object: name, key, line });
  };
  const resolve = (scope, name) => {
    const binding = scope.getBinding(name);
    if (!binding) return null;
    if (sheets.has(binding)) return { binding, keys: sheets.get(binding) };
    const d = binding.path.node;
    if (d.type === 'VariableDeclarator' && d.init && d.init.type === 'CallExpression' && d.init.callee.type === 'Identifier' && d.init.arguments.length === 0 && hooks.has(d.init.callee.name)) {
      return { binding, keys: hooks.get(d.init.callee.name) };
    }
    return null;
  };
  traverse(ast, {
    MemberExpression(p) {
      const { object, property, computed } = p.node;
      if (object.type !== 'Identifier') return;
      const r = resolve(p.scope, object.name);
      if (!r) return;
      let key = null;
      if (!computed && property.type === 'Identifier') key = property.name;
      else if (computed && property.type === 'StringLiteral') key = property.value;
      check(r.binding, r.keys, key, p.node.loc.start.line, object.name);
    },
    VariableDeclarator(p) {
      const { id, init } = p.node;
      if (id.type !== 'ObjectPattern' || !init || init.type !== 'Identifier') return;
      const r = resolve(p.scope, init.name);
      if (!r) return;
      for (const prop of id.properties) {
        if (prop.type === 'ObjectProperty' && !prop.computed && prop.key.type === 'Identifier') check(r.binding, r.keys, prop.key.name, prop.loc.start.line, init.name);
      }
    },
  });
  return { hits, checked };
}

describe('the checker itself', () => {
  it('flags a key that the style object does not define, per hook, and skips what it cannot know', () => {
    const code = `
      const useA = makeStyles((p) => ({ a: {}, b: {} }));
      const useB = makeStyles((p) => { return { x: {} }; });
      const useOpen = makeStyles((p) => ({ ...other, q: {} }));
      const sheet = StyleSheet.create({ s1: {} });
      function One() { const styles = useA(); return [styles.a, styles.nope, styles['b'], styles['gone'], styles[dyn], sheet.s1, sheet.s2]; }
      function Two() { const styles = useB(); const { x, y } = styles; return styles.x + styles.a; }
      function Three() { const styles = useOpen(); return styles.anything; }
    `;
    const { hits } = findUndefinedKeys(code);
    expect(hits.map((h) => `${h.object}.${h.key}`).sort()).toEqual(['sheet.s2', 'styles.a', 'styles.gone', 'styles.nope', 'styles.y'].sort());
  });
});

describe('every styles.<key> is defined', () => {
  const files = sources();
  it('finds the source tree', () => { expect(files.length).toBeGreaterThan(100); });

  it('reads no key that its style object does not define, in any file under src/ or App.js', () => {
    const problems = [];
    let checked = 0;
    for (const f of files) {
      const code = fs.readFileSync(f, 'utf8');
      if (!/makeStyles|StyleSheet\.create/.test(code)) continue;
      const r = findUndefinedKeys(code);
      checked += r.checked;
      r.hits.forEach((h) => problems.push(`${path.relative(ROOT, f).replace(/\\/g, '/')}:${h.line} ${h.object}.${h.key}`));
    }
    expect(checked).toBeGreaterThan(1000);
    expect(problems).toEqual([]);
  });
});
