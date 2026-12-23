// Inventory register: vehicles, machinery, equipment and stores held by the department.
// Shows APPROVED inventory records only. New items are entered on the Inventory Form
// ("New entry") and pass through the same maker-checker approval as land and residencies.
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store, { h, set, icon, fmt, toast, recordValue, conditionClass, openRecord, downloadCsv } = BLR.ui;
  const { barList, card, tile, hideTip } = BLR.viz;

  BLR.views.inventory = function (main) {
    const user = store.currentUser();
    let category = '', condition = '', district = '', q = '';
    const tiles = h('div', { class: 'kpis kpis-wide' });
    const charts = h('div', { class: 'inv-grid' });
    const tableSlot = h('div'), countEl = h('p', { class: 'sub' }), pendingNote = h('span', { class: 'sub' });

    const select = (label, options, onPick) => h('select', { 'aria-label': label, onchange: e => onPick(e.target.value) }, options);

    main.append(h('div', { class: 'page' },
      h('header', { class: 'page-head' },
        h('div', null, h('h1', null, 'Inventory'), h('p', { class: 'sub' }, 'Verified vehicles, machinery, equipment and stores held by the department')),
        h('div', { class: 'row' },
          user.role === 'admin' ? h('button', { class: 'btn', type: 'button', onclick: exportCsv }, icon('download', 16), 'Export CSV') : null,
          user.role === 'operator' ? h('a', { class: 'btn btn-primary', href: '#/entry/new/inventory' }, icon('plus', 16), 'New inventory entry') : null)),
      tiles,
      charts,
      h('section', { class: 'card' },
        h('div', { class: 'card-bar' },
          h('div', { class: 'search' }, icon('search', 16), h('input', { type: 'search', placeholder: 'Search item, make, serial no., office, custodian', 'aria-label': 'Search inventory', oninput: e => { q = e.target.value; drawTable(); } })),
          h('div', { class: 'filters' },
            select('Category', [h('option', { value: '' }, 'All categories'), BLR.INVENTORY_CATEGORIES.map(c => h('option', { value: c }, c))], v => { category = v; drawTable(); }),
            select('Condition', [h('option', { value: '' }, 'Any condition'), BLR.INVENTORY_CONDITIONS.map(c => h('option', { value: c }, c))], v => { condition = v; drawTable(); }),
            select('District', [h('option', { value: '' }, 'All districts'), BLR.DISTRICTS.map(d => h('option', { value: d.name }, d.name))], v => { district = v; drawTable(); }))),
        h('div', { class: 'card-note' }, countEl, pendingNote),
        tableSlot)));

    const approved = () => store.records({ type: 'inventory', status: 'approved' });

    function rows() {
      const needle = q.trim().toLowerCase();
      return approved()
        .filter(r => (!category || r.fields.itemCategory === category) && (!condition || r.fields.itemCondition === condition) && (!district || r.district === district) &&
          (!needle || [r.ref, r.fields.itemName, r.fields.makeModel, r.fields.serialNo, r.fields.storeLocation, r.fields.custodianName, r.fields.custodianDesignation, r.district, r.tehsil].some(v => String(v || '').toLowerCase().includes(needle))))
        .sort((a, b) => recordValue(b) - recordValue(a) || a.ref.localeCompare(b.ref));
    }

    function drawSummary() {
      hideTip();
      const all = approved();
      const value = all.reduce((s, r) => s + recordValue(r), 0);
      const quantity = all.reduce((s, r) => s + (Number(r.fields.quantity) || 0), 0);
      const ok = all.filter(r => r.fields.itemCondition === 'Serviceable').length;
      const attention = all.length - ok;
      const pending = store.records({ type: 'inventory', status: 'pending' }).length;
      const districts = new Set(all.map(r => r.district)).size;

      set(tiles,
        tile('Inventory records', fmt.int(all.length), 'in ' + districts + ' of ' + BLR.DISTRICTS.length + ' districts'),
        tile('Total quantity', fmt.int(quantity), 'pieces, sets and bags'),
        tile('Book value (PKR)', fmt.compact(value), 'quantity × unit cost'),
        tile('Serviceable', all.length ? Math.round((ok / all.length) * 100) + '%' : '—', ok + ' of ' + all.length + ' records'),
        tile('Needs attention', fmt.int(attention), 'repairable, unserviceable or condemned', attention ? 'kpi-warn' : ''),
        tile('Awaiting approval', fmt.int(pending), pending ? 'not yet in the register' : 'queue is clear', pending ? 'kpi-pending' : ''));

      const cats = BLR.INVENTORY_CATEGORIES.map(k => { const list = all.filter(r => r.fields.itemCategory === k); return { name: k, value: list.reduce((s, r) => s + recordValue(r), 0), n: list.length, note: list.length + (list.length === 1 ? ' record' : ' records') }; })
        .filter(c => c.n).sort((a, b) => b.value - a.value);
      const cond = BLR.INVENTORY_CONDITIONS.map(k => ({ name: k, value: all.filter(r => r.fields.itemCondition === k).length }));
      set(charts,
        card('Book value by category', fmt.pkr(value) + ' across ' + cats.length + ' categories', barList(cats, 'book value', fmt.pkr, 'viz-bars-wide'),
          { head: ['Category', 'Book value', 'Records'], rows: cats.map(c => [c.name, fmt.pkr(c.value), c.n]) }, 'inv-wide'),
        card('Records by condition', all.length + ' approved inventory records', barList(cond, 'records'),
          { head: ['Condition', 'Records'], rows: cond.map(c => [c.name, c.value]) }));
      pendingNote.textContent = pending ? pending + (pending === 1 ? ' entry is' : ' entries are') + ' awaiting approval and not listed here.' : '';
    }

    function drawTable() {
      const list = rows();
      countEl.textContent = list.length + (list.length === 1 ? ' record' : ' records') + ' · highest value first';
      if (!list.length) return set(tableSlot, h('div', { class: 'empty' }, approved().length ? 'No inventory records match these filters.' : 'No approved inventory records yet.'));
      set(tableSlot, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', null, h('tr', null,
          h('th', null, 'Reference'), h('th', null, 'Item'), h('th', null, 'Category'), h('th', null, 'Kept at'),
          h('th', { class: 'num' }, 'Quantity'), h('th', null, 'Condition'), h('th', null, 'Custodian'), h('th', { class: 'num' }, 'Value (PKR)'))),
        h('tbody', null, list.map(r => {
          const f = r.fields;
          return h('tr', { tabindex: '0', onclick: () => openRecord(r.id), onkeydown: e => { if (e.key === 'Enter') openRecord(r.id); } },
            h('td', null, h('span', { class: 'ref' }, r.ref)),
            h('td', null, h('div', { class: 'cell-main' }, f.itemName), h('div', { class: 'cell-sub' }, [f.makeModel, f.serialNo].filter(Boolean).join(' · ') || '—')),
            h('td', null, f.itemCategory),
            h('td', null, f.storeLocation, h('div', { class: 'cell-sub' }, r.district + ' district')),
            h('td', { class: 'num nowrap' }, fmt.int(f.quantity) + ' ' + f.unit),
            h('td', null, h('span', { class: 'badge' + conditionClass(f.itemCondition) }, f.itemCondition)),
            h('td', null, f.custodianName ? [f.custodianName, h('div', { class: 'cell-sub' }, f.custodianDesignation)] : h('span', { class: 'muted' }, 'In store')),
            h('td', { class: 'num' }, f.unitCost ? fmt.int(recordValue(r)) : h('span', { class: 'muted' }, '—')));
        })))));
    }

    function exportCsv() {
      const list = rows();
      const defs = BLR.FIELDS.inventory;
      downloadCsv('inventory-register.csv', [
        ['Reference', 'Division', 'District', 'Tehsil', 'Directorate / College', ...defs.map(f => f.label), 'Total Value (PKR)', 'Certified by', 'Approved by', 'Approved on'],
        ...list.map(r => [r.ref, r.division, r.district, r.tehsil, r.directorate, ...defs.map(f => r.fields[f.key]), recordValue(r), r.certifiedName, r.reviewedByName, r.reviewedAt]),
      ]);
      store.logExport('Inventory register (CSV)', list.length);
      toast('Exported ' + list.length + ' inventory records to CSV.');
    }

    return { update() { drawSummary(); drawTable(); }, destroy: hideTip };
  };
})();
