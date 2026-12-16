/**
 * 059 guard: a `useCallback` / `useMemo` / `useEffect` / `useLayoutEffect` that reads the look
 * (`palette`, `look`, or the result of a `use*Styles()` hook made by `makeStyles`) must list it in
 * its dependency array, or a look switch while the screen is mounted leaves it drawing the old
 * look (FR-005 / SC-001). Two such omissions slipped past every per-task review; this finds them.
 *
 * How: parse every non-test file under src/ with Babel; remember the bindings created by
 * `const ... = useLook()` and `const x = use<Name>Styles()`; for each hook call with a function
 * and a literal deps array, flag a tracked binding read inside the function when no dependency
 * has it as its root (`palette` and `palette.primary` both count). Limit: only bindings declared
 * that way are tracked, and a deps array that is not an array literal is skipped.
 */
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const SRC = path.join(__dirname, '..', '..');
const HOOKS = new Set(['useCallback', 'useMemo', 'useEffect', 'useLayoutEffect']);

function files(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== '__tests__' && e.name !== 'node_modules') files(p, out);
    } else if (/\.(js|jsx)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p);
  }
  return out;
}

const rootOf = (node) => {
  let n = node;
  while (n && (n.type === 'MemberExpression' || n.type === 'OptionalMemberExpression')) n = n.object;
  return n && n.type === 'Identifier' ? n.name : null;
};

function findOmissions(file) {
  const ast = parse(fs.readFileSync(file, 'utf8'), {
    sourceType: 'module',
    plugins: ['jsx', 'classProperties', 'optionalChaining'],
    errorRecovery: true,
  });
  const tracked = new Set(); // binding identifier nodes holding the look
  const hits = [];
  traverse(ast, {
    VariableDeclarator(p) {
      const init = p.node.init;
      if (!init || init.type !== 'CallExpression' || init.callee.type !== 'Identifier') return;
      const callee = init.callee.name;
      if (callee === 'useLook') {
        const id = p.node.id;
        if (id.type === 'ObjectPattern') {
          for (const prop of id.properties) {
            if (prop.type === 'ObjectProperty' && ['palette', 'look'].includes(prop.key.name) && prop.value.type === 'Identifier') {
              tracked.add(prop.value);
            }
          }
        }
      } else if (/^use\w*Styles$/.test(callee) && p.node.id.type === 'Identifier') {
        tracked.add(p.node.id);
      }
    },
    CallExpression(p) {
      const c = p.node.callee;
      const name = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? c.property.name : null;
      if (!HOOKS.has(name)) return;
      const [fn, deps] = p.node.arguments;
      if (!fn || !/Function/.test(fn.type) || !deps || deps.type !== 'ArrayExpression') return;
      const covered = new Set(deps.elements.map(rootOf));
      const fnPath = p.get('arguments.0');
      fnPath.traverse({
        Identifier(ip) {
          if (!ip.isReferencedIdentifier()) return;
          const binding = ip.scope.getBinding(ip.node.name);
          if (!binding || !tracked.has(binding.identifier)) return;
          if (fnPath.scope.getBinding(ip.node.name) === binding && fnPath.scope.hasOwnBinding(ip.node.name)) return;
          if (!covered.has(ip.node.name)) hits.push(`${path.relative(SRC, file)}:${ip.node.loc.start.line} ${name} reads ${ip.node.name}`);
        },
      });
    },
  });
  return [...new Set(hits)];
}

it('no hook that reads the look leaves it out of its dependency array', () => {
  const all = files(SRC).flatMap(findOmissions);
  expect(all).toEqual([]);
});
