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

    const counters = { land: 0, residence: 0 };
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
        const remarks = status === 'rejected' ? pick(rejections) : '';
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

    return { version: 3, users, records, counters, audit };
  };
})();
