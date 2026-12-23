// App shell: sign-in page, sidebar, routing between screens, and the offline sync loop.
(function () {
  'use strict';
  const BLR = window.BLR, store = BLR.store, { h, set, icon, toast, closeDrawer, refreshDrawer } = BLR.ui;
  const root = document.getElementById('app');

  const NAV = {
    admin: [
      { route: 'map', label: 'Map overview', icon: 'map' },
      { route: 'dashboard', label: 'Dashboard', icon: 'chart' },
      { route: 'inventory', label: 'Inventory', icon: 'box' },
      { route: 'approvals', label: 'Approvals', icon: 'inbox', badge: () => store.records({ status: 'pending' }).length },
      { route: 'records', label: 'All records', icon: 'list' },
      { route: 'audit', label: 'Audit log', icon: 'clock' },
      { route: 'users', label: 'Users', icon: 'users' },
    ],
    operator: [
      { route: 'map', label: 'Map overview', icon: 'map' },
      { route: 'inventory', label: 'Inventory', icon: 'box' },
      { route: 'entry', label: 'New entry', icon: 'plus' },
      { route: 'mine', label: 'My submissions', icon: 'list', badge: u => store.outbox().length + store.records({ createdBy: u.id, status: 'rejected' }).length },
    ],
  };
  const ROLE_LABEL = { admin: 'Super Admin · checker', operator: 'Data entry · maker' };

  let shell = null, shellUser = null, view = null, viewName = null, syncing = false;

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    return { name: parts[0] || 'map', args: parts.slice(1) };
  }

  // ---------------------------------------------------------------- sign-in
  function provinceOutline() {
    const NS = 'http://www.w3.org/2000/svg';
    let minX = 180, maxX = -180, minY = 90, maxY = -90;
    for (const f of BLR.GEO.features) for (const P of f.geometry.coordinates) for (const p of P[0]) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    const k = Math.cos(((minY + maxY) / 2) * Math.PI / 180), scale = 440 / ((maxX - minX) * k);
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '-4 -4 448 ' + Math.ceil((maxY - minY) * scale + 8));
    svg.setAttribute('class', 'outline'); svg.setAttribute('aria-hidden', 'true');
    for (const f of BLR.GEO.features) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', f.geometry.coordinates.map(P => 'M' + P[0].map(p => ((p[0] - minX) * k * scale).toFixed(1) + ' ' + ((maxY - p[1]) * scale).toFixed(1)).join('L') + 'Z').join(''));
      svg.append(path);
    }
    return svg;
  }

  function renderLogin() {
    if (view && view.destroy) view.destroy();
    view = null; viewName = null; shell = null; shellUser = null;
    closeDrawer();
    const err = h('p', { class: 'field-error', role: 'alert' });
    const user = h('input', { id: 'l-user', type: 'text', autocomplete: 'username', autocapitalize: 'none', required: true });
    const pass = h('input', { id: 'l-pass', type: 'password', autocomplete: 'current-password', required: true });
    const signIn = (u, p) => { try { store.login(u, p); if (!location.hash || route().name === 'login') location.hash = '#/map'; render(); } catch (e) { err.textContent = e.message; } };
    set(root, h('div', { class: 'login' },
      h('section', { class: 'login-hero' },
        h('div', { class: 'brand-line' }, h('span', { class: 'brand-mark' }, icon('pin', 20)), 'Agriculture & Cooperatives Department · Balochistan'),
        h('h1', null, 'Agriculture Land & Inventory Management System'),
        h('p', null, 'One verified record of departmental land, residencies and inventory across all ' + BLR.DISTRICTS.length + ' districts, captured in the field and approved before it reaches the register.'),
        provinceOutline(),
        h('p', { class: 'fine' }, 'Phase 1 demonstration. All records shown are sample data and stay in this browser.')),
      h('section', { class: 'login-side' },
        h('form', { class: 'login-card', onsubmit: e => { e.preventDefault(); signIn(user.value, pass.value); } },
          h('h2', null, 'Sign in'),
          h('div', { class: 'field' }, h('label', { for: 'l-user' }, 'Username'), user),
          h('div', { class: 'field' }, h('label', { for: 'l-pass' }, 'Password'), pass),
          err,
          h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, 'Sign in'),
          h('div', { class: 'divider' }, h('span', null, 'Demo accounts')),
          h('div', { class: 'demo-list' }, BLR.DEMO_ACCOUNTS.map(a => h('button', { type: 'button', class: 'demo-acct', onclick: () => signIn(a.username, a.password) },
            h('strong', null, a.name), h('span', null, a.note)))),
          h('button', { type: 'button', class: 'link-btn', onclick: () => { if (confirm('Reset the demo? All entries, approvals and accounts created in this browser will be replaced by the original sample data.')) { store.resetDemo(); toast('Demo data has been reset.'); } } }, 'Reset demo data'),
          BLR.ui.poweredBy()))));
  }

  // ------------------------------------------------------------------ shell
  function buildShell(user) {
    const nav = h('nav', { class: 'nav', 'aria-label': 'Main' });
    const device = h('div', { class: 'device' });
    const main = h('main', { class: 'main', id: 'main' });
    set(root, h('div', { class: 'shell' },
      h('aside', { class: 'side' },
        h('a', { class: 'brand', href: '#/map' }, h('span', { class: 'brand-mark' }, icon('pin', 20)), h('span', null, h('strong', null, 'Land & Inventory'), h('small', null, 'Management System · Agriculture'))),
        nav,
        h('div', { class: 'side-foot' },
          device,
          h('div', { class: 'who' }, h('span', { class: 'avatar' }, user.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()), h('span', null, h('strong', null, user.name), h('small', null, ROLE_LABEL[user.role] + (user.district ? ' · ' + user.district : '')))),
          h('button', { class: 'side-btn', type: 'button', onclick: () => { store.logout(); location.hash = ''; render(); } }, icon('out', 16), 'Sign out'),
          h('p', { class: 'fine' }, 'Phase 1 demo · sample data'),
          BLR.ui.poweredBy())),
      main));
    shell = { nav, device, main };
    shellUser = user.id;
  }

  function updateShell(user, current) {
    set(shell.nav, NAV[user.role].map(item => {
      const n = item.badge ? item.badge(user) : 0;
      return h('a', { href: '#/' + item.route, class: 'nav-item' + (current === item.route ? ' on' : ''), 'aria-current': current === item.route ? 'page' : null }, icon(item.icon), h('span', null, item.label), n ? h('span', { class: 'nav-badge' }, n) : null);
    }));
    if (user.role !== 'operator') { shell.device.replaceChildren(); return; }
    const offline = store.deviceOffline(), forced = store.forcedOffline(), queued = store.outbox().length;
    set(shell.device, 
      h('div', { class: 'device-row' },
        h('span', { class: 'dot ' + (offline ? 'dot-off' : 'dot-on') }),
        h('span', { class: 'grow' }, h('strong', null, offline ? 'Device offline' : 'Device online'), h('small', null, syncing ? 'Uploading…' : queued ? queued + ' waiting to upload' : offline ? 'Entries are kept on this device' : 'Entries upload immediately')),
        h('button', { type: 'button', class: 'switch' + (forced ? '' : ' on'), role: 'switch', 'aria-checked': String(!forced), 'aria-label': 'Device connection', title: 'Demo switch: simulate losing the connection in the field', onclick: () => store.setForcedOffline(!forced) }, h('i'))));
  }

  // ------------------------------------------------------------------- sync
  function maybeSync() {
    const user = store.currentUser();
    if (syncing || !user || user.role !== 'operator' || store.deviceOffline() || !store.outbox().length) return;
    syncing = true;
    setTimeout(() => {
      syncing = false;
      let n = 0;
      try { n = store.sync(); } catch (e) { toast('Sync failed: ' + e.message, 'warn'); }
      const left = store.outbox().length;
      if (n) toast(n + (n === 1 ? ' entry' : ' entries') + ' uploaded and sent for approval.');
      if (left) toast(left + ' could not be uploaded. See My submissions.', 'warn');
      render();
    }, 900); // brief pause so the upload is visible in the demo
    render();
  }

  // ----------------------------------------------------------------- render
  function render() {
    const user = store.currentUser();
    if (!user) return renderLogin();
    const r = route();
    if (!NAV[user.role].some(n => n.route === r.name)) { location.hash = '#/map'; return; }
    if (!shell || shellUser !== user.id) { if (view && view.destroy) view.destroy(); view = null; viewName = null; buildShell(user); }
    updateShell(user, r.name);
    if (viewName !== r.name) {
      if (view && view.destroy) view.destroy();
      shell.main.replaceChildren();
      shell.main.scrollTop = 0;
      view = BLR.views[r.name](shell.main);
      viewName = r.name;
    }
    view.update(r.args);
    refreshDrawer();
  }

  BLR.app = { syncNow: maybeSync };

  store.init();
  store.onChange(() => { render(); maybeSync(); });
  window.addEventListener('hashchange', () => { closeDrawer(); render(); });
  render();
  maybeSync();
})();
