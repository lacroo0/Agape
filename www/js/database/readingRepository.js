/** Repository for `reading_schedule` records. */
window.Agape = window.Agape || {};

(() => {
  const dbCore = () => Agape.dbCore;

  async function getSchedule(date) {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      const rows = await dbCore().getSqlite().query(
        'SELECT id, reading_date, old_testament, new_testament FROM reading_schedule WHERE reading_date = ? LIMIT 1;',
        [date],
      );
      return rows[0] || null;
    }
    return (await dbCore().getIdb().getByIndex('reading_schedule', 'reading_date', date)) || null;
  }

  async function getAllSchedule() {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      return dbCore().getSqlite().query(
        'SELECT id, reading_date, old_testament, new_testament FROM reading_schedule ORDER BY reading_date ASC;',
      );
    }
    const all = await dbCore().getIdb().getAll('reading_schedule');
    return all.sort((a, b) => a.reading_date.localeCompare(b.reading_date));
  }

  /**
   * Saves imported or restored schedule entries inside a transaction.
   * @param {Array<{ date?: string, reading_date?: string, oldTestament?: string, old_testament?: string, newTestament?: string, new_testament?: string }>} entries
   * @param {'merge'|'replace'} mode
   */
  async function saveSchedule(entries, mode = 'merge') {
    dbCore().assertInitialized();
    const normalized = entries.map((e) => ({
      reading_date: e.reading_date || e.date,
      old_testament: e.old_testament ?? e.oldTestament ?? '',
      new_testament: e.new_testament ?? e.newTestament ?? '',
    }));

    if (dbCore().getDriverType() === 'sqlite') {
      const sqlite = dbCore().getSqlite();
      await sqlite.transaction(async () => {
        if (mode === 'replace') {
          const existing = await sqlite.query('SELECT id, reading_date FROM reading_schedule;');
          const incomingDates = new Set(normalized.map((e) => e.reading_date));
          for (const row of existing) {
            if (!incomingDates.has(row.reading_date)) {
              await sqlite.run('DELETE FROM reading_schedule WHERE id = ?;', [row.id]);
            }
          }
          for (const e of normalized) {
            await sqlite.run(
              `INSERT INTO reading_schedule (reading_date, old_testament, new_testament)
               VALUES (?, ?, ?)
               ON CONFLICT(reading_date) DO UPDATE SET
                 old_testament = excluded.old_testament,
                 new_testament = excluded.new_testament;`,
              [e.reading_date, e.old_testament, e.new_testament],
            );
          }
        } else {
          for (const e of normalized) {
            await sqlite.run(
              `INSERT OR IGNORE INTO reading_schedule (reading_date, old_testament, new_testament)
               VALUES (?, ?, ?);`,
              [e.reading_date, e.old_testament, e.new_testament],
            );
          }
        }
      });
      return;
    }

    const idb = dbCore().getIdb();
    await idb.runTransaction(['reading_schedule'], async ({ reading_schedule: store }) => {
      const existing = await idb.reqToPromise(store.getAll());
      const byDate = new Map(existing.map((r) => [r.reading_date, r]));
      if (mode === 'replace') {
        const incomingDates = new Set(normalized.map((e) => e.reading_date));
        for (const row of existing) {
          if (!incomingDates.has(row.reading_date)) {
            await idb.reqToPromise(store.delete(row.id));
          }
        }
        for (const e of normalized) {
          const prev = byDate.get(e.reading_date);
          await idb.reqToPromise(store.put(prev ? { ...prev, ...e } : e));
        }
      } else {
        for (const e of normalized) {
          if (!byDate.has(e.reading_date)) {
            await idb.reqToPromise(store.put(e));
          }
        }
      }
    });
  }

  async function ensureScheduleForDate(date) {
    const existing = await getSchedule(date);
    if (existing) return existing;
    await saveSchedule([{ reading_date: date, old_testament: '', new_testament: '' }], 'merge');
    return getSchedule(date);
  }

  Agape.readingRepository = {
    getSchedule,
    getAllSchedule,
    saveSchedule,
    ensureScheduleForDate,
  };
})();
