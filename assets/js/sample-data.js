/*
 * CoaDesk — demo workspace
 *
 * Fictional companies, fictional lots, realistic specification structure.
 * Loaded only when the user presses "Load sample workspace". Nothing here
 * comes from any real supplier, customer or employer.
 */
(function (root) {
  'use strict';
  var CD = root.CD || (root.CD = {});

  function P(o) {
    var p = {
      key: o.key,
      label: o.label,
      unit: o.unit == null ? '' : o.unit,
      method: o.method || '',
      min: o.min == null ? null : o.min,
      max: o.max == null ? null : o.max,
      supplierMin: o.supplierMin == null ? null : o.supplierMin,
      supplierMax: o.supplierMax == null ? null : o.supplierMax,
      kind: o.kind || 'quantitative',
      requirement: o.requirement || null,
      basis: o.basis || '',
      loq: o.loq == null ? null : o.loq,
      methodRequired: o.methodRequired !== false,
      required: o.required !== false,
      frequency: o.frequency || 'every lot'
    };
    return p;
  }

  var customers = [
    { id: 'c_nordfood', name: 'Nordfood AB', contact: 'Ingrid Halvorsen', country: 'Sweden', note: 'Retail packer. Specification is contract annex 4; limits are tighter than our printed COA limits.' },
    { id: 'c_klein', name: 'Bäckerei Klein GmbH', contact: 'Tobias Klein', country: 'Germany', note: 'Bakery supplier. Buys the same cumin as Nordfood on a wider specification.' },
    { id: 'c_hanafoods', name: 'Hana Foods Co., Ltd.', contact: 'S. Y. Moon', country: 'Korea', note: 'Garlic powder for seasoning blends. Requires SO2 and coliform on every lot.' }
  ];

  var products = [
    { id: 'p_cumin', code: 'SP-001', name: 'Cumin, ground', category: 'Spice', note: 'Steam-treated, 25 kg kraft bags.' },
    { id: 'p_garlic', code: 'SP-002', name: 'Dried garlic powder', category: 'Spice', note: 'Air-dried, 20 kg cartons.' },
    { id: 'p_oregano', code: 'HR-003', name: 'Oregano, dried leaf', category: 'Herb', note: 'Screened, 15 kg bales.' },
    { id: 'p_honey', code: 'HN-004', name: 'Clover honey', category: 'Honey', note: 'Bulk drums, 290 kg.' },
    { id: 'p_chili', code: 'SC-005', name: 'Chili sauce', category: 'Sauce', note: 'Aseptic bag in drum.' },
    { id: 'p_smp', code: 'DY-006', name: 'Skim milk powder', category: 'Dairy', note: 'Spray-dried, 25 kg bags.' }
  ];

  /* ---------------- specifications ---------------- */

  var cuminOwn = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '12.0', supplierMax: '12.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '500000', supplierMax: '500000' }),
    P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-2', max: '10000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '2.0' }),
    P({ key: 'aflatoxin_b1', label: 'Aflatoxin B1', unit: 'µg/kg', method: 'HPLC-FLD', max: '5.0' }),
    P({ key: 'pesticides', label: 'Pesticide residues', kind: 'qualitative', requirement: 'ND', basis: 'screening at 0.01 mg/kg', method: 'GC-MS/MS, LC-MS/MS' })
  ];

  var nordfoodV1 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '11.5', supplierMax: '12.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '300000', supplierMax: '500000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '3.0' })
  ];
  var nordfoodV2 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '11.0', supplierMax: '12.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '200000', supplierMax: '500000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '2.0' }),
    P({ key: 'aflatoxin_b1', label: 'Aflatoxin B1', unit: 'µg/kg', method: 'HPLC-FLD', max: '5.0' })
  ];
  var nordfoodV3 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '10.0', supplierMax: '12.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '100000', supplierMax: '500000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '2.0' }),
    P({ key: 'aflatoxin_b1', label: 'Aflatoxin B1', unit: 'µg/kg', method: 'HPLC-FLD', max: '5.0' }),
    P({ key: 'pesticides', label: 'Pesticide residues', kind: 'qualitative', requirement: 'ND', basis: 'screening at 0.01 mg/kg', method: 'GC-MS/MS, LC-MS/MS' })
  ];
  var kleinV2 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '12.0', supplierMax: '12.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '500000', supplierMax: '500000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '3.0' })
  ];

  var garlicOwn = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 6496', max: '6.5' }),
    P({ key: 'so2', label: 'Sulphur dioxide', unit: 'mg/kg', method: 'ISO 5522', max: '30' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '0.5' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '100000' }),
    P({ key: 'coliform', label: 'Coliforms', unit: 'CFU/g', method: 'ISO 4832', max: '10', loq: '3' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' })
  ];
  var hanaV1 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 6496', max: '6.0' }),
    P({ key: 'so2', label: 'Sulphur dioxide', unit: 'mg/kg', method: 'ISO 5522', max: '30' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '0.5' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '100000' }),
    P({ key: 'coliform', label: 'Coliforms', unit: 'CFU/g', method: 'ISO 4832', max: '10', loq: '3' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' })
  ];

  var oreganoV2 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '12.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '1000000' }),
    P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-2', max: '100000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '5.0' }),
    P({ key: 'pesticides', label: 'Pesticide residues', kind: 'qualitative', requirement: 'ND', basis: 'screening at 0.01 mg/kg', method: 'GC-MS/MS, LC-MS/MS' })
  ];
  var oreganoV3 = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 712', max: '10.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '500000' }),
    P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-2', max: '100000' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'lead', label: 'Lead', unit: 'mg/kg', method: 'AOAC 999.10', max: '3.0' }),
    P({ key: 'pesticides', label: 'Pesticide residues', kind: 'qualitative', requirement: 'ND', basis: 'screening at 0.01 mg/kg', method: 'GC-MS/MS, LC-MS/MS' })
  ];

  var honeyOwn = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'AOAC 969.38', max: '20.0' }),
    P({ key: 'hmf', label: 'Hydroxymethylfurfural', unit: 'mg/kg', method: 'AOAC 980.23', max: '40' }),
    P({ key: 'diastase', label: 'Diastase number', unit: 'DN', method: 'AOAC 958.09', min: '8.0' }),
    P({ key: 'sucrose', label: 'Sucrose', unit: 'g/100g', method: 'AOAC 980.23', max: '5.0' }),
    P({ key: 'free_acid', label: 'Free acidity', unit: 'meq/kg', method: 'AOAC 962.19', max: '50' })
  ];

  var chiliOwn = [
    P({ key: 'ph', label: 'pH', unit: '', method: 'AOAC 981.12', min: '3.5', max: '4.2' }),
    P({ key: 'brix', label: 'Soluble solids', unit: '°Bx', method: 'AOAC 932.12', min: '8.0' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '10000' }),
    P({ key: 'yeast_mould', label: 'Yeast and mould', unit: 'CFU/g', method: 'ISO 21527-2', max: '100' }),
    P({ key: 'benzoate', label: 'Sodium benzoate', unit: 'mg/kg', method: 'HPLC', max: '1000' })
  ];

  var smpOwn = [
    P({ key: 'moisture', label: 'Moisture', unit: '%', method: 'ISO 5537', max: '4.0' }),
    P({ key: 'protein', label: 'Protein (dry basis)', unit: '%', method: 'ISO 8968-1', min: '34.0' }),
    P({ key: 'fat', label: 'Fat', unit: '%', method: 'ISO 1736', max: '1.25' }),
    P({ key: 'acidity', label: 'Titratable acidity', unit: '%', method: 'ISO 6092', max: '0.15' }),
    P({ key: 'tpc', label: 'Total plate count', unit: 'CFU/g', method: 'ISO 4833-1', max: '50000' }),
    P({ key: 'coliform', label: 'Coliforms', unit: 'CFU/g', method: 'ISO 4832', max: '10' }),
    P({ key: 'salmonella', label: 'Salmonella', kind: 'qualitative', requirement: 'ND', basis: '25 g', method: 'ISO 6579' }),
    P({ key: 'aflatoxin_m1', label: 'Aflatoxin M1', unit: 'µg/kg', method: 'HPLC-FLD', max: '0.5' }),
    P({ key: 'insolubility', label: 'Insolubility index', unit: 'mL', method: 'ISO 8156', max: '0.5' })
  ];

  var specs = [
    // Cumin — in-house and customer versions
    { id: 's_cumin_own_4', productId: 'p_cumin', scope: 'own', customerId: null, version: 4, effectiveFrom: '2025-06-01', note: 'Current in-house specification. Matches the limits printed on our COA.', parameters: cuminOwn },
    { id: 's_cumin_nf_1', productId: 'p_cumin', scope: 'customer', customerId: 'c_nordfood', version: 1, effectiveFrom: '2025-03-01', note: 'Contract annex 4, first issue.', parameters: nordfoodV1 },
    { id: 's_cumin_nf_2', productId: 'p_cumin', scope: 'customer', customerId: 'c_nordfood', version: 2, effectiveFrom: '2026-06-15', note: 'Moisture and TPC tightened after the spring complaints.', parameters: nordfoodV2 },
    { id: 's_cumin_nf_3', productId: 'p_cumin', scope: 'customer', customerId: 'c_nordfood', version: 3, effectiveFrom: '2026-11-30', note: 'TPC moved to 1×10^5 and pesticide screening added (customer request, e-mail 2026-11-24).', parameters: nordfoodV3 },
    { id: 's_cumin_kl_2', productId: 'p_cumin', scope: 'customer', customerId: 'c_klein', version: 2, effectiveFrom: '2026-03-01', note: 'Wider limits than Nordfood. No aflatoxin or pesticide requirement in this annex.', parameters: kleinV2 },

    { id: 's_garlic_own_2', productId: 'p_garlic', scope: 'own', customerId: null, version: 2, effectiveFrom: '2025-09-01', note: 'In-house specification.', parameters: garlicOwn },
    { id: 's_garlic_hn_1', productId: 'p_garlic', scope: 'customer', customerId: 'c_hanafoods', version: 1, effectiveFrom: '2026-01-15', note: 'Seasoning blend annex.', parameters: hanaV1 },

    { id: 's_oregano_own_2', productId: 'p_oregano', scope: 'own', customerId: null, version: 2, effectiveFrom: '2025-04-01', note: 'Superseded in December.', parameters: oreganoV2 },
    { id: 's_oregano_own_3', productId: 'p_oregano', scope: 'own', customerId: null, version: 3, effectiveFrom: '2026-12-01', note: 'Moisture 12.0 → 10.0 and lead 5.0 → 3.0 after the 2026 review.', parameters: oreganoV3 },

    { id: 's_honey_own_2', productId: 'p_honey', scope: 'own', customerId: null, version: 2, effectiveFrom: '2025-02-01', note: 'In-house specification.', parameters: honeyOwn },

    { id: 's_chili_own_1', productId: 'p_chili', scope: 'own', customerId: null, version: 1, effectiveFrom: '2026-02-01', note: 'First issue.', parameters: chiliOwn },

    { id: 's_smp_own_3', productId: 'p_smp', scope: 'own', customerId: null, version: 3, effectiveFrom: '2026-05-01', note: 'In-house specification.', parameters: smpOwn }
  ];

  /* ---------------- lots ---------------- */

  function R(key, opts) {
    var o = opts || {};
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

  var lots = [
    {
      id: 'l_cumin_a', lotNumber: '26-1211-A', productId: 'p_cumin', customerId: 'c_nordfood',
      manufacturedOn: '2026-12-10', testedOn: '2026-12-12', bestBefore: '2027-12-10', shipDate: '',
      lab: 'SGS Rotterdam (sample numbers, fictional)', supplier: 'Anatolia Spice Trading',
      quantity: '2,400 kg', note: 'Second lot from the December campaign.',
      results: [
        R('moisture', { value: 9.4, unit: '%', method: 'ISO 712' }),
        R('tpc', { value: 120000, unit: 'CFU/g', method: 'ISO 4833-1', note: 'Count above the customer limit; below our printed limit.' }),
        R('salmonella', { qualifier: 'nd', method: 'ISO 6579' }),
        R('lead', { qualifier: 'lt', value: 0.05, loq: '0.05', unit: 'mg/kg', method: 'AOAC 999.10' })
      ]
    },
    {
      id: 'l_garlic_a', lotNumber: '26-1209-D', productId: 'p_garlic', customerId: 'c_hanafoods',
      manufacturedOn: '2026-12-05', testedOn: '2026-12-08', bestBefore: '2027-12-05', shipDate: '2026-12-15',
      lab: 'Eurofins Hamburg (sample numbers, fictional)', supplier: 'Own plant — Line 2',
      quantity: '1,200 kg', note: '',
      results: [
        R('moisture', { value: 5.6, unit: '%', method: 'ISO 6496' }),
        R('so2', { value: 12, unit: 'mg/kg', method: 'ISO 5522' }),
        R('lead', { value: 0.11, unit: 'mg/kg', method: 'AOAC 999.10' }),
        R('tpc', { value: 34000, unit: 'CFU/g', method: 'ISO 4833-1' }),
        R('coliform', { qualifier: 'lt', value: 3, loq: '3', unit: 'CFU/g', method: 'ISO 4832' }),
        R('salmonella', { qualifier: 'nd', method: 'ISO 6579' })
      ]
    },
    {
      id: 'l_oregano_a', lotNumber: '26-1120-B', productId: 'p_oregano', customerId: null,
      manufacturedOn: '2026-11-20', testedOn: '2026-11-24', bestBefore: '2027-11-20', shipDate: '',
      lab: 'Own laboratory', supplier: 'Anatolia Spice Trading',
      quantity: '800 kg', note: 'Made under the old specification; the December revision changed the limits.',
      results: [
        R('moisture', { value: 11.2, unit: '%', method: 'ISO 712' }),
        R('tpc', { value: 420000, unit: 'CFU/g', method: 'ISO 4833-1' }),
        R('yeast_mould', { value: 21000, unit: 'CFU/g', method: 'ISO 21527-2' }),
        R('salmonella', { qualifier: 'nd', method: 'ISO 6579' }),
        R('lead', { value: 1.9, unit: 'mg/kg', method: 'AOAC 999.10' }),
        R('pesticides', { qualifier: 'nd', method: 'GC-MS/MS, LC-MS/MS' })
      ]
    },
    {
      id: 'l_honey_a', lotNumber: '26-1212-H', productId: 'p_honey', customerId: null,
      manufacturedOn: '2026-12-11', testedOn: '2026-12-13', bestBefore: '2028-12-11', shipDate: '',
      lab: 'Intertek Bremen (sample numbers, fictional)', supplier: 'Marmara Bal',
      quantity: '5,800 kg (20 drums)', note: 'HMF above limit on arrival testing.',
      results: [
        R('moisture', { value: 18.6, unit: '%', method: 'AOAC 969.38' }),
        R('hmf', { value: 42, unit: 'mg/kg', method: 'AOAC 980.23', note: 'Above the 40 mg/kg limit.' }),
        R('diastase', { value: 12.4, unit: 'DN', method: 'AOAC 958.09' }),
        R('sucrose', { value: 2.1, unit: 'g/100g', method: 'AOAC 980.23' }),
        R('free_acid', { value: 28, unit: 'meq/kg', method: 'AOAC 962.19' })
      ]
    },
    {
      id: 'l_chili_a', lotNumber: '26-1213-S', productId: 'p_chili', customerId: null,
      manufacturedOn: '2026-12-09', testedOn: '2026-12-11', bestBefore: '2027-12-09', shipDate: '',
      lab: 'Own laboratory', supplier: 'Own plant — Line 1',
      quantity: '3,000 kg', note: 'Preservative result was still with the external lab when this lot was entered.',
      results: [
        R('ph', { value: 3.9, method: 'AOAC 981.12' }),
        R('brix', { value: 12.5, unit: '°Bx', method: 'AOAC 932.12' }),
        R('tpc', { value: 2.9, unit: 'log10 CFU/g', method: 'ISO 4833-1', note: 'Reported as a log value by the lab.' }),
        R('yeast_mould', { value: 40, unit: 'CFU/g', method: 'ISO 21527-2' })
      ]
    },
    {
      id: 'l_smp_a', lotNumber: '26-1201-M', productId: 'p_smp', customerId: null,
      manufacturedOn: '2026-12-01', testedOn: '2026-12-04', bestBefore: '2028-01-01', shipDate: '',
      lab: 'Eurofins Hamburg (sample numbers, fictional)', supplier: 'Own plant — Dryer 3',
      quantity: '18,000 kg', note: 'Awaiting release signature.',
      results: [
        R('moisture', { value: 3.4, unit: '%', method: 'ISO 5537' }),
        R('protein', { value: 34.6, unit: '%', method: 'ISO 8968-1' }),
        R('fat', { value: 0.9, unit: '%', method: 'ISO 1736' }),
        R('acidity', { value: 0.14, unit: '%', method: 'ISO 6092' }),
        R('tpc', { value: 18000, unit: 'CFU/g', method: 'ISO 4833-1' }),
        R('coliform', { qualifier: 'lt', value: 1, loq: '1', unit: 'CFU/g', method: 'ISO 4832' }),
        R('salmonella', { qualifier: 'nd', method: 'ISO 6579' }),
        R('aflatoxin_m1', { qualifier: 'lt', value: 0.02, loq: '0.02', unit: 'µg/kg', method: 'HPLC-FLD' }),
        R('insolubility', { value: 0.2, unit: 'mL', method: 'ISO 8156' })
      ]
    },
    {
      id: 'l_cumin_b', lotNumber: '26-1214-C', productId: 'p_cumin', customerId: 'c_klein',
      manufacturedOn: '2026-12-12', testedOn: '2026-12-09', bestBefore: '2027-12-12', shipDate: '',
      lab: 'SGS Rotterdam (sample numbers, fictional)', supplier: 'Anatolia Spice Trading',
      quantity: '2,000 kg', note: 'Test date typed from the wrong sheet — kept in the sample to show the check.',
      results: [
        R('moisture', { value: 9.1, unit: '%', method: 'ISO 712' }),
        R('tpc', { value: 90000, unit: 'CFU/g', method: 'ISO 4833-1' }),
        R('salmonella', { qualifier: 'nd', method: 'ISO 6579' }),
        R('lead', { value: 0.6, unit: 'mg/kg', method: 'AOAC 999.10' })
      ]
    }
  ];

  var dispositions = [
    {
      id: 'd_garlic_release', lotId: 'l_garlic_a', specId: 's_garlic_hn_1', specVersion: 1,
      computed: 'RELEASE', recorded: 'RELEASE', approver: 'J. Park', date: '2026-12-09', reason: '',
      at: '2026-12-09T09:14:00+01:00', counts: { total: 6, pass: 6, fail: 0, hold: 0, notReported: 0 }
    },
    {
      id: 'd_honey_reject', lotId: 'l_honey_a', specId: 's_honey_own_2', specVersion: 2,
      computed: 'REJECT', recorded: 'REJECT', approver: 'M. Weber', date: '2026-12-13',
      reason: 'HMF 42 mg/kg against a 40 mg/kg limit. Lot rejected; supplier notified with the rejection notice. Re-test requested on the retained sample.',
      at: '2026-12-13T17:40:00+01:00', counts: { total: 5, pass: 4, fail: 1, hold: 0, notReported: 0 }
    },
    {
      id: 'd_cumin_hold', lotId: 'l_cumin_a', specId: 's_cumin_nf_3', specVersion: 3,
      computed: 'HOLD', recorded: 'HOLD', approver: 'J. Park', date: '2026-12-12',
      reason: 'TPC 1.2×10^5 against the Nordfood limit of 1×10^5. Aflatoxin B1 and pesticide results were not on the certificate. Supplier asked for a re-test of the retained sample before any decision.',
      at: '2026-12-12T16:05:00+01:00', counts: { total: 6, pass: 3, fail: 1, hold: 0, notReported: 2 }
    }
  ];

  var log = [
    { id: 'log_sample_1', at: '2026-12-17T08:00:00+09:00', actor: 'workspace', action: 'workspace.created', entity: 'workspace', entityLabel: 'Sample workspace', detail: 'Sample workspace loaded (fictional data).' },
    { id: 'log_sample_2', at: '2026-12-12T16:05:00+01:00', actor: 'J. Park', action: 'disposition.recorded', entity: 'lot', entityLabel: '26-1211-A', detail: 'HOLD recorded against Nordfood AB spec v3.' },
    { id: 'log_sample_3', at: '2026-12-13T17:40:00+01:00', actor: 'M. Weber', action: 'disposition.recorded', entity: 'lot', entityLabel: '26-1212-H', detail: 'REJECT recorded against In-house spec v2.' }
  ];

  var settings = {
    key: 'app',
    company: 'Anatolia Spice Trading Ltd.',
    approver: 'J. Park',
    plan: 'sample',
    demoLoaded: true,
    startedAt: '2026-12-17T08:00:00+09:00'
  };

  CD.Sample = {
    build: function () {
      return {
        products: JSON.parse(JSON.stringify(products)),
        specs: JSON.parse(JSON.stringify(specs)),
        customers: JSON.parse(JSON.stringify(customers)),
        lots: JSON.parse(JSON.stringify(lots)),
        dispositions: JSON.parse(JSON.stringify(dispositions)),
        log: JSON.parse(JSON.stringify(log)),
        settings: JSON.parse(JSON.stringify(settings))
      };
    },
    parameter: P
  };

  root.CD = CD;
})(typeof window !== 'undefined' ? window : this);
