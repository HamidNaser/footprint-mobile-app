/**
 * 059 T022: find every place the phone app leaves a colour to the platform default.
 *
 * A `<Text>` or `<TextInput>` whose style sets no `color` draws in the platform's black, which is
 * invisible on Dark. A `<TextInput>` with a placeholder and no `placeholderTextColor` draws the
 * system's light-mode placeholder grey (translucent dark grey), which vanishes on a dark panel. A
 * non-transparent `<Modal>` draws a white window under whatever its content leaves uncovered.
 * None of these has a hex colour to find with `git grep`, so this reads every file's syntax tree.
 *
 *   node scripts/defaultColours.js            # list every finding under src/ and App.js
 *
 * What counts as "sets a colour" for a Text or TextInput, decided from its `style` prop:
 *   - an inline object with a `color` key, or a `styles.<key>` whose object (from `makeStyles` or
 *     `StyleSheet.create` in the same file) has a `color` key;
 *   - an array: coloured when any member is; a conditional member counts when both branches do;
 *   - a local `const` is followed to its initialiser.
 * A Text nested inside another Text inherits its parent's colour and is not reported on its own.
 * Anything the file cannot decide alone (a `style` prop handed in by the caller, a helper call, a
 * spread of props) is reported as `unknown`, with the reason, so a person can follow it; it is not
 * silently passed.
 *
 * Only elements imported from 'react-native' (or `Animated.Text`) are read, so a project component
 * that happens to be called `Text` is not confused with the platform one.
 */
const fs = require('fs');
const path = require('path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const ROOT = path.resolve(__dirname, '..');

function sources(root = ROOT) {
  const out = [path.join(root, 'App.js')].filter((f) => fs.existsSync(f));
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!['__tests__', '__mocks__', 'node_modules', 'testing'].includes(e.name)) walk(full); }
      else if (/\.(js|jsx)$/.test(e.name) && !/\.test\.jsx?$/.test(e.name)) out.push(full);
    }
  };
  walk(path.join(root, 'src'));
  return out;
}

const isCall = (n, name) => n && n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === name;
const isStyleSheetCreate = (n) => n && n.type === 'CallExpression' && n.callee.type === 'MemberExpression'
  && n.callee.object.type === 'Identifier' && n.callee.object.name === 'StyleSheet' && n.callee.property.name === 'create';

