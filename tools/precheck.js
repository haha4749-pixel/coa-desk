/*
 * CoaDesk — free COA pre-check
 *
 * Six presence checks on pasted certificate text. No network, no model: regular
 * expressions only, so the same text always gives the same answer. It does not
 * judge values — it says whether the certificate carries what a receiving site
 * needs before a value can be judged at all.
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
  var NUMBER_UNIT = /-?\d+(?:[.,]\d+)?(?:\s*[eE]\s*[+-]?\d+)?\s*(?:%|cfu\s*\/?\s*g|cfu\s*\/?\s*ml|mpn\s*\/?\s*g|log\s*10?|mg\s*\/\s*kg|µg\s*\/\s*kg|ug\s*\/\s*kg|mg\s*\/\s*g|g\s*\/\s*100\s?g|ppm|ppb|meq\s*\/\s*kg|iu\s*\/\s*g|ml|dn)\b/i;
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
      re: NUMBER_UNIT,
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
    var hasNumbers = NUMBER_UNIT.test(t);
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

  root.CDP = P;
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof window !== 'undefined' ? window : this);
