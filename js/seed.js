// Builds the first-run demo data: three logins plus SAMPLE records so the map is not empty.
// Every record created here is fictitious. "Reset demo data" on the sign-in page rebuilds it.
(function () {
  'use strict';
  const BLR = window.BLR;

  // Demo logins. This static demo has no real security: these are checked in the browser only.
  BLR.DEMO_ACCOUNTS = [
    { username: 'admin', password: 'admin123', name: 'Super Admin', role: 'admin', district: null, note: 'Checker · approves or rejects requests' },
    { username: 'operator', password: 'operator123', name: 'Data Entry Operator', role: 'operator', district: null, note: 'Maker · all districts' },
    { username: 'quetta', password: 'quetta123', name: 'Quetta Field Operator', role: 'operator', district: 'Quetta', note: 'Maker · Quetta district only' },
  ];

  // Small deterministic random generator so every fresh copy gets the same sample data.
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  BLR.buildSeed = function () {
    const rand = rng(20261221);
    const pick = arr => arr[Math.floor(rand() * arr.length)];
    const weighted = pairs => { let t = rand() * pairs.reduce((s, p) => s + p[1], 0); for (const p of pairs) { if ((t -= p[1]) < 0) return p[0]; } return pairs[0][0]; };
    const between = (a, b) => a + rand() * (b - a);

    const users = BLR.DEMO_ACCOUNTS.map((a, i) => ({ id: 'u' + (i + 1), username: a.username, password: a.password, name: a.name, role: a.role, district: a.district, active: true, createdAt: new Date(Date.now() - 50 * 86400000).toISOString() }));
    const admin = users[0], operator = users[1], quettaOp = users[2];

    // A point near the district centre that is guaranteed to fall inside its boundary.
    function pointIn(feature) {
      const c = feature.properties.centroid;
      const spread = Math.min(0.6, Math.sqrt(feature.properties.areaSqKm) / 240);
      for (let i = 0; i < 80; i++) {
        const lat = c[0] + between(-spread, spread), lng = c[1] + between(-spread, spread);
        if (BLR.pointInDistrict(feature, lat, lng)) return [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5];
      }
      return c;
    }

    const landSites = ['Government Seed Farm', 'Agriculture Research Station', 'Fruit Nursery Farm', 'Demonstration Farm', 'Extension Field Office Land', 'Agriculture Farm', 'Dates Research Plot', 'Vegetable Seed Farm'];
    const utilizations = ['Seed multiplication', 'Research trials and demonstration plots', 'Fruit orchard and nursery', 'Vacant / uncultivated', 'Offices, stores and machinery yard', 'Fodder and wheat cultivation'];
    const residenceSites = ['Agriculture Colony', 'Research Station Residences', 'Extension Staff Quarters', 'Officers Residences', 'Agriculture Rest House'];
    const occupants = ['Abdul Rehman', 'Muhammad Aslam', 'Ghulam Rasool', 'Naseer Ahmed', 'Saeed Ahmed', 'Abdul Qadir', 'Noor Muhammad', 'Zahoor Ahmed'];
    const designations = ['Agriculture Officer', 'Deputy Director', 'Field Assistant', 'Research Officer', 'Assistant Director', 'Junior Clerk', 'Farm Manager'];
    const certifiers = [['Deputy Director Agriculture', 'Deputy Director'], ['Farm Manager', 'Farm Manager'], ['Assistant Director (Admin)', 'Assistant Director']];
    const rejections = ['Total area does not match the revenue record. Please re-verify and resubmit.', 'Coordinates appear to fall outside the stated tehsil. Please correct the location.'];

    const invRejections = ['Quantity does not match the stock register. Please re-count and resubmit.', 'Registration / serial number is missing. Please add it and resubmit.'];
    // Sample stores: [item, category, make / model, unit, lowest and highest unit cost (PKR), lowest and highest quantity]
    const invItems = [
      ['Double Cabin Pickup 4x4', 'Vehicles', 'Toyota Hilux', 'Nos.', 6500000, 11500000, 1, 2],
      ['Field Jeep', 'Vehicles', 'Suzuki Jimny', 'Nos.', 4200000, 6800000, 1, 2],
      ['Motorcycle for field staff', 'Vehicles', 'Honda CD-70', 'Nos.', 120000, 165000, 2, 8],
      ['Tractor 75 HP', 'Farm Machinery', 'Massey Ferguson MF-375', 'Nos.', 2900000, 3900000, 1, 4],
      ['Bulldozer', 'Farm Machinery', 'Caterpillar D6', 'Nos.', 28000000, 46000000, 1, 2],
      ['Wheat Thresher', 'Farm Machinery', 'Local manufacture', 'Nos.', 350000, 620000, 1, 3],
      ['Laser Land Leveller', 'Farm Machinery', 'Trimble', 'Nos.', 1100000, 1700000, 1, 2],
      ['Boom Sprayer (tractor mounted)', 'Farm Machinery', 'Local manufacture', 'Nos.', 180000, 320000, 1, 3],
      ['Disc Plough', 'Tools & Implements', '3-disc', 'Nos.', 95000, 160000, 1, 4],
      ['Cultivator (11 tine)', 'Tools & Implements', 'Local manufacture', 'Nos.', 85000, 140000, 1, 4],
      ['Knapsack Sprayer', 'Tools & Implements', '16 litre', 'Nos.', 6500, 12000, 5, 40],
      ['Hand Tools Set', 'Tools & Implements', 'Spade, sickle, hoe', 'Sets', 4500, 9000, 5, 30],
      ['Photocopier', 'Office Equipment', 'Canon iR-2006', 'Nos.', 260000, 420000, 1, 2],
      ['Air Conditioner 1.5 ton', 'Office Equipment', 'Split type', 'Nos.', 150000, 230000, 1, 6],
      ['Generator 10 kVA', 'Office Equipment', 'Diesel', 'Nos.', 520000, 880000, 1, 2],
      ['Solar Power System 5 kW', 'Office Equipment', 'With batteries', 'Sets', 750000, 1300000, 1, 2],
      ['Desktop Computer', 'IT Equipment', 'Core i5', 'Nos.', 110000, 190000, 2, 12],
      ['Laptop', 'IT Equipment', 'Core i5', 'Nos.', 160000, 260000, 1, 6],
      ['Laser Printer', 'IT Equipment', 'HP LaserJet', 'Nos.', 45000, 90000, 1, 5],
      ['UPS 1 kVA', 'IT Equipment', 'Line interactive', 'Nos.', 28000, 52000, 1, 8],
      ['Office Table', 'Furniture & Fixtures', 'Wooden', 'Nos.', 22000, 48000, 4, 25],
      ['Office Chair', 'Furniture & Fixtures', 'Revolving', 'Nos.', 12000, 26000, 6, 40],
      ['Steel Almirah', 'Furniture & Fixtures', '4 shelves', 'Nos.', 24000, 42000, 2, 12],
      ['Soil Testing Kit', 'Laboratory Equipment', 'Field kit', 'Sets', 85000, 190000, 1, 4],
      ['Digital Weighing Balance', 'Laboratory Equipment', '0.01 g', 'Nos.', 45000, 120000, 1, 3],
      ['Seed Moisture Meter', 'Laboratory Equipment', 'Portable', 'Nos.', 38000, 95000, 1, 4],
      ['Certified Wheat Seed', 'Seed & Fertilizer Stock', '50 kg bag', 'Bags', 6200, 7400, 40, 600],
      ['Urea Fertilizer', 'Seed & Fertilizer Stock', '50 kg bag', 'Bags', 4300, 4900, 30, 400],
      ['DAP Fertilizer', 'Seed & Fertilizer Stock', '50 kg bag', 'Bags', 11500, 13500, 20, 250],
    ];
    const stores = ['Office of the Deputy Director Agriculture', 'Agriculture Engineering Workshop', 'Research Station Store', 'Seed Farm Godown', 'Extension Field Office'];
    const faults = { Repairable: ['Engine overhaul required; estimate sent for approval.', 'Minor repair needed; spare parts awaited.', 'Battery and tyres to be replaced.'], Unserviceable: ['Beyond economical repair; survey report requested.', 'Major fault, out of use since last season.'], Condemned: ['Condemned by the survey board; awaiting auction.'] };

    const counters = { land: 0, residence: 0, inventory: 0 };
    const records = [];
    // Dates are relative to today so the demo always looks current.
    const DAY = 86400000;
    const today = Math.floor(Date.now() / DAY) * DAY + 5 * 3600000; // 10:00 PKT today
    const base = today - 46 * DAY; // sample activity covers the last six weeks
    const year = new Date(today).getFullYear();

    const day = t => new Date(t).toISOString().slice(0, 10);
    function add(type, feature, tehsil, fields) {
      const d = feature.properties;
      if (type === 'residence') {
        const n = records.length, allotted = fields.allotmentStatus === 'Allotted';
        fields.allotmentDate = allotted ? day(today - (400 + (n * 97) % 3200) * DAY) : '';
        fields.retirementDate = allotted ? day(today + (150 + (n * 211) % 4200) * DAY) : '';
      }
      const p = pointIn(feature);
      const maker = d.name === 'Quetta' && rand() < 0.6 ? quettaOp : operator;
      const status = weighted([['approved', 20], ['pending', 1.5], ['rejected', 0.8]]);
      const dayOffset = status === 'pending' ? 42 + Math.floor(rand() * 4) : Math.floor(rand() * 40); // pending requests are recent
      const createdAt = new Date(base + dayOffset * DAY + Math.floor(rand() * 8) * 3600000).toISOString();
      const cert = pick(certifiers);
      const rec = {
        documents: [],
        id: 'r' + (records.length + 1), clientId: 'seed-' + (records.length + 1),
        ref: BLR.TYPES[type].prefix + '-' + year + '-' + String(++counters[type]).padStart(4, '0'),
        type, district: d.name, division: d.division, tehsil, directorate: pick(BLR.DIRECTORATES),
        lat: p[0], lng: p[1], fields, sample: true,
        certified: true, certifiedName: cert[0] + ', ' + d.name, certifiedDesignation: cert[1],
        status, createdBy: maker.id, createdByName: maker.name, createdAt, updatedAt: createdAt,
        reviewedBy: null, reviewedByName: null, reviewedAt: null, reviewRemarks: '',
        history: [{ at: createdAt, byName: maker.name, action: 'submitted', remarks: '' }],
      };
      if (status !== 'pending') {
        const at = new Date(Date.parse(createdAt) + (1 + Math.floor(rand() * 3)) * 86400000).toISOString();
        const remarks = status === 'rejected' ? pick(type === 'inventory' ? invRejections : rejections) : '';
        Object.assign(rec, { reviewedBy: admin.id, reviewedByName: admin.name, reviewedAt: at, reviewRemarks: remarks, updatedAt: at });
        rec.history.push({ at, byName: admin.name, action: status, remarks });
      }
      records.push(rec);
    }

    for (const feature of BLR.GEO.features) {
      const d = feature.properties;
      const isQuetta = d.name === 'Quetta';
      const landCount = isQuetta ? 8 : 1 + Math.floor(rand() * 4);
      const resCount = isQuetta ? 7 : Math.floor(rand() * 3);

      for (let i = 0; i < landCount; i++) {
        const tehsil = pick(d.tehsils);
        const encroached = rand() < 0.14, court = rand() < 0.1, leased = rand() < 0.2;
        const area = Math.round(between(4, isQuetta ? 180 : 620) * 100) / 100;
        add('land', feature, tehsil, {
          mauza: pick(landSites) + ', ' + tehsil,
          totalArea: area,
          category: weighted([['Irrigated', 4], ['Non-Irrigated', 5], ['Other', 1]]),
          ownership: weighted([['Agriculture & Cooperatives Department', 6], ['Provincial Government (Agriculture Research)', 3], ['Agriculture Extension Wing', 3]]),
          utilization: leased ? 'Leased out for cultivation' : pick(utilizations),
          lease: leased ? Math.max(1, Math.round(area * 0.4)) + ' acres leased to a local grower on a 3-year term ending June 2028.' : '',
          encroachment: encroached ? 'Encroached' : 'None',
          encroachmentDetails: encroached ? 'Approx. ' + Math.max(1, Math.round(area * 0.06)) + ' acres occupied by adjoining landholders. Matter referred to the District Administration for retrieval.' : '',
          courtCase: court ? 'Yes' : 'No',
          courtCaseDetails: court ? 'Civil suit on boundary demarcation pending before the Civil Court, ' + d.name + '.' : '',
          remarks: '',
        });
      }

      for (let i = 0; i < resCount; i++) {
        const tehsil = pick(d.tehsils);
        const residenceType = weighted([['House', 5], ['Flat', 2], ['Hostel', 1], ['Rest House', 2]]);
        const allotted = rand() < 0.68;
        add('residence', feature, tehsil, {
          address: pick(residenceSites) + ', ' + tehsil,
          residenceType,
          units: residenceType === 'Hostel' ? 10 + Math.floor(rand() * 30) : residenceType === 'Flat' ? 2 + Math.floor(rand() * 10) : 1 + Math.floor(rand() * 4),
          allotmentStatus: allotted ? 'Allotted' : 'Vacant',
          occupantName: allotted ? pick(occupants) : '',
          occupantDesignation: allotted ? pick(designations) : '',
          occupancyStatus: weighted([['Owned', 8], ['Rented', 1], ['Leased', 1]]),
          condition: weighted([['Good', 3], ['Fair', 5], ['Poor', 3]]),
          lastRepairDate: (2019 + Math.floor(rand() * 7)) + '-' + String(1 + Math.floor(rand() * 12)).padStart(2, '0') + '-15',
          maintenance: pick(['Annual whitewash and minor repairs.', 'Roof treatment and plumbing repaired.', 'No major repair on record.', 'Boundary wall repaired; electrical wiring replaced.']),
          remarks: '',
        });
      }
    }

    // Inventory is generated after land and residencies, so those sample records stay exactly as before.
    for (const feature of BLR.GEO.features) {
      const d = feature.properties;
      const isQuetta = d.name === 'Quetta';
      const count = isQuetta ? 12 : 1 + Math.floor(rand() * 4);
      for (let i = 0; i < count; i++) {
        const tehsil = pick(d.tehsils);
        const it = pick(invItems), n = records.length;
        const stock = it[1] === 'Seed & Fertilizer Stock';
        const itemCondition = stock ? 'Serviceable' : weighted([['Serviceable', 14], ['Repairable', 4], ['Unserviceable', 2], ['Condemned', 1]]);
        const vehicle = it[1] === 'Vehicles';
        const issued = !stock && rand() < 0.7;
        add('inventory', feature, tehsil, {
          itemName: it[0],
          itemCategory: it[1],
          makeModel: it[2],
          serialNo: stock ? '' : vehicle ? 'GB-' + (1000 + Math.floor(rand() * 8999)) : 'SN-' + (100000 + Math.floor(rand() * 899999)),
          stockRegisterRef: 'SR-' + (1 + Math.floor(rand() * 12)) + ' / p. ' + (1 + Math.floor(rand() * 180)),
          quantity: it[6] + Math.floor(rand() * (it[7] - it[6] + 1)),
          unit: it[3],
          unitCost: Math.round(between(it[4], it[5]) / 500) * 500,
          purchaseDate: day(today - ((stock ? 30 : 200) + (n * 131) % (stock ? 150 : 3800)) * DAY),
          storeLocation: pick(stores) + ', ' + tehsil,
          itemCondition,
          verifiedOn: day(today - (20 + (n * 37) % 300) * DAY),
          custodianName: issued ? pick(occupants) : '',
          custodianDesignation: issued ? pick(designations) : '',
          conditionDetails: itemCondition === 'Serviceable' ? '' : pick(faults[itemCondition]),
          remarks: '',
        });
      }
    }

    // Audit log: one line per sign-in, submission, decision and account change.
    const byName = {}; users.forEach(u => (byName[u.name] = u));
    const events = users.map(u => ({ at: u.createdAt, user: admin, action: 'user.created', target: u.username, details: (u.role === 'admin' ? 'Super admin' : 'Data entry operator') + (u.district ? ' · ' + u.district : '') }));
    for (const r of records) for (const e of r.history) events.push({ at: e.at, user: byName[e.byName], action: e.action, ref: r.ref, recordId: r.id, target: r.district, details: e.remarks });
    events.sort((a, b) => a.at.localeCompare(b.at));
    const signedIn = new Set();
    for (const e of events.slice()) {
      const key = e.user.id + e.at.slice(0, 10);
      if (e.action === 'user.created' || signedIn.has(key)) continue;
      signedIn.add(key);
      const at = new Date(Date.parse(e.at) - 7 * 60000).toISOString();
      events.push({ at, user: e.user, action: 'login' });
      e.user.lastLoginAt = at;
    }
    events.sort((a, b) => a.at.localeCompare(b.at));
    const audit = events.map((e, i) => ({ id: 'a' + (i + 1), at: e.at, userId: e.user.id, userName: e.user.name, role: e.user.role, action: e.action, ref: e.ref || '', recordId: e.recordId || null, target: e.target || '', details: e.details || '' }));

    return { version: 4, users, records, counters, audit };
  };
})();
