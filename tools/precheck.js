/*
 * CoaDesk — free COA pre-check
 *
 * Six presence checks on pasted certificate text. No network, no model: regular
 * expressions only, so the same text always gives the same answer. It does not
 * judge values — it says whether the certificate carries what a receiving site
 * needs before a value can be judged at all. A number in the limit column is not
 * counted as a result: "NMT 0.1 mg/kg — Complies" is a limit and a conclusion.
 */
(function (root) {
  'use strict';
  var P = {};

  var DATE = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{2,4}\b/i;
  var APPROVAL = /\b(?:approved|approval|authoris|authoriz|signed|signature|checked|released|prepared|responsible|QA|QC|quality manager)\b/i;
  var SPEC_REF = /\b(?:spec(?:ification)?|standard|requirement)\b[^\n]{0,30}?(?:no\.?|number|ref\.?|id)?\s*[:#]?\s*/i;
  var SPEC_VERSION = /(?:\bv(?:er)?\.?\s*\d+|\brev(?:ision)?\.?\s*\d+|\bissue\s*\d+|\beffective\s+(?:date\s+)?\d{4}|\bupdated?\s+\d{4}|\b20\d{2}-\d{2}-\d{2}\b)/i;
  var METHOD = /(?:\b(?:iso|aoac|usp|en|din|astm|fcc|gb|ks|ip|nmkl|bam|jecfa)\b\s*[-– ]?\s*\d{2,}|\bmethod\s*[:#]|\bHPLC\b|\bGC[-\s]?MS\b|\bLC[-\s]?MS\b|\bICP[-\s]?MS\b|\btitrimetric\b|\bphotometric\b|\brefractometric\b)/i;
  var LIMIT = /(?:≤|≥|<=|>=|\bNMT\b|\bNLT\b|not more than|not less than|\bmax(?:imum)?\.?\b|\bmin(?:imum)?\.?\b|\blimit\b|\bacceptance\b)/i;
  // Units a result is printed in. A unit must not run on into a letter or digit ("10 %" counts, "10 mgx" does not).
  var UNIT = '(?:%|cfu\\s*\\/?\\s*(?:\\d+\\s*)?(?:g|ml)|mpn\\s*\\/?\\s*(?:100\\s*)?(?:g|ml)|log\\s*(?:10)?(?:\\s*cfu\\s*\\/?\\s*g)?|mg\\s*\\/\\s*(?:kg|100\\s?g|g|l)|[µμu]g\\s*\\/\\s*(?:kg|g|l)|ng\\s*\\/\\s*(?:kg|g)|g\\s*\\/\\s*(?:100\\s?g|kg|l)|ppm|ppb|meq\\s*\\/\\s*kg|iu\\s*\\/\\s*g|ml|dn)(?![a-z0-9µμ])';
  // A number as certificates print it: 9.4, 0,05, 100,000, 1.2 x 10^5, 1.2 × 10⁵, 1.2E+5.
  var NUM = '\\d+(?:[.,]\\d+)*(?:\\s*[x×*]\\s*10\\s*(?:\\^\\s*[-−]?\\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)|\\s*[eE]\\s*[+-]?\\d+)?';
  var NUMBER_UNIT = new RegExp('-?' + NUM + '\\s*' + UNIT, 'i');
  // The limit column: a comparison word or sign with its number (and unit), "10.0 % max", or a range "4.0 – 5.0 %".
  var COMPARE = '(?:≤|≥|<=|>=|=<|=>|\\bNMT\\b|\\bNLT\\b|\\bnot\\s+more\\s+than\\b|\\bnot\\s+less\\s+than\\b|\\bless\\s+than\\s+or\\s+equal\\s+to\\b|\\bat\\s+(?:most|least)\\b|\\bup\\s+to\\b|\\bmax(?:imum)?\\b\\.?|\\bmin(?:imum)?\\b\\.?)';
  var LIMIT_SPANS = [
    new RegExp(COMPARE + '\\s*[:=]?\\s*' + NUM + '(?:\\s*' + UNIT + ')?', 'gi'),
    new RegExp(NUM + '(?:\\s*' + UNIT + ')?\\s*(?:max(?:imum)?|min(?:imum)?)\\b\\.?', 'gi'),
    new RegExp(NUM + '(?:\\s*' + UNIT + ')?\\s*(?:-|–|—|~|\\bto\\b)\\s*' + NUM + '(?:\\s*' + UNIT + ')?', 'gi')
  ];
  // Method references and dates carry numbers that are not results.
  var NOT_RESULT = [
    /\b(?:iso|aoac|usp|en|din|astm|fcc|gb|ks|ip|nmkl|bam|jecfa|afnor|aocs|aacc|icumsa)\b\s*[-– ]?\s*[\w.:\-\/]*\d[\w.:\-\/]*/gi,
    /\bph\.?\s*eur\.?\s*[\d.]+/gi, /\busp\s*<\d+>/gi, /\b(?:sop|wi|qc|qa)[-\s]?\d[\w.\-\/]*/gi,
    /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4}\b|\b\d{1,2}[\s\-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s\-]+\d{2,4}\b/gi
  ];
  var UNIT_TOKEN = new RegExp('(?:^|[\\s|(\\[])' + UNIT + '(?=$|[\\s|)\\]])', 'i');
  var BARE_NUMBER = /(?:^|[\s|(:])[<>]?\s*\d+(?:[.,]\d+)?(?:\s*[x×*]\s*10\s*(?:\^\s*[-−]?\d+|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)|[eE][+-]?\d+)?(?=$|[\s|);])/;
  var PH_LINE = /^\s*(?:ph|ph value|ph \(\d+\s*%\))\b/i;
  var CONCLUSION_ONLY = /\b(?:conforms?|complies?|compliance|pass(?:es)?|within specification|satisfactory|OK)\b/i;

  function snippet(text, re) {
    var m = text.match(re);
    if (!m) return '';
    var i = text.indexOf(m[0]);
    var lineStart = text.lastIndexOf('\n', i) + 1;
    var lineEnd = text.indexOf('\n', i);
    if (lineEnd < 0) lineEnd = text.length;
    var line = text.slice(lineStart, lineEnd).trim();
    return line.length > 110 ? line.slice(0, 107) + '…' : line;
  }

  /*
   * Finds a measured result, line by line. The limit column is taken out first, because "NMT 0.1 mg/kg"
   * next to "Complies" is a limit and a conclusion, not a result. What is left counts as a result when it
   * has a number with a unit ("0.02 mg/kg", "< 0.05 mg/kg"), or a bare number on a line whose unit is
   * printed in its own column or with the limit ("Moisture  %  ≤ 12.0  10.5", "≤ 12.0 %  10.5"), or on a pH line.
   */
  // Table headings, whole cell: "Specification" | "Result" | "Conclusion".
  var HEAD_SPEC = /^(?:(?:product |quality |acceptance )?(?:spec(?:ification)?s?|limits?|requirements?|criteria|standards?)|max(?:imum)?\.?|acceptance)(?:\s*(?:limits?|range|value))?(?:\s*\([^)]*\))?$/i;
  var HEAD_RESULT = /^(?:test |analytical |analysis )?(?:results?|found|actual|observed|measured)(?:\s*values?)?(?:\s*\([^)]*\))?$/i;
  var HEAD_VERDICT = /^(?:conclusions?|conformity|compliance|status|verdict|judge?ments?|assessment|evaluation|pass\s*\/\s*fail|remarks?)$/i;
  function cellsOf(line) {
    var sep = line.indexOf('|') >= 0 ? /\s*\|\s*/ : (line.indexOf('\t') >= 0 ? /[ ]*\t[ ]*/ : /\s{2,}/);
    return line.trim().replace(/^\|\s*|\s*\|$/g, '').split(sep);
  }
  // Columns of a heading row that names both a limit and a result; null for any other line.
  function headingOf(line) {
    var cells = cellsOf(line), h = { n: cells.length, spec: -1, result: -1, verdict: false };
    cells.forEach(function (c, i) {
      c = c.trim();
      if (h.spec < 0 && HEAD_SPEC.test(c)) h.spec = i;
      else if (h.result < 0 && HEAD_RESULT.test(c)) h.result = i;
      else if (HEAD_VERDICT.test(c)) h.verdict = true;
    });
    return h.spec >= 0 && h.result >= 0 ? h : null;
  }

  function findResult(text) {
    var head = null;
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var h = headingOf(line);
      if (h) { head = h; continue; }
      if (!line.trim()) { head = null; continue; }
      var rest = line, limitUnit = false;
      // Under a heading with a limit column and a result column, a "<10 cfu/g" in the limit column is the limit.
      // Without that heading a "<" number stays a result, as laboratories print "< 0.05 mg/kg" next to "Pass".
      if (head) {
        var cells = cellsOf(line);
        if (cells.length === head.n) {
          if (new RegExp(UNIT, 'i').test(cells[head.spec])) limitUnit = true;
          cells.splice(head.spec, 1);
          rest = cells.join('  ');
        }
      }
      NOT_RESULT.forEach(function (re) { rest = rest.replace(re, ' '); });
      LIMIT_SPANS.forEach(function (re) {
        rest = rest.replace(re, function (m) { if (new RegExp(UNIT, 'i').test(m)) limitUnit = true; return ' '; });
      });
      if (NUMBER_UNIT.test(rest)) return { ok: true, line: line };
      if ((limitUnit || UNIT_TOKEN.test(rest) || PH_LINE.test(line)) && BARE_NUMBER.test(rest)) return { ok: true, line: line };
    }
    return { ok: false, line: '' };
  }

  var ITEMS = [
    {
      id: 'lot', label: 'Lot or batch identity',
      re: /\b(?:lot|batch)\s*(?:no\.?|number|#|id)?\s*[:.#]?\s*([A-Za-z0-9][A-Za-z0-9\-\/\.]{2,})/i,
      why: 'Without a lot number the certificate belongs to no particular shipment, and a re-test or a claim cannot be tied to it.',
      ask: 'Give the lot number on the certificate, exactly as it appears on the label and the delivery note.'
    },
    {
      id: 'spec', label: 'Specification reference and version',
      re: null,
      test: function (text) { return SPEC_REF.test(text) && SPEC_VERSION.test(text); },
      snippetFor: function (text) { return snippet(text, /\b(?:spec(?:ification)?|standard)\b[^\n]{0,60}/i); },
      why: 'A result is in or out of specification only against a named version. Limits change, and a certificate that does not name the version cannot be checked later.',
      ask: 'State which specification and which version (or revision/effective date) the results are against.'
    },
    {
      id: 'method', label: 'Test method',
      re: METHOD,
      why: 'The same parameter gives different numbers under different methods. A result without a method cannot be compared with a limit that names one.',
      ask: 'Add the test method for each parameter (ISO/AOAC/USP number, or the in-house method reference).'
    },
    {
      id: 'limit', label: 'Specification limit for each parameter',
      re: LIMIT,
      snippetFor: function (text) {
        return snippet(text, /(?:≤|≥|<=|>=|\bNMT\b|\bNLT\b|not more than|not less than|\bmax(?:imum)?\.?|\bmin(?:imum)?\.?)[^\n]{0,70}/i);
      },
      why: 'A number on its own is not a result. It only means something next to the limit it was compared with.',
      ask: 'Print the limit beside each result (NMT / maximum / minimum, with the unit).'
    },
    {
      id: 'result', label: 'Numeric result with a unit',
      re: null,
      test: function (text) { return findResult(text).ok; },
      snippetFor: function (text) { var l = findResult(text).line.trim(); return l.length > 110 ? l.slice(0, 107) + '…' : l; },
      why: '"Conforms" is a conclusion, not a measurement. The receiving site has to apply its own limit, which it can only do with the number and the unit.',
      ask: 'Report each result as a number with its unit (or ND / < LOQ with the LOQ value and unit).'
    },
    {
      id: 'approval', label: 'Named approver and a date',
      re: null,
      test: function (text) { return APPROVAL.test(text) && DATE.test(text); },
      snippetFor: function (text) { return snippet(text, /\b(?:approved|authoris|authoriz|signed|checked|released|prepared)\b[^\n]{0,60}/i) || snippet(text, DATE); },
      why: 'A certificate is a record. A record without a person and a date cannot be relied on in an audit or a claim.',
      ask: 'Sign the certificate with the name of the responsible person and the date of issue.'
    }
  ];

  P.run = function (text) {
    var t = String(text || '');
    var items = ITEMS.map(function (item) {
      var ok, snip = '';
      if (item.test) {
        ok = item.test(t);
        snip = ok && item.snippetFor ? item.snippetFor(t) : '';
      } else {
        ok = item.re.test(t);
        snip = ok ? (item.snippetFor ? item.snippetFor(t) : snippet(t, item.re)) : '';
      }
      return { id: item.id, label: item.label, ok: ok, snippet: snip, why: item.why, ask: item.ask };
    });
    var found = items.filter(function (i) { return i.ok; }).length;
    var conclusionLines = (t.match(new RegExp(CONCLUSION_ONLY.source, 'gi')) || []).length;
    var hasNumbers = findResult(t).ok;
    return {
      items: items,
      found: found,
      total: items.length,
      missing: items.filter(function (i) { return !i.ok; }),
      conclusionOnly: conclusionLines > 0 && !hasNumbers,
      verdict: found === items.length
        ? 'This certificate carries what a receiving site needs. Judge the numbers against your own limits before you release the lot.'
        : 'This certificate cannot support a release decision yet. Work through the items marked × below, or send the supplier the request.'
    };
  };

  // The request a buyer can send back, built from what was missing.
  P.requestText = function (result, lotNumber) {
    var lines = [];
    lines.push('Subject: certificate of analysis' + (lotNumber ? ' for lot ' + lotNumber : '') + ' — information needed');
    lines.push('');
    lines.push('Thank you for the certificate. We cannot complete our release check on it yet.');
    lines.push('Please send a revised certificate that contains:');
    (result.missing.length ? result.missing : []).forEach(function (m, i) {
      lines.push((i + 1) + '. ' + m.ask);
    });
    if (!result.missing.length) lines.push('1. No change required; the certificate already contains these items.');
    lines.push('');
    lines.push('We will release the lot against the specification version named on the revised certificate.');
    return lines.join('\n');
  };

  P.CHECKLIST = [
    ['Product name and code', 'Same name and code as on the purchase order, not a trade name only.'],
    ['Lot or batch number', 'The number that appears on the label, the delivery note and the certificate.'],
    ['Manufacture and expiry date', 'Both, in an unambiguous format (YYYY-MM-DD or 03-Dec-2026).'],
    ['Specification reference and version', 'Number, version or revision, and effective date.'],
    ['Parameter list', 'Every parameter in the specification, in the same units.'],
    ['Test method per parameter', 'ISO / AOAC / USP number, or the named in-house method.'],
    ['Limit per parameter', 'NMT / NLT, or maximum / minimum, with the unit.'],
    ['Result per parameter', 'A number with a unit; ND or < LOQ only with the LOQ value stated.'],
    ['Sampling or composite basis', 'Which sample the results came from, if it is not the whole lot.'],
    ['Test and report dates', 'Test date not before the manufacture date.'],
    ['Laboratory', 'In-house lab or the external laboratory name and accreditation number.'],
    ['Approval', 'Name of the responsible person, signature, and date of issue.']
  ];

  P.findResult = findResult;

  root.CDP = P;
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof window !== 'undefined' ? window : this);
