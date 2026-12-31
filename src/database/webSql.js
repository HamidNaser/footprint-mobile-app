/**
 * The small SQL engine behind the web database (`index.web.js`), feature 076.
 *
 * The phone version served to a browser has no SQLite, so `index.web.js` keeps the tables in
 * memory and in `localStorage`. It used to recognise a few statement shapes by substring and
 * ignore the rest: `WHERE status = ?` on the sync queue returned every operation, an `UPDATE ...
 * SET` only bumped `updated_at`, and a table it did not list (`capture_drafts`) stored nothing.
 * Since real phones now run this build, the app's own statements have to mean what they say.
 *
 * This is NOT a general SQL engine. It runs exactly the statement shapes the app issues
 * (every one of them is listed in `index.web.sql.test.js`):
 *
 * - `SELECT * | expr [AS name], ... FROM table [WHERE e] [GROUP BY e, ...]
 *    [ORDER BY e [ASC|DESC], ...] [LIMIT e [OFFSET e]]` — one table, no joins or subqueries;
 *   aggregates COUNT(*), COUNT(e), SUM, TOTAL, MIN, MAX, AVG.
 * - `INSERT [OR REPLACE | OR IGNORE] INTO table (cols) VALUES (...)
 *    [ON CONFLICT(col) DO UPDATE SET col = e, ... | DO NOTHING]` (`excluded.col` supported).
 * - `UPDATE table SET col = e, ... [WHERE e]`
 * - `DELETE FROM table [WHERE e]`
 *
 * Expressions: `?` parameters, string / number / NULL literals, columns, `AND OR NOT`,
 * `= == != <> < <= > >=`, `IS [NOT] NULL`, `[NOT] IN (...)`, `[NOT] BETWEEN ... AND ...`,
 * `[NOT] LIKE` (ASCII case-insensitive, `%` and `_`), `+ - * / % ||`, and the functions
 * substr/substring, lower, upper, length, trim, abs, coalesce, ifnull, nullif.
 * NULL is three-valued as in SQLite, and booleans bound as parameters are stored as 1 / 0.
 *
 * Anything else throws a `WebSqlError` naming the statement, rather than quietly doing nothing.
 */

export class WebSqlError extends Error {
  constructor(message, sql) {
    super(sql ? `${message} -- in: ${String(sql).replace(/\s+/g, ' ').slice(0, 160)}` : message);
    this.name = 'WebSqlError';
  }
}

// ---------------------------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------------------------

const TWO_CHAR = ['<=', '>=', '<>', '!=', '==', '||'];
const ONE_CHAR = '(),*=<>.;+-/%';

function tokenize(sql) {
  const tokens = [];
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i += 1;
    } else if (c === "'") {
      let j = i + 1;
      let s = '';
      for (;;) {
        if (j >= sql.length) throw new WebSqlError('Unterminated string', sql);
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") {
            s += "'";
            j += 2;
            continue;
          }
          break;
        }
        s += sql[j];
        j += 1;
      }
      tokens.push({ t: 'str', v: s });
      i = j + 1;
    } else if (c === '"' || c === '`') {
      const end = sql.indexOf(c, i + 1);
      if (end < 0) throw new WebSqlError('Unterminated identifier', sql);
      const v = sql.slice(i + 1, end);
      tokens.push({ t: 'id', v, u: v.toUpperCase(), quoted: true });
      i = end + 1;
    } else if (/[0-9]/.test(c)) {
      const m = /^[0-9]+(\.[0-9]+)?/.exec(sql.slice(i));
      tokens.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(i));
      tokens.push({ t: 'id', v: m[0], u: m[0].toUpperCase() });
      i += m[0].length;
    } else if (c === '?') {
      tokens.push({ t: 'param' });
      i += 1;
    } else if (TWO_CHAR.includes(sql.slice(i, i + 2))) {
      tokens.push({ t: 'op', v: sql.slice(i, i + 2) });
      i += 2;
    } else if (ONE_CHAR.includes(c)) {
      tokens.push({ t: 'op', v: c });
      i += 1;
    } else {
      throw new WebSqlError(`Unexpected character '${c}'`, sql);
    }
  }
  return tokens;
}

