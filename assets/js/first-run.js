/*
 * CoaDesk — first-run guide for the sample workspace.
 * Pure functions (no DOM, no storage): the app hands in the verdicts it has
 * already computed and gets back what to point the visitor at, so the guide
 * can only name a lot the rules really held back and plan numbers that match
 * the real limits. Tested in tests/first-run.test.js.
 *
 * 7th pass: steps() and planLines() take an optional translator tx(key, vars)
 * (the app passes CD.I18n.t). Without it, or when tx has no entry for a key,
 * the English template written here is used, so the English text is exactly
 * what it was before; i18n-firstrun.js carries the same English strings plus
 * Spanish and French.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CD = root.CD || {};
  root.CD.FirstRun = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function notReleasable(d) { return d === 'HOLD' || d === 'REJECT'; }

  function fill(str, vars) {
    if (!vars) return str;
    return String(str).replace(/\{(\w+)\}/g, function (m, name) {
      return Object.prototype.hasOwnProperty.call(vars, name) && vars[name] != null ? String(vars[name]) : m;
    });
  }

  /* translated text when tx knows the key, otherwise the English template */
  function say(tx, key, en, vars) {
    var s = typeof tx === 'function' ? tx(key, vars) : undefined;
    if (typeof s !== 'string' || s === key) s = fill(en, vars);
    return s;
  }

  /* '$49/month or $399/year' in the chosen language; any other wording is left as written */
  function priceText(price, tx) {
    var m = /^\$(\d+(?:\.\d+)?)\/month or \$(\d+(?:\.\d+)?)\/year$/.exec(String(price || ''));
    return m ? say(tx, 'fr.price', '${monthly}/month or ${annual}/year', { monthly: m[1], annual: m[2] }) : String(price || '');
  }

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

  /* Three places to look, in the order a QA reviewer would. tx: optional translator. */
  function steps(h, tx) {
    var out = [];
    if (h) {
      out.push({
        key: 'lot',
        title: say(tx, 'fr.step.lot.title', 'Open lot {lot}', { lot: h.lotNumber }),
        text: say(tx, 'fr.step.lot.text', '{product}, judged against {spec}: {disposition}. Each result row names the rule that decided it.',
          { product: h.productName, spec: h.specLabel, disposition: say(tx, 'fr.disp.' + h.disposition, h.disposition) }),
        href: '#/lot/' + h.lotId
      });
      if (h.releaseSpecId) {
        out.push({
          key: 'contrast',
          title: say(tx, 'fr.step.contrast.title', 'Judge it against {spec}', { spec: h.releaseSpecLabel }),
          text: say(tx, 'fr.step.contrast.text', 'Same lot, same results, another signed specification: this one releases it.'),
          href: '#/lot/' + h.lotId + '?spec=' + h.releaseSpecId
        });
      }
    } else {
      out.push({
        key: 'lots',
        title: say(tx, 'fr.step.lots.title', 'Open a lot'),
        text: say(tx, 'fr.step.lots.text', 'Each lot is judged against the specification its customer signed.'),
        href: '#/lots'
      });
    }
    out.push({
      key: 'review',
      title: say(tx, 'fr.step.review.title', 'Review a supplier COA'),
      text: say(tx, 'fr.step.review.text', 'Paste the result table from a certificate and see the verdict against your own limits.'),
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

  /* "1 lot" / "5 lots"; word is 'product' or 'lot' */
  function plural(n, word, tx) {
    var one = n === 1;
    return say(tx, 'fr.' + word + (one ? '.one' : '.other'), '{n} ' + word + (one ? '' : 's'), { n: n });
  }

  /* What Free and Solo include, as listed on the pricing cards of index.html (kept in sync by tests). */
  var FREE_FEATURES = ['Every rule R1–R10, the COA, the rejection notice and the audit pack', 'Customer-specific limits, review mode, specification version diff', 'Audit log, printing, CSV export, JSON backup'];
  /* 0022: the app only counts products and lots on Free; every feature works there, so Solo is sold on room, support and the key. */
  var SOLO_FEATURES = ['Everything in Free, nothing locked', 'Priority email support', 'Licence key for your browsers, no account'];

  /* 'Customer-specific limits, …' -> 'customer-specific limits, …', 'COA, …' stays; items joined with semicolons. */
  function joinList(items) {
    return (items || []).map(function (s) { return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }).join('; ');
  }

  /*
   * Plain lines for the plan column. label: 'Solo', price: '$49/month or $399/year'.
   * onSale: false while PAID_LAUNCH_ENABLED is false — the lines then say the
   * paid plan is planned, not on sale.
   */
  function planLines(fit, label, price, onSale, tx) {
    var lines = [];
    var and = ' ' + say(tx, 'fr.and', 'and') + ' ';
    lines.push(say(tx, 'fr.plan.sample', 'This sample: {products}, {lots}.',
      { products: plural(fit.products, 'product', tx), lots: plural(fit.lots, 'lot', tx) }));
    lines.push(say(tx, 'fr.plan.free', 'Free keeps {products} and {lots}: {features}.',
      { products: plural(fit.free.products, 'product', tx), lots: plural(fit.free.lots, 'lot', tx),
        features: say(tx, 'fr.features.free', joinList(FREE_FEATURES)) }));
    lines.push(say(tx, onSale ? 'fr.plan.pro' : 'fr.plan.proSoon',
      onSale ? '{label} keeps {products} and {lots} ({price}): {features}.' : '{label} keeps {products} and {lots} ({price} once checkout opens): {features}.',
      { label: label, products: plural(fit.pro.products, 'product', tx), lots: plural(fit.pro.lots, 'lot', tx),
        price: priceText(price, tx), features: say(tx, 'fr.features.solo', joinList(SOLO_FEATURES)) }));
    if (fit.fitsFree) {
      lines.push(say(tx, 'fr.plan.fits', 'A workspace this size fits on Free.'));
    } else {
      var over = [];
      if (fit.overFree.products) over.push(plural(fit.overFree.products, 'product', tx));
      if (fit.overFree.lots) over.push(plural(fit.overFree.lots, 'lot', tx));
      lines.push(say(tx, 'fr.plan.over', 'A workspace like this one is {over} over the Free limit, so it would need {label}.',
        { over: over.join(and), label: label }));
    }
    return lines;
  }

  /* Shown on the dashboard of a loaded sample workspace until the visitor hides it. */
  function shouldShow(settings) {
    return !!(settings && settings.demoLoaded === true && !settings.firstRunHidden);
  }

  return { FREE_FEATURES: FREE_FEATURES, SOLO_FEATURES: SOLO_FEATURES, headline: headline, steps: steps, planFit: planFit, planLines: planLines, shouldShow: shouldShow,
    say: say, priceText: priceText, joinList: joinList };
}));
