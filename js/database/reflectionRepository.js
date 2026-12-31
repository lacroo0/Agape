/** Repository for `reflections` records. */
window.Agape = window.Agape || {};

(() => {
  const dbCore = () => Agape.dbCore;

  async function getReflections() {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      return dbCore().getSqlite().query(
        `SELECT r.id, r.schedule_id, s.reading_date, s.old_testament, s.new_testament,
                r.testament, r.title, r.content, r.created_at, r.updated_at
         FROM reflections r
         INNER JOIN reading_schedule s ON s.id = r.schedule_id
         ORDER BY s.reading_date DESC, r.updated_at DESC;`,
      );
    }
    const idb = dbCore().getIdb();
    const [reflections, schedules] = await Promise.all([
      idb.getAll('reflections'),
      idb.getAll('reading_schedule'),
    ]);
    const scheduleById = new Map(schedules.map((s) => [s.id, s]));
    return reflections
      .filter((r) => scheduleById.has(r.schedule_id))
      .map((r) => {
        const s = scheduleById.get(r.schedule_id);
        return {
          ...r,
          reading_date: s.reading_date,
          old_testament: s.old_testament,
          new_testament: s.new_testament,
        };
      });
  }

  async function saveReflection({ scheduleId, testament, title = '', content, createdAt, updatedAt }) {
    dbCore().assertInitialized();
    const now = new Date().toISOString();
    const created = createdAt || now;
    const updated = updatedAt || now;

    if (dbCore().getDriverType() === 'sqlite') {
      const res = await dbCore().getSqlite().run(
        `INSERT INTO reflections (schedule_id, testament, title, content, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(schedule_id, testament) DO UPDATE SET
           title = excluded.title,
           content = excluded.content,
           updated_at = excluded.updated_at;`,
        [scheduleId, testament, title, content, created, updated],
      );
      return res.lastId;
    }

    const idb = dbCore().getIdb();
    return idb.runTransaction(['reflections'], async ({ reflections: store }) => {
      const idx = store.index('schedule_testament');
      const existing = await idb.reqToPromise(idx.get([scheduleId, testament]));
      return idb.reqToPromise(store.put(existing
        ? { ...existing, title, content, updated_at: updated }
        : { schedule_id: scheduleId, testament, title, content, created_at: created, updated_at: updated }));
    });
  }

  async function updateReflection({ id, title = '', content, updatedAt }) {
    dbCore().assertInitialized();
    const updated = updatedAt || new Date().toISOString();
    if (dbCore().getDriverType() === 'sqlite') {
      await dbCore().getSqlite().run(
        'UPDATE reflections SET title = ?, content = ?, updated_at = ? WHERE id = ?;',
        [title, content, updated, Number(id)],
      );
      return;
    }
    const idb = dbCore().getIdb();
    await idb.runTransaction(['reflections'], async ({ reflections: store }) => {
      const existing = await idb.reqToPromise(store.get(Number(id)));
      if (existing) {
        await idb.reqToPromise(store.put({ ...existing, title, content, updated_at: updated }));
      }
    });
  }

  async function deleteReflection(id) {
    dbCore().assertInitialized();
    if (dbCore().getDriverType() === 'sqlite') {
      await dbCore().getSqlite().run('DELETE FROM reflections WHERE id = ?;', [Number(id)]);
      return;
    }
    await dbCore().getIdb().deleteById('reflections', Number(id));
  }

  Agape.reflectionRepository = {
    getReflections,
    saveReflection,
    updateReflection,
    deleteReflection,
  };
})();
