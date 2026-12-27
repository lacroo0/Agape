/** Pure calculations from saved data. No DOM access, nothing hardcoded. */
(() => {
  const { toKey, addDays, today, fromKey } = Agape.utils;
  const { TESTAMENTS } = Agape.store;
  const store = Agape.store;

  /** Testaments that actually have an assignment on a date. */
  const assigned = (date) => TESTAMENTS.filter((t) => store.entry(date)?.[t]);

  /** 'none' | 'pending' | 'partial' | 'completed' | 'missed' */
  function dayStatus(date) {
    const parts = assigned(date);
    if (!parts.length) return 'none';
    const done = parts.filter((t) => store.isDone(date, t)).length;
    if (done === parts.length) return 'completed';
    if (done) return 'partial';
    return store.state.settings.markMissed && date < today() ? 'missed' : 'pending';
  }

  function totals(testament) {
    let total = 0;
    let done = 0;
    for (const date of Object.keys(store.state.schedule)) {
      for (const t of assigned(date)) {
        if (testament && t !== testament) continue;
        total += 1;
        if (store.isDone(date, t)) done += 1;
      }
    }
    return { total, done, pending: total - done, percent: total ? Math.floor((done / total) * 100) : 0 };
  }

  /** A streak counts consecutive scheduled days with every assignment done.
   *  Today does not break the current streak while it is still unfinished.
   *  Calendar days with no assignment are ignored. */
  function streaks() {
    const now = today();
    const dates = Object.keys(store.state.schedule).filter((d) => assigned(d).length).sort();
    let run = 0;
    let longest = 0;
    let current = 0;
    for (const date of dates) {
      const complete = assigned(date).every((t) => store.isDone(date, t));
      if (date > now && !complete) { run = 0; continue; }
      run = complete ? run + 1 : 0;
      longest = Math.max(longest, run);
      if (date < now || (date === now && complete)) current = run;
    }
    return { current, longest };
  }

  /** Every completion with the local day on which it was marked. */
  function completionLog() {
    const log = [];
    for (const [date, record] of Object.entries(store.state.completions)) {
      for (const t of assigned(date)) {
        const at = record[`${t}CompletedAt`];
        if (record[`${t}Completed`] && at) log.push({ date, testament: t, at, day: toKey(new Date(at)) });
      }
    }
    return log.sort((a, b) => b.at.localeCompare(a.at));
  }

  function weeklyActivity() {
    const log = completionLog();
    return Array.from({ length: 7 }, (_, i) => {
      const day = addDays(today(), i - 6);
      return {
        label: fromKey(day).toLocaleDateString('en-US', { weekday: 'short' }),
        value: log.filter((e) => e.day === day).length,
      };
    });
  }

  function monthlyActivity() {
    const log = completionLog();
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const first = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const month = toKey(first).slice(0, 7);
      return {
        label: first.toLocaleDateString('en-US', { month: 'short' }),
        value: log.filter((e) => e.day.startsWith(month)).length,
      };
    });
  }

  Agape.stats = { assigned, dayStatus, totals, streaks, completionLog, weeklyActivity, monthlyActivity };
})();