// ---------------------------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------------------------

const RESERVED = new Set([
  'FROM', 'WHERE', 'GROUP', 'ORDER', 'BY', 'LIMIT', 'OFFSET', 'AND', 'OR', 'NOT', 'AS', 'ON',
  'SET', 'VALUES', 'INTO', 'IS', 'IN', 'LIKE', 'BETWEEN', 'NULL', 'ASC', 'DESC', 'HAVING',
]);

const AGGREGATES = new Set(['COUNT', 'SUM', 'TOTAL', 'MIN', 'MAX', 'AVG']);

class Parser {
  constructor(sql) {
    this.sql = sql;
    this.tokens = tokenize(sql);
    this.pos = 0;
    this.paramIndex = 0;
  }

  fail(message) {
    throw new WebSqlError(message, this.sql);
  }

  peek(offset = 0) {
    return this.tokens[this.pos + offset];
  }

  next() {
    const token = this.tokens[this.pos];
    this.pos += 1;
    return token;
  }

  isKw(word, offset = 0) {
    const token = this.peek(offset);
    return !!token && token.t === 'id' && !token.quoted && token.u === word;
  }

  acceptKw(word) {
    if (this.isKw(word)) {
      this.pos += 1;
      return true;
    }
    return false;
  }

  expectKw(word) {
    if (!this.acceptKw(word)) this.fail(`Expected ${word}`);
  }

  isOp(op) {
    const token = this.peek();
    return !!token && token.t === 'op' && token.v === op;
  }

  acceptOp(op) {
    if (this.isOp(op)) {
      this.pos += 1;
      return true;
    }
    return false;
  }

  expectOp(op) {
    if (!this.acceptOp(op)) this.fail(`Expected '${op}'`);
  }

  identifier() {
    const token = this.next();
    if (!token || token.t !== 'id') this.fail('Expected a name');
    return token.v;
  }

  parseStatement() {
    let statement;
    if (this.isKw('SELECT')) statement = this.parseSelect();
    else if (this.isKw('INSERT') || this.isKw('REPLACE')) statement = this.parseInsert();
    else if (this.isKw('UPDATE')) statement = this.parseUpdate();
    else if (this.isKw('DELETE')) statement = this.parseDelete();
    else this.fail('Unsupported statement');
    this.acceptOp(';');
    if (this.pos < this.tokens.length) this.fail('Unexpected text after the statement');
    statement.paramCount = this.paramIndex;
    return statement;
  }

  parseSelect() {
    this.expectKw('SELECT');
    const columns = [];
    do {
      if (this.acceptOp('*')) {
        columns.push({ star: true });
      } else {
        const expr = this.parseExpr();
        let alias = null;
        if (this.acceptKw('AS')) alias = this.identifier();
        else if (this.peek()?.t === 'id' && !RESERVED.has(this.peek().u)) alias = this.identifier();
        columns.push({ expr, alias, name: alias ?? nameOf(expr) });
      }
    } while (this.acceptOp(','));
    this.expectKw('FROM');
    const table = this.identifier();
    const statement = { type: 'select', columns, table, where: null, groupBy: [], orderBy: [], limit: null, offset: null };
    if (this.acceptKw('WHERE')) statement.where = this.parseExpr();
    if (this.acceptKw('GROUP')) {
      this.expectKw('BY');
      do statement.groupBy.push(this.parseExpr()); while (this.acceptOp(','));
    }
    if (this.acceptKw('ORDER')) {
      this.expectKw('BY');
      do {
        const expr = this.parseExpr();
        let desc = false;
        if (this.acceptKw('DESC')) desc = true;
        else this.acceptKw('ASC');
        statement.orderBy.push({ expr, desc });
      } while (this.acceptOp(','));
    }
    if (this.acceptKw('LIMIT')) {
      statement.limit = this.parseExpr();
      if (this.acceptKw('OFFSET')) statement.offset = this.parseExpr();
    }
    return statement;
  }

