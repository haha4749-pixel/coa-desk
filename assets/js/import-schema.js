/*
 * CoaDesk — CSV import schema for lots (pure, no DOM).
 *
 * ctx = { products: [{ id, code, name }], customers: [{ id, name }], lots: [{ lotNumber }],
 *         today: 'YYYY-MM-DD', newId: fn(prefix) }
 * Results are not imported here: they are entered per lot against its specification.
 */
(function (root) {
  'use strict';
  var CD = root.CD || (root.CD = {});

  function norm(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' '); }

  function lots(ctx) {
    ctx = ctx || {};
    var byProduct = {}, byCustomer = {}, existing = {};
    (ctx.products || []).forEach(function (p) {
      if (p.code) byProduct[norm(p.code)] = p.id;
      if (p.name && !byProduct[norm(p.name)]) byProduct[norm(p.name)] = p.id;
    });
    (ctx.customers || []).forEach(function (c) { if (c.name) byCustomer[norm(c.name)] = c.id; });
    (ctx.lots || []).forEach(function (l) { if (l.lotNumber) existing[norm(l.lotNumber)] = true; });
    return {
      name: 'lots',
      fields: [
        { key: 'lotNumber', label: 'Lot number', aliases: ['lot', 'lot no', 'lot code', 'batch', 'batch number'], required: true, max: 80 },
        { key: 'product', label: 'Product', aliases: ['product code', 'product name', 'item', 'sku'], required: true, type: 'ref', resolve: function (v) { return byProduct[norm(v)] || null; } },
        { key: 'customer', label: 'Customer', aliases: ['customer name', 'client'], type: 'ref', resolve: function (v) { return byCustomer[norm(v)] || null; } },
        { key: 'manufacturedOn', label: 'Manufactured on', aliases: ['manufactured', 'production date', 'mfg date', 'made on'], required: true, type: 'date', notFuture: true },
        { key: 'testedOn', label: 'Tested on', aliases: ['tested', 'test date', 'analysis date'], type: 'date', notFuture: true },
        { key: 'bestBefore', label: 'Best before', aliases: ['bbe', 'best before date', 'expiry', 'shelf life end'], type: 'date' },
        { key: 'quantity', label: 'Quantity', aliases: ['qty', 'amount'], max: 60 },
        { key: 'lab', label: 'Lab', aliases: ['laboratory'], max: 160 },
        { key: 'supplier', label: 'Supplier', aliases: ['source', 'origin'], max: 160 },
        { key: 'note', label: 'Note', aliases: ['notes', 'comment'], max: 500 }
      ],
      unique: [{ fields: ['lotNumber'], exists: function (c) { return !!existing[norm(c.lotNumber)]; } }],
      check: function (c) {
        var out = [];
        if (c.testedOn && c.manufacturedOn && c.testedOn < c.manufacturedOn) out.push({ field: 'testedOn', code: 'dateOrder', params: { other: c.manufacturedOn } });
        if (c.bestBefore && c.manufacturedOn && c.bestBefore < c.manufacturedOn) out.push({ field: 'bestBefore', code: 'dateOrder', params: { other: c.manufacturedOn } });
        return out;
      },
      example: { lotNumber: '26-1215-A', product: 'SP-001', customer: '', manufacturedOn: '2026-12-15', testedOn: '2026-12-16', bestBefore: '2027-12-15', quantity: '1,000 kg', lab: '', supplier: '', note: '' },
      toRecord: function (c) {
        return {
          id: ctx.newId ? ctx.newId('l') : 'l_' + Math.random().toString(36).slice(2),
          lotNumber: c.lotNumber, productId: c.product, customerId: c.customer || null,
          manufacturedOn: c.manufacturedOn || '', testedOn: c.testedOn || '', bestBefore: c.bestBefore || '', shipDate: '',
          lab: c.lab || '', supplier: c.supplier || '', quantity: c.quantity || '', note: c.note || '', results: []
        };
      }
    };
  }

  CD.ImportSchema = { lots: lots };
})(typeof window !== 'undefined' ? window : globalThis);
