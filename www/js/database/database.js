/** Database manager: SQLite on Capacitor Android, IndexedDB fallback in desktop/mobile browsers. */
window.Agape = window.Agape || {};

(() => {
  const { DB_NAME, DB_VERSION } = Agape.schema;

  let initialized = false;
  let initPromise = null;
  let driverType = null; // 'sqlite' | 'indexeddb'
  let sqlitePlugin = null;
  let txQueue = Promise.resolve();

  function isNativeAndroid() {
    const cap = window.Capacitor;
    return Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  }

  function assertInitialized() {
    if (!initialized) {
      throw new Error('Database has not been initialized yet.');
    }
  }

  function enqueue(fn) {
    const run = txQueue.then(fn, fn);
    txQueue = run.catch(() => {});
    return run;
  }

  const sqliteDriver = {
    async execute(statements) {
      await sqlitePlugin.execute({ database: DB_NAME, statements, transaction: false, readonly: false });
    },
    async query(statement, values = []) {
      const res = await sqlitePlugin.query({ database: DB_NAME, statement, values, readonly: false });
      return res?.values || [];
    },
    async run(statement, values = []) {
      const res = await sqlitePlugin.run({ database: DB_NAME, statement, values, transaction: false, readonly: false });
      return res?.changes || { changes: 0, lastId: 0 };
    },
    transaction(fn) {
      return enqueue(async () => {
        await sqlitePlugin.beginTransaction({ database: DB_NAME, readonly: false });
        try {
          const result = await fn();
          await sqlitePlugin.commitTransaction({ database: DB_NAME, readonly: false });
          return result;
        } catch (error) {
          try { await sqlitePlugin.rollbackTransaction({ database: DB_NAME, readonly: false }); } catch {}
          throw error;
        }
      });
    },
  };

  async function initialize() {
    if (initialized) return { driver: driverType };
    if (initPromise) return initPromise;

    initPromise = (async () => {
      if (isNativeAndroid()) {
        sqlitePlugin = window.Capacitor?.Plugins?.CapacitorSQLite;
        if (!sqlitePlugin) {
          throw new Error('CapacitorSQLite plugin is not available on this Android build.');
        }
        try {
          await sqlitePlugin.createConnection({
            database: DB_NAME,
            encrypted: false,
            mode: 'no-encryption',
            version: DB_VERSION,
            readonly: false,
          });
        } catch (err) {
          // Connection may already exist across hot reloads; check before failing.
          const check = await sqlitePlugin.isConnection?.({ database: DB_NAME, readonly: false }).catch(() => null);
          if (!check?.result) throw err;
        }
        const openCheck = await sqlitePlugin.isDBOpen({ database: DB_NAME, readonly: false }).catch(() => ({ result: false }));
        if (!openCheck?.result) {
          await sqlitePlugin.open({ database: DB_NAME, readonly: false });
        }
        await sqliteDriver.execute('PRAGMA foreign_keys = ON;');
        await Agape.migrations.runMigrations(sqliteDriver);
        driverType = 'sqlite';
      } else {
        await Agape.indexedDBAdapter.open();
        driverType = 'indexeddb';
      }

      initialized = true;
      return { driver: driverType };
    })().catch((err) => {
      initPromise = null;
      initialized = false;
      throw err;
    });

    return initPromise;
  }

  Agape.dbCore = {
    initialize,
    isNativeAndroid,
    isReady: () => initialized,
    getDriverType: () => { assertInitialized(); return driverType; },
    getSqlite: () => { assertInitialized(); return sqliteDriver; },
    getIdb: () => { assertInitialized(); return Agape.indexedDBAdapter; },
    assertInitialized,
  };
})();