function returnedObject(fn) {
  if (!fn || (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression')) return null;
  let b = fn.body;
  if (b.type === 'BlockStatement') {
    const ret = b.body.filter((s) => s.type === 'ReturnStatement');
    if (ret.length !== 1) return null;
    b = ret[0].argument;
  }
  while (b && b.type === 'ParenthesizedExpression') b = b.expression;
  return b;
}

/** key -> the style object's node, for an object of named styles. */
function entriesOf(obj) {
  const m = new Map();
  if (!obj || obj.type !== 'ObjectExpression') return m;
  for (const p of obj.properties) {
    if (p.type !== 'ObjectProperty' || p.computed) continue;
    const k = p.key.type === 'Identifier' ? p.key.name : String(p.key.value);
    m.set(k, p.value);
  }
  return m;
}

const YES = 'yes';
const NO = 'no';

/** Combine member verdicts of an array: any yes wins; otherwise unknown beats no. */
function anyOf(list) {
  if (list.some((v) => v.v === YES)) return { v: YES };
  const u = list.find((v) => v.v !== NO);
  return u || { v: NO };
}

/**
 * Does this file's source leave something to a platform default? Returns
 * [{ line, kind, element, verdict, why }] where kind is one of:
 *   text-no-colour, input-no-colour, input-no-placeholder-colour, modal-opaque, unknown.
 */
function findDefaults(code) {
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'], errorRecovery: true });
  const hooks = new Map(); // hook name -> Map(key -> node)
  const sheets = new Map(); // binding -> Map(key -> node)
  const rnNames = new Map(); // local name -> imported name, for 'react-native'
  traverse(ast, {
    ImportDeclaration(p) {
      if (p.node.source.value !== 'react-native') return;
      for (const s of p.node.specifiers) if (s.type === 'ImportSpecifier') rnNames.set(s.local.name, s.imported.name);
    },
    VariableDeclarator(p) {
      const { id, init } = p.node;
      if (id.type !== 'Identifier' || !init) return;
      if (isCall(init, 'makeStyles')) hooks.set(id.name, entriesOf(returnedObject(init.arguments[0])));
      else if (isStyleSheetCreate(init)) sheets.set(p.scope.getBinding(id.name), entriesOf(init.arguments[0]));
    },
  });

  const styleObjectFor = (scope, name) => {
    const binding = scope.getBinding(name);
    if (!binding) return null;
    if (sheets.has(binding)) return sheets.get(binding);
    const d = binding.path.node;
    if (d.type === 'VariableDeclarator' && d.init && d.init.type === 'CallExpression' && d.init.callee.type === 'Identifier'
      && d.init.arguments.length === 0 && hooks.has(d.init.callee.name)) return hooks.get(d.init.callee.name);
    return null;
  };

  /** Does a style object literal set `key`? yes / no / unknown (spread). */
  const objectSets = (obj, key, scope, depth) => {
    let spread = false;
    for (const p of obj.properties) {
      if (p.type === 'SpreadElement') {
        const r = evaluate(p.argument, key, scope, depth + 1);
        if (r.v === YES) return { v: YES };
        if (r.v !== NO) spread = r;
        continue;
      }
      if (p.type === 'ObjectProperty' && !p.computed) {
        const k = p.key.type === 'Identifier' ? p.key.name : String(p.key.value);
        if (k === key) {
          // `color: undefined` is no colour at all.
          if (p.value.type === 'Identifier' && p.value.name === 'undefined') continue;
          return { v: YES };
        }
      }
    }
    return spread || { v: NO };
  };

  function evaluate(node, key, scope, depth = 0) {
    if (!node || depth > 8) return { v: 'unknown', why: 'too deep' };
    switch (node.type) {
      case 'NullLiteral':
      case 'BooleanLiteral':
        return { v: NO };
      case 'Identifier': {
        if (node.name === 'undefined') return { v: NO };
        const b = scope.getBinding(node.name);
        if (b && b.path.node.type === 'VariableDeclarator' && b.path.node.id.type === 'Identifier' && b.path.node.init) {
          return evaluate(b.path.node.init, key, b.path.scope, depth + 1);
        }
        return { v: 'unknown', why: `style from \`${node.name}\` (${b ? b.kind : 'unbound'})` };
      }
      case 'ObjectExpression':
        return objectSets(node, key, scope, depth);
      case 'ArrayExpression':
        return anyOf(node.elements.filter(Boolean).map((e) => evaluate(e.type === 'SpreadElement' ? e.argument : e, key, scope, depth + 1)));
      case 'LogicalExpression':
        if (node.operator === '&&') {
          const r = evaluate(node.right, key, scope, depth + 1);
          // `cond && styles.x`: only sometimes. A yes here is a "maybe": not every render has it.
          return r.v === YES ? { v: 'maybe', why: 'colour only when a condition holds' } : r;
        }
        return anyOf([evaluate(node.left, key, scope, depth + 1), evaluate(node.right, key, scope, depth + 1)]);
      case 'ConditionalExpression': {
        const a = evaluate(node.consequent, key, scope, depth + 1);
        const c = evaluate(node.alternate, key, scope, depth + 1);
        if (a.v === YES && c.v === YES) return { v: YES };
        if (a.v === NO && c.v === NO) return { v: NO };
        return { v: 'maybe', why: 'colour only on one branch' };
      }
      case 'MemberExpression': {
        if (node.object.type === 'Identifier' && !node.computed && node.property.type === 'Identifier') {
          const entries = styleObjectFor(scope, node.object.name);
          if (entries) {
            const v = entries.get(node.property.name);
            if (!v) return { v: 'unknown', why: `${node.object.name}.${node.property.name} not found` };
            if (v.type !== 'ObjectExpression') return { v: 'unknown', why: `${node.object.name}.${node.property.name} is not an object literal` };
            return objectSets(v, key, scope, depth);
          }
        }
        return { v: 'unknown', why: `style from \`${code.slice(node.start, node.end)}\`` };
      }
      case 'CallExpression':
        if (node.callee.type === 'MemberExpression' && node.callee.object.name === 'StyleSheet' && node.callee.property.name === 'flatten') {
          return evaluate(node.arguments[0], key, scope, depth + 1);
        }
        return { v: 'unknown', why: `style from a call \`${code.slice(node.callee.start, node.callee.end)}(...)\`` };
      default:
        return { v: 'unknown', why: `style from a ${node.type}` };
    }
  }

  const elementName = (opening) => {
    const n = opening.name;
    if (n.type === 'JSXIdentifier') return rnNames.has(n.name) ? rnNames.get(n.name) : null;
    if (n.type === 'JSXMemberExpression' && n.object.name === 'Animated' && rnNames.has('Animated')) return n.property.name;
    return null;
  };
  const attr = (opening, name) => opening.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === name);
  const hasSpread = (opening) => opening.attributes.some((a) => a.type === 'JSXSpreadAttribute');
  const valueOf = (a) => (a && a.value && a.value.type === 'JSXExpressionContainer' ? a.value.expression : a && a.value);

  const hits = [];
  traverse(ast, {
    JSXOpeningElement(p) {
      const name = elementName(p.node);
      if (!name) return;
      const line = p.node.loc.start.line;
      const styleAttr = attr(p.node, 'style');
      const detail = styleAttr ? code.slice(valueOf(styleAttr).start, valueOf(styleAttr).end).replace(/\s+/g, ' ') : '(no style)';
      const push = (kind, verdict, why, d = detail) => hits.push({ line, kind, element: name, verdict, why, detail: d });

      if (name === 'Text' || name === 'TextInput') {
        if (name === 'Text') {
          // Inherits from an enclosing platform Text in the same JSX tree.
          let up = p.parentPath.parentPath;
          while (up && (up.isJSXElement() || up.isJSXFragment() || up.isJSXExpressionContainer() || up.isLogicalExpression() || up.isConditionalExpression())) {
            if (up.isJSXElement() && elementName(up.node.openingElement) === 'Text') return;
            up = up.parentPath;
          }
        }
        const style = attr(p.node, 'style');
        let r = style ? evaluate(valueOf(style), 'color', p.scope) : { v: NO };
        if (r.v === NO && hasSpread(p.node)) r = { v: 'unknown', why: 'props spread onto the element' };
        if (r.v !== YES) push(name === 'Text' ? 'text-no-colour' : 'input-no-colour', r.v, r.why || 'no `color` in its style');
        if (name === 'TextInput' && attr(p.node, 'placeholder') && !attr(p.node, 'placeholderTextColor')) {
          push('input-no-placeholder-colour', hasSpread(p.node) ? 'unknown' : NO, 'placeholder drawn in the system grey');
        }
      } else if (name === 'ActivityIndicator') {
        if (!attr(p.node, 'color') && !hasSpread(p.node)) push('indicator-no-colour', NO, 'spinner in the platform grey');
      } else if (name === 'RefreshControl') {
        if (!attr(p.node, 'tintColor') && !hasSpread(p.node)) push('refresh-no-tint', NO, 'pull-to-refresh spinner in the platform grey');
      } else if (name === 'Switch') {
        const set = ['trackColor', 'thumbColor', 'ios_backgroundColor'].filter((a) => attr(p.node, a));
        if (set.length < 3 && !hasSpread(p.node)) push('switch-default', NO, `platform switch colours (sets: ${set.join(', ') || 'none'})`);
      } else if (name === 'Modal') {
        const t = attr(p.node, 'transparent');
        const tv = valueOf(t);
        const transparent = t && (t.value === null || (tv && tv.type === 'BooleanLiteral' && tv.value));
        if (transparent) return;
        // An opaque Modal is a white window; it is covered when its first drawn child paints a
        // background of its own (a StatusBar draws nothing, so it is skipped).
        const kids = p.parent.children.filter((c) => c.type === 'JSXElement'
          && !(c.openingElement.name.type === 'JSXIdentifier' && c.openingElement.name.name === 'StatusBar'));
        const first = kids[0];
        if (!first) { push('modal-opaque', 'unknown', 'opaque Modal with no element child', '(none)'); return; }
        const childName = first.openingElement.name.type === 'JSXIdentifier' ? first.openingElement.name.name : code.slice(first.openingElement.name.start, first.openingElement.name.end);
        const st = attr(first.openingElement, 'style');
        if (!st) {
          push('modal-opaque', /^[A-Z]/.test(childName) && !rnNames.has(childName) && childName !== 'SafeAreaView' ? 'unknown' : NO,
            `opaque Modal: its first child <${childName}> sets no style, so the white window shows`, `<${childName}>`);
          return;
        }
        const r = evaluate(valueOf(st), 'backgroundColor', p.scope);
        if (r.v !== YES) push('modal-opaque', r.v, `opaque Modal: its first child <${childName}> ${r.why || 'paints no background'}`, `<${childName}>`);
      }
    },
  });
  return hits.sort((a, b) => a.line - b.line);
}

module.exports = { findDefaults, sources, ROOT };

if (require.main === module) {
  const kinds = process.argv.slice(2);
  for (const f of sources()) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    const code = fs.readFileSync(f, 'utf8');
    for (const h of findDefaults(code)) {
      if (kinds.length && !kinds.includes(h.kind)) continue;
      process.stdout.write(`${rel}:${h.line}\t${h.kind}\t${h.verdict}\t${h.detail}\t${h.why || ''}\n`);
    }
  }
}