  parseInsert() {
    let or = null;
    if (this.acceptKw('REPLACE')) {
      or = 'REPLACE';
    } else {
      this.expectKw('INSERT');
      if (this.acceptKw('OR')) {
        if (this.acceptKw('REPLACE')) or = 'REPLACE';
        else if (this.acceptKw('IGNORE')) or = 'IGNORE';
        else this.fail('Unsupported INSERT OR');
      }
    }
    this.expectKw('INTO');
    const table = this.identifier();
    this.expectOp('(');
    const columns = [];
    do columns.push(this.identifier()); while (this.acceptOp(','));
    this.expectOp(')');
    this.expectKw('VALUES');
    this.expectOp('(');
    const values = [];
    do values.push(this.parseExpr()); while (this.acceptOp(','));
    this.expectOp(')');
    if (values.length !== columns.length) this.fail('Column and value counts differ');
    let conflict = null;
    if (this.acceptKw('ON')) {
      this.expectKw('CONFLICT');
      const target = [];
      if (this.acceptOp('(')) {
        do target.push(this.identifier()); while (this.acceptOp(','));
        this.expectOp(')');
      }
      this.expectKw('DO');
      if (this.acceptKw('NOTHING')) {
        conflict = { target, action: 'nothing' };
      } else {
        this.expectKw('UPDATE');
        this.expectKw('SET');
        conflict = { target, action: 'update', set: this.parseAssignments(), where: null };
        if (this.acceptKw('WHERE')) conflict.where = this.parseExpr();
      }
    }
    return { type: 'insert', or, table, columns, values, conflict };
  }

  parseAssignments() {
    const set = [];
    do {
      const col = this.identifier();
      this.expectOp('=');
      set.push({ col, expr: this.parseExpr() });
    } while (this.acceptOp(','));
    return set;
  }

  parseUpdate() {
    this.expectKw('UPDATE');
    const table = this.identifier();
    this.expectKw('SET');
    const set = this.parseAssignments();
    let where = null;
    if (this.acceptKw('WHERE')) where = this.parseExpr();
    return { type: 'update', table, set, where };
  }

  parseDelete() {
    this.expectKw('DELETE');
    this.expectKw('FROM');
    const table = this.identifier();
    let where = null;
    if (this.acceptKw('WHERE')) where = this.parseExpr();
    return { type: 'delete', table, where };
  }

