/* CoaDesk paid-launch preparation (local-first licence + limit gate).
   PAID_LAUNCH_ENABLED = false keeps today's behaviour exactly: free public build, plan selector is a preview,
   no checkout link, no "on sale" wording. Flip to true (and fill CHECKOUT_URL) only when the paid launch is approved.
   Offline keys: CDPRO-XXXX-XXXX-CCCC, checked on this device only (same scheme as AllergenLedger Pro). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CoaLicense = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var CONFIG = {
    PAID_LAUNCH_ENABLED: true,
    CHECKOUT_URL: 'https://gigglewave54.gumroad.com/l/coadesk-solo',            // Gumroad product URL, filled at launch. Empty = no buy button anywhere.
    PRO_PLAN: 'solo',
    FREE_PLAN: 'free',
    PRO_LABEL: 'Solo',
    PRO_PRICE: '$49/month or $399/year'
  };
  var ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var PREFIX = 'CDPRO';
  var SALT = 'coadesk-solo-v1';

  function normalize(k) { return String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function checksum(body) {
    var h = 5381, i;
    for (i = 0; i < body.length; i++) h = ((h * 33) ^ body.charCodeAt(i)) >>> 0;
    for (i = 0; i < SALT.length; i++) h = ((h * 33) ^ SALT.charCodeAt(i)) >>> 0;
    var out = '';
    for (i = 0; i < 4; i++) {
      out += ALPHABET.charAt(h % 32);
      h = (Math.floor(h / 32) + (h % 32) * 7) >>> 0;
    }
    return out;
  }
  function isValid(key) {
    var k = normalize(key);
    if (k.length !== PREFIX.length + 12 || k.indexOf(PREFIX) !== 0) return false;
    var body = k.slice(PREFIX.length);
    for (var i = 0; i < 8; i++) if (ALPHABET.indexOf(body.charAt(i)) === -1) return false;
    return checksum(body.slice(0, 8)) === body.slice(8);
  }
  function format(key) {
    var k = normalize(key);
    return PREFIX + '-' + k.slice(PREFIX.length, PREFIX.length + 4) + '-' + k.slice(PREFIX.length + 4, PREFIX.length + 8) + '-' + k.slice(PREFIX.length + 8);
  }
  function mask(key) { return PREFIX + '-••••-••••-' + normalize(key).slice(-4); }
  /* For internal key generation and tests only — the shipped page never calls this. */
  function make(body8) {
    var b = normalize(body8).slice(0, 8);
    return format(PREFIX + b + checksum(b));
  }
  function enabled(cfg) { return !!(cfg || CONFIG).PAID_LAUNCH_ENABLED; }
  /* A workspace is the sample only when sample data was actually loaded: sample-data.js and sample-packs.js
     save plan 'sample' together with demoLoaded: true. A first visit's default settings (store.js) also say
     plan 'sample' but carry demoLoaded: false, so they are not the sample workspace. */
  function isSampleWorkspace(settings) {
    settings = settings || {};
    return settings.plan === 'sample' && settings.demoLoaded === true;
  }
  /* Plan the app should use. Flag off: whatever the settings say (today's preview selector, unchanged).
     Flag on: a valid key on this device always gives Pro (checked first); otherwise the loaded sample
     workspace keeps its own plan; everything else, including a first visit, is Free. */
  function effectivePlan(settings, cfg) {
    cfg = cfg || CONFIG; settings = settings || {};
    if (!cfg.PAID_LAUNCH_ENABLED) return settings.plan || cfg.FREE_PLAN;
    if (isValid(settings.licenseKey)) return cfg.PRO_PLAN;
    if (isSampleWorkspace(settings)) return 'sample';
    return cfg.FREE_PLAN;
  }
  /* Plan to store next to a licence change (activate: Pro, remove: Free). The loaded sample keeps 'sample'. */
  function planAfterLicenceChange(settings, licensed, cfg) {
    cfg = cfg || CONFIG;
    if (isSampleWorkspace(settings)) return 'sample';
    return licensed ? cfg.PRO_PLAN : cfg.FREE_PLAN;
  }
  /* Limit check for adding one more record. Returns { allowed, limit, gated }.
     enforceWhenOff: whether the build already enforced limits before this patch (keeps old behaviour when the flag is off). */
  function canAdd(count, limit, cfg, enforceWhenOff) {
    cfg = cfg || CONFIG;
    var on = cfg.PAID_LAUNCH_ENABLED || !!enforceWhenOff;
    if (!on || limit === Infinity || limit == null) return { allowed: true, limit: limit, gated: false };
    var ok = count < limit;
    return { allowed: ok, limit: limit, gated: !ok && !!cfg.PAID_LAUNCH_ENABLED };
  }
  /* Paid launch: one https link and nothing else (a pasted space or quote used to pass and break the button). */
  function showBuyButton(cfg) { cfg = cfg || CONFIG; return !!cfg.PAID_LAUNCH_ENABLED && /^https:\/\/[^\s"'<>]+$/.test(String(cfg.CHECKOUT_URL || '')); }
  /* Why a key was refused, so the message can say what to do. null = valid; 'empty'; 'other-product' (a key from
     another of our products, e.g. AllergenLedger, pasted here); 'typo' (wrong length, letter or checksum). */
  function keyProblem(key) {
    var k = normalize(key);
    if (!k) return 'empty';
    if (isValid(k)) return null;
    if (k.length === PREFIX.length + 12 && /^[A-Z]{2}PRO/.test(k) && k.indexOf(PREFIX) !== 0) return 'other-product';
    return 'typo';
  }
  /* Launch check: what would stop the paid launch from charging once the flag is flipped. Read by the tests and
     the verify script; the page never shows it. Flag on needs one https checkout link; a link filled while the
     flag is off is only a reminder (nothing shows until the flag is on). */
  function launchCheck(cfg) {
    cfg = cfg || CONFIG;
    var url = String(cfg.CHECKOUT_URL || ''), problems = [];
    if (cfg.PAID_LAUNCH_ENABLED) {
      if (!url) problems.push('CHECKOUT_URL is empty: the Free limits apply but there is no buy button');
      else if (!/^https:\/\/[^\s"'<>]+$/.test(url)) problems.push('CHECKOUT_URL must be one https:// link with no spaces or quotes');
    } else if (url) problems.push('CHECKOUT_URL is filled but PAID_LAUNCH_ENABLED is false: nothing is on sale yet');
    return { on: !!cfg.PAID_LAUNCH_ENABLED, onSale: showBuyButton(cfg), ready: !!cfg.PAID_LAUNCH_ENABLED && !problems.length, problems: problems };
  }
  /* Kinds of record at or over a plan limit (kept from before the launch, or after a licence was removed).
     Nothing is deleted: the app only explains why adding is blocked. [{ what, count, limit, over }] */
  function limitStatus(counts, limits) {
    counts = counts || {}; limits = limits || {};
    return Object.keys(limits).filter(function (k) { return limits[k] != null && limits[k] !== Infinity && (Number(counts[k]) || 0) >= limits[k]; })
      .map(function (k) { var n = Number(counts[k]) || 0; return { what: k, count: n, limit: limits[k], over: n > limits[k] }; });
  }
  /* 0017: pick the key out of whatever was pasted: the whole line of the email ("Your licence key: CDPRO-..."),
     quotes, full-width letters from some mail apps, odd dashes or invisible spaces. Returns the key written the
     usual way, or null when no valid key of THIS product is in the text (a typo, another product's key). */
  /* 0024: the pasted text the way findKey and keyDetail read it: full-width letters made plain, invisible spaces
     dropped, capital letters. */
  function clean(text) {
    var s = String(text == null ? '' : text);
    if (s.normalize) s = s.normalize('NFKC');
    return s.replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '').toUpperCase();
  }
  function findKey(text) {
    var s = clean(text);
    var at = s.indexOf(PREFIX);
    while (at !== -1) {
      var body = '', i = at + PREFIX.length;
      while (i < s.length && body.length < 12) {
        var c = s.charAt(i);
        if (ALPHABET.indexOf(c) !== -1) body += c;
        else if (/[A-Z0-9]/.test(c)) break; /* a letter or digit keys never use (I, O, 0, 1): not this key */
        else if (!/[\s\-\u2010-\u2015\u2212\u00ad\u200b-\u200d\u2060\ufeff._:]/.test(c)) break;
        i++;
      }
      if (body.length === 12 && isValid(PREFIX + body)) return format(PREFIX + body);
      at = s.indexOf(PREFIX, at + 1);
    }
    /* 0024: only the three groups of four, without the prefix: still this product's key when its check letters
       match. Nothing else may be around it, so a stray word never turns into a licence. */
    var bare = normalize(s);
    if (bare.length === 12 && isValid(PREFIX + bare)) return format(PREFIX + bare);
    return null;
  }
  /* 0024: why a pasted text gave no key, finer than keyProblem (kept as it was for the launch tools), so Settings
     can say what to do in the reader's language. Returns { problem, have }: problem is null (a key of this product
     is in the text, findKey takes it), 'empty', 'other-product' (another of our products' keys, also inside a whole
     email line), 'gumroad' (a code made by Gumroad, such as an order code or its own licence key, not ours),
     'letters' (I, O, 0 or 1, which keys never use: typed by hand), 'short' (have = letters and digits after the
     prefix), 'long' (one to four letters or digits too many), 'no-key' (no prefix and not a key's shape) or
     'checksum' (the shape of a key, but a letter or digit is wrong). Keys never expire, so there is no 'expired':
     a key that worked once works again when pasted exactly. Never returns the key or any part of it. */
  var SEP = /[\s\-\u2010-\u2015\u2212._:]/;
  var GUMROAD_CODE = /(?:^|[^0-9A-Z])[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}(?![0-9A-Z])/;
  function charsAfter(s, i, max) {
    var out = '';
    while (i < s.length && out.length < max) {
      var c = s.charAt(i);
      if (/[A-Z0-9]/.test(c)) out += c;
      else if (!SEP.test(c)) break;
      i++;
    }
    return out;
  }
  function keyDetail(text) {
    var s = clean(text), k = normalize(s), m, re = /(?:^|[^A-Z0-9])([A-Z]{2}PRO)/g;
    if (!k) return { problem: 'empty' };
    if (findKey(s)) return { problem: null };
    if (GUMROAD_CODE.test(s)) return { problem: 'gumroad' };
    while ((m = re.exec(s))) {
      var body = charsAfter(s, m.index + m[0].length, 12);
      if (m[1] !== PREFIX && body.length === 12 && !/[IO01]/.test(body)) return { problem: 'other-product' };
    }
    var at = s.indexOf(PREFIX);
    if (at === -1) {
      if (k.length !== 12) return { problem: 'no-key' };
      return { problem: /[IO01]/.test(k) ? 'letters' : 'checksum' };
    }
    var got = charsAfter(s, at + PREFIX.length, 12);
    if (/[IO01]/.test(got)) return { problem: 'letters' };
    if (got.length < 12) return { problem: 'short', have: got.length };
    var extra = k.indexOf(PREFIX) === 0 ? k.length - PREFIX.length - 12 : 0;
    if (extra >= 1 && extra <= 4) return { problem: 'long' };
    return { problem: 'checksum' };
  }
  /* 0017: the key carried by a licence link (app.html#/activate?key=...). The part after # never reaches a server. */
  function keyFromHash(hash) {
    var m = /^#\/activate(?:\?|\/)(?:key=)?([^&#]*)/.exec(String(hash || ''));
    if (!m) return null;
    var raw = m[1];
    try { raw = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) { /* keep as typed */ }
    return findKey(raw);
  }
  return { findKey: findKey, keyDetail: keyDetail, keyFromHash: keyFromHash, keyProblem: keyProblem, launchCheck: launchCheck, limitStatus: limitStatus, CONFIG: CONFIG, PREFIX: PREFIX, normalize: normalize, isValid: isValid, format: format, mask: mask, make: make,
    enabled: enabled, isSampleWorkspace: isSampleWorkspace, effectivePlan: effectivePlan,
    planAfterLicenceChange: planAfterLicenceChange, canAdd: canAdd, showBuyButton: showBuyButton };
}));
