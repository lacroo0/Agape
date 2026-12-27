/** Repository for `app_settings` key-value preferences. */
window.Agape = window.Agape || {};

(() => {
  const dbCore = () => Agape.dbCore;

  async function getSetting(key) {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      const rows = await dbCore().getSqlite().query(
        'SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1;',
        [key],
      );
      return rows.length ? rows[0].setting_value : null;
    }
    const row = await dbCore().getIdb().getByIndex('app_settings', 'setting_key', key);
    return row ? row.setting_value : null;
  }

  async function getAllSettings() {
    dbCore().assertInitialized();
    const rows = dbCore().getDriverType() === 'sqlite'
      ? await dbCore().getSqlite().query('SELECT setting_key, setting_value FROM app_settings;')
      : await dbCore().getIdb().getAll('app_settings');
    const out = {};
    for (const r of rows) out[r.setting_key] = r.setting_value;
    return out;
  }

  async function saveSetting(key, value) {
    dbCore().assertInitialized();
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    if (dbCore().getDriverType() === 'sqlite') {
      await dbCore().getSqlite().run(
        `INSERT INTO app_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value;`,
        [key, str],
      );
      return;
    }
    const idb = dbCore().getIdb();
    await idb.runTransaction(['app_settings'], async ({ app_settings: store }) => {
      const existing = await idb.reqToPromise(store.index('setting_key').get(key));
      await idb.reqToPromise(store.put(existing
        ? { ...existing, setting_value: str }
        : { setting_key: key, setting_value: str }));
    });
  }

  Agape.settingsRepository = {
    getSetting,
    getAllSettings,
    saveSetting,
  };
})();
