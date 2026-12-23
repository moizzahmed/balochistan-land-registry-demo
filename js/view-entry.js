// Data entry operator (maker): the entry form for all three registers and "My submissions".
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store, { h, set, icon, fmt, toast, statusChip, typeTag, recordTitle, recordSize, recordsTable, basemapSwitch } = BLR.ui;

  // ---------------------------------------------------------------- New entry
  BLR.views.entry = function (main) {
    const user = store.currentUser();
    let s = null, editId = null, loadedFor = undefined, errors = {};
    let pickMap = null, pickMarker = null, pickHighlight = null, ro = null;

    const blank = () => ({ type: 'land', district: user.district || '', tehsil: '', directorate: '', lat: '', lng: '', fields: {}, documents: [], certifiedName: '', certifiedDesignation: '', certified: false });
    const added = new Set(); // documents attached in this form that are not part of any saved entry yet
    const dropAdded = () => { added.forEach(id => BLR.docs.remove(id)); added.clear(); };

    function load(id, type) {
      dropAdded();
      const r = id && store.record(id);
      if (r && r.createdBy === user.id && r.status !== 'approved') {
        editId = r.id;
        s = { type: r.type, district: r.district, tehsil: r.tehsil, directorate: r.directorate, lat: r.lat == null ? '' : r.lat, lng: r.lng == null ? '' : r.lng, fields: Object.assign({}, r.fields), documents: (r.documents || []).slice(), certifiedName: r.certifiedName, certifiedDesignation: r.certifiedDesignation, certified: false };
      } else { editId = null; s = blank(); if (BLR.TYPES[type]) s.type = type; }
      errors = {};
      build();
    }

    function control(def, value, onInput) {
      const id = 'f-' + def.key;
      let input;
      if (def.type === 'select') {
        input = h('select', { id, onchange: e => onInput(e.target.value, true) }, h('option', { value: '' }, 'Select…'), def.options.map(o => h('option', { value: o, selected: o === value }, o)));
      } else if (def.type === 'textarea') {
        input = h('textarea', { id, rows: 2, value: value || '', oninput: e => onInput(e.target.value) });
      } else {
        input = h('input', { id, type: def.type === 'number' ? 'number' : def.type === 'date' ? 'date' : 'text', step: def.integer ? '1' : 'any', min: def.min, list: def.list, autocomplete: 'off', placeholder: def.placeholder, value: value == null ? '' : value, oninput: e => onInput(e.target.value) });
      }
      if (def.disabled) input.disabled = true;
      return h('div', { class: 'field' + (def.wide ? ' wide' : '') + (errors[def.key] ? ' invalid' : ''), 'data-key': def.key },
        h('label', { for: id }, def.label, def.required ? h('span', { class: 'req', title: 'Required' }, ' *') : null),
        input,
        def.hint ? h('p', { class: 'hint' }, def.hint) : null,
        h('p', { class: 'field-error' }, errors[def.key] || ''));
    }

    function showErrors() {
      main.querySelectorAll('.field').forEach(el => {
        const msg = errors[el.dataset.key] || '';
        el.classList.toggle('invalid', !!msg);
        const p = el.querySelector('.field-error'); if (p) p.textContent = msg;
      });
    }

    function build() {
      if (ro) ro.disconnect();
      if (pickMap) { pickMap.remove(); pickMap = null; pickMarker = null; pickHighlight = null; }
      const rejected = editId ? store.record(editId) : null;

      const typeBtn = key => h('button', { type: 'button', class: 'type-card' + (s.type === key ? ' on' : ''), disabled: !!editId && s.type !== key, onclick: () => { if (s.type !== key) { s.type = key; s.fields = {}; s.documents = []; dropAdded(); errors = {}; drawDetails(); drawDocs(); drawCert(); typeRow.querySelectorAll('.type-card').forEach(b => b.classList.toggle('on', b.dataset.type === key)); } }, 'data-type': key },
        h('strong', null, BLR.TYPES[key].proforma), h('span', null, BLR.TYPES[key].desc));
      const typeRow = h('div', { class: 'type-row' }, Object.keys(BLR.TYPES).map(typeBtn));

      // -- location --
      const tehsilList = h('datalist', { id: 'tehsil-list' });
      const fillTehsils = () => { const f = BLR.districtFeature(s.district); set(tehsilList, ...(f ? f.properties.tehsils.map(t => h('option', { value: t })) : [])); };
      const districtSel = h('select', { id: 'f-district', disabled: !!user.district, onchange: e => { s.district = e.target.value; s.tehsil = ''; tehsilInput.value = ''; fillTehsils(); focusDistrict(true); checkPoint(); } },
        h('option', { value: '' }, 'Select district…'), BLR.DISTRICTS.map(d => h('option', { value: d.name, selected: d.name === s.district }, d.name + '  (' + d.division + ')')));
      const tehsilInput = h('input', { id: 'f-tehsil', type: 'text', list: 'tehsil-list', autocomplete: 'off', placeholder: 'Choose or type', value: s.tehsil, oninput: e => (s.tehsil = e.target.value) });
      const latInput = h('input', { id: 'f-lat', type: 'number', step: 'any', placeholder: 'Latitude e.g. 30.1798', value: s.lat, oninput: e => { s.lat = e.target.value; placeMarker(false); } });
      const lngInput = h('input', { type: 'number', step: 'any', placeholder: 'Longitude e.g. 66.9750', 'aria-label': 'Longitude', value: s.lng, oninput: e => { s.lng = e.target.value; placeMarker(false); } });
      const pointNote = h('p', { class: 'hint' });
      const pickEl = h('div', { class: 'pick-map' });
      const pickTools = h('div', { class: 'map-tools' });

      const fieldWrap = (key, label, input, required, extra) => h('div', { class: 'field' + (errors[key] ? ' invalid' : ''), 'data-key': key },
        h('label', { for: 'f-' + key }, label, required ? h('span', { class: 'req' }, ' *') : null), input, extra || null, h('p', { class: 'field-error' }, errors[key] || ''));

      const locationSection = h('section', { class: 'card form-section' },
        h('h2', null, h('span', { class: 'step' }, '1'), 'Location'),
        h('div', { class: 'loc-grid' },
          h('div', { class: 'form-grid one' },
            control({ key: 'directorate', label: 'Name of Directorate / College', type: 'text', required: true, list: 'dir-list', placeholder: 'Choose or type' }, s.directorate, v => (s.directorate = v)),
            h('datalist', { id: 'dir-list' }, BLR.DIRECTORATES.map(d => h('option', { value: d }))),
            fieldWrap('district', 'District', districtSel, true, user.district ? h('p', { class: 'hint' }, 'Your account is assigned to this district.') : null),
            fieldWrap('tehsil', 'Tehsil', tehsilInput, true, tehsilList),
            fieldWrap('lat', 'Coordinates', h('div', { class: 'row gap-s' }, latInput, lngInput), false,
              h('div', null, h('button', { type: 'button', class: 'btn btn-small', onclick: useGps }, icon('pin', 14), 'Use device GPS'), pointNote))),
          h('div', { class: 'pick-wrap' }, pickEl, pickTools, h('p', { class: 'pick-hint' }, 'Click the map to drop the pin, or drag it to adjust.'))));

      // -- details + certificate --
      const detailsSection = h('section', { class: 'card form-section' });
      const certSection = h('section', { class: 'card form-section' });
      const docsSection = h('section', { class: 'card form-section' });

      async function addFiles(files) {
        errors.documents = '';
        for (const file of Array.from(files || [])) {
          const problem = BLR.docs.check(file, s.documents.length);
          if (problem) { errors.documents = problem; continue; }
          try { const meta = await BLR.docs.put(file); s.documents.push(meta); added.add(meta.id); }
          catch (e) { errors.documents = e.message; }
        }
        drawDocs();
      }
      function drawDocs() {
        const on = !!BLR.TYPES[s.type].documents;
        docsSection.hidden = !on;
        if (!on) return set(docsSection);
        const input = h('input', { type: 'file', id: 'f-documents', class: 'file-input', multiple: true, accept: BLR.docs.ACCEPT, onchange: e => addFiles(e.target.files) });
        const drop = h('label', { class: 'drop', for: 'f-documents',
          ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
          ondrop: e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); } },
          icon('upload', 20), h('span', null, h('strong', null, 'Choose files'), ' or drop them here'));
        set(docsSection,
          h('h2', null, h('span', { class: 'step' }, '3'), 'Documents'),
          h('p', { class: 'sub section-sub' }, BLR.TYPES[s.type].docsHint + ' PDF, image, Word or Excel; up to ' + BLR.docs.MAX_FILES + ' files of 10 MB each.'),
          h('div', { class: 'field' + (errors.documents ? ' invalid' : ''), 'data-key': 'documents' },
            input, drop,
            s.documents.length ? h('ul', { class: 'doc-list' }, s.documents.map(d => h('li', null, icon('file', 18),
              h('span', { class: 'grow' }, h('span', { class: 'doc-name' }, d.name), h('small', null, BLR.docs.size(d.size))),
              h('button', { class: 'btn btn-small', type: 'button', onclick: () => BLR.docs.view(d) }, 'Open'),
              h('button', { class: 'btn btn-small', type: 'button', 'aria-label': 'Remove ' + d.name, onclick: () => { s.documents = s.documents.filter(x => x.id !== d.id); if (added.delete(d.id)) BLR.docs.remove(d.id); drawDocs(); } }, 'Remove')))) : null,
            h('p', { class: 'field-error' }, errors.documents || '')));
      }

      function drawDetails() {
        const defs = BLR.FIELDS[s.type].filter(f => BLR.fieldVisible(f, s.fields));
        set(detailsSection, 
          h('h2', null, h('span', { class: 'step' }, '2'), BLR.TYPES[s.type].title),
          h('div', { class: 'form-grid' }, defs.map(def => control(def, s.fields[def.key], (v, structural) => {
            s.fields[def.key] = v;
            // A select that other fields depend on changes which fields are shown.
            if (structural && BLR.controlsOthers(s.type, def.key)) { const y = window.scrollY; drawDetails(); window.scrollTo(0, y); }
          }))));
      }
      function drawCert() {
        const box = h('input', { type: 'checkbox', id: 'f-certified', checked: s.certified, onchange: e => (s.certified = e.target.checked) });
        set(certSection, 
          h('h2', null, h('span', { class: 'step' }, BLR.TYPES[s.type].documents ? '4' : '3'), 'Certificate'),
          h('p', { class: 'cert' }, BLR.CERTIFICATE[s.type]),
          h('div', { class: 'form-grid' },
            control({ key: 'certifiedName', label: 'Name of certifying officer', type: 'text', required: true }, s.certifiedName, v => (s.certifiedName = v)),
            control({ key: 'certifiedDesignation', label: 'Designation', type: 'text', required: true }, s.certifiedDesignation, v => (s.certifiedDesignation = v))),
          h('div', { class: 'field check' + (errors.certified ? ' invalid' : ''), 'data-key': 'certified' },
            h('label', { for: 'f-certified' }, box, ' I confirm the certificate above on behalf of the certifying officer. The signed and stamped form is on file.'),
            h('p', { class: 'field-error' }, errors.certified || '')));
      }

      const summaryBox = h('div', { class: 'form-error', hidden: true, role: 'alert' });
      const offline = store.deviceOffline();
      const form = h('form', { class: 'entry-form', novalidate: true, onsubmit: submit },
        typeRow, locationSection, detailsSection, docsSection, certSection,
        h('div', { class: 'form-actions' },
          summaryBox,
          h('p', { class: 'sub', id: 'submit-note' }, offline ? 'This device is offline. The entry will be saved here and uploaded when the connection returns.' : 'The entry goes to the Super Admin for approval before it appears on the map.'),
          h('div', { class: 'row' },
            h('a', { class: 'btn', href: '#/mine' }, 'Cancel'),
            h('button', { class: 'btn btn-primary', type: 'submit', id: 'submit-btn' }, offline ? 'Save on this device' : editId ? 'Resubmit for approval' : 'Submit for approval'))));

      set(main, h('div', { class: 'page page-narrow' },
        h('header', { class: 'page-head' }, h('div', null,
          h('h1', null, editId ? 'Correct and resubmit ' + rejected.ref : 'New entry'),
          h('p', { class: 'sub' }, 'Agriculture & Cooperatives Department · government land, residencies and inventory'))),
        rejected && rejected.status === 'rejected' ? h('div', { class: 'callout callout-bad' }, h('strong', null, 'Returned by ' + rejected.reviewedByName + ': '), rejected.reviewRemarks) : null,
        form));

      fillTehsils(); drawDetails(); drawDocs(); drawCert();

      // -- location picker map --
      pickMap = L.map(pickEl, { zoomSnap: 0.25, minZoom: 5, maxZoom: 18, attributionControl: true });
      pickMap.attributionControl.setPrefix(false);
      const outline = L.geoJSON(BLR.GEO, { style: { color: '#9aa79f', weight: 1, fillColor: '#eef1e8', fillOpacity: 1 }, interactive: false }).addTo(pickMap);
      pickMap.fitBounds(outline.getBounds(), { animate: false });
      const sw = basemapSwitch(pickMap, key => outline.setStyle({ fillOpacity: key === 'plain' ? 1 : 0.08 }));
      pickTools.append(sw.el);
      pickMap.on('click', e => setPoint(e.latlng.lat, e.latlng.lng));
      // Keep the picker framed while the page layout settles, then leave the view to the user.
      const settleUntil = Date.now() + 1500;
      ro = new ResizeObserver(() => { if (!pickMap) return; pickMap.invalidateSize(); if (Date.now() < settleUntil) focusDistrict(false); });
      ro.observe(pickEl);

      function focusDistrict(animate) {
        if (pickHighlight) { pickMap.removeLayer(pickHighlight); pickHighlight = null; }
        const f = BLR.districtFeature(s.district);
        if (!f) { pickMap.fitBounds(outline.getBounds(), { animate: false }); return; }
        pickHighlight = L.geoJSON(f, { style: { color: '#123f2e', weight: 2.5, fillColor: '#cfe3b8', fillOpacity: sw.current === 'plain' ? 0.9 : 0.12 }, interactive: false }).addTo(pickMap);
        pickMap.fitBounds(pickHighlight.getBounds(), { padding: [16, 16], animate: !!animate });
      }
      function placeMarker(pan) {
        const lat = Number(s.lat), lng = Number(s.lng);
        const ok = s.lat !== '' && s.lng !== '' && Number.isFinite(lat) && Number.isFinite(lng) && lat > 20 && lat < 36 && lng > 58 && lng < 73;
        if (!ok) { if (pickMarker) { pickMap.removeLayer(pickMarker); pickMarker = null; } checkPoint(); return; }
        if (!pickMarker) {
          pickMarker = L.marker([lat, lng], { draggable: true, icon: L.divIcon({ className: 'pin-marker', html: '<i></i>', iconSize: [26, 34], iconAnchor: [13, 32] }) }).addTo(pickMap);
          pickMarker.on('dragend', () => { const p = pickMarker.getLatLng(); setPoint(p.lat, p.lng); });
        } else pickMarker.setLatLng([lat, lng]);
        if (pan) pickMap.panTo([lat, lng]);
        checkPoint();
      }
      function setPoint(lat, lng) {
        s.lat = lat.toFixed(5); s.lng = lng.toFixed(5);
        latInput.value = s.lat; lngInput.value = s.lng;
        const found = BLR.districtAt(lat, lng);
        if (found && !s.district && !user.district) { s.district = found; districtSel.value = found; fillTehsils(); focusDistrict(true); }
        placeMarker(false);
      }
      function checkPoint() {
        pointNote.className = 'hint';
        if (s.lat === '' || s.lng === '') { pointNote.textContent = 'Optional, but records without coordinates are not shown on the map.'; return; }
        const found = BLR.districtAt(Number(s.lat), Number(s.lng));
        if (!found) { pointNote.textContent = 'This point is outside Balochistan.'; pointNote.className = 'hint warn'; }
        else if (s.district && found !== s.district) { pointNote.textContent = 'This point falls in ' + found + ' district, not ' + s.district + '.'; pointNote.className = 'hint warn'; }
        else pointNote.textContent = 'Pin is inside ' + found + ' district.';
      }
      function useGps() {
        if (!navigator.geolocation) return toast('This device does not provide a location.', 'warn');
        navigator.geolocation.getCurrentPosition(p => { setPoint(p.coords.latitude, p.coords.longitude); placeMarker(true); }, () => toast('Could not read the device location. Drop the pin on the map instead.', 'warn'), { enableHighAccuracy: true, timeout: 8000 });
      }

      focusDistrict(false); placeMarker(false);
      const thisMap = pickMap;
      requestAnimationFrame(() => { if (pickMap === thisMap) { pickMap.invalidateSize(); focusDistrict(false); } });

      function submit(e) {
        e.preventDefault();
        try {
          const res = store.submit(s, editId);
          added.clear(); // the attached files now belong to the entry
          toast(res.queued ? 'Saved on this device. It will upload when the connection returns.' : res.record.ref + ' submitted for approval.', res.queued ? 'warn' : 'ok');
          loadedFor = undefined;
          location.hash = '#/mine';
        } catch (err) {
          errors = err.errors || {};
          showErrors();
          const n = Object.keys(errors).length;
          summaryBox.hidden = false;
          summaryBox.textContent = n ? n + (n === 1 ? ' field needs' : ' fields need') + ' attention before this can be submitted.' : err.message;
          if (errors.district && n === 1) summaryBox.textContent = err.message;
          const first = main.querySelector('.field.invalid');
          if (first) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); const inp = first.querySelector('input,select,textarea'); if (inp) inp.focus({ preventScroll: true }); }
        }
      }
    }

    return {
      update(args) {
        // #/entry  ·  #/entry/<record id> to correct a returned entry  ·  #/entry/new/<type> to start on a given form
        const key = args.join('/');
        if (loadedFor !== key) { loadedFor = key; load(args[0] && args[0] !== 'new' ? args[0] : null, args[1]); return; }
        // Data changed elsewhere (e.g. connection toggled): only refresh the wording, keep what was typed.
        const offline = store.deviceOffline();
        const note = main.querySelector('#submit-note'), btn = main.querySelector('#submit-btn');
        if (note) note.textContent = offline ? 'This device is offline. The entry will be saved here and uploaded when the connection returns.' : 'The entry goes to the Super Admin for approval before it appears on the map.';
        if (btn) btn.textContent = offline ? 'Save on this device' : editId ? 'Resubmit for approval' : 'Submit for approval';
      },
      destroy() { dropAdded(); if (ro) ro.disconnect(); if (pickMap) pickMap.remove(); pickMap = null; pickMarker = null; pickHighlight = null; },
    };
  };

  // ---------------------------------------------------------- My submissions
  BLR.views.mine = function (main) {
    let status = '';
    function draw() {
      const user = store.currentUser();
      const queue = store.outbox();
      const all = store.records({ createdBy: user.id }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const count = st => all.filter(r => r.status === st).length;
      const rows = status ? all.filter(r => r.status === status) : all;
      const tabBtn = (key, label, n) => h('button', { type: 'button', class: 'tab' + (status === key ? ' on' : ''), onclick: () => { status = key; draw(); } }, label, h('span', { class: 'count' }, n));

      set(main, h('div', { class: 'page' },
        h('header', { class: 'page-head' },
          h('div', null, h('h1', null, 'My submissions'), h('p', { class: 'sub' }, 'Entries you have made and where they stand with the checker')),
          h('a', { class: 'btn btn-primary', href: '#/entry' }, icon('plus', 16), 'New entry')),
        queue.length ? h('section', { class: 'card queue' },
          h('div', { class: 'queue-head' },
            h('div', null, h('h2', null, icon('wifiOff', 18), ' Waiting on this device'), h('p', { class: 'sub' }, queue.length + (queue.length === 1 ? ' entry' : ' entries') + ' saved offline. ' + (store.deviceOffline() ? 'They upload automatically when the connection returns.' : 'Uploading…'))),
            h('button', { class: 'btn', type: 'button', disabled: store.deviceOffline(), title: store.deviceOffline() ? 'Go online first' : '', onclick: () => BLR.app.syncNow() }, icon('sync', 16), 'Sync now')),
          h('ul', { class: 'queue-list' }, queue.map(q => h('li', null,
            typeTag(q.value.type),
            h('div', { class: 'grow' }, h('div', { class: 'cell-main' }, recordTitle(q.value)), h('div', { class: 'cell-sub' }, q.value.district + ' · ' + q.value.tehsil + ' · ' + recordSize(q.value) + ' · saved ' + fmt.dateTime(q.savedAt)), q.error ? h('div', { class: 'cell-note' }, 'Upload failed: ' + q.error) : null),
            statusChip('queued'),
            h('button', { class: 'btn btn-small', type: 'button', onclick: () => { if (confirm('Discard this unsent entry? It has not been uploaded and cannot be recovered.')) store.discardQueued(q.clientId); } }, 'Discard'))))) : null,
        h('section', { class: 'card' },
          h('div', { class: 'tabs tabs-bar' }, tabBtn('', 'All', all.length), tabBtn('pending', 'Pending', count('pending')), tabBtn('approved', 'Approved', count('approved')), tabBtn('rejected', 'Returned', count('rejected'))),
          recordsTable(rows, { hideMaker: true, showRemarks: true, action: r => (r.status === 'rejected' ? 'Correct' : 'View'), empty: all.length ? 'Nothing in this tab.' : 'You have not submitted anything yet. Start with “New entry”.' }))));
    }
    return { update: draw };
  };
})();
