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

  /* 5th pass: printed wording follows the chosen language (doc.*, verdict.*, disposition.* keys in i18n-terms.js).
     The English text stays here as the fallback, so without i18n loaded (engine tests, R10 wording check)
     the documents read exactly as before. */
  function L(key, en, vars) {
    var I = CD.I18n;
    var s = I && I.has(key, 'en') ? I.t(key, vars) : en;
    if (!vars || (I && I.has(key, 'en'))) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? String(vars[k]) : m; });
  }
  function verdictText(v) { return L('verdict.' + String(v).replace(/ /g, '_'), v); }
  function dispositionText(d) { return L('disposition.' + d, E.dispositionLabel(d)); }
  /* Disposition history prints the engine's recorded code (RELEASE / HOLD / REJECT). In English that stays the
     raw code, exactly as the 4th pass printed it; Spanish and French print the translated decision. */
  function recordedText(code) {
    var I = CD.I18n;
    var l = I && I.getLang ? I.getLang() : 'en';
    return l && l !== 'en' && I.has('disposition.' + code, l) ? I.t('disposition.' + code) : code;
  }
  function specLine(j) {
    return j.specEffectiveFrom
      ? L('doc.specLineEff', 'Specification {label} · version {version} · effective {date}', { label: j.specLabel, version: j.specVersion, date: j.specEffectiveFrom })
      : L('doc.specLine', 'Specification {label} · version {version}', { label: j.specLabel, version: j.specVersion });
  }

  function fmtDate(iso) {
    if (!iso) return L('doc.notRecorded', 'not recorded');
    return String(iso).slice(0, 10);
  }

  function specRef(judgement) {
    return judgement.specEffectiveFrom ? L('doc.specRefEff', '{label}, effective {date}', { label: judgement.specLabel, date: judgement.specEffectiveFrom }) : judgement.specLabel;
  }

  D.coaDoc = function (judgement, lot, spec, settings, opts) {
    opts = opts || {};
    var s = settings || {};
    var rows = judgement.params.map(function (p) {
      return {
        cells: [p.label, p.method || '—', p.limitText, p.resultText, verdictText(p.verdict)],
        verdict: p.verdict,
        notes: p.notes.map(function (n) { return n.code + ' · ' + n.text; })
      };
    });
    return {
      kind: 'coa',
      title: L('doc.coa.title', 'Certificate of Analysis'),
      ref: 'COA-' + (lot.lotNumber || '') ,
      company: s.company || L('doc.yourCompany', '[your company]'),
      subline: L('doc.coa.subline', 'Test results recorded against the specification named below. Not a laboratory report.'),
      meta: [
        { label: L('doc.product', 'Product'), value: (opts.productName || '') + (opts.productCode ? ' (' + opts.productCode + ')' : '') },
        { label: L('doc.lotNumber', 'Lot number'), value: lot.lotNumber || '' },
        { label: L('doc.customer', 'Customer'), value: opts.customerName || (spec.scope === 'own' ? L('doc.inHouseStock', 'In-house / stock') : L('doc.customer', 'Customer')) },
        { label: L('doc.manufactured', 'Manufactured'), value: fmtDate(lot.manufacturedOn) },
        { label: L('doc.tested', 'Tested'), value: fmtDate(lot.testedOn) },
        { label: L('doc.lab', 'Test laboratory'), value: lot.lab || 'not recorded' },
        { label: L('doc.judgedAgainst', 'Judged against'), value: specRef(judgement) },
        { label: L('doc.specScope', 'Specification scope'), value: spec.scope === 'customer' ? L('doc.customerSpec', 'Customer specification') : L('doc.inHouseSpec', 'In-house specification') }
      ],
      columns: [L('doc.col.parameter', 'Parameter'), L('doc.col.method', 'Method'), L('doc.col.limit', 'Limit'), L('doc.col.result', 'Result'), L('doc.col.outcome', 'Outcome')],
      rows: rows,
      outcome: {
        label: L('doc.disposition', 'Disposition'),
        value: dispositionText(judgement.disposition),
        detail: judgement.headline,
        reasons: judgement.reasons.filter(function (r) { return r.kind === 'fail' || r.kind === 'hold'; })
          .map(function (r) { return (r.param ? r.param + ': ' : '') + r.text; })
      },
      approval: {
        approver: opts.approver || '',
        date: opts.date || '',
        signatureLine: L('doc.signature', 'Signature'),
        statement: L('doc.coa.statement', 'The release decision and its signature rest with the qualified person named here.')
      },
      footnotes: [
        L('doc.coa.foot1', 'Results are shown as recorded on the certificate or sheet named above. Where a unit was converted, the conversion is printed beside the result.'),
        L('doc.coa.foot2', 'Outcome is evidence of testing against {label}. It is not a statement that the product is fit for any particular use.', { label: judgement.specLabel })
      ],
      footer: L('doc.disclaimer', E.DISCLAIMER),
      specVersionLine: specLine(judgement)
    };
  };

  D.rejectionDoc = function (judgement, lot, spec, settings, opts) {
    opts = opts || {};
    var s = settings || {};
    var failing = judgement.params.filter(function (p) { return p.verdict === 'FAIL'; });
    var held = judgement.params.filter(function (p) { return p.verdict === 'HOLD' || p.verdict === 'NOT REPORTED'; });
    var rows = failing.concat(held).map(function (p) {
      return {
        cells: [p.label, p.method || '—', p.limitText, p.resultText, verdictText(p.verdict)],
        verdict: p.verdict,
        notes: p.notes.map(function (n) { return n.code + ' · ' + n.text; })
      };
    });
    var actions = [];
    failing.forEach(function (p) {
      actions.push(L('doc.ncr.actFail', '{param}: result is outside {label} ({limit}). Provide a re-test on the retained sample, or a corrective action with the root cause and the affected quantity.',
        { param: p.label, label: judgement.specLabel, limit: p.limitText }));
    });
    held.forEach(function (p) {
      actions.push(p.verdict === 'NOT REPORTED'
        ? L('doc.ncr.actMissing', '{param}: no result was supplied on this certificate. Provide the result with the test method.', { param: p.label })
        : L('doc.ncr.actUnclear', '{param}: the recorded result does not settle the limit. Clarify the method, unit or LOQ.', { param: p.label }));
    });
    var rejected = judgement.disposition === 'REJECT';
    return {
      kind: 'rejection',
      title: rejected ? L('doc.ncr.titleReject', 'Notice of Non-conformance and Rejection') : L('doc.ncr.titleHold', 'Notice of Non-conformance and Hold'),
      ref: 'NCR-' + (lot.lotNumber || ''),
      company: s.company || L('doc.yourCompany', '[your company]'),
      subline: L('doc.ncr.subline', 'Issued by the receiving site. This notice concerns the lot and the specification version named below.'),
      meta: [
        { label: L('doc.to', 'To'), value: (lot.supplier || L('doc.supplierPlaceholder', '[supplier]')) },
        { label: L('doc.product', 'Product'), value: (opts.productName || '') + (opts.productCode ? ' (' + opts.productCode + ')' : '') },
        { label: L('doc.lotNumber', 'Lot number'), value: lot.lotNumber || '' },
        { label: L('doc.quantity', 'Quantity'), value: lot.quantity || 'not recorded' },
        { label: L('doc.manufactured', 'Manufactured'), value: fmtDate(lot.manufacturedOn) },
        { label: L('doc.tested', 'Tested'), value: fmtDate(lot.testedOn) },
        { label: L('doc.specification', 'Specification'), value: specRef(judgement) },
        { label: L('doc.issued', 'Issued'), value: fmtDate(opts.date) }
      ],
      columns: [L('doc.col.parameter', 'Parameter'), L('doc.col.method', 'Method'), L('doc.col.limit', 'Limit'), L('doc.col.result', 'Result'), L('doc.col.finding', 'Finding')],
      rows: rows,
      outcome: {
        label: L('doc.decision', 'Decision'),
        value: rejected ? L('doc.ncr.rejected', 'Lot rejected against this specification') : L('doc.ncr.held', 'Lot held; release refused against this specification'),
        detail: judgement.headline,
        reasons: judgement.reasons.filter(function (r) { return r.kind === 'fail' || r.kind === 'hold'; })
          .map(function (r) { return (r.param ? r.param + ': ' : '') + r.text; })
      },
      actions: actions,
      approval: {
        approver: opts.approver || '',
        date: opts.date || '',
        signatureLine: L('doc.issuedBy', 'Issued by'),
        statement: L('doc.ncr.statement', 'Reply with the re-test certificate or the corrective action, quoting the notice reference.')
      },
      footnotes: [
        L('doc.ncr.foot1', 'The findings above relate to the lot and the specification version named. A re-test is judged against the same version.'),
        L('doc.ncr.foot2', 'No statement is made here about any other lot or about the product in general.')
      ],
      footer: L('doc.disclaimer', E.DISCLAIMER),
      specVersionLine: specLine(judgement)
    };
  };

  D.packDoc = function (judgement, lot, spec, settings, opts) {
    opts = opts || {};
    var s = settings || {};
    var paramRows = spec.parameters.map(function (p) {
      var row = judgement.params.filter(function (r) { return r.key === p.key; })[0];
      return {
        cells: [p.label, p.method || '—', E.limitText(p), row ? row.resultText : verdictText('NOT REPORTED'), verdictText(row ? row.verdict : 'NOT REPORTED')],
        verdict: row ? row.verdict : 'NOT REPORTED',
        notes: row ? row.notes.map(function (n) { return n.code + ' · ' + n.text; }) : []
      };
    });
    var historyRows = (opts.history || []).map(function (d) {
      return {
        cells: [fmtDate(d.date), recordedText(d.recorded), d.approver, d.reason || ''],
        verdict: d.recorded,
        notes: []
      };
    });
    return {
      kind: 'pack',
      title: L('doc.pack.title', 'Audit pack — lot release file'),
      ref: 'PACK-' + (lot.lotNumber || ''),
      company: s.company || L('doc.yourCompany', '[your company]'),
      subline: L('doc.pack.subline', 'The specification version, the recorded results, the judgement and the signature for one lot.'),
      meta: [
        { label: L('doc.product', 'Product'), value: (opts.productName || '') + (opts.productCode ? ' (' + opts.productCode + ')' : '') },
        { label: L('doc.lotNumber', 'Lot number'), value: lot.lotNumber || '' },
        { label: L('doc.specification', 'Specification'), value: specRef(judgement) },
        { label: L('doc.manufactured', 'Manufactured'), value: fmtDate(lot.manufacturedOn) },
        { label: L('doc.tested', 'Tested'), value: fmtDate(lot.testedOn) },
        { label: L('doc.prepared', 'Prepared'), value: fmtDate(opts.date) }
      ],
      sections: [
        { title: L('doc.pack.limits', 'Specification limits used'), columns: [L('doc.col.parameter', 'Parameter'), L('doc.col.method', 'Method'), L('doc.col.limit', 'Limit'), L('doc.col.result', 'Result'), L('doc.col.outcome', 'Outcome')], rows: paramRows, verdictCol: 4 },
        { title: L('doc.pack.history', 'Disposition history'), columns: [L('doc.col.date', 'Date'), L('doc.decision', 'Decision'), L('doc.col.approver', 'Approver'), L('doc.col.reason', 'Reason')], rows: historyRows.length ? historyRows : [{ cells: ['—', L('doc.pack.noDisposition', 'No disposition recorded'), '—', '—'], notes: [] }], verdictCol: 1 }
      ],
      columns: [],
      rows: [],
      outcome: {
        label: L('doc.pack.current', 'Current judgement'),
        value: dispositionText(judgement.disposition),
        detail: judgement.headline,
        reasons: judgement.reasons.map(function (r) { return (r.param ? r.param + ': ' : '') + r.text; })
      },
      approval: {
        approver: opts.approver || '',
        date: opts.date || '',
        signatureLine: L('doc.preparedBy', 'Prepared by'),
        statement: ''
      },
      footnotes: [
        L('doc.pack.notes', 'Notes carried in the source record: {list}', { list: (judgement.reasons || []).length ? '' : L('doc.none', 'none') })
      ],
      footer: L('doc.disclaimer', E.DISCLAIMER),
      specVersionLine: specLine(judgement)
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
