/*
 * CoaDesk — deterministic release-decision engine
 *
 * Pure functions, no network, no clock except where a caller passes a date.
 * Every verdict is produced by the rules R1..R10 documented in methodology.html
 * and in README.md. Nothing here guesses: a missing value is never a pass, a
 * result outside the limit at the specification's precision is never rounded
 * back into the limit, and a comparison always says which unit and which
 * specification version it used.
 *
 * Exposed as window.CD.Engine
 */
(function (root) {
  'use strict';

  var CD = root.CD || (root.CD = {});
  var E = {};

  E.VERSION = '1.0.0';
  E.SCHEMA = 1;

  /* ============================================================
   * R10 — wording
   * ============================================================ */

  E.DISCLAIMER =
    'This document records test results against the specification named above. ' +
    'It is not a laboratory report, not a certification, and not regulatory advice. ' +
    'The release decision and its signature remain with your qualified person.';

  E.BANNED = [
    { re: /\bcompliant\b/i, word: 'compliant' },
    { re: /\bcompliance\b/i, word: 'compliance' },
    { re: /\bguarantee(s|d)?\b/i, word: 'guarantee' },
    { re: /\bcertified\b/i, word: 'certified' },
    { re: /\bcertification(s)?\b/i, word: 'certification' },
    { re: /\bensures?\b/i, word: 'ensure' },
    { re: /\bwarrant(s|ed|y)?\b/i, word: 'warrant' },
    { re: /\bfit for (human )?consumption\b/i, word: 'fit for consumption' },
    { re: /\bapproved for release\b/i, word: 'approved for release' }
  ];

  // Scans user-facing output for claims this tool must not make (R10).
  // The fixed disclaimer is removed first because it names the things we are not.
  E.scanWording = function (text) {
    var t = String(text == null ? '' : text).split(E.DISCLAIMER).join(' ');
    var hits = [];
    E.BANNED.forEach(function (b) {
      var m = t.match(b.re);
      if (m) hits.push({ word: b.word, match: m[0] });
    });
    return hits;
  };

  /* ============================================================
   * Units
   * ============================================================ */

  // mass group is normalised to mg/kg, count group to CFU/g.
  var UNIT_TABLE = {
    'mg/kg': { group: 'mass', factor: 1, label: 'mg/kg' },
    'ppm': { group: 'mass', factor: 1, label: 'ppm' },
    'µg/kg': { group: 'mass', factor: 0.001, label: 'µg/kg' },
    'ng/g': { group: 'mass', factor: 0.001, label: 'ng/g' },
    'µg/g': { group: 'mass', factor: 1, label: 'µg/g' },
    'ppb': { group: 'mass', factor: 0.001, label: 'ppb' },
    'g/kg': { group: 'mass', factor: 1000, label: 'g/kg' },
    'mg/g': { group: 'mass', factor: 1000, label: 'mg/g' },
    '%': { group: 'mass', factor: 10000, label: '%' },
    'g/100g': { group: 'mass', factor: 10000, label: 'g/100 g' },
    'cfu/g': { group: 'count', factor: 1, label: 'CFU/g' },
    'mpn/g': { group: 'count', factor: 1, label: 'MPN/g' },
    'cfu/ml': { group: 'count', factor: 1, label: 'CFU/mL' },
    'log10 cfu/g': { group: 'logcount', factor: 1, label: 'log10 CFU/g' },
    'log cfu/g': { group: 'logcount', factor: 1, label: 'log10 CFU/g' }
  };

  E.normUnit = function (u) {
    if (u == null) return '';
    var s = String(u).trim().toLowerCase();
    s = s.replace(/μ/g, 'µ');
    s = s.replace(/\s*\/\s*/g, '/');
    s = s.replace(/\s+/g, ' ');
    s = s.replace(/\^/g, '');
    if (s === 'ug/kg') s = 'µg/kg';
    if (s === 'ug/g') s = 'µg/g';
    if (s === 'log10cfu/g' || s === 'logcfu/g') s = 'log10 cfu/g';
    if (s === 'g/100 g') s = 'g/100g';
    return s;
  };

  E.unitInfo = function (u) {
    var k = E.normUnit(u);
    return UNIT_TABLE[k] || null;
  };

  // Returns {ok, value, factor, formula, reason}
  E.convert = function (value, from, to) {
    if (E.normUnit(from) === E.normUnit(to) && E.normUnit(from) !== '') {
      return { ok: true, value: value, factor: 1, same: true };
    }
    var a = E.unitInfo(from), b = E.unitInfo(to);
    if (!a || !b) return { ok: false, reason: 'unit not recognised' };
    if (a.group === b.group) {
      var f = a.factor / b.factor;
      return { ok: true, value: value * f, factor: f, same: f === 1 };
    }
    if (a.group === 'logcount' && b.group === 'count') {
      return { ok: true, value: Math.pow(10, value), formula: '10^' + trimNum(value) + ' = ' + E.fmtNum(Math.pow(10, value)) };
    }
    if (a.group === 'count' && b.group === 'logcount') {
      if (!(value > 0)) return { ok: false, reason: 'a count of zero has no logarithm' };
      return { ok: true, value: Math.log10(value), formula: 'log10(' + E.fmtNum(value) + ')' };
    }
    return { ok: false, reason: 'incompatible units (' + a.label + ' vs ' + b.label + ')' };
  };

  function trimNum(v) {
    var s = String(v);
    return s;
  }

  /* ============================================================
   * Number formatting and comparison precision
   * ============================================================ */

  E.fmtNum = function (v) {
    if (v == null || !isFinite(v)) return '—';
    var a = Math.abs(v);
    if (a !== 0 && (a >= 1e9 || a < 1e-4)) {
      var e = Math.floor(Math.log10(a));
      var m = v / Math.pow(10, e);
      return stripZeros(m.toFixed(2)) + '×10^' + e;
    }
    var dp = a >= 100 ? 0 : (a >= 1 ? 4 : 8);
    var s = stripZeros(v.toFixed(dp));
    return groupThousands(s);
  };

  function stripZeros(s) {
    if (s.indexOf('.') < 0) return s;
    return s.replace(/0+$/, '').replace(/\.$/, '');
  }

  function groupThousands(s) {
    var neg = s.charAt(0) === '-';
    if (neg) s = s.slice(1);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }

  // Decimals carried by the number as written, e.g. 10.0 -> 1, 2 -> 0, 0.05 -> 2
  E.decimals = function (n) {
    if (n == null || !isFinite(n)) return 0;
    var s = String(n);
    if (s.indexOf('e') >= 0 || s.indexOf('E') >= 0) {
      var p = s.toLowerCase().split('e');
      var mant = p[0];
      var mi = mant.indexOf('.');
      var mdp = mi < 0 ? 0 : mant.length - mi - 1;
      return Math.max(0, mdp - Number(p[1]));
    }
    var i = s.indexOf('.');
    return i < 0 ? 0 : s.length - i - 1;
  };

  // Half-up rounding to a fixed number of decimals, tolerant of binary noise.
  E.round = function (v, dp) {
    if (v == null || !isFinite(v)) return v;
    var f = Math.pow(10, dp);
    var scaled = Number((v * f).toFixed(6));
    return Math.round(scaled) / f;
  };

  function close(a, b) {
    if (a == null || b == null) return false;
    var scale = Math.max(Math.abs(a), Math.abs(b), 1);
    return Math.abs(a - b) <= scale * 1e-9;
  }
  E.close = close;

  // Decimal places and numeric value of a limit *as written*.
  // A limit is stored as the text the specification uses ("10.0", "0.5",
  // "1×10^5" is written "100000"), because the number alone loses the
  // precision the comparison has to use.
  // Commas in a number as written. A single comma that is not a thousands
  // group is a decimal comma, as the Official Journal and many European
  // laboratories print it: "2,0" is 2.0 and "0,50" is 0.50. "1,000" and
  // "12,500.5" keep the comma as a thousands separator, and "1.234,5" (point
  // for thousands, comma for decimals) reads 1234.5. Returns the text with the
  // number rewritten with a decimal point and whether a decimal comma was read.
  E.normNumText = function (raw) {
    var s = String(raw == null ? '' : raw);
    if (s.indexOf(',') < 0) return { text: s, decimalComma: false };
    var m = s.match(/\d[\d.,]*/);
    if (!m) return { text: s, decimalComma: false };
    var tok = m[0].replace(/[.,]+$/, '');
    var lc = tok.lastIndexOf(','), ld = tok.lastIndexOf('.');
    var out, dc = false;
    if (lc < 0) return { text: s, decimalComma: false };
    if (ld > lc) out = tok.replace(/,/g, '');
    else if (ld >= 0) { out = tok.slice(0, lc).replace(/[.,]/g, '') + '.' + tok.slice(lc + 1); dc = true; }
    else if (tok.indexOf(',') !== lc) out = tok.replace(/,/g, '');
    else if (/^[1-9]\d{0,2},\d{3}$/.test(tok)) out = tok.replace(/,/g, '');
    else { out = tok.replace(',', '.'); dc = true; }
    return { text: s.slice(0, m.index) + out + s.slice(m.index + tok.length), decimalComma: dc };
  };

  // One number out of a limit or LOQ cell: "35", "<35", "NMT 35 ppm", "10 cfu/25 g",
  // "100 000", "1 × 10^5", "−18". A cell that holds a range or several numbers
  // ("5 to 10", "n=5 c=2 m=100") is not one limit and gives null; its digits are never joined.
  var LIMIT_LEAD = /^\s*(?:(?:[≤≥<>=~:]|max(?:imum)?\b\.?|min(?:imum)?\b\.?|nmt\b|nlt\b|limit\b|loq\b|not\s+(?:more|less)\s+than\b|(?:less|lower|more|greater|higher)\s+than(?:\s+or\s+equal\s+to)?\b|below\b|under\b|above\b|over\b|up\s+to\b|at\s+(?:most|least)\b)\s*)*/i;
  function readNumber(v) {
    var s = E.normNumText(v).text.replace(LIMIT_LEAD, '').replace(/^[−–]\s*(?=[\d.])/, '-').trim();
    var m = s.match(/^([-+]?)(\d{1,3}(?: \d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d*)?|\.\d+)(e[-+]?\d+)?/i);
    if (!m) return null;
    var rest = s.slice(m[0].length), num = m[2].replace(/ /g, ''), pow = m[3] || '';
    var p = pow ? null : rest.match(/^\s*(?:[x×*·]\s*10\s*)(?:\^\s*)?([-−+]?\d+)/i) || (num === '10' ? rest.match(/^\s*\^\s*([-−+]?\d+)/) : null);
    if (p) {
      if (num === '10' && /^\s*\^/.test(p[0])) num = '1';
      pow = 'e' + p[1].replace('−', '-');
      rest = rest.slice(p[0].length);
    }
    rest = rest.replace(/log\s*10/ig, 'log').replace(/\/\s*(?:10|25|50|100|375)\s*(?=(?:g|ml|cm)\b)/ig, '/').replace(/cm2\b/ig, 'cm');
    if (/\d/.test(rest)) return null;
    var n = Number(m[1] + num + pow);
    return isFinite(n) ? { value: n, text: num, power: pow !== '' } : null;
  }

  E.numOf = function (v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var r = readNumber(v);
    return r ? r.value : null;
  };

  // A limit cell with text that is not one limit: a range, several numbers, or a sign that points the other way.
  E.limitProblem = function (v, side) {
    if (typeof v !== 'string' || !v.trim()) return '';
    if (E.numOf(v) == null) return 'is not one number';
    var up = /^\s*(?:[>≥]|min\b|minimum\b|nlt\b|not\s+less\b|more\s+than\b|greater\s+than\b|higher\s+than\b|above\b|over\b|at\s+least\b)/i.test(v);
    var down = /^\s*(?:[<≤]|max\b|maximum\b|nmt\b|not\s+more\b|less\s+than\b|lower\s+than\b|below\b|under\b|up\s+to\b|at\s+most\b)/i.test(v);
    if (side === 'max' && up) return 'is written as a minimum';
    if (side === 'min' && down) return 'is written as a maximum';
    return '';
  };

  E.dpOf = function (v) {
    if (v == null || v === '') return null;
    if (typeof v === 'string') {
      var rd = readNumber(v);
      if (rd && rd.power) return E.decimals(rd.value);
      var s = rd ? rd.text : E.normNumText(v).text.trim();
      var i = s.indexOf('.');
      return i < 0 ? 0 : s.length - i - 1;
    }
    return E.decimals(v);
  };

  function limitNumText(v) {
    if (v == null || v === '') return '';
    var n = E.numOf(v);
    if (n == null) return String(v);
    if (typeof v === 'string') {
      var s = E.normNumText(v).text.trim().replace(/^[^0-9.+\-−]+/, '');
      var parts = s.split('.');
      var head = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return parts.length > 1 ? head + '.' + parts[1] : head;
    }
    return E.fmtNum(n);
  }

  // A limit written as "<35" or "less than 35" leaves the limit itself outside; "35",
  // "≤35", "<=35" and "NMT 35" include it. The same for ">4" as a minimum.
  E.strictLimit = function (v, side) {
    if (typeof v !== 'string') return false;
    return side === 'min'
      ? /^\s*(?:>(?!\s*=)|(?:more|greater|higher)\s+than\b(?!\s+or\b)|above\b|over\b)/i.test(v)
      : /^\s*(?:<(?!\s*=)|(?:less|lower)\s+than\b(?!\s+or\b)|below\b|under\b)/i.test(v);
  };

  function rangeText(lo, hi, u) {
    var ls = E.strictLimit(lo, 'min'), hs = E.strictLimit(hi, 'max');
    if (E.numOf(lo) != null && E.numOf(hi) != null) {
      if (!ls && !hs) return limitNumText(lo) + ' – ' + limitNumText(hi) + u;
      return (ls ? '> ' : '≥ ') + limitNumText(lo) + ' and ' + (hs ? '< ' : '≤ ') + limitNumText(hi) + u;
    }
    if (E.numOf(hi) != null) return (hs ? '< ' : '≤ ') + limitNumText(hi) + u;
    return (ls ? '> ' : '≥ ') + limitNumText(lo) + u;
  }

  /* ============================================================
   * Results and limits, as text
   * ============================================================ */

  var Q_LT = 'lt', Q_GT = 'gt', Q_ND = 'nd', Q_PRESENT = 'present', Q_NR = 'nr', Q_NONE = '';

  E.parseQualifier = function (q) {
    if (q == null) return Q_NONE;
    var s = String(q).trim().toLowerCase();
    if (!s) return Q_NONE;
    if (s === '<' || s === 'lt' || s === 'less than' || s === 'below' || s === '≤') return Q_LT;
    if (s === '>' || s === 'gt' || s === 'greater than' || s === 'above' || s === '≥') return Q_GT;
    if (s === 'nd' || s === 'n.d.' || s === 'not detected' || s === 'none detected' ||
        s === 'absent' || s === 'negative' || s === 'neg') return Q_ND;
    if (s === 'present' || s === 'detected' || s === 'positive' || s === 'pos') return Q_PRESENT;
    if (s === 'nr' || s === 'not reported' || s === 'not tested' || s === 'n/t' ||
        s === '—' || s === '-' || s === 'na' || s === 'n/a') return Q_NR;
    return Q_NONE;
  };

  // The limit written after a "not detected": "ND (<0.5)", "ND <0.5 mg/kg",
  // "Not detected (LOQ 0.5)", "n.d. [<0,5]". A limit of detection (LOD) is not
  // read as the LOQ; anything else after the words is left alone.
  function ndLimit(rest) {
    var m = String(rest || '').match(/^[(\[]?\s*(?:[<≤]|(?:loq|lor|rl)\s*[:=]?\s*[<≤]?)\s*(\d[\d.,]*(?:[eE][+-]?\d+)?)\s*([^)\]]*?)\s*[)\]]?$/i);
    if (!m) return null;
    var nn = E.normNumText(m[1]);
    var n = Number(nn.text.replace(/,/g, ''));
    if (!isFinite(n)) return null;
    return { loq: n, unit: m[2].trim(), decimalComma: nn.decimalComma };
  }

  function ndResult(s, text) {
    var out = { value: null, qualifier: Q_ND, text: text };
    var rest = s.replace(/^(?:n\.?\s?d\.?|not\s+detected|absent)/i, '').trim();
    var lim = rest ? ndLimit(rest) : null;
    if (lim) {
      out.loq = lim.loq;
      out.loqUnit = lim.unit;
      out.loqText = rest;
      if (lim.decimalComma) out.decimalComma = true;
    }
    return out;
  }

  // A limit written as a word instead of a number: "<LOQ", "< LOQ (0.9)",
  // "<LOQ 0.9 µg/kg", "BLQ", "below LOQ", "<LOR", "<RL" are below the limit of
  // quantification; the number written after the word is the LOQ, and without
  // one the LOQ column is used. "<LOD", "BDL", "below the detection limit" are
  // not detected: a detection limit is not read as the LOQ. Words after the
  // limit other than a unit leave the cell unread.
  var LIMIT_WORD_RE = new RegExp('^(?:(?:[<≤]|(?:below|less\\s+than|under)\\b)\\s*(?:the\\s+)?' +
    '(loq|lq|lor|rl|pql|limit\\s+of\\s+quantif(?:ication|ying)|quantification\\s+limit|reporting\\s+limit|' +
    'lod|mdl|dl|limit\\s+of\\s+detection|(?:method\\s+)?detection\\s+limit)|(blq|bql|bdl))\\b\\.?\\s*(.*)$', 'i');
  function limitWordResult(s, text) {
    var m = String(s).match(LIMIT_WORD_RE);
    if (!m) return null;
    var word = (m[1] || m[2]).replace(/\s+/g, ' ');
    var detection = /^(?:lod|mdl|dl|bdl)$|detection/i.test(word);
    var out = { value: null, qualifier: detection ? Q_ND : Q_LT, text: text, limitWord: word.toUpperCase().length <= 4 ? word.toUpperCase() : word.toLowerCase() };
    var rest = m[3].trim();
    if (!rest) return out;
    var bare = rest.replace(/^[(\[]\s*|\s*[)\]]$/g, '').trim();
    if (E.unitInfo(bare)) { out.limitUnit = bare; return out; }
    var n = bare.match(/^(?:(?:loq|lor|rl)\s*)?(?:[:=]\s*)?[<≤]?\s*(\d[\d.,]*(?:[eE][+-]?\d+)?)\s*(.*)$/i);
    if (n && (!n[2].trim() || E.unitInfo(n[2].trim()))) {
      var nn = E.normNumText(n[1].replace(/[.,]+$/, ''));
      var v = Number(nn.text.replace(/,/g, ''));
      if (isFinite(v)) {
        if (detection) { out.lodText = bare; return out; }
        out.loq = v;
        out.loqUnit = n[2].trim();
        out.loqText = bare;
        if (nn.decimalComma) out.decimalComma = true;
        return out;
      }
    }
    return { value: null, qualifier: Q_NR, text: text, unread: 'words' };
  }

  // Superscript digits, as in 1.2 × 10⁵, are read as an exponent.
  var SUPERSCRIPT = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };

  // Reads the number in a result cell, after any leading "<" or ">". A cell is
  // read as one number: "1.2 × 10^5", "1.2 x 10^5" and "1.2×10⁵" are powers of
  // ten, "4.8 ± 2.4" is a value with its uncertainty, a unit written after the
  // number is kept, and words after it are noted. A cell with two or more
  // numbers ("8 × 2", "2 to 3", "0.06 + 0.044", "1.2 x 105", "10x20") or with words
  // (a sampling plan in brackets, "0 (2x25g)" or "<10 (n=5)", is noted, not counted)
  // before the number ("approx. 5", "below 5") is not read: the numbers are
  // never joined into one.
  function readNumberText(s) {
    var info = { value: null, extra: [], decimalComma: false };
    var t = String(s).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, function (m) {
      return '^' + m.split('').map(function (c) { return SUPERSCRIPT[c]; }).join('');
    }).replace(/[−–]/g, '-');
    // a space used to group thousands: "120 000 CFU/g"
    t = t.replace(/(^|[^\d.,])(\d{1,3})((?:[ \u00a0\u202f\u2009]\d{3})+)(?=$|[^\d])/g, function (m, pre, h, g) {
      return pre + h + g.replace(/[ \u00a0\u202f\u2009]/g, '');
    });
    // a bracket naming an LOQ, LOD or reporting limit is not part of the value
    t = t.replace(/[(\[]\s*(?:loq|lod|lor|rl|mdl|dl)\b[^)\]]*[)\]]/ig, function (m) { info.extra.push(m.trim()); return ' '; });
    // the coverage factor written with an uncertainty: "(k=2)"
    t = t.replace(/[(\[,;]?\s*\bk\s*=\s*\d+(?:[.,]\d+)?\s*[)\]]?/ig, function (m) {
      info.coverage = m.replace(/^[(\[,;\s]+|[)\]\s]+$/g, ''); return ' ';
    });
    // a test portion: "/25 g", "per 25 g", "in 25 g"
    t = t.replace(/(?:\/|\bper\b|\bin\b)\s*\d+(?:[.,]\d+)?\s*(?:g|ml)\b/ig, function (m) { info.extra.push(m.trim()); return ' '; });
    // a sampling plan in brackets: "0 (2x25g)", "<1 (5 x 10 g)", "<10 (n=5)", "(n = 5, c = 0)"
    // is the number of test portions and their size, not a second result
    t = t.replace(/[(\[]\s*(?:n\s*=\s*\d+(?:\s*[,;]\s*c\s*=\s*\d+)?|\d+\s*[x×*]\s*\d+(?:[.,]\d+)?\s*(?:g|ml))\s*[)\]]/ig, function (m) {
      info.extra.push(m.trim()); (info.plan = info.plan || []).push(m.trim()); return ' ';
    });
    // powers of ten: "1.2 x 10^5", "1.2 × 10^5", "1,2*10**5", "10^5"
    t = t.replace(/(\d[\d.,]*)\s*[x×*·]\s*10\s*(?:\^|\*\*)\s*([+-]?\d{1,3})(?!\d)/ig, function (m, a, x) {
      var nn = E.normNumText(a.replace(/[.,]+$/, ''));
      if (nn.decimalComma) info.decimalComma = true;
      info.power = m.trim();
      return ' ' + nn.text.replace(/,/g, '') + 'e' + x + ' ';
    });
    t = t.replace(/(^|[^\d.,])10\s*(?:\^|\*\*)\s*([+-]?\d{1,3})(?!\d)/g, function (m, pre, x) {
      info.power = m.slice(pre.length).trim();
      return pre + ' 1e' + x + ' ';
    });
    // a letter x between two numbers, with or without spaces ("10x20", "1.2x105"
    // with a lost superscript), is a multiplication sign and not a unit or a
    // word, so the cell holds two numbers and is not read
    t = t.replace(/(^|[^A-Za-zµμ\d.,\/])(\d[\d.,]*)\s*[xX](?=\s*\d)/g, function (m, pre, a) {
      return pre + a + ' × ';
    });
    var re = /[+-]?\d[\d.,]*(?:[eE][+-]?\d+)?/g, m, toks = [];
    while ((m = re.exec(t))) {
      var tok = m[0], start = m.index;
      // a sign is read only at the start of the cell
      if (/^[+-]/.test(tok) && t.slice(0, start).trim() !== '') { tok = tok.slice(1); start += 1; }
      // digits inside a unit or a word (log10, g/100 g, CO2) are not a result
      if (start > 0 && /[A-Za-zµμ\/]/.test(t.charAt(start - 1))) continue;
      tok = tok.replace(/[.,]+$/, '');
      toks.push({ text: tok, index: start, end: start + tok.length });
    }
    function num(k) {
      var nn = E.normNumText(k.text);
      if (nn.decimalComma) info.decimalComma = true;
      return Number(nn.text.replace(/,/g, ''));
    }
    if (!toks.length) return info;
    var before = t.slice(0, toks[0].index), after;
    if (/[A-Za-z]/.test(before)) { info.unread = 'words'; return info; }
    if (toks.length === 2 && /^\s*[(\[]?\s*(?:±|\+\s*\/\s*-|\+\s*-|u\s*[=:])\s*$/i.test(t.slice(toks[0].end, toks[1].index))) {
      info.value = num(toks[0]);
      var u = num(toks[1]);
      after = t.slice(toks[1].end);
      if (/^\s*%/.test(after)) {
        info.uncertaintyText = '± ' + toks[1].text + ' %';
        u = info.value * u / 100;
        after = after.replace(/^\s*%/, '');
      } else info.uncertaintyText = '± ' + toks[1].text;
      info.uncertainty = Math.abs(u);
    } else if (toks.length > 1) {
      info.unread = 'multi';
      return info;
    } else {
      info.value = num(toks[0]);
      after = t.slice(toks[0].end);
    }
    // a unit written right after the number
    var words = after.replace(/[()\[\]]/g, ' ').trim().split(/\s+/).filter(Boolean);
    for (var k = Math.min(3, words.length); k > 0; k--) {
      var cand = words.slice(0, k).join(' ').replace(/[.,;:]+$/, '');
      if (E.unitInfo(cand)) { info.cellUnit = cand; words = words.slice(k); break; }
    }
    var rest = (before + ' ' + words.join(' ')).replace(/[()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    if (rest) info.extra.unshift(rest);
    if (/gliadin/i.test(String(s))) info.gliadin = true;
    return info;
  }

  // Turns a cell like "<0.05" or "1.2e5" or "ND" into {value, qualifier, text}
  E.parseResultCell = function (text) {
    var s = String(text == null ? '' : text).trim();
    if (!s || s === '—' || s === '-') return { value: null, qualifier: Q_NR, text: s };
    var lw = limitWordResult(s, text);
    if (lw) return lw;
    var q = Q_NONE;
    if (s.charAt(0) === '<' || s.charAt(0) === '≤') { q = Q_LT; s = s.slice(1).trim(); }
    else if (s.charAt(0) === '>' || s.charAt(0) === '≥') { q = Q_GT; s = s.slice(1).trim(); }
    else if (/^nd\b/i.test(s)) { return ndResult(s, text); }
    else if (/^n\.?d\.?\b/i.test(s)) { return ndResult(s, text); }
    else if (/^not\s+detected/i.test(s) || /^absent/i.test(s)) { return ndResult(s, text); }
    else if (/^not\s+reported/i.test(s) || /^nr$/i.test(s) || /^n\/t/i.test(s)) { return { value: null, qualifier: Q_NR, text: text }; }
    var rd = readNumberText(s);
    if (rd.value == null || !isFinite(rd.value)) {
      var nr = { value: null, qualifier: Q_NR, text: text };
      if (rd.unread) nr.unread = rd.unread;
      return nr;
    }
    var res = { value: rd.value, qualifier: q, text: text };
    if (rd.decimalComma) res.decimalComma = true;
    if (rd.power) res.power = rd.power;
    if (rd.uncertainty != null) {
      res.uncertainty = rd.uncertainty;
      res.uncertaintyText = rd.uncertaintyText + (rd.coverage ? ', ' + rd.coverage : '');
    }
    if (rd.cellUnit) res.cellUnit = rd.cellUnit;
    if (rd.extra.length) res.extra = rd.extra.join('; ');
    if (rd.plan) res.plan = rd.plan.join('; ');
    if (rd.gliadin) res.gliadin = true;
    return res;
  };

  E.normalizeResult = function (r) {
    r = r || {};
    // The text as the certificate printed it ("reported", kept by the paste
    // screens) is read for how the number was written; a stored number stays the value.
    var hasReported = r.reported != null && String(r.reported).trim() !== '';
    var src = (hasReported && typeof r.value !== 'string') ? r.reported :
      ((r.value != null && r.value !== '') ? r.value : r.reported);
    var p = E.parseResultCell(src);
    var value = (r.value != null && r.value !== '') ? Number(r.value) : p.value;
    // A value typed as text ("2,0", "1.2 x 10^5", "16 (as gluten)") is not a JavaScript number; use the parsed cell.
    if (!isFinite(value) && typeof r.value === 'string') value = p.value;
    if (!isFinite(value)) value = null;
    var qualifier = E.parseQualifier(r.qualifier) || p.qualifier || Q_NONE;
    if (qualifier === Q_NR) value = null;
    var loq = (r.loq != null && r.loq !== '') ? Number(E.normNumText(r.loq).text.replace(/,/g, '').trim()) : null;
    if (!isFinite(loq)) loq = null;
    // an LOQ of zero or below is not a limit of quantification: "below LOQ 0" would pass any limit
    var loqNotPositive = loq != null && !(loq > 0);
    if (loqNotPositive) loq = null;
    var loqFromText = false;
    if (loq == null && (qualifier === Q_ND || (qualifier === Q_LT && value == null)) && p.loq != null) { loq = p.loq; loqFromText = true; }
    if (loqFromText && !(loq > 0)) { loq = null; loqFromText = false; loqNotPositive = true; }
    // "1,000" or "1.000" from a semicolon or tab table is 1.000 or 1000; the paste stores it as not reported
    var commaUnread = E.parseQualifier(r.qualifier) === Q_NR && E.commaAmbiguous(src);
    var present = (value != null) || qualifier === Q_LT || qualifier === Q_GT ||
                  qualifier === Q_ND || qualifier === Q_PRESENT;
    var unitGiven = r.unit == null ? '' : String(r.unit);
    var cellUnit = (value != null && p.cellUnit) ? p.cellUnit : '';
    var unitConflict = !!(cellUnit && unitGiven.trim() && E.normUnit(cellUnit) !== E.normUnit(unitGiven));
    return {
      present: present,
      value: value,
      qualifier: qualifier,
      unit: unitGiven.trim() ? unitGiven : cellUnit,
      cellUnit: cellUnit,
      unitFromCell: !!(cellUnit && !unitGiven.trim()),
      unitConflict: unitConflict,
      reportedText: src == null ? '' : String(src).trim(),
      unread: commaUnread ? 'comma' : ((!present && p.unread) ? p.unread : ''),
      power: (value != null && p.power) ? p.power : '',
      uncertainty: (value != null && p.uncertainty != null) ? p.uncertainty : null,
      uncertaintyText: (value != null && p.uncertaintyText) ? p.uncertaintyText : '',
      extra: (value != null && p.extra) ? p.extra : '',
      plan: (value != null && p.plan) ? p.plan : '',
      gliadin: !!(value != null && p.gliadin),
      method: r.method == null ? '' : String(r.method).trim(),
      loq: loq,
      loqNotPositive: loqNotPositive,
      loqFromText: loqFromText,
      loqUnit: loqFromText ? (p.loqUnit || '') : '',
      loqText: loqFromText ? p.loqText : '',
      limitWord: (value == null && p.limitWord) ? p.limitWord : '',
      limitUnit: (value == null && p.limitUnit) ? p.limitUnit : '',
      lodText: (value == null && p.lodText) ? p.lodText : '',
      decimalComma: !!p.decimalComma,
      note: r.note == null ? '' : String(r.note),
      text: r.text == null ? '' : String(r.text)
    };
  };

  E.limitText = function (p) {
    var u = p.unit ? ' ' + p.unit : '';
    if (p.kind === 'qualitative') {
      var req = (p.requirement || 'ND').toUpperCase();
      var baseText = req === 'PRESENT' ? 'Present' : (req === 'NONE' ? 'no limit' : 'ND');
      return baseText + (p.basis ? ' / ' + p.basis : '');
    }
    if (E.limitProblem(p.min, 'min') || E.limitProblem(p.max, 'max')) {
      // not readable as one limit: show what was typed
      return [p.min, p.max].filter(function (x) { return x != null && String(x).trim() !== ''; }).map(function (x) { return '"' + String(x).trim() + '"'; }).join(' / ') + u;
    }
    var min = E.numOf(p.min), max = E.numOf(p.max);
    if (max != null || min != null) return rangeText(p.min, p.max, u);
    return 'no limit recorded';
  };

  E.supplierLimitText = function (p) {
    var smin = E.numOf(p.supplierMin), smax = E.numOf(p.supplierMax);
    if (smax == null && smin == null) return '';
    var u = p.unit ? ' ' + p.unit : '';
    return rangeText(p.supplierMin, p.supplierMax, u);
  };

  function resultText(p, r, converted) {
    if (!r.present) return 'NOT REPORTED';
    var u = r.unit || p.unit || '';
    var s;
    if (r.qualifier === Q_ND) s = 'ND' + (p.basis ? ' / ' + p.basis : '');
    else if (r.qualifier === Q_PRESENT) s = 'Detected' + (p.basis ? ' / ' + p.basis : '');
    else if (r.qualifier === Q_LT) {
      var loqShown = r.loq != null ? r.loq : (r.value != null ? r.value : null);
      if (r.loqFromText && r.loqUnit) u = r.loqUnit;
      s = '< ' + (loqShown != null ? E.fmtNum(loqShown) : 'LOQ') + ' ' + u;
    } else if (r.qualifier === Q_GT) s = '> ' + E.fmtNum(r.value) + ' ' + u;
    else s = E.fmtNum(r.value) + (u ? ' ' + u : '');
    if (converted && converted.shown) s += ' (= ' + E.fmtNum(converted.value) + ' ' + p.unit + ')';
    return s.trim();
  }

  /* ============================================================
   * Rule catalogue (also rendered on methodology.html)
   * ============================================================ */

  E.RULES = [
    { code: 'R1', title: 'A blank is not a pass', text: 'A parameter with no result is NOT REPORTED and the lot is held. It never counts as in specification.' },
    { code: 'R2', title: 'No rounding into the limit', text: 'Results are compared at the precision the limit is written to. A result that is outside the limit at that precision fails; rounding is not used to move it inside.' },
    { code: 'R3', title: 'Supplier limit and customer limit are separate', text: 'A result inside the supplier\'s own printed limit but outside the customer\'s limit fails against that customer. The same lot may pass for another customer with wider limits.' },
    { code: 'R4', title: '"< LOQ" only proves something if the LOQ is below the limit', text: 'A result reported below the limit of quantification passes a maximum limit only when the LOQ itself is below that limit. If the LOQ is at or above the limit, the result cannot demonstrate conformance and the lot is held.' },
    { code: 'R5', title: 'Unit conversions are shown, never silent', text: 'A result in another unit is converted and the conversion is printed next to the result. Units that cannot be converted (mass vs count) stop the comparison.' },
    { code: 'R6', title: 'A named method must be reported', text: 'Where the specification names a test method, a result without a method (or with "standard method" only) is held. A different method is flagged as a warning.' },
    { code: 'R7', title: 'The specification version is always named', text: 'Every judgement, screen and PDF states which specification version and effective date it used. A lot made before that date is flagged.' },
    { code: 'R8', title: 'Impossible dates block a release', text: 'A test date before the manufacture date is an error and holds the lot. A shelf life that does not cover the ship date is a warning.' },
    { code: 'R9', title: 'A disposition needs a person', text: 'Release, hold and reject are only recorded with an approver, a date and (for hold or reject) a reason. The tool will not record a release against a fail or a missing result.' },
    { code: 'R10', title: 'Evidence, not a claim', text: 'Outputs say "evidence of testing against spec vN". They never say compliant, certified or guaranteed.' }
  ];

  /* ============================================================
   * Parameter judgement
   * ============================================================ */

  var GENERIC_METHODS = ['', 'standard method', 'standard', 'in-house', 'internal', 'house method', 'n/a', 'na', '—', '-', 'not stated', 'unspecified'];

  function methodKey(m) {
    return String(m || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function sameMethod(a, b) {
    var x = methodKey(a), y = methodKey(b);
    if (!x || !y) return false;
    return x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0;
  }

  /**
   * Judge one parameter of one lot against one specification parameter.
   * @param {object} p  specification parameter
   * @param {object} result  recorded result (raw shape from the lot)
   * @returns {object} verdict + notes with rule codes
   */
  E.judgeParam = function (p, result) {
    var r = E.normalizeResult(result);
    var out = {
      key: p.key,
      label: p.label || p.key,
      method: p.method || '',
      unit: p.unit || '',
      limitText: E.limitText(p),
      supplierLimitText: E.supplierLimitText(p),
      resultText: resultText(p, r),
      verdict: 'PASS',
      notes: [],
      codes: [],
      mode: 'quantitative',
      value: r.value
    };

    function note(code, kind, text) {
      out.notes.push({ code: code, kind: kind, text: text });
      if (out.codes.indexOf(code) < 0) out.codes.push(code);
    }

    // ---- R1: blank
    if (!r.present) {
      var unreadText = r.unread === 'multi' ?
        'The result "' + r.reportedText + '" holds more than one number, so it is not read as a value: a range, a sum, a product or a second reading is not calculated, and the numbers are not joined. Enter the single reported value.' :
        (r.unread === 'words' ? 'The result "' + r.reportedText + '" has words before the number, so it is not read as a value. Enter the number alone, with "<" or ">" if the certificate prints one, and keep the words in the note.' :
        (r.unread === 'comma' ? 'The result "' + r.reportedText + '" was pasted from a semicolon or tab separated table, where a comma or point before three digits can be a decimal mark (1.000) or a thousands separator (1000), so it is not read as a value. Check the certificate and enter it in the results editor as 1.000 or as 1000.' : ''));
      if (p.required === false) {
        note('R1', 'info', (unreadText ? unreadText + ' ' : 'No result reported. ') + 'This parameter is marked optional in the specification, so it does not hold the lot.');
        out.verdict = 'NOT REPORTED';
        out.mode = 'optional';
        return out;
      }
      note('R1', 'fail', unreadText ? unreadText + ' An unread result is not a pass.' : 'No result reported. A blank is not a pass.');
      out.verdict = 'NOT REPORTED';
      return out;
    }

    // ---- qualitative parameters (presence / absence)
    if (p.kind === 'qualitative') {
      out.mode = 'qualitative';
      var req = (p.requirement || 'ND').toUpperCase();
      if (r.qualifier === Q_LT && r.value == null) {
        note('R4', 'hold', 'The result "' + r.reportedText + '" is below the limit of quantification. A presence/absence specification needs ' +
          'the result as detected or not detected' + (p.basis ? ' in ' + p.basis : '') + '; below the LOQ does not say which.');
        out.verdict = 'HOLD';
        return out;
      }
      var detected = r.qualifier === Q_PRESENT || (r.value != null && r.value > 0);
      if (r.qualifier === Q_ND) detected = false;
      if (r.qualifier === Q_GT) detected = true;
      if (req === 'PRESENT') {
        if (detected) note('R4', 'info', 'Detected, as this specification requires.');
        else note('R4', 'fail', 'Not detected, but this specification requires the parameter to be present.');
      } else {
        if (detected) note('R4', 'fail', 'Detected where the specification requires absence' + (p.basis ? ' in ' + p.basis : '') + '.');
        else note('R4', 'info', 'Not detected' + (p.basis ? ' in ' + p.basis : '') + ', as required.');
      }
      out.verdict = out.notes.some(function (n) { return n.kind === 'fail'; }) ? 'FAIL' : 'PASS';
      return out;
    }

    // ---- R5: units (only when there is a number to convert)
    var value = r.value;
    var loq = r.loq;
    var converted = null;
    var unitOk = true;
    var numeric = value != null;

    if (numeric && r.unitConflict) {
      note('R5', 'hold', 'The result is written with ' + r.cellUnit + ' but the unit recorded for it is ' + r.unit + '. Comparison stopped; correct one of them.');
      unitOk = false;
    } else if (numeric) {
      if (r.unitFromCell) note('R5', 'info', 'Unit ' + r.cellUnit + ' read from the result as written.');
      if (!p.unit) {
        // The specification records no unit (pH, enzyme numbers). Values are
        // compared as recorded; a unit on the result is only a note.
        if (r.unit && E.normUnit(r.unit) !== '') {
          note('R5', 'warn', 'The specification records no unit for this parameter; the result states ' + r.unit + '. Values are compared as recorded.');
        }
      } else if (!String(r.unit || '').trim()) {
        note('R5', 'hold', 'The result does not state a unit. It cannot be compared with the specification unit (' + p.unit + ').');
        unitOk = false;
      } else if (E.normUnit(r.unit) === E.normUnit(p.unit)) {
        // same unit as the specification: nothing to convert
      } else if (!E.unitInfo(r.unit) || !E.unitInfo(p.unit)) {
        note('R5', 'hold', 'Unit "' + r.unit + '" cannot be related to the specification unit ("' + p.unit + '"). Comparison stopped.');
        unitOk = false;
      } else {
        var cv = E.convert(value, r.unit, p.unit);
        if (!cv.ok) {
          note('R5', 'hold', 'Result unit ' + r.unit + ' cannot be converted to ' + p.unit + ' (' + cv.reason + ').');
          unitOk = false;
        } else {
          converted = { value: cv.value, shown: true, from: r.unit, to: p.unit, factor: cv.factor };
          note('R5', 'info', 'Reported in ' + r.unit + '; converted to ' + p.unit +
            (cv.factor != null && !cv.same ? ' (1 ' + r.unit + ' = ' + E.fmtNum(cv.factor) + ' ' + p.unit + ')' : '') +
            '. The converted value is printed beside the result.');
          value = cv.value;
          if (loq != null) {
            var lq = E.convert(loq, r.unit, p.unit);
            if (lq.ok) loq = lq.value;
          }
        }
      }
    }

    // ---- the LOQ column of a result with no number ("ND", "<LOQ") is in the
    // result unit: 0.003 mg/kg is 3 µg/kg, not 0.003 µg/kg
    if (!numeric && loq != null && !r.loqFromText && (r.qualifier === Q_ND || r.qualifier === Q_LT) &&
        p.unit && String(r.unit || '').trim() && E.normUnit(r.unit) !== E.normUnit(p.unit)) {
      var lqr = (E.unitInfo(r.unit) && E.unitInfo(p.unit)) ? E.convert(loq, r.unit, p.unit) : { ok: false };
      if (lqr.ok) {
        note('R5', 'info', 'The LOQ (' + E.fmtNum(loq) + ' ' + r.unit + ') is in the result unit and is converted to ' +
          E.fmtNum(lqr.value) + ' ' + p.unit + ' before it is compared with the limit.');
        loq = lqr.value;
      } else {
        note('R5', 'hold', 'The LOQ (' + E.fmtNum(loq) + ' ' + r.unit + ') cannot be related to the specification unit (' + p.unit +
          '). Comparison stopped; record the LOQ in ' + p.unit + '.');
        loq = null;
        unitOk = false;
      }
    }
    if (r.limitWord && !numeric) {
      note('R4', 'info', 'The result "' + r.reportedText + '" is read as ' + (r.qualifier === Q_ND ? 'not detected' : 'below the LOQ') +
        (r.lodText ? '; the detection limit written with it (' + r.lodText + ') is not used as the LOQ' : '') + '.');
    }
    if (r.loqNotPositive) note('R4', 'info', 'The LOQ given with this result is zero or below, so it is not used as the LOQ.');

    // ---- an LOQ written inside a "not detected" result: "ND (<0.5)"
    if (r.loqFromText && loq != null) {
      var lqUnit = r.loqUnit || r.unit;
      if (lqUnit && p.unit && E.normUnit(lqUnit) !== E.normUnit(p.unit)) {
        var lqc = (E.unitInfo(lqUnit) && E.unitInfo(p.unit)) ? E.convert(loq, lqUnit, p.unit) : { ok: false };
        if (lqc.ok) {
          note('R5', 'info', 'The LOQ written with the result (' + E.fmtNum(loq) + ' ' + lqUnit + ') is converted to ' +
            E.fmtNum(lqc.value) + ' ' + p.unit + '.');
          loq = lqc.value;
        } else {
          note('R5', 'hold', 'The LOQ written with the result (' + E.fmtNum(loq) + ' ' + lqUnit +
            ') cannot be related to the specification unit (' + p.unit + ').');
          loq = null;
        }
      }
      if (loq != null) {
        note('R4', 'info', 'LOQ read from the result as written ("' + r.loqText + '"): ' + E.fmtNum(loq) + (p.unit ? ' ' + p.unit : '') + '.');
      }
    }

    // ---- decimal commas: say how the number was read
    if (r.decimalComma) {
      note('R2', 'info', 'The result is written with a decimal comma and read with a decimal point' +
        (r.value != null ? ' (' + E.fmtNum(r.value) + ')' : '') + '.');
    }
    if (r.power && r.value != null) {
      note('R2', 'info', 'The result "' + r.power + '" is read as a power of ten: ' + E.fmtNum(r.value) + (r.unit ? ' ' + r.unit : '') + '.');
    }
    if (r.extra && r.value != null) {
      note('R2', 'info', 'Read ' + E.fmtNum(r.value) + ' from "' + r.reportedText + '". The rest of the text ("' + r.extra + '") is not checked.');
    }
    // a sampling plan beside the result is a warning, so it shows on a line that passes too
    if (r.plan && r.value != null) {
      note('R2', 'warn', /\bn\s*=/i.test(r.plan)
        ? 'The bracket ' + r.plan + ' is a sampling plan. Only the one result written here is judged: the result of each of the n sample units, ' +
          'and how many may lie between m and M (c), are not checked. Check every unit against the plan before release.'
        : 'The bracket ' + r.plan + ' gives the number and size of the test portions. Only the one result written here is judged; ' +
          'the portions are not compared with the sampling plan in the specification.');
    }
    if (r.gliadin && !/gliadin/i.test(String(p.label || '') + ' ' + String(p.key || '') + ' ' + String(p.unit || ''))) {
      note('R5', 'hold', 'The result is stated as gliadin ("' + r.reportedText + '"). Gluten is gliadin × 2 under Codex Standard 118-1979; enter the gluten figure, or record the limit as gliadin, before judging.');
    }
    ['max', 'min'].forEach(function (k) {
      if (typeof p[k] === 'string' && E.normNumText(p[k]).decimalComma) {
        note('R2', 'info', 'The ' + (k === 'max' ? 'limit' : 'minimum') + ' "' + p[k].trim() + '" is written with a decimal comma and read as ' +
          E.normNumText(p[k]).text.trim() + '.');
      }
    });

    var max = E.numOf(p.max), min = E.numOf(p.min), smax = E.numOf(p.supplierMax), smin = E.numOf(p.supplierMin);

    // ---- a limit cell that cannot be read as one limit is never compared
    var badLimit = false;
    ['min', 'max'].forEach(function (k) {
      var why = E.limitProblem(p[k], k);
      if (!why) return;
      badLimit = true;
      note('R2', 'hold', 'The ' + (k === 'max' ? 'maximum' : 'minimum') + ' in the specification, "' + p[k].trim() + '", ' + why +
        '. Nothing is compared; enter the lower limit under Min and the upper limit under Max.');
    });
    if (badLimit) {
      out.verdict = 'HOLD';
      return out;
    }

    // ---- limits present?
    if (max == null && min == null) {
      note('R2', 'hold', 'This specification version records no limit for the parameter. There is nothing to judge against.');
      out.verdict = 'HOLD';
      return out;
    }

    var dp = max != null ? E.dpOf(p.max) : E.dpOf(p.min);
    if (dp == null) dp = 0;
    if (p.unit && E.unitInfo(p.unit) && E.unitInfo(p.unit).group === 'logcount') dp = Math.max(dp, 2);

    var cmpValue = value;
    var rounded = E.round(cmpValue, dp);

    // "<35": 35 itself is outside, and the reported value is compared without rounding,
    // so 34.6 is inside and 35 is not. An inclusive limit is compared at its own decimals.
    var maxStrict = max != null && E.strictLimit(p.max, 'max');
    var minStrict = min != null && E.strictLimit(p.min, 'min');
    function overMax(v) { return maxStrict ? (v > max || close(v, max)) : (E.round(v, dp) > max && !close(E.round(v, dp), max)); }
    function underMin(v) { return minStrict ? (v < min || close(v, min)) : (E.round(v, dp) < min && !close(E.round(v, dp), min)); }

    // "< 0.05" is a bound, not a measurement: the number written after '<' is the LOQ.
    if ((r.qualifier === Q_LT) && loq == null && value != null) loq = value;

    function supplierNote() {
      if (smax == null) return;
      var supOut = E.strictLimit(p.supplierMax, 'max') ? (cmpValue > smax || close(cmpValue, smax)) : rounded > smax + 1e-12;
      if (!supOut) {
        note('R3', 'fail', 'This result is inside the supplier printed limit (' + E.supplierLimitText(p) +
          ') but outside the customer limit (' + E.limitText(p) + '). The customer limit governs this judgement.');
      } else {
        note('R3', 'fail', 'The result is outside both the supplier printed limit (' + E.supplierLimitText(p) +
          ') and the customer limit (' + E.limitText(p) + ').');
      }
    }

    // ---- R2 / R3: limit comparison (a plain reported value only; bounds are handled under R4)
    if (unitOk && cmpValue != null && r.qualifier !== Q_LT && r.qualifier !== Q_GT) {
      if (max != null) {
        if (maxStrict) {
          if (overMax(cmpValue)) {
            note('R2', 'fail', 'Result ' + E.fmtNum(cmpValue) + ' ' + p.unit + ' is ' + (close(cmpValue, max) ? 'at' : 'above') +
              ' the limit ' + E.limitText(p) + '. The limit is written as "less than", so ' + E.fmtNum(max) + ' itself is outside it.');
            supplierNote();
          } else {
            note('R2', 'info', 'Below the limit ' + E.limitText(p) + ' (compared as reported, without rounding, because the limit is written as "less than").');
          }
        } else if (rounded > max && !close(rounded, max)) {
          note('R2', 'fail', 'Result ' + E.fmtNum(cmpValue) + ' ' + p.unit + ' exceeds the limit ' + E.limitText(p) +
            ' (at ' + dp + ' decimal' + (dp === 1 ? '' : 's') + ': ' + E.fmtNum(rounded) + ').');
          supplierNote();
        } else if (close(rounded, max)) {
          note('R2', 'info', 'At the limit ' + E.limitText(p) + ' after rounding to ' + dp +
            ' decimal' + (dp === 1 ? '' : 's') + '. Treated as within the limit.');
        } else {
          note('R2', 'info', 'Within the limit ' + E.limitText(p) + ' (compared at ' + dp + ' decimal' + (dp === 1 ? '' : 's') + ').');
        }
      }
      if (min != null) {
        if (minStrict) {
          if (underMin(cmpValue)) {
            note('R2', 'fail', 'Result ' + E.fmtNum(cmpValue) + ' ' + p.unit + ' is ' + (close(cmpValue, min) ? 'at' : 'below') +
              ' the minimum ' + E.limitText(p) + '. The minimum is written as "more than", so ' + E.fmtNum(min) + ' itself is outside it.');
          } else {
            note('R2', 'info', 'Above the minimum ' + E.limitText(p) + ' (compared as reported, without rounding, because the minimum is written as "more than").');
          }
        } else if (rounded < min && !close(rounded, min)) {
          note('R2', 'fail', 'Result ' + E.fmtNum(cmpValue) + ' ' + p.unit + ' is below the minimum ' + E.limitText(p) +
            ' (at ' + dp + ' decimal' + (dp === 1 ? '' : 's') + ': ' + E.fmtNum(rounded) + ').');
        } else if (close(rounded, min)) {
          note('R2', 'info', 'At the minimum ' + E.limitText(p) + ' after rounding to ' + dp +
            ' decimal' + (dp === 1 ? '' : 's') + '. Treated as within the limit.');
        } else {
          note('R2', 'info', 'Above the minimum ' + E.limitText(p) + ' (compared at ' + dp + ' decimal' + (dp === 1 ? '' : 's') + ').');
        }
      }
    }

    // ---- an uncertainty written with the result: "4.8 ± 2.4"
    if (r.uncertainty != null && cmpValue != null) {
      var uCmp = r.uncertainty;
      if (converted) uCmp = converted.factor != null ? r.uncertainty * converted.factor : null;
      note('R2', 'info', 'The result is written with its uncertainty (' + r.uncertaintyText + '). The reported value ' + E.fmtNum(r.value) +
        ' is compared with the limit; the uncertainty is not added or subtracted.');
      if (unitOk && uCmp != null && r.qualifier !== Q_LT && r.qualifier !== Q_GT) {
        var hi = E.round(cmpValue + uCmp, dp), lo = E.round(cmpValue - uCmp, dp);
        if (max != null && !overMax(cmpValue) && overMax(maxStrict ? cmpValue + uCmp : hi)) {
          note('R2', 'warn', 'The value plus its uncertainty (' + E.fmtNum(cmpValue + uCmp) + ' ' + p.unit + ') is above the limit ' + E.limitText(p) +
            '. The result is not clearly inside the limit; record how your procedure treats measurement uncertainty.');
        }
        if (min != null && !underMin(cmpValue) && underMin(minStrict ? cmpValue - uCmp : lo)) {
          note('R2', 'warn', 'The value minus its uncertainty (' + E.fmtNum(cmpValue - uCmp) + ' ' + p.unit + ') is below the minimum ' + E.limitText(p) +
            '. The result is not clearly inside the limit; record how your procedure treats measurement uncertainty.');
        }
      }
    }

    // ---- R4: < LOQ, ND and "greater than" values
    if ((r.qualifier === Q_ND || r.qualifier === Q_LT) && !(unitOk === false && !numeric)) {
      if (r.qualifier === Q_ND && max == null && min == null) {
        note('R4', 'info', 'Not detected; no limit recorded for this parameter.');
      } else {
        var specLoq = E.numOf(p.loq);
        // an LOQ of 0 or less in the specification is not an LOQ (on a log10 scale 0 is 1 CFU/g and stays)
        if (loq == null && specLoq != null && specLoq <= 0 && !(E.unitInfo(p.unit) && E.unitInfo(p.unit).group === 'logcount')) {
          note('R4', 'info', 'The LOQ in the specification (' + String(p.loq).trim() + ') is not above zero and is not used.');
          specLoq = null;
        }
        var loqUsed = loq != null ? loq : specLoq;
        if (loqUsed == null) {
          note('R4', 'hold', 'The result is reported below the limit of quantification but the LOQ is not stated. ' +
            'Without the LOQ the result cannot be shown to be inside the limit.');
        } else {
          // "≤10" and "<=10" include 10; "<10" does not
          var atOrBelow = /^\s*(?:≤|<\s*=|=\s*<)/.test(String(r.reportedText || '')) ||
            /^\s*(?:≤|<\s*=|=\s*<)/.test(String((result && result.qualifier) || ''));
          var loqDp = Math.max(dp, E.decimals(loqUsed));
          var loqRounded = E.round(loqUsed, loqDp);
          var shown = min != null && min > 0 ? '. The maximum is met.' : '. Conformance is demonstrated.';
          if (max != null) {
            if (loqRounded < max && !close(loqRounded, max)) {
              note('R4', 'info', 'Below LOQ ' + E.fmtNum(loqUsed) + ' ' + p.unit + ', and the LOQ is below the limit ' +
                E.limitText(p) + shown);
            } else if (maxStrict && close(loqRounded, max) && atOrBelow) {
              note('R4', 'hold', 'The result is written as "at or below" ' + E.fmtNum(loqUsed) + ' ' + p.unit + ', which includes ' + E.fmtNum(max) +
                ' itself; the limit ' + E.limitText(p) + ' does not. The result cannot show that the lot is inside the limit.');
            } else if (maxStrict && close(loqRounded, max)) {
              note('R4', 'info', 'Below LOQ ' + E.fmtNum(loqUsed) + ' ' + p.unit + ', and the limit ' + E.limitText(p) +
                ' asks for less than the same number' + shown);
            } else {
              note('R4', 'hold', 'The LOQ (' + E.fmtNum(loqUsed) + ' ' + p.unit + ') is at or above the limit ' +
                E.limitText(p) + '. A result below LOQ cannot show that the lot is inside the limit.');
            }
          }
          // a range needs both ends: "<10" is inside 5 – 20 only if it is also shown to be above 5
          if (min != null && !(max != null && min <= 0)) {
            if (loqRounded <= min) {
              note('R4', 'fail', 'The result is below LOQ ' + E.fmtNum(loqUsed) + ' ' + p.unit +
                ', which is at or below the minimum ' + E.limitText(p) + '. The minimum is not met.');
            } else {
              note('R4', 'hold', 'The result is below LOQ ' + E.fmtNum(loqUsed) + ' ' + p.unit +
                '; the true value may be above or below the minimum ' + E.limitText(p) + '.');
            }
          }
        }
      }
    } else if (r.qualifier === Q_GT) {
      if (max != null && rounded >= max) {
        note('R4', 'fail', 'Reported as greater than ' + E.fmtNum(cmpValue) + ' ' + p.unit +
          '. The true value is at least that, which is at or above the limit ' + E.limitText(p) + '.');
      } else {
        note('R4', 'hold', 'Reported as greater than ' + E.fmtNum(cmpValue) + ' ' + p.unit +
          '. The true value is not stated, so the limit ' + E.limitText(p) + ' cannot be confirmed.');
      }
    }

    // ---- R6: method
    var specMethod = String(p.method || '').trim();
    var resMethod = String(r.method || '').trim();
    if (specMethod) {
      if (GENERIC_METHODS.indexOf(resMethod.toLowerCase()) >= 0) {
        if (p.methodRequired === false) {
          note('R6', 'info', 'No method stated. This specification does not require one for this parameter.');
        } else {
          note('R6', 'hold', 'The specification names method ' + specMethod + '; the result does not state a method.');
        }
      } else if (!sameMethod(resMethod, specMethod)) {
        note('R6', 'warn', 'Result method ' + resMethod + ' differs from the method named in the specification (' +
          specMethod + '). Comparison kept; confirm the methods are equivalent.');
      }
    } else if (resMethod && GENERIC_METHODS.indexOf(resMethod.toLowerCase()) >= 0) {
      note('R6', 'warn', 'The result states no specific test method.');
    }

    // ---- optional parameter with a value: still judged
    // ---- verdict precedence: fail > hold > pass
    if (out.notes.some(function (n) { return n.kind === 'fail'; })) out.verdict = 'FAIL';
    else if (out.notes.some(function (n) { return n.kind === 'hold'; })) out.verdict = 'HOLD';
    else out.verdict = 'PASS';

    if (converted) {
      out.converted = converted;
      out.resultText = resultText(p, r, converted);
    }
    if (r.note) out.resultNote = r.note;
    return out;
  };

  /* ============================================================
   * Lot judgement
   * ============================================================ */

  function isoDate(d) {
    if (!d) return '';
    var s = String(d);
    return s.length >= 10 ? s.slice(0, 10) : s;
  }
  E.isoDate = isoDate;

  function daysBetween(a, b) {
    if (!a || !b) return null;
    var A = Date.parse(a + 'T00:00:00Z'), B = Date.parse(b + 'T00:00:00Z');
    if (isNaN(A) || isNaN(B)) return null;
    return Math.round((B - A) / 86400000);
  }

  E.findResult = function (lot, key) {
    var list = (lot && lot.results) || [];
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    return null;
  };

  /**
   * Judge a lot against one specification version.
   * @param {object} lot
   * @param {object} spec  {id, productId, version, effectiveFrom, scope, customerId, parameters[]}
   * @param {object} opts  {customerName, productName, today}
   */
  E.judgeLot = function (lot, spec, opts) {
    opts = opts || {};
    var params = (spec && spec.parameters) || [];
    var rows = params.map(function (p) { return E.judgeParam(p, E.findResult(lot, p.key)); });

    var counts = { total: rows.length, pass: 0, fail: 0, hold: 0, notReported: 0, optionalMissing: 0 };
    rows.forEach(function (r) {
      if (r.verdict === 'PASS') counts.pass++;
      else if (r.verdict === 'FAIL') counts.fail++;
      else if (r.verdict === 'HOLD') counts.hold++;
      else if (r.verdict === 'NOT REPORTED') {
        if (r.mode === 'optional') counts.optionalMissing++;
        else counts.notReported++;
      }
    });

    var specKeys = params.map(function (p) { return p.key; });
    var extra = ((lot && lot.results) || []).filter(function (r) { return specKeys.indexOf(r.key) < 0; })
      .map(function (r) { return { key: r.key, label: r.label || r.key, value: r.value, unit: r.unit }; });

    var flags = [];
    var mfg = isoDate(lot && lot.manufacturedOn);
    var tested = isoDate(lot && lot.testedOn);
    var eff = isoDate(spec && spec.effectiveFrom);

    // ---- R7: specification version vs lot dates
    if (eff && mfg && mfg < eff) {
      flags.push({
        code: 'R7', severity: 'warn',
        text: 'This lot was manufactured on ' + mfg + ', before specification v' + spec.version +
          ' took effect on ' + eff + '. The judgement uses v' + spec.version + '; check whether an earlier version governs this lot.'
      });
    }
    if (!eff) {
      flags.push({ code: 'R7', severity: 'warn', text: 'This specification version has no effective date recorded.' });
    }

    // ---- R8: date integrity
    if (mfg && tested && tested < mfg) {
      flags.push({
        code: 'R8', severity: 'error',
        text: 'The test date (' + tested + ') is before the manufacture date (' + mfg + '). The dates are not possible; the lot cannot be released on this record.'
      });
    }
    if (!mfg) flags.push({ code: 'R8', severity: 'warn', text: 'No manufacture date recorded for this lot.' });
    if (!tested) flags.push({ code: 'R8', severity: 'warn', text: 'No test date recorded for this lot.' });
    var bb = isoDate(lot && lot.bestBefore);
    var ship = isoDate(lot && lot.shipDate);
    if (bb && ship && ship > bb) {
      flags.push({
        code: 'R8', severity: 'warn',
        text: 'The ship date (' + ship + ') is after the best-before date (' + bb + '). Shelf life does not cover the shipment.'
      });
    }
    if (bb && tested) {
      var remaining = daysBetween(tested, bb);
      if (remaining != null && remaining <= 0) {
        flags.push({ code: 'R8', severity: 'error', text: 'The best-before date (' + bb + ') is on or before the test date (' + tested + ').' });
      }
    }

    // ---- extras
    if (extra.length) {
      flags.push({
        code: 'R1', severity: 'warn',
        text: extra.length + ' recorded result' + (extra.length === 1 ? '' : 's') + ' (' +
          extra.map(function (e) { return e.label; }).join(', ') + ') do not belong to this specification version. Check the product and the specification.'
      });
    }

    // ---- disposition
    var errorFlag = flags.some(function (f) { return f.severity === 'error'; });
    var missing = counts.hold + counts.notReported;
    var disposition;
    if (counts.total === 0) disposition = 'HOLD';
    else if (counts.fail > 0 && missing === 0 && !errorFlag) disposition = 'REJECT';
    else if (counts.fail > 0 || missing > 0 || errorFlag) disposition = 'HOLD';
    else disposition = 'RELEASE';

    var reasons = [];
    rows.forEach(function (r) {
      r.notes.forEach(function (n) {
        if (n.kind === 'fail' || n.kind === 'hold') {
          reasons.push({ code: n.code, kind: n.kind, param: r.label, text: n.text });
        }
      });
    });
    flags.forEach(function (f) {
      if (f.severity === 'warn' || f.severity === 'error') {
        reasons.push({ code: f.code, kind: f.severity === 'error' ? 'fail' : 'hold', text: f.text });
      }
    });

    var headline;
    if (counts.total === 0) headline = 'No parameters in this specification version';
    else {
      var bits = [];
      if (counts.fail) bits.push(counts.fail + ' fail');
      if (counts.hold) bits.push(counts.hold + ' hold');
      if (counts.notReported) bits.push(counts.notReported + ' not reported');
      if (!bits.length) bits.push('all ' + counts.total + ' parameter' + (counts.total === 1 ? '' : 's') + ' pass');
      headline = bits.join(', ');
    }
    var errCodes = flags.filter(function (f) { return f.severity === 'error'; }).map(function (f) { return f.code; });
    if (errCodes.length) headline += ' · ' + errCodes.join('/') + ' record error';

    return {
      lotId: lot && lot.id,
      lotNumber: lot && lot.lotNumber,
      specId: spec && spec.id,
      specVersion: spec && spec.version,
      specEffectiveFrom: eff,
      specScope: spec && spec.scope,
      specLabel: (spec && spec.label) || ('spec v' + (spec && spec.version)),
      customerId: spec && spec.customerId,
      customerName: opts.customerName || '',
      productName: opts.productName || '',
      params: rows,
      counts: counts,
      extra: extra,
      flags: flags,
      reasons: reasons,
      disposition: disposition,
      headline: headline,
      blockedByDateError: errorFlag
    };
  };

  E.judgeLotForSpecs = function (lot, specs, opts) {
    return (specs || []).map(function (s) { return E.judgeLot(lot, s, opts); });
  };

  E.dispositionLabel = function (d) {
    return d === 'RELEASE' ? 'Release' : d === 'REJECT' ? 'Reject' : d === 'HOLD' ? 'Hold' : '—';
  };

  /* ============================================================
   * R9 — recording a disposition
   * ============================================================ */

  E.canFinalize = function (judgement, approval) {
    var missing = [];
    var a = approval || {};
    if (!String(a.approver || '').trim()) missing.push('approver');
    if (!String(a.date || '').trim()) missing.push('date');
    var wantsRelease = a.disposition === 'RELEASE';
    if (!wantsRelease && !String(a.reason || '').trim()) missing.push('reason');
    if (wantsRelease && judgement && judgement.disposition !== 'RELEASE') {
      missing.push('release blocked');
    }
    return { ok: missing.length === 0, missing: missing };
  };

  /* ============================================================
   * Specification versioning
   * ============================================================ */

  E.specLabel = function (spec, customerName) {
    var who = spec.scope === 'customer' ? (customerName || 'Customer') : 'In-house';
    return who + ' spec v' + spec.version + (spec.effectiveFrom ? ' (' + spec.effectiveFrom + ')' : '');
  };

  E.diffSpecs = function (older, newer) {
    var out = { added: [], removed: [], changed: [] };
    if (!older || !newer) return out;
    var byKey = {};
    (older.parameters || []).forEach(function (p) { byKey[p.key] = p; });
    (newer.parameters || []).forEach(function (p) {
      var o = byKey[p.key];
      if (!o) { out.added.push(p); return; }
      var fields = ['min', 'max', 'unit', 'method', 'kind', 'requirement', 'basis', 'supplierMax', 'supplierMin', 'loq', 'required'];
      var changes = [];
      fields.forEach(function (f) {
        if (String(o[f] == null ? '' : o[f]) !== String(p[f] == null ? '' : p[f])) {
          changes.push({ field: f, from: o[f], to: p[f] });
        }
      });
      if (changes.length) out.changed.push({ key: p.key, label: p.label, changes: changes });
      delete byKey[p.key];
    });
    Object.keys(byKey).forEach(function (k) { out.removed.push(byKey[k]); });
    return out;
  };

  /* ============================================================
   * CSV import of results
   * ============================================================ */

  function splitCsvLine(line, delim) {
    var fields = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var c = line.charAt(i);
      if (inQ) {
        if (c === '"') {
          if (line.charAt(i + 1) === '"') { cur += '"'; i++; }
          else inQ = false;
        } else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === delim) { fields.push(cur); cur = ''; }
      else cur += c;
    }
    fields.push(cur);
    return fields;
  }

  E.detectDelimiter = function (line) {
    var cands = [',', ';', '\t', '|'];
    var best = ',', bestN = -1;
    cands.forEach(function (d) {
      var n = line.split(d).length;
      if (n > bestN) { bestN = n; best = d; }
    });
    return best;
  };

  /**
   * Parse a result table pasted from a lab file.
   * Header row is required; accepted column names are listed below.
   */
  E.parseCsv = function (text) {
    var lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    var out = { rows: [], errors: [], header: null, delimiter: null };
    if (!lines.length) { out.errors.push('Nothing pasted.'); return out; }
    var delim = E.detectDelimiter(lines[0]);
    out.delimiter = delim;
    var header = splitCsvLine(lines[0], delim).map(function (h) { return h.trim().toLowerCase(); });
    var idx = {
      label: pick(header, ['parameter', 'param', 'test', 'analysis', 'determination', 'item']),
      value: pick(header, ['result', 'value', 'reported', 'finding']),
      unit: pick(header, ['unit', 'uom', 'units']),
      method: pick(header, ['method', 'test method', 'procedure']),
      // a detection limit is not an LOQ: an LOD, DL or MDL column is kept as a note, not used for R4
      loq: pick(header, LOQ_NAMES),
      lod: pick(header, LOD_NAMES),
      qualifier: pick(header, ['qualifier', 'qual', 'operator']),
      note: pick(header, ['note', 'notes', 'remark', 'comment'])
    };
    // one column for both limits: "LOD/LOQ", "DL / QL", "LOQ | LOD" with cells such as "0.01/0.03"
    var loqPart = idx.loq < 0 ? pickPart(header, LOQ_NAMES) : null;
    var lodPart = idx.lod < 0 ? pickPart(header, LOD_NAMES) : null;
    if (loqPart) idx.loq = loqPart.col;
    if (lodPart) idx.lod = lodPart.col;
    out.header = idx;
    if (idx.label < 0) {
      out.errors.push('No "Parameter" column found in the header row. Paste the table with a header line such as: Parameter,Result,Unit,Method,LOQ');
      return out;
    }
    if (idx.value < 0) {
      out.errors.push('No "Result" column found in the header row.');
      return out;
    }
    for (var i = 1; i < lines.length; i++) {
      var f = splitCsvLine(lines[i], delim);
      var label = (f[idx.label] || '').trim();
      if (!label) { out.errors.push('Line ' + (i + 1) + ': no parameter name, skipped.'); continue; }
      var cell = idx.value >= 0 ? (f[idx.value] || '') : '';
      // outside a comma file "1,000" and "1.000" are 1.000 or 1000 (thousands): not read, kept as written
      var commaCell = delim !== ',' && E.commaAmbiguous(cell);
      if (delim !== ',' && !commaCell) cell = cell.replace(/(\d),(\d)/g, '$1.$2');
      var parsed = commaCell ? { value: null, qualifier: Q_NR, text: cell.trim() } : E.parseResultCell(cell);
      var qual = idx.qualifier >= 0 ? E.parseQualifier(f[idx.qualifier]) : '';
      if (qual && !commaCell) parsed.qualifier = qual;
      var loqCell = limitCell(idx.loq >= 0 ? partOf(f[idx.loq], loqPart) : '', delim);
      var lodCell = limitCell(idx.lod >= 0 ? partOf(f[idx.lod], lodPart) : '', delim);
      var note = idx.note >= 0 ? (f[idx.note] || '').trim() : '';
      var addNote = function (t) { note = note ? note + ' ' + t : t; };
      if (commaCell) addNote('Result "' + cell.trim() + '" can be read as 1.000 or as 1000 (a comma or point before three digits in a semicolon or tab separated table). Not judged.');
      if (loqCell.ambiguous) addNote('LOQ "' + loqCell.text + '" can be read as 1.000 or as 1000 (a comma or point before three digits in a semicolon or tab separated table). Not used as the LOQ.');
      if (loqCell.notPositive) addNote('LOQ "' + loqCell.text + '" is zero or below. Not used as the LOQ.');
      var split = loqPart || lodPart;
      if (split && limitCell(f[split.col], delim).value != null && partOf(f[split.col], split) === '') {
        var splitNote = 'Limits column "' + split.title + '": "' + String(f[split.col]).trim() + '" cannot be split into ' +
          split.n + ' values. Not used as the LOQ.';
        note = note ? note + ' ' + splitNote : splitNote;
      }
      if (loqCell.value == null && lodCell.value != null) {
        var lodNote = 'Detection limit (LOD column): ' + lodCell.text + '. Not used as the LOQ.';
        note = note ? note + ' ' + lodNote : lodNote;
      }
      out.rows.push({
        line: i + 1,
        label: label,
        value: parsed.value,
        qualifier: parsed.qualifier,
        unit: (idx.unit >= 0 ? (f[idx.unit] || '').trim() : '') || (parsed.value != null && parsed.cellUnit ? parsed.cellUnit : ''),
        method: idx.method >= 0 ? (f[idx.method] || '').trim() : '',
        loq: loqCell.value,
        lod: lodCell.value,
        note: note,
        raw: cell
      });
    }
    return out;
  };

  var LOQ_NAMES = ['loq', 'limit of quantification', 'limit of quantitation', 'quantification limit',
    'quantitation limit', 'lq', 'ql', 'lor', 'limit of reporting', 'reporting limit', 'rl', 'pql',
    'practical quantitation limit'];
  var LOD_NAMES = ['lod', 'limit of detection', 'detection limit', 'dl', 'mdl', 'method detection limit'];

  // A header naming several limits in one column ("LOD/LOQ", "DL / QL", "LOQ | LOD"; a unit in
  // brackets at the end is ignored): the column and the position of the first name found.
  function pickPart(header, names) {
    for (var c = 0; c < header.length; c++) {
      var parts = header[c].replace(/\s*[(\[][^)\]]*[)\]]\s*$/, '').split(/\s*[\/|&]\s*|\s+and\s+/);
      if (parts.length < 2) continue;
      for (var k = 0; k < parts.length; k++) {
        if (names.indexOf(parts[k]) >= 0) return { col: c, pos: k, n: parts.length, title: header[c] };
      }
    }
    return null;
  }

  // The value at that position in the cell ("0.01/0.03", "0.01 / 0.03", "<0.01 | <0.03",
  // "0.01 mg/kg / 0.03 mg/kg"). A cell that does not split into as many values gives ''.
  function partOf(raw, part) {
    var text = String(raw == null ? '' : raw).trim();
    if (!part) return text;
    var cells = text.split(/\s*\|\s*|\s+\/\s+|(?<=[\d.,])\s*\/\s*(?=[<≤>\d.,])/);
    return cells.length === part.n ? cells[part.pos].trim() : '';
  }

  // A limit cell ("0.05", "<0.05", "0,05" in a semicolon file, "0.05 mg/kg"). A cell with no
  // digit ("—", "N/A", "ND", "-") is no limit, not zero.
  function limitCell(raw, delim) {
    var text = String(raw == null ? '' : raw).trim();
    if (!/\d/.test(text)) return { value: null, text: '' };
    if (delim !== ',' && E.commaAmbiguous(text)) return { value: null, text: text, ambiguous: true };
    var t = delim !== ',' ? text.replace(/(\d),(\d)/g, '$1.$2') : text;
    var v = Number(t.replace(/[^0-9.eE+-]/g, ''));
    if (!isFinite(v)) return { value: null, text: text };
    // a limit of zero or below is not a limit: "LOQ 0" would show any result inside any limit
    if (!(v > 0)) return { value: null, text: text, notPositive: true };
    return { value: v, text: text };
  }

  // A number such as "1,000", "<2,500" or "1.000": one comma or point, one to three digits before it (not 0)
  // and exactly three after it. In a semicolon or tab separated table it is 1.000 or 1000 (a European file
  // writes 1000 as "1.000"), and which one is not known. "0,050", "1,5", "1,000,000" and "12,500.5" are not.
  E.commaAmbiguous = function (raw) {
    return /(^|[^\d.,])[1-9]\d{0,2}[.,]\d{3}(?![\d.,])/.test(String(raw == null ? '' : raw));
  };

  function pick(header, names) {
    for (var i = 0; i < names.length; i++) {
      var j = header.indexOf(names[i]);
      if (j >= 0) return j;
    }
    return -1;
  }

  function nameKey(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  /**
   * Map parsed CSV rows onto a specification's parameters.
   * Exact key or label match first, then a label containing the other.
   */
  E.mapRows = function (rows, parameters) {
    var byKey = {}, byLabel = {};
    parameters.forEach(function (p) {
      byKey[nameKey(p.key)] = p;
      byLabel[nameKey(p.label || p.key)] = p;
    });
    return (rows || []).map(function (r) {
      var k = nameKey(r.label);
      var hit = byKey[k] || byLabel[k] || null;
      if (!hit) {
        for (var i = 0; i < parameters.length; i++) {
          var pk = nameKey(parameters[i].label || parameters[i].key);
          if (pk && (pk.indexOf(k) === 0 || k.indexOf(pk) === 0)) { hit = parameters[i]; break; }
        }
      }
      return {
        row: r,
        param: hit,
        error: hit ? null : 'No parameter in this specification matches "' + r.label + '"'
      };
    });
  };

  /* ============================================================
   * Backup validation
   * ============================================================ */

  E.validateBackup = function (obj) {
    var problems = [];
    if (!obj || typeof obj !== 'object') return { ok: false, problems: ['The file is not a JSON object.'] };
    if (obj.app !== 'CoaDesk') problems.push('This file was not exported by CoaDesk (missing "app" field).');
    if (!obj.data || typeof obj.data !== 'object') problems.push('The file has no "data" section.');
    else {
      ['products', 'specs', 'customers', 'lots'].forEach(function (k) {
        if (obj.data[k] != null && !Array.isArray(obj.data[k])) problems.push('"' + k + '" must be a list.');
      });
      if (Array.isArray(obj.data.specs)) {
        obj.data.specs.forEach(function (s, i) {
          if (!s || !s.id) problems.push('Spec #' + i + ' has no id.');
          if (s && !Array.isArray(s.parameters)) problems.push('Spec #' + i + ' has no parameters list.');
        });
      }
    }
    if (obj.schema != null && Number(obj.schema) > E.SCHEMA) {
      problems.push('The file was written by a newer version of CoaDesk (schema ' + obj.schema + ').');
    }
    return { ok: problems.length === 0, problems: problems };
  };

  root.CD = CD;
  CD.Engine = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = E;
})(typeof window !== 'undefined' ? window : this);
