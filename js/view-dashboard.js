// Super admin dashboard: headline figures and charts over the whole register.
// Charts are plain HTML (no chart library) so the page keeps working offline and prints cleanly.
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store, { h, set, icon, fmt } = BLR.ui;
  const C = BLR.COLORS;
  const DAY = 86400000;

  // ---- one shared tooltip: values lead, labels follow ----------------------
  let tipEl = null;
  function hideTip() { if (tipEl) tipEl.hidden = true; }
  function tip(el, value, label) {
    el.tabIndex = 0;
    el.setAttribute('aria-label', label + ': ' + value);
    const show = e => {
      if (!tipEl || !tipEl.isConnected) { tipEl = h('div', { class: 'viz-tip', role: 'tooltip' }); document.body.append(tipEl); }
      set(tipEl, h('strong', null, value), h('span', null, label));
      tipEl.hidden = false;
      const r = el.getBoundingClientRect();
      const x = e.clientX != null && e.type !== 'focus' ? e.clientX : r.left + r.width / 2;
      const y = e.clientY != null && e.type !== 'focus' ? e.clientY : r.top;
      const w = tipEl.offsetWidth, ht = tipEl.offsetHeight;
      tipEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)) + 'px';
      tipEl.style.top = (y - ht - 12 < 8 ? y + 16 : y - ht - 12) + 'px';
    };
    el.addEventListener('pointermove', show); el.addEventListener('focus', show);
    el.addEventListener('pointerleave', hideTip); el.addEventListener('blur', hideTip);
    return el;
  }

  // ---- chart pieces --------------------------------------------------------
  /** One whole split into parts: tall segmented bar with a legend. parts: [{name, value, color, ink}] */
  function segmentedBar(parts, unit) {
    const total = parts.reduce((s, p) => s + p.value, 0);
    if (!total) return h('div', { class: 'viz-empty' }, 'No data for this selection.');
    const share = p => Math.round((p.value / total) * 100);
    return h('div', { class: 'viz-seg-wrap' },
      h('div', { class: 'viz-seg' }, parts.filter(p => p.value > 0).map(p =>
        tip(h('div', { class: 'viz-seg-part', style: 'flex-grow:' + p.value + ';background:' + p.color + ';color:' + (p.ink || '#fff') }, share(p) >= 9 ? share(p) + '%' : null),
          fmt.acres(p.value) + ' ' + unit + ' · ' + share(p) + '%', p.name))),
      h('div', { class: 'viz-legend' }, parts.map(p => h('span', null, h('i', { style: 'background:' + p.color }), p.name))));
  }

  /** Ranked horizontal bars, one series, value at the tip. rows: [{name, value, note}] */
  function barList(rows, unit, format, cls) {
    const max = Math.max(0, ...rows.map(r => r.value));
    if (!max) return h('div', { class: 'viz-empty' }, 'No data for this selection.');
    const f = format || fmt.int;
    return h('div', { class: 'viz-bars ' + (cls || '') }, rows.map(r =>
      tip(h('div', { class: 'viz-bar-row' },
        h('span', { class: 'viz-bar-name' }, r.name),
        h('span', { class: 'viz-bar-track' }, h('i', { style: 'width:' + (r.value / max) * 100 + '%;background:' + C.series })),
        h('span', { class: 'viz-bar-val' }, f(r.value))),
      f(r.value) + ' ' + unit + (r.note ? ' · ' + r.note : ''), r.name)));
  }

  /** Columns over time, one series, with a light value axis. points: [{label, value, title}] */
  function columns(points, unit) {
    const max = Math.max(0, ...points.map(p => p.value));
    if (!max) return h('div', { class: 'viz-empty' }, 'No submissions in this period.');
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(s => max / s <= 4) || 1000;
    const top = Math.ceil(max / step) * step;
    const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
    const peak = points.reduce((a, b) => (b.value > a.value ? b : a));
    return h('div', { class: 'viz-cols' },
      h('div', { class: 'viz-plot' },
        ticks.map(v => h('div', { class: 'viz-grid' + (v === 0 ? ' base' : ''), style: 'bottom:' + (v / top) * 100 + '%' }, h('span', null, v))),
        h('div', { class: 'viz-col-row' }, points.map(p =>
          tip(h('div', { class: 'viz-col-slot' },
            h('i', { style: 'height:' + (p.value / top) * 100 + '%;background:' + C.series }, p === peak ? h('b', null, p.value) : null)),
          p.value + ' ' + unit, p.title)))),
      h('div', { class: 'viz-x' }, points.map(p => h('span', null, p.label))));
  }

  /** A chart card with a table twin, so every number is readable without hovering. */
  function card(title, subtitle, chart, table, cls) {
    let showTable = false;
    const body = h('div', { class: 'viz-body' });
    const toggle = h('button', { type: 'button', class: 'btn btn-small viz-toggle', 'aria-pressed': 'false', onclick: () => { showTable = !showTable; draw(); } });
    function draw() {
      toggle.textContent = showTable ? 'Chart' : 'Table';
      toggle.setAttribute('aria-pressed', String(showTable));
      set(body, showTable ? h('table', { class: 'table table-static viz-table' },
        h('thead', null, h('tr', null, table.head.map((c, i) => h('th', { class: i ? 'num' : '' }, c)))),
        h('tbody', null, table.rows.map(r => h('tr', null, r.map((c, i) => h('td', { class: i ? 'num' : '' }, c)))))) : chart);
    }
    draw();
    return h('section', { class: 'card viz-card ' + (cls || '') },
      h('header', { class: 'viz-head' }, h('div', null, h('h2', null, title), h('p', { class: 'sub' }, subtitle)), table ? toggle : null),
      body);
  }

  const tile = (label, value, note, cls) => h('div', { class: 'kpi ' + (cls || '') }, h('div', { class: 'kpi-label' }, label), h('div', { class: 'kpi-value' }, value), h('div', { class: 'kpi-note' }, note));

  // ---- the view ------------------------------------------------------------
  BLR.views.dashboard = function (main) {
    let division = '';
    const divisions = [...new Set(BLR.DISTRICTS.map(d => d.division))].sort();
    const content = h('div', { class: 'dash' });
    const scopeNote = h('span', { class: 'sub' });

    main.append(h('div', { class: 'page dash-page' },
      h('header', { class: 'page-head' },
        h('div', null, h('h1', null, 'Dashboard'), h('p', { class: 'sub' }, 'Register totals, approval workload and operator activity')),
        h('button', { class: 'btn no-print', type: 'button', onclick: () => window.print() }, icon('download', 16), 'Print / save as PDF')),
      h('div', { class: 'filter-row' },
        h('label', { class: 'tool' }, h('span', null, 'Division'),
          h('select', { 'aria-label': 'Division', onchange: e => { division = e.target.value; draw(); } }, h('option', { value: '' }, 'All divisions'), divisions.map(d => h('option', { value: d }, d)))),
        scopeNote),
      content));

    function draw() {
      hideTip();
      const all = store.records().filter(r => !division || r.division === division);
      const by = st => all.filter(r => r.status === st);
      const approved = by('approved'), pending = by('pending'), rejected = by('rejected');
      const land = approved.filter(r => r.type === 'land'), res = approved.filter(r => r.type === 'residence'), inv = approved.filter(r => r.type === 'inventory');
      const invValue = inv.reduce((s, r) => s + BLR.ui.recordValue(r), 0);
      const invCats = BLR.INVENTORY_CATEGORIES.map(k => { const list = inv.filter(r => r.fields.itemCategory === k); return { name: k, value: list.reduce((s, r) => s + BLR.ui.recordValue(r), 0), n: list.length, note: list.length + (list.length === 1 ? ' record' : ' records') }; }).filter(c => c.n).sort((a, b) => b.value - a.value);
      const invCond = BLR.INVENTORY_CONDITIONS.map(k => ({ name: k, value: inv.filter(r => r.fields.itemCondition === k).length }));
      const acres = land.reduce((s, r) => s + r.fields.totalArea, 0);
      const users = store.users();
      const districtsInScope = BLR.DISTRICTS.filter(d => !division || d.division === division);
      const covered = districtsInScope.filter(d => approved.some(r => r.district === d.name)).length;

      // decision time: submission -> decision, for requests that have been decided
      const decided = all.filter(r => r.reviewedAt);
      const avgDays = decided.length ? decided.reduce((s, r) => s + (Date.parse(r.reviewedAt) - Date.parse(r.createdAt)), 0) / decided.length / DAY : 0;
      const oldest = pending.length ? Math.floor((Date.now() - Math.min(...pending.map(r => Date.parse(r.createdAt)))) / DAY) : 0;
      const rate = decided.length ? Math.round((decided.filter(r => r.status === 'approved').length / decided.length) * 100) : 0;

      set(scopeNote, (division ? division + ' division' : 'All 8 divisions') + ' · ' + districtsInScope.length + ' districts · ' + all.length + ' requests received');

      // submissions per week, last 8 weeks (weeks start on Monday)
      const monday = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
      const thisWeek = monday(Date.now());
      const weeks = Array.from({ length: 8 }, (_, i) => { const start = thisWeek - (7 - i) * 7 * DAY; return { start, value: 0 }; });
      for (const r of all) { const w = weeks.find(x => x.start === monday(Date.parse(r.createdAt))); if (w) w.value++; }
      const wk = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const weekPoints = weeks.map(w => ({ label: wk(w.start), value: w.value, title: 'Week of ' + wk(w.start) }));

      // land by division or (inside one division) by district
      const groupKey = division ? 'district' : 'division';
      const groups = {};
      for (const r of land) { const g = (groups[r[groupKey]] = groups[r[groupKey]] || { name: r[groupKey], value: 0, n: 0 }); g.value += r.fields.totalArea; g.n++; }
      const areaRows = Object.values(groups).sort((a, b) => b.value - a.value).map(g => ({ name: g.name, value: g.value, note: g.n + (g.n === 1 ? ' parcel' : ' parcels') }));

      const cat = k => land.filter(r => r.fields.category === k).reduce((s, r) => s + r.fields.totalArea, 0);
      const catParts = Object.keys(C.category).map(k => ({ name: k, value: cat(k), color: C.category[k] }));
      const statusParts = [
        { name: 'Approved', value: approved.length, color: C.status.approved },
        { name: 'Pending', value: pending.length, color: C.status.pending, ink: '#0b0b0b' },
        { name: 'Rejected', value: rejected.length, color: C.status.rejected },
      ];
      const cond = ['Good', 'Fair', 'Poor'].map(k => ({ name: k, value: res.filter(r => r.fields.condition === k).length }));
      const vacant = res.filter(r => r.fields.allotmentStatus === 'Vacant').length;
      const pct = (v, t) => (t ? Math.round((v / t) * 100) + '%' : '—');

      const operators = users.filter(u => u.role === 'operator').map(u => {
        const mine = all.filter(r => r.createdBy === u.id), ok = mine.filter(r => r.status === 'approved').length, bad = mine.filter(r => r.status === 'rejected').length;
        return { u, total: mine.length, ok, bad, wait: mine.filter(r => r.status === 'pending').length, rate: ok + bad ? Math.round((ok / (ok + bad)) * 100) + '%' : '—' };
      }).sort((a, b) => b.total - a.total);

      set(content,
        h('div', { class: 'kpis kpis-wide' },
          tile('In the register', fmt.int(approved.length), land.length + ' land · ' + res.length + ' residencies · ' + inv.length + ' inventory'),
          tile('Inventory value (PKR)', fmt.compact(invValue), inv.length + ' approved records'),
          tile('Awaiting approval', fmt.int(pending.length), pending.length ? 'oldest waiting ' + oldest + (oldest === 1 ? ' day' : ' days') : 'queue is clear', pending.length ? 'kpi-pending' : ''),
          tile('Returned', fmt.int(rejected.length), 'awaiting correction', rejected.length ? 'kpi-warn' : ''),
          tile('Approval rate', decided.length ? rate + '%' : '—', 'of ' + decided.length + ' decided'),
          tile('Decision time', decided.length ? avgDays.toFixed(1) + ' days' : '—', 'average, submit to decide'),
          tile('District coverage', covered + ' / ' + districtsInScope.length, 'districts with records'),
          tile('Active users', fmt.int(users.filter(u => u.active).length), users.filter(u => u.role === 'operator' && u.active).length + ' operators · ' + users.filter(u => u.role === 'admin' && u.active).length + ' admin')),

        h('div', { class: 'dash-grid' },
          card('Requests received per week', 'New submissions from data entry operators, last 8 weeks', columns(weekPoints, 'requests'),
            { head: ['Week starting', 'Requests'], rows: weekPoints.map(p => [p.label, p.value]) }, 'span-2'),
          card('Request status', all.length + ' requests in scope', segmentedBar(statusParts, 'requests'),
            { head: ['Status', 'Requests', 'Share'], rows: statusParts.map(p => [p.name, p.value, pct(p.value, all.length)]) }),
          card('Approved land by ' + groupKey, fmt.acres(acres) + ' acres in ' + land.length + ' parcels', barList(areaRows, 'acres', fmt.acres),
            { head: [division ? 'District' : 'Division', 'Acres', 'Parcels'], rows: areaRows.map(r => [r.name, fmt.acres(r.value), parseInt(r.note, 10)]) }, 'span-2'),
          card('Land by category', 'Share of approved acreage', segmentedBar(catParts, 'acres'),
            { head: ['Category', 'Acres', 'Share'], rows: catParts.map(p => [p.name, fmt.acres(p.value), pct(p.value, acres)]) }),
          card('Residencies by condition', res.length + ' approved residencies · ' + vacant + ' vacant', barList(cond, 'residencies'),
            { head: ['Condition', 'Residencies'], rows: cond.map(r => [r.name, r.value]) }),
          card('Inventory value by category', fmt.pkr(invValue) + ' in ' + inv.length + ' approved records', barList(invCats, 'book value', fmt.pkr, 'viz-bars-wide'),
            { head: ['Category', 'Book value', 'Records'], rows: invCats.map(r => [r.name, fmt.pkr(r.value), r.n]) }, 'span-2'),
          card('Inventory by condition', inv.length + ' approved inventory records', barList(invCond, 'records'),
            { head: ['Condition', 'Records'], rows: invCond.map(r => [r.name, r.value]) }),
          h('section', { class: 'card viz-card span-2' },
            h('header', { class: 'viz-head' }, h('div', null, h('h2', null, 'Operator activity'), h('p', { class: 'sub' }, 'Who entered what, and how it fared with the checker'))),
            h('div', { class: 'table-wrap' }, h('table', { class: 'table table-static' },
              h('thead', null, h('tr', null, h('th', null, 'Operator'), h('th', null, 'District'), h('th', { class: 'num' }, 'Submitted'), h('th', { class: 'num' }, 'Approved'), h('th', { class: 'num' }, 'Pending'), h('th', { class: 'num' }, 'Rejected'), h('th', { class: 'num' }, 'Approval rate'), h('th', null, 'Last sign-in'))),
              h('tbody', null, operators.map(o => h('tr', null,
                h('td', null, h('div', { class: 'cell-main' }, o.u.name), h('div', { class: 'cell-sub' }, o.u.active ? o.u.username : o.u.username + ' · disabled')),
                h('td', null, o.u.district || 'All districts'),
                h('td', { class: 'num' }, o.total), h('td', { class: 'num' }, o.ok), h('td', { class: 'num' }, o.wait), h('td', { class: 'num' }, o.bad), h('td', { class: 'num' }, o.rate),
                h('td', null, fmt.dateTime(o.u.lastLoginAt))))))))),
        h('p', { class: 'fine print-only' }, 'Printed ' + fmt.dateTime(new Date().toISOString()) + ' · Phase 1 demonstration, sample data · Powered by Apexora Technologies'));
    }
    return { update: draw, destroy: hideTip };
  };

  // Shared with the Inventory screen.
  BLR.viz = { barList, segmentedBar, columns, card, tile, hideTip };
})();
