// Shared UI helpers: DOM builder, formatting, toasts, the record detail drawer and the records table.
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store;

  /** Tiny DOM builder. Text always goes in as text nodes, never as HTML. */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = true;
      else el.setAttribute(k, v === true ? '' : v);
    }
    add(el, kids);
    return el;
  }
  /** Replace the children of an element (null, false and nested arrays are fine). */
  function set(el, ...kids) { el.replaceChildren(); add(el, kids); }
  function add(el, kids) { for (const k of kids) { if (k == null || k === false) continue; if (Array.isArray(k)) add(el, k); else el.append(k.nodeType ? k : String(k)); } }

  const ICONS = {
    map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4z"/><path d="M9 4v13M15 6.5v13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v6H3v-6l2.5-8z"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.900 1.900 6.500 5.500"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.800c2 .700 3.200 2.400 3.600 5.200"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
    pin: '<path d="M12 21s7-7.500 7-12a7 7 0 1 0-14 0c0 4.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.500"/>',
    download: '<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14"/>',
    sync: '<path d="M4 12a8 8 0 0 1 13.700-5.600L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.700 5.600L4 15.500M4 20v-4.500h4.500"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    file: '<path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z"/><path d="M14 3v4h4"/>',
    box: '<path d="M3.5 7.500 12 3l8.500 4.500v9L12 21l-8.500-4.500z"/><path d="M3.500 7.500 12 12l8.500-4.500M12 12v9"/>',
    wifiOff: '<path d="M3 3l18 18M8.500 16.500a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.600M19 13a10 10 0 0 0-5-2.900M2 9.500A15 15 0 0 1 6.500 6.600M22 9.500a15 15 0 0 0-10-3.800"/><circle cx="12" cy="19.500" r="1"/>',
  };
  function icon(name, size) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 18); s.setAttribute('height', size || 18);
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || ''; // fixed strings above, never user data
    return s;
  }

  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const fmt = {
    int: n => nf0.format(n || 0),
    acres: n => (n >= 1000 ? nf0.format(n) : nf2.format(n || 0)),
    compact: n => (n >= 1e9 ? nf2.format(n / 1e9) + ' B' : n >= 1e6 ? nf1.format(n / 1e6) + ' M' : nf0.format(n || 0)),
    pkr: n => 'PKR ' + (n >= 1e9 ? nf2.format(n / 1e9) + ' billion' : n >= 1e6 ? nf2.format(n / 1e6) + ' million' : nf0.format(n || 0)),
    date: iso => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'),
    dateTime: iso => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'),
  };

  const recordTitle = r => r.fields[BLR.TYPES[r.type].titleKey] || '(untitled)';
  const recordSize = r => (r.type === 'land' ? fmt.acres(r.fields.totalArea) + ' ac'
    : r.type === 'inventory' ? fmt.int(r.fields.quantity) + ' ' + (r.fields.unit || '')
    : fmt.int(r.fields.units) + (r.fields.units === 1 ? ' unit' : ' units'));
  /** Badge colour for an inventory condition: plain when serviceable, amber when repairable, red otherwise. */
  const conditionClass = c => (c === 'Serviceable' ? '' : c === 'Repairable' ? ' badge-warn' : ' badge-bad');
  /** Book value of an inventory record: quantity x unit cost. */
  const recordValue = r => (Number(r.fields.quantity) || 0) * (Number(r.fields.unitCost) || 0);
  const STATUS_LABEL = { pending: 'Pending approval', approved: 'Approved', rejected: 'Rejected', queued: 'Waiting to sync' };
  const statusChip = s => h('span', { class: 'chip chip-' + s }, STATUS_LABEL[s] || s);
  const typeTag = t => h('span', { class: 'tag tag-' + t }, BLR.TYPES[t].label);

  // ---- toasts -------------------------------------------------------------
  let toastBox = null;
  function toast(message, kind) {
    if (!toastBox || !toastBox.isConnected) { toastBox = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(toastBox); }
    const t = h('div', { class: 'toast toast-' + (kind || 'ok') }, message);
    toastBox.append(t);
    setTimeout(() => { t.classList.add('toast-out'); setTimeout(() => t.remove(), 300); }, 3800);
  }

  // ---- basemap switch (used by the main map and the location picker) ------
  function basemapSwitch(map, onChange) {
    const tiles = {
      streets: L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, subdomains: 'abcd', attribution: '© OpenStreetMap contributors © CARTO' }),
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Imagery © Esri and its data providers' }),
    };
    let current = 'plain';
    const buttons = {};
    const el = h('div', { class: 'seg', role: 'group', 'aria-label': 'Base map', title: 'Streets and Satellite need an internet connection' },
      [['plain', 'Plain'], ['streets', 'Streets'], ['satellite', 'Satellite']].map(([key, label]) =>
        (buttons[key] = h('button', { type: 'button', class: key === 'plain' ? 'on' : '', 'aria-pressed': String(key === 'plain'), onclick: () => set(key) }, label))));
    function set(key) {
      if (key === current) return;
      if (tiles[current]) map.removeLayer(tiles[current]);
      if (tiles[key]) tiles[key].addTo(map).bringToBack();
      current = key;
      for (const k in buttons) { buttons[k].classList.toggle('on', k === key); buttons[k].setAttribute('aria-pressed', String(k === key)); }
      map.getContainer().classList.toggle('has-tiles', key !== 'plain');
      if (onChange) onChange(key);
    }
    return { el, get current() { return current; } };
  }

  // ---- record detail drawer -------------------------------------------------
  const drawer = { id: null, el: null, remarks: '', onAction: null };

  function closeDrawer() {
    if (drawer.el) drawer.el.remove();
    drawer.el = null; drawer.id = null; drawer.remarks = '';
    document.removeEventListener('keydown', escClose);
  }
  function escClose(e) { if (e.key === 'Escape') closeDrawer(); }

  function openRecord(id) {
    if (drawer.id !== id) drawer.remarks = '';
    drawer.id = id;
    renderDrawer();
    document.addEventListener('keydown', escClose);
  }
  /** Called after any data change so an open drawer shows the latest state. */
  function refreshDrawer() { if (drawer.id) renderDrawer(); }

  function renderDrawer() {
    const r = store.record(drawer.id), user = store.currentUser();
    if (!r || !user) return closeDrawer();
    const kv = (label, value) => h('div', { class: 'kv' }, h('dt', null, label), h('dd', { class: value === '' || value == null ? 'muted' : '' }, value === '' || value == null ? '—' : String(value)));
    const fields = BLR.FIELDS[r.type].filter(f => BLR.fieldVisible(f, r.fields)).map(f => {
      let v = r.fields[f.key];
      if (f.type === 'number' && v != null) v = f.key === 'totalArea' ? fmt.acres(v) : f.key === 'unitCost' ? 'PKR ' + fmt.int(v) : fmt.int(v);
      if (f.type === 'date' && v) v = fmt.date(v);
      return h('div', { class: 'kv' + (f.wide ? ' kv-wide' : '') }, h('dt', null, f.label), h('dd', { class: v === '' || v == null ? 'muted' : '' }, v === '' || v == null ? '—' : String(v)));
    });

    const docs = r.documents || [];
    const docsBlock = !BLR.TYPES[r.type].documents ? null : [
      h('h3', null, 'Documents'),
      docs.length ? h('ul', { class: 'doc-list' }, docs.map(d => h('li', null, icon('file', 18), h('span', { class: 'grow' }, h('span', { class: 'doc-name' }, d.name), h('small', null, BLR.docs.size(d.size))),
        h('button', { class: 'btn btn-small', type: 'button', onclick: () => BLR.docs.view(d) }, 'Open'))))
        : h('p', { class: 'muted doc-none' }, 'No documents attached.')];

    const actions = [];
    if (user.role === 'admin' && r.status === 'pending') {
      const ta = h('textarea', { rows: 2, placeholder: 'Remarks for the operator (required when rejecting)', value: drawer.remarks, oninput: e => (drawer.remarks = e.target.value) });
      const err = h('p', { class: 'field-error' });
      const act = action => () => {
        try { store.review(r.id, action, drawer.remarks); drawer.remarks = ''; toast(r.ref + (action === 'approved' ? ' approved and added to the register.' : ' rejected and returned to the operator.'), action === 'approved' ? 'ok' : 'warn'); }
        catch (e) { err.textContent = e.message; ta.focus(); }
      };
      actions.push(h('div', { class: 'review-box' },
        h('label', { class: 'lbl' }, 'Checker decision'), ta, err,
        h('div', { class: 'row' },
          h('button', { class: 'btn btn-danger', type: 'button', onclick: act('rejected') }, icon('x', 16), 'Reject'),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: act('approved') }, icon('check', 16), 'Approve'))));
    }
    if (user.role === 'operator' && r.createdBy === user.id && r.status === 'rejected') {
      actions.push(h('a', { class: 'btn btn-primary', href: '#/entry/' + r.id, onclick: closeDrawer }, 'Edit & resubmit'));
    }
    if (r.status === 'approved' && r.lat != null) {
      actions.push(h('a', { class: 'btn', href: '#/map/' + encodeURIComponent(r.district) + '/' + r.id, onclick: closeDrawer }, icon('pin', 16), 'Show on map'));
    }

    const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Record ' + r.ref },
      h('header', { class: 'drawer-head' },
        h('div', null,
          h('div', { class: 'row gap-s' }, h('span', { class: 'ref' }, r.ref), typeTag(r.type), statusChip(r.status), r.sample ? h('span', { class: 'tag tag-sample', title: 'Generated sample record' }, 'Sample') : null),
          h('h2', null, recordTitle(r)),
          h('p', { class: 'sub' }, r.tehsil + ' tehsil · ' + r.district + ' district · ' + r.division + ' division')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: closeDrawer }, icon('x'))),
      h('div', { class: 'drawer-body' },
        r.status === 'rejected' ? h('div', { class: 'callout callout-bad' }, h('strong', null, 'Returned by ' + (r.reviewedByName || 'checker') + ': '), r.reviewRemarks) : null,
        h('h3', null, BLR.TYPES[r.type].title),
        h('dl', { class: 'kvs' },
          h('div', { class: 'kv kv-wide' }, h('dt', null, 'Name of Directorate / College'), h('dd', null, r.directorate)),
          fields,
          r.type === 'inventory' && r.fields.unitCost ? kv('Total Value', 'PKR ' + fmt.int(recordValue(r))) : null,
          kv('Coordinates', r.lat != null ? r.lat.toFixed(5) + '° N, ' + r.lng.toFixed(5) + '° E' : ''),
          kv('Division', r.division)),
        docsBlock,
        h('h3', null, 'Certificate'),
        h('p', { class: 'cert' }, BLR.CERTIFICATE[r.type]),
        h('dl', { class: 'kvs' }, kv('Certified by', r.certifiedName), kv('Designation', r.certifiedDesignation)),
        h('h3', null, 'Maker–checker trail'),
        h('ol', { class: 'trail' }, r.history.map(e => h('li', { class: 'trail-' + e.action },
          h('div', null, h('strong', null, e.action.charAt(0).toUpperCase() + e.action.slice(1)), ' by ' + e.byName),
          h('time', null, fmt.dateTime(e.at)),
          e.remarks ? h('p', null, e.remarks) : null)))),
      actions.length ? h('footer', { class: 'drawer-foot' }, actions) : null);

    const wrap = h('div', { class: 'drawer-wrap' }, h('div', { class: 'scrim', onclick: closeDrawer }), panel);
    const scroll = drawer.el ? drawer.el.querySelector('.drawer-body').scrollTop : 0;
    if (drawer.el) { wrap.classList.add('no-anim'); drawer.el.replaceWith(wrap); } else document.body.append(wrap);
    drawer.el = wrap;
    panel.querySelector('.drawer-body').scrollTop = scroll;
  }

  // ---- records table --------------------------------------------------------
  function recordsTable(rows, opts) {
    opts = opts || {};
    if (!rows.length) return h('div', { class: 'empty' }, opts.empty || 'No records match.');
    return h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null,
        h('th', null, 'Reference'), h('th', null, 'Type'), h('th', null, 'Location / item'), h('th', null, 'District'),
        h('th', { class: 'num' }, 'Size / qty'), opts.hideMaker ? null : h('th', null, 'Submitted by'), h('th', null, 'Submitted'), h('th', null, 'Status'), h('th', null, ''))),
      h('tbody', null, rows.map(r => h('tr', { tabindex: '0', onclick: () => openRecord(r.id), onkeydown: e => { if (e.key === 'Enter') openRecord(r.id); } },
        h('td', null, h('span', { class: 'ref' }, r.ref)),
        h('td', null, typeTag(r.type)),
        h('td', null, h('div', { class: 'cell-main' }, recordTitle(r)), r.status === 'rejected' && opts.showRemarks ? h('div', { class: 'cell-note' }, r.reviewRemarks) : null),
        h('td', null, r.district, h('div', { class: 'cell-sub' }, r.tehsil)),
        h('td', { class: 'num' }, recordSize(r)),
        opts.hideMaker ? null : h('td', null, r.createdByName),
        h('td', null, fmt.date(r.createdAt)),
        h('td', null, statusChip(r.status)),
        h('td', { class: 'num' }, h('span', { class: 'link' }, opts.action ? opts.action(r) : 'View')))))));
  }

  function downloadCsv(filename, rows) {
    const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const blob = new Blob(['﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /** The "Powered by Apexora Technologies" credit with its logo. */
  const poweredBy = () => h('a', { class: 'powered', href: 'https://apexora-website.vercel.app/', target: '_blank', rel: 'noopener' },
    h('span', { class: 'powered-mark' }, h('img', { src: 'assets/apexora-mark.webp', alt: '', width: 30, height: 22 })),
    h('span', null, 'Powered by ', h('strong', null, 'Apexora Technologies')));

  BLR.ui = { poweredBy, h, set, icon, fmt, toast, statusChip, typeTag, recordTitle, recordSize, recordValue, conditionClass, basemapSwitch, openRecord, closeDrawer, refreshDrawer, recordsTable, downloadCsv, STATUS_LABEL };
  BLR.views = {};

  // Colours for charts and map markers. Categorical hues are the first three slots of a
  // palette checked for colour-blind separation; status colours are reserved for request state.
  BLR.COLORS = {
    category: { Irrigated: '#257de0', 'Non-Irrigated': '#f47230', Other: '#00b894' },
    residence: '#3b4a42',
    inventory: '#6a4ce2',
    series: '#257de0',
    status: { approved: '#0aac23', pending: '#fbb315', rejected: '#dc3c3d' },
  };
  BLR.ACTIONS = {
    login: { label: 'Signed in', group: 'access' }, logout: { label: 'Signed out', group: 'access' },
    submitted: { label: 'Submitted entry', group: 'entries' }, resubmitted: { label: 'Resubmitted entry', group: 'entries' },
    approved: { label: 'Approved request', group: 'decisions' }, rejected: { label: 'Rejected request', group: 'decisions' },
    'user.created': { label: 'Created account', group: 'users' }, 'user.updated': { label: 'Updated account', group: 'users' },
    'user.disabled': { label: 'Disabled account', group: 'users' }, 'user.enabled': { label: 'Enabled account', group: 'users' },
    'user.password': { label: 'Reset password', group: 'users' }, export: { label: 'Exported data', group: 'exports' },
  };
})();