  // Expressions, lowest precedence first.
  parseExpr() {
    return this.parseOr();
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.acceptKw('OR')) left = { k: 'or', l: left, r: this.parseAnd() };
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.acceptKw('AND')) left = { k: 'and', l: left, r: this.parseNot() };
    return left;
  }

  parseNot() {
    if (this.acceptKw('NOT')) return { k: 'not', e: this.parseNot() };
    return this.parseEquality();
  }

  parseEquality() {
    let left = this.parseRelational();
    for (;;) {
      if (this.isOp('=') || this.isOp('==') || this.isOp('!=') || this.isOp('<>')) {
        const op = this.next().v;
        left = { k: 'cmp', op: op === '==' ? '=' : op === '<>' ? '!=' : op, l: left, r: this.parseRelational() };
        continue;
      }
      if (this.acceptKw('IS')) {
        const not = this.acceptKw('NOT');
        this.expectKw('NULL');
        left = { k: 'isnull', e: left, not };
        continue;
      }
      const not = this.isKw('NOT') && (this.isKw('IN', 1) || this.isKw('LIKE', 1) || this.isKw('BETWEEN', 1));
      if (not) this.pos += 1;
      if (this.acceptKw('IN')) {
        this.expectOp('(');
        const list = [];
        do list.push(this.parseExpr()); while (this.acceptOp(','));
        this.expectOp(')');
        left = { k: 'in', e: left, list, not };
        continue;
      }
      if (this.acceptKw('LIKE')) {
        left = { k: 'like', e: left, pat: this.parseRelational(), not };
        continue;
      }
      if (this.acceptKw('BETWEEN')) {
        const lo = this.parseRelational();
        this.expectKw('AND');
        left = { k: 'between', e: left, lo, hi: this.parseRelational(), not };
        continue;
      }
      if (not) this.fail('Expected IN, LIKE or BETWEEN after NOT');
      return left;
    }
  }

  parseRelational() {
    let left = this.parseAdditive();
    while (this.isOp('<') || this.isOp('<=') || this.isOp('>') || this.isOp('>=')) {
      const op = this.next().v;
      left = { k: 'cmp', op, l: left, r: this.parseAdditive() };
    }
    return left;
  }

  parseAdditive() {
    let left = this.parseMultiplicative();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.next().v;
      left = { k: 'arith', op, l: left, r: this.parseMultiplicative() };
    }
    return left;
  }

  parseMultiplicative() {
    let left = this.parseConcat();
    while (this.isOp('*') || this.isOp('/') || this.isOp('%')) {
      const op = this.next().v;
      left = { k: 'arith', op, l: left, r: this.parseConcat() };
    }
    return left;
  }

  parseConcat() {
    let left = this.parseUnary();
    while (this.acceptOp('||')) left = { k: 'concat', l: left, r: this.parseUnary() };
    return left;
  }

  parseUnary() {
    if (this.acceptOp('-')) return { k: 'neg', e: this.parseUnary() };
    if (this.acceptOp('+')) return this.parseUnary();
    return this.parsePrimary();
  }

  parsePrimary() {
    const token = this.next();
    if (!token) this.fail('Unexpected end of statement');
    if (token.t === 'param') {
      const i = this.paramIndex;
      this.paramIndex += 1;
      return { k: 'param', i };
    }
    if (token.t === 'str' || token.t === 'num') return { k: 'lit', v: token.v };
    if (token.t === 'op' && token.v === '(') {
      const inner = this.parseExpr();
      this.expectOp(')');
      return inner;
    }
    if (token.t === 'id') {
      if (!token.quoted && token.u === 'NULL') return { k: 'lit', v: null };
      if (this.acceptOp('(')) {
        const name = token.u;
        if (this.acceptOp('*')) {
          this.expectOp(')');
          return { k: 'fn', name, args: [], star: true };
        }
        const args = [];
        if (!this.isOp(')')) {
          do args.push(this.parseExpr()); while (this.acceptOp(','));
        }
        this.expectOp(')');
        return { k: 'fn', name, args, star: false };
      }
      if (this.acceptOp('.')) return { k: 'col', table: token.v, name: this.identifier() };
      return { k: 'col', table: null, name: token.v };
    }
    return this.fail(`Unexpected '${token.v}'`);
  }
}

function nameOf(expr) {
  if (expr.k === 'col') return expr.name;
  if (expr.k === 'fn') return `${expr.name}(${expr.star ? '*' : expr.args.map(nameOf).join(', ')})`;
  if (expr.k === 'lit') return String(expr.v);
  if (expr.k === 'param') return '?';
  return 'expr';
}

const parseCache = new Map();

/** The statement's syntax tree. Cached: the app issues the same few statements many times. */
export function parse(sql) {
  let statement = parseCache.get(sql);
  if (!statement) {
    statement = new Parser(sql).parseStatement();
    if (parseCache.size > 500) parseCache.clear();
    parseCache.set(sql, statement);
  }
  return statement;
}

// ---------------------------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------------------------

/** A value as SQLite would store it: booleans become 1 / 0 and undefined becomes NULL. */
export function bindValue(value) {
  if (value === undefined) return null;
  if (value === true) return 1;
  if (value === false) return 0;
  return value;
}

const isNumericString = (s) => typeof s === 'string' && s.trim() !== '' && Number.isFinite(Number(s));

