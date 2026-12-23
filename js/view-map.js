// Province map: districts coloured by holdings, click a district to see its properties,
// click a property for the full proforma. Shows APPROVED records only.
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store, { h, set, icon, fmt, recordTitle, recordSize, openRecord, basemapSwitch } = BLR.ui;

  const RAMP = ['#e4ecd9', '#c3dba6', '#98c47b', '#66a758', '#3b863f', '#1c6230'];
  const NO_DATA = '#efece4';
  const METRICS = { acres: 'Land area (acres)', parcels: 'Land parcels', units: 'Residential units', items: 'Inventory records' };
  const CATEGORY_COLOR = BLR.COLORS.category;
  const RESIDENCE_COLOR = BLR.COLORS.residence;
  const INVENTORY_COLOR = BLR.COLORS.inventory;
  const TAB_LABEL = { land: 'land', residence: 'residence', inventory: 'inventory' };

  BLR.views.map = function (main) {
    let selected = null, focusId = null, metric = 'acres', tab = 'land', chip = 'All', search = '', hovered = null, summary = store.summary(), fitted = null, base = null;

    // ---- layout ----
    const kpis = h('div', { class: 'kpis' });
    const mapEl = h('div', { class: 'map', role: 'application', 'aria-label': 'Map of Balochistan districts' });
    const hoverBox = h('div', { class: 'map-hover' });
    const legend = h('div', { class: 'map-legend' });
    const tools = h('div', { class: 'map-tools' });
    const panel = h('aside', { class: 'panel' });
    main.append(h('div', { class: 'page map-page' },
      h('header', { class: 'page-head' },
        h('div', null, h('h1', null, 'Province overview'), h('p', { class: 'sub' }, 'Verified government land, residencies and inventory, by district')),
        kpis),
      h('div', { class: 'map-grid' }, h('div', { class: 'map-card' }, mapEl, tools, hoverBox, legend), panel)));

    // ---- map ----
    const map = L.map(mapEl, { zoomSnap: 0.25, zoomDelta: 0.5, minZoom: 5, maxZoom: 18, attributionControl: true });
    map.attributionControl.setPrefix(false).addAttribution('District boundaries: UN OCHA (CC BY-IGO)');
    for (const [name, z, clicks] of [['labels', 420, false], ['outline', 430, false], ['records', 450, true]]) { const p = map.createPane(name); p.style.zIndex = z; if (!clicks) p.style.pointerEvents = 'none'; }
    const layerOf = {};
    const districts = L.geoJSON(BLR.GEO, {
      style: f => styleOf(f.properties.name),
      onEachFeature(f, layer) {
        const name = f.properties.name;
        layerOf[name] = layer;
        layer.on({ mouseover: () => setHover(name), mouseout: () => setHover(null), click: () => { location.hash = '#/map/' + encodeURIComponent(name); } });
      },
    }).addTo(map);
    // Hover outline is a separate layer: re-ordering the district shapes under the cursor would swallow the first tap on touch screens.
    const outline = L.geoJSON(null, { pane: 'outline', interactive: false, style: { color: '#123f2e', weight: 2.4, fill: false } }).addTo(map);
    const province = districts.getBounds();
    map.setMaxBounds(province.pad(0.6));
    map.fitBounds(province, { padding: [12, 12], animate: false });

    const labels = BLR.GEO.features.map(f => {
      const span = h('span', null, f.properties.name);
      const m = L.marker(f.properties.centroid, { pane: 'labels', interactive: false, keyboard: false, icon: L.divIcon({ className: 'dlabel', html: span, iconSize: [0, 0] }) }).addTo(map);
      return { name: f.properties.name, span, marker: m };
    });
    const markers = L.layerGroup().addTo(map);
    const markerOf = {};

    base = basemapSwitch(map, () => districts.setStyle(f => styleOf(f.properties.name)));
    const metricSel = h('select', { 'aria-label': 'Colour districts by', onchange: e => { metric = e.target.value; refresh(); } },
      Object.keys(METRICS).map(k => h('option', { value: k }, METRICS[k])));
    tools.append(h('label', { class: 'tool' }, h('span', null, 'Colour by'), metricSel), base.el);

    map.on('zoomend moveend', layoutLabels);
    // Keep the map framed while the page layout settles (and on later resizes of the pane).
    let lastWidth = 0;
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
      const w = mapEl.clientWidth;
      if (Math.abs(w - lastWidth) > 40) { lastWidth = w; frame(false); }
    });
    ro.observe(mapEl);

    // ---- styling ----
    function maxValue() { return Math.max(0, ...BLR.DISTRICTS.map(d => summary.by[d.name][metric])); }
    function colorOf(name) {
      const v = summary.by[name][metric], max = maxValue();
      if (!v || !max) return NO_DATA;
      return RAMP[Math.min(RAMP.length - 1, Math.ceil(Math.sqrt(v / max) * (RAMP.length - 1)))];
    }
    function styleOf(name) {
      const tiles = base && base.current !== 'plain';
      const isSel = name === selected;
      if (selected && !isSel) return { color: '#fff', weight: 1, fillColor: colorOf(name), fillOpacity: tiles ? 0.18 : 0.4, opacity: tiles ? 0.6 : 1 };
      if (isSel) return { color: '#123f2e', weight: 2.5, fillColor: '#f6f2e6', fillOpacity: tiles ? 0.05 : 0.9, opacity: 1 };
      return { color: '#fff', weight: 1, fillColor: colorOf(name), fillOpacity: tiles ? 0.55 : 1, opacity: 1 };
    }
    function setHover(name) {
      if (name === hovered) return;
      hovered = name;
      outline.clearLayers();
      if (name && name !== selected) outline.addData(BLR.districtFeature(name));
      drawHover();
    }
    function drawHover() {
      const name = hovered || selected;
      if (!name) { set(hoverBox, h('span', { class: 'muted' }, 'Hover a district for a summary · click to open it')); return; }
      const s = summary.by[name], d = BLR.districtFeature(name).properties;
      set(hoverBox, 
        h('strong', null, name), h('span', { class: 'muted' }, ' · ' + d.division + ' division'),
        h('div', { class: 'hover-stats' }, fmt.acres(s.acres) + ' acres in ' + s.parcels + (s.parcels === 1 ? ' parcel' : ' parcels') + ' · ' + s.residences + (s.residences === 1 ? ' residence' : ' residences') + ' · ' + s.items + (s.items === 1 ? ' inventory record' : ' inventory records')));
    }
    function layoutLabels() {
      for (const l of labels) {
        const b = layerOf[l.name].getBounds();
        const w = map.latLngToLayerPoint(b.getNorthEast()).x - map.latLngToLayerPoint(b.getSouthWest()).x;
        const fits = w > l.name.length * 6.2 + 8;
        l.span.style.display = fits && (!selected || l.name === selected || map.getZoom() < 9) ? '' : 'none';
        l.span.classList.toggle('dim', !!selected && l.name !== selected);
        l.span.classList.toggle('sel', l.name === selected);
      }
    }
    function drawLegend() {
      const max = maxValue();
      const n = RAMP.length - 1;
      const stops = RAMP.slice(1).map((c, i) => ({ c, to: max * Math.pow((i + 1) / n, 2) }));
      set(legend, 
        h('div', { class: 'legend-title' }, METRICS[metric]),
        h('div', { class: 'legend-ramp' }, h('i', { style: 'background:' + NO_DATA, title: 'No approved records' }), stops.map(s => h('i', { style: 'background:' + s.c, title: 'up to ' + fmt.acres(s.to) }))),
        h('div', { class: 'legend-ends' }, h('span', null, '0'), h('span', null, fmt.acres(max))),
        selected ? h('div', { class: 'legend-marks' },
          Object.keys(CATEGORY_COLOR).map(k => h('span', null, h('i', { class: 'dot', style: 'background:' + CATEGORY_COLOR[k] }), k + ' land')),
          h('span', null, h('i', { class: 'diamond', style: 'background:' + RESIDENCE_COLOR }), 'Residence'),
          h('span', null, h('i', { class: 'square', style: 'background:' + INVENTORY_COLOR }), 'Inventory')) : null);
    }

    // ---- markers for the selected district ----
    function districtRecords() { return selected ? store.records({ district: selected, status: 'approved' }) : []; }
    function drawMarkers() {
      markers.clearLayers();
      for (const k in markerOf) delete markerOf[k];
      for (const r of districtRecords()) {
        if (r.lat == null) continue;
        let m;
        if (r.type === 'land') {
          m = L.circleMarker([r.lat, r.lng], { pane: 'records', radius: Math.min(16, 6 + Math.sqrt(r.fields.totalArea) / 2.4), color: '#fff', weight: 1.5, fillColor: CATEGORY_COLOR[r.fields.category] || CATEGORY_COLOR.Other, fillOpacity: 0.92 });
        } else if (r.type === 'inventory') {
          m = L.marker([r.lat, r.lng], { pane: 'records', icon: L.divIcon({ className: 'inv-marker', html: '<i></i>', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false });
        } else {
          m = L.marker([r.lat, r.lng], { pane: 'records', icon: L.divIcon({ className: 'res-marker', html: '<i></i>', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false });
        }
        m.bindTooltip(r.ref + ' · ' + recordTitle(r) + ' · ' + recordSize(r), { direction: 'top', offset: [0, -6] });
        m.on('click', () => focusRecord(r.id, true));
        m.addTo(markers);
        markerOf[r.id] = m;
      }
      highlightMarker();
    }
    function highlightMarker() {
      for (const id in markerOf) {
        const m = markerOf[id], on = id === focusId;
        if (m.setStyle) m.setStyle({ color: on ? '#111' : '#fff', weight: on ? 3 : 1.5 });
        else if (m.getElement()) m.getElement().classList.toggle('on', on);
      }
      panel.querySelectorAll('.prop').forEach(el => el.classList.toggle('on', el.dataset.id === focusId));
    }
    function focusRecord(id, open) {
      focusId = id; highlightMarker();
      const card = panel.querySelector('.prop[data-id="' + id + '"]');
      if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (open) openRecord(id);
    }

    // ---- side panel ----
    function drawKpis() {
      const t = summary.total;
      const tile = (label, value, note, cls) => h('div', { class: 'kpi ' + (cls || '') }, h('div', { class: 'kpi-label' }, label), h('div', { class: 'kpi-value' }, value), h('div', { class: 'kpi-note' }, note));
      const pct = t.acres ? Math.round((t.irrigated / t.acres) * 100) : 0;
      set(kpis, 
        tile('Total land', fmt.acres(t.acres), 'acres · ' + pct + '% irrigated'),
        tile('Land parcels', fmt.int(t.parcels), 'across ' + BLR.DISTRICTS.filter(d => summary.by[d.name].parcels).length + ' districts'),
        tile('Residencies', fmt.int(t.residences), fmt.int(t.units) + ' units · ' + t.vacant + ' vacant'),
        tile('Inventory', fmt.int(t.items), 'records · PKR ' + fmt.compact(t.value)),
        tile('Encroachments', fmt.int(t.encroached), 'parcels affected', t.encroached ? 'kpi-warn' : ''),
        tile('Court cases', fmt.int(t.courtCases), 'under litigation', t.courtCases ? 'kpi-warn' : ''),
        tile('Awaiting approval', fmt.int(t.pending), 'not yet in the register', 'kpi-pending'));
    }

    function drawProvincePanel() {
      const max = maxValue() || 1;
      const q = search.trim().toLowerCase();
      const rows = BLR.DISTRICTS
        .filter(d => !q || d.name.toLowerCase().includes(q) || d.division.toLowerCase().includes(q) || d.tehsils.some(t => t.toLowerCase().includes(q)))
        .sort((a, b) => summary.by[b.name][metric] - summary.by[a.name][metric] || a.name.localeCompare(b.name));
      const list = h('div', { class: 'dlist' }, rows.length ? rows.map(d => {
        const s = summary.by[d.name];
        return h('a', { class: 'drow', href: '#/map/' + encodeURIComponent(d.name), onmouseenter: () => setHover(d.name), onmouseleave: () => setHover(null) },
          h('div', { class: 'drow-top' }, h('span', { class: 'drow-name' }, d.name), h('span', { class: 'drow-val' }, metric === 'acres' ? fmt.acres(s.acres) + ' ac' : fmt.int(s[metric]))),
          h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round((s[metric] / max) * 100) + '%;background:' + (s[metric] ? colorOf(d.name) : 'transparent') })),
          h('div', { class: 'drow-sub' }, d.division + ' division · ' + s.parcels + (s.parcels === 1 ? ' parcel' : ' parcels') + ' · ' + s.residences + (s.residences === 1 ? ' residence' : ' residences') + ' · ' + s.items + ' inventory'));
      }) : h('div', { class: 'empty' }, 'No district matches “' + search + '”.'));

      const existing = panel.querySelector('.dlist');
      if (existing && panel.dataset.mode === 'province') { existing.replaceWith(list); return; } // keep the search box focused while typing
      panel.dataset.mode = 'province';
      set(panel, 
        h('div', { class: 'panel-head' },
          h('h2', null, 'Districts'), h('p', { class: 'sub' }, BLR.DISTRICTS.length + ' districts · ranked by ' + METRICS[metric].toLowerCase()),
          h('div', { class: 'search' }, icon('search', 16), h('input', { type: 'search', placeholder: 'Search district, division or tehsil', 'aria-label': 'Search districts', value: search, oninput: e => { search = e.target.value; drawProvincePanel(); } }))),
        list);
    }

    function drawDistrictPanel() {
      const d = BLR.districtFeature(selected).properties, s = summary.by[selected];
      const all = districtRecords();
      const rows = all.filter(r => r.type === tab);
      const chips = tab === 'land' ? ['All', 'Irrigated', 'Non-Irrigated', 'Other', 'Encroached', 'Court case'] : tab === 'inventory' ? ['All'].concat(BLR.INVENTORY_CONDITIONS) : ['All', 'Allotted', 'Vacant'];
      if (!chips.includes(chip)) chip = 'All';
      const match = r => chip === 'All' || (tab === 'land'
        ? (chip === 'Encroached' ? r.fields.encroachment === 'Encroached' : chip === 'Court case' ? r.fields.courtCase === 'Yes' : r.fields.category === chip)
        : tab === 'inventory' ? r.fields.itemCondition === chip : r.fields.allotmentStatus === chip);
      const shown = rows.filter(match).sort((a, b) => (tab === 'land' ? b.fields.totalArea - a.fields.totalArea : tab === 'inventory' ? BLR.ui.recordValue(b) - BLR.ui.recordValue(a) : b.fields.units - a.fields.units));
      const pending = store.records({ district: selected, status: 'pending' }).length;
      const stat = (v, l) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, l));
      const tabBtn = (key, label, n) => h('button', { type: 'button', class: 'tab' + (tab === key ? ' on' : ''), onclick: () => { tab = key; chip = 'All'; drawDistrictPanel(); } }, label, h('span', { class: 'count' }, n));

      const card = r => {
        const f = r.fields;
        const badges = r.type === 'land'
          ? [h('span', { class: 'badge', style: '--c:' + (CATEGORY_COLOR[f.category] || CATEGORY_COLOR.Other) }, f.category), f.encroachment === 'Encroached' ? h('span', { class: 'badge badge-bad' }, 'Encroached') : null, f.courtCase === 'Yes' ? h('span', { class: 'badge badge-bad' }, 'Court case') : null, f.lease ? h('span', { class: 'badge' }, 'Leased') : null]
          : r.type === 'inventory'
          ? [h('span', { class: 'badge', style: '--c:' + INVENTORY_COLOR }, f.itemCategory), h('span', { class: 'badge' + BLR.ui.conditionClass(f.itemCondition) }, f.itemCondition), f.unitCost ? h('span', { class: 'badge' }, fmt.pkr(BLR.ui.recordValue(r))) : null]
          : [h('span', { class: 'badge', style: '--c:' + RESIDENCE_COLOR }, f.residenceType), h('span', { class: 'badge' + (f.allotmentStatus === 'Vacant' ? ' badge-warn' : '') }, f.allotmentStatus), h('span', { class: 'badge' + (f.condition === 'Poor' ? ' badge-bad' : '') }, f.condition + ' condition')];
        return h('button', { type: 'button', class: 'prop' + (r.id === focusId ? ' on' : ''), 'data-id': r.id, onclick: () => focusRecord(r.id, true), onmouseenter: () => { focusId = r.id; highlightMarker(); } },
          h('div', { class: 'prop-top' }, h('span', { class: 'ref' }, r.ref), h('span', { class: 'prop-size' }, recordSize(r))),
          h('div', { class: 'prop-title' }, recordTitle(r)),
          h('div', { class: 'prop-sub' }, r.type === 'inventory' ? f.storeLocation + (f.custodianDesignation ? ' · with ' + f.custodianDesignation : '') : r.tehsil + ' tehsil · ' + (r.type === 'land' ? f.utilization : f.allotmentStatus === 'Allotted' ? 'Occupied by ' + f.occupantDesignation : 'Vacant')),
          h('div', { class: 'badges' }, badges));
      };

      panel.dataset.mode = 'district';
      set(panel, 
        h('div', { class: 'panel-head' },
          h('a', { class: 'back', href: '#/map' }, icon('back', 16), 'All districts'),
          h('h2', null, selected + ' district'), h('p', { class: 'sub' }, d.division + ' division · ' + fmt.int(d.areaSqKm) + ' km² · tehsils: ' + d.tehsils.join(', ')),
          h('div', { class: 'stats' }, stat(fmt.acres(s.acres), 'acres'), stat(s.parcels, 'parcels'), stat(s.units, 'res. units'), stat(s.encroached, 'encroached'), stat(s.courtCases, 'court cases'), stat(s.items, 'inventory')),
          pending ? h('p', { class: 'note' }, pending + (pending === 1 ? ' request is' : ' requests are') + ' awaiting approval and not shown here.') : null,
          h('div', { class: 'tabs' }, tabBtn('land', 'Land', all.filter(r => r.type === 'land').length), tabBtn('residence', 'Residencies', all.filter(r => r.type === 'residence').length), tabBtn('inventory', 'Inventory', all.filter(r => r.type === 'inventory').length)),
          h('div', { class: 'chips' }, chips.map(c => h('button', { type: 'button', class: 'fchip' + (chip === c ? ' on' : ''), onclick: () => { chip = c; drawDistrictPanel(); } }, c)))),
        h('div', { class: 'props' }, shown.length ? shown.map(card) : h('div', { class: 'empty' }, rows.length ? 'No ' + chip.toLowerCase() + ' records in this district.' : 'No approved ' + TAB_LABEL[tab] + ' records for this district yet.')));
    }

    function frame(animate) {
      if (selected) map[animate ? 'flyToBounds' : 'fitBounds'](layerOf[selected].getBounds(), { padding: [30, 30], duration: 0.6, maxZoom: 11, animate });
      else map.fitBounds(province, { padding: [12, 12], animate: false });
    }

    function refresh() {
      summary = store.summary();
      districts.setStyle(f => styleOf(f.properties.name));
      drawKpis(); drawLegend(); drawHover(); drawMarkers(); layoutLabels();
      if (selected) drawDistrictPanel(); else drawProvincePanel();
    }

    return {
      update(args) {
        const name = args[0] && BLR.districtFeature(args[0]) ? args[0] : null;
        if (name !== selected) { selected = name; chip = 'All'; tab = 'land'; focusId = null; panel.dataset.mode = ''; }
        if (args[1] && store.record(args[1])) { focusId = args[1]; tab = store.record(args[1]).type; }
        refresh();
        const key = selected || '*';
        if (fitted !== key) {
          fitted = key;
          map.invalidateSize();
          lastWidth = mapEl.clientWidth;
          if (selected) layerOf[selected].bringToFront();
          frame(true);
        }
        if (args[1] && focusId) setTimeout(() => focusRecord(focusId, false), 50);
      },
      destroy() { ro.disconnect(); map.remove(); },
    };
  };
})();
