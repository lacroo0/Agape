/** Repository for `reading_progress` records. */
window.Agape = window.Agape || {};

(() => {
  const dbCore = () => Agape.dbCore;

  async function getProgress(scheduleId) {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      return dbCore().getSqlite().query(
        'SELECT id, schedule_id, testament, is_completed, completed_at FROM reading_progress WHERE schedule_id = ?;',
        [scheduleId],
      );
    }
    return dbCore().getIdb().getAllByIndex('reading_progress', 'schedule_id', scheduleId);
  }

  async function getAllProgress() {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      return dbCore().getSqlite().query(
        `SELECT p.id, p.schedule_id, s.reading_date, p.testament, p.is_completed, p.completed_at
         FROM reading_progress p
         INNER JOIN reading_schedule s ON s.id = p.schedule_id
         ORDER BY s.reading_date ASC;`,
      );
    }
    const idb = dbCore().getIdb();
    const [progressRows, scheduleRows] = await Promise.all([
      idb.getAll('reading_progress'),
      idb.getAll('reading_schedule'),
    ]);
    const dateById = new Map(scheduleRows.map((s) => [s.id, s.reading_date]));
    return progressRows
      .filter((p) => dateById.has(p.schedule_id))
      .map((p) => ({ ...p, reading_date: dateById.get(p.schedule_id) }));
  }

  async function saveProgress({ scheduleId, testament, isCompleted = 1, completedAt = new Date().toISOString() }) {
    dbCore().assertInitialized();
    const completedFlag = isCompleted ? 1 : 0;
    const timestamp = completedFlag ? (completedAt || new Date().toISOString()) : '';

    if (dbCore().getDriverType() === 'sqlite') {
      await dbCore().getSqlite().run(
        `INSERT INTO reading_progress (schedule_id, testament, is_completed, completed_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(schedule_id, testament) DO UPDATE SET
           is_completed = excluded.is_completed,
           completed_at = excluded.completed_at;`,
        [scheduleId, testament, completedFlag, timestamp],
      );
      return;
    }

    const idb = dbCore().getIdb();
    await idb.runTransaction(['reading_progress'], async ({ reading_progress: store }) => {
      const idx = store.index('schedule_testament');
      const existing = await idb.reqToPromise(idx.get([scheduleId, testament]));
      await idb.reqToPromise(store.put(existing
        ? { ...existing, is_completed: completedFlag, completed_at: timestamp }
        : { schedule_id: scheduleId, testament, is_completed: completedFlag, completed_at: timestamp }));
    });
  }

  async function undoProgress(scheduleId, testament) {
    return saveProgress({ scheduleId, testament, isCompleted: 0, completedAt: '' });
  }

  Agape.progressRepository = {
    getProgress,
    getAllProgress,
    saveProgress,
    undoProgress,
  };
})();