/** -1, 0 or 1 for two non-NULL values. Numbers sort before text, as in SQLite. */
function compareValues(a, b) {
  if (typeof a === 'number' && typeof b === 'string' && isNumericString(b)) b = Number(b);
  else if (typeof b === 'number' && typeof a === 'string' && isNumericString(a)) a = Number(a);
  const ta = typeof a === 'number' ? 0 : 1;
  const tb = typeof b === 'number' ? 0 : 1;
  if (ta !== tb) return ta - tb;
  if (ta === 1) {
    a = String(a);
    b = String(b);
  }
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Sort order for ORDER BY: NULL first, then numbers, then text. */
function orderValues(a, b) {
  const an = a === null || a === undefined;
  const bn = b === null || b === undefined;
  if (an || bn) return an === bn ? 0 : an ? -1 : 1;
  return compareValues(a, b);
}

const truthy = (v) => v !== null && v !== undefined && v !== 0 && v !== '' && v !== '0' && Number(v) !== 0;
const isTrue = (v) => v !== null && v !== undefined && (typeof v === 'number' ? v !== 0 : isNumericString(v) ? Number(v) !== 0 : false);
const bool = (b) => (b ? 1 : 0);

function likeToRegExp(pattern) {
  let source = '';
  for (const ch of String(pattern)) {
    if (ch === '%') source += '[\\s\\S]*';
    else if (ch === '_') source += '[\\s\\S]';
    else source += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`, 'i');
}

function substr(value, start, length) {
  if (value === null || start === null) return null;
  const s = String(value);
  let from = Number(start);
  let len = length === undefined ? undefined : Number(length);
  if (from > 0) from -= 1;
  else if (from < 0) from = Math.max(s.length + from, 0);
  else if (len !== undefined) len -= 1; // substr(x, 0, n) yields n - 1 characters in SQLite
  if (len === undefined) return s.slice(from);
  if (len < 0) return '';
  return s.slice(from, from + len);
}

// ---------------------------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------------------------

function resolveColumn(expr, ctx) {
  if (expr.table && expr.table.toLowerCase() === 'excluded') {
    if (!ctx.excluded) throw new WebSqlError(`excluded.${expr.name} outside ON CONFLICT`);
    return ctx.excluded[expr.name] ?? null;
  }
  const { row, aliases, preferAlias } = ctx;
  if (preferAlias && aliases && expr.name in aliases) return aliases[expr.name];
  if (row && expr.name in row) return row[expr.name];
  if (aliases && expr.name in aliases) return aliases[expr.name];
  return null;
}

function aggregate(expr, ctx) {
  if (!ctx.group) throw new WebSqlError(`${expr.name}() used outside a group`);
  if (expr.name === 'COUNT' && expr.star) return ctx.group.length;
  const values = ctx.group
    .map((row) => evaluate(expr.args[0], { ...ctx, row, group: null }))
    .filter((v) => v !== null && v !== undefined);
  switch (expr.name) {
    case 'COUNT':
      return values.length;
    case 'SUM':
      return values.length ? values.reduce((s, v) => s + Number(v), 0) : null;
    case 'TOTAL':
      return values.reduce((s, v) => s + Number(v), 0);
    case 'AVG':
      return values.length ? values.reduce((s, v) => s + Number(v), 0) / values.length : null;
    case 'MIN':
      return values.length ? values.reduce((m, v) => (compareValues(v, m) < 0 ? v : m)) : null;
    case 'MAX':
      return values.length ? values.reduce((m, v) => (compareValues(v, m) > 0 ? v : m)) : null;
    default:
      throw new WebSqlError(`Unsupported aggregate ${expr.name}`);
  }
}

const isAggregateCall = (expr) =>
  expr.k === 'fn' && AGGREGATES.has(expr.name) && (expr.star || expr.args.length === 1);

function hasAggregate(expr) {
  if (!expr || typeof expr !== 'object') return false;
  if (isAggregateCall(expr)) return true;
  return ['l', 'r', 'e', 'lo', 'hi', 'pat'].some((key) => hasAggregate(expr[key]))
    || (Array.isArray(expr.list) && expr.list.some(hasAggregate))
    || (Array.isArray(expr.args) && expr.args.some(hasAggregate));
}

function callFunction(expr, ctx) {
  if (isAggregateCall(expr)) return aggregate(expr, ctx);
  const args = expr.args.map((a) => evaluate(a, ctx));
  switch (expr.name) {
    case 'SUBSTR':
    case 'SUBSTRING':
      return substr(args[0], args[1], args[2]);
    case 'LOWER':
      return args[0] === null ? null : String(args[0]).toLowerCase();
    case 'UPPER':
      return args[0] === null ? null : String(args[0]).toUpperCase();
    case 'LENGTH':
      return args[0] === null ? null : String(args[0]).length;
    case 'TRIM':
      return args[0] === null ? null : String(args[0]).trim();
    case 'ABS':
      return args[0] === null ? null : Math.abs(Number(args[0]));
    case 'COALESCE':
    case 'IFNULL':
      return args.find((v) => v !== null && v !== undefined) ?? null;
    case 'NULLIF':
      return args[0] !== null && args[1] !== null && compareValues(args[0], args[1]) === 0 ? null : args[0];
    case 'MIN':
    case 'MAX': {
      if (args.some((v) => v === null)) return null;
      const pick = expr.name === 'MIN' ? -1 : 1;
      return args.reduce((m, v) => (compareValues(v, m) * pick > 0 ? v : m));
    }
    default:
      throw new WebSqlError(`Unsupported function ${expr.name}()`);
  }
}

export function evaluate(expr, ctx) {
  switch (expr.k) {
    case 'lit':
      return expr.v;
    case 'param':
      if (expr.i >= ctx.params.length) throw new WebSqlError('Too few parameters bound');
      return bindValue(ctx.params[expr.i]);
    case 'col':
      return bindValue(resolveColumn(expr, ctx));
    case 'fn':
      return callFunction(expr, ctx);
    case 'neg': {
      const v = evaluate(expr.e, ctx);
      return v === null ? null : -Number(v);
    }
    case 'not': {
      const v = evaluate(expr.e, ctx);
      return v === null ? null : bool(!isTrue(v));
    }
    case 'and': {
      const l = evaluate(expr.l, ctx);
      if (l !== null && !isTrue(l)) return 0;
      const r = evaluate(expr.r, ctx);
      if (r !== null && !isTrue(r)) return 0;
      return l === null || r === null ? null : 1;
    }
    case 'or': {
      const l = evaluate(expr.l, ctx);
      if (l !== null && isTrue(l)) return 1;
      const r = evaluate(expr.r, ctx);
      if (r !== null && isTrue(r)) return 1;
      return l === null || r === null ? null : 0;
    }
    case 'cmp': {
      const l = evaluate(expr.l, ctx);
      const r = evaluate(expr.r, ctx);
      if (l === null || r === null) return null;
      const c = compareValues(l, r);
      switch (expr.op) {
        case '=': return bool(c === 0);
        case '!=': return bool(c !== 0);
        case '<': return bool(c < 0);
        case '<=': return bool(c <= 0);
        case '>': return bool(c > 0);
        default: return bool(c >= 0);
      }
    }
    case 'isnull': {
      const v = evaluate(expr.e, ctx);
      return bool((v === null) !== expr.not);
    }
    case 'in': {
      const v = evaluate(expr.e, ctx);
      if (v === null) return null;
      let sawNull = false;
      for (const item of expr.list) {
        const candidate = evaluate(item, ctx);
        if (candidate === null) sawNull = true;
        else if (compareValues(v, candidate) === 0) return bool(!expr.not);
      }
      return sawNull ? null : bool(expr.not);
    }
    case 'between': {
      const v = evaluate(expr.e, ctx);
      const lo = evaluate(expr.lo, ctx);
      const hi = evaluate(expr.hi, ctx);
      if (v === null || lo === null || hi === null) return null;
      const inside = compareValues(v, lo) >= 0 && compareValues(v, hi) <= 0;
      return bool(inside !== expr.not);
    }
    case 'like': {
      const v = evaluate(expr.e, ctx);
      const p = evaluate(expr.pat, ctx);
      if (v === null || p === null) return null;
      return bool(likeToRegExp(p).test(String(v)) !== expr.not);
    }
    case 'concat': {
      const l = evaluate(expr.l, ctx);
      const r = evaluate(expr.r, ctx);
      return l === null || r === null ? null : `${l}${r}`;
    }
    case 'arith': {
      const l = evaluate(expr.l, ctx);
      const r = evaluate(expr.r, ctx);
      if (l === null || r === null) return null;
      const a = Number(l);
      const b = Number(r);
      switch (expr.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? null : Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b;
        default: return b === 0 ? null : a % b;
      }
    }
    default:
      throw new WebSqlError(`Unsupported expression ${expr.k}`);
  }
}

const matches = (where, ctx) => !where || isTrue(evaluate(where, ctx));

// ---------------------------------------------------------------------------------------------
// Table definitions, read from the native schema's CREATE TABLE text
// ---------------------------------------------------------------------------------------------

/**
 * `{ columns, primaryKey, defaults }` for one `CREATE TABLE` statement. Only what the web
 * database needs: the column list (so a row has every column, NULL when unset), the primary key
 * (for ON CONFLICT / OR REPLACE / a duplicate insert), and each column's literal DEFAULT.
 */
export function tableDefinition(createSql) {
  const text = String(createSql).replace(/--[^\n]*/g, '');
  const open = text.indexOf('(');
  const close = text.lastIndexOf(')');
  const body = text.slice(open + 1, close);
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of body) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  const columns = [];
  const defaults = {};
  let primaryKey = null;
  // A table-level `PRIMARY KEY (a, b)` (import_continue, 080): the key is every column listed.
  let primaryKeys = null;
  for (const raw of parts) {
    const part = raw.trim();
    const composite = /^PRIMARY\s+KEY\s*\(([^)]*)\)/i.exec(part);
    if (composite) primaryKeys = composite[1].split(',').map((c) => c.trim()).filter(Boolean);
    if (!part || /^(FOREIGN|PRIMARY|UNIQUE|CHECK|CONSTRAINT)\b/i.test(part)) continue;
    const name = part.split(/\s+/)[0];
    columns.push(name);
    if (/PRIMARY\s+KEY/i.test(part)) primaryKey = name;
    const def = /DEFAULT\s+('(?:[^']|'')*'|-?\d+(?:\.\d+)?|NULL)/i.exec(part);
    if (def) {
      const v = def[1];
      defaults[name] = v.startsWith("'") ? v.slice(1, -1).replace(/''/g, "'") : /^NULL$/i.test(v) ? null : Number(v);
    }
  }
  return { columns, primaryKey, primaryKeys: primaryKeys ?? (primaryKey ? [primaryKey] : []), defaults };
}

// ---------------------------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------------------------

/**
 * Run one statement against `tables` (name -> array of row objects), changing it in place.
 *
 * @param {object} tables - the in-memory tables
 * @param {object} definitions - name -> tableDefinition(), for the tables the schema declares
 * @param {string} sql
 * @param {Array} params
 * @param {() => number} nextRowId - the `_id` for a new row
 * @returns {{rows?: object[], changes?: number, lastInsertRowId?: number, unknownTable?: string}}
 */
export function execute(tables, definitions, sql, params, nextRowId) {
  const statement = parse(sql);
  const bound = Array.isArray(params) ? params : params === undefined || params === null ? [] : [params];
  if (!tables[statement.table]) return { unknownTable: statement.table, rows: [], changes: 0, lastInsertRowId: 0 };
  const definition = definitions[statement.table] ?? { columns: [], primaryKey: null, defaults: {} };
  switch (statement.type) {
    case 'select':
      return { rows: runSelect(tables[statement.table], statement, bound) };
    case 'insert':
      return runInsert(tables, definition, statement, bound, nextRowId, sql);
    case 'update':
      return runUpdate(tables, statement, bound);
    default:
      return runDelete(tables, statement, bound);
  }
}

function runSelect(source, statement, params) {
  const baseCtx = { params };
  const filtered = source.filter((row) => matches(statement.where, { ...baseCtx, row }));
  const grouped = statement.groupBy.length > 0
    || statement.columns.some((c) => !c.star && hasAggregate(c.expr));

  const project = (row, group) => {
    const out = {};
    const ctx = { ...baseCtx, row, group };
    for (const column of statement.columns) {
      if (column.star) Object.assign(out, row ?? {});
      else out[column.name] = evaluate(column.expr, { ...ctx, aliases: out });
    }
    return out;
  };

  let results;
  if (grouped) {
    const groups = new Map();
    if (statement.groupBy.length === 0) {
      groups.set('', filtered);
    } else {
      for (const row of filtered) {
        // Group keys may name a select alias (`GROUP BY day` for `substr(date, 1, 10) AS day`).
        const aliases = project(row, [row]);
        const key = JSON.stringify(statement.groupBy.map((e) => evaluate(e, { ...baseCtx, row, aliases })));
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
      }
    }
    results = [...groups.values()].map((group) => ({ row: group[0] ?? null, group, out: project(group[0] ?? null, group) }));
  } else {
    results = filtered.map((row) => ({ row, group: null, out: project(row, null) }));
  }

  if (statement.orderBy.length > 0) {
    const keyed = results.map((r, index) => ({
      ...r,
      index,
      keys: statement.orderBy.map((o) =>
        evaluate(o.expr, { ...baseCtx, row: r.row, group: r.group, aliases: r.out, preferAlias: true })),
    }));
    keyed.sort((a, b) => {
      for (let i = 0; i < statement.orderBy.length; i += 1) {
        const c = orderValues(a.keys[i], b.keys[i]);
        if (c !== 0) return statement.orderBy[i].desc ? -c : c;
      }
      return a.index - b.index;
    });
    results = keyed;
  }

  let out = results.map((r) => r.out);
  if (statement.limit) {
    const offset = statement.offset ? Number(evaluate(statement.offset, baseCtx)) || 0 : 0;
    const limit = Number(evaluate(statement.limit, baseCtx));
    out = out.slice(Math.max(offset, 0), limit < 0 ? undefined : Math.max(offset, 0) + limit);
  }
  return out;
}

function runInsert(tables, definition, statement, params, nextRowId, sql) {
  const rows = tables[statement.table];
  const row = { _id: nextRowId() };
  for (const column of definition.columns) {
    row[column] = column in definition.defaults ? definition.defaults[column] : null;
  }
  statement.columns.forEach((column, i) => {
    row[column] = evaluate(statement.values[i], { params, row: null });
  });

  const keys = statement.conflict?.target?.length
    ? statement.conflict.target
    : definition.primaryKeys ?? (definition.primaryKey ? [definition.primaryKey] : []);
  const existingIndex = keys.length === 0 || keys.some((k) => row[k] === null || row[k] === undefined)
    ? -1
    : rows.findIndex((candidate) => keys.every((k) => candidate[k] !== null && candidate[k] !== undefined
      && compareValues(candidate[k], row[k]) === 0));

  if (existingIndex >= 0) {
    if (statement.conflict?.action === 'update') {
      const existing = rows[existingIndex];
      const ctx = { params, row: existing, excluded: row };
      if (!matches(statement.conflict.where, ctx)) return { changes: 0, lastInsertRowId: 0 };
      const updates = statement.conflict.set.map((s) => [s.col, evaluate(s.expr, ctx)]);
      const next = { ...existing };
      updates.forEach(([col, value]) => { next[col] = value; });
      rows[existingIndex] = next;
      return { changes: 1, lastInsertRowId: existing._id };
    }
    if (statement.conflict?.action === 'nothing' || statement.or === 'IGNORE') {
      return { changes: 0, lastInsertRowId: 0 };
    }
    if (statement.or === 'REPLACE') {
      rows.splice(existingIndex, 1);
      rows.push(row);
      return { changes: 1, lastInsertRowId: row._id };
    }
    throw new WebSqlError(`UNIQUE constraint failed: ${statement.table}.${keys.join(', ')}`, sql);
  }

  rows.push(row);
  return { changes: 1, lastInsertRowId: row._id };
}

function runUpdate(tables, statement, params) {
  let changes = 0;
  tables[statement.table] = tables[statement.table].map((row) => {
    const ctx = { params, row };
    if (!matches(statement.where, ctx)) return row;
    changes += 1;
    // Every right-hand side reads the row as it was, as in SQL.
    const updates = statement.set.map((s) => [s.col, evaluate(s.expr, ctx)]);
    const next = { ...row };
    updates.forEach(([col, value]) => { next[col] = value; });
    return next;
  });
  return { changes };
}

function runDelete(tables, statement, params) {
  const before = tables[statement.table].length;
  tables[statement.table] = tables[statement.table].filter((row) => !matches(statement.where, { params, row }));
  return { changes: before - tables[statement.table].length };
}

// Kept for tests that want the truth table without a database.
export const __internal = { tokenize, compareValues, truthy, likeToRegExp, substr };
