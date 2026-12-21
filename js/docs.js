// Uploaded documents (allotment orders, notifications and other supporting papers).
// The files are too large for localStorage, so they are kept in this browser's IndexedDB and a
// record only carries {id, name, type, size}. In phase 2 this becomes an upload to the server.
(function () {
  'use strict';
  const BLR = (window.BLR = window.BLR || {});
  const DB = 'blr-documents', STORE = 'files';
  const MAX_FILES = 5, MAX_BYTES = 10 * 1024 * 1024;
  const ALLOWED = /\.(pdf|jpe?g|png|docx?|xlsx?)$/i;
  const memory = new Map(); // used only if the browser refuses IndexedDB; lasts until the page closes
  let opening = null;

  function open() {
    if (!opening) {
      opening = new Promise(resolve => {
        try {
          const req = indexedDB.open(DB, 1);
          req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
          req.onsuccess = () => resolve(req.result);
          req.onerror = req.onblocked = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    }
    return opening;
  }
  /** Run one request against the file store; resolves with its result. */
  function run(mode, make) {
    return open().then(db => new Promise((resolve, reject) => {
      if (!db) return resolve(undefined);
      const tx = db.transaction(STORE, mode);
      const req = make(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('The document could not be saved in this browser.'));
    }));
  }

  const size = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

  BLR.docs = {
    MAX_FILES, ACCEPT: '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx',
    size,
    /** Returns a message if the file cannot be attached, otherwise ''. */
    check(file, attached) {
      if (attached >= MAX_FILES) return 'At most ' + MAX_FILES + ' documents can be attached to one entry.';
      if (!ALLOWED.test(file.name)) return '“' + file.name + '” is not a PDF, image, Word or Excel file.';
      if (file.size > MAX_BYTES) return '“' + file.name + '” is larger than ' + size(MAX_BYTES) + '.';
      if (!file.size) return '“' + file.name + '” is empty.';
      return '';
    },
    /** Store a file and return the small description that goes on the record. */
    async put(file) {
      const meta = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: file.name.slice(0, 160), type: file.type || '', size: file.size };
      const entry = Object.assign({ addedAt: new Date().toISOString(), data: await file.arrayBuffer() }, meta);
      if (!(await open())) memory.set(meta.id, entry); else await run('readwrite', s => s.put(entry));
      return meta;
    },
    async get(id) { return memory.get(id) || (await run('readonly', s => s.get(id))) || null; },
    async remove(id) { memory.delete(id); try { await run('readwrite', s => s.delete(id)); } catch (e) { /* nothing to remove */ } },
    async clear() { memory.clear(); try { await run('readwrite', s => s.clear()); } catch (e) { /* already empty */ } },
    /** Show a document in a new tab (or download it if the browser cannot display it). */
    async view(meta) {
      const tab = window.open('', '_blank'); // opened first, while the click still counts as a user action
      const entry = await BLR.docs.get(meta.id);
      if (!entry) { if (tab) tab.close(); BLR.ui.toast('This document is not stored in this browser.', 'warn'); return; }
      const url = URL.createObjectURL(new Blob([entry.data], { type: entry.type || 'application/octet-stream' }));
      const inline = /^(application\/pdf|image\/)/.test(entry.type);
      if (tab && inline) tab.location.href = url;
      else {
        if (tab) tab.close();
        const a = document.createElement('a'); a.href = url; a.download = entry.name; document.body.append(a); a.click(); a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    },
  };
})();
