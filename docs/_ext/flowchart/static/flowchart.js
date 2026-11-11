/* flowchart directive: pseudocode -> interactive flowchart
 * Parts: 1 expressions, 2 pseudocode parser, 3 shapes + layout, 4 interpreter, 5 widget UI
 */
(function (root) {
  'use strict';

  var FONT_FAMILY = 'Arial, Helvetica, sans-serif';
  var FONT_SIZE = 14;
  var LINE_H = 18;
  var GAP = 30;
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* ------------------------------------------------------------------
   * 1. Expressions
   * ------------------------------------------------------------------ */
  var TOKEN_RE = /\s*(?:(\d+\.\d+|\d+|\.\d+)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|“[^”]*”)|([A-Za-z_]\w*)|(<=|>=|<>|!=|==|[=<>+\-*\/^(),≠≤≥×÷%]))/y;
  var WORD_OPS = { AND: 1, OR: 1, NOT: 1, MOD: 1, DIV: 1, TRUE: 1, FALSE: 1 };

  function tokenize(text) {
    var out = [], m;
    TOKEN_RE.lastIndex = 0;
    var pos = 0;
    while (pos < text.length) {
      if (/^\s*$/.test(text.slice(pos))) break;
      TOKEN_RE.lastIndex = pos;
      m = TOKEN_RE.exec(text);
      if (!m) throw new Error('Cannot read: ' + text.slice(pos));
      pos = TOKEN_RE.lastIndex;
      if (m[1] !== undefined) out.push({ t: 'num', v: parseFloat(m[1]) });
      else if (m[2] !== undefined) out.push({ t: 'str', v: m[2].slice(1, -1) });
      else if (m[3] !== undefined) {
        var up = m[3].toUpperCase();
        if (WORD_OPS[up]) out.push({ t: 'op', v: up });
        else out.push({ t: 'id', v: m[3] });
      } else out.push({ t: 'op', v: m[4] });
    }
    return out;
  }

  function parseExpr(text) {
    var toks = tokenize(text), i = 0;
    function peek(v) { return i < toks.length && toks[i].t === 'op' && toks[i].v === v; }
    function peekAny(list) { return i < toks.length && toks[i].t === 'op' && list.indexOf(toks[i].v) >= 0; }
    function orE() { var a = andE(); while (peek('OR')) { i++; a = { k: 'bin', op: 'OR', a: a, b: andE() }; } return a; }
    function andE() { var a = notE(); while (peek('AND')) { i++; a = { k: 'bin', op: 'AND', a: a, b: notE() }; } return a; }
    function notE() { if (peek('NOT')) { i++; return { k: 'un', op: 'NOT', a: notE() }; } return cmpE(); }
    function cmpE() {
      var a = addE();
      if (peekAny(['=', '==', '≠', '<>', '!=', '<', '>', '<=', '>=', '≤', '≥'])) {
        var op = toks[i++].v;
        a = { k: 'bin', op: op, a: a, b: addE() };
      }
      return a;
    }
    function addE() { var a = mulE(); while (peekAny(['+', '-'])) { var op = toks[i++].v; a = { k: 'bin', op: op, a: a, b: mulE() }; } return a; }
    function mulE() { var a = unE(); while (peekAny(['*', '×', '/', '÷', 'MOD', 'DIV', '%'])) { var op = toks[i++].v; a = { k: 'bin', op: op, a: a, b: unE() }; } return a; }
    function unE() { if (peek('-')) { i++; return { k: 'un', op: '-', a: unE() }; } return powE(); }
    function powE() { var a = prim(); if (peek('^')) { i++; a = { k: 'bin', op: '^', a: a, b: unE() }; } return a; }
    function prim() {
      var t = toks[i];
      if (!t) throw new Error('Unexpected end');
      if (t.t === 'num') { i++; return { k: 'lit', v: t.v }; }
      if (t.t === 'str') { i++; return { k: 'lit', v: t.v }; }
      if (t.t === 'op' && (t.v === 'TRUE' || t.v === 'FALSE')) { i++; return { k: 'lit', v: t.v === 'TRUE' }; }
      if (t.t === 'id') {
        i++;
        if (peek('(')) {
          i++;
          var args = [];
          if (!peek(')')) { args.push(orE()); while (peek(',')) { i++; args.push(orE()); } }
          if (!peek(')')) throw new Error('Missing )');
          i++;
          return { k: 'call', n: t.v, args: args };
        }
        return { k: 'var', n: t.v };
      }
      if (peek('(')) { i++; var e = orE(); if (!peek(')')) throw new Error('Missing )'); i++; return e; }
      throw new Error('Unexpected ' + t.v);
    }
    var e = orE();
    if (i < toks.length) throw new Error('Unexpected ' + toks[i].v);
    return e;
  }

  function tryExpr(text) { try { return parseExpr(text); } catch (err) { return null; } }

  function fmt(v) {
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'number') return String(parseFloat(v.toFixed(10)));
    return String(v);
  }
  function show(v) { return typeof v === 'string' ? '"' + v + '"' : fmt(v); }

  function num(v, op) {
    if (typeof v !== 'number') throw new Error('Cannot use ' + op + ' with ' + show(v) + ' (it is not a number)');
    return v;
  }
  function truthy(v, what) {
    if (typeof v !== 'boolean') throw new Error((what || 'The condition') + ' must be TRUE or FALSE, but it is ' + show(v));
    return v;
  }
  var FUNCS = {
    str: function (a) { return fmt(a); },
    int: function (a) { var n = Math.trunc(Number(a)); if (isNaN(n)) throw new Error('int() needs a number'); return n; },
    float: function (a) { var n = Number(a); if (isNaN(n)) throw new Error('float() needs a number'); return n; },
    abs: function (a) { return Math.abs(num(a, 'abs')); },
    sqrt: function (a) { return Math.sqrt(num(a, 'sqrt')); },
    round: function (a, d) { var p = Math.pow(10, d || 0); return Math.round(num(a, 'round') * p) / p; },
    len: function (a) { return String(a).length; },
    upper: function (a) { return String(a).toUpperCase(); },
    lower: function (a) { return String(a).toLowerCase(); },
    max: function () { return Math.max.apply(null, arguments); },
    min: function () { return Math.min.apply(null, arguments); }
  };

  function valuesEqual(a, b) { return a === b; }

  function evalExpr(e, vars) {
    switch (e.k) {
      case 'lit': return e.v;
      case 'var':
        if (!Object.prototype.hasOwnProperty.call(vars, e.n)) throw new Error('The variable ' + e.n + ' has no value yet');
        return vars[e.n];
      case 'call':
        var f = FUNCS[e.n.toLowerCase()];
        if (!f) throw new Error('Unknown function ' + e.n + '()');
        return f.apply(null, e.args.map(function (a) { return evalExpr(a, vars); }));
      case 'un':
        var u = evalExpr(e.a, vars);
        return e.op === 'NOT' ? !truthy(u, 'NOT') : -num(u, '-');
      case 'bin':
        if (e.op === 'AND') return truthy(evalExpr(e.a, vars), 'AND') && truthy(evalExpr(e.b, vars), 'AND');
        if (e.op === 'OR') return truthy(evalExpr(e.a, vars), 'OR') || truthy(evalExpr(e.b, vars), 'OR');
        var a = evalExpr(e.a, vars), b = evalExpr(e.b, vars);
        switch (e.op) {
          case '+': return (typeof a === 'string' || typeof b === 'string') ? fmt(a) + fmt(b) : num(a, '+') + num(b, '+');
          case '-': return num(a, '-') - num(b, '-');
          case '*': case '×': return num(a, '*') * num(b, '*');
          case '/': case '÷':
            if (num(b, '/') === 0) throw new Error('Cannot divide by zero');
            return num(a, '/') / b;
          case 'DIV':
            if (num(b, 'DIV') === 0) throw new Error('Cannot divide by zero');
            return Math.floor(num(a, 'DIV') / b);
          case 'MOD': case '%':
            if (num(b, 'MOD') === 0) throw new Error('Cannot divide by zero');
            return ((num(a, 'MOD') % b) + b) % b;
          case '^': return Math.pow(num(a, '^'), num(b, '^'));
          case '=': case '==': return valuesEqual(a, b);
          case '≠': case '<>': case '!=': return !valuesEqual(a, b);
        }
        if (typeof a !== typeof b) throw new Error('Cannot compare ' + show(a) + ' with ' + show(b));
        switch (e.op) {
          case '<': return a < b;
          case '>': return a > b;
          case '<=': case '≤': return a <= b;
          case '>=': case '≥': return a >= b;
        }
    }
    throw new Error('Cannot work out this expression');
  }

  function parseInputValue(text) {
    var t = text.trim();
    if (/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return parseFloat(t);
    if (/^true$/i.test(t)) return true;
    if (/^false$/i.test(t)) return false;
    var m = /^"(.*)"$/.exec(t);
    return m ? m[1] : t;
  }

  /* ------------------------------------------------------------------
   * 2. Pseudocode parser
   * ------------------------------------------------------------------ */
  var RE = {
    header: /^(ALGORITHM|PROGRAM|MAIN PROGRAM)\b/,
    start: /^(BEGIN|START)$/,
    end: /^(END|STOP|END PROGRAM)$/,
    ifThen: /^IF\s+(.+?)(?:\s+THEN)?$/,
    elseif: /^(?:ELSEIF|ELSE\s+IF|ELIF)\s+(.+?)(?:\s+THEN)?$/,
    els: /^ELSE$/,
    endif: /^(ENDIF|END\s+IF)$/,
    whil: /^WHILE\s+(.+?)(?:\s+DO)?$/,
    endwhile: /^(ENDWHILE|END\s+WHILE)$/,
    repeat: /^REPEAT$/,
    until: /^UNTIL\s+(.+)$/,
    doo: /^DO$/,
    forr: /^FOR\s+([A-Za-z_]\w*)\s*(?:←|<-|=)\s*(.+?)\s+TO\s+(.+?)(?:\s+STEP\s+(.+))?$/,
    endfor: /^(NEXT(\s+\w+)?|ENDFOR|END\s+FOR)$/,
    caseOf: /^CASE\s+(.+?)\s+OF$/,
    endcase: /^(ENDCASE|END\s+CASE)$/,
    label: /^(.*\S)\s*:$/,
    inputTo: /^([A-Za-z_]\w*)\s*(?:←|<-)\s*(INPUT|GET)\b\s*(.*)$/,
    input: /^(INPUT|GET|READ)\s+(.+)$/,
    output: /^(PRINT|OUTPUT|DISPLAY|WRITE|SHOW)\s+(.+)$/,
    assign: /^([A-Za-z_]\w*)\s*(←|<-|=)\s*(.+)$/
  };
  var CLOSER = /^(ELSEIF\b|ELSE\s+IF\b|ELIF\b|ELSE$|ENDIF$|END\s+IF$|ENDWHILE$|END\s+WHILE$|UNTIL\b|NEXT\b|ENDFOR$|END\s+FOR$|ENDCASE$|END\s+CASE$)/;

  function splitComment(line) {
    var inStr = null;
    for (var i = 0; i < line.length - 1; i++) {
      var c = line[i];
      if (inStr) { if (c === inStr) inStr = null; }
      else if (c === '"' || c === "'") inStr = c;
      else if (c === '/' && line[i + 1] === '/') return [line.slice(0, i).replace(/\s+$/, ''), line.slice(i + 2).trim()];
    }
    return [line, null];
  }

  function splitTop(text) {
    var parts = [], depth = 0, inStr = null, cur = '';
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inStr) { if (c === inStr) inStr = null; cur += c; continue; }
      if (c === '"' || c === "'") { inStr = c; cur += c; continue; }
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; continue; }
      cur += c;
    }
    parts.push(cur.trim());
    return parts;
  }

  function stripParens(t) {
    t = t.trim();
    if (t[0] !== '(' || t[t.length - 1] !== ')') return t;
    var depth = 0;
    for (var i = 0; i < t.length; i++) {
      if (t[i] === '(') depth++;
      if (t[i] === ')') { depth--; if (depth === 0 && i < t.length - 1) return t; }
    }
    return t.slice(1, -1).trim();
  }

  function parseProgram(src) {
    var raw = src.replace(/\t/g, '    ').split(/\r?\n/);
    while (raw.length && !raw[0].trim()) raw.shift();
    while (raw.length && !raw[raw.length - 1].trim()) raw.pop();
    var minIndent = Infinity;
    raw.forEach(function (l) { if (l.trim()) minIndent = Math.min(minIndent, l.match(/^ */)[0].length); });
    if (!isFinite(minIndent)) minIndent = 0;
    var L = raw.map(function (l, idx) {
      var sc = splitComment(l.slice(minIndent));
      return { n: idx, text: sc[0], label: sc[1], indent: sc[0].match(/^ */)[0].length, code: sc[0].trim() };
    });
    var prog = { lines: L, body: [], runnable: true, badLine: null, name: null };
    var p = 0;

    function bad(ln) { if (prog.runnable) { prog.runnable = false; prog.badLine = ln.n; } }
    function cond(text, ln) {
      var t = stripParens(text);
      var e = tryExpr(t);
      if (!e) bad(ln);
      return { text: t, expr: e };
    }

    function block(stop) {
      var out = [];
      while (p < L.length) {
        var ln = L[p];
        if (!ln.code) { p++; continue; }
        if (stop && stop(ln)) break;
        if (CLOSER.test(ln.code)) { p++; continue; } // stray closer: ignore
        out.push(statement(ln));
      }
      return out;
    }

    function statement(ln) {
      var c = ln.code, m;
      if (RE.header.test(c)) { p++; prog.name = c.replace(RE.header, '').trim(); return { t: 'header', line: ln.n }; }
      if (RE.start.test(c)) { p++; return { t: 'start', line: ln.n }; }
      if (RE.end.test(c)) { p++; return { t: 'end', line: ln.n }; }
      if (RE.caseOf.test(c)) return parseCase(ln);
      if ((m = RE.ifThen.exec(c))) return parseIf(ln, m[1]);
      if ((m = RE.whil.exec(c))) {
        p++;
        var w = { t: 'while', line: ln.n, cond: cond(m[1], ln), label: ln.label };
        w.body = block(function (l) { return RE.endwhile.test(l.code); });
        if (p < L.length) { w.endLine = L[p].n; p++; }
        return w;
      }
      if (RE.repeat.test(c) || RE.doo.test(c)) {
        var isDo = RE.doo.test(c);
        p++;
        var r = { t: 'post', kind: isDo ? 'dowhile' : 'until', line: ln.n };
        r.body = block(isDo
          ? function (l) { return /^WHILE\b/.test(l.code) && l.indent <= ln.indent; }
          : function (l) { return RE.until.test(l.code); });
        if (p < L.length) {
          var cl = L[p];
          var cm = isDo ? RE.whil.exec(cl.code) : RE.until.exec(cl.code);
          r.cond = cond(cm[1], cl); r.condLine = cl.n; r.label = cl.label; p++;
        } else { r.cond = { text: '?', expr: null }; r.condLine = ln.n; bad(ln); }
        return r;
      }
      if ((m = RE.forr.exec(c))) {
        p++;
        var f = { t: 'for', line: ln.n, v: m[1], fromText: m[2], toText: m[3], stepText: m[4] || null };
        f.from = tryExpr(m[2]); f.to = tryExpr(m[3]); f.step = m[4] ? tryExpr(m[4]) : { k: 'lit', v: 1 };
        if (!f.from || !f.to || !f.step) bad(ln);
        f.body = block(function (l) { return RE.endfor.test(l.code); });
        if (p < L.length) { f.endLine = L[p].n; p++; }
        return f;
      }
      p++;
      if ((m = RE.inputTo.exec(c))) {
        var pe = m[3] ? tryExpr(m[3]) : null;
        if (m[3] && !pe) bad(ln);
        return { t: 'input', line: ln.n, kw: m[2], vars: [m[1]], prompt: pe, promptText: m[3] || '', label: ln.label };
      }
      if ((m = RE.input.exec(c))) {
        var rest = m[2].trim();
        if (/^["'“]/.test(rest)) {
          var pr = tryExpr(rest);
          if (!pr) bad(ln);
          return { t: 'input', line: ln.n, kw: m[1], vars: [], prompt: pr, promptText: rest, label: ln.label };
        }
        var names = splitTop(rest);
        if (names.every(function (nm) { return /^[A-Za-z_]\w*$/.test(nm); })) {
          return { t: 'input', line: ln.n, kw: m[1], vars: names, prompt: null, promptText: '', label: ln.label };
        }
        bad(ln);
        return { t: 'generic', line: ln.n, kind: 'io', head: cap(m[1]), text: rest, label: ln.label };
      }
      if ((m = RE.output.exec(c))) {
        var oe = tryExpr(m[2]);
        if (!oe) bad(ln);
        return { t: 'output', line: ln.n, kw: m[1], expr: oe, text: m[2].trim(), label: ln.label };
      }
      if ((m = RE.assign.exec(c)) && !WORD_OPS[m[1].toUpperCase()]) {
        var ae = tryExpr(m[3]);
        if (!ae) bad(ln);
        return { t: 'assign', line: ln.n, v: m[1], expr: ae, text: m[3].trim(), label: ln.label };
      }
      bad(ln);
      return { t: 'generic', line: ln.n, kind: 'process', head: null, text: c, label: ln.label };
    }

    function isIfStop(l) { return RE.elseif.test(l.code) || RE.els.test(l.code) || RE.endif.test(l.code); }

    function parseIf(ln, condText) {
      var s = { t: 'if', line: ln.n, branches: [], els: null, endLine: null };
      p++;
      var br = { line: ln.n, cond: cond(condText, ln), label: ln.label };
      br.body = block(isIfStop);
      s.branches.push(br);
      while (p < L.length) {
        var l = L[p], m;
        if ((m = RE.elseif.exec(l.code))) {
          p++;
          var b2 = { line: l.n, cond: cond(m[1], l), label: l.label };
          b2.body = block(isIfStop);
          s.branches.push(b2);
        } else if (RE.els.test(l.code)) {
          p++;
          s.els = { line: l.n, body: block(isIfStop) };
        } else if (RE.endif.test(l.code)) {
          s.endLine = l.n; p++; break;
        } else break;
      }
      return s;
    }

    function parseCase(ln) {
      var m = RE.caseOf.exec(ln.code);
      var s = { t: 'case', line: ln.n, exprText: m[1], expr: tryExpr(m[1]), cases: [], otherwise: null, endLine: null };
      if (!s.expr) bad(ln);
      p++;
      function caseStop(l) { return RE.endcase.test(l.code) || (RE.label.test(l.code) && !CLOSER.test(l.code)); }
      while (p < L.length) {
        var l = L[p];
        if (!l.code) { p++; continue; }
        if (RE.endcase.test(l.code)) { s.endLine = l.n; p++; break; }
        var lm = RE.label.exec(l.code);
        if (!lm) { p++; continue; }
        p++;
        if (/^(OTHERWISE|DEFAULT|ELSE)$/.test(lm[1])) {
          s.otherwise = { line: l.n, body: block(caseStop) };
        } else {
          var labels = splitTop(lm[1]).map(tryExpr);
          if (labels.some(function (x) { return !x; })) bad(l);
          var cs = { line: l.n, labelText: lm[1], labels: labels, label: l.label };
          cs.body = block(caseStop);
          s.cases.push(cs);
        }
      }
      return s;
    }

    prog.body = block(null);
    return prog;
  }

  function cap(kw) { return kw.charAt(0) + kw.slice(1).toLowerCase(); }

  /* ------------------------------------------------------------------
   * 3. Shapes and layout
   * ------------------------------------------------------------------ */
  var _ctx = null;
  function measure(text, size) {
    size = size || FONT_SIZE;
    if (_ctx === null) {
      try { _ctx = document.createElement('canvas').getContext('2d'); } catch (e) { _ctx = false; }
    }
    if (_ctx) { _ctx.font = size + 'px ' + FONT_FAMILY; return _ctx.measureText(text).width; }
    return text.length * size * 0.52;
  }

  function wrap(text, maxW, size) {
    var out = [];
    String(text).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), cur = '';
      words.forEach(function (w) {
        var t = cur ? cur + ' ' + w : w;
        if (cur && measure(t, size) > maxW) { out.push(cur); cur = w; } else cur = t;
      });
      out.push(cur);
    });
    return out;
  }

  function prettyOps(t) {
    // multiplication sign outside strings
    return t.split(/("(?:[^"\\]|\\.)*")/).map(function (part, i) {
      return i % 2 ? part : part.replace(/\s*\*\s*/g, ' × ');
    }).join('');
  }
  function hasArithmetic(e) {
    if (!e) return false;
    if (e.k === 'bin') return true;
    if (e.k === 'un') return true;
    return e.k === 'call';
  }
  function userLabel(label) { return label.replace(/\\n/g, '\n'); }

  /* Build: attach node objects to statements. */
  function buildNodes(prog) {
    var nodes = [];
    function mk(kind, head, body, srcLines, custom) {
      var n = { id: nodes.length, kind: kind, head: head, body: body, lines: srcLines, custom: custom || null };
      n.answer = custom ? custom.replace(/\s+/g, ' ') : ((head ? head + ' ' : '') + body).trim();
      nodes.push(n);
      return n;
    }
    function decision(text, line, custom) {
      return mk('decision', null, text + '?', [line], custom ? userLabel(custom) : null);
    }
    function walk(list) {
      list.forEach(function (s) {
        var cl = s.label ? userLabel(s.label) : null;
        switch (s.t) {
          case 'start': s.node = mk('start', null, 'Start', [s.line]); break;
          case 'end': s.node = mk('end', null, 'End', [s.line]); break;
          case 'input':
            s.node = mk('io', cap(s.kw), s.vars.length ? s.vars.join(', ') : s.promptText, [s.line], cl); break;
          case 'output': s.node = mk('io', cap(s.kw), s.text, [s.line], cl); break;
          case 'assign':
            s.node = mk('process', hasArithmetic(s.expr) ? 'Calculate' : 'Set', s.v + ' = ' + prettyOps(s.text), [s.line], cl); break;
          case 'generic': s.node = mk(s.kind, s.head, s.text, [s.line], cl); break;
          case 'if':
            s.branches.forEach(function (b) { b.node = decision(b.cond.text, b.line, b.label); walk(b.body); });
            if (s.els) walk(s.els.body);
            break;
          case 'while': s.node = decision(s.cond.text, s.line, s.label); walk(s.body); break;
          case 'post': walk(s.body); s.node = decision(s.cond.text, s.condLine, s.label); break;
          case 'for':
            s.nInit = mk('process', 'Set', s.v + ' = ' + s.fromText, [s.line]);
            s.nCond = mk('decision', null, s.v + ' ≤ ' + s.toText + '?', [s.line]);
            walk(s.body);
            s.nIncr = mk('process', 'Calculate', s.v + ' = ' + s.v + ' + ' + (s.stepText || '1'), [s.endLine !== undefined ? s.endLine : s.line]);
            break;
          case 'case':
            s.cases.forEach(function (c) { c.node = decision(s.exprText + ' = ' + c.labelText, c.line, c.label); walk(c.body); });
            if (s.otherwise) walk(s.otherwise.body);
            break;
        }
      });
    }
    walk(prog.body);
    return nodes;
  }

  var WRAP = { decision: 165, io: 190, process: 190, start: 120, end: 120 };

  function nodeTextLines(n) {
    if (n.custom) return wrap(n.custom, WRAP[n.kind]);
    if (n.kind === 'decision') {
      var t = n.body;
      if (measure(t) > WRAP.decision) t = t.replace(/\b(AND|OR)\s+/g, '$1\n');
      return wrap(t, WRAP.decision);
    }
    var lines = n.head ? [n.head] : [];
    return lines.concat(wrap(n.body, WRAP[n.kind]));
  }

  function sizeFor(kind, lines) {
    var tw = 0;
    lines.forEach(function (l) { tw = Math.max(tw, measure(l)); });
    var th = Math.max(1, lines.length) * LINE_H;
    if (kind === 'start' || kind === 'end') return { w: Math.max(90, tw + 36), h: 40 };
    if (kind === 'process') return { w: Math.max(110, tw + 28), h: Math.max(44, th + 18) };
    if (kind === 'io') return { w: Math.max(120, tw + 56), h: Math.max(44, th + 18) };
    var a = tw / 2 + th * 0.9 + 12;
    var b = (th / 2) / (1 - (tw / 2) / a) + 4;
    return { w: Math.max(110, Math.round(2 * a)), h: Math.max(60, Math.round(2 * b)) };
  }

  function sizeNodes(nodes) {
    nodes.forEach(function (n) {
      n.text = nodeTextLines(n);
      var s = sizeFor(n.kind, n.text);
      n.w = s.w; n.h = s.h;
    });
    // blanked shapes of one kind share a size, so size does not give the answer away
    var maxes = {};
    nodes.forEach(function (n) {
      if (!n.blank) return;
      var m = maxes[n.kind] || (maxes[n.kind] = { w: 0, h: 0 });
      m.w = Math.max(m.w, n.w); m.h = Math.max(m.h, n.h);
    });
    nodes.forEach(function (n) { if (n.blank) { n.w = maxes[n.kind].w; n.h = maxes[n.kind].h; } });
  }

  function blk(w, h, ax) { return { w: w, h: h, ax: ax, nodes: [], edges: [], joinTop: false }; }
  function emptyBlk() { var b = blk(0, 0, 0); b.empty = true; return b; }
  function shift(b, dx, dy) {
    b.nodes.forEach(function (n) { n.x += dx; n.y += dy; });
    b.edges.forEach(function (e) {
      e.pts.forEach(function (pt) { pt[0] += dx; pt[1] += dy; });
      if (e.label) { e.label.x += dx; e.label.y += dy; }
    });
  }
  function absorb(dst, b) {
    Array.prototype.push.apply(dst.nodes, b.nodes);
    Array.prototype.push.apply(dst.edges, b.edges);
  }
  function leaf(n) {
    var b = blk(n.w, n.h, n.w / 2);
    n.x = n.w / 2; n.y = 0;
    b.nodes.push(n);
    return b;
  }
  function edge(pts, opts) {
    var e = { pts: pts, head: false };
    if (opts) for (var k in opts) e[k] = opts[k];
    return e;
  }
  function lab(text, x, y, anchor) { return { text: text, x: x, y: y, anchor: anchor || 'start' }; }

  function seq(blocks) {
    blocks = blocks.filter(function (b) { return !b.empty; });
    if (!blocks.length) return emptyBlk();
    var Lx = 0, Rx = 0;
    blocks.forEach(function (b) { Lx = Math.max(Lx, b.ax); Rx = Math.max(Rx, b.w - b.ax); });
    var out = blk(Lx + Rx, 0, Lx), y = 0;
    blocks.forEach(function (b, i) {
      if (i > 0) out.edges.push(edge([[Lx, y - GAP], [Lx, y]], { head: !b.joinTop }));
      shift(b, Lx - b.ax, y);
      absorb(out, b);
      y += b.h + GAP;
    });
    out.h = y - GAP;
    out.joinTop = blocks[0].joinTop;
    return out;
  }

  /* IF ... ELSE ... (one condition): Yes to the left, No to the right. */
  function layoutIfElse(d, T, E, elseLine, endLine) {
    var tl = Math.max(d.w / 2 + 26, (T.w - T.ax) + 14);
    var tr = Math.max(d.w / 2 + 26, E.ax + 14);
    var ax = tl + T.ax;
    var out = blk(ax + tr + (E.w - E.ax), 0, ax);
    d.x = ax; d.y = 0; out.nodes.push(d);
    var cy = d.h / 2, yb = d.h + 14, xT = ax - tl, xE = ax + tr;
    var ym = yb + Math.max(T.h, E.h) + 18;
    function side(B, x, vx, text, anchor, branch, line) {
      var l = lab(text, vx + (anchor === 'end' ? -6 : 6), cy - 6, anchor);
      if (B.empty) {
        out.edges.push(edge([[vx, cy], [x, cy], [x, ym], [ax, ym]], { label: l, from: d.id, branch: branch, line: line }));
        return;
      }
      out.edges.push(edge([[vx, cy], [x, cy], [x, yb]], { head: !B.joinTop, label: l, from: d.id, branch: branch, line: line }));
      shift(B, x - B.ax, yb);
      absorb(out, B);
      out.edges.push(edge([[x, yb + B.h], [x, ym], [ax, ym]], { line: endLine }));
    }
    side(T, xT, ax - d.w / 2, 'Yes', 'end', 'yes');
    side(E, xE, ax + d.w / 2, 'No', 'start', 'no', elseLine);
    out.h = ym;
    return out;
  }

  /* IF with ELSEIFs (or a lone IF): diamonds in a row, Yes down, No across. */
  function layoutChain(ds, Ts, E, elseLine, endLine) {
    var n = ds.length, dh = 0, xs = [], Ls = [], Rs = [], i;
    for (i = 0; i < n; i++) {
      dh = Math.max(dh, ds[i].h);
      Ls.push(Math.max(ds[i].w / 2, Ts[i].ax));
      Rs.push(Math.max(ds[i].w / 2, Ts[i].w - Ts[i].ax));
    }
    xs.push(Ls[0]);
    for (i = 1; i < n; i++) xs.push(xs[i - 1] + Rs[i - 1] + 46 + Ls[i]);
    var cy = dh / 2, yb = dh + GAP, maxH = 0;
    Ts.forEach(function (t) { maxH = Math.max(maxH, t.h); });
    if (E) maxH = Math.max(maxH, E.h);
    var ym = yb + maxH + 18;
    var out = blk(0, ym, xs[0]);
    var right = xs[0];
    for (i = 0; i < n; i++) {
      var d = ds[i], T = Ts[i], x = xs[i];
      d.x = x; d.y = cy - d.h / 2; out.nodes.push(d);
      var yl = lab('Yes', x + 7, cy + d.h / 2 + 15);
      if (T.empty) {
        out.edges.push(edge([[x, cy + d.h / 2], [x, ym]], { label: yl, from: d.id, branch: 'yes' }));
      } else {
        out.edges.push(edge([[x, cy + d.h / 2], [x, yb]], { head: !T.joinTop, label: yl, from: d.id, branch: 'yes' }));
        shift(T, x - T.ax, yb);
        absorb(out, T);
        out.edges.push(edge([[x, yb + T.h], [x, ym]], { line: endLine }));
      }
      var nl = lab('No', x + d.w / 2 + 6, cy - 6);
      if (i < n - 1) {
        out.edges.push(edge([[x + d.w / 2, cy], [xs[i + 1] - ds[i + 1].w / 2, cy]], { head: true, label: nl, from: d.id, branch: 'no' }));
      } else if (E && !E.empty) {
        var xE = x + Math.max(Rs[i] + 24 + E.ax, d.w / 2 + 34);
        out.edges.push(edge([[x + d.w / 2, cy], [xE, cy], [xE, yb]], { head: !E.joinTop, label: nl, from: d.id, branch: 'no', line: elseLine }));
        shift(E, xE - E.ax, yb);
        absorb(out, E);
        out.edges.push(edge([[xE, yb + E.h], [xE, ym]], { line: endLine }));
        right = xE;
        out.w = xE + (E.w - E.ax);
      } else {
        var xo = x + Math.max(Rs[i] + 24, d.w / 2 + 34);
        out.edges.push(edge([[x + d.w / 2, cy], [xo, cy], [xo, ym]], { label: nl, from: d.id, branch: 'no', line: elseLine }));
        right = xo;
        out.w = xo + 8;
      }
    }
    out.edges.push(edge([[xs[0], ym], [right, ym]], { line: endLine }));
    return out;
  }

  /* Pre-test loop (WHILE, FOR). */
  function layoutWhile(d, Bd, backLine) {
    var lead = 20;
    var Lx = Math.max(d.w / 2, Bd.ax), Rx = Math.max(d.w / 2, Bd.w - Bd.ax);
    var xb = 4, ax = Lx + 28;
    var out = blk(0, 0, ax);
    out.joinTop = true;
    out.edges.push(edge([[ax, 0], [ax, lead]], { head: true }));
    d.x = ax; d.y = lead; out.nodes.push(d);
    var y0 = lead + d.h + GAP;
    out.edges.push(edge([[ax, lead + d.h], [ax, y0]], { head: !Bd.joinTop && !Bd.empty, label: lab('Yes', ax + 7, lead + d.h + 15), from: d.id, branch: 'yes' }));
    if (!Bd.empty) { shift(Bd, ax - Bd.ax, y0); absorb(out, Bd); }
    var yB = y0 + Bd.h;
    out.edges.push(edge([[ax, yB], [ax, yB + 14], [xb, yB + 14], [xb, 7], [ax, 7]], { head: true, line: backLine }));
    var xo = ax + Math.max(Rx + 24, d.w / 2 + 34);
    out.edges.push(edge([[ax + d.w / 2, lead + d.h / 2], [xo, lead + d.h / 2], [xo, yB + 32], [ax, yB + 32]],
      { label: lab('No', ax + d.w / 2 + 6, lead + d.h / 2 - 6), from: d.id, branch: 'no' }));
    out.h = yB + 32;
    out.w = xo + 8;
    return out;
  }

  /* Post-test loop (REPEAT..UNTIL, DO..WHILE). */
  function layoutPost(Bd, d, loopText, exitText, loopBranch, startLine) {
    var lead = 20;
    var Lx = Math.max(d.w / 2 + 14, Bd.ax), Rx = Math.max(d.w / 2, Bd.w - Bd.ax);
    var xb = 4, ax = Lx + 28;
    var out = blk(ax + Rx, 0, ax);
    out.joinTop = true;
    out.edges.push(edge([[ax, 0], [ax, lead]], { head: !Bd.joinTop && !Bd.empty, line: startLine }));
    var yd = lead;
    if (!Bd.empty) {
      shift(Bd, ax - Bd.ax, lead); absorb(out, Bd);
      out.edges.push(edge([[ax, lead + Bd.h], [ax, lead + Bd.h + GAP]], { head: true }));
      yd = lead + Bd.h + GAP;
    }
    d.x = ax; d.y = yd; out.nodes.push(d);
    out.edges.push(edge([[ax - d.w / 2, yd + d.h / 2], [xb, yd + d.h / 2], [xb, 7], [ax, 7]],
      { head: true, label: lab(loopText, ax - d.w / 2 - 6, yd + d.h / 2 - 6, 'end'), from: d.id, branch: loopBranch }));
    out.edges.push(edge([[ax, yd + d.h], [ax, yd + d.h + 22]],
      { label: lab(exitText, ax + 7, yd + d.h + 15), from: d.id, branch: loopBranch === 'yes' ? 'no' : 'yes' }));
    out.h = yd + d.h + 22;
    return out;
  }

  function layoutList(list) { return seq(list.map(layoutStmt)); }

  function layoutStmt(s) {
    switch (s.t) {
      case 'header': return emptyBlk();
      case 'if':
        if (s.branches.length === 1 && s.els) {
          return layoutIfElse(s.branches[0].node, layoutList(s.branches[0].body), layoutList(s.els.body), s.els.line, s.endLine);
        }
        return layoutChain(s.branches.map(function (b) { return b.node; }),
          s.branches.map(function (b) { return layoutList(b.body); }),
          s.els ? layoutList(s.els.body) : null, s.els ? s.els.line : undefined, s.endLine);
      case 'case':
        return layoutChain(s.cases.map(function (c) { return c.node; }),
          s.cases.map(function (c) { return layoutList(c.body); }),
          s.otherwise ? layoutList(s.otherwise.body) : null, s.otherwise ? s.otherwise.line : undefined, s.endLine);
      case 'while': return layoutWhile(s.node, layoutList(s.body), s.endLine);
      case 'post':
        return s.kind === 'until'
          ? layoutPost(layoutList(s.body), s.node, 'No', 'Yes', 'no', s.line)
          : layoutPost(layoutList(s.body), s.node, 'Yes', 'No', 'yes', s.line);
      case 'for':
        return seq([leaf(s.nInit), layoutWhile(s.nCond, seq([layoutList(s.body), leaf(s.nIncr)]), s.endLine)]);
      default: return leaf(s.node);
    }
  }

  function layoutProgram(prog) {
    var b = layoutList(prog.body);
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    function grow(x, y) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    b.nodes.forEach(function (n) { grow(n.x - n.w / 2, n.y); grow(n.x + n.w / 2, n.y + n.h); });
    b.edges.forEach(function (e) {
      e.pts.forEach(function (pt) { grow(pt[0], pt[1]); });
      if (e.label) {
        var w = measure(e.label.text, 12);
        grow(e.label.anchor === 'end' ? e.label.x - w : e.label.x, e.label.y - 12);
        grow(e.label.anchor === 'end' ? e.label.x : e.label.x + w, e.label.y + 3);
      }
    });
    if (!isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 10; }
    var pad = 8;
    shift(b, pad - x0, pad - y0);
    b.w = x1 - x0 + 2 * pad; b.h = y1 - y0 + 2 * pad;
    return b;
  }

  /* ------------------------------------------------------------------
   * 4. Interpreter (a generator: one yield per shape visited)
   * ------------------------------------------------------------------ */
  function* runProgram(prog, vars, out) {
    function* list(L) { for (var i = 0; i < L.length; i++) { if (yield* stmt(L[i])) return true; } return false; }
    function decide(node, c, extra) {
      var r = truthy(evalExpr(c.expr, vars));
      return { ev: { node: node.id, branch: r ? 'yes' : 'no', msg: c.text + ' is ' + (r ? 'TRUE' : 'FALSE') + ', so follow ' + (r ? 'Yes' : 'No') + (extra || '') + '.' }, r: r };
    }
    function* stmt(s) {
      var d, i;
      switch (s.t) {
        case 'header': return false;
        case 'start': yield { node: s.node.id, msg: 'Start of the algorithm.' }; return false;
        case 'end': yield { node: s.node.id, msg: 'End of the algorithm.', done: true }; return true;
        case 'input':
          var promptText = s.prompt ? fmt(evalExpr(s.prompt, vars)) : '';
          if (!s.vars.length) { out.push(promptText); yield { node: s.node.id, msg: 'Asks: ' + promptText }; return false; }
          var vals = yield { node: s.node.id, input: { vars: s.vars, prompt: promptText }, msg: 'Type ' + (s.vars.length > 1 ? 'values' : 'a value') + ' for ' + s.vars.join(', ') + '.' };
          s.vars.forEach(function (v, k) { vars[v] = vals[k]; });
          yield { node: s.node.id, changed: s.vars, msg: s.vars.map(function (v) { return v + ' is now ' + show(vars[v]); }).join(', ') + '.' };
          return false;
        case 'output':
          var o = fmt(evalExpr(s.expr, vars));
          out.push(o);
          yield { node: s.node.id, msg: 'Prints: ' + o };
          return false;
        case 'assign':
          vars[s.v] = evalExpr(s.expr, vars);
          yield { node: s.node.id, changed: [s.v], msg: s.v + ' gets ' + show(vars[s.v]) + '.' };
          return false;
        case 'if':
          for (i = 0; i < s.branches.length; i++) {
            d = decide(s.branches[i].node, s.branches[i].cond);
            yield d.ev;
            if (d.r) return yield* list(s.branches[i].body);
          }
          return s.els ? yield* list(s.els.body) : false;
        case 'case':
          var val = evalExpr(s.expr, vars);
          for (i = 0; i < s.cases.length; i++) {
            var c = s.cases[i];
            var hit = c.labels.some(function (l) { return valuesEqual(evalExpr(l, vars), val); });
            yield { node: c.node.id, branch: hit ? 'yes' : 'no', msg: s.exprText + ' is ' + show(val) + ', so follow ' + (hit ? 'Yes' : 'No') + '.' };
            if (hit) return yield* list(c.body);
          }
          return s.otherwise ? yield* list(s.otherwise.body) : false;
        case 'while':
          for (;;) {
            d = decide(s.node, s.cond);
            yield d.ev;
            if (!d.r) return false;
            if (yield* list(s.body)) return true;
          }
        case 'post':
          for (;;) {
            if (yield* list(s.body)) return true;
            d = decide(s.node, s.cond);
            yield d.ev;
            if (s.kind === 'until' ? d.r : !d.r) return false;
          }
        case 'for':
          vars[s.v] = evalExpr(s.from, vars);
          yield { node: s.nInit.id, changed: [s.v], msg: s.v + ' gets ' + show(vars[s.v]) + '.' };
          for (;;) {
            var to = evalExpr(s.to, vars), step = evalExpr(s.step, vars);
            var go = step >= 0 ? vars[s.v] <= to : vars[s.v] >= to;
            yield { node: s.nCond.id, branch: go ? 'yes' : 'no', msg: s.v + ' is ' + show(vars[s.v]) + ', so follow ' + (go ? 'Yes' : 'No') + '.' };
            if (!go) return false;
            if (yield* list(s.body)) return true;
            vars[s.v] = num(vars[s.v], '+') + step;
            yield { node: s.nIncr.id, changed: [s.v], msg: s.v + ' gets ' + show(vars[s.v]) + '.' };
          }
        default:
          throw new Error('This line cannot be run');
      }
    }
    yield* list(prog.body);
  }

  /* ------------------------------------------------------------------
   * 5. Widget
   * ------------------------------------------------------------------ */
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function svg(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function escapeHtml(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function highlightCode(text) {
    return text.split(/("(?:[^"\\]|\\.)*")/).map(function (part, i) {
      if (i % 2) return '<span class="fc-str">' + escapeHtml(part) + '</span>';
      return escapeHtml(part).replace(/\b[A-Z]{2,}\b/g, '<span class="fc-kw">$&</span>');
    }).join('');
  }
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/×/g, '*').replace(/\s+/g, '').replace(/\?+$/, '');
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function chooseBlanks(nodes, spec) {
    var parts = String(spec || 'all').toLowerCase().split(/[\s,]+/).filter(Boolean);
    var kinds = {}, lines = {}, all = false;
    parts.forEach(function (p) {
      if (p === 'all') all = true;
      else if (/^\d+$/.test(p)) lines[parseInt(p, 10) - 1] = true;
      else if (/^decision/.test(p)) kinds.decision = true;
      else if (p === 'io' || /^input/.test(p) || /^output/.test(p)) kinds.io = true;
      else if (/^process/.test(p)) kinds.process = true;
    });
    nodes.forEach(function (n) {
      if (n.kind === 'start' || n.kind === 'end') return;
      n.blank = all || !!kinds[n.kind] || n.lines.some(function (l) { return lines[l]; });
    });
  }

  function shapeFor(n) {
    var x = n.x - n.w / 2, y = n.y, w = n.w, h = n.h, sk = 14;
    if (n.kind === 'start' || n.kind === 'end') return svg('rect', { x: x, y: y, width: w, height: h, rx: h / 2, ry: h / 2 });
    if (n.kind === 'process') return svg('rect', { x: x, y: y, width: w, height: h, rx: 2 });
    if (n.kind === 'io') return svg('polygon', { points: [[x + sk, y], [x + w, y], [x + w - sk, y + h], [x, y + h]].join(' ') });
    return svg('polygon', { points: [[n.x, y], [x + w, y + h / 2], [n.x, y + h], [x, y + h / 2]].join(' ') });
  }

  function drawText(g, n, lines, size) {
    var old = g.querySelector('text');
    if (old) g.removeChild(old);
    if (!lines || !lines.length) return;
    size = size || FONT_SIZE;
    var lh = size + 4;
    var t = svg('text', { 'text-anchor': 'middle', 'font-size': size, 'font-family': FONT_FAMILY });
    var top = n.y + n.h / 2 - (lines.length * lh) / 2 + size * 0.82 + 1;
    lines.forEach(function (l, i) {
      var ts = svg('tspan', { x: n.x, y: top + i * lh });
      ts.textContent = l;
      t.appendChild(ts);
    });
    g.appendChild(t);
  }

  function innerWidth(n) {
    if (n.kind === 'decision') return n.w * 0.58;
    if (n.kind === 'io') return n.w - 50;
    return n.w - 20;
  }

  function Widget(host) {
    var cfg = {};
    try { cfg = JSON.parse(host.getAttribute('data-fc') || '{}'); } catch (e) { /* keep defaults */ }
    var srcEl = host.querySelector('.fc-source');
    var prog = parseProgram(srcEl ? srcEl.textContent : '');
    var nodes = buildNodes(prog);
    var mode = cfg.mode || 'step';
    if (mode === 'step' && !prog.runnable) {
      mode = 'view';
      if (root.console) console.info('flowchart: line ' + (prog.badLine + 1) + ' cannot be run, so this chart is view only: ' + prog.lines[prog.badLine].code);
    }
    if (mode === 'blanks') chooseBlanks(nodes, cfg.blank);
    sizeNodes(nodes);
    var chart = layoutProgram(prog);

    var answerLines = {};
    nodes.forEach(function (n) { answerLines[norm(n.answer)] = n.text; });

    var state = {
      mode: mode, linking: mode !== 'blanks', pinned: null,
      gen: null, vars: {}, out: [], steps: 0, done: false, waiting: null, timer: null,
      presets: cfg.inputs ? splitTop(cfg.inputs) : [], presetIdx: 0,
      selChip: null, solved: false
    };

    /* ---- DOM skeleton ---- */
    host.textContent = '';
    host.classList.add('fc-ready', 'fc-mode-' + mode);
    var toolbar = el('div', 'fc-toolbar');
    var body = el('div', 'fc-body');
    var left = el('div', 'fc-left');
    var right = el('div', 'fc-right');
    var codeBox = el('ol', 'fc-code');
    var status = el('div', 'fc-status');
    status.setAttribute('aria-live', 'polite');
    var inputForm = el('form', 'fc-inputform');
    var panels = el('div', 'fc-panels');
    var bank = el('div', 'fc-bank');
    var chartBox = el('div', 'fc-chart');
    host.appendChild(toolbar);
    host.appendChild(body);
    body.appendChild(left);
    body.appendChild(right);
    if (!cfg.hideCode) left.appendChild(codeBox);
    left.appendChild(status);
    left.appendChild(inputForm);
    left.appendChild(panels);
    if (cfg.title) right.appendChild(el('div', 'fc-title', cfg.title));
    right.appendChild(chartBox);
    right.appendChild(bank);

    var layoutMode = cfg.layout && cfg.layout !== 'auto' ? cfg.layout : (chart.w > 430 ? 'stacked' : 'side');
    body.classList.add('fc-' + layoutMode);

    /* ---- pseudocode ---- */
    var lineEls = [];
    prog.lines.forEach(function (ln) {
      var li = el('li', 'fc-line');
      li.setAttribute('data-line', ln.n);
      li.innerHTML = ln.text ? highlightCode(ln.text) : '&nbsp;';
      codeBox.appendChild(li);
      lineEls.push(li);
    });

    /* ---- chart ---- */
    var svgEl = svg('svg', {
      'class': 'fc-svg', viewBox: '0 0 ' + chart.w + ' ' + chart.h,
      width: Math.round(chart.w), height: Math.round(chart.h), role: 'img'
    });
    svgEl.setAttribute('aria-label', (cfg.title || prog.name || 'Flowchart') + ' flowchart');
    var edgeLayer = svg('g'), nodeLayer = svg('g');
    svgEl.appendChild(edgeLayer);
    svgEl.appendChild(nodeLayer);
    chartBox.appendChild(svgEl);

    var edgeEls = [];
    chart.edges.forEach(function (e) {
      var g = svg('g', { 'class': 'fc-edge' });
      g.appendChild(svg('polyline', { points: e.pts.map(function (p) { return p.join(','); }).join(' ') }));
      if (e.head) {
        var a = e.pts[e.pts.length - 2], b = e.pts[e.pts.length - 1];
        var dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
        var bx = b[0] - dx * 9, by = b[1] - dy * 9;
        g.appendChild(svg('polygon', {
          'class': 'fc-head',
          points: [b, [bx - dy * 4.5, by - dx * 4.5], [bx + dy * 4.5, by + dx * 4.5]].map(function (p) { return p.join(','); }).join(' ')
        }));
      }
      if (e.label) {
        var t = svg('text', { x: e.label.x, y: e.label.y, 'text-anchor': e.label.anchor, 'font-size': 12, 'font-family': FONT_FAMILY });
        t.textContent = e.label.text;
        g.appendChild(t);
      }
      edgeLayer.appendChild(g);
      edgeEls.push({ e: e, g: g });
    });

    var nodeEls = {};
    nodes.forEach(function (n) {
      if (n.x === undefined) return;
      var g = svg('g', { 'class': 'fc-node fc-' + n.kind, 'data-id': n.id });
      g.appendChild(shapeFor(n));
      if (n.blank) { g.classList.add('fc-blank'); n.fill = null; } else drawText(g, n, n.text);
      nodeLayer.appendChild(g);
      nodeEls[n.id] = g;
    });

    /* ---- line <-> shape linking ---- */
    function linked(line) {
      var out = [];
      nodes.forEach(function (n) { if (nodeEls[n.id] && n.lines.indexOf(line) >= 0) out.push(nodeEls[n.id]); });
      edgeEls.forEach(function (x) { if (x.e.line === line) out.push(x.g); });
      return out;
    }
    function clearClass(cls) {
      Array.prototype.forEach.call(host.querySelectorAll('.' + cls), function (x) { x.classList.remove(cls); });
    }
    function markLines(lines, cls) {
      lines.forEach(function (l) {
        if (lineEls[l]) lineEls[l].classList.add(cls);
        linked(l).forEach(function (x) { x.classList.add(cls); });
      });
    }
    function hover(lines) { clearClass('fc-hover'); if (lines && state.linking) markLines(lines, 'fc-hover'); }
    function pin(lines) {
      if (!state.linking) return;
      var key = lines.join(',');
      clearClass('fc-pin');
      if (state.pinned === key) { state.pinned = null; return; }
      state.pinned = key;
      markLines(lines, 'fc-pin');
    }
    lineEls.forEach(function (li, idx) {
      li.addEventListener('mouseenter', function () { hover([idx]); });
      li.addEventListener('mouseleave', function () { hover(null); });
      li.addEventListener('click', function () { pin([idx]); });
    });
    nodes.forEach(function (n) {
      var g = nodeEls[n.id];
      if (!g) return;
      g.addEventListener('mouseenter', function () { hover(n.lines); });
      g.addEventListener('mouseleave', function () { hover(null); });
      g.addEventListener('click', function () { if (!(n.blank && !state.solved)) pin(n.lines); });
    });

    /* ---- toolbar ---- */
    var hintEl = null;
    function button(label, title, fn) {
      var b = el('button', 'fc-btn', label);
      b.type = 'button';
      if (title) b.title = title;
      b.addEventListener('click', fn);
      if (hintEl && hintEl.parentNode === toolbar) toolbar.insertBefore(b, hintEl); else toolbar.appendChild(b);
      return b;
    }
    function setStatus(text, kind) {
      status.textContent = text || '';
      status.className = 'fc-status' + (kind ? ' fc-status-' + kind : '');
    }

    /* ================= step-through ================= */
    var btnStep, btnRun, btnReset, varsBody, outPre;

    function buildStepUI() {
      btnStep = button('Step ▶', 'Go to the next shape', function () { stopRun(); step(); });
      btnRun = button('Run ▶▶', 'Step automatically', function () { state.timer ? stopRun() : startRun(); });
      btnReset = button('Reset', 'Start again', resetRun);
      var vbox = el('div', 'fc-vars');
      vbox.appendChild(el('div', 'fc-panel-title', 'Variables'));
      var table = el('table');
      table.innerHTML = '<thead><tr><th>Name</th><th>Value</th></tr></thead>';
      varsBody = el('tbody');
      table.appendChild(varsBody);
      vbox.appendChild(table);
      var obox = el('div', 'fc-out');
      obox.appendChild(el('div', 'fc-panel-title', 'Output'));
      outPre = el('pre');
      obox.appendChild(outPre);
      panels.appendChild(vbox);
      panels.appendChild(obox);
      inputForm.addEventListener('submit', function (ev) { ev.preventDefault(); submitInput(); });
      resetRun();
    }

    function resetRun() {
      stopRun();
      state.vars = {}; state.out = []; state.steps = 0; state.done = false; state.waiting = null; state.presetIdx = 0;
      state.gen = runProgram(prog, state.vars, state.out);
      clearClass('fc-cur'); clearClass('fc-taken');
      inputForm.textContent = '';
      btnStep.disabled = false; btnRun.disabled = false;
      renderVars([]); renderOut();
      setStatus('Press Step to begin.');
    }

    function renderVars(changed) {
      varsBody.textContent = '';
      var names = Object.keys(state.vars);
      if (!names.length) {
        var tr0 = el('tr'); var td0 = el('td', 'fc-none', 'none yet'); td0.colSpan = 2; tr0.appendChild(td0); varsBody.appendChild(tr0);
      }
      names.forEach(function (nm) {
        var tr = el('tr', changed.indexOf(nm) >= 0 ? 'fc-changed' : '');
        tr.appendChild(el('td', '', nm));
        tr.appendChild(el('td', '', show(state.vars[nm])));
        varsBody.appendChild(tr);
      });
    }
    function renderOut() { outPre.textContent = state.out.join('\n'); outPre.scrollTop = outPre.scrollHeight; }

    function showEvent(ev) {
      clearClass('fc-cur'); clearClass('fc-taken');
      var n = nodes[ev.node];
      if (nodeEls[n.id]) nodeEls[n.id].classList.add('fc-cur');
      n.lines.forEach(function (l) { if (lineEls[l]) lineEls[l].classList.add('fc-cur'); });
      if (ev.branch) edgeEls.forEach(function (x) { if (x.e.from === n.id && x.e.branch === ev.branch) x.g.classList.add('fc-taken'); });
      renderVars(ev.changed || []);
      renderOut();
      setStatus(ev.msg);
    }

    function finish(msg, kind) {
      state.done = true;
      stopRun();
      btnStep.disabled = true; btnRun.disabled = true;
      if (msg) setStatus(msg, kind);
    }

    function advance(sendValue) {
      var r;
      try { r = state.gen.next(sendValue); }
      catch (err) { finish('Stopped: ' + err.message + '.', 'error'); return; }
      if (r.done) { finish(status.textContent + ' Finished.'); return; }
      var ev = r.value;
      state.steps++;
      showEvent(ev);
      if (ev.input) { askInput(ev.input); return; }
      if (ev.done) finish('End of the algorithm. Press Reset to run it again.');
    }

    function step() {
      if (state.done) return;
      if (state.waiting) { submitInput(); return; }
      advance();
    }

    function askInput(info) {
      state.waiting = info;
      inputForm.textContent = '';
      if (info.prompt) inputForm.appendChild(el('div', 'fc-prompt', info.prompt));
      info.vars.forEach(function (v) {
        var lab_ = el('label', 'fc-field');
        lab_.appendChild(el('span', '', v + ' ='));
        var inp = el('input');
        inp.type = 'text'; inp.name = v; inp.autocomplete = 'off';
        if (state.presetIdx < state.presets.length) inp.value = state.presets[state.presetIdx++];
        lab_.appendChild(inp);
        inputForm.appendChild(lab_);
      });
      var ok = el('button', 'fc-btn fc-enter', 'Enter');
      ok.type = 'submit';
      inputForm.appendChild(ok);
      var first = inputForm.querySelector('input');
      var filled = Array.prototype.every.call(inputForm.querySelectorAll('input'), function (i) { return i.value.trim() !== ''; });
      if (state.timer && filled) { submitInput(); return; }
      stopRun();
      if (first && state.steps > 1) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
    }

    function submitInput() {
      if (!state.waiting) return;
      var inputs = inputForm.querySelectorAll('input'), vals = [], okAll = true;
      Array.prototype.forEach.call(inputs, function (i) {
        var empty = i.value.trim() === '';
        i.classList.toggle('fc-missing', empty);
        if (empty) okAll = false;
        vals.push(parseInputValue(i.value));
      });
      if (!okAll) { setStatus('Type a value in each box, then press Enter.', 'error'); return; }
      state.waiting = null;
      inputForm.textContent = '';
      advance(vals);
    }

    function startRun() {
      if (state.done) return;
      btnRun.textContent = 'Pause ⏸';
      var count = 0;
      state.timer = setInterval(function () {
        if (state.done) { stopRun(); return; }
        if (++count > 400) { stopRun(); setStatus('Paused after 400 steps. This loop may never end.', 'error'); return; }
        step();
      }, 650);
      step();
    }
    function stopRun() {
      if (state.timer) { clearInterval(state.timer); state.timer = null; }
      if (btnRun) btnRun.textContent = 'Run ▶▶';
    }

    /* ================= fill in the blanks ================= */
    var chips = [], blanks = [], editor = null;

    function fitText(n, text) {
      var known = answerLines[norm(text)];
      var size = FONT_SIZE, lines = known || wrap(text, innerWidth(n), size);
      var tooWide = function () { return lines.some(function (l) { return measure(l, size) > innerWidth(n) + 24; }); };
      if (known && tooWide()) lines = wrap(text, innerWidth(n), size);
      var roomH = n.kind === 'decision' ? n.h * 0.62 : n.h - 6;
      while (size > 8 && (lines.length * (size + 4) > roomH || tooWide())) {
        size -= 1;
        lines = wrap(text, innerWidth(n), size);
      }
      return { lines: lines, size: size };
    }
    function renderBlank(n) {
      var g = nodeEls[n.id];
      g.classList.remove('fc-correct', 'fc-wrong');
      g.classList.toggle('fc-filled', !!n.fill);
      if (n.fill) { var f = fitText(n, n.fill); drawText(g, n, f.lines, f.size); } else drawText(g, n, null);
    }
    function renderBank() {
      bank.textContent = '';
      if (cfg.entry === 'type') return;
      var free = chips.filter(function (c) { return !c.used; });
      bank.appendChild(el('div', 'fc-panel-title', free.length ? 'Drag each label onto its shape (or tap a label, then a shape)' : 'All labels placed. Press Check.'));
      free.forEach(function (c) {
        var b = el('button', 'fc-chip' + (state.selChip === c ? ' fc-chip-sel' : ''), c.text);
        b.type = 'button';
        b.addEventListener('pointerdown', function (ev) { startDrag(ev, c, b); });
        b.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectChip(c); } });
        bank.appendChild(b);
      });
    }
    function selectChip(c) { state.selChip = state.selChip === c ? null : c; renderBank(); }
    function clearBlank(n) {
      if (n.chip) { n.chip.used = false; n.chip = null; }
      n.fill = null;
      renderBlank(n);
    }
    function place(n, c) {
      if (state.solved) return;
      clearBlank(n);
      n.fill = c.text; n.chip = c; c.used = true;
      state.selChip = null;
      renderBlank(n); renderBank();
      setStatus('');
    }
    function blankAt(x, y) {
      var t = document.elementFromPoint(x, y);
      var g = t && t.closest ? t.closest('.fc-node.fc-blank') : null;
      if (!g || !host.contains(g)) return null;
      return nodes[parseInt(g.getAttribute('data-id'), 10)];
    }
    function startDrag(ev, c, btn) {
      if (ev.button) return;
      var sx = ev.clientX, sy = ev.clientY, ghost = null, over = null;
      function move(e) {
        if (!ghost) {
          if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) < 6) return;
          ghost = el('div', 'fc-chip fc-ghost', c.text);
          document.body.appendChild(ghost);
          btn.classList.add('fc-chip-dragging');
        }
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        var n = blankAt(e.clientX, e.clientY);
        if (over && over !== n) nodeEls[over.id].classList.remove('fc-drop');
        if (n) nodeEls[n.id].classList.add('fc-drop');
        over = n;
        e.preventDefault();
      }
      function up(e) {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        if (over) nodeEls[over.id].classList.remove('fc-drop');
        if (!ghost) { selectChip(c); return; }
        document.body.removeChild(ghost);
        btn.classList.remove('fc-chip-dragging');
        var n = blankAt(e.clientX, e.clientY);
        if (n) place(n, c);
      }
      document.addEventListener('pointermove', move, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    }

    function openEditor(n) {
      closeEditor();
      var r = nodeEls[n.id].getBoundingClientRect(), c = chartBox.getBoundingClientRect();
      var inp = el('input', 'fc-editor');
      inp.type = 'text'; inp.value = n.fill || '';
      inp.setAttribute('aria-label', 'Text for this shape');
      var w = Math.max(150, r.width * 0.8);
      inp.style.width = w + 'px';
      inp.style.left = (r.left - c.left + chartBox.scrollLeft + r.width / 2 - w / 2) + 'px';
      inp.style.top = (r.top - c.top + chartBox.scrollTop + r.height / 2 - 15) + 'px';
      chartBox.appendChild(inp);
      editor = inp;
      function commit() {
        if (editor !== inp) return;
        n.fill = inp.value.trim() || null;
        closeEditor();
        renderBlank(n);
      }
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); commit(); }
        if (ev.key === 'Escape') closeEditor();
      });
      inp.addEventListener('blur', commit);
      inp.focus();
    }
    function closeEditor() { if (editor) { var e = editor; editor = null; if (e.parentNode) e.parentNode.removeChild(e); } }

    function accepted(n) {
      var list = [norm(n.answer)];
      if (n.kind === 'process' && !n.custom) {
        list.push(norm(n.body));
        list.push(norm(n.body.replace(/=/, '\u2190')));
        list.push(norm(n.body.replace(/=/, '<-')));
      }
      return list;
    }
    function check() {
      var right_ = 0, empty = 0;
      blanks.forEach(function (n) {
        var g = nodeEls[n.id];
        g.classList.remove('fc-correct', 'fc-wrong');
        if (!n.fill) { empty++; return; }
        var ok = accepted(n).indexOf(norm(n.fill)) >= 0;
        g.classList.add(ok ? 'fc-correct' : 'fc-wrong');
        if (ok) right_++;
      });
      if (right_ === blanks.length) { solved('All ' + blanks.length + ' correct. Well done!'); return; }
      setStatus(right_ + ' of ' + blanks.length + ' correct' + (empty ? ', ' + empty + ' still empty' : '') + '. ' +
        (cfg.entry === 'type' ? 'Click a shape to change it.' : 'Tap a shape to send its label back.'), 'error');
    }
    function solved(msg) {
      state.solved = true;
      state.linking = true;
      state.selChip = null;
      host.classList.add('fc-solved');
      bank.textContent = '';
      Array.prototype.forEach.call(toolbar.querySelectorAll('.fc-blank-btn'), function (b) { b.disabled = b.getAttribute('data-keep') !== '1'; });
      setStatus(msg, 'ok');
      if (prog.runnable && !btnStep) {
        toolbar.insertBefore(el('span', 'fc-sep'), hintEl);
        var keep = status.textContent;
        buildStepUI();
        setStatus(keep + ' Now press Step to run it.', 'ok');
      }
    }
    function resetBlanks() {
      closeEditor();
      state.solved = false; state.linking = false; state.selChip = null;
      host.classList.remove('fc-solved');
      clearClass('fc-pin'); state.pinned = null;
      chips.forEach(function (c) { c.used = false; });
      shuffle(chips);
      blanks.forEach(function (n) { n.fill = null; n.chip = null; renderBlank(n); });
      Array.prototype.forEach.call(toolbar.querySelectorAll('.fc-blank-btn'), function (b) { b.disabled = false; });
      renderBank();
      setStatus(cfg.entry === 'type' ? 'Click a shape and type what belongs in it.' : '');
    }
    function showAnswers() {
      closeEditor();
      blanks.forEach(function (n) { n.fill = n.answer; n.chip = null; renderBlank(n); });
      chips.forEach(function (c) { c.used = true; });
      solved('Answers shown.');
    }

    function buildBlanksUI() {
      blanks = nodes.filter(function (n) { return n.blank && nodeEls[n.id]; });
      chips = shuffle(blanks.map(function (n) { return { text: n.answer, used: false }; }));
      var b1 = button('Check', 'Check your answers', check); b1.classList.add('fc-blank-btn');
      var b2 = button('Start again', 'Clear the shapes', resetBlanks); b2.classList.add('fc-blank-btn'); b2.setAttribute('data-keep', '1');
      if (cfg.answers) { var b3 = button('Show answers', '', showAnswers); b3.classList.add('fc-blank-btn'); }
      blanks.forEach(function (n) {
        var g = nodeEls[n.id];
        g.setAttribute('tabindex', '0');
        function act() {
          if (state.solved) return;
          if (cfg.entry === 'type') { openEditor(n); return; }
          if (state.selChip) place(n, state.selChip);
          else if (n.fill) { clearBlank(n); renderBank(); }
        }
        g.addEventListener('click', act);
        g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(); } });
      });
      resetBlanks();
    }

    /* ---- go ---- */
    if (mode === 'step') buildStepUI();
    else if (mode === 'blanks') buildBlanksUI();
    else setStatus('');

    var spacer = el('span', 'fc-spacer');
    toolbar.appendChild(spacer);
    if (host.requestFullscreen) {
      var fs = el('button', 'fc-btn fc-fs', '⛶');
      fs.type = 'button'; fs.title = 'Full screen';
      fs.setAttribute('aria-label', 'Full screen');
      fs.addEventListener('click', function () {
        if (document.fullscreenElement === host) document.exitFullscreen(); else host.requestFullscreen();
      });
      toolbar.appendChild(fs);
    }
    hintEl = el('span', 'fc-hint', mode === 'blanks' ? 'Fill in the flowchart'
      : mode === 'step' ? 'Step through the algorithm' : 'Point at a line or a shape to see how they match');
    toolbar.insertBefore(hintEl, spacer);
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('.fc-widget:not(.fc-ready)'), function (host) {
      try { Widget(host); }
      catch (err) { if (root.console) console.error('flowchart:', err); }
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseProgram: parseProgram, buildNodes: buildNodes, sizeNodes: sizeNodes, layoutProgram: layoutProgram,
      runProgram: runProgram, parseExpr: parseExpr, evalExpr: evalExpr, parseInputValue: parseInputValue, norm: norm };
  } else if (root.document) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
