/** Data layer: reactive store backed by SQLite (Android) or IndexedDB (browser dev). */
(() => {
  const { isDateKey, uid } = Agape.utils;
  const KEY = 'agape.data.v1';
  const THEME_COLORS = ['sage', 'parchment', 'galilee', 'sharon', 'hyssop', 'bethlehem', 'jordan', 'cinnamon'];
  const TESTAMENTS = ['oldTestament', 'newTestament'];
  const LABELS = { oldTestament: 'Old Testament', newTestament: 'New Testament / Psalms' };

  const defaults = () => ({
    schedule: {},     // date -> { id?, date, oldTestament, newTestament }
    completions: {},  // date -> { date, oldTestamentCompleted, oldTestamentCompletedAt, ... }
    reflections: [],  // { id, scheduleId?, date, testament, reference, title, content, createdAt, updatedAt }
    settings: { theme: 'light', themeColor: 'sage', markMissed: false, reminder: { enabled: false, time: '06:00', onlyIfPending: true } },
  });

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const text = (v) => (typeof v === 'string' ? v : '');

  /** Validates legacy or internal state object. */
  function validate(raw) {
    if (!isObject(raw)) throw new Error('The data is not an Agape data object.');
    const { schedule, completions, reflections, settings } = raw;
    if (!isObject(schedule) || !isObject(completions) || !Array.isArray(reflections) || !isObject(settings)) {
      throw new Error('Schedule, completions, reflections or settings are missing or malformed.');
    }
    const clean = defaults();
    for (const [date, e] of Object.entries(schedule)) {
      if (!isDateKey(date) || !isObject(e)) throw new Error(`Invalid schedule entry: ${date}`);
      clean.schedule[date] = { date, oldTestament: text(e.oldTestament), newTestament: text(e.newTestament) };
    }
    for (const [date, c] of Object.entries(completions)) {
      if (!isDateKey(date) || !isObject(c)) throw new Error(`Invalid completion record: ${date}`);
      const record = { date };
      for (const t of TESTAMENTS) {
        record[`${t}Completed`] = c[`${t}Completed`] === true;
        record[`${t}CompletedAt`] = record[`${t}Completed`] ? text(c[`${t}CompletedAt`]) : '';
      }
      clean.completions[date] = record;
    }
    clean.reflections = reflections.map((r, i) => {
      if (!isObject(r) || !isDateKey(r.date) || !TESTAMENTS.includes(r.testament) || typeof r.content !== 'string') {
        throw new Error(`Invalid reflection at position ${i + 1}.`);
      }
      return {
        id: text(r.id) || uid(), date: r.date, testament: r.testament, reference: text(r.reference),
        title: text(r.title), content: r.content, createdAt: text(r.createdAt), updatedAt: text(r.updatedAt),
      };
    });
    const reminder = isObject(settings.reminder) ? settings.reminder : {};
    clean.settings = {
      theme: settings.theme === 'dark' ? 'dark' : 'light',
      themeColor: THEME_COLORS.includes(settings.themeColor) ? settings.themeColor : 'sage',
      markMissed: settings.markMissed === true,
      reminder: {
        enabled: reminder.enabled === true,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time) ? reminder.time : '06:00',
        onlyIfPending: reminder.onlyIfPending !== false,
      },
    };
    return clean;
  }

  /** Validates the SQLite-aligned JSON backup format (`readingSchedule`, `readingProgress`, `reflections`, `settings`). */
  function validateRelationalBackup(raw) {
    if (!isObject(raw)) throw new Error('The backup data is malformed.');
    const { readingSchedule, readingProgress, reflections, settings } = raw;
    if (!Array.isArray(readingSchedule) || !Array.isArray(readingProgress)
        || !Array.isArray(reflections) || !Array.isArray(settings)) {
      throw new Error('Backup sections (readingSchedule, readingProgress, reflections, settings) are missing or malformed.');
    }

    const clean = defaults();
    const dateById = new Map();

    for (const row of readingSchedule) {
      if (!isObject(row)) throw new Error('Invalid readingSchedule entry.');
      const date = row.reading_date || row.date;
      if (!isDateKey(date)) throw new Error(`Invalid schedule date: ${date}`);
      if (row.id !== undefined) dateById.set(row.id, date);
      clean.schedule[date] = {
        date,
        oldTestament: text(row.old_testament ?? row.oldTestament),
        newTestament: text(row.new_testament ?? row.newTestament),
      };
    }

    for (const p of readingProgress) {
      if (!isObject(p)) throw new Error('Invalid readingProgress entry.');
      const date = p.reading_date || p.date || dateById.get(p.schedule_id);
      if (!isDateKey(date) || !TESTAMENTS.includes(p.testament)) {
        throw new Error('Invalid readingProgress record.');
      }
      const rec = clean.completions[date] || (clean.completions[date] = {
        date, oldTestamentCompleted: false, oldTestamentCompletedAt: '',
        newTestamentCompleted: false, newTestamentCompletedAt: '',
      });
      const done = p.is_completed === 1 || p.is_completed === true;
      rec[`${p.testament}Completed`] = done;
      rec[`${p.testament}CompletedAt`] = done ? text(p.completed_at) : '';
    }

    clean.reflections = reflections.map((r, i) => {
      if (!isObject(r)) throw new Error(`Invalid reflection at position ${i + 1}.`);
      const date = r.reading_date || r.date || dateById.get(r.schedule_id);
      if (!isDateKey(date) || !TESTAMENTS.includes(r.testament) || typeof r.content !== 'string') {
        throw new Error(`Invalid reflection at position ${i + 1}.`);
      }
      return {
        id: r.id !== undefined ? String(r.id) : uid(),
        date,
        testament: r.testament,
        reference: clean.schedule[date]?.[r.testament] || text(r.reference),
        title: text(r.title),
        content: r.content,
        createdAt: text(r.created_at ?? r.createdAt),
        updatedAt: text(r.updated_at ?? r.updatedAt),
      };
    });

    const settingsMap = {};
    for (const s of settings) {
      if (!isObject(s) || typeof s.setting_key !== 'string') throw new Error('Invalid setting entry.');
      settingsMap[s.setting_key] = text(s.setting_value);
    }
    clean.settings = {
      theme: settingsMap.theme === 'dark' ? 'dark' : 'light',
      themeColor: THEME_COLORS.includes(settingsMap.themeColor) ? settingsMap.themeColor : 'sage',
      markMissed: settingsMap.markMissed === 'true',
      reminder: {
        enabled: settingsMap.reminder_enabled === 'true',
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(settingsMap.reminder_time) ? settingsMap.reminder_time : '06:00',
        onlyIfPending: settingsMap.reminder_onlyIfPending !== 'false',
      },
    };
    return clean;
  }

  let state = defaults();
  let loadProblem = '';
  let locked = false;
  const listeners = new Set();
  let writeQueue = Promise.resolve();

  function enqueueWrite(prevSnapshot, dbTask) {
    writeQueue = writeQueue.then(async () => {
      await dbTask();
    }).catch((error) => {
      console.error('Database write failed:', error);
      state = prevSnapshot;
      listeners.forEach((fn) => fn());
      Agape.ui?.toast?.(error.message || 'Could not save changes to the database.', true);
    });
    return writeQueue;
  }

  async function load() {
    loadProblem = '';
    locked = false;
    await Agape.Database.initialize();
    await Agape.storageAdapter.migrateLegacyLocalStorage(validate);
    state = await Agape.storageAdapter.loadAllState(defaults);
  }

  async function reloadFromDb() {
    state = await Agape.storageAdapter.loadAllState(defaults);
    listeners.forEach((fn) => fn());
  }

  function update(mutator, dbTask) {
    if (locked) throw new Error(loadProblem);
    const prevSnapshot = JSON.parse(JSON.stringify(state));
    const next = JSON.parse(JSON.stringify(state));
    mutator(next);
    state = next;
    listeners.forEach((fn) => fn());
    if (dbTask) enqueueWrite(prevSnapshot, dbTask);
  }

  const entry = (date) => state.schedule[date] || null;
  const isDone = (date, t) => state.completions[date]?.[`${t}Completed`] === true;
  const reflectionFor = (date, t) => state.reflections.find((r) => r.date === date && r.testament === t) || null;

  function setCompleted(date, testament, done) {
    const timestamp = done ? new Date().toISOString() : '';
    update((s) => {
      const record = s.completions[date] || (s.completions[date] = {
        date, oldTestamentCompleted: false, oldTestamentCompletedAt: '',
        newTestamentCompleted: false, newTestamentCompletedAt: '',
      });
      record[`${testament}Completed`] = done;
      record[`${testament}CompletedAt`] = timestamp;
    }, async () => {
      const row = await Agape.readingRepository.ensureScheduleForDate(date);
      if (done) {
        await Agape.Database.saveProgress({
          scheduleId: row.id,
          testament,
          isCompleted: 1,
          completedAt: timestamp,
        });
      } else {
        await Agape.Database.undoProgress(row.id, testament);
      }
    });
  }

  function saveReflection(date, testament, content, title = '') {
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!content.trim()) return;
    const existing = reflectionFor(date, testament);
    if (existing?.content === content && (existing?.title || '') === cleanTitle) return;
    const now = new Date().toISOString();
    const tempId = existing?.id || uid();
    update((s) => {
      const found = s.reflections.find((r) => r.date === date && r.testament === testament);
      if (found) Object.assign(found, { title: cleanTitle, content, updatedAt: now });
      else s.reflections.push({
        id: tempId, date, testament, reference: entry(date)?.[testament] || '',
        title: cleanTitle, content, createdAt: now, updatedAt: now,
      });
    }, async () => {
      const row = await Agape.readingRepository.ensureScheduleForDate(date);
      const savedId = await Agape.Database.saveReflection({
        scheduleId: row.id,
        testament,
        title: cleanTitle,
        content,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      if (!existing && savedId) {
        const target = state.reflections.find((r) => r.date === date && r.testament === testament);
        if (target) target.id = String(savedId);
      }
    });
  }

  function deleteReflection(id) {
    const target = state.reflections.find((r) => String(r.id) === String(id));
    update((s) => {
      s.reflections = s.reflections.filter((r) => String(r.id) !== String(id));
    }, async () => {
      if (target && /^\d+$/.test(String(target.id))) {
        await Agape.Database.deleteReflection(Number(target.id));
      } else if (target) {
        const rows = await Agape.Database.getReflections();
        const match = rows.find((r) => r.reading_date === target.date && r.testament === target.testament);
        if (match) await Agape.Database.deleteReflection(match.id);
      }
    });
  }

  function importSchedule(entries, mode) {
    update((s) => {
      if (mode === 'replace') s.schedule = {};
      for (const e of entries) if (!s.schedule[e.date]) s.schedule[e.date] = { ...e };
    }, async () => {
      await Agape.Database.saveSchedule(entries, mode);
      await reloadFromDb();
    });
  }

  function updateSettings(mutator) {
    update((s) => mutator(s.settings), async () => {
      const { theme, themeColor = 'sage', markMissed, reminder } = state.settings;
      await Promise.all([
        Agape.Database.saveSetting('theme', theme),
        Agape.Database.saveSetting('themeColor', themeColor),
        Agape.Database.saveSetting('markMissed', String(markMissed)),
        Agape.Database.saveSetting('reminder_enabled', String(reminder.enabled)),
        Agape.Database.saveSetting('reminder_time', reminder.time),
        Agape.Database.saveSetting('reminder_onlyIfPending', String(reminder.onlyIfPending)),
      ]);
    });
  }

  function createBackup() {
    const dates = Object.keys(state.schedule).sort();
    const idByDate = new Map();
    const readingSchedule = dates.map((date, idx) => {
      const row = state.schedule[date];
      const id = row.id || (idx + 1);
      idByDate.set(date, id);
      return {
        id,
        reading_date: date,
        old_testament: row.oldTestament || '',
        new_testament: row.newTestament || '',
      };
    });

    const readingProgress = [];
    for (const c of Object.values(state.completions)) {
      const scheduleId = idByDate.get(c.date) || null;
      for (const t of TESTAMENTS) {
        if (c[`${t}Completed`]) {
          readingProgress.push({
            schedule_id: scheduleId,
            reading_date: c.date,
            testament: t,
            is_completed: 1,
            completed_at: c[`${t}CompletedAt`] || '',
          });
        }
      }
    }

    const reflections = state.reflections.map((r) => ({
      id: r.id,
      schedule_id: r.scheduleId || idByDate.get(r.date) || null,
      reading_date: r.date,
      testament: r.testament,
      title: r.title || '',
      content: r.content,
      created_at: r.createdAt || '',
      updated_at: r.updatedAt || '',
    }));

    const { theme, themeColor = 'sage', markMissed, reminder } = state.settings;
    const settings = [
      { setting_key: 'theme', setting_value: theme },
      { setting_key: 'themeColor', setting_value: themeColor },
      { setting_key: 'markMissed', setting_value: String(markMissed) },
      { setting_key: 'reminder_enabled', setting_value: String(reminder.enabled) },
      { setting_key: 'reminder_time', setting_value: reminder.time },
      { setting_key: 'reminder_onlyIfPending', setting_value: String(reminder.onlyIfPending) },
    ];

    return JSON.stringify({
      application: 'Agape',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        readingSchedule,
        readingProgress,
        reflections,
        settings,
      },
    }, null, 2);
  }

  function parseBackup(json) {
    let parsed;
    try { parsed = JSON.parse(json); } catch { throw new Error('This file is not valid JSON.'); }
    const appName = parsed?.application || parsed?.app;
    if (appName !== 'Agape' || parsed?.version !== 1) {
      throw new Error('This is not an Agape (version 1) backup file.');
    }
    const data = isObject(parsed.data) && Array.isArray(parsed.data.readingSchedule)
      ? validateRelationalBackup(parsed.data)
      : validate(parsed.data);
    return { data, exportedAt: text(parsed.exportedAt) };
  }

  function restore(data) {
    update((s) => Object.assign(s, data), async () => {
      await Agape.storageAdapter.restoreAll(data);
      await reloadFromDb();
    });
  }

  function reset() {
    update((s) => Object.assign(s, defaults()), async () => {
      await Agape.storageAdapter.clearAll();
      await Agape.Database.saveSetting('migrated_from_localstorage', '1');
    });
  }

  Agape.store = {
    KEY, TESTAMENTS, LABELS, load, reloadFromDb, entry, isDone, reflectionFor,
    setCompleted, saveReflection, deleteReflection, importSchedule, updateSettings,
    createBackup, parseBackup, restore, reset,
    subscribe: (fn) => listeners.add(fn),
    get state() { return state; },
    get loadProblem() { return loadProblem; },
    flushWrites: () => writeQueue,
  };
})();
