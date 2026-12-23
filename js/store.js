// The demo's "backend", running entirely in the browser.
//   - Central register  -> localStorage (shared by every tab of this browser)
//   - Field-device queue -> localStorage (entries saved while the device is offline)
//   - Signed-in user     -> sessionStorage (per tab, so two tabs can hold two logins)
// In phase 2 this file is the only one that changes: each function becomes an API call.
(function () {
  'use strict';
  const BLR = window.BLR;
  const KEY = 'blr.db.v4', OUTBOX = 'blr.outbox.v1', SESSION = 'blr.session.v1', DEVICE = 'blr.deviceOffline.v1';
  let db = null;
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });

  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { db = JSON.parse(raw); return; } } catch (e) { /* fall through to a fresh seed */ }
    db = BLR.buildSeed();
    ['v1', 'v2', 'v3'].forEach(v => localStorage.removeItem('blr.db.' + v)); // older demo data
    persist(true);
  }
  function persist(silent) { localStorage.setItem(KEY, JSON.stringify(db)); if (!silent) emit(); }
  const readOutbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX)) || {}; } catch (e) { return {}; } };
  const writeOutbox = o => { localStorage.setItem(OUTBOX, JSON.stringify(o)); emit(); };

  // Another tab changed the data: reload and tell the UI.
  window.addEventListener('storage', e => { if (e.key === KEY || e.key === OUTBOX || e.key === null) { load(); emit(); } });
  window.addEventListener('online', () => emit());
  window.addEventListener('offline', () => emit());

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const now = () => new Date().toISOString();
  const publicUser = u => u && { id: u.id, username: u.username, name: u.name, role: u.role, district: u.district, active: u.active, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null };
  function fail(message, errors) { const e = new Error(message); e.errors = errors || null; throw e; }

  /** Append to the audit log. Every sign-in, submission, decision, export and account change goes through here. */
  function audit(user, action, extra) {
    db.audit = db.audit || [];
    db.audit.push(Object.assign({ id: 'a' + uid(), at: now(), userId: user ? user.id : null, userName: user ? user.name : 'System', role: user ? user.role : null, action, ref: '', recordId: null, target: '', details: '' }, extra || {}));
    if (db.audit.length > 5000) db.audit.splice(0, db.audit.length - 5000);
  }

  function currentUserRow() {
    const id = sessionStorage.getItem(SESSION);
    const u = id && db.users.find(x => x.id === id);
    return u && u.active ? u : null;
  }
  function requireRole(role) {
    const u = currentUserRow();
    if (!u) fail('Please sign in again.');
    if (role && u.role !== role) fail('You do not have permission to do this.');
    return u;
  }

  function commit(user, value, meta) {
    // Idempotent: a queue entry that was already synced is not added twice.
    const dup = db.records.find(r => r.clientId === meta.clientId);
    if (dup && !meta.editId) return dup;
    const at = now();
    const division = BLR.districtFeature(value.district).properties.division;
    if (meta.editId) {
      const rec = db.records.find(r => r.id === meta.editId);
      if (!rec || rec.createdBy !== user.id) fail('This record cannot be edited.');
      if (rec.status === 'approved') fail('This record is already approved.');
      Object.assign(rec, value, { division, status: 'pending', updatedAt: at, reviewedBy: null, reviewedByName: null, reviewedAt: null, reviewRemarks: '', sample: false });
      rec.history.push({ at, byName: user.name, action: 'resubmitted', remarks: meta.offline ? 'Edited offline and synced' : '' });
      audit(user, 'resubmitted', { ref: rec.ref, recordId: rec.id, target: rec.district, details: meta.offline ? 'Edited offline, synced later' : 'Corrected after rejection' });
      return rec;
    }
    const type = BLR.TYPES[value.type];
    db.counters[value.type] = (db.counters[value.type] || 0) + 1;
    const rec = Object.assign({}, value, {
      id: 'r' + uid(), clientId: meta.clientId,
      ref: type.prefix + '-' + new Date().getFullYear() + '-' + String(db.counters[value.type]).padStart(4, '0'),
      division, status: 'pending', createdBy: user.id, createdByName: user.name,
      createdAt: meta.savedAt || at, updatedAt: at,
      reviewedBy: null, reviewedByName: null, reviewedAt: null, reviewRemarks: '',
      history: [{ at, byName: user.name, action: 'submitted', remarks: meta.offline ? 'Captured offline on ' + new Date(meta.savedAt).toLocaleString() + ', synced later' : '' }],
    });
    db.records.push(rec);
    const nDocs = (rec.documents || []).length;
    audit(user, 'submitted', { ref: rec.ref, recordId: rec.id, target: rec.district, details: [meta.offline ? 'Captured offline, synced later' : '', nDocs ? nDocs + (nDocs === 1 ? ' document attached' : ' documents attached') : ''].filter(Boolean).join(' · ') });
    return rec;
  }

  const store = (BLR.store = {
    init() { load(); },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    resetDemo() { BLR.docs.clear(); localStorage.removeItem(KEY); localStorage.removeItem(OUTBOX); localStorage.removeItem(DEVICE); sessionStorage.removeItem(SESSION); load(); emit(); },

    // ---- sign-in ---------------------------------------------------------
    login(username, password) {
      const u = db.users.find(x => x.username.toLowerCase() === String(username).trim().toLowerCase());
      if (!u || u.password !== password) fail('Incorrect username or password.');
      if (!u.active) fail('This account has been disabled.');
      sessionStorage.setItem(SESSION, u.id);
      u.lastLoginAt = now();
      audit(u, 'login');
      persist(true);
      return publicUser(u);
    },
    logout() { const u = currentUserRow(); if (u) { audit(u, 'logout'); persist(true); } sessionStorage.removeItem(SESSION); },
    currentUser() { return publicUser(currentUserRow()); },

    // ---- device connectivity (simulated for the demo) ----------------------
    deviceOffline() { return localStorage.getItem(DEVICE) === '1' || navigator.onLine === false; },
    forcedOffline() { return localStorage.getItem(DEVICE) === '1'; },
    setForcedOffline(on) { if (on) localStorage.setItem(DEVICE, '1'); else localStorage.removeItem(DEVICE); emit(); },

    // ---- records ---------------------------------------------------------
    records(filter) {
      const f = filter || {};
      return db.records.filter(r =>
        (!f.status || r.status === f.status) && (!f.type || r.type === f.type) &&
        (!f.district || r.district === f.district) && (!f.createdBy || r.createdBy === f.createdBy));
    },
    record(id) { return db.records.find(r => r.id === id) || null; },

    /** Maker: save a new entry, or resubmit a rejected one (editId). Offline devices queue it instead. */
    submit(input, editId) {
      const user = requireRole('operator');
      const v = BLR.validateRecord(input);
      if (!v.ok) fail('Please correct the highlighted fields.', v.errors);
      if (user.district && v.value.district !== user.district) fail('Your account can only enter records for ' + user.district + ' district.', { district: 'Outside your assigned district.' });
      const meta = { clientId: 'c' + uid(), savedAt: now(), editId: editId || null };
      if (store.deviceOffline()) {
        const box = readOutbox();
        (box[user.id] = box[user.id] || []).push({ clientId: meta.clientId, savedAt: meta.savedAt, editId: meta.editId, value: v.value });
        writeOutbox(box);
        return { queued: true };
      }
      const rec = commit(user, v.value, meta);
      persist();
      return { queued: false, record: rec };
    },

    /** Entries waiting on this device for the signed-in operator. */
    outbox() { const u = currentUserRow(); return u ? readOutbox()[u.id] || [] : []; },
    discardQueued(clientId) {
      const u = requireRole('operator'); const box = readOutbox();
      const gone = (box[u.id] || []).find(x => x.clientId === clientId);
      if (gone && !gone.editId) (gone.value.documents || []).forEach(d => BLR.docs.remove(d.id)); // files of an entry that was never uploaded
      box[u.id] = (box[u.id] || []).filter(x => x.clientId !== clientId); writeOutbox(box);
    },

    /** Push queued entries to the central register. Returns how many were uploaded. */
    sync() {
      const user = currentUserRow();
      if (!user || user.role !== 'operator' || store.deviceOffline()) return 0;
      const box = readOutbox();
      const items = box[user.id] || [];
      if (!items.length) return 0;
      const failed = [];
      let done = 0;
      for (const it of items) {
        try { commit(user, it.value, { clientId: it.clientId, savedAt: it.savedAt, editId: it.editId, offline: true }); done++; }
        catch (e) { failed.push(Object.assign({}, it, { error: e.message })); }
      }
      box[user.id] = failed;
      localStorage.setItem(OUTBOX, JSON.stringify(box));
      persist();
      return done;
    },

    /** Checker: approve or reject a pending request. */
    review(id, action, remarks) {
      const user = requireRole('admin');
      if (action !== 'approved' && action !== 'rejected') fail('Unknown action.');
      const rec = db.records.find(r => r.id === id);
      if (!rec) fail('Record not found.');
      if (rec.status !== 'pending') fail('This request has already been ' + rec.status + '.');
      remarks = String(remarks || '').trim().slice(0, 1000);
      if (action === 'rejected' && !remarks) fail('Give a reason so the operator knows what to correct.');
      const at = now();
      Object.assign(rec, { status: action, reviewedBy: user.id, reviewedByName: user.name, reviewedAt: at, reviewRemarks: remarks, updatedAt: at });
      rec.history.push({ at, byName: user.name, action, remarks });
      audit(user, action, { ref: rec.ref, recordId: rec.id, target: rec.district, details: remarks });
      persist();
      return rec;
    },

    /** Per-district totals from APPROVED records only (the verified register). */
    summary() {
      const blank = () => ({ parcels: 0, acres: 0, irrigated: 0, nonIrrigated: 0, other: 0, encroached: 0, courtCases: 0, residences: 0, units: 0, vacant: 0, items: 0, quantity: 0, value: 0, attention: 0 });
      const by = {}; const total = blank();
      for (const d of BLR.DISTRICTS) by[d.name] = blank();
      for (const r of db.records) {
        if (r.status !== 'approved' || !by[r.district]) continue;
        for (const s of [by[r.district], total]) {
          if (r.type === 'land') {
            const a = Number(r.fields.totalArea) || 0;
            s.parcels++; s.acres += a;
            if (r.fields.category === 'Irrigated') s.irrigated += a; else if (r.fields.category === 'Non-Irrigated') s.nonIrrigated += a; else s.other += a;
            if (r.fields.encroachment === 'Encroached') s.encroached++;
            if (r.fields.courtCase === 'Yes') s.courtCases++;
          } else if (r.type === 'residence') {
            s.residences++; s.units += Number(r.fields.units) || 0;
            if (r.fields.allotmentStatus === 'Vacant') s.vacant++;
          } else if (r.type === 'inventory') {
            const q = Number(r.fields.quantity) || 0;
            s.items++; s.quantity += q; s.value += q * (Number(r.fields.unitCost) || 0);
            if (r.fields.itemCondition !== 'Serviceable') s.attention++;
          }
        }
      }
      total.pending = db.records.filter(r => r.status === 'pending').length;
      return { by, total };
    },

    // ---- users (super admin) ------------------------------------------------
    users() { requireRole('admin'); return db.users.map(publicUser); },
    addUser(input) {
      const me = requireRole('admin');
      const username = String(input.username || '').trim().toLowerCase(), name = String(input.name || '').trim(), password = String(input.password || '');
      const errors = {};
      if (!name) errors.name = 'Name is required.';
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) errors.username = 'Use 3–30 letters, digits, dot, dash or underscore.';
      else if (db.users.some(u => u.username.toLowerCase() === username)) errors.username = 'This username is already taken.';
      if (password.length < 6) errors.password = 'Use at least 6 characters.';
      if (input.role !== 'admin' && input.role !== 'operator') errors.role = 'Choose a role.';
      const district = input.role === 'operator' && input.district ? input.district : null;
      if (district && !BLR.districtFeature(district)) errors.district = 'Unknown district.';
      if (Object.keys(errors).length) fail('Please correct the highlighted fields.', errors);
      const u = { id: 'u' + uid(), username, password, name, role: input.role, district, active: true, createdAt: now() };
      db.users.push(u);
      audit(me, 'user.created', { target: u.username, details: (u.role === 'admin' ? 'Super admin' : 'Data entry operator') + (u.district ? ' · ' + u.district : '') });
      persist();
      return publicUser(u);
    },
    setUserActive(id, active) {
      const me = requireRole('admin');
      if (id === me.id) fail('You cannot disable your own account.');
      const u = db.users.find(x => x.id === id);
      if (!u) fail('User not found.');
      if (!active && u.role === 'admin' && db.users.filter(x => x.role === 'admin' && x.active).length <= 1) fail('At least one super admin must stay active.');
      u.active = !!active;
      audit(me, active ? 'user.enabled' : 'user.disabled', { target: u.username });
      persist();
    },
    /** Change a user's name, role, district or password. */
    updateUser(id, input) {
      const me = requireRole('admin');
      const u = db.users.find(x => x.id === id);
      if (!u) fail('User not found.');
      const name = String(input.name || '').trim(), password = String(input.password || '');
      const errors = {};
      if (!name) errors.name = 'Name is required.';
      if (input.role !== 'admin' && input.role !== 'operator') errors.role = 'Choose a role.';
      else if (u.id === me.id && input.role !== 'admin') errors.role = 'You cannot remove your own super admin role.';
      if (password && password.length < 6) errors.password = 'Use at least 6 characters.';
      const district = input.role === 'operator' && input.district ? input.district : null;
      if (district && !BLR.districtFeature(district)) errors.district = 'Unknown district.';
      if (Object.keys(errors).length) fail('Please correct the highlighted fields.', errors);
      const changes = [];
      if (name !== u.name) changes.push('name');
      if (input.role !== u.role) changes.push('role to ' + (input.role === 'admin' ? 'super admin' : 'data entry operator'));
      if (district !== u.district) changes.push('district to ' + (district || 'all districts'));
      Object.assign(u, { name, role: input.role, district });
      if (changes.length) audit(me, 'user.updated', { target: u.username, details: 'Changed ' + changes.join(', ') });
      if (password) { u.password = password; audit(me, 'user.password', { target: u.username }); }
      persist();
      return publicUser(u);
    },

    // ---- audit log (super admin) --------------------------------------------
    auditLog() { requireRole('admin'); return db.audit || []; },
    logExport(what, count) { const u = requireRole(); audit(u, 'export', { target: what, details: count + ' rows' }); persist(true); },
  });
})();
