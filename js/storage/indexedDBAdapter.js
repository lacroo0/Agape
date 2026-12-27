/** Browser development storage adapter backed by IndexedDB (used only when SQLite is unavailable). */
window.Agape = window.Agape || {};

(() => {
  const DB_NAME = 'agape_dev_db';
  const DB_VERSION = 1;
  const STORES = ['reading_schedule', 'reading_progress', 'reflections', 'app_settings'];

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB is not available in this browser.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('reading_schedule')) {
          const s = db.createObjectStore('reading_schedule', { keyPath: 'id', autoIncrement: true });
          s.createIndex('reading_date', 'reading_date', { unique: true });
        }
        if (!db.objectStoreNames.contains('reading_progress')) {
          const s = db.createObjectStore('reading_progress', { keyPath: 'id', autoIncrement: true });
          s.createIndex('schedule_id', 'schedule_id', { unique: false });
          s.createIndex('schedule_testament', ['schedule_id', 'testament'], { unique: true });
        }
        if (!db.objectStoreNames.contains('reflections')) {
          const s = db.createObjectStore('reflections', { keyPath: 'id', autoIncrement: true });
          s.createIndex('schedule_id', 'schedule_id', { unique: false });
          s.createIndex('schedule_testament', ['schedule_id', 'testament'], { unique: true });
        }
        if (!db.objectStoreNames.contains('app_settings')) {
          const s = db.createObjectStore('app_settings', { keyPath: 'id', autoIncrement: true });
          s.createIndex('setting_key', 'setting_key', { unique: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
    });
    return dbPromise;
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
    });
  }

  async function withStore(storeName, mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      let result;
      Promise.resolve(fn(store, tx))
        .then((res) => { result = res; })
        .catch((err) => { try { tx.abort(); } catch {} reject(err); });
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
    });
  }

  async function runTransaction(storeNames, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      const stores = {};
      for (const name of storeNames) stores[name] = tx.objectStore(name);
      let result;
      Promise.resolve(fn(stores, tx))
        .then((res) => { result = res; })
        .catch((err) => { try { tx.abort(); } catch {} reject(err); });
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
    });
  }

  Agape.indexedDBAdapter = {
    STORES,
    open: openDB,
    reqToPromise,
    withStore,
    runTransaction,
    getAll: (storeName) => withStore(storeName, 'readonly', (s) => reqToPromise(s.getAll())),
    getByIndex: (storeName, indexName, key) =>
      withStore(storeName, 'readonly', (s) => reqToPromise(s.index(indexName).get(key))),
    getAllByIndex: (storeName, indexName, key) =>
      withStore(storeName, 'readonly', (s) => reqToPromise(s.index(indexName).getAll(key))),
    put: (storeName, record) =>
      withStore(storeName, 'readwrite', (s) => reqToPromise(s.put(record))),
    deleteById: (storeName, id) =>
      withStore(storeName, 'readwrite', (s) => reqToPromise(s.delete(id))),
    clearStore: (storeName) =>
      withStore(storeName, 'readwrite', (s) => reqToPromise(s.clear())),
  };
})();
