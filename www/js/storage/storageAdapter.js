/** Storage adapter bridging SQLite/IndexedDB repositories with Agape.store and backup/restore. */
window.Agape = window.Agape || {};

(() => {
  const dbCore = () => Agape.dbCore;
  const readingRepo = () => Agape.readingRepository;
  const progressRepo = () => Agape.progressRepository;
  const reflectionRepo = () => Agape.reflectionRepository;
  const settingsRepo = () => Agape.settingsRepository;

  const LEGACY_LOCALSTORAGE_KEY = 'agape.data.v1';
  const TESTAMENTS = ['oldTestament', 'newTestament'];

  const Database = {
    initialize: () => dbCore().initialize(),
    getSchedule: (date) => readingRepo().getSchedule(date),
    getAllSchedule: () => readingRepo().getAllSchedule(),
    saveSchedule: (entries, mode) => readingRepo().saveSchedule(entries, mode),
    getProgress: (scheduleId) => progressRepo().getProgress(scheduleId),
    saveProgress: (data) => progressRepo().saveProgress(data),
    undoProgress: (scheduleId, testament) => progressRepo().undoProgress(scheduleId, testament),
    saveReflection: (data) => reflectionRepo().saveReflection(data),
    getReflections: () => reflectionRepo().getReflections(),
    updateReflection: (data) => reflectionRepo().updateReflection(data),
    deleteReflection: (id) => reflectionRepo().deleteReflection(id),
    getSetting: (key) => settingsRepo().getSetting(key),
    saveSetting: (key, value) => settingsRepo().saveSetting(key, value),
  };

  async function clearAll() {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      const sqlite = dbCore().getSqlite();
      await sqlite.transaction(async () => {
        await sqlite.run('DELETE FROM reflections;');
        await sqlite.run('DELETE FROM reading_progress;');
        await sqlite.run('DELETE FROM reading_schedule;');
        await sqlite.run('DELETE FROM app_settings;');
      });
      return;
    }
    const idb = dbCore().getIdb();
    await idb.runTransaction(idb.STORES, async (stores) => {
      for (const name of idb.STORES) {
        await idb.reqToPromise(stores[name].clear());
      }
    });
  }

  /**
   * Replaces all database tables inside a single transaction from a validated Agape state object.
   */
  async function restoreAll(state) {
    dbCore().assertInitialized();
    const scheduleEntries = Object.values(state.schedule || {});
    const completionEntries = Object.values(state.completions || {});
    const reflections = state.reflections || [];
    const settingsEntries = [
      ['theme', state.settings.theme],
      ['themeColor', state.settings.themeColor || 'sage'],
      ['markMissed', String(state.settings.markMissed)],
      ['reminder_enabled', String(state.settings.reminder.enabled)],
      ['reminder_time', state.settings.reminder.time],
      ['reminder_onlyIfPending', String(state.settings.reminder.onlyIfPending)],
    ];

    if (dbCore().getDriverType() === 'sqlite') {
      const sqlite = dbCore().getSqlite();
      await sqlite.transaction(async () => {
        await sqlite.run('DELETE FROM reflections;');
        await sqlite.run('DELETE FROM reading_progress;');
        await sqlite.run('DELETE FROM reading_schedule;');
        await sqlite.run('DELETE FROM app_settings;');

        const idByDate = new Map();
        const allDates = new Set([
          ...scheduleEntries.map((e) => e.date),
          ...completionEntries.map((c) => c.date),
          ...reflections.map((r) => r.date),
        ]);

        for (const date of allDates) {
          const entry = state.schedule[date] || { date, oldTestament: '', newTestament: '' };
          const res = await sqlite.run(
            'INSERT INTO reading_schedule (reading_date, old_testament, new_testament) VALUES (?, ?, ?);',
            [date, entry.oldTestament || '', entry.newTestament || ''],
          );
          let id = res.lastId;
          if (!id) {
            const rows = await sqlite.query('SELECT id FROM reading_schedule WHERE reading_date = ? LIMIT 1;', [date]);
            id = rows[0]?.id;
          }
          idByDate.set(date, id);
        }

        for (const c of completionEntries) {
          const scheduleId = idByDate.get(c.date);
          if (!scheduleId) continue;
          for (const t of TESTAMENTS) {
            const done = c[`${t}Completed`] === true ? 1 : 0;
            const at = done ? (c[`${t}CompletedAt`] || '') : '';
            if (done || at) {
              await sqlite.run(
                'INSERT INTO reading_progress (schedule_id, testament, is_completed, completed_at) VALUES (?, ?, ?, ?);',
                [scheduleId, t, done, at],
              );
            }
          }
        }

        for (const r of reflections) {
          const scheduleId = idByDate.get(r.date);
          if (!scheduleId) continue;
          const now = new Date().toISOString();
          await sqlite.run(
            `INSERT INTO reflections (schedule_id, testament, title, content, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(schedule_id, testament) DO UPDATE SET
               title = excluded.title,
               content = excluded.content,
               updated_at = excluded.updated_at;`,
            [scheduleId, r.testament, r.title || '', r.content, r.createdAt || now, r.updatedAt || now],
          );
        }

        for (const [k, v] of settingsEntries) {
          await sqlite.run(
            'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?);',
            [k, v],
          );
        }
      });
      return;
    }

    const idb = dbCore().getIdb();
    await idb.runTransaction(idb.STORES, async (stores) => {
      for (const name of idb.STORES) {
        await idb.reqToPromise(stores[name].clear());
      }

      const idByDate = new Map();
      const allDates = new Set([
        ...scheduleEntries.map((e) => e.date),
        ...completionEntries.map((c) => c.date),
        ...reflections.map((r) => r.date),
      ]);

      for (const date of allDates) {
        const entry = state.schedule[date] || { date, oldTestament: '', newTestament: '' };
        const id = await idb.reqToPromise(stores.reading_schedule.put({
          reading_date: date,
          old_testament: entry.oldTestament || '',
          new_testament: entry.newTestament || '',
        }));
        idByDate.set(date, id);
      }

      for (const c of completionEntries) {
        const scheduleId = idByDate.get(c.date);
        if (!scheduleId) continue;
        for (const t of TESTAMENTS) {
          const done = c[`${t}Completed`] === true ? 1 : 0;
          const at = done ? (c[`${t}CompletedAt`] || '') : '';
          if (done || at) {
            await idb.reqToPromise(stores.reading_progress.put({
              schedule_id: scheduleId,
              testament: t,
              is_completed: done,
              completed_at: at,
            }));
          }
        }
      }

      for (const r of reflections) {
        const scheduleId = idByDate.get(r.date);
        if (!scheduleId) continue;
        const now = new Date().toISOString();
        await idb.reqToPromise(stores.reflections.put({
          schedule_id: scheduleId,
          testament: r.testament,
          title: r.title || '',
          content: r.content,
          created_at: r.createdAt || now,
          updated_at: r.updatedAt || now,
        }));
      }

      for (const [k, v] of settingsEntries) {
        await idb.reqToPromise(stores.app_settings.put({
          setting_key: k,
          setting_value: v,
        }));
      }
    });
  }

  /**
   * Loads all records from SQLite / IndexedDB into Agape's in-memory state shape.
   */
  async function loadAllState(defaultsFactory) {
    const [scheduleRows, progressRows, reflectionRows, settingsMap] = await Promise.all([
      readingRepo().getAllSchedule(),
      progressRepo().getAllProgress(),
      reflectionRepo().getReflections(),
      settingsRepo().getAllSettings(),
    ]);

    const state = defaultsFactory();

    for (const row of scheduleRows) {
      if (row.old_testament || row.new_testament) {
        state.schedule[row.reading_date] = {
          id: row.id,
          date: row.reading_date,
          oldTestament: row.old_testament || '',
          newTestament: row.new_testament || '',
        };
      }
    }

    for (const p of progressRows) {
      const date = p.reading_date;
      if (!date) continue;
      const rec = state.completions[date] || (state.completions[date] = {
        date,
        oldTestamentCompleted: false,
        oldTestamentCompletedAt: '',
        newTestamentCompleted: false,
        newTestamentCompletedAt: '',
      });
      const done = Number(p.is_completed) === 1;
      rec[`${p.testament}Completed`] = done;
      rec[`${p.testament}CompletedAt`] = done ? (p.completed_at || '') : '';
    }

    state.reflections = reflectionRows.map((r) => ({
      id: String(r.id),
      scheduleId: r.schedule_id,
      date: r.reading_date,
      testament: r.testament,
      reference: r.testament === 'oldTestament' ? (r.old_testament || '') : (r.new_testament || ''),
      title: r.title || '',
      content: r.content,
      createdAt: r.created_at || '',
      updatedAt: r.updated_at || '',
    }));

    if (settingsMap.theme === 'dark' || settingsMap.theme === 'light') {
      state.settings.theme = settingsMap.theme;
    }
    if (['sage', 'parchment', 'galilee', 'sharon', 'hyssop', 'bethlehem', 'jordan', 'cinnamon'].includes(settingsMap.themeColor)) {
      state.settings.themeColor = settingsMap.themeColor;
    }
    if (settingsMap.markMissed !== undefined) {
      state.settings.markMissed = settingsMap.markMissed === 'true';
    }
    if (settingsMap.reminder_enabled !== undefined) {
      state.settings.reminder.enabled = settingsMap.reminder_enabled === 'true';
    }
    if (settingsMap.reminder_time && /^([01]\d|2[0-3]):[0-5]\d$/.test(settingsMap.reminder_time)) {
      state.settings.reminder.time = settingsMap.reminder_time;
    }
    if (settingsMap.reminder_onlyIfPending !== undefined) {
      state.settings.reminder.onlyIfPending = settingsMap.reminder_onlyIfPending !== 'false';
    }

    return state;
  }

  /**
   * One-time migration from legacy LocalStorage (`agape.data.v1`) if the database is empty.
   */
  async function migrateLegacyLocalStorage(validateFn) {
    try {
      const migrated = await settingsRepo().getSetting('migrated_from_localstorage');
      if (migrated === '1') return false;

      const raw = localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
      if (!raw) {
        await settingsRepo().saveSetting('migrated_from_localstorage', '1');
        return false;
      }

      const [existingSchedule, existingReflections] = await Promise.all([
        readingRepo().getAllSchedule(),
        reflectionRepo().getReflections(),
      ]);
      if (existingSchedule.length > 0 || existingReflections.length > 0) {
        await settingsRepo().saveSetting('migrated_from_localstorage', '1');
        return false;
      }

      const validated = validateFn(JSON.parse(raw));
      await restoreAll(validated);
      await settingsRepo().saveSetting('migrated_from_localstorage', '1');
      return true;
    } catch (error) {
      console.warn('Legacy LocalStorage migration skipped:', error);
      return false;
    }
  }

  Agape.Database = Database;
  Agape.storageAdapter = {
    clearAll,
    restoreAll,
    loadAllState,
    migrateLegacyLocalStorage,
  };
})();
