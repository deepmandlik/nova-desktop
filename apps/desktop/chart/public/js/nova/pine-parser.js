// Pine Script parser, written for Nova (no third-party Pine code): text → a small syntax tree.
// Covers the everyday language of versions 4 to 6; what it doesn't know, it names with its line number.

export class PineError extends Error {
  constructor(message, line = null) { super(message); this.name = 'Pine'; this.line = line; }
}

/** Is this Pine rather than the editor's own JavaScript? */
export const isPine = (code) => /^\s*\/\/\s*@version\s*=\s*\d/m.test(code)
  || /^\s*study\s*\(/m.test(code) || /^\s*(indicator|strategy)\s*\([^{\n]*\b(overlay|shorttitle)\s*=/m.test(code);

const OPS = ['=>', ':=', '+=', '-=', '*=', '/=', '%=', '==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '<', '>', '=', '?', ':', ',', '.', '(', ')', '[', ']'];
const CONTINUES = new Set(['+', '-', '*', '/', '%', '==', '!=', '<', '>', '<=', '>=', '?', ':', ',', '=', ':=', 'and', 'or', 'not', '+=', '-=', '*=', '/=', '.']);
const LEADS = new Set(['+', '*', '/', '%', '==', '!=', '<', '>', '<=', '>=', '?', ':', ',', 'and', 'or', '.']);
const OPENERS = new Set(['if', 'for', 'while', 'switch', 'else', 'type']);

function lexLine(src, line) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') break;
    if (c === '"' || c === "'") {
      let s = '', j = i + 1;
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\' && j + 1 < src.length) { j++; s += src[j] === 'n' ? '\n' : src[j] === 't' ? '\t' : src[j]; } else s += src[j];
        j++;
      }
      if (j >= src.length) throw new PineError('This text is missing its closing quote.', line);
      out.push({ t: 'str', v: s, line }); i = j + 1; continue;
    }
    let m = /^#[0-9a-fA-F]{8}|^#[0-9a-fA-F]{6}/.exec(src.slice(i, i + 9));
    if (m) { out.push({ t: 'color', v: m[0], line }); i += m[0].length; continue; }
    m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
    if (m) { out.push({ t: 'num', v: Number(m[0]), int: /^\d+$/.test(m[0]), line }); i += m[0].length; continue; }
    m = /^[A-Za-z_]\w*/.exec(src.slice(i));
    if (m) { out.push({ t: 'id', v: m[0], line }); i += m[0].length; continue; }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new PineError(`Nova can't read "${c}" here.`, line);
    out.push({ t: 'op', v: op, line }); i += op.length;
  }
  return out;
}

export function lex(code) {
  const toks = [], stack = [0];
  let depth = 0, logical = [];
  const last = () => logical[logical.length - 1];
  const opener = () => {
    if (!logical.length) return false;
    if (OPENERS.has(logical[0].v) && logical[0].t === 'id') return true;
    if (last().v === '=>' && last().t === 'op') return true;
    return logical.some((k, i) => k.t === 'op' && (k.v === '=' || k.v === ':=' || k.v === '=>') && logical[i + 1]?.t === 'id' && ['if', 'switch', 'for', 'while'].includes(logical[i + 1].v));
  };
  String(code).replace(/\r/g, '').split('\n').forEach((raw, k) => {
    const line = k + 1, part = lexLine(raw, line);
    if (!part.length) return;
    let indent = 0;
    for (const c of raw) { if (c === ' ') indent++; else if (c === '\t') indent += 4 - (indent % 4); else break; }
    const first = part[0], prev = last(), top = stack[stack.length - 1];
    const joins = depth > 0 || (prev && prev.t !== 'str' && CONTINUES.has(prev.v))
      || (logical.length && first.t !== 'str' && LEADS.has(first.v) && !(first.v === '.' )) || (logical.length && indent > top && !opener());
    if (!joins) {
      if (logical.length) toks.push({ t: 'nl', line: prev.line });
      const opened = opener();
      logical = [];
      if (indent > top) {
        if (!opened) throw new PineError('This line is indented more than the one above it.', line);
        stack.push(indent); toks.push({ t: 'indent', line });
      } else {
        while (indent < stack[stack.length - 1]) { stack.pop(); toks.push({ t: 'dedent', line }); }
        if (indent !== stack[stack.length - 1]) stack[stack.length - 1] = indent;
      }
    }
    for (const x of part) {
      if (x.t === 'op') { if (x.v === '(' || x.v === '[') depth++; else if (x.v === ')' || x.v === ']') depth--; }
      if (depth < 0) throw new PineError('There is a closing bracket with no opening one.', line);
      toks.push(x); logical.push(x);
    }
  });
  const end = last()?.line ?? 1;
  if (depth > 0) throw new PineError('A bracket is never closed.', end);
  toks.push({ t: 'nl', line: end });
  while (stack.length > 1) { stack.pop(); toks.push({ t: 'dedent', line: end }); }
  toks.push({ t: 'eof', line: end });
  return toks;
}

const QUAL = new Set(['const', 'simple', 'series', 'input']);
const BIN = [['or'], ['and'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];
const ASSIGN = new Set([':=', '+=', '-=', '*=', '/=', '%=']);

export function parse(code) {
  const T = lex(code);
  let p = 0;
  const at = (o = 0) => T[Math.min(p + o, T.length - 1)];
  const isOp = (v, o = 0) => at(o).t === 'op' && at(o).v === v;
  const isId = (v, o = 0) => at(o).t === 'id' && (v === undefined || at(o).v === v);
  const show = (x) => (x.t === 'nl' || x.t === 'eof' ? 'the end of the line' : x.t === 'indent' || x.t === 'dedent' ? 'this indentation' : `"${x.v}"`);
  const fail = (m, x = at()) => { throw new PineError(m || `Nova didn't expect ${show(x)} here.`, x.line); };
  const eat = (v) => { if (!isOp(v)) fail(`Nova expected "${v}" but found ${show(at())}.`); return T[p++]; };
  const name = () => { if (at().t !== 'id') fail(`Nova expected a name but found ${show(at())}.`); return T[p++].v; };

  /** Length in tokens of a type at offset o (float, array<float>, float[], chart.point), or 0. */
  const typeLen = (o) => {
    if (at(o).t !== 'id') return 0;
    let k = o + 1;
    while (isOp('.', k) && at(k + 1).t === 'id') k += 2;
    if (isOp('<', k)) { let d = 0; do { if (isOp('<', k)) d++; else if (isOp('>', k)) d--; else if (at(k).t !== 'id' && !isOp(',', k) && !isOp('.', k)) return 0; k++; } while (d > 0); }
    if (isOp('[', k) && isOp(']', k + 1)) k += 2;
    return k - o;
  };
  const declAt = () => { // [qualifier] [type] name =
    if (OPENERS.has(at().v) || isId('not')) return -1;
    let o = 0;
    while (at(o).t === 'id' && QUAL.has(at(o).v) && at(o + 1).t === 'id') o++;
    const n = typeLen(o);
    if (n && at(o + n).t === 'id' && isOp('=', o + n + 1)) return o + n;
    if (at(o).t === 'id' && isOp('=', o + 1)) return o;
    return -1;
  };
  const funcAt = () => {
    let o = isId('method') || isId('export') ? 1 : 0;
    if (o && at(1).t === 'id' && at(1).v === 'method') o = 2;
    if (at(o).t !== 'id' || !isOp('(', o + 1)) return -1;
    let d = 0, k = o + 1;
    for (; at(k).t !== 'eof'; k++) { if (isOp('(', k)) d++; else if (isOp(')', k) && --d === 0) break; else if (at(k).t === 'nl') return -1; }
    return isOp('=>', k + 1) ? o : -1;
  };

  function block() {
    if (at().t === 'nl') {
      p++;
      if (at().t !== 'indent') fail('Nova expected an indented block here.');
      p++;
      const body = [];
      while (at().t !== 'dedent' && at().t !== 'eof') body.push(...statement());
      if (at().t === 'dedent') p++;
      return body;
    }
    return line();
  }
  function line() {
    const out = [simple()];
    while (isOp(',')) { p++; out.push(simple()); }
    if (at().t === 'nl') p++; else if (at().t !== 'dedent' && at().t !== 'eof' && !ended) fail();
    ended = false;
    return out;
  }
  let ended = false; // the last expression closed its own block, so there is no newline left to read

  function statement() {
    const x = at();
    if (x.t === 'nl') { p++; return []; }
    if (isId('import') || isId('library') || isId('enum')) fail(`Nova can't run "${x.v}" yet.`);
    if (isId('type') && at(1).t === 'id' && at(2).t === 'nl') return [typeDef()];
    const f = funcAt();
    if (f >= 0) {
      p += f;
      const id = name(); eat('(');
      const params = [];
      while (!isOp(')')) {
        let n = null;
        while (at().t === 'id' || isOp('<') || isOp('>') || isOp('[') || isOp(']') || isOp('.')) { if (at().t === 'id') n = at().v; p++; }
        if (!n) fail();
        let def = null;
        if (isOp('=')) { p++; def = expr(); }
        params.push({ name: n, def });
        if (!isOp(')')) eat(',');
      }
      eat(')'); eat('=>');
      return [{ k: 'func', name: id, params, body: block(), line: x.line }];
    }
    return line();
  }
  function typeDef() {
    const l = at().line; p++;
    const id = name(), fields = []; p++;
    if (at().t !== 'indent') fail('Nova expected the fields of this type here.');
    p++;
    while (at().t !== 'dedent' && at().t !== 'eof') {
      if (at().t === 'nl') { p++; continue; }
      while (QUAL.has(at().v) || at().v === 'varip') p++;
      p += typeLen(0);
      const n = name(); let def = null;
      if (isOp('=')) { p++; def = expr(); }
      fields.push({ name: n, def });
      if (at().t === 'nl') p++;
    }
    p++;
    return { k: 'type', name: id, fields, line: l };
  }
  function simple() {
    const x = at();
    if (isId('break') || isId('continue')) { p++; return { k: x.v, line: x.line }; }
    if (isOp('[')) { // [a, b] = f()
      let k = 1; while (!isOp(']', k) && at(k).t !== 'nl') k++;
      if (isOp('=', k + 1)) {
        p++; const names = [];
        while (!isOp(']')) { names.push(name()); if (isOp(',')) p++; }
        p += 2;
        return { k: 'tuple', names, e: expr(), line: x.line };
      }
    }
    let persist = false;
    if ((isId('var') || isId('varip')) && at(1).t === 'id') { persist = true; p++; }
    const d = declAt();
    if (d >= 0) { p += d; const n = name(); eat('='); return { k: 'decl', name: n, persist, e: expr(), line: x.line }; }
    if (persist) fail();
    const e = expr();
    if (at().t === 'op' && ASSIGN.has(at().v)) {
      const op = T[p++].v;
      if (e.k !== 'id' && e.k !== 'member') fail('Only a variable can be changed.', x);
      const v = expr();
      return { k: 'set', to: e, e: op === ':=' ? v : { k: 'bin', op: op[0], a: e, b: v, line: x.line }, line: x.line };
    }
    return { k: 'expr', e, line: x.line };
  }

  function expr() {
    if (isId('if')) return ifExpr();
    if (isId('switch')) return switchExpr();
    if (isId('for')) return forExpr();
    if (isId('while')) { const l = T[p++].line, c = ternary(), body = block(); ended = true; return { k: 'while', c, body, line: l }; }
    return ternary();
  }
  function ifExpr() {
    const l = T[p++].line, c = ternary(), then = block();
    let other = null;
    if (isId('else')) { p++; other = isId('if') ? [{ k: 'expr', e: ifExpr(), line: at().line }] : block(); }
    ended = true;
    return { k: 'if', c, then, other, line: l };
  }
  function switchExpr() {
    const l = T[p++].line, on = at().t === 'nl' ? null : ternary(), cases = [];
    p++;
    if (at().t !== 'indent') fail('Nova expected the cases of this switch here.');
    p++;
    while (at().t !== 'dedent' && at().t !== 'eof') {
      const c = isOp('=>') ? null : ternary();
      eat('=>');
      cases.push({ c, body: block() });
    }
    p++; ended = true;
    return { k: 'switch', on, cases, line: l };
  }
  function forExpr() {
    const l = T[p++].line;
    if (isOp('[')) { p++; const i = name(); eat(','); const v = name(); eat(']'); if (!isId('in')) fail(); p++; const a = ternary(), body = block(); ended = true; return { k: 'forin', i, v, a, body, line: l }; }
    const v = name();
    if (isId('in')) { p++; const a = ternary(), body = block(); ended = true; return { k: 'forin', i: null, v, a, body, line: l }; }
    eat('='); const from = ternary(); if (!isId('to')) fail('Nova expected "to" here.'); p++;
    const to = ternary(); let by = null; if (isId('by')) { p++; by = ternary(); }
    const body = block(); ended = true;
    return { k: 'for', v, from, to, by, body, line: l };
  }
  function ternary() {
    const c = binary(0);
    if (!isOp('?')) return c;
    const l = T[p++].line, a = expr(); eat(':');
    return { k: 'cond', c, a, b: expr(), line: l };
  }
  function binary(level) {
    if (level === BIN.length) return unary();
    let a = binary(level + 1);
    while ((at().t === 'op' || at().t === 'id') && BIN[level].includes(at().v)) { const o = T[p++]; a = { k: 'bin', op: o.v, a, b: binary(level + 1), line: o.line }; }
    return a;
  }
  function unary() {
    const x = at();
    if (isId('not')) { p++; return { k: 'not', a: unary(), line: x.line }; }
    if (isOp('-')) { p++; return { k: 'neg', a: unary(), line: x.line }; }
    if (isOp('+')) { p++; return unary(); }
    return postfix();
  }
  /** Tokens in the <types> of array.new<float>(), or 0. */
  const generic = () => { let k = 1; while (at(k).t === 'id' || isOp(',', k) || isOp('.', k)) k++; return k > 1 && isOp('>', k) && isOp('(', k + 1) ? k + 1 : 0; };
  function args() {
    const out = [];
    eat('(');
    while (!isOp(')')) {
      let n = null;
      if (at().t === 'id' && isOp('=', 1)) { n = at().v; p += 2; }
      out.push({ n, e: expr() });
      if (!isOp(')')) eat(',');
    }
    p++;
    return out;
  }
  function postfix() {
    const x = at();
    let e;
    if (x.t === 'num') { p++; e = { k: 'lit', v: x.v, int: x.int }; } else if (x.t === 'str' || x.t === 'color') { p++; e = { k: 'lit', v: x.v }; } else if (isOp('(')) { p++; e = expr(); eat(')'); } else if (isOp('[')) {
      p++; const items = []; while (!isOp(']')) { items.push(expr()); if (!isOp(']')) eat(','); } p++;
      e = { k: 'list', items, line: x.line };
    } else if (x.t === 'id') { p++; e = x.v === 'true' || x.v === 'false' ? { k: 'lit', v: x.v === 'true' } : { k: 'id', name: x.v, line: x.line }; } else fail();
    for (;;) {
      if (isOp('.')) { p++; e = { k: 'member', o: e, name: name(), line: x.line }; } else if (isOp('<') && e.k === 'member' && e.name === 'new' && generic()) p += generic(); else if (isOp('(')) e = { k: 'call', f: e, args: args(), line: x.line };
      else if (isOp('[')) { p++; const n = expr(); eat(']'); e = { k: 'hist', e, n, line: x.line }; } else return e;
    }
  }

  const body = [];
  while (at().t !== 'eof') body.push(...statement());
  const v = /\/\/\s*@version\s*=\s*(\d+)/.exec(code);
  return { body, version: v ? Number(v[1]) : 4 };
}
