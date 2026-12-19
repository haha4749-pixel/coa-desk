/*
 * CoaDesk — industry sample packs
 *
 * One click loads a fictional workspace that looks like the reviewer's own
 * trade: spices (the original sample), dairy ingredients, flour and bakery
 * inputs, juice and beverage bases. Every company, lot and lab number here is
 * invented. Each pack has at least one lot that releases and one that does not,
 * so the first screen already shows why the decision differs.
 */
(function (root) {
  'use strict';
  var CD = root.CD || (root.CD = {});

  function P(o) {
    if (CD.Sample && CD.Sample.parameter) return CD.Sample.parameter(o);
    return o;
  }
  function R(key, o) {
    o = o || {};
    return {
      key: key,
      value: o.value == null ? null : o.value,
      qualifier: o.qualifier || '',
      unit: o.unit == null ? '' : o.unit,
      method: o.method == null ? '' : o.method,
      loq: o.loq == null ? null : o.loq,
      note: o.note || ''
    };
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  function settingsFor(pack) {
    return {
      key: 'app',
      company: pack.company,
      approver: pack.approver,
      plan: 'sample',
      demoLoaded: true,
      samplePack: pack.id,
      startedAt: '2026-12-17T08:00:00+09:00'
    };
  }
  function logFor(pack) {
    return [{
      id: 'log_pack_' + pack.id, at: '2026-12-17T08:00:00+09:00', actor: 'workspace',
      action: 'workspace.created', entity: 'workspace', entityLabel: 'Sample workspace — ' + pack.label,
      detail: 'Sample pack "' + pack.label + '" loaded (fictional data).'
    }];
  }

  /* ---------------- dairy ingredients ---------------- */
  function dairy() {
    var wpcOwn = [
      P({ key: 'protein', label: 'Protein (dry basis)', unit: '%', method: 'ISO 8968-1', min: '80.0' }),
      P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 5537', max: '5.0' }),
      P({ key: 'fat', label: 'Fat', unit: '%', method: 'ISO 1736', max: '8.0' }),
      P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '30000' }),
      P({ key: 'enterobacteriaceae', label: 'Enterobacteriaceae', unit: 'CFU/g', method: 'ISO 21528-2', max: '10', loq: '10' }),
      P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' })
    ];
    var wpcSports = [
      P({ key: 'protein', label: 'Protein (dry basis)', unit: '%', method: 'ISO 8968-1', min: '80.0' }),
      P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 5537', max: '4.5' }),
      P({ key: 'fat', label: 'Fat', unit: '%', method: 'ISO 1736', max: '7.0' }),
      P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '10000' }),
      P({ key: 'enterobacteriaceae', label: 'Enterobacteriaceae', unit: 'CFU/g', method: 'ISO 21528-2', max: '10', loq: '10' }),
      P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
      P({ key: 'listeria', label: 'Listeria monocytogenes', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 11290-1' })
    ];
    var butterOwn = [
      P({ key: 'fat', label: 'Milk fat', unit: '%', method: 'ISO 17189', min: '82.0' }),
      P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 3727-1', max: '16.0' }),
      P({ key: 'ffa', label: 'Free fatty acids', unit: '% oleic', method: 'ISO 1740', max: '0.3' }),
      P({ key: 'coliform', label: 'Coliforms', unit: 'CFU/g', method: 'ISO 4832', max: '10', loq: '1' }),
      P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-1', max: '100' })
    ];
    return {
      products: [
        { id: 'p_wpc80', code: 'DY-101', name: 'Whey protein concentrate 80', category: 'Dairy', note: 'Spray-dried, 20 kg bags.' },
        { id: 'p_butter', code: 'DY-102', name: 'Unsalted butter, 82%', category: 'Dairy', note: '25 kg blocks, frozen.' }
      ],
      customers: [
        { id: 'c_peakfit', name: 'PeakFit Nutrition Ltd.', contact: 'R. Osei', country: 'UK', note: 'Sports powders. Adds Listeria and a tighter TPC to our specification.' },
        { id: 'c_croissant', name: 'Maison Feuille SAS', contact: 'C. Martin', country: 'France', note: 'Laminated pastry. Buys butter on our own specification.' }
      ],
      specs: [
        { id: 's_wpc_own_2', productId: 'p_wpc80', scope: 'own', customerId: null, version: 2, effectiveFrom: '2026-01-10', note: 'Printed on our COA.', parameters: wpcOwn },
        { id: 's_wpc_pf_1', productId: 'p_wpc80', scope: 'customer', customerId: 'c_peakfit', version: 1, effectiveFrom: '2026-04-01', note: 'Customer annex B: TPC 1×10^4 and Listeria on every lot.', parameters: wpcSports },
        { id: 's_butter_own_1', productId: 'p_butter', scope: 'own', customerId: null, version: 1, effectiveFrom: '2025-11-01', note: 'In-house specification.', parameters: butterOwn }
      ],
      lots: [
        {
          id: 'l_wpc_a', lotNumber: 'W26-1208', productId: 'p_wpc80', customerId: 'c_peakfit',
          manufacturedOn: '2026-12-08', testedOn: '2026-12-10', bestBefore: '2028-06-08', shipDate: '',
          lab: 'Dairy lab North (sample numbers, fictional)', supplier: 'Own plant — Dryer 1', quantity: '9,600 kg',
          note: 'Passes our printed specification; the customer annex is tighter.',
          results: [
            R('protein', { value: 80.6, unit: '%', method: 'ISO 8968-1' }),
            R('moisture', { value: 4.2, unit: '%', method: 'ISO 5537' }),
            R('fat', { value: 6.1, unit: '%', method: 'ISO 1736' }),
            R('tpc', { value: 14000, unit: 'CFU/g', method: 'ISO 4833-1' }),
            R('enterobacteriaceae', { qualifier: 'lt', value: 1, loq: '1', unit: 'CFU/g', method: 'ISO 21528-2' }),
            R('salmonella', { qualifier: 'nd', method: 'ISO 6579' })
          ]
        },
        {
          id: 'l_wpc_b', lotNumber: 'W26-1212', productId: 'p_wpc80', customerId: null,
          manufacturedOn: '2026-12-12', testedOn: '2026-12-14', bestBefore: '2028-06-12', shipDate: '',
          lab: 'Dairy lab North (sample numbers, fictional)', supplier: 'Own plant — Dryer 1', quantity: '9,800 kg', note: '',
          results: [
            R('protein', { value: 81.2, unit: '%', method: 'ISO 8968-1' }),
            R('moisture', { value: 3.9, unit: '%', method: 'ISO 5537' }),
            R('fat', { value: 5.8, unit: '%', method: 'ISO 1736' }),
            R('tpc', { value: 6200, unit: 'CFU/g', method: 'ISO 4833-1' }),
            R('enterobacteriaceae', { qualifier: 'lt', value: 1, loq: '1', unit: 'CFU/g', method: 'ISO 21528-2' }),
            R('salmonella', { qualifier: 'nd', method: 'ISO 6579' })
          ]
        },
        {
          id: 'l_butter_a', lotNumber: 'B26-1211', productId: 'p_butter', customerId: null,
          manufacturedOn: '2026-12-11', testedOn: '2026-12-12', bestBefore: '2027-12-11', shipDate: '',
          lab: 'Own laboratory', supplier: 'Own plant — Churn 2', quantity: '5,000 kg',
          note: 'Yeast and mould not on the certificate yet.',
          results: [
            R('fat', { value: 82.3, unit: '%', method: 'ISO 17189' }),
            R('moisture', { value: 15.4, unit: '%', method: 'ISO 3727-1' }),
            R('ffa', { value: 0.18, unit: '% oleic', method: 'ISO 1740' }),
            R('coliform', { qualifier: 'lt', value: 1, loq: '1', unit: 'CFU/g', method: 'ISO 4832' })
          ]
        }
      ]
    };
  }

  /* ---------------- flour and bakery inputs ---------------- */
  function bakery() {
    var flourOwn = [
      P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ICC 110/1', max: '15.0' }),
      P({ key: 'protein', label: 'Protein (N×5.7, dry basis)', unit: '%', method: 'ICC 105/2', min: '11.5' }),
      P({ key: 'ash', label: 'Ash (dry basis)', unit: '%', method: 'ICC 104/1', max: '0.65' }),
      P({ key: 'falling_number', label: 'Falling number', unit: 's', method: 'ISO 3093', min: '250' }),
      P({ key: 'don', label: 'Deoxynivalenol (DON)', unit: 'µg/kg', method: 'LC-MS/MS', max: '750' })
    ];
    var flourArtisan = [
      P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ICC 110/1', max: '14.5' }),
      P({ key: 'protein', label: 'Protein (N×5.7, dry basis)', unit: '%', method: 'ICC 105/2', min: '12.0' }),
      P({ key: 'ash', label: 'Ash (dry basis)', unit: '%', method: 'ICC 104/1', max: '0.60' }),
      P({ key: 'falling_number', label: 'Falling number', unit: 's', method: 'ISO 3093', min: '280' }),
      P({ key: 'don', label: 'Deoxynivalenol (DON)', unit: 'µg/kg', method: 'LC-MS/MS', max: '500' })
    ];
    var cocoaOwn = [
      P({ key: 'fat', label: 'Cocoa butter', unit: '%', method: 'AOAC 963.15', min: '10.0', max: '12.0' }),
      P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'AOAC 931.04', max: '5.0' }),
      P({ key: 'ph', label: 'pH (10% suspension)', unit: '', method: 'AOAC 970.21', min: '6.8', max: '7.6' }),
      P({ key: 'cadmium', label: 'Cadmium', unit: 'mg/kg', method: 'ICP-MS', max: '0.60' }),
      P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' })
    ];
    return {
      products: [
        { id: 'p_flour', code: 'FL-201', name: 'Wheat flour, type 550', category: 'Flour', note: 'Bulk tanker and 25 kg bags.' },
        { id: 'p_cocoa', code: 'CC-202', name: 'Cocoa powder 10/12, alkalised', category: 'Cocoa', note: '25 kg bags.' }
      ],
      customers: [
        { id: 'c_artisan', name: 'Kornhaus Artisan Bakeries', contact: 'L. Brandt', country: 'Germany', note: 'Sourdough lines. Tighter DON and falling number than our printed flour specification.' },
        { id: 'c_biscuit', name: 'Northbay Biscuits Ltd.', contact: 'A. Reid', country: 'Ireland', note: 'Buys cocoa on our own specification.' }
      ],
      specs: [
        { id: 's_flour_own_5', productId: 'p_flour', scope: 'own', customerId: null, version: 5, effectiveFrom: '2026-08-01', note: 'Harvest 2026 specification.', parameters: flourOwn },
        { id: 's_flour_ar_2', productId: 'p_flour', scope: 'customer', customerId: 'c_artisan', version: 2, effectiveFrom: '2026-09-15', note: 'DON 500 µg/kg agreed after the 2025 harvest.', parameters: flourArtisan },
        { id: 's_cocoa_own_1', productId: 'p_cocoa', scope: 'own', customerId: null, version: 1, effectiveFrom: '2026-02-01', note: 'In-house specification.', parameters: cocoaOwn }
      ],
      lots: [
        {
          id: 'l_flour_a', lotNumber: 'M26-1209-T', productId: 'p_flour', customerId: 'c_artisan',
          manufacturedOn: '2026-12-09', testedOn: '2026-12-09', bestBefore: '2027-06-09', shipDate: '',
          lab: 'Mill laboratory', supplier: 'Own mill — B line', quantity: '28,000 kg',
          note: 'DON within our printed limit but above the artisan annex.',
          results: [
            R('moisture', { value: 14.1, unit: '%', method: 'ICC 110/1' }),
            R('protein', { value: 12.4, unit: '%', method: 'ICC 105/2' }),
            R('ash', { value: 0.57, unit: '%', method: 'ICC 104/1' }),
            R('falling_number', { value: 312, unit: 's', method: 'ISO 3093' }),
            R('don', { value: 620, unit: 'µg/kg', method: 'LC-MS/MS' })
          ]
        },
        {
          id: 'l_flour_b', lotNumber: 'M26-1211-T', productId: 'p_flour', customerId: null,
          manufacturedOn: '2026-12-11', testedOn: '2026-12-11', bestBefore: '2027-06-11', shipDate: '',
          lab: 'Mill laboratory', supplier: 'Own mill — B line', quantity: '27,500 kg', note: '',
          results: [
            R('moisture', { value: 14.3, unit: '%', method: 'ICC 110/1' }),
            R('protein', { value: 12.1, unit: '%', method: 'ICC 105/2' }),
            R('ash', { value: 0.59, unit: '%', method: 'ICC 104/1' }),
            R('falling_number', { value: 298, unit: 's', method: 'ISO 3093' }),
            R('don', { value: 410, unit: 'µg/kg', method: 'LC-MS/MS' })
          ]
        },
        {
          id: 'l_cocoa_a', lotNumber: 'C26-1130', productId: 'p_cocoa', customerId: 'c_biscuit',
          manufacturedOn: '2026-11-30', testedOn: '2026-12-03', bestBefore: '2028-11-30', shipDate: '',
          lab: 'Contract lab West (sample numbers, fictional)', supplier: 'Cacao Imports BV', quantity: '4,000 kg',
          note: 'Salmonella result still with the lab.',
          results: [
            R('fat', { value: 11.2, unit: '%', method: 'AOAC 963.15' }),
            R('moisture', { value: 3.6, unit: '%', method: 'AOAC 931.04' }),
            R('ph', { value: 7.3, method: 'AOAC 970.21' }),
            R('cadmium', { value: 0.31, unit: 'mg/kg', method: 'ICP-MS' })
          ]
        }
      ]
    };
  }

  /* ---------------- juice and beverage bases ---------------- */
  function beverage() {
    var ojOwn = [
      P({ key: 'brix', label: 'Soluble solids', unit: '°Bx', method: 'AOAC 932.12', min: '65.0', max: '66.0' }),
      P({ key: 'acidity', label: 'Acidity (as citric)', unit: '% w/w', method: 'AOAC 942.15', min: '3.0', max: '4.2' }),
      P({ key: 'ratio_pulp', label: 'Sinking pulp', unit: '% v/v', method: 'IFU 60', max: '6' }),
      P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-1', max: '100' }),
      P({ key: 'acb', label: 'Alicyclobacillus', kind: 'qualitative', requirement: 'ND', basis: '10 g', method: 'IFU 12' })
    ];
    var ojBottler = [
      P({ key: 'brix', label: 'Soluble solids', unit: '°Bx', method: 'AOAC 932.12', min: '65.0', max: '66.0' }),
      P({ key: 'acidity', label: 'Acidity (as citric)', unit: '% w/w', method: 'AOAC 942.15', min: '3.2', max: '4.0' }),
      P({ key: 'ratio_pulp', label: 'Sinking pulp', unit: '% v/v', method: 'IFU 60', max: '5' }),
      P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-1', max: '50' }),
      P({ key: 'acb', label: 'Alicyclobacillus', kind: 'qualitative', requirement: 'ND', basis: '10 g', method: 'IFU 12' }),
      P({ key: 'patulin', label: 'Patulin', unit: 'µg/kg', method: 'HPLC-UV', max: '25' })
    ];
    var syrupOwn = [
      P({ key: 'brix', label: 'Soluble solids', unit: '°Bx', method: 'AOAC 932.12', min: '71.0', max: '72.5' }),
      P({ key: 'colour', label: 'Colour', unit: 'ICUMSA', method: 'ICUMSA GS2/3-10', max: '45' }),
      P({ key: 'ph', label: 'pH', unit: '', method: 'AOAC 981.12', min: '4.5', max: '6.5' }),
      P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/10 g', method: 'ISO 21527-1', max: '10' })
    ];
    return {
      products: [
        { id: 'p_foc', code: 'BV-301', name: 'Orange juice concentrate 65 °Bx', category: 'Beverage base', note: 'Frozen, 250 kg drums.' },
        { id: 'p_syrup', code: 'BV-302', name: 'Liquid sucrose syrup', category: 'Beverage base', note: 'Bulk tanker.' }
      ],
      customers: [
        { id: 'c_bottler', name: 'Clearwater Bottling Co.', contact: 'D. Alves', country: 'Portugal', note: 'Adds patulin and tighter yeast/mould limits to our concentrate specification.' },
        { id: 'c_soda', name: 'Fizzworks Craft Sodas', contact: 'K. Lund', country: 'Denmark', note: 'Buys syrup on our own specification.' }
      ],
      specs: [
        { id: 's_foc_own_3', productId: 'p_foc', scope: 'own', customerId: null, version: 3, effectiveFrom: '2026-03-01', note: 'Printed on our COA.', parameters: ojOwn },
        { id: 's_foc_cw_1', productId: 'p_foc', scope: 'customer', customerId: 'c_bottler', version: 1, effectiveFrom: '2026-06-01', note: 'Customer spec sheet QS-114.', parameters: ojBottler },
        { id: 's_syrup_own_2', productId: 'p_syrup', scope: 'own', customerId: null, version: 2, effectiveFrom: '2026-05-01', note: 'In-house specification.', parameters: syrupOwn }
      ],
      lots: [
        {
          id: 'l_foc_a', lotNumber: 'OJ26-1207', productId: 'p_foc', customerId: 'c_bottler',
          manufacturedOn: '2026-12-07', testedOn: '2026-12-09', bestBefore: '2028-12-07', shipDate: '',
          lab: 'Juice lab South (sample numbers, fictional)', supplier: 'Citrus Valley Coop', quantity: '20 drums',
          note: 'Yeast and mould 80 CFU/g: inside our limit, above the bottler limit.',
          results: [
            R('brix', { value: 65.4, unit: '°Bx', method: 'AOAC 932.12' }),
            R('acidity', { value: 3.6, unit: '% w/w', method: 'AOAC 942.15' }),
            R('ratio_pulp', { value: 4, unit: '% v/v', method: 'IFU 60' }),
            R('yeast_mould', { value: 80, unit: 'CFU/g', method: 'ISO 21527-1' }),
            R('acb', { qualifier: 'nd', method: 'IFU 12' }),
            R('patulin', { qualifier: 'lt', value: 5, loq: '5', unit: 'µg/kg', method: 'HPLC-UV' })
          ]
        },
        {
          id: 'l_foc_b', lotNumber: 'OJ26-1210', productId: 'p_foc', customerId: null,
          manufacturedOn: '2026-12-10', testedOn: '2026-12-12', bestBefore: '2028-12-10', shipDate: '',
          lab: 'Juice lab South (sample numbers, fictional)', supplier: 'Citrus Valley Coop', quantity: '20 drums', note: '',
          results: [
            R('brix', { value: 65.6, unit: '°Bx', method: 'AOAC 932.12' }),
            R('acidity', { value: 3.7, unit: '% w/w', method: 'AOAC 942.15' }),
            R('ratio_pulp', { value: 5, unit: '% v/v', method: 'IFU 60' }),
            R('yeast_mould', { value: 30, unit: 'CFU/g', method: 'ISO 21527-1' }),
            R('acb', { qualifier: 'nd', method: 'IFU 12' })
          ]
        },
        {
          id: 'l_syrup_a', lotNumber: 'SY26-1213', productId: 'p_syrup', customerId: 'c_soda',
          manufacturedOn: '2026-12-13', testedOn: '2026-12-13', bestBefore: '2027-06-13', shipDate: '',
          lab: 'Own laboratory', supplier: 'Own plant — Dissolver 1', quantity: '24,000 kg',
          note: 'pH reading has no method on the certificate.',
          results: [
            R('brix', { value: 71.8, unit: '°Bx', method: 'AOAC 932.12' }),
            R('colour', { value: 38, unit: 'ICUMSA', method: 'ICUMSA GS2/3-10' }),
            R('ph', { value: 5.6 }),
            R('yeast_mould', { qualifier: 'lt', value: 1, loq: '1', unit: 'CFU/10 g', method: 'ISO 21527-1' })
          ]
        }
      ]
    };
  }

  var PACKS = [
    { id: 'spices', label: 'Spices, herbs and dry goods', short: 'Spices', company: 'Anatolia Spice Trading Ltd.', approver: 'J. Park',
      blurb: 'Cumin, garlic, oregano, honey, chili sauce, milk powder: 7 lots, 3 customers, a spec that changed twice.' },
    { id: 'dairy', label: 'Dairy ingredients', short: 'Dairy', company: 'Riverside Dairy Ingredients Ltd.', approver: 'H. Novak', build: dairy,
      blurb: 'Whey protein and butter: a lot that passes our printed COA and fails the sports-nutrition customer.' },
    { id: 'bakery', label: 'Flour and bakery inputs', short: 'Bakery', company: 'Lindenmühle Flour Mills GmbH', approver: 'S. Becker', build: bakery,
      blurb: 'Wheat flour and cocoa: DON against two different limits, a lot waiting on Salmonella.' },
    { id: 'beverage', label: 'Juice and beverage bases', short: 'Beverage', company: 'Citrus Valley Processing S.A.', approver: 'M. Costa', build: beverage,
      blurb: 'Orange concentrate and sugar syrup: a bottler annex with patulin, a pH with no method.' }
  ];

  function find(id) {
    for (var i = 0; i < PACKS.length; i++) if (PACKS[i].id === id) return PACKS[i];
    return null;
  }

  CD.SamplePacks = {
    list: function () {
      return PACKS.map(function (p) { return { id: p.id, label: p.label, short: p.short, blurb: p.blurb }; });
    },
    has: function (id) { return !!find(id); },
    build: function (id) {
      var pack = find(id) || PACKS[0];
      if (pack.id === 'spices') {
        var w = CD.Sample.build();
        w.settings.samplePack = 'spices';
        return w;
      }
      var d = pack.build();
      return {
        products: clone(d.products),
        specs: clone(d.specs),
        customers: clone(d.customers),
        lots: clone(d.lots),
        dispositions: [],
        log: logFor(pack),
        settings: settingsFor(pack)
      };
    }
  };

  root.CD = CD;
})(typeof window !== 'undefined' ? window : this);
