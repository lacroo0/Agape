/** Data layer: LocalStorage persistence with optional Firebase Cloud Firestore sync. */
(() => {
  const { isDateKey, uid } = Agape.utils;
  const KEY = 'agape.data.v1';
  const THEME_COLORS = ['sage', 'parchment', 'galilee', 'sharon', 'hyssop', 'bethlehem', 'jordan', 'cinnamon', 'manna', 'eden'];
  const TESTAMENTS = ['oldTestament', 'newTestament'];
  const LABELS = { oldTestament: 'Old Testament', newTestament: 'New Testament / Psalms' };

  const backend = {
    read: () => localStorage.getItem(KEY),
    write: (text) => localStorage.setItem(KEY, text),
    keepCopy: (text) => localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, text),
  };

  const defaults = () => ({
    schedule: {},     // date -> { date, oldTestament, newTestament }
    completions: {},  // date -> { date, oldTestamentCompleted, oldTestamentCompletedAt, ... }
    reflections: [],  // { id, date, testament, reference, title, content, createdAt, updatedAt }
    settings: { theme: 'light', themeColor: 'sage', markMissed: false, reminder: { enabled: false, time: '06:00', onlyIfPending: true } },
  });

  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const text = (v) => (typeof v === 'string' ? v : '');

  /** Validates untrusted data (saved, imported, or synced). Throws with a readable message. */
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
      themeColor: THEME_COLORS.includes(settings.themeColor)
        ? settings.themeColor
        : (settings.theme === 'parchment' ? 'parchment' : 'sage'),
      markMissed: settings.markMissed === true,
      reminder: {
        enabled: reminder.enabled === true,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time) ? reminder.time : '06:00',
        onlyIfPending: reminder.onlyIfPending !== false,
      },
    };
    return clean;
  }

  let state = defaults();
  let loadProblem = '';
  let locked = false;
  const listeners = new Set();

  function load() {
    let saved = null;
    loadProblem = '';
    locked = false;
    try {
      saved = backend.read();
      state = saved ? validate(JSON.parse(saved)) : defaults();
    } catch (error) {
      console.error(error);
      state = defaults();
      try {
        if (!saved) throw error;
        backend.keepCopy(saved);
        loadProblem = 'Saved data could not be read. A copy was kept in browser storage; restore a JSON backup from Settings.';
      } catch {
        locked = true;
        loadProblem = 'Browser storage is unavailable, so changes cannot be saved. Check private mode or storage settings.';
      }
    }
  }

  /** Applies a change, persists locally, and schedules a Firebase sync if signed in. */
  function update(mutator) {
    if (locked) throw new Error(loadProblem);
    const next = JSON.parse(JSON.stringify(state));
    mutator(next);
    try {
      backend.write(JSON.stringify(next));
    } catch {
      throw new Error('Could not save. Browser storage may be full or blocked.');
    }
    state = next;
    listeners.forEach((fn) => fn());
    Agape.firebaseSync?.schedulePush?.(next);
  }

  /** Applies remote Firestore state locally without triggering a push back. */
  function applyRemote(raw) {
    const clean = validate(raw);
    try {
      backend.write(JSON.stringify(clean));
    } catch {}
    state = clean;
    locked = false;
    loadProblem = '';
    listeners.forEach((fn) => fn());
  }

  const entry = (date) => state.schedule[date] || null;
  const isDone = (date, t) => state.completions[date]?.[`${t}Completed`] === true;
  const reflectionFor = (date, t) => state.reflections.find((r) => r.date === date && r.testament === t) || null;

  function setCompleted(date, testament, done) {
    update((s) => {
      const record = s.completions[date] || (s.completions[date] = {
        date, oldTestamentCompleted: false, oldTestamentCompletedAt: '',
        newTestamentCompleted: false, newTestamentCompletedAt: '',
      });
      record[`${testament}Completed`] = done;
      record[`${testament}CompletedAt`] = done ? new Date().toISOString() : '';
    });
  }

  function saveReflection(date, testament, content, title = '') {
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!content.trim()) return;
    const existing = reflectionFor(date, testament);
    if (existing?.content === content && (existing?.title || '') === cleanTitle) return;
    update((s) => {
      const now = new Date().toISOString();
      const found = s.reflections.find((r) => r.date === date && r.testament === testament);
      if (found) Object.assign(found, { title: cleanTitle, content, updatedAt: now });
      else s.reflections.push({
        id: uid(), date, testament, reference: entry(date)?.[testament] || '',
        title: cleanTitle, content, createdAt: now, updatedAt: now,
      });
    });
  }

  const deleteReflection = (id) => update((s) => { s.reflections = s.reflections.filter((r) => r.id !== id); });

  function importSchedule(entries, mode) {
    update((s) => {
      if (mode === 'replace') s.schedule = {};
      for (const e of entries) if (!s.schedule[e.date]) s.schedule[e.date] = { ...e };
    });
  }

  const updateSettings = (mutator) => update((s) => mutator(s.settings));

  const createBackup = () => JSON.stringify(
    { app: 'Agape', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2);

  function parseBackup(json) {
    let parsed;
    try { parsed = JSON.parse(json); } catch { throw new Error('This file is not valid JSON.'); }
    if (parsed?.app !== 'Agape' || parsed.version !== 1) throw new Error('This is not an Agape (version 1) backup file.');
    return { data: validate(parsed.data), exportedAt: text(parsed.exportedAt) };
  }

  const restore = (data) => update((s) => Object.assign(s, data));
  const reset = () => update((s) => Object.assign(s, defaults()));

  Agape.store = {
    KEY, TESTAMENTS, LABELS, load, applyRemote, entry, isDone, reflectionFor, setCompleted, saveReflection,
    deleteReflection, importSchedule, updateSettings, createBackup, parseBackup, restore, reset,
    subscribe: (fn) => listeners.add(fn),
    get state() { return state; },
    get loadProblem() { return loadProblem; },
  };
})();
