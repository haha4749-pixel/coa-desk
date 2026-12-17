/*
 * CoaDesk — printable documents
 *
 * Builds plain data structures (headings, meta fields, table rows, footers).
 * The app renders them to HTML for A4 print / PDF; the test suite scans the
 * flattened text to enforce R10 (no compliance language). Keeping the wording
 * here means the screen, the print view and the test read the same strings.
 */
(function (root) {
  'use strict';
  var CD = root.CD || (root.CD = {});
  var E = CD.Engine;
  var D = {};

  function fmtDate(iso) {
    if (!iso) return 'not recorded';
    return String(iso).slice(0, 10);
  }

  function specRef(judgement) {
    return judgement.specLabel + (judgement.specEffectiveFrom ? ', effective ' + judgement.specEffectiveFrom : '');
  }

  D.coaDoc = function (judgement, lot, spec, settings, opts) {
    opts = opts || {};
    var s = settings || {};
    var rows = judgement.params.map(function (p) {
      return {
        cells: [p.label, p.method || '—', p.limitText, p.resultText, p.verdict],
        verdict: p.verdict,
        notes: p.notes.map(function (n) { return n.code + ' · ' + n.text; })
      };
    });
    return {
      kind: 'coa',
      title: 'Certificate of Analysis',
      ref: 'COA-' + (lot.lotNumber || '') ,
      company: s.company || '[your company]',
      subline: 'Test results recorded against the specification named below. Not a laboratory report.',
      meta: [
        { label: 'Product', value: (opts.productName || '') + (opts.productCode ? ' (' + opts.productCode + ')' : '') },
        { label: 'Lot number', value: lot.lotNumber || '' },
        { label: 'Customer', value: opts.customerName || (spec.scope === 'own' ? 'In-house / stock' : 'Customer') },
        { label: 'Manufactured', value: fmtDate(lot.manufacturedOn) },
        { label: 'Tested', value: fmtDate(lot.testedOn) },
        { label: 'Test laboratory', value: lot.lab || 'not recorded' },
        { label: 'Judged against', value: specRef(judgement) },
        { label: 'Specification scope', value: spec.scope === 'customer' ? 'Customer specification' : 'In-house specification' }
      ],
      columns: ['Parameter', 'Method', 'Limit', 'Result', 'Outcome'],
      rows: rows,
      outcome: {
        label: 'Disposition',
        value: E.dispositionLabel(judgement.disposition),
        detail: judgement.headline,
        reasons: judgement.reasons.filter(function (r) { return r.kind === 'fail' || r.kind === 'hold'; })
          .map(function (r) { return (r.param ? r.param + ': ' : '') + r.text; })
      },
      approval: {
        approver: opts.approver || '',
        date: opts.date || '',
        signatureLine: 'Signature',
        statement: 'The release decision and its signature rest with the qualified person named here.'
      },
      footnotes: [
        'Results are shown as recorded on the certificate or sheet named above. Where a unit was converted, the conversion is printed beside the result.',
        'Outcome is evidence of testing against ' + judgement.specLabel + '. It is not a statement that the product is fit for any particular use.'
      ],
      footer: E.DISCLAIMER,
      specVersionLine: 'Specification ' + judgement.specLabel + ' · version ' + judgement.specVersion +
        (judgement.specEffectiveFrom ? ' · effective ' + judgement.specEffectiveFrom : '')
    };
  };

  D.rejectionDoc = function (judgement, lot, spec, settings, opts) {
    opts = opts || {};
    var s = settings || {};
    var failing = judgement.params.filter(function (p) { return p.verdict === 'FAIL'; });
    var held = judgement.params.filter(function (p) { return p.verdict === 'HOLD' || p.verdict === 'NOT REPORTED'; });
    var rows = failing.concat(held).map(function (p) {
      return {
        cells: [p.label, p.method || '—', p.limitText, p.resultText, p.verdict],
        verdict: p.verdict,
        notes: p.notes.map(function (n) { return n.code + ' · ' + n.text; })
      };
    });
    var actions = [];
    failing.forEach(function (p) {
      actions.push(p.label + ': result is outside ' + judgement.specLabel + ' (' + p.limitText + '). ' +
        'Provide a re-test on the retained sample, or a corrective action with the root cause and the affected quantity.');
    });
    held.forEach(function (p) {
      actions.push(p.label + ': ' + (p.verdict === 'NOT REPORTED'
        ? 'no result was supplied on this certificate. Provide the result with the test method.'
        : 'the recorded result does not settle the limit. Clarify the method, unit or LOQ.'));
    });
    var rejected = judgement.disposition === 'REJECT';
    return {
      kind: 'rejection',
      title: rejected ? 'Notice of Non-conformance and Rejection' : 'Notice of Non-conformance and Hold',
      ref: 'NCR-' + (lot.lotNumber || ''),
      company: s.company || '[your company]',
      subline: 'Issued by the receiving site. This notice concerns the lot and the specification version named below.',
      meta: [
        { label: 'To', value: (lot.supplier || '[supplier]') },
        { label: 'Product', value: (opts.productName || '') + (opts.productCode ? ' (' + opts.productCode + ')' : '') },
        { label: 'Lot number', value: lot.lotNumber || '' },
        { label: 'Quantity', value: lot.quantity || 'not recorded' },
        { label: 'Manufactured', value: fmtDate(lot.manufacturedOn) },
        { label: 'Tested', value: fmtDate(lot.testedOn) },
        { label: 'Specification', value: specRef(judgement) },
        { label: 'Issued', value: fmtDate(opts.date) }
      ],
      columns: ['Parameter', 'Method', 'Limit', 'Result', 'Finding'],
      rows: rows,
      outcome: {
        label: 'Decision',
        value: rejected ? 'Lot rejected against this specification' : 'Lot held; release refused against this specification',
        detail: judgement.headline,
        reasons: judgement.reasons.filter(function (r) { return r.kind === 'fail' || r.kind === 'hold'; })
          .map(function (r) { return (r.param ? r.param + ': ' : '') + r.text; })
      },
      actions: actions,
      approval: {
        approver: opts.approver || '',
        date: opts.date || '',
        signatureLine: 'Issued by',
        statement: 'Reply with the re-test certificate or the corrective action, quoting the notice reference.'
      },
      footnotes: [
        'The findings above relate to the lot and the specification version named. A re-test is judged against the same version.',
        'No statement is made here about any other lot or about the product in general.'
      ],
      footer: E.DISCLAIMER,
      specVersionLine: 'Specification ' + judgement.specLabel + ' · version ' + judgement.specVersion +
        (judgement.specEffectiveFrom ? ' · effective ' + judgement.specEffectiveFrom : '')
    };
  };

  D.packDoc = function (judgement, lot, spec, settings, opts) {
    opts = opts || {};
    var s = settings || {};
    var paramRows = spec.parameters.map(function (p) {
      var row = judgement.params.filter(function (r) { return r.key === p.key; })[0];
      return {
        cells: [p.label, p.method || '—', E.limitText(p), row ? row.resultText : 'NOT REPORTED', row ? row.verdict : 'NOT REPORTED'],
        verdict: row ? row.verdict : 'NOT REPORTED',
        notes: row ? row.notes.map(function (n) { return n.code + ' · ' + n.text; }) : []
      };
    });
    var historyRows = (opts.history || []).map(function (d) {
      return {
        cells: [fmtDate(d.date), d.recorded, d.approver, d.reason || ''],
        verdict: d.recorded,
        notes: []
      };
    });
    return {
      kind: 'pack',
      title: 'Audit pack — lot release file',
      ref: 'PACK-' + (lot.lotNumber || ''),
      company: s.company || '[your company]',
      subline: 'The specification version, the recorded results, the judgement and the signature for one lot.',
      meta: [
        { label: 'Product', value: (opts.productName || '') + (opts.productCode ? ' (' + opts.productCode + ')' : '') },
        { label: 'Lot number', value: lot.lotNumber || '' },
        { label: 'Specification', value: specRef(judgement) },
        { label: 'Manufactured', value: fmtDate(lot.manufacturedOn) },
        { label: 'Tested', value: fmtDate(lot.testedOn) },
        { label: 'Prepared', value: fmtDate(opts.date) }
      ],
      sections: [
        { title: 'Specification limits used', columns: ['Parameter', 'Method', 'Limit', 'Result', 'Outcome'], rows: paramRows, verdictCol: 4 },
        { title: 'Disposition history', columns: ['Date', 'Decision', 'Approver', 'Reason'], rows: historyRows.length ? historyRows : [{ cells: ['—', 'No disposition recorded', '—', '—'], notes: [] }], verdictCol: 1 }
      ],
      columns: [],
      rows: [],
      outcome: {
        label: 'Current judgement',
        value: E.dispositionLabel(judgement.disposition),
        detail: judgement.headline,
        reasons: judgement.reasons.map(function (r) { return (r.param ? r.param + ': ' : '') + r.text; })
      },
      approval: {
        approver: opts.approver || '',
        date: opts.date || '',
        signatureLine: 'Prepared by',
        statement: ''
      },
      footnotes: [
        'Notes carried in the source record: ' + ((judgement.reasons || []).length ? '' : 'none')
      ],
      footer: E.DISCLAIMER,
      specVersionLine: 'Specification ' + judgement.specLabel + ' · version ' + judgement.specVersion +
        (judgement.specEffectiveFrom ? ' · effective ' + judgement.specEffectiveFrom : '')
    };
  };

  // Flattens a document to plain text — used for the wording check (R10) and by tests.
  D.docText = function (doc) {
    var bits = [doc.title, doc.ref, doc.company, doc.subline];
    (doc.meta || []).forEach(function (m) { bits.push(m.label + ': ' + m.value); });
    (doc.columns || []).forEach(function (c) { bits.push(c); });
    function rowText(r) { (r.cells || []).forEach(function (c) { bits.push(String(c)); }); (r.notes || []).forEach(function (n) { bits.push(n); }); }
    (doc.rows || []).forEach(rowText);
    (doc.sections || []).forEach(function (s) {
      bits.push(s.title);
      (s.rows || []).forEach(rowText);
    });
    if (doc.outcome) {
      bits.push(doc.outcome.label, doc.outcome.value, doc.outcome.detail);
      (doc.outcome.reasons || []).forEach(function (r) { bits.push(r); });
    }
    (doc.actions || []).forEach(function (a) { bits.push(a); });
    if (doc.approval) bits.push(doc.approval.approver, doc.approval.date, doc.approval.statement);
    (doc.footnotes || []).forEach(function (f) { bits.push(f); });
    bits.push(doc.specVersionLine, doc.footer);
    return bits.filter(function (b) { return b != null && b !== ''; }).join('\n');
  };

  root.CD = CD;
  CD.Docs = D;
})(typeof window !== 'undefined' ? window : this);
