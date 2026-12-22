/*
 * CoaDesk — application
 *
 * Vanilla JS, no build step, no network calls. Every judgement is produced by
 * CD.Engine from data held in IndexedDB; the screen only presents it.
 */
(function () {
  'use strict';

  var E = CD.Engine, S = CD.Store, Docs = CD.Docs, Sample = CD.Sample;
  var I18N = CD.I18n || null;
  function tr(key, vars) { return I18N ? I18N.t(key, vars) : key; }
  /* 5th pass: English stays in the code as the fallback when a key is not in the dictionary */
  function trOr(key, fallback, vars) {
    if (I18N && I18N.has(key, 'en')) return I18N.t(key, vars);
    return I18N && vars ? I18N.interpolate(fallback, vars) : fallback;
  }
  var i18nReady = false;
  function initI18n() {
    if (i18nReady || !I18N) return;
    i18nReady = true;
    I18N.restore();
    I18N.mountSwitcher($('#lang-switch'), document);
    I18N.apply(document);
    I18N.onChange(function () { render(); });
  }

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function today() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  var state = {
    settings: null,
    products: [],
    specs: [],
    customers: [],
    lots: [],
    dispositions: [],
    log: [],
    ready: false,
    review: null,
    specForm: null
  };

  var PLAN_LIMITS = {
    free: { products: 2, lots: 5, label: 'Free' },
    lite: { products: 50, lots: 500, label: 'Lite' },
    solo: { products: 50, lots: 500, label: 'Solo' },
    plant: { products: Infinity, lots: Infinity, label: 'Plant' },
    lab: { products: Infinity, lots: Infinity, label: 'Lab / Consultant' },
    sample: { products: Infinity, lots: Infinity, label: 'Sample workspace' }
  };

  /* Paid-launch gate (assets/js/license.js). With PAID_LAUNCH_ENABLED = false this returns the preview plan exactly as before. */
  var L = window.CoaLicense;
  function currentPlan() { return L ? L.effectivePlan(state.settings || {}) : ((state.settings && state.settings.plan) || 'free'); }
  function limits() { return PLAN_LIMITS[currentPlan()] || PLAN_LIMITS.free; }
  function paidLaunch() { return !!(L && L.enabled()); }
  /* Paid launch: paid-launch text follows the language switcher (i18n-paid.js); English here is the fallback. */
  function pt(key, en, vars) {
    var s = (I18N && I18N.has(key, 'en')) ? I18N.t(key, vars) : en;
    return String(s).replace(/\{(\w+)\}/g, function (m, n) { return vars && vars[n] != null ? String(vars[n]) : m; });
  }
  function limitsText(lim) { return pt('paid.limits', '{a} products and {b} lots', { a: lim.products, b: lim.lots }); }
  /* 0016: the Solo price in the reader's language, the same words as the first-run plan card (first-run.js
     priceText + fr.price). English, or a price written another way, stays exactly as in license.js. */
  function paidPrice() {
    var F0 = CD.FirstRun;
    return F0 && F0.priceText ? F0.priceText(L.CONFIG.PRO_PRICE, I18N ? function (k, v) { return I18N.t(k, v); } : null) : L.CONFIG.PRO_PRICE;
  }
  /* 0016: after printing from the loaded sample (flag on, no licence) one calm note per visit: the sample is
     fictional and unlimited, what Free and Solo keep for your own records, and the two ways on. Printing itself
     is never held up; a Free or licensed workspace never sees this. */
  /* 0021: exporting from the sample (CSV or JSON) gets the same note in export words; one note per visit for
     printing and exporting together. The file is written first; nothing is held up or counted. */
  var samplePrintShown = false;
  function samplePrintNote(kind) {
    if (!paidLaunch() || samplePrintShown || currentPlan() !== 'sample' || L.isValid(state.settings.licenseKey)) return false;
    samplePrintShown = true;
    var label = L.CONFIG.PRO_LABEL;
    var ex = kind === 'export';
    var own = { free: limitsText(PLAN_LIMITS.free), label: label, price: paidPrice(), pro: limitsText(PLAN_LIMITS.solo) };
    var body = '<p>' + esc(ex ? pt('paid.se.lead', 'You exported from the sample: the file holds the fictional records, not your own.') : pt('paid.sp.lead', 'You printed from the sample: fictional records that open without limits so all of it fits.')) + '</p>' +
      '<p class="small muted">' + esc(ex ? pt('paid.se.own', 'Your own records export the same way. Free keeps {free}; {label} ({price}) keeps {pro}.', own) : pt('paid.sp.own', 'Your own records print the same way. Free keeps {free}; {label} ({price}) keeps {pro}.', own)) + ' ' +
      esc(pt('paid.refund', 'Refunds within {days} days.', { days: 14 })) + '</p>';
    var foot = (L.showBuyButton() ? '<a class="btn btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener" data-sample-print="buy">' + esc(pt('paid.buy', 'Get {label}', { label: label })) + '</a>' : '') +
      '<button class="btn" data-act="start-own">' + esc(pt('paid.sp.startOwn', 'Start my own, free')) + '</button>';
    openModal(ex ? pt('paid.se.title', 'Exported from the sample') : pt('paid.sp.title', 'Printed from the sample'), body, foot);
    return true;
  }
  /* 0021: links to the pricing section keep the language the reader is using (?lang=es / ?lang=fr). */
  function pricingHref() {
    var l = I18N && I18N.getLang ? I18N.getLang() : 'en';
    return 'index.html' + (l && l !== 'en' ? '?lang=' + l : '') + '#pricing';
  }
  /* 0016: Start my own from the loaded sample asks about the sample, not about "every product"; both questions and
     the message after it follow the language switcher. Start my own on Free says what Free keeps. */
  function clearQuestion(act) {
    return act === 'start-own' && state.settings.demoLoaded === true
      ? pt('paid.startOwnConfirm', 'Clear the sample and start your own workspace? The fictional products, specifications and lots are removed.')
      : pt('paid.clearConfirm', 'Remove every product, specification, lot, result and signature from this browser? Export a backup first.');
  }
  function clearedMessage(act) {
    return act === 'start-own' && paidLaunch() && currentPlan() === 'free'
      ? pt('paid.ownFree', 'Your own workspace is on Free: {limits}. Add your first product.', { limits: limitsText(PLAN_LIMITS.free) })
      : pt('paid.cleared', 'Workspace cleared');
  }
  /* 0021: batch = { n, cap } when a CSV import has more ready rows than the plan has room for: the dialog gives
     both numbers, says nothing was imported and how to stay on Free; the refund line and Compare plans follow
     the reader's language as in CertLedger. Printing and exporting are never held up by the Free plan. */
  function upgradeModal(what, batch) {
    var kind = what === 'product' ? 'products' : 'lots';
    var over = batch && batch.n > batch.cap;
    var lead = over
      ? esc(pt('paid.batch.count', 'Rows ready in this file: {n}. Room left on Free: {cap}. Nothing was imported.', { n: batch.n, cap: batch.cap })) + ' ' +
        (batch.cap > 0 ? esc(pt('paid.batch.trim', 'To stay on Free, remove rows until no more than {cap} remain, then import again.', { cap: batch.cap }))
          : esc(pt('paid.reached.' + kind, kind === 'products' ? 'You have reached the product limit.' : 'You have reached the lot limit.')))
      : esc(pt('paid.reached.' + kind, kind === 'products' ? 'You have reached the product limit.' : 'You have reached the lot limit.'));
    var body = '<p>' + esc(pt('paid.freeKeeps', 'The Free plan keeps {limits}.', { limits: limitsText(PLAN_LIMITS.free) })) + ' ' + lead + '</p>' +
      '<p class="small muted">' + esc(pt('paid.raise', '{label} ({price}) raises it to {limits}.', { label: L.CONFIG.PRO_LABEL, price: paidPrice(), limits: limitsText(PLAN_LIMITS.solo) })) + ' ' +
      esc(pt('paid.kept', 'Nothing you have recorded is deleted or locked: existing records stay editable, printable and exportable.')) + ' ' +
      esc(pt('paid.refund', 'Refunds within {days} days.', { days: 14 })) + ' <a href="refund.html" target="_blank" rel="noopener">' + esc(pt('paid.refundLink', 'Refund policy')) + '</a>. ' +
      esc(pt('paid.bought', 'Already bought? Enter your licence key in Settings.')) + '</p>';
    var foot = (L.showBuyButton() ? '<a class="btn btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener">' + esc(pt('paid.buy', 'Get {label}', { label: L.CONFIG.PRO_LABEL })) + '</a>' : '') +
      '<button class="btn" data-act="go-settings-licence">' + esc(pt('paid.enterKey', 'Enter licence key')) + '</button>' +
      '<a class="btn btn-ghost" href="' + pricingHref() + '" target="_blank" rel="noopener">' + esc(pt('paid.compare', 'Compare plans')) + '</a>';
    openModal(over ? pt('paid.batch.title', 'More rows than the Free plan has room for') : pt('paid.limit.title', 'Free plan limit reached'), body, foot);
  }
  /* Dashboard note for a Free workspace at or over a limit (records kept from before the launch, or after a licence
     was removed). Flag off, a licence or the loaded sample: never shown. */
  function limitBanner() {
    if (!paidLaunch() || currentPlan() !== 'free') return '';
    var st = L.limitStatus({ products: state.products.length, lots: state.lots.length }, { products: PLAN_LIMITS.free.products, lots: PLAN_LIMITS.free.lots });
    if (!st.length) return '';
    var msg = st.map(function (s) {
      var v = { count: s.count, limit: s.limit, noun: pt('paid.n.' + s.what, s.what), label: L.CONFIG.PRO_LABEL };
      return s.over ? pt('paid.over', 'This workspace has {count} {noun}, more than the {limit} Free keeps. Nothing is deleted or locked: you can still open, edit, print and export all of it. Adding more needs {label}.', v)
        : pt('paid.full', 'This workspace has reached the Free limit of {limit} {noun}. Adding more needs {label}; everything already recorded stays as it is.', v);
    }).join(' ');
    return '<div class="card limit-note" role="status" style="margin-bottom:14px"><div class="card-body"><p class="small">' + esc(msg) + '</p>' +
      '<a class="btn btn-sm" href="#/settings">' + esc(pt('paid.planLink', 'Plan and licence')) + '</a></div></div>';
  }

  /* ------------------------------------------------------------------ boot */

  /* CSV import of lots with row-level recovery (csv-import.js + csv-import-ui.js): only valid rows are saved. */
  function lotCapacity() {
    var lim = limits().lots;
    /* same rule as 'save-lot': the lot limit applies even before the paid launch */
    if (!L) return lim === Infinity ? Infinity : Math.max(0, lim - state.lots.length);
    if (L.canAdd(1e9, lim, null, true).allowed) return Infinity;
    return Math.max(0, lim - state.lots.length);
  }

  function importLots() {
    if (!CD.CsvImportUI || !CD.ImportSchema) return;
    if (!state.products.length) { toast('Add a product first: every imported lot must name an existing product.', true); return; }
    var ctx = { products: state.products, customers: state.customers, lots: state.lots, today: today(), newId: S.newId };
    CD.CsvImportUI.open({
      titleKey: 'csv.title.lots',
      introKey: 'csv.intro.lots',
      schema: CD.ImportSchema.lots(ctx),
      ctx: ctx,
      templateName: 'coadesk-lots',
      capacity: lotCapacity(),
      onLimit: function (n, cap) { if (paidLaunch()) upgradeModal('lot', { n: n, cap: cap }); else toast('This plan allows ' + limits().lots + ' lots.', true); },
      toast: toast,
      onImport: function (records) {
        return records.reduce(function (p, l) { return p.then(function () { return save('lots', l); }); }, Promise.resolve())
          .then(function () { return log('lots.imported', 'lot', records.length + ' lots', 'CSV import: ' + records.map(function (l) { return l.lotNumber; }).join(', ')); })
          .then(function () {
            state.lots.sort(function (a, b) { return String(b.manufacturedOn || '').localeCompare(String(a.manufacturedOn || '')); });
            if (parseHash().parts[0] !== 'lots') nav('lots'); else render();
          });
      }
    });
  }

  function boot() {
    initI18n();
    return Promise.all([
      S.getSettings(),
      S.getAll('products'), S.getAll('specs'), S.getAll('customers'),
      S.getAll('lots'), S.getAll('dispositions'), S.getAll('log')
    ]).then(function (rows) {
      state.settings = rows[0];
      state.products = rows[1].sort(byName('name'));
      state.specs = rows[2];
      state.customers = rows[3].sort(byName('name'));
      state.lots = rows[4].sort(function (a, b) { return String(b.manufacturedOn || '').localeCompare(String(a.manufacturedOn || '')); });
      state.dispositions = rows[5];
      state.log = rows[6].sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      state.ready = true;
      /* 0017: the licence link in the key email (app.html#/activate?key=...) turns the plan on in one click, then the
         address bar drops the key. Flag off, a licence already here, or a cut-short link: Settings opens, nothing saved. */
      if (/^#\/activate/.test(location.hash || '')) {
        var actKey = L ? L.keyFromHash(location.hash) : null;
        if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#/settings');
        else location.hash = '#/settings';
        if (paidLaunch() && !L.isValid(state.settings.licenseKey)) {
          if (actKey) return activateFromLink(actKey);
          toast(pt('paid.link.bad', 'The licence link did not carry a whole key. Paste the key from your email into the box below.'), true);
        }
      }
      /* index.html "Try the sample" links to app.html#/try-sample (or #/try-sample/<pack>): an empty workspace gets the
         sample in one click. A workspace that already holds data is never replaced from a link. */
      if (/^#\/try-sample/.test(location.hash || '')) {
        var packId = (location.hash.match(/^#\/try-sample\/([a-z0-9-]+)/) || [])[1];
        var isEmpty = !state.products.length && !state.lots.length && !state.specs.length;
        if (history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#/dashboard');
        else location.hash = '#/dashboard';
        if (isEmpty) return loadSample(packId);
      }
      render();
    }).catch(function (err) {
      $('#view').innerHTML = '<div class="banner err">Could not open the local database: ' + esc(err && err.message) + '</div>';
    });
  }

  function byName(field) {
    return function (a, b) { return String(a[field] || '').localeCompare(String(b[field] || '')); };
  }

  function save(store, obj) {
    return S.put(store, obj).then(function () {
      var list = state[store];
      var i = -1;
      list.forEach(function (x, idx) { if (x.id === obj.id) i = idx; });
      if (i >= 0) list[i] = obj; else list.push(obj);
      return obj;
    });
  }

  function log(action, entity, label, detail) {
    var actor = (state.settings && state.settings.approver) || 'workspace';
    return S.logEntry(action, entity, label, detail, actor).then(function (row) {
      state.log.unshift(row);
      return row;
    });
  }

  /* --------------------------------------------------------------- lookups */

  function productById(id) { return state.products.filter(function (p) { return p.id === id; })[0] || null; }
  function customerById(id) { return state.customers.filter(function (c) { return c.id === id; })[0] || null; }
  function lotById(id) { return state.lots.filter(function (l) { return l.id === id; })[0] || null; }
  function specById(id) { return state.specs.filter(function (s) { return s.id === id; })[0] || null; }

  function specsFor(productId) {
    return state.specs.filter(function (s) { return s.productId === productId; });
  }

  // Latest version for one scope (in-house or a named customer).
  function latestSpec(productId, scope, customerId) {
    var list = specsFor(productId).filter(function (s) {
      return s.scope === scope && (scope === 'own' || s.customerId === customerId);
    });
    if (!list.length) return null;
    return list.reduce(function (a, b) { return (b.version > a.version ? b : a); });
  }

  function latestSpecsFor(productId) {
    var out = [];
    var own = latestSpec(productId, 'own', null);
    if (own) out.push(own);
    state.customers.forEach(function (c) {
      var s = latestSpec(productId, 'customer', c.id);
      if (s) out.push(s);
    });
    return out;
  }

  function allVersions(productId) {
    return specsFor(productId).slice().sort(function (a, b) {
      var an = a.scope === 'own' ? '' : (customerById(a.customerId) || {}).name || '';
      var bn = b.scope === 'own' ? '' : (customerById(b.customerId) || {}).name || '';
      if (an !== bn) return an.localeCompare(bn);
      return a.version - b.version;
    });
  }

  function specLabel(spec) {
    var c = spec.customerId ? customerById(spec.customerId) : null;
    return E.specLabel(spec, c ? c.name : '');
  }

  function specJudge(spec) {
    var copy = {};
    Object.keys(spec).forEach(function (k) { copy[k] = spec[k]; });
    copy.label = specLabel(spec);
    return copy;
  }

  function judge(lot, spec) {
    var p = productById(lot.productId);
    var c = spec.customerId ? customerById(spec.customerId) : null;
    return E.judgeLot(lot, specJudge(spec), { customerName: c ? c.name : '', productName: p ? p.name : '' });
  }

  function defaultSpec(lot) {
    var onDate = lot.manufacturedOn;
    if (lot.customerId) {
      var cs = specInForce(lot.productId, 'customer', lot.customerId, onDate) || latestSpec(lot.productId, 'customer', lot.customerId);
      if (cs) return cs;
    }
    return specInForce(lot.productId, 'own', null, onDate) || latestSpec(lot.productId, 'own', null) || specsFor(lot.productId)[0] || null;
  }

  // The version that was in force on a given date: the highest version whose
  // effective date is not later than it. This is what a QA reviewer expects a
  // lot to be judged against by default.
  function specInForce(productId, scope, customerId, onDate) {
    if (!onDate) return null;
    var list = specsFor(productId).filter(function (s) {
      return s.scope === scope && (scope === 'own' || s.customerId === customerId) && s.effectiveFrom && s.effectiveFrom <= onDate;
    });
    if (!list.length) return null;
    return list.reduce(function (a, b) { return (b.version > a.version ? b : a); });
  }

  function dispositionsFor(lotId, specId) {
    return state.dispositions.filter(function (d) { return d.lotId === lotId && (!specId || d.specId === specId); })
      .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  }

  // Overall state of a lot for the list view: the recorded decision if there is
  // one for the default specification, otherwise what the engine would decide.
  function lotStatus(lot) {
    var spec = defaultSpec(lot);
    if (!spec) return { disposition: null, judgement: null, spec: null, recorded: null };
    var j = judge(lot, spec);
    var rec = dispositionsFor(lot.id, spec.id)[0] || null;
    return { disposition: rec ? rec.recorded : j.disposition, judgement: j, spec: spec, recorded: rec };
  }

  /* ------------------------------------------------------------------ bits */

  function verdictChip(v) {
    var cls = v === 'PASS' ? 'v-pass' : v === 'FAIL' ? 'v-fail' : v === 'HOLD' ? 'v-hold' : 'v-nr';
    var label = v === 'NOT REPORTED' ? 'NOT REPORTED' : v;
    return '<span class="chip ' + cls + '">' + esc(label) + '</span>';
  }

  function dispChip(d) {
    if (!d) return '<span class="chip v-nr">no decision</span>';
    var cls = d === 'RELEASE' ? 'v-pass' : d === 'REJECT' ? 'v-fail' : 'v-hold';
    return '<span class="chip ' + cls + '">' + esc(d) + '</span>';
  }

  function ruleTag(code) { return '<span class="rule">' + esc(code) + '</span>'; }

  function toast(msg, isErr) {
    var t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast'; }, 3200);
  }

  function openModal(title, body, foot, wide) {
    $('#modal-root').innerHTML =
      '<div class="modal-backdrop" data-act="close-modal-bg"><div class="modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2>' + esc(title) + '</h2><span class="spacer"></span><button class="btn btn-ghost btn-sm" data-act="close-modal">' + esc(pt('paid.close', 'Close')) + '</button></div>' +
      '<div class="modal-body">' + body + '</div>' +
      (foot ? '<div class="modal-foot">' + foot + '</div>' : '') +
      '</div></div>';
  }
  function closeModal() { $('#modal-root').innerHTML = ''; }

  /* ---------------------------------------------------------------- router */

  function safeDecode(x) { try { return decodeURIComponent(x); } catch (e) { return x; } }
  function parseHash() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    var q = {};
    var qi = h.indexOf('?');
    if (qi >= 0) {
      h.slice(qi + 1).split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p[0]) q[safeDecode(p[0])] = safeDecode(p[1] || ''); /* 0024: a broken %-escape (#/settings?ref=50%) no longer stops the page */
      });
      h = h.slice(0, qi);
    }
    return { parts: h.split('/').filter(Boolean), q: q };
  }

  function nav(route) { location.hash = '#/' + route; }

  function render() {
    if (!state.ready) return;
    var r = parseHash();
    var p = r.parts;
    var view = p[0] || 'dashboard';
    var appbar = $('#appbar'), foot = $('#appfoot');

    if (view === 'lot' && (p[2] === 'coa' || p[2] === 'rejection' || p[2] === 'pack')) {
      appbar.classList.add('hidden'); foot.classList.add('hidden');
      $('#view').classList.add('hidden');
      document.body.classList.add('doc-mode');
      renderDoc(p[1], p[2], r.q);
      setActive(null);
      return;
    }
    appbar.classList.remove('hidden'); foot.classList.remove('hidden');
    $('#view').classList.remove('hidden');
    $('#doc-root').innerHTML = '';
    document.body.classList.remove('doc-mode');

    var html;
    if (view === 'dashboard') html = renderDashboard();
    else if (view === 'products') html = renderProducts();
    else if (view === 'product') html = renderProduct(p[1]);
    else if (view === 'spec') html = renderSpec(p[1]);
    else if (view === 'lots') html = renderLots();
    else if (view === 'lot') html = renderLot(p[1], r.q);
    else if (view === 'customers') html = renderCustomers();
    else if (view === 'review') html = renderReview(r.q);
    else if (view === 'log') html = renderLog();
    else if (view === 'settings') html = renderSettings();
    else html = '<div class="banner warn">Unknown page. <a href="#/dashboard">Back to the dashboard</a>.</div>';

    $('#view').innerHTML = html;
    chipPlan(); /* plan chip follows licence/plan changes on every page, not only the dashboard */
    setActive(view);
    window.scrollTo(0, 0);
  }

  function setActive(view) {
    $$('.nav a').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-nav') === view);
    });
  }

  function chipPlan() {
    var l = limits();
    var el = $('#plan-chip');
    el.textContent = l.label;
    el.className = 'plan-chip' + (currentPlan() === 'free' ? ' free' : '');
    $('#ws-name').textContent = state.settings.company || 'Untitled workspace';
  }

  /* ------------------------------------------------------------- dashboard */

  function renderDashboard() {
    chipPlan();
    if (!state.products.length && !state.lots.length) return emptyDashboard();

    var openLots = state.lots.map(function (lot) { return { lot: lot, st: lotStatus(lot) }; });
    var holds = openLots.filter(function (x) { return x.st.disposition === 'HOLD' || x.st.disposition === 'REJECT'; });
    var recorded = state.dispositions.length;
    var specCount = state.specs.length;

    var rows = openLots.slice(0, 8).map(function (x) {
      var l = x.lot, st = x.st;
      return '<tr>' +
        '<td><a href="#/lot/' + esc(l.id) + '"><b class="mono">' + esc(l.lotNumber) + '</b></a>' +
        '<span class="sub">' + esc((productById(l.productId) || {}).name || '—') + '</span></td>' +
        '<td class="nowrap">' + esc(l.manufacturedOn || '—') + '</td>' +
        '<td>' + esc(st.spec ? specLabel(st.spec) : 'no specification') + '</td>' +
        '<td>' + dispChip(st.disposition) + '</td>' +
        '<td class="small muted">' + esc(st.judgement ? st.judgement.headline : '') + '</td>' +
        '</tr>';
    }).join('');

    return '' +
      '<div class="page-head"><div><h1>' + esc(state.settings.company || 'Workspace') + '</h1>' +
      '<div class="sub">Local workspace · data stays in this browser · ' + esc(today()) + '</div></div>' +
      '<span class="spacer"></span>' +
      '<button class="btn" data-act="new-lot">Record a lot</button>' +
      '<a class="btn btn-primary" href="#/review">Review a supplier COA</a></div>' +
      limitBanner() +
      firstRunCard() +

      '<div class="stat-row">' +
      '<div class="stat"><b>' + state.products.length + '</b><span>products</span></div>' +
      '<div class="stat"><b>' + specCount + '</b><span>specification versions</span></div>' +
      '<div class="stat"><b>' + state.lots.length + '</b><span>lots recorded</span></div>' +
      '<div class="stat"><b>' + recorded + '</b><span>dispositions signed</span></div>' +
      '</div>' +

      (holds.length ? '<div class="banner warn" style="margin-top:16px"><div><b>' + holds.length + ' lot' + (holds.length === 1 ? '' : 's') +
        ' not releasable</b> under the current specification. ' +
        holds.slice(0, 3).map(function (x) { return '<a href="#/lot/' + esc(x.lot.id) + '">' + esc(x.lot.lotNumber) + '</a>'; }).join(', ') +
        (holds.length > 3 ? ' …' : '') + '</div></div>' : '') +

      '<div class="card" style="margin-top:16px">' +
      '<div class="card-head"><h2>Lots</h2><span class="spacer"></span><a class="btn btn-sm" href="#/lots">All lots</a></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Lot</th><th>Manufactured</th><th>Judged against</th><th>Disposition</th><th>Summary</th></tr></thead>' +
      '<tbody>' + rows + '</tbod' + 'y></table></div></div>' +

      '<div class="rules" style="margin-top:16px">' + E.RULES.slice(0, 5).map(function (r) {
        return '<div class="cell"><b>' + r.code + '</b><span>' + esc(r.title) + '</span></div>';
      }).join('') + '</div>';
  }

  /*
   * A loaded sample opens with this guide: the lot the rules held back, the same lot judged against another
   * customer's specification, and what Free and Solo mean for a workspace this size.
   * Text comes from CD.FirstRun (tested) and the real limits above. Nothing is tracked or sent.
   */
  function firstRunCard() {
    var F = CD.FirstRun;
    if (!F || !F.shouldShow(state.settings)) return '';
    var lots = state.lots.map(function (lot) {
      var st = lotStatus(lot);
      var others = st.spec ? latestSpecsFor(lot.productId).filter(function (s) { return s.id !== st.spec.id; }).map(function (s) {
        return { specId: s.id, specLabel: specLabel(s), disposition: judge(lot, s).disposition };
      }) : [];
      return {
        id: lot.id, lotNumber: lot.lotNumber, productName: (productById(lot.productId) || {}).name || '',
        disposition: st.disposition, specLabel: st.spec ? specLabel(st.spec) : '',
        summary: st.judgement ? st.judgement.headline : '', others: others
      };
    });
    var h = F.headline(lots);
    /* 7th pass: the card follows the language switcher (text in i18n-firstrun.js; English is the fallback) */
    var tx = I18N ? function (k, v) { return I18N.t(k, v); } : null;
    var say = function (k, en, v) { return F.say ? F.say(tx, k, en, v) : en; };
    var title = !h ? say('fr.title.none', 'Every sample lot is already judged')
      : h.releaseSpecId ? say('fr.title.contrast', 'Lot {lot} is held for one customer and released for another', { lot: h.lotNumber })
      : say('fr.title.held', 'Lot {lot} is not releasable under its specification', { lot: h.lotNumber });
    var where = say('fr.where', 'Where to look:');
    var lead = h ? esc(h.productName) + (h.summary ? ': ' + esc(h.summary) : '') + '. ' + esc(where) : esc(where);
    var stepsHtml = F.steps(h, tx).map(function (st, i) {
      return '<li><a href="' + esc(st.href) + '" data-first-run="' + esc(st.key) + '"><span class="fr-n">' + (i + 1) + '</span>' +
        '<span><b>' + esc(st.title) + '</b><span class="small muted">' + esc(st.text) + '</span></span></a></li>';
    }).join('');
    var label = L ? L.CONFIG.PRO_LABEL : 'Solo';
    var price = L ? L.CONFIG.PRO_PRICE : '';
    var planHtml;
    if (paidLaunch() && L.isValid(state.settings.licenseKey)) {
      planHtml = '<h3>' + esc(say('fr.licence.title', 'Your {label} licence', { label: label })) + '</h3>' +
        '<p class="small muted">' + esc(say('fr.licence.text', '{label} is active on this device (key {key}). Loading a sample or clearing the workspace keeps the licence.',
          { label: label, key: L.mask(state.settings.licenseKey) })) + '</p>' +
        '<div class="row tight"><button class="btn btn-primary" data-act="start-own">' + esc(say('fr.licence.startOwn', 'Start my own workspace')) + '</button></div>';
    } else {
      var fit = F.planFit({ products: state.products.length, lots: state.lots.length }, PLAN_LIMITS.free, PLAN_LIMITS.solo);
      planHtml = '<h3>' + esc(say('fr.plan.title', 'Free or {label}, for your own records', { label: label })) + '</h3>' +
        '<ul class="fr-plan">' + F.planLines(fit, label, price, paidLaunch(), tx).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
        (paidLaunch()
          ? '<p class="small muted">' + esc(say('fr.plan.note', 'The sample opens without limits so all of it fits. Clear it and your own workspace starts on Free.')) + '</p>' +
            '<div class="row tight">' +
            (L.showBuyButton() ? '<a class="btn btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener" data-first-run="pro">' + esc(say('fr.plan.buy', 'Get {label}', { label: label })) + '</a>' : '') +
            '<button class="btn" data-act="go-settings-licence">' + esc(say('fr.plan.enterKey', 'Enter licence key')) + '</button>' +
            '<button class="btn" data-act="start-own">' + esc(say('fr.plan.startOwn', 'Start my own, free')) + '</button></div>' +
            '<p class="small muted" style="margin-top:8px">' + esc(say('fr.plan.refund', '14-day refund. The licence key is checked on this device, no account.')) + '</p>'
          : '<p class="small muted">' + esc(say('fr.plan.notOnSale', 'Paid plans are not on sale yet. Until checkout opens your own workspace is free to use; nothing in this build takes payment.')) + '</p>' +
            '<div class="row tight"><a class="btn" href="index.html#pricing" data-first-run="pricing">' + esc(say('fr.plan.compare', 'Compare plans')) + '</a>' +
            '<button class="btn btn-primary" data-act="start-own">' + esc(say('fr.plan.startOwn', 'Start my own, free')) + '</button></div>');
    }
    return '<section class="card first-run" id="first-run" aria-label="' + esc(say('fr.aria', 'Sample walkthrough')) + '">' +
      '<button class="btn btn-ghost btn-sm fr-close" data-act="hide-first-run" aria-label="' + esc(say('fr.hideAria', 'Hide this guide')) + '">' + esc(say('fr.hide', 'Hide')) + '</button>' +
      '<div class="fr-grid"><div class="fr-main">' +
      '<div class="eyebrow">' + esc(say('fr.eyebrow', 'Sample workspace · start here')) + '</div>' +
      '<h2>' + esc(title) + '</h2>' +
      '<p class="muted">' + lead + '</p>' +
      '<ol class="fr-steps">' + stepsHtml + '</ol>' +
      '</div><div class="fr-plan-col">' + planHtml + '</div></div>' +
      '</section>';
  }

  function emptyDashboard() {
    chipPlan();
    return '' +
      '<div class="page-head"><div><h1>CoaDesk</h1>' +
      '<div class="sub">Lot release decisions against the specification each customer actually signed.</div></div></div>' +
      '<div class="empty card card-pad">' +
      '<h3>No workspace data yet</h3>' +
      '<p>Record your products and the specification limits you judge against, then enter a lot. ' +
      'Nothing is uploaded; the database is in this browser only.</p>' +
      '<button class="btn btn-primary" data-act="load-sample">Load the sample workspace</button>' +
      '<a class="btn" href="#/products" style="margin-left:8px">Start with my own products</a>' +
      '<p class="small muted" style="margin-top:14px">The sample is fictional: 6 products, 3 customers, 12 specification versions and 7 lots, ' +
      'including one lot that passes for one customer and fails for another.</p>' +
      samplePackPicker() +
      '</div>';
  }

  /* One-click sample packs by trade (assets/js/sample-packs.js). Fictional data; only offered on an empty workspace. */
  function samplePackPicker() {
    var Packs = CD.SamplePacks;
    if (!Packs) return '';
    return '<div class="pack-picker" aria-label="Sample packs by industry">' +
      '<h4>Or try it with lots from your own trade</h4>' +
      '<div class="pack-grid">' + Packs.list().map(function (p) {
        return '<button type="button" class="pack" data-act="load-pack" data-id="' + esc(p.id) + '">' +
          '<b>' + esc(p.label) + '</b><span>' + esc(p.blurb) + '</span></button>';
      }).join('') + '</div></div>';
  }

  /* -------------------------------------------------------------- products */

  function renderProducts() {
    var l = limits();
    var rows = state.products.map(function (p) {
      var own = latestSpec(p.id, 'own', null);
      var cust = latestSpecsFor(p.id).filter(function (s) { return s.scope === 'customer'; });
      var lots = state.lots.filter(function (x) { return x.productId === p.id; }).length;
      return '<tr>' +
        '<td class="mono"><a href="#/product/' + esc(p.id) + '">' + esc(p.code || '—') + '</a></td>' +
        '<td><a href="#/product/' + esc(p.id) + '"><b>' + esc(p.name) + '</b></a>' + (p.note ? '<span class="sub">' + esc(p.note) + '</span>' : '') + '</td>' +
        '<td class="nowrap">' + esc(p.category || '—') + '</td>' +
        '<td>' + (own ? '<span class="tag">v' + own.version + '</span> <span class="small muted">' + esc(own.effectiveFrom || '') + '</span>' : '<span class="muted small">none</span>') + '</td>' +
        '<td>' + (cust.length ? cust.map(function (s) {
          return '<span class="tag">' + esc((customerById(s.customerId) || {}).name || '?') + ' v' + s.version + '</span>';
        }).join(' ') : '<span class="muted small">none</span>') + '</td>' +
        '<td class="num">' + lots + '</td>' +
        '</tr>';
    }).join('');

    return '' +
      '<div class="page-head"><div><h1>Products</h1><div class="sub">' + state.products.length + ' of ' +
      (l.products === Infinity ? 'unlimited' : l.products) + ' allowed on this plan</div></div>' +
      '<span class="spacer"></span><button class="btn btn-primary" data-act="new-product">Add product</button></div>' +
      (state.products.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>Code</th><th>Product</th><th>Category</th><th>In-house spec</th><th>Customer specs</th><th class="num">Lots</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty card"><h3>No products</h3><p>Add a product, then its specification limits.</p></div>');
  }

  function renderProduct(id) {
    var p = productById(id);
    if (!p) return '<div class="banner err">Product not found.</div>';
    var versions = allVersions(p.id);
    var lots = state.lots.filter(function (x) { return x.productId === p.id; });

    var groups = {};
    versions.forEach(function (s) {
      var key = s.scope === 'own' ? 'In-house' : ((customerById(s.customerId) || {}).name || 'Customer');
      (groups[key] = groups[key] || []).push(s);
    });

    var tables = Object.keys(groups).map(function (name) {
      var rows = groups[name].sort(function (a, b) { return b.version - a.version; }).map(function (s) {
        var used = state.lots.filter(function (l) { return l.productId === p.id; }).length;
        return '<tr>' +
          '<td><a href="#/spec/' + esc(s.id) + '"><b>v' + s.version + '</b></a>' + (isLatest(s) ? ' <span class="chip v-pass">current</span>' : '') + '</td>' +
          '<td class="nowrap">' + esc(s.effectiveFrom || '—') + '</td>' +
          '<td class="num">' + (s.parameters || []).length + '</td>' +
          '<td class="small">' + esc(s.note || '') + '</td>' +
          '<td class="nowrap"><a class="btn btn-sm" href="#/spec/' + esc(s.id) + '">Open</a></td>' +
          '</tr>';
      }).join('');
      return '<div class="card" style="margin-bottom:14px"><div class="card-head"><h2>' + esc(name) + ' specification</h2>' +
        '<span class="spacer"></span><span class="small muted">' + groups[name].length + ' version' + (groups[name].length === 1 ? '' : 's') + '</span></div>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Version</th><th>Effective from</th><th class="num">Parameters</th><th>Note</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
    }).join('');

    return '' +
      '<div class="page-head"><div><h1>' + esc(p.name) + '</h1><div class="sub mono">' + esc(p.code || '') + ' · ' + esc(p.category || '') + '</div></div>' +
      '<span class="spacer"></span>' +
      '<button class="btn" data-act="new-spec" data-id="' + esc(p.id) + '">New specification version</button>' +
      '<button class="btn btn-primary" data-act="new-lot" data-id="' + esc(p.id) + '">Record a lot</button></div>' +
      (p.note ? '<p class="muted small">' + esc(p.note) + '</p>' : '') +
      (versions.length ? tables : '<div class="empty card"><h3>No specification yet</h3><p>A lot cannot be judged without limits. Add the in-house specification first.</p>' +
        '<button class="btn btn-primary" data-act="new-spec" data-id="' + esc(p.id) + '">New specification version</button></div>') +
      '<div class="card"><div class="card-head"><h2>Lots of this product</h2><span class="spacer"></span><span class="small muted">' + lots.length + '</span></div>' +
      (lots.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>Lot</th><th>Manufactured</th><th>Judged against</th><th>Disposition</th></tr></thead><tbody>' +
        lots.map(function (l) {
          var st = lotStatus(l);
          return '<tr><td><a class="mono" href="#/lot/' + esc(l.id) + '"><b>' + esc(l.lotNumber) + '</b></a></td>' +
            '<td class="nowrap">' + esc(l.manufacturedOn || '—') + '</td>' +
            '<td>' + esc(st.spec ? specLabel(st.spec) : '—') + '</td><td>' + dispChip(st.disposition) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="card-body muted small">No lots recorded for this product.</div>') +
      '</div>';
  }

  function isLatest(spec) {
    if (spec.scope === 'own') return latestSpec(spec.productId, 'own', null).id === spec.id;
    return latestSpec(spec.productId, 'customer', spec.customerId).id === spec.id;
  }

  function renderSpec(id) {
    var spec = specById(id);
    if (!spec) return '<div class="banner err">Specification not found.</div>';
    var p = productById(spec.productId);
    var prev = state.specs.filter(function (s) {
      return s.productId === spec.productId && s.scope === spec.scope && s.customerId === spec.customerId && s.version < spec.version;
    }).sort(function (a, b) { return b.version - a.version; })[0] || null;
    var diff = prev ? E.diffSpecs(prev, spec) : null;

    var rows = (spec.parameters || []).map(function (sp) {
      return '<tr>' +
        '<td><b>' + esc(sp.label) + '</b><span class="sub mono">' + esc(sp.key) + '</span></td>' +
        '<td class="small">' + esc(sp.method || '—') + '</td>' +
        '<td class="nowrap mono">' + esc(E.limitText(sp)) + '</td>' +
        '<td class="small mono">' + esc(E.supplierLimitText(sp) || '—') + '</td>' +
        '<td class="small">' + (sp.kind === 'qualitative' ? 'presence / absence' : 'quantitative') + '</td>' +
        '<td class="small">' + (sp.required === false ? 'optional' : 'required') + '</td>' +
        '</tr>';
    }).join('');

    var diffHtml = '';
    if (diff) {
      var bits = [];
      diff.changed.forEach(function (c) {
        bits.push('<li>' + ruleTag('changed') + '<span><b>' + esc(c.label) + '</b>: ' + c.changes.map(function (ch) {
          return esc(ch.field) + ' ' + esc(ch.from == null ? '(none)' : ch.from) + ' → ' + esc(ch.to == null ? '(none)' : ch.to);
        }).join(', ') + '</span></li>');
      });
      diff.added.forEach(function (a) { bits.push('<li>' + ruleTag('added') + '<span><b>' + esc(a.label) + '</b> (' + esc(E.limitText(a)) + ')</span></li>'); });
      diff.removed.forEach(function (a) { bits.push('<li>' + ruleTag('removed') + '<span><b>' + esc(a.label) + '</b></span></li>'); });
      diffHtml = '<div class="card" style="margin-bottom:14px"><div class="card-head"><h2>Changes from v' + prev.version +
        '</h2><span class="spacer"></span><a class="btn btn-sm" href="#/spec/' + esc(prev.id) + '">Open v' + prev.version + '</a></div>' +
        '<div class="card-body">' + (bits.length ? '<ul class="notes" style="font-size:.86rem">' + bits.join('') + '</ul>'
          : '<p class="muted small" style="margin:0">No parameter changes; only the effective date or the note differs.</p>') + '</div></div>';
    }

    var affected = state.lots.filter(function (l) { return l.productId === spec.productId; });

    return '' +
      '<div class="page-head"><div><h1>' + esc(specLabel(spec)) + '</h1>' +
      '<div class="sub">' + esc(p ? p.name : '') + ' · effective ' + esc(spec.effectiveFrom || 'not set') + ' · ' +
      (spec.parameters || []).length + ' parameters</div></div>' +
      '<span class="spacer"></span>' +
      '<button class="btn" data-act="new-spec-version" data-id="' + esc(spec.id) + '">Create next version from this</button>' +
      '<a class="btn" href="#/product/' + esc(spec.productId) + '">Product</a></div>' +
      (spec.note ? '<div class="banner demo" style="margin-bottom:14px">' + esc(spec.note) + '</div>' : '') +
      '<div class="card"><div class="card-head"><h2>Limits in this version</h2><span class="spacer"></span>' +
      '<span class="small muted">A version is not edited after it is used. Create the next version instead.</span></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Parameter</th><th>Method</th><th>' +
      (spec.scope === 'customer' ? 'Customer limit' : 'Specification limit') +
      '</th><th>Supplier printed limit</th><th>Kind</th><th>Required</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div></div>' +
      diffHtml +
      '<div class="card"><div class="card-head"><h2>Lots judged against this version</h2></div><div class="card-body">' +
      '<p class="small muted">Open a lot and choose this version in the "judged against" list to see the outcome. ' +
      affected.length + ' lot' + (affected.length === 1 ? '' : 's') + ' exist for this product.</p></div></div>';
  }

  /* ------------------------------------------------------------------ lots */

  function renderLots() {
    var rows = state.lots.map(function (l) {
      var st = lotStatus(l);
      return '<tr>' +
        '<td><a href="#/lot/' + esc(l.id) + '"><b class="mono">' + esc(l.lotNumber) + '</b></a>' + (l.note ? '<span class="sub">' + esc(l.note) + '</span>' : '') + '</td>' +
        '<td>' + esc((productById(l.productId) || {}).name || '—') + '</td>' +
        '<td class="nowrap">' + esc(l.manufacturedOn || '—') + '<span class="sub">tested ' + esc(l.testedOn || '—') + '</span></td>' +
        '<td>' + esc(st.spec ? specLabel(st.spec) : '—') + '</td>' +
        '<td>' + dispChip(st.disposition) + '</td>' +
        '<td class="small muted">' + esc(st.judgement ? st.judgement.headline : '') + '</td>' +
        '</tr>';
    }).join('');

    return '' +
      '<div class="page-head"><div><h1>Lots</h1><div class="sub">The disposition shown is the signed decision where one exists, otherwise what the engine decides now.</div></div>' +
      '<span class="spacer"></span><button class="btn" data-act="import-lots">' + esc(tr('csv.import')) + '</button>' +
      '<button class="btn btn-primary" data-act="new-lot">Record a lot</button></div>' +
      (state.lots.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>Lot</th><th>Product</th><th>Dates</th><th>Judged against</th><th>Disposition</th><th>Summary</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty card"><h3>No lots</h3><p>Record a lot with its test results, or paste a supplier certificate in review mode.</p></div>');
  }

  function renderLot(id, q) {
    var lot = lotById(id);
    if (!lot) return '<div class="banner err">Lot not found. <a href="#/lots">All lots</a></div>';
    var product = productById(lot.productId);
    var specs = latestSpecsFor(lot.productId);
    var spec = (q.spec && specById(q.spec)) || defaultSpec(lot);
    if (!spec) return '<div class="banner warn">This product has no specification version yet. <a href="#/product/' + esc(lot.productId) + '">Add one</a>.</div>';

    var j = judge(lot, spec);
    var rec = dispositionsFor(lot.id, spec.id)[0] || null;
    var unit = spec.customerId ? customerById(spec.customerId) : null;

    // a version newer than the one in use, for the same scope
    var newer = state.specs.filter(function (s) {
      return s.productId === lot.productId && s.scope === spec.scope && s.customerId === spec.customerId && s.version > spec.version;
    }).sort(function (a, b) { return a.version - b.version; })[0] || null;
    var newerBanner = '';
    if (newer) {
      var nj = judge(lot, newer);
      newerBanner = '<div class="banner demo" style="margin-bottom:12px"><div><b>Specification v' + newer.version +
        ' is newer</b> (effective ' + esc(newer.effectiveFrom || '—') + '). This lot is judged against v' + spec.version +
        '. Under v' + newer.version + ' the outcome is <b>' + esc(E.dispositionLabel(nj.disposition)) + '</b> — ' + esc(nj.headline) +
        '. <a href="#/lot/' + esc(lot.id) + '?spec=' + esc(newer.id) + '">Judge against v' + newer.version + '</a></div></div>';
    }

    var specOptions = specs.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === spec.id ? ' selected' : '') + '>' + esc(specLabel(s)) + '</option>';
    }).join('');

    var flags = j.flags.map(function (f) {
      var cls = f.severity === 'error' ? 'banner err' : 'banner warn';
      return '<div class="' + cls + '" style="margin-bottom:8px"><div>' + ruleTag(f.code) + ' ' + esc(f.text) + '</div></div>';
    }).join('');

    var paramRows = j.params.map(function (row) {
      var sp = (spec.parameters || []).filter(function (x) { return x.key === row.key; })[0] || {};
      var rowCls = row.verdict === 'FAIL' ? 'row-fail' : row.verdict === 'HOLD' ? 'row-hold' : (row.verdict === 'NOT REPORTED' ? 'row-nr' : '');
      var significant = row.verdict === 'FAIL' || row.verdict === 'HOLD' || row.verdict === 'NOT REPORTED';
      var notes = row.notes.filter(function (n) { return n.kind !== 'info' || significant; });
      var notesHtml = notes.length
        ? '<ul class="notes">' + notes.map(function (n) {
          return '<li>' + ruleTag(n.code) + '<span>' + esc(n.text) + '</span></li>';
        }).join('') + '</ul>' : '';
      var limitCell = '<span class="mono">' + esc(row.limitText) + '</span>' +
        (row.supplierLimitText && row.supplierLimitText !== row.limitText
          ? '<span class="sub">supplier ' + esc(row.supplierLimitText) + '</span>' : '');
      return '<tr class="' + rowCls + '">' +
        '<td><b>' + esc(row.label) + '</b>' + (sp.kind === 'qualitative' ? '<span class="sub">presence / absence</span>' : '') + '</td>' +
        '<td class="small">' + esc(row.method || '—') + '</td>' +
        '<td class="nowrap">' + limitCell + '</td>' +
        '<td class="nowrap"><span class="mono">' + esc(row.resultText) + '</span>' + (row.resultNote ? '<span class="sub">' + esc(row.resultNote) + '</span>' : '') + '</td>' +
        '<td class="verdict-cell">' + verdictChip(row.verdict) + '</td>' +
        '</tr>' +
        (notes.length ? '<tr class="notes-row ' + rowCls + '"><td colspan="5">' + notesHtml + '</td></tr>' : '');
    }).join('');

    // same lot, other specifications
    var others = specs.filter(function (s) { return s.id !== spec.id; }).map(function (s) {
      var oj = judge(lot, s);
      return '<tr><td><a href="#/lot/' + esc(lot.id) + '?spec=' + esc(s.id) + '">' + esc(specLabel(s)) + '</a></td>' +
        '<td>' + dispChip(oj.disposition) + '</td><td class="small">' + esc(oj.headline) + '</td></tr>';
    }).join('');

    var history = dispositionsFor(lot.id).map(function (d) {
      var s = specById(d.specId);
      return '<tr><td class="nowrap">' + esc(d.date || '') + '</td><td>' + dispChip(d.recorded) + '</td>' +
        '<td class="small">' + esc(s ? specLabel(s) : d.specVersion) + '</td><td>' + esc(d.approver) + '</td>' +
        '<td class="small">' + esc(d.reason || '') + '</td></tr>';
    }).join('');

    return '' +
      '<div class="page-head"><div><h1 class="mono">LOT ' + esc(lot.lotNumber) + '</h1>' +
      '<div class="sub">' + esc(product ? product.name : '') + (product && product.code ? ' (' + esc(product.code) + ')' : '') +
      ' · manufactured ' + esc(lot.manufacturedOn || '—') + ' · tested ' + esc(lot.testedOn || '—') +
      ' · ' + esc(lot.lab || 'lab not recorded') + '</div></div>' +
      '<span class="spacer"></span>' +
      '<button class="btn" data-act="edit-results" data-id="' + esc(lot.id) + '">Results</button>' +
      '<a class="btn" href="#/lot/' + esc(lot.id) + '/coa?spec=' + esc(spec.id) + '">COA</a>' +
      '<a class="btn" href="#/lot/' + esc(lot.id) + '/rejection?spec=' + esc(spec.id) + '">Rejection notice</a>' +
      '<a class="btn" href="#/lot/' + esc(lot.id) + '/pack?spec=' + esc(spec.id) + '">Audit pack</a></div>' +

      '<div class="card card-pad" style="margin-bottom:14px"><div class="row">' +
      '<label class="field" style="margin:0;min-width:320px"><span>Judged against</span>' +
      '<select data-act="pick-spec" data-id="' + esc(lot.id) + '">' + specOptions + '</select></label>' +
      '<div class="small muted" style="max-width:520px">Every judgement names the specification version it used. ' +
      'Changing the version re-judges the same results; the record keeps both.</div>' +
      '<span class="spacer"></span>' + (rec ? '<span class="chip v-info">signed: ' + esc(rec.recorded) + ' by ' + esc(rec.approver) + '</span>' : '<span class="chip v-nr">not signed</span>') +
      '</div></div>' +

      flags +

      legacyBanner(lot, 'lot') +

      newerBanner +

      '<div class="disp disp-' + esc(j.disposition) + '" style="margin-bottom:14px">' +
      '<div class="disp-badge">' + esc(E.dispositionLabel(j.disposition)) + '</div>' +
      '<div><h3>' + esc(j.headline) + '</h3>' +
      '<div class="small muted">' + esc(specLabel(spec)) + ' · ' + esc(j.productName || '') + '</div>' +
      (j.reasons.length ? '<ul class="why">' + j.reasons.map(function (r) {
        return '<li>' + ruleTag(r.code) + '<span>' + (r.param ? '<b>' + esc(r.param) + '</b> — ' : '') + esc(r.text) + '</span></li>';
      }).join('') + '</ul>' : '<p class="small muted" style="margin:8px 0 0">Every parameter is inside the limit at the specification precision, and no result is missing.</p>') +
      '</div></div>' +

      '<div class="card" style="margin-bottom:14px"><div class="card-head"><h2>Results against this version</h2>' +
      '<span class="spacer"></span><span class="small muted">' + j.counts.pass + ' pass · ' + j.counts.fail + ' fail · ' +
      j.counts.hold + ' hold · ' + j.counts.notReported + ' not reported</span></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Parameter</th><th>Method</th><th>Limit</th><th>Result</th><th>Outcome</th></tr></thead>' +
      '<tbody>' + paramRows + '</tbody></table></div></div>' +

      '<div class="grid-2">' +
      '<div class="card"><div class="card-head"><h2>Record a disposition</h2><span class="spacer"></span>' +
      '<span class="small muted">R9 · approver, date and reason</span></div><div class="card-body">' +
      (j.disposition === 'RELEASE'
        ? '<p class="small muted">The engine finds this lot releasable against ' + esc(specLabel(spec)) + '. A person still signs it.</p>'
        : '<p class="small">A release cannot be recorded against this judgement (' + esc(j.disposition) + '). Sign a hold or a rejection, or re-test.</p>') +
      '<div class="field-row"><label class="field"><span>Decision</span><select id="dec-decision">' +
      '<option value="RELEASE"' + (j.disposition === 'RELEASE' ? '' : ' disabled') + '>Release</option>' +
      '<option value="HOLD"' + (j.disposition === 'HOLD' ? ' selected' : '') + '>Hold</option>' +
      '<option value="REJECT"' + (j.disposition === 'REJECT' ? ' selected' : '') + '>Reject</option>' +
      '</select></label>' +
      '<label class="field"><span>Date</span><input type="date" id="dec-date" value="' + esc(today()) + '"></label></div>' +
      '<label class="field"><span>Approver</span><input type="text" id="dec-approver" value="' + esc(state.settings.approver || '') + '" placeholder="Name of the qualified person"></label>' +
      '<label class="field"><span>Reason (required for hold or reject)</span><textarea id="dec-reason" style="min-height:84px" placeholder="What was found, what happens next, who was told."></textarea></label>' +
      (j.disposition === 'RELEASE' ? '' : '<p class="field-hint" style="margin-top:-4px">A reason is required for a hold or a rejection; it is printed on the rejection notice.</p>') +
      '<button class="btn btn-primary" data-act="save-disposition" data-id="' + esc(lot.id) + '" data-spec="' + esc(spec.id) + '">Sign this decision</button>' +
      '</div></div>' +

      '<div class="card"><div class="card-head"><h2>Same lot, other specifications</h2></div>' +
      '<div class="card-body">' +
      (others ? '<div class="table-wrap"><table class="data"><thead><tr><th>Specification</th><th>Disposition</th><th>Summary</th></tr></thead><tbody>' + others + '</tbody></table></div>'
        : '<p class="small muted">No other specification exists for this product.</p>') +
      '<hr class="divider">' +
      '<h3>Lot record</h3><dl class="kv">' +
      '<dt>Supplier</dt><dd>' + esc(lot.supplier || '—') + '</dd>' +
      '<dt>Quantity</dt><dd>' + esc(lot.quantity || '—') + '</dd>' +
      '<dt>Best before</dt><dd>' + esc(lot.bestBefore || '—') + '</dd>' +
      '<dt>Ship date</dt><dd>' + esc(lot.shipDate || '—') + '</dd>' +
      '<dt>Customer</dt><dd>' + esc(unit ? unit.name : 'in-house / stock') + '</dd>' +
      '<dt>Results recorded</dt><dd>' + (lot.results || []).length + ' of ' + (spec.parameters || []).length + ' parameters in this version</dd>' +
      '</dl></div></div>' +
      '</div>' +

      '<div class="card" style="margin-top:14px"><div class="card-head"><h2>Signature history for this lot</h2></div>' +
      (history ? '<div class="table-wrap"><table class="data"><thead><tr><th>Date</th><th>Decision</th><th>Specification</th><th>Approver</th><th>Reason</th></tr></thead><tbody>' + history + '</tbody></table></div>'
        : '<div class="card-body small muted">No disposition has been signed for this lot.</div>') + '</div>';
  }

  /* ------------------------------------------------------------- customers */

  function renderCustomers() {
    var rows = state.customers.map(function (c) {
      var specs = state.specs.filter(function (s) { return s.customerId === c.id; });
      var prods = {};
      specs.forEach(function (s) { prods[s.productId] = true; });
      return '<tr><td><b>' + esc(c.name) + '</b>' + (c.note ? '<span class="sub">' + esc(c.note) + '</span>' : '') + '</td>' +
        '<td>' + esc(c.contact || '—') + '</td><td class="nowrap">' + esc(c.country || '—') + '</td>' +
        '<td class="num">' + specs.length + '</td><td class="num">' + Object.keys(prods).length + '</td></tr>';
    }).join('');
    return '<div class="page-head"><div><h1>Customers</h1><div class="sub">Each customer specification is judged separately; the same lot can pass one and fail another.</div></div>' +
      '<span class="spacer"></span><button class="btn btn-primary" data-act="new-customer">Add customer</button></div>' +
      (state.customers.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>Customer</th><th>Contact</th><th>Country</th><th class="num">Spec versions</th><th class="num">Products</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty card"><h3>No customers</h3><p>Add a customer to keep their limits apart from yours.</p></div>');
  }

  /* ------------------------------------------------------------ review mode */

  function renderReview(q) {
    var productId = q.product || (state.products[0] && state.products[0].id);
    var specs = productId ? latestSpecsFor(productId) : [];
    var specId = q.spec || (specs[0] && specs[0].id);
    var rv = state.review;

    var prem = rv ? (function () {
      var spec = specById(rv.specId);
      var lot = rv.lot;
      var j = judge(lot, spec);
      var rows = j.params.map(function (row) {
        var mapped = rv.mapping.filter(function (m) { return m.param && m.param.key === row.key; })[0];
        return '<tr class="' + (row.verdict === 'FAIL' ? 'row-fail' : row.verdict === 'HOLD' ? 'row-hold' : '') + '">' +
          '<td>' + esc(row.label) + '</td><td class="mono">' + esc(row.resultText) + '</td>' +
          '<td class="nowrap mono">' + esc(row.limitText) + '</td><td>' + verdictChip(row.verdict) + '</td>' +
          '<td class="small">' + esc(mapped ? '' : 'no line in the pasted table') + '</td></tr>';
      }).join('');
      var errs = rv.mapping.filter(function (m) { return m.error; });
      return '<div class="card" style="margin-top:14px"><div class="card-head"><h2>Preview</h2><span class="spacer"></span>' +
        dispChip(j.disposition) + '</div><div class="card-body">' +
        '<p class="small">' + esc(specLabel(spec)) + ' · ' + esc(j.headline) + '</p>' +
        (errs.length ? '<div class="banner warn" style="margin-bottom:10px"><div>' + errs.map(function (e) { return esc(e.error); }).join('<br>') + '</div></div>' : '') +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Parameter</th><th>Result read</th><th>Limit</th><th>Outcome</th><th>Note</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="row" style="margin-top:12px"><button class="btn btn-primary" data-act="save-review">Record as a received lot</button>' +
        '<span class="small muted">The pasted values are stored as the received results; nothing is sent anywhere.</span></div>' +
        '</div></div>';
    })() : '';

    var productOptions = state.products.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === productId ? ' selected' : '') + '>' + esc(p.code + ' · ' + p.name) + '</option>';
    }).join('');
    var specOptions = specs.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === specId ? ' selected' : '') + '>' + esc(specLabel(s)) + '</option>';
    }).join('');

    return '<div class="page-head"><div><h1>Review a supplier certificate</h1>' +
      '<div class="sub">Paste the result table from a certificate. The limits come from the specification you choose, not from the certificate.</div></div></div>' +
      '<div class="card"><div class="card-body">' +
      '<div class="field-row three">' +
      '<label class="field"><span>Product</span><select data-act="review-product">' + productOptions + '</select></label>' +
      '<label class="field"><span>Judge against</span><select id="rv-spec">' + specOptions + '</select></label>' +
      '<label class="field"><span>Lot number</span><input type="text" id="rv-lot" placeholder="e.g. 26-1216-A" value="' + esc(rv ? rv.lot.lotNumber : '') + '"></label>' +
      '</div>' +
      '<div class="field-row three">' +
      '<label class="field"><span>Supplier</span><input type="text" id="rv-supplier" placeholder="Supplier name" value="' + esc(rv ? rv.lot.supplier : '') + '"></label>' +
      '<label class="field"><span>Manufactured</span><input type="date" id="rv-mfg" value="' + esc(rv ? rv.lot.manufacturedOn : today()) + '"></label>' +
      '<label class="field"><span>Tested</span><input type="date" id="rv-tested" value="' + esc(rv ? rv.lot.testedOn : today()) + '"></label>' +
      '</div>' +
      '<label class="field"><span>Paste the result table (CSV or tab separated, with a header line)</span>' +
      '<textarea id="rv-csv" placeholder="Parameter,Result,Unit,Method,LOQ" style="min-height:150px">' + esc(rv ? rv.csv : '') + '</textarea>' +
      '<span class="field-hint">Header names accepted: Parameter, Result, Unit, Method, LOQ (or LOR, RL, PQL), Qualifier, Note. An LOD or detection limit column goes into the note and is not used as the LOQ; a column headed LOD/LOQ is split at the slash. A blank result is kept as not reported.</span></label>' +
      '<button class="btn" data-act="parse-review">Parse and judge</button>' +
      '</div></div>' + prem;
  }

  /* ------------------------------------------------------------------- log */

  function renderLog() {
    var rows = state.log.slice(0, 300).map(function (e) {
      return '<tr><td class="nowrap mono small">' + esc(String(e.at).replace('T', ' ').slice(0, 19)) + '</td>' +
        '<td class="small">' + esc(e.actor) + '</td><td class="small mono">' + esc(e.action) + '</td>' +
        '<td class="small">' + esc(e.entityLabel || e.entity) + '</td><td class="small">' + esc(e.detail || '') + '</td></tr>';
    }).join('');
    return '<div class="page-head"><div><h1>Audit log</h1><div class="sub">Append-only record of what was created, judged and signed in this workspace.</div></div>' +
      '<span class="spacer"></span><button class="btn" data-act="export-log-csv">Export CSV</button>' +
      '<button class="btn" data-act="export-json">Back up everything (JSON)</button></div>' +
      (state.log.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Record</th><th>Detail</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty card"><h3>The log is empty</h3><p>Actions appear here as you use the workspace.</p></div>');
  }

  /* -------------------------------------------------------------- settings */

  /* Activate from the button or Enter in the key field; the message says what is wrong with a refused key. */
  /* 0024: what was wrong, in the reader's language: a Gumroad code, I/O/0/1 typed by hand, part of the key missing,
     extra letters, nothing like a key. A wrong letter in a key of the right shape keeps the message it always had. */
  function keyMessage(key) {
    var d = L.keyDetail(key), v = { product: 'CoaDesk', prefix: L.PREFIX, have: d.have };
    if (d.problem === 'empty') return pt('paid.err.empty', 'Paste the licence key first.');
    if (d.problem === 'other-product') return pt('paid.err.other', 'That key is for another product. {product} keys start with {prefix}-.', v);
    if (d.problem === 'gumroad') return pt('paid.err.gumroad', 'That looks like a code from Gumroad (an order code or a Gumroad licence), not your {product} key. Your key starts with {prefix}- and is in your purchase email.', v);
    if (d.problem === 'letters') return pt('paid.err.letters', 'That key has the letter I or O or the digit 0 or 1, which keys never use, so it was probably typed by hand. Copy and paste it from your purchase email.', v);
    if (d.problem === 'short') return pt('paid.err.short', 'Part of that key is missing: {have} of the 12 letters and digits after {prefix}- are there. Copy the whole key from your purchase email.', v);
    if (d.problem === 'long') return pt('paid.err.long', 'That key is longer than a {product} key, which is {prefix}- and three groups of four. Copy only the key from your purchase email.', v);
    if (d.problem === 'no-key') return pt('paid.err.nokey', 'There is no {product} key in what you pasted. The key starts with {prefix}- and is in your purchase email.', v);
    return pt('paid.err.typo', 'That licence key is not valid. Copy it again from your purchase.');
  }
  function licenceHelp() {
    return '<p class="small muted licence-help">' + esc(pt('paid.lost', 'Lost the key? It is in the email that came with your purchase. If you cannot find it, write to {email} from the address you bought with and we will send it again.', { email: 'haha4749@gmail.com' })) + '</p>' +
      '<p class="small muted licence-help">' + esc(pt('paid.device', 'The key is checked on this device only and is never sent anywhere. New computer or browser: paste the same key there and move your records with the JSON backup.')) + '</p>';
  }
  /* 0017: a refused key opens the troubleshooting list; a key inside extra pasted text (the whole email line,
     quotes, full-width letters) is picked out and used, so the buyer does not have to trim it by hand. */
  var lastKeyTry = '';
  function activateLicence(raw) {
    var input = $('#licence-key'); var key = raw != null ? String(raw) : (input ? input.value : '');
    var found = L.isValid(key) ? key : L.findKey(key);
    if (!found) {
      lastKeyTry = key;
      var box = $('#licence-trouble'); if (box && box.setAttribute) box.setAttribute('open', '');
      toast(keyMessage(key), true); return;
    }
    var picked = !L.isValid(key) && L.normalize(key).length !== 12; /* 0024: a key written without its prefix had no text around it */
    lastKeyTry = '';
    saveLicence(found).then(function () {
      toast(picked ? pt('paid.fixed', '{label} activated on this device. The text around the key was left out.', { label: L.CONFIG.PRO_LABEL })
        : pt('paid.activated', '{label} activated on this device', { label: L.CONFIG.PRO_LABEL }));
      render();
    });
  }
  /* One place stores a licence (the key box, Paste and activate, the licence link). */
  function saveLicence(key) {
    state.settings.licenseKey = L.normalize(key);
    state.settings.plan = L.planAfterLicenceChange(state.settings, true);
    return S.saveSettings(state.settings);
  }
  function activateFromLink(key) {
    return saveLicence(key).then(function () {
      toast(pt('paid.link.ok', '{label} activated on this device from your licence link.', { label: L.CONFIG.PRO_LABEL })); render();
    });
  }
  /* 0017: copy a line for the buyer; where the browser does not allow it, show the text to copy by hand. */
  function copyLicenceText(text, done) {
    function byHand() { openModal(pt('paid.tr.copyFail', 'Copy this by hand'), '<pre class="licence-copy" style="white-space:pre-wrap">' + esc(text) + '</pre>', ''); }
    var nav = typeof navigator !== 'undefined' ? navigator : null;
    if (nav && nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(text).then(function () { toast(done); }, byHand);
    else byHand();
  }
  function appLink() { return String(location.href || location.pathname || '').split('#')[0] + '#/settings'; }
  /* What support needs to answer in one reply. No records, no company name, only the last four characters of a key. */
  function supportNote() {
    var k = state.settings.licenseKey, tried = L.normalize(lastKeyTry);
    var nav = typeof navigator !== 'undefined' ? navigator : {};
    return ['CoaDesk licence check',
      'Plan shown: ' + limits().label,
      'Licence on this device: ' + (L.isValid(k) ? 'yes, key ends ' + L.normalize(k).slice(-4) : 'no'),
      'Last key tried: ' + (tried ? 'ends ' + tried.slice(-4) + ', ' + tried.length + ' letters and digits, check: ' + (L.findKey(lastKeyTry) ? 'ok' : L.keyProblem(lastKeyTry)) : 'none'),
      'Browser keeps data: ' + (S.available && S.available() ? 'yes' : 'no'),
      'Language: ' + (I18N && I18N.getLang ? I18N.getLang() : 'en'),
      'Browser: ' + String(nav.userAgent || 'unknown').slice(0, 160),
      'Page: ' + String(location.pathname || ''),
      /* 0019: the licence and records are kept for one site address, so support can see which one this is. */
      'Site: ' + noteSite()].join('\n');
  }
  function noteSite() {
    var m = /^([a-z][a-z0-9+.-]*:)\/\/([^\/?#]*)/i.exec(String(location.href || ''));
    return m ? (m[1] + '//' + m[2]).toLowerCase() : 'unknown';
  }
  /* 0017: a browser that keeps nothing for this page (storage turned off) loses the licence when the page closes. */
  function noStoreNote() {
    return S.available && !S.available() ? '<p class="small licence-nostore">' + esc(pt('paid.tr.noStore', 'This browser is not keeping data for this page (a private window or site storage turned off): the licence and your records go away when the page closes.')) + '</p>' : '';
  }
  /* 0017: Settings, before a licence: the three usual reasons a key does not stick, each with a one-click way out. */
  function licenceTrouble() {
    var b = function (act, label) { return ' <button class="btn btn-sm" data-act="' + act + '">' + esc(label) + '</button>'; };
    return '<details class="licence-trouble" id="licence-trouble"' + (lastKeyTry ? ' open' : '') + '><summary class="small">' + esc(pt('paid.tr.title', 'Key not working? One-click fixes')) + '</summary>' +
      '<p class="small muted">' + esc(pt('paid.tr.paste', 'Copied the key from your email? Paste and activate in one step. The whole line from the email works too: the key is picked out of it.')) + b('licence-paste', pt('paid.tr.pasteBtn', 'Paste and activate')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.typo', 'Typed it by hand? Keys start with {prefix}- and never use the letters I and O or the digits 0 and 1.', { prefix: L.PREFIX })) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.expiry', 'Worked before and refused now? Keys do not expire and are not tied to a date. Paste the same key again exactly as it is in the email.')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.private', 'Licence gone after closing the window? A private (incognito) window forgets the key and your records when it closes. Open the app in a normal window and activate there.')) + b('licence-copy-link', pt('paid.tr.linkBtn', 'Copy the app link')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.browser', 'Another browser or computer? Each browser keeps its own records and its own licence. Activate the same key there and move your records with the JSON backup.')) + b('export-json', pt('paid.tr.backupBtn', 'Back up (JSON)')) + '</p>' +
      '<p class="small muted">' + esc(pt('paid.tr.stuck', 'Still stuck? Copy a short note about this browser (no records, only the last four characters of a key) and send it to {email}.', { email: 'haha4749@gmail.com' })) + b('licence-support-note', pt('paid.tr.noteBtn', 'Copy a support note')) + '</p>' +
      '</details>';
  }
  function licenceBlock() {
    var key = state.settings.licenseKey;
    var on = L.isValid(key);
    var label = L.CONFIG.PRO_LABEL;
    return '<div class="field" id="licence-block"><span>' + esc(pt('paid.plan', 'Plan')) + esc(pt('paid.colon', ': ')) + '<b>' + esc(limits().label) + '</b></span>' +
      (on
        ? '<p class="small muted">' + esc(pt('paid.on', 'Licensed on this device (key {key}).', { key: L.mask(key) })) + '</p><button class="btn btn-sm" data-act="remove-licence">' + esc(pt('paid.remove', 'Remove licence')) + '</button>' +
          '<p class="small muted licence-help">' + esc(pt('paid.device', 'The key is checked on this device only and is never sent anywhere. New computer or browser: paste the same key there and move your records with the JSON backup.')) + '</p>'
        : '<p class="small muted">' + esc(pt('paid.free', 'Free keeps {limits}. Bought {label}? Paste the licence key from your purchase.', { limits: limitsText(PLAN_LIMITS.free), label: label })) + '</p>' +
          '<div class="row tight"><input type="text" id="licence-key" placeholder="' + L.PREFIX + '-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="' + esc(pt('paid.enterKey', 'Enter licence key')) + '" style="max-width:240px">' +
          '<button class="btn btn-sm" data-act="activate-licence">' + esc(pt('paid.activate', 'Activate')) + '</button></div>' +
          (L.showBuyButton() ? '<p><a class="btn btn-sm btn-primary" href="' + esc(L.CONFIG.CHECKOUT_URL) + '" target="_blank" rel="noopener">' + esc(pt('paid.buy', 'Get {label}', { label: label })) + '</a></p>' : '') +
          licenceHelp() + licenceTrouble()) +
      noStoreNote() + '</div>';
  }


  function renderSettings() {
    var l = limits();
    var counts = {
      products: state.products.length, lots: state.lots.length, specs: state.specs.length,
      dispositions: state.dispositions.length, log: state.log.length
    };
    return '<div class="page-head"><div><h1>Settings</h1><div class="sub">Workspace name, default approver, and the backup you control.</div></div></div>' +
      '<div class="grid-2"><div class="card"><div class="card-head"><h2>Workspace</h2></div><div class="card-body">' +
      '<label class="field"><span>Company name (printed on COA and notices)</span><input type="text" id="set-company" value="' + esc(state.settings.company || '') + '"></label>' +
      '<label class="field"><span>Default approver</span><input type="text" id="set-approver" value="' + esc(state.settings.approver || '') + '"></label>' +
      (paidLaunch() ? licenceBlock() : '<label class="field"><span>Plan (preview only — this build does not check a licence)</span><select id="set-plan">' +
      ['sample', 'free', 'lite', 'solo', 'plant', 'lab'].map(function (k) {
        return '<option value="' + k + '"' + (state.settings.plan === k ? ' selected' : '') + '>' + esc(PLAN_LIMITS[k].label) + '</option>';
      }).join('') + '</select><span class="field-hint">Sample and paid plans are unlimited here; Free stops at 2 products and 5 lots. No payment is taken in this build.</span></label>') +
      '<button class="btn btn-primary" data-act="save-settings">Save</button>' +
      '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Local data</h2></div><div class="card-body">' +
      '<dl class="kv"><dt>Storage</dt><dd>IndexedDB database <span class="mono">coadesk</span>, in this browser</dd>' +
      '<dt>Products</dt><dd>' + counts.products + '</dd><dt>Specification versions</dt><dd>' + counts.specs + '</dd>' +
      '<dt>Lots</dt><dd>' + counts.lots + '</dd><dt>Signed decisions</dt><dd>' + counts.dispositions + '</dd>' +
      '<dt>Log entries</dt><dd>' + counts.log + '</dd></dl>' +
      '<hr class="divider">' +
      '<div class="row"><button class="btn" data-act="export-json">Back up (JSON)</button>' +
      '<label class="btn" style="cursor:pointer">Restore from backup<input type="file" id="import-file" accept="application/json,.json" class="hidden"></label>' +
      '<button class="btn btn-danger" data-act="clear-workspace">Clear this workspace</button></div>' +
      '<p class="field-hint" style="margin-top:10px">A backup contains every product, specification version, lot, result and signature. Keep it outside this browser: clearing site data removes everything.</p>' +
      '</div></div></div>' +
      '<div class="banner demo" style="margin-top:14px"><div><b>What this build does not do.</b> No account, no sync, ' + (paidLaunch() ? 'no licence server (the licence key is checked on this device only)' : 'no licence check') + ', no lab-file import (CSV and paste only), no white-label PDF. ' +
      'Those are listed on the <a href="index.html#not-built">product page</a> as not built rather than implied.</div></div>';
  }

  /* --------------------------------------------------------------- documents */

  function renderDoc(lotId, kind, q) {
    var lot = lotById(lotId);
    var host = $('#doc-root');
    if (!lot) { host.innerHTML = '<div class="docwrap"><div class="banner err">Lot not found.</div></div>'; return; }
    var spec = (q.spec && specById(q.spec)) || defaultSpec(lot);
    if (!spec) { host.innerHTML = '<div class="docwrap"><div class="banner warn">No specification to judge against.</div></div>'; return; }
    var j = judge(lot, spec);
    var product = productById(lot.productId);
    var cust = spec.customerId ? customerById(spec.customerId) : null;
    var rec = dispositionsFor(lot.id, spec.id)[0] || null;
    var opts = {
      productName: product ? product.name : '',
      productCode: product ? product.code : '',
      customerName: cust ? cust.name : '',
      approver: rec ? rec.approver : (state.settings.approver || ''),
      date: rec ? rec.date : today(),
      history: dispositionsFor(lot.id)
    };
    var doc = kind === 'coa' ? Docs.coaDoc(j, lot, spec, state.settings, opts)
      : kind === 'rejection' ? Docs.rejectionDoc(j, lot, spec, state.settings, opts)
        : Docs.packDoc(j, lot, spec, state.settings, opts);

    var toolbar = '<div class="doc-toolbar">' +
      '<button class="btn btn-primary" data-act="print">' + esc(trOr('ui.printPdf', 'Print / save as PDF')) + '</button>' +
      '<a class="btn" href="#/lot/' + esc(lot.id) + '?spec=' + esc(spec.id) + '">' + esc(trOr('ui.backToLot', 'Back to the lot')) + '</a>' +
      '<span class="small muted">A4 · ' + esc(doc.title) + ' · ' + esc(doc.specVersionLine) + '</span>' +
      '<p class="print-tip">' + trOr('ui.printTip', 'For a clean PDF: Destination <b>Save as PDF</b>, Paper <b>A4</b>, Margins <b>Default</b>, and untick <b>Headers and footers</b>. ' +
      'Long tables continue on the next page with their header row repeated; the signature block is never split.') + '</p></div>';

    host.innerHTML = '<div class="docwrap">' + toolbar + '<div class="sheet">' + docHtml(doc) + '</div></div>';
    document.title = doc.title + ' — ' + (lot.lotNumber || '');
  }

  function docHtml(doc) {
    var meta = '<div class="meta">' + (doc.meta || []).map(function (m) {
      return '<div><dt>' + esc(m.label) + '</dt><dd>' + esc(m.value || '—') + '</dd></div>';
    }).join('') + '</div>';

    function table(columns, rows, verdictCol) {
      return '<table><thead><tr>' + columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        (rows.length ? rows.map(function (r) {
          return '<tr>' + r.cells.map(function (c, i) {
            var cls = (i === verdictCol) ? ' class="v"' : (/^\d{4}-\d{2}-\d{2}$/.test(String(c)) ? ' class="dt"' : '');
            return '<td' + cls + '>' + esc(c) + '</td>';
          }).join('') + '</tr>';
        }).join('') : '<tr><td colspan="' + columns.length + '">' + esc(trOr('doc.noParameters', 'No parameters')) + '</td></tr>') + '</tbody></table>';
    }

    var sections = (doc.sections || []).map(function (s) {
      return '<h2>' + esc(s.title) + '</h2>' + table(s.columns, s.rows, s.verdictCol);
    }).join('');

    return '' +
      '<div class="doc-head"><div><div class="company">' + esc(doc.company) + '</div>' +
      '<h1>' + esc(doc.title) + '</h1><div class="specline">' + esc(doc.specVersionLine) + '</div></div>' +
      '<div class="ref"><b>' + esc(doc.ref) + '</b><br>' + esc(trOr('doc.issued', 'Issued')) + ' ' + esc(today()) + '</div></div>' +
      '<div class="subline">' + esc(doc.subline) + '</div>' +
      meta +
      ((doc.rows && doc.rows.length && doc.columns && doc.columns.length) ? table(doc.columns, doc.rows, doc.columns.length - 1) : '') +
      sections +
      '<div class="outcome"><div>' + esc(doc.outcome.label) + '</div>' +
      '<div class="big">' + esc(doc.outcome.value) + '</div>' +
      '<div>' + esc(doc.outcome.detail) + '</div>' +
      (doc.outcome.reasons && doc.outcome.reasons.length ? '<ul style="margin:6px 0 0;padding-left:16px;font-size:9pt">' +
        doc.outcome.reasons.slice(0, 8).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>' +
      (doc.actions && doc.actions.length ? '<h2>' + esc(trOr('doc.requestedAction', 'Requested action')) + '</h2><ol style="font-size:9pt;margin:4px 0 10px;padding-left:18px">' +
        doc.actions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ol>' : '') +
      '<div class="sign"><div><div class="line">' + esc(doc.approval.approver || '') + '</div>' +
      esc(trOr('doc.nameSignature', 'Name and signature ({role})', { role: doc.approval.signatureLine })) + '</div>' +
      '<div><div class="line">' + esc(doc.approval.date || '') + '</div>' + esc(trOr('doc.col.date', 'Date')) + '</div></div>' +
      (doc.approval.statement ? '<p style="font-size:8.6pt;margin:8px 0 0">' + esc(doc.approval.statement) + '</p>' : '') +
      '<div class="foot">' + esc(doc.footer) + '</div>';
  }

  /* -------------------------------------------------------------- modal views */

  function newProductModal() {
    openModal('Add product',
      '<label class="field"><span>Product name</span><input type="text" id="np-name" placeholder="e.g. Cumin, ground"></label>' +
      '<div class="field-row"><label class="field"><span>Code</span><input type="text" id="np-code" placeholder="SP-001"></label>' +
      '<label class="field"><span>Category</span><input type="text" id="np-cat" placeholder="Spice"></label></div>' +
      '<label class="field"><span>Note</span><input type="text" id="np-note" placeholder="Optional"></label>',
      '<button class="btn" data-act="close-modal">Cancel</button><span class="spacer"></span>' +
      '<button class="btn btn-primary" data-act="save-product">Add product</button>');
  }

  function newCustomerModal() {
    openModal('Add customer',
      '<label class="field"><span>Customer name</span><input type="text" id="nc-name" placeholder="e.g. Nordfood AB"></label>' +
      '<div class="field-row"><label class="field"><span>Contact</span><input type="text" id="nc-contact"></label>' +
      '<label class="field"><span>Country</span><input type="text" id="nc-country"></label></div>' +
      '<label class="field"><span>Note</span><input type="text" id="nc-note" placeholder="Which contract or annex the limits come from"></label>',
      '<button class="btn" data-act="close-modal">Cancel</button><span class="spacer"></span>' +
      '<button class="btn btn-primary" data-act="save-customer">Add customer</button>');
  }

  function newLotModal(productId) {
    var options = state.products.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === productId ? ' selected' : '') + '>' + esc(p.code + ' · ' + p.name) + '</option>';
    }).join('');
    var custOptions = '<option value="">In-house / stock</option>' + state.customers.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>';
    }).join('');
    openModal('Record a lot',
      (state.products.length ? '' : '<div class="banner warn" style="margin-bottom:12px">Add a product first.</div>') +
      '<label class="field"><span>Product</span><select id="nl-product">' + options + '</select></label>' +
      '<div class="field-row"><label class="field"><span>Lot number</span><input type="text" id="nl-lot" placeholder="26-1217-A"></label>' +
      '<label class="field"><span>Customer</span><select id="nl-customer">' + custOptions + '</select></label></div>' +
      '<div class="field-row"><label class="field"><span>Manufactured</span><input type="date" id="nl-mfg" value="' + today() + '"></label>' +
      '<label class="field"><span>Tested</span><input type="date" id="nl-tested" value="' + today() + '"></label></div>' +
      '<div class="field-row three"><label class="field"><span>Laboratory</span><input type="text" id="nl-lab"></label>' +
      '<label class="field"><span>Supplier</span><input type="text" id="nl-supplier"></label>' +
      '<label class="field"><span>Quantity</span><input type="text" id="nl-qty" placeholder="2,400 kg"></label></div>' +
      '<p class="field-hint">Results are entered on the lot screen, by hand or by pasting a table.</p>',
      '<button class="btn" data-act="close-modal">Cancel</button><span class="spacer"></span>' +
      '<button class="btn btn-primary" data-act="save-lot">Create lot</button>');
  }

  /* 0047: results saved before CoaDesk kept each result as printed (CoaDesk 0042, 22 December 2026) hold only
     the stored number, so they are not read again: "1.2 × 10^5" may have been stored as 1.21. The lot screen and
     the results editor say so until the results are saved again. Not shown in the loaded sample. */
  function editorCell(r) {
    var cell = '';
    r = r || {};
    if (typeof r.reported === 'string' && r.reported.trim()) cell = r.reported.trim();
    else if (r.qualifier === 'nd') cell = 'ND';
    else if (r.qualifier === 'lt') cell = '<' + (r.value != null ? r.value : '');
    else if (r.qualifier === 'gt') cell = '>' + (r.value != null ? r.value : '');
    else if (r.value != null) cell = String(r.value);
    return cell;
  }
  function legacyResults(lot) {
    if (!lot || (state.settings && state.settings.demoLoaded === true)) return [];
    return (lot.results || []).filter(function (r) {
      return !!r && r.value != null && r.value !== '' && !Object.prototype.hasOwnProperty.call(r, 'reported');
    });
  }
  // the parameters those results belong to, named as the specification of the lot names them (another version
  // of the same product, or the stored key, when that one does not list it), at most six then "and N more";
  // returned escaped, ready for the page
  function legacyNames(lot) {
    var old = legacyResults(lot);
    if (!old.length) return '';
    var specs = [];
    var main = typeof defaultSpec === 'function' ? defaultSpec(lot) : null;
    if (main) specs.push(main);
    ((state && state.specs) || []).forEach(function (sp) { if (sp && sp !== main && sp.productId === lot.productId) specs.push(sp); });
    var label = function (key) {
      for (var i = 0; i < specs.length; i++) {
        var p = (specs[i].parameters || []).filter(function (x) { return x && x.key === key; })[0];
        if (p && String(p.label || '').trim()) return String(p.label).trim();
      }
      return String(key == null ? '' : key);
    };
    var html = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var names = [];
    old.forEach(function (r) { var l = label(r.key); if (names.indexOf(l) < 0) names.push(l); });
    var shown = names.slice(0, 6).map(html).join(', ');
    return names.length > 6 ? shown + ' and ' + (names.length - 6) + ' more' : shown;
  }
  function legacyBanner(lot, where) {
    var n = legacyResults(lot).length;
    if (!n) return '';
    var one = n === 1;
    var text = where === 'editor'
      ? (one ? 'One number below was' : n + ' numbers below were') + ' saved before 22 December 2026 and ' + (one ? 'is' : 'are') + ' shown as stored. ' +
        'Replace ' + (one ? 'it' : 'each') + ' with the result as the certificate prints it (for example 1.2 × 10^5) before saving. ' +
        'A number saved unchanged keeps this note; if the certificate prints exactly the stored number, tick the box below the results. ' +
        'Stored as a number only: ' + legacyNames(lot) + '.'
      : '<b>Re-check ' + (one ? 'one result' : n + ' results') + ' against the original certificate.</b> ' +
        (one ? 'It was' : 'They were') + ' saved before CoaDesk kept each result as printed (22 December 2026), so only the stored number is judged: ' +
        'a cell such as "1.2 × 10^5" may have been stored as 1.21 and passed. Open <b>Results</b> and type each value as the certificate prints it, or tick the box there if it prints exactly the stored number, then save; ' +
        'this note then goes away. Saving a number unchanged does not clear it. ' +
        'Stored as a number only: <b>' + legacyNames(lot) + '</b>.';
    return '<div class="banner warn" style="margin-bottom:' + (where === 'editor' ? '10' : '8') + 'px" data-legacy-results="' + n + '"><div>' + text + '</div></div>';
  }
  function legacyConfirm(lot) {
    var n = legacyResults(lot).length;
    if (!n) return '';
    return '<label class="small" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0 10px">' +
      '<input type="checkbox" id="rs-legacy-ok" style="margin-top:3px"><span>I checked ' + (n === 1 ? 'the stored number' : 'every stored number') +
      ' I left unchanged against the original certificate, and it prints exactly that number.' +
      '<br><span class="muted" data-legacy-names="' + n + '">Old results to check (' + n + '): ' + legacyNames(lot) + '</span></span></label>';
  }
  // a result saved before 0042 and saved again unchanged keeps no text as reported, so the note stays on that
  // result only; ticking the box records the unchanged numbers as checked
  function keepLegacy(lot, written, confirmed) {
    var old = legacyResults(lot), kept = 0;
    if (confirmed || !old.length) return 0;
    var sq = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); };
    written.forEach(function (w) {
      var o = old.filter(function (r) { return r.key === w.key; })[0];
      if (o && w.value === o.value && sq(w.reported) === sq(editorCell(o))) { delete w.reported; kept++; }
    });
    return kept;
  }

  function resultsModal(lot) {
    var spec = defaultSpec(lot) || { parameters: [] };
    var lines = ['Parameter,Result,Unit,Method,LOQ,Qualifier,Note'];
    spec.parameters.forEach(function (p) {
      var r = E.findResult(lot, p.key) || {};
      var cell = editorCell(r);
      lines.push([p.label, cell, r.unit || p.unit || '', r.method || '', r.loq != null ? r.loq : '', r.qualifier || '', r.note || '']
        .map(function (v) { return /[",;\t]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v); }).join(','));
    });
    openModal('Results for lot ' + lot.lotNumber,
      '<p class="small muted">One line per parameter of the specification used on this lot. A blank result is stored as <b>not reported</b> and holds the lot. ' +
      'Qualifier <span class="mono">lt</span> writes "&lt; 0.05"; <span class="mono">nd</span> writes "ND". Results for other parameters are kept as they are.</p>' +
      legacyBanner(lot, 'editor') +
      '<label class="field"><span>Results</span><textarea id="rs-csv" style="min-height:260px">' + esc(lines.join('\n')) + '</textarea></label>' +
      legacyConfirm(lot) +
      '<div id="rs-msg"></div>',
      '<button class="btn" data-act="close-modal">Cancel</button><span class="spacer"></span>' +
      '<button class="btn btn-primary" data-act="save-results" data-id="' + esc(lot.id) + '">Save results</button>', true);
  }

  function newSpecModal(productId, fromSpec) {
    var base = fromSpec || latestSpec(productId, 'own', null);
    var params = base ? JSON.parse(JSON.stringify(base.parameters)) : [];
    state.specForm = { productId: productId, params: params };
    var customers = state.customers.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (base && base.customerId === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var nextVersion = 1;
    state.specs.filter(function (s) {
      return s.productId === productId && s.scope === (base ? base.scope : 'own') && (!base || s.customerId === base.customerId);
    }).forEach(function (s) { nextVersion = Math.max(nextVersion, s.version + 1); });

    openModal('New specification version',
      '<div class="field-row three"><label class="field"><span>Scope</span><select id="sp-scope">' +
      '<option value="own"' + (!base || base.scope === 'own' ? ' selected' : '') + '>In-house</option>' +
      '<option value="customer"' + (base && base.scope === 'customer' ? ' selected' : '') + '>Customer</option></select></label>' +
      '<label class="field"><span>Customer (if customer spec)</span><select id="sp-customer"><option value="">—</option>' + customers + '</select></label>' +
      '<label class="field"><span>Version</span><input type="number" id="sp-version" value="' + nextVersion + '" min="1"></label></div>' +
      '<div class="field-row"><label class="field"><span>Effective from</span><input type="date" id="sp-effective" value="' + esc(base ? base.effectiveFrom : today()) + '"></label>' +
      '<label class="field"><span>Note</span><input type="text" id="sp-note" placeholder="Why this version exists"></label></div>' +
      '<div class="table-wrap"><table class="data" id="sp-table"><thead><tr><th>Parameter</th><th>Kind</th><th>Method</th><th>Unit</th><th>Min</th><th>Max</th><th>LOQ</th><th>Supplier max</th><th></th></tr></thead>' +
      '<tbody>' + params.map(specRow).join('') + '</tbody></table></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn btn-sm" data-act="add-param">Add parameter</button>' +
      '<span class="small muted">Limits are kept as written: <span class="mono">10.0</span> compares at one decimal, <span class="mono">10</span> at none. ' +
      '<span class="mono">35</span> allows a result of exactly 35; <span class="mono">&lt;35</span> does not. ' +
      'The supplier column is the limit printed on your own COA — it is what R3 compares the customer limit with.</span></div>' +
      '<div id="sp-msg" style="margin-top:8px"></div>',
      '<button class="btn" data-act="close-modal">Cancel</button><span class="spacer"></span>' +
      '<button class="btn btn-primary" data-act="save-spec" data-product="' + esc(productId) + '">Save version</button>', true);
  }

  function specRow(p, i) {
    var kind = p.kind === 'qualitative' ? (String(p.requirement || 'ND').toUpperCase() === 'PRESENT' ? 'present' : 'nd') : 'quantitative';
    return '<tr data-param="' + i + '">' +
      '<td><input type="text" class="sp-label" value="' + esc(p.label) + '"><input type="hidden" class="sp-key" value="' + esc(p.key) + '"></td>' +
      '<td><select class="sp-kind"><option value="quantitative"' + (kind === 'quantitative' ? ' selected' : '') + '>measured</option>' +
      '<option value="nd"' + (kind === 'nd' ? ' selected' : '') + '>ND / absence</option>' +
      '<option value="present"' + (kind === 'present' ? ' selected' : '') + '>present</option></select></td>' +
      '<td><input type="text" class="sp-method" value="' + esc(p.method || '') + '"></td>' +
      '<td><input type="text" class="sp-unit" value="' + esc(p.unit || '') + '" style="width:74px"></td>' +
      '<td><input type="text" class="sp-min" value="' + esc(p.min == null ? '' : p.min) + '" style="width:70px" placeholder="—"' + (kind === 'quantitative' ? '' : ' disabled') + '></td>' +
      '<td><input type="text" class="sp-max" value="' + esc(p.max == null ? '' : p.max) + '" style="width:78px" placeholder="—"' + (kind === 'quantitative' ? '' : ' disabled') + '></td>' +
      '<td><input type="text" class="sp-loq" value="' + esc(p.loq == null ? '' : p.loq) + '" style="width:64px" placeholder="—"></td>' +
      '<td><input type="text" class="sp-supmax" value="' + esc(p.supplierMax == null ? '' : p.supplierMax) + '" style="width:84px" placeholder="—"></td>' +
      '<td><button class="btn btn-sm btn-danger" data-act="del-param" data-i="' + i + '">×</button></td></tr>';
  }

  /* ---------------------------------------------------------------- actions */

  function readSpecForm() {
    var form = state.specForm || { params: [] };
    var out = [];
    $$('#sp-table tbody tr').forEach(function (tr) {
      var label = $('.sp-label', tr).value.trim();
      if (!label) return;
      var idx = Number(tr.getAttribute('data-param'));
      var base = (form.params && form.params[idx]) || {};
      var key = $('.sp-key', tr).value.trim() || base.key || label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      var kindSel = $('.sp-kind', tr).value;
      var minRaw = $('.sp-min', tr).value.trim();
      var maxRaw = $('.sp-max', tr).value.trim();
      var loqRaw = $('.sp-loq', tr).value.trim();
      var supRaw = $('.sp-supmax', tr).value.trim();
      var p = {
        key: key,
        label: label,
        method: $('.sp-method', tr).value.trim(),
        unit: $('.sp-unit', tr).value.trim(),
        kind: kindSel === 'quantitative' ? 'quantitative' : 'qualitative',
        requirement: kindSel === 'present' ? 'PRESENT' : (kindSel === 'nd' ? 'ND' : null),
        basis: base.basis || '',
        min: kindSel === 'quantitative' && minRaw !== '' ? minRaw : null,
        max: kindSel === 'quantitative' && maxRaw !== '' ? maxRaw : null,
        loq: loqRaw === '' ? null : loqRaw,
        supplierMax: supRaw === '' ? null : supRaw,
        supplierMin: base.supplierMin == null ? null : base.supplierMin,
        methodRequired: base.methodRequired !== false,
        required: base.required !== false,
        frequency: base.frequency || 'every lot'
      };
      out.push(p);
    });
    return out;
  }

  function saveDisposition(lotId, specId) {
    var lot = lotById(lotId), spec = specById(specId);
    var j = judge(lot, spec);
    var approval = {
      disposition: $('#dec-decision').value,
      approver: $('#dec-approver').value.trim(),
      date: $('#dec-date').value,
      reason: $('#dec-reason').value.trim()
    };
    var ok = E.canFinalize(j, approval);
    if (!ok.ok) {
      toast('Cannot sign yet: ' + ok.missing.join(', ') + '.', true);
      return;
    }
    var row = {
      id: S.newId('d'),
      lotId: lotId, specId: specId, specVersion: spec.version,
      computed: j.disposition, recorded: approval.disposition,
      approver: approval.approver, date: approval.date, reason: approval.reason,
      at: new Date().toISOString(),
      counts: j.counts
    };
    save('dispositions', row).then(function () {
      return log('disposition.recorded', 'lot', lot.lotNumber,
        approval.disposition + ' against ' + specLabel(spec) + '; computed ' + j.disposition);
    }).then(function () { toast('Decision recorded: ' + approval.disposition); render(); });
  }

  function bindActions() {
    /* Enter in the licence key field activates it, same as the button (final pre-launch pass). */
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && ev.target && ev.target.id === 'licence-key') { if (ev.preventDefault) ev.preventDefault(); activateLicence(); }
    });
    document.addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act');
      var id = el.getAttribute('data-id');
      var i;

      switch (act) {
        case 'close-modal':
          closeModal(); break;
        case 'close-modal-bg':
          if (ev.target === el) closeModal();
          break;
        case 'load-sample':
          loadSample(); break;
        case 'load-pack':
          loadSample(id); break;
        case 'new-product':
          newProductModal(); break;
        case 'activate-licence':
          activateLicence();
          break;
        case 'licence-paste': /* 0017: read the key from the clipboard and activate; no clipboard access = say how to paste */
          (function () {
            var nav = typeof navigator !== 'undefined' ? navigator : null;
            var noRead = function () { var f = $('#licence-key'); if (f && f.focus) f.focus(); toast(pt('paid.tr.pasteFail', 'This browser did not let the page read the clipboard. Click the key box, press Ctrl+V (Cmd+V on a Mac), then Activate.'), true); };
            if (!nav || !nav.clipboard || !nav.clipboard.readText) { noRead(); return; }
            nav.clipboard.readText().then(function (t) { var f = $('#licence-key'); if (f) f.value = String(t || '').trim(); activateLicence(t); }, noRead);
          })();
          break;
        case 'licence-copy-link':
          copyLicenceText(appLink(), pt('paid.tr.linkCopied', 'App link copied. Paste it into a normal (not private) window.'));
          break;
        case 'licence-support-note':
          copyLicenceText(supportNote(), pt('paid.tr.noteCopied', 'Support note copied. Paste it into your email.'));
          break;
        case 'remove-licence':
          if (!window.confirm(pt('paid.removeConfirm', 'Remove the licence from this device and go back to the Free limits?'))) break;
          delete state.settings.licenseKey;
          state.settings.plan = L.planAfterLicenceChange(state.settings, false);
          S.saveSettings(state.settings).then(function () { toast(pt('paid.removed', 'Licence removed — back on Free')); render(); });
          break;
        case 'go-settings-licence':
          closeModal(); nav('settings');
          break;
        case 'save-product':
          (function () {
            var name = $('#np-name').value.trim();
            if (!name) { toast('A product needs a name.', true); return; }
            if (!L.canAdd(state.products.length, limits().products, null, true).allowed) { if (paidLaunch()) { upgradeModal('product'); } else { toast('This plan allows ' + limits().products + ' products.', true); } return; }
            var p = { id: S.newId('p'), code: $('#np-code').value.trim(), name: name, category: $('#np-cat').value.trim(), note: $('#np-note').value.trim(), createdAt: new Date().toISOString() };
            save('products', p).then(function () { return log('product.created', 'product', name, ''); })
              .then(function () { closeModal(); toast('Product added'); nav('product/' + p.id); });
          })();
          break;
        case 'new-customer':
          newCustomerModal(); break;
        case 'save-customer':
          (function () {
            var name = $('#nc-name').value.trim();
            if (!name) { toast('A customer needs a name.', true); return; }
            var c = { id: S.newId('c'), name: name, contact: $('#nc-contact').value.trim(), country: $('#nc-country').value.trim(), note: $('#nc-note').value.trim() };
            save('customers', c).then(function () { return log('customer.created', 'customer', name, ''); })
              .then(function () { closeModal(); toast('Customer added'); render(); });
          })();
          break;
        case 'new-lot':
          newLotModal(id); break;
        case 'import-lots':
          importLots(); break;
        case 'save-lot':
          (function () {
            var lotNumber = $('#nl-lot').value.trim();
            var productId = $('#nl-product').value;
            if (!lotNumber) { toast('A lot number is required.', true); return; }
            if (!L.canAdd(state.lots.length, limits().lots, null, true).allowed) { if (paidLaunch()) { upgradeModal('lot'); } else { toast('This plan allows ' + limits().lots + ' lots.', true); } return; }
            var l = {
              id: S.newId('l'), lotNumber: lotNumber, productId: productId,
              customerId: $('#nl-customer').value || null,
              manufacturedOn: $('#nl-mfg').value, testedOn: $('#nl-tested').value,
              bestBefore: '', shipDate: '',
              lab: $('#nl-lab').value.trim(), supplier: $('#nl-supplier').value.trim(),
              quantity: $('#nl-qty').value.trim(), note: '', results: []
            };
            save('lots', l).then(function () { return log('lot.created', 'lot', lotNumber, 'Product ' + ((productById(productId) || {}).name || '')); })
              .then(function () { closeModal(); toast('Lot created'); nav('lot/' + l.id); });
          })();
          break;
        case 'edit-results':
          resultsModal(lotById(id)); break;
        case 'save-results':
          (function () {
            var lot = lotById(id);
            var spec = (defaultSpec(lot) || { parameters: [] });
            var parsed = E.parseCsv($('#rs-csv').value);
            if (parsed.errors.length) { $('#rs-msg').innerHTML = '<div class="banner err">' + parsed.errors.map(esc).join('<br>') + '</div>'; return; }
            var mapped = E.mapRows(parsed.rows, spec.parameters);
            var unmatched = mapped.filter(function (m) { return !m.param; });
            if (unmatched.length) { $('#rs-msg').innerHTML = '<div class="banner warn">' + unmatched.map(function (m) { return esc(m.error); }).join('<br>') + '</div>'; return; }
            var written = mapped.map(function (m) {
              return {
                key: m.param.key,
                value: m.row.value,
                reported: m.row.raw || '',
                qualifier: m.row.qualifier || '',
                unit: m.row.unit || m.param.unit || '',
                method: m.row.method || '',
                loq: m.row.loq == null ? null : m.row.loq,
                note: m.row.note || ''
              };
            });
            var legacyBox = $('#rs-legacy-ok');
            var kept = keepLegacy(lot, written, !!(legacyBox && legacyBox.checked));
            var writtenKeys = written.map(function (r) { return r.key; });
            // results for parameters that this specification does not list are kept,
            // so switching to another customer's version does not lose them
            var untouched = (lot.results || []).filter(function (r) { return writtenKeys.indexOf(r.key) < 0; });
            lot.results = written.concat(untouched);
            save('lots', lot).then(function () { return log('lot.results', 'lot', lot.lotNumber, mapped.length + ' results recorded'); })
              .then(function () {
                closeModal();
                toast(kept ? 'Results saved. ' + kept + ' unchanged ' + (kept === 1 ? 'number still needs' : 'numbers still need') + ' a re-check.' : 'Results saved');
                render();
              });
          })();
          break;
        case 'save-disposition':
          saveDisposition(id, el.getAttribute('data-spec')); break;
        case 'new-spec':
          newSpecModal(id, null); break;
        case 'new-spec-version':
          (function () {
            var spec = specById(id);
            newSpecModal(spec.productId, spec);
          })();
          break;
        case 'add-param':
          (function () {
            var tbody = $('#sp-table tbody');
            var idx = tbody.querySelectorAll('tr').length;
            var tr = document.createElement('tr');
            tr.setAttribute('data-param', String(idx));
            tr.innerHTML = specRow({ label: '', key: '', method: '', unit: '', kind: 'quantitative' }, idx);
            tbody.appendChild(tr);
          })();
          break;
        case 'del-param':
          el.closest('tr').remove(); break;
        case 'save-spec':
          (function () {
            var productId = el.getAttribute('data-product');
            var params = readSpecForm();
            if (!params.length) { $('#sp-msg').innerHTML = '<div class="banner err">A specification needs at least one parameter.</div>'; return; }
            var scope = $('#sp-scope').value;
            var customerId = scope === 'customer' ? $('#sp-customer').value : null;
            if (scope === 'customer' && !customerId) { $('#sp-msg').innerHTML = '<div class="banner err">Choose the customer this specification belongs to.</div>'; return; }
            var version = Number($('#sp-version').value) || 1;
            var exists = state.specs.filter(function (s) {
              return s.productId === productId && s.scope === scope && s.customerId === customerId && s.version === version;
            })[0];
            if (exists) { $('#sp-msg').innerHTML = '<div class="banner err">Version ' + version + ' already exists for this scope. Use the next number.</div>'; return; }
            var spec = {
              id: S.newId('s'), productId: productId, scope: scope, customerId: customerId,
              version: version, effectiveFrom: $('#sp-effective').value,
              note: $('#sp-note').value.trim(), parameters: params, createdAt: new Date().toISOString()
            };
            save('specs', spec).then(function () {
              return log('spec.created', 'spec', specLabel(spec), params.length + ' parameters, effective ' + spec.effectiveFrom);
            }).then(function () { closeModal(); toast('Specification version saved'); nav('spec/' + spec.id); });
          })();
          break;
        case 'save-settings':
          (function () {
            state.settings.company = $('#set-company').value.trim();
            state.settings.approver = $('#set-approver').value.trim();
            if ($('#set-plan')) state.settings.plan = $('#set-plan').value;
            S.saveSettings(state.settings).then(function () { toast('Settings saved'); render(); });
          })();
          break;
        case 'export-json':
          (function () {
            S.exportAll().then(function (backup) {
              S.download('coadesk-backup-' + today() + '.json', JSON.stringify(backup, null, 2));
              toast('Backup written (' + backup.counts.lots + ' lots, ' + backup.counts.specs + ' spec versions)');
              samplePrintNote('export');
            });
          })();
          break;
        case 'export-log-csv':
          (function () {
            var head = 'at,actor,action,entity,label,detail';
            var body = state.log.map(function (e) {
              return [e.at, e.actor, e.action, e.entity, e.entityLabel, e.detail].map(function (v) {
                var s = String(v == null ? '' : v);
                return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
              }).join(',');
            }).join('\n');
            S.download('coadesk-audit-log-' + today() + '.csv', head + '\n' + body, 'text/csv');
            toast('Log exported');
            samplePrintNote('export');
          })();
          break;
        case 'hide-first-run':
          state.settings.firstRunHidden = true;
          S.saveSettings(state.settings).then(function () { render(); });
          break;
        case 'start-own': /* from the sample guide: same confirm and same licence handling as Clear this workspace */
        case 'clear-workspace':
          (function () {
            if (act === 'start-own') closeModal();
            if (!window.confirm(clearQuestion(act))) return;
            S.clearAll().then(function () {
              state.products = []; state.specs = []; state.customers = []; state.lots = []; state.dispositions = []; state.log = [];
              state.settings.company = ''; state.settings.approver = '';
              /* an emptied workspace is no longer the sample workspace (keeps the Free limit once the paid launch is on) */
              state.settings.demoLoaded = false; delete state.settings.samplePack;
              if (paidLaunch() && state.settings.plan === 'sample') state.settings.plan = L.planAfterLicenceChange(state.settings, L.isValid(state.settings.licenseKey));
              return S.saveSettings(state.settings);
            }).then(function () { toast(clearedMessage(act)); nav(act === 'start-own' ? 'products' : 'dashboard'); render(); });
          })();
          break;
        case 'print':
          window.print(); samplePrintNote(); break;
        case 'parse-review':
          parseReview(); break;
        case 'save-review':
          saveReview(); break;
        default:
          break;
      }
    });

    document.addEventListener('change', function (ev) {
      if (ev.target && ev.target.id === 'import-file') {
        handleImport(ev.target);
        return;
      }
      if (ev.target && ev.target.classList && ev.target.classList.contains('sp-kind')) {
        var row = ev.target.closest('tr');
        var measured = ev.target.value === 'quantitative';
        $$('.sp-min, .sp-max', row).forEach(function (inp) { inp.disabled = !measured; });
        return;
      }
      var el = ev.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act');
      if (act === 'pick-spec') {
        location.hash = '#/lot/' + el.getAttribute('data-id') + '?spec=' + el.value;
      } else if (act === 'review-product') {
        handleReviewProduct(el.value);
      } else if (el.id === 'import-file') {
        handleImport(ev.target);
      }
    });
  }

  /* -------------------------------------------------------------- review fn */

  function parseReview() {
    var specId = $('#rv-spec').value;
    var spec = specById(specId);
    if (!spec) { toast('Choose a specification first.', true); return; }
    var parsed = E.parseCsv($('#rv-csv').value);
    if (parsed.errors.length) { toast(parsed.errors[0], true); return; }
    var mapping = E.mapRows(parsed.rows, spec.parameters);
    var lot = {
      id: 'preview',
      lotNumber: $('#rv-lot').value.trim() || '(no number)',
      productId: spec.productId,
      customerId: spec.customerId,
      manufacturedOn: $('#rv-mfg').value,
      testedOn: $('#rv-tested').value,
      supplier: $('#rv-supplier').value.trim(),
      lab: '', quantity: '', bestBefore: '', shipDate: '',
      results: mapping.filter(function (m) { return m.param; }).map(function (m) {
        return {
          key: m.param.key, value: m.row.value, reported: m.row.raw || '', qualifier: m.row.qualifier || '',
          unit: m.row.unit || m.param.unit || '', method: m.row.method || '',
          loq: m.row.loq, note: m.row.note || ''
        };
      })
    };
    state.review = { specId: specId, mapping: mapping, lot: lot, csv: $('#rv-csv').value };
    render();
  }

  function saveReview() {
    var rv = state.review;
    if (!rv) return;
    var lot = rv.lot;
    lot.id = S.newId('l');
    lot.note = 'Entered from a supplier certificate in review mode.';
    save('lots', lot).then(function () {
      return log('lot.received', 'lot', lot.lotNumber, 'Results read from a supplier certificate');
    }).then(function () {
      state.review = null;
      toast('Received lot recorded');
      nav('lot/' + lot.id);
    });
  }

  function handleReviewProduct(productId) {
    var spec = latestSpecsFor(productId)[0];
    location.hash = '#/review?product=' + productId + (spec ? '&spec=' + spec.id : '');
  }

  function handleImport(input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(String(reader.result)); }
      catch (e) { toast('That file is not valid JSON.', true); return; }
      var check = E.validateBackup(obj);
      if (!check.ok) { toast(check.problems[0], true); return; }
      var c = obj.counts || {};
      if (!window.confirm('Restore ' + (c.lots || 0) + ' lots and ' + (c.specs || 0) + ' specification versions from this backup? The current workspace is replaced.')) return;
      var deviceKey = keptLicenceKey();
      S.importAll(obj, 'replace').then(function () {
        return restoreLicenceKey(deviceKey);
      }).then(function () {
        return boot();
      }).then(function () {
        toast('Backup restored');
        nav('dashboard');
      });
    };
    reader.readAsText(file);
  }

  /* The licence belongs to this device, not to the data: loading a sample or restoring a backup keeps it. */
  function keptLicenceKey() {
    var k = state.settings && state.settings.licenseKey;
    return (L && L.isValid(k)) ? k : '';
  }
  function restoreLicenceKey(key) {
    if (!key) return Promise.resolve();
    return S.getSettings().then(function (s) {
      if (L.isValid(s.licenseKey)) return null;
      s.licenseKey = key;
      s.plan = L.planAfterLicenceChange(s, true);
      return S.saveSettings(s);
    });
  }

  function loadSample(packId) {
    var w = (packId && CD.SamplePacks && CD.SamplePacks.has(packId)) ? CD.SamplePacks.build(packId) : Sample.build();
    var deviceKey = keptLicenceKey();
    if (deviceKey) w.settings.licenseKey = deviceKey;
    return S.clearAll().then(function () {
      return Promise.all([
        S.putMany('products', w.products), S.putMany('specs', w.specs), S.putMany('customers', w.customers),
        S.putMany('lots', w.lots), S.putMany('dispositions', w.dispositions), S.putMany('log', w.log),
        S.saveSettings(w.settings)
      ]);
    }).then(function () { return boot(); }).then(function () {
      toast(packId && CD.SamplePacks && CD.SamplePacks.has(packId) ? 'Sample pack loaded: ' + CD.SamplePacks.list().filter(function (p) { return p.id === packId; })[0].label : 'Sample workspace loaded');
      nav('dashboard');
    });
  }

  /* ------------------------------------------------------------------ start */

  bindActions();
  window.addEventListener('hashchange', render);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
