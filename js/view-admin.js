// Super admin (checker): approval queue, full register and user accounts.
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store, { h, set, icon, fmt, toast, recordTitle, recordsTable, downloadCsv, STATUS_LABEL } = BLR.ui;

  const districtOptions = current => [h('option', { value: '' }, 'All districts'), BLR.DISTRICTS.map(d => h('option', { value: d.name, selected: d.name === current }, d.name))];
  const typeOptions = current => [h('option', { value: '' }, 'All registers'), Object.keys(BLR.TYPES).map(k => h('option', { value: k, selected: k === current }, BLR.TYPES[k].proforma.startsWith(BLR.TYPES[k].label) ? BLR.TYPES[k].proforma : BLR.TYPES[k].proforma + ' – ' + BLR.TYPES[k].label))];

  // ------------------------------------------------------------- Approvals
  BLR.views.approvals = function (main) {
    let status = 'pending', type = '', district = '';
    function draw() {
      const count = st => store.records({ status: st }).length;
      const rows = store.records({ status, type, district }).sort((a, b) => (status === 'pending' ? a.createdAt.localeCompare(b.createdAt) : b.updatedAt.localeCompare(a.updatedAt)));
      const tabBtn = (key, label) => h('button', { type: 'button', class: 'tab' + (status === key ? ' on' : ''), onclick: () => { status = key; draw(); } }, label, h('span', { class: 'count' }, count(key)));
      set(main, h('div', { class: 'page' },
        h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Approval requests'), h('p', { class: 'sub' }, 'Entries from data entry operators. Only approved entries appear on the map and in the totals.'))),
        h('section', { class: 'card' },
          h('div', { class: 'card-bar' },
            h('div', { class: 'tabs' }, tabBtn('pending', 'Pending'), tabBtn('approved', 'Approved'), tabBtn('rejected', 'Rejected')),
            h('div', { class: 'filters' },
              h('select', { 'aria-label': 'Register', onchange: e => { type = e.target.value; draw(); } }, typeOptions(type)),
              h('select', { 'aria-label': 'District', onchange: e => { district = e.target.value; draw(); } }, districtOptions(district)))),
          recordsTable(rows, { action: r => (r.status === 'pending' ? 'Review' : 'View'), empty: status === 'pending' ? 'No requests are waiting for a decision.' : 'No ' + status + ' requests match these filters.' }))));
    }
    return { update: draw };
  };

  // ------------------------------------------------------------ All records
  BLR.views.records = function (main) {
    let status = '', type = '', district = '', q = '';
    const tableSlot = h('div'), countEl = h('p', { class: 'sub' });
    function rows() {
      const needle = q.trim().toLowerCase();
      return store.records({ status, type, district })
        .filter(r => !needle || [r.ref, recordTitle(r), r.tehsil, r.district, r.directorate, r.createdByName].some(v => String(v).toLowerCase().includes(needle)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    function drawTable() {
      const list = rows();
      countEl.textContent = list.length + (list.length === 1 ? ' record' : ' records');
      set(tableSlot, recordsTable(list, { empty: 'No records match these filters.' }));
    }
    function exportCsv() {
      const list = rows();
      const keys = [...new Set(Object.keys(BLR.FIELDS).flatMap(t => BLR.FIELDS[t].map(f => f.key)))];
      const label = k => { for (const t in BLR.FIELDS) { const f = BLR.FIELDS[t].find(x => x.key === k); if (f) return f.label; } return k; };
      downloadCsv('land-inventory-register.csv', [
        ['Reference', 'Form', 'Status', 'Division', 'District', 'Tehsil', 'Directorate / College', 'Latitude', 'Longitude', ...keys.map(label), 'Documents', 'Certified by', 'Designation', 'Submitted by', 'Submitted on', 'Reviewed by', 'Reviewed on', 'Review remarks'],
        ...list.map(r => [r.ref, BLR.TYPES[r.type].proforma, STATUS_LABEL[r.status], r.division, r.district, r.tehsil, r.directorate, r.lat, r.lng, ...keys.map(k => r.fields[k]), (r.documents || []).map(d => d.name).join('; '), r.certifiedName, r.certifiedDesignation, r.createdByName, r.createdAt, r.reviewedByName, r.reviewedAt, r.reviewRemarks]),
      ]);
      store.logExport('Records register (CSV)', list.length);
      toast('Exported ' + list.length + ' records to CSV.');
    }
    main.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' },
        h('div', null, h('h1', null, 'All records'), countEl),
        h('button', { class: 'btn', type: 'button', onclick: exportCsv }, icon('download', 16), 'Export CSV')),
      h('section', { class: 'card' },
        h('div', { class: 'card-bar' },
          h('div', { class: 'search' }, icon('search', 16), h('input', { type: 'search', placeholder: 'Search reference, location, item, tehsil, operator', 'aria-label': 'Search records', oninput: e => { q = e.target.value; drawTable(); } })),
          h('div', { class: 'filters' },
            h('select', { 'aria-label': 'Status', onchange: e => { status = e.target.value; drawTable(); } }, h('option', { value: '' }, 'Any status'), ['pending', 'approved', 'rejected'].map(s => h('option', { value: s }, STATUS_LABEL[s]))),
            h('select', { 'aria-label': 'Register', onchange: e => { type = e.target.value; drawTable(); } }, typeOptions('')),
            h('select', { 'aria-label': 'District', onchange: e => { district = e.target.value; drawTable(); } }, districtOptions('')))),
        tableSlot)));
    return { update: drawTable };
  };

  // -------------------------------------------------------------- Audit log
  BLR.views.audit = function (main) {
    const GROUPS = { '': 'All activity', access: 'Sign-ins', entries: 'Submissions', decisions: 'Approvals and rejections', users: 'Account changes', exports: 'Exports' };
    let group = '', userId = '', q = '', limit = 100;
    const slot = h('div'), countEl = h('p', { class: 'sub' }), userSel = h('select', { 'aria-label': 'User', onchange: e => { userId = e.target.value; limit = 100; draw(); } });
    const label = a => (BLR.ACTIONS[a] || { label: a }).label;

    function rows() {
      const needle = q.trim().toLowerCase();
      return store.auditLog()
        .filter(e => (!group || (BLR.ACTIONS[e.action] || {}).group === group) && (!userId || e.userId === userId) &&
          (!needle || [e.userName, label(e.action), e.ref, e.target, e.details].some(v => String(v || '').toLowerCase().includes(needle))))
        .sort((a, b) => b.at.localeCompare(a.at));
    }
    function draw() {
      const users = store.users();
      set(userSel, h('option', { value: '' }, 'All users'), users.map(u => h('option', { value: u.id, selected: u.id === userId }, u.name)));
      const list = rows();
      countEl.textContent = list.length + (list.length === 1 ? ' event' : ' events') + ' · newest first';
      if (!list.length) return set(slot, h('div', { class: 'empty' }, 'No activity matches these filters.'));
      set(slot,
        h('div', { class: 'table-wrap' }, h('table', { class: 'table table-static' },
          h('thead', null, h('tr', null, h('th', null, 'When'), h('th', null, 'Who'), h('th', null, 'Action'), h('th', null, 'Record / account'), h('th', null, 'Details'))),
          h('tbody', null, list.slice(0, limit).map(e => h('tr', null,
            h('td', { class: 'nowrap' }, fmt.dateTime(e.at)),
            h('td', null, h('div', { class: 'cell-main' }, e.userName), h('div', { class: 'cell-sub' }, e.role === 'admin' ? 'Super admin' : e.role === 'operator' ? 'Data entry operator' : '')),
            h('td', null, h('span', { class: 'act act-' + ((BLR.ACTIONS[e.action] || {}).group || 'other') + (e.action === 'rejected' || e.action === 'user.disabled' ? ' act-bad' : '') }, label(e.action))),
            h('td', null, e.recordId && store.record(e.recordId)
              ? h('button', { type: 'button', class: 'link-ref', onclick: () => BLR.ui.openRecord(e.recordId) }, e.ref)
              : h('span', { class: e.ref || e.target ? 'ref' : 'muted' }, e.ref || e.target || '—'),
              e.recordId && e.target ? h('div', { class: 'cell-sub' }, e.target) : null),
            h('td', { class: 'cell-details' }, e.details || h('span', { class: 'muted' }, '—'))))))),
        list.length > limit ? h('div', { class: 'more' }, h('button', { class: 'btn', type: 'button', onclick: () => { limit += 200; draw(); } }, 'Show more (' + (list.length - limit) + ' older)')) : null);
    }
    function exportCsv() {
      const list = rows();
      downloadCsv('audit-log.csv', [['When', 'User', 'Role', 'Action', 'Record', 'District / account', 'Details'], ...list.map(e => [e.at, e.userName, e.role, label(e.action), e.ref, e.target, e.details])]);
      store.logExport('Audit log (CSV)', list.length);
      toast('Exported ' + list.length + ' audit events to CSV.');
    }
    main.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' },
        h('div', null, h('h1', null, 'Audit log'), countEl),
        h('button', { class: 'btn', type: 'button', onclick: exportCsv }, icon('download', 16), 'Export CSV')),
      h('section', { class: 'card' },
        h('div', { class: 'card-bar' },
          h('div', { class: 'search' }, icon('search', 16), h('input', { type: 'search', placeholder: 'Search user, reference, district, remarks', 'aria-label': 'Search audit log', oninput: e => { q = e.target.value; limit = 100; draw(); } })),
          h('div', { class: 'filters' },
            h('select', { 'aria-label': 'Activity type', onchange: e => { group = e.target.value; limit = 100; draw(); } }, Object.keys(GROUPS).map(k => h('option', { value: k }, GROUPS[k]))),
            userSel)),
        slot)));
    return { update: draw };
  };

  // ------------------------------------------------------------------ Users
  BLR.views.users = function (main) {
    const blank = () => ({ id: null, name: '', username: '', password: '', role: 'operator', district: '' });
    let errors = {}, draft = blank();
    const listSlot = h('div'), tiles = h('div', { class: 'kpis kpis-wide' });
    const formSlot = h('form', { class: 'user-form', novalidate: true, onsubmit: save });

    function save(e) {
      e.preventDefault();
      try {
        const u = draft.id ? store.updateUser(draft.id, draft) : store.addUser(draft);
        toast(draft.id ? 'Account for ' + u.name + ' updated.' : 'Account created for ' + u.name + '.');
        errors = {}; draft = blank(); drawForm();
      } catch (err) { errors = err.errors || {}; drawForm(); if (!err.errors) toast(err.message, 'warn'); }
    }
    function field(key, label, input, hint) {
      return h('div', { class: 'field' + (errors[key] ? ' invalid' : '') }, h('label', { for: 'u-' + key }, label), input, hint ? h('p', { class: 'hint' }, hint) : null, h('p', { class: 'field-error' }, errors[key] || ''));
    }
    function drawForm() {
      const editing = !!draft.id;
      set(formSlot,
        h('h2', null, editing ? 'Edit account' : 'Add an account'),
        field('name', 'Full name', h('input', { id: 'u-name', type: 'text', value: draft.name, oninput: e => (draft.name = e.target.value) })),
        field('username', 'Username', h('input', { id: 'u-username', type: 'text', autocomplete: 'off', disabled: editing, value: draft.username, oninput: e => (draft.username = e.target.value) })),
        field('password', editing ? 'New password' : 'Initial password', h('input', { id: 'u-password', type: 'text', autocomplete: 'off', value: draft.password, oninput: e => (draft.password = e.target.value) }), editing ? 'Leave empty to keep the current password.' : null),
        field('role', 'Role', h('select', { id: 'u-role', onchange: e => { draft.role = e.target.value; drawForm(); } },
          h('option', { value: 'operator', selected: draft.role === 'operator' }, 'Data entry operator (maker)'), h('option', { value: 'admin', selected: draft.role === 'admin' }, 'Super admin (checker)'))),
        draft.role === 'operator' ? field('district', 'Assigned district', h('select', { id: 'u-district', onchange: e => (draft.district = e.target.value) },
          h('option', { value: '' }, 'All districts'), BLR.DISTRICTS.map(d => h('option', { value: d.name, selected: d.name === draft.district }, d.name)))) : null,
        h('div', { class: 'row' },
          h('button', { class: 'btn btn-primary grow', type: 'submit' }, editing ? 'Save changes' : [icon('plus', 16), 'Create account']),
          editing ? h('button', { class: 'btn', type: 'button', onclick: () => { draft = blank(); errors = {}; drawForm(); } }, 'Cancel') : null));
    }
    function drawList() {
      const me = store.currentUser();
      const users = store.users();
      const all = store.records();
      const n = f => users.filter(f).length;
      const tile = (label, value, note) => h('div', { class: 'kpi' }, h('div', { class: 'kpi-label' }, label), h('div', { class: 'kpi-value' }, value), h('div', { class: 'kpi-note' }, note));
      const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
      set(tiles,
        tile('Accounts', users.length, n(u => u.active) + ' active · ' + n(u => !u.active) + ' disabled'),
        tile('Data entry operators', n(u => u.role === 'operator'), n(u => u.role === 'operator' && u.district) + ' limited to one district'),
        tile('Super admins', n(u => u.role === 'admin'), 'can approve and manage users'),
        tile('Signed in this week', n(u => u.lastLoginAt && u.lastLoginAt > weekAgo), 'of ' + users.length + ' accounts'));
      set(listSlot, h('div', { class: 'table-wrap' }, h('table', { class: 'table table-static' },
        h('thead', null, h('tr', null, h('th', null, 'Name'), h('th', null, 'Role'), h('th', { class: 'num' }, 'Entries'), h('th', null, 'Last sign-in'), h('th', null, 'Status'), h('th', null, ''))),
        h('tbody', null, users.map(u => {
          const mine = all.filter(r => r.createdBy === u.id);
          return h('tr', { class: draft.id === u.id ? 'row-editing' : '' },
            h('td', null, h('div', { class: 'cell-main' }, u.name), h('div', { class: 'cell-sub' }, u.username + (u.id === me.id ? ' · you' : ''))),
            h('td', null, u.role === 'admin' ? 'Super admin' : 'Data entry operator', h('div', { class: 'cell-sub' }, u.role === 'admin' ? 'Checker' : u.district ? u.district + ' district only' : 'All districts')),
            h('td', { class: 'num' }, u.role === 'admin' ? '—' : [String(mine.length), h('div', { class: 'cell-sub' }, mine.filter(r => r.status === 'approved').length + ' approved')]),
            h('td', null, u.lastLoginAt ? fmt.dateTime(u.lastLoginAt) : h('span', { class: 'muted' }, 'Never')),
            h('td', null, h('span', { class: 'chip ' + (u.active ? 'chip-approved' : 'chip-rejected') }, u.active ? 'Active' : 'Disabled')),
            h('td', { class: 'num nowrap' },
              h('button', { class: 'btn btn-small', type: 'button', onclick: () => { draft = { id: u.id, name: u.name, username: u.username, password: '', role: u.role, district: u.district || '' }; errors = {}; drawForm(); drawList(); } }, 'Edit'), ' ',
              u.id === me.id ? null : h('button', { class: 'btn btn-small' + (u.active ? ' btn-danger' : ''), type: 'button', onclick: () => { try { store.setUserActive(u.id, !u.active); } catch (e) { toast(e.message, 'warn'); } } }, u.active ? 'Disable' : 'Enable')));
        })))));
    }
    main.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' }, h('div', null, h('h1', null, 'Users'), h('p', { class: 'sub' }, 'Who can enter data and who can approve it'))),
      tiles,
      h('div', { class: 'users-grid' }, h('section', { class: 'card' }, listSlot), h('section', { class: 'card' }, formSlot))));
    drawForm();
    return { update: drawList };
  };
})();
