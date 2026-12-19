/*
 * CoaDesk — first-run guide for the sample workspace.
 * Pure functions (no DOM, no storage): the app hands in the verdicts it has
 * already computed and gets back what to point the visitor at, so the guide
 * can only name a lot the rules really held back and plan numbers that match
 * the real limits. Tested in tests/first-run.test.js.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CD = root.CD || {};
  root.CD.FirstRun = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function notReleasable(d) { return d === 'HOLD' || d === 'REJECT'; }

  /*
   * lots: [{ id, lotNumber, productName, disposition, specLabel, summary,
   *          others: [{ specId, specLabel, disposition }] }]
   * others = the same lot judged against the other current specifications of
   * its product (another customer, or the in-house one).
   * Returns the lot to show first: one that is not releasable under its own
   * specification but would be released under another (the point of the
   * product), else the first lot that is not releasable, else null.
   */
  function headline(lots) {
    var list = lots || [];
    var held = list.filter(function (l) { return notReleasable(l.disposition); });
    if (!held.length) return null;
    var contrast = null;
    for (var i = 0; i < held.length && !contrast; i++) {
      var rel = (held[i].others || []).filter(function (o) { return o.disposition === 'RELEASE'; })[0];
      if (rel) contrast = { lot: held[i], release: rel };
    }
    var pick = contrast ? contrast.lot : held[0];
    return {
      lotId: pick.id,
      lotNumber: pick.lotNumber,
      productName: pick.productName,
      disposition: pick.disposition,
      specLabel: pick.specLabel,
      summary: pick.summary || '',
      releaseSpecId: contrast ? contrast.release.specId : null,
      releaseSpecLabel: contrast ? contrast.release.specLabel : null,
      heldCount: held.length
    };
  }

  /* Three places to look, in the order a QA reviewer would. */
  function steps(h) {
    var out = [];
    if (h) {
      out.push({
        key: 'lot',
        title: 'Open lot ' + h.lotNumber,
        text: h.productName + ', judged against ' + h.specLabel + ': ' + h.disposition + '. Each result row names the rule that decided it.',
        href: '#/lot/' + h.lotId
      });
      if (h.releaseSpecId) {
        out.push({
          key: 'contrast',
          title: 'Judge it against ' + h.releaseSpecLabel,
          text: 'Same lot, same results, another signed specification: this one releases it.',
          href: '#/lot/' + h.lotId + '?spec=' + h.releaseSpecId
        });
      }
    } else {
      out.push({
        key: 'lots',
        title: 'Open a lot',
        text: 'Each lot is judged against the specification its customer signed.',
        href: '#/lots'
      });
    }
    out.push({
      key: 'review',
      title: 'Review a supplier COA',
      text: 'Paste the result table from a certificate and see the verdict against your own limits.',
      href: '#/review'
    });
    return out;
  }

  /*
   * How the workspace on screen compares with the Free and Solo limits.
   * counts: { products, lots }; free / pro: { products, lots }
   */
  function planFit(counts, free, pro) {
    var p = (counts && counts.products) || 0;
    var l = (counts && counts.lots) || 0;
    return {
      products: p,
      lots: l,
      free: { products: free.products, lots: free.lots },
      pro: { products: pro.products, lots: pro.lots },
      fitsFree: p <= free.products && l <= free.lots,
      fitsPro: p <= pro.products && l <= pro.lots,
      overFree: { products: Math.max(0, p - free.products), lots: Math.max(0, l - free.lots) }
    };
  }

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* What Free and Solo include, as listed on the pricing cards of index.html (kept in sync by tests). */
  var FREE_FEATURES = ['Every rule R1–R10, the COA and the rejection notice'];
  var SOLO_FEATURES = ['Customer-specific limits', 'COA, rejection notice, audit pack', 'Review mode for received certificates', 'Audit log, JSON backup'];

  /* 'Customer-specific limits' -> 'customer-specific limits', 'COA, …' stays; items joined with semicolons. */
  function joinList(items) {
    return (items || []).map(function (s) { return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }).join('; ');
  }

  /*
   * Plain lines for the plan column. label: 'Solo', price: '$49/month or $399/year'.
   * onSale: false while PAID_LAUNCH_ENABLED is false — the lines then say the
   * paid plan is planned, not on sale.
   */
  function planLines(fit, label, price, onSale) {
    var lines = [];
    lines.push('This sample: ' + plural(fit.products, 'product') + ', ' + plural(fit.lots, 'lot') + '.');
    lines.push('Free keeps ' + plural(fit.free.products, 'product') + ' and ' + plural(fit.free.lots, 'lot') + ': ' + joinList(FREE_FEATURES) + '.');
    lines.push(label + ' keeps ' + plural(fit.pro.products, 'product') + ' and ' + plural(fit.pro.lots, 'lot') +
      ' (' + price + (onSale ? '' : ' once checkout opens') + '): ' + joinList(SOLO_FEATURES) + '.');
    if (fit.fitsFree) {
      lines.push('A workspace this size fits on Free.');
    } else {
      var over = [];
      if (fit.overFree.products) over.push(plural(fit.overFree.products, 'product'));
      if (fit.overFree.lots) over.push(plural(fit.overFree.lots, 'lot'));
      lines.push('A workspace like this one is ' + over.join(' and ') + ' over the Free limit, so it would need ' + label + '.');
    }
    return lines;
  }

  /* Shown on the dashboard of a loaded sample workspace until the visitor hides it. */
  function shouldShow(settings) {
    return !!(settings && settings.demoLoaded === true && !settings.firstRunHidden);
  }

  return { FREE_FEATURES: FREE_FEATURES, SOLO_FEATURES: SOLO_FEATURES, headline: headline, steps: steps, planFit: planFit, planLines: planLines, shouldShow: shouldShow };
}));
