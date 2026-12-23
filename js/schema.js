// Field definitions for the three registers: land (Proforma I), residencies (Proforma II)
// and inventory. Forms, detail views and validation are all generated from this list, so
// adding a column is a one-line change here.
(function () {
  'use strict';
  const BLR = (window.BLR = window.BLR || {});

  BLR.DISTRICTS = BLR.GEO.features.map(f => f.properties);
  BLR.districtFeature = name => BLR.GEO.features.find(f => f.properties.name === name) || null;

  BLR.DIRECTORATES = [
    'Directorate General Agriculture (Extension)',
    'Directorate General Agriculture (Research)',
    'Directorate of Agricultural Engineering',
    'Directorate of On-Farm Water Management',
    'Directorate of Plant Protection',
    'Directorate of Crop Reporting Services',
    'Cooperatives Department',
    'Balochistan Agriculture College, Quetta',
    'Agriculture Training Institute',
  ];

  BLR.TYPES = {
    land: { label: 'Land', proforma: 'Proforma I', desc: 'Government land', title: 'Proforma I – Land Details', prefix: 'LND', titleKey: 'mauza' },
    residence: { label: 'Residence', proforma: 'Proforma II', desc: 'Government residencies', title: 'Proforma II – Government Residencies', prefix: 'RES', titleKey: 'address', documents: true,
      docsHint: 'Attach the allotment order, notification or other supporting papers.' },
    inventory: { label: 'Inventory', proforma: 'Inventory Form', desc: 'Vehicles, machinery, equipment, stores', title: 'Inventory Form – Item Details', prefix: 'INV', titleKey: 'itemName', documents: true,
      docsHint: 'Attach the purchase order, stock register page, photographs or other supporting papers.' },
  };

  BLR.INVENTORY_CATEGORIES = ['Vehicles', 'Farm Machinery', 'Tools & Implements', 'Office Equipment', 'IT Equipment', 'Furniture & Fixtures', 'Laboratory Equipment', 'Seed & Fertilizer Stock', 'Other'];
  BLR.INVENTORY_CONDITIONS = ['Serviceable', 'Repairable', 'Unserviceable', 'Condemned'];

  BLR.FIELDS = {
    land: [
      { key: 'mauza', label: 'Mauza / Location', type: 'text', required: true, wide: true },
      { key: 'totalArea', label: 'Total Area (acres)', type: 'number', required: true, min: 0.01 },
      { key: 'category', label: 'Category of Land', type: 'select', required: true, options: ['Irrigated', 'Non-Irrigated', 'Other'] },
      { key: 'ownership', label: 'Ownership / Administrative Control', type: 'text', required: true },
      { key: 'utilization', label: 'Present Utilization', type: 'text', required: true },
      { key: 'lease', label: 'Lease / Tenancy Details (if any)', type: 'textarea', wide: true },
      { key: 'encroachment', label: 'Encroachment Status', type: 'select', required: true, options: ['None', 'Encroached'] },
      { key: 'courtCase', label: 'Court Case', type: 'select', required: true, options: ['No', 'Yes'] },
      { key: 'encroachmentDetails', label: 'Encroachment – action taken (or reasons if none)', type: 'textarea', wide: true, showIf: ['encroachment', 'Encroached'] },
      { key: 'courtCaseDetails', label: 'Court case details', type: 'textarea', wide: true, showIf: ['courtCase', 'Yes'] },
      { key: 'remarks', label: 'Remarks', type: 'textarea', wide: true },
    ],
    residence: [
      { key: 'address', label: 'Location / Address', type: 'text', required: true, wide: true },
      { key: 'residenceType', label: 'Type of Residence', type: 'select', required: true, options: ['House', 'Flat', 'Hostel', 'Rest House', 'Other'] },
      { key: 'units', label: 'No. of Units', type: 'number', required: true, min: 1, integer: true },
      { key: 'allotmentStatus', label: 'Allotment Status', type: 'select', required: true, options: ['Allotted', 'Vacant'] },
      { key: 'occupancyStatus', label: 'Occupancy Status', type: 'select', required: true, options: ['Owned', 'Rented', 'Leased'] },
      { key: 'occupantName', label: 'Name of Occupant', type: 'text', showIf: ['allotmentStatus', 'Allotted'] },
      { key: 'occupantDesignation', label: 'Designation of Occupant', type: 'text', showIf: ['allotmentStatus', 'Allotted'] },
      { key: 'allotmentDate', label: 'Date of Allotment', type: 'date', showIf: ['allotmentStatus', 'Allotted'] },
      { key: 'retirementDate', label: 'Date of Retirement', type: 'date', showIf: ['allotmentStatus', 'Allotted'], hint: 'Retirement date of the occupant.' },
      { key: 'condition', label: 'Condition', type: 'select', required: true, options: ['Good', 'Fair', 'Poor'] },
      { key: 'lastRepairDate', label: 'Last Repair Date', type: 'date' },
      { key: 'maintenance', label: 'Maintenance Record', type: 'textarea', wide: true },
      { key: 'remarks', label: 'Remarks', type: 'textarea', wide: true },
    ],
    inventory: [
      { key: 'itemName', label: 'Item / Asset Name', type: 'text', required: true, wide: true },
      { key: 'itemCategory', label: 'Category of Item', type: 'select', required: true, options: BLR.INVENTORY_CATEGORIES },
      { key: 'makeModel', label: 'Make / Model', type: 'text' },
      { key: 'serialNo', label: 'Registration / Serial No.', type: 'text' },
      { key: 'stockRegisterRef', label: 'Stock Register Page / Entry No.', type: 'text' },
      { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, integer: true },
      { key: 'unit', label: 'Unit', type: 'select', required: true, options: ['Nos.', 'Sets', 'Bags', 'Kg', 'Litres'] },
      { key: 'unitCost', label: 'Unit Cost (PKR)', type: 'number', min: 0, max: 1e9, hint: 'Purchase price of one unit, if known.' },
      { key: 'purchaseDate', label: 'Date of Purchase', type: 'date' },
      { key: 'storeLocation', label: 'Office / Store where kept', type: 'text', required: true, wide: true },
      { key: 'itemCondition', label: 'Condition of Item', type: 'select', required: true, options: BLR.INVENTORY_CONDITIONS },
      { key: 'verifiedOn', label: 'Last Physical Verification', type: 'date' },
      { key: 'custodianName', label: 'Custodian / Issued to', type: 'text' },
      { key: 'custodianDesignation', label: 'Designation of Custodian', type: 'text' },
      { key: 'conditionDetails', label: 'Fault / reason, and action proposed', type: 'textarea', wide: true, showIfNot: ['itemCondition', 'Serviceable'] },
      { key: 'remarks', label: 'Remarks', type: 'textarea', wide: true },
    ],
  };

  BLR.CERTIFICATE = {
    land: 'It is certified that the above information has been verified from the official record of this Directorate, that the enclosed record has been verified from the concerned Tehsil / District Administration office, and that the maps and coordinates are accurate.',
    residence: 'It is certified that the above information has been verified from the official record of this Directorate and that the notifications / orders for the allotments mentioned above are enclosed.',
    inventory: 'It is certified that the items listed above have been physically verified, and that their particulars agree with the stock register of this Directorate.',
  };

  BLR.fieldVisible = (f, fields) => (!f.showIf || fields[f.showIf[0]] === f.showIf[1]) && (!f.showIfNot || (!!fields[f.showIfNot[0]] && fields[f.showIfNot[0]] !== f.showIfNot[1]));
  /** Fields whose value decides which other fields are shown. */
  BLR.controlsOthers = (type, key) => BLR.FIELDS[type].some(f => (f.showIf && f.showIf[0] === key) || (f.showIfNot && f.showIfNot[0] === key));

  // --- geometry helpers ---------------------------------------------------
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  BLR.pointInDistrict = (feature, lat, lng) => feature.geometry.coordinates.some(P => inRing(lng, lat, P[0]) && !P.slice(1).some(h => inRing(lng, lat, h)));
  BLR.districtAt = (lat, lng) => { const f = BLR.GEO.features.find(ft => BLR.pointInDistrict(ft, lat, lng)); return f ? f.properties.name : null; };

  // --- validation -----------------------------------------------------------
  const clean = (v, max) => (v == null ? '' : String(v).trim().slice(0, max || 1000));

  /** Returns { ok: true, value } with a normalised record body, or { ok: false, errors: {key: message} }. */
  BLR.validateRecord = function (input) {
    const errors = {};
    const out = { type: input.type };
    if (!BLR.FIELDS[out.type]) return { ok: false, errors: { type: 'Choose a form.' } };

    out.district = clean(input.district, 60);
    if (!BLR.districtFeature(out.district)) errors.district = 'Select a district.';
    out.tehsil = clean(input.tehsil, 80);
    if (!out.tehsil) errors.tehsil = 'Tehsil is required.';
    out.directorate = clean(input.directorate, 120);
    if (!out.directorate) errors.directorate = 'Name of Directorate / College is required.';

    out.lat = out.lng = null;
    const hasLat = input.lat !== '' && input.lat != null, hasLng = input.lng !== '' && input.lng != null;
    if (hasLat || hasLng) {
      const lat = Number(input.lat), lng = Number(input.lng);
      if (!hasLat || !hasLng || !Number.isFinite(lat) || !Number.isFinite(lng)) errors.lat = 'Enter both latitude and longitude, or leave both empty.';
      else if (lat < 24 || lat > 33 || lng < 60 || lng > 71.5) errors.lat = 'These coordinates are outside Balochistan.';
      else { out.lat = Math.round(lat * 1e5) / 1e5; out.lng = Math.round(lng * 1e5) / 1e5; }
    }

    out.fields = {};
    const src = input.fields || {};
    for (const f of BLR.FIELDS[out.type]) {
      if (!BLR.fieldVisible(f, src)) { out.fields[f.key] = f.type === 'number' ? null : ''; continue; }
      let v = src[f.key];
      if (f.type === 'number') {
        if (v === '' || v == null) { if (f.required) errors[f.key] = f.label + ' is required.'; v = null; }
        else {
          v = Number(v);
          if (!Number.isFinite(v) || v < (f.min || 0) || v > (f.max || 1e7) || (f.integer && !Number.isInteger(v))) { errors[f.key] = 'Enter a valid ' + (f.integer ? 'whole ' : '') + 'number.'; v = null; }
        }
      } else if (f.type === 'select') {
        v = clean(v, 40);
        if (!v) { if (f.required) errors[f.key] = 'Select an option.'; }
        else if (!f.options.includes(v)) errors[f.key] = 'Unknown value.';
      } else if (f.type === 'date') {
        v = clean(v, 10);
        if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { errors[f.key] = 'Enter a valid date.'; v = ''; }
      } else {
        v = clean(v, f.type === 'textarea' ? 2000 : 200);
        if (!v && f.required) errors[f.key] = f.label + ' is required.';
      }
      out.fields[f.key] = v;
    }

    const today = new Date().toISOString().slice(0, 10);
    for (const k of ['purchaseDate', 'verifiedOn']) if (out.fields[k] && out.fields[k] > today) errors[k] = 'This date cannot be in the future.';
    if (out.fields.allotmentDate && out.fields.retirementDate && out.fields.retirementDate < out.fields.allotmentDate) errors.retirementDate = 'Date of Retirement cannot be before the Date of Allotment.';

    // Uploaded documents: the record keeps a short description; the file itself is stored by BLR.docs.
    out.documents = [];
    if (BLR.TYPES[out.type].documents && Array.isArray(input.documents)) {
      if (input.documents.length > 5) errors.documents = 'At most 5 documents can be attached to one entry.';
      out.documents = input.documents.slice(0, 5).map(d => ({ id: clean(d && d.id, 40), name: clean(d && d.name, 160), type: clean(d && d.type, 100), size: Number(d && d.size) || 0 })).filter(d => d.id && d.name);
    }

    out.certifiedName = clean(input.certifiedName, 100);
    if (!out.certifiedName) errors.certifiedName = 'Name of the certifying officer is required.';
    out.certifiedDesignation = clean(input.certifiedDesignation, 100);
    if (!out.certifiedDesignation) errors.certifiedDesignation = 'Designation is required.';
    if (!input.certified) errors.certified = 'Confirm the certificate before submitting.';
    out.certified = true;

    return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: out };
  };
})();
