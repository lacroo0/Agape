/** Settings: appearance, reminders, schedule, data. */
(() => {
  const { h, formatDate, plural, today } = Agape.utils;
  const store = Agape.store;
  const ui = Agape.ui;
  const { notifier } = Agape.reminders;

  const save = (mutator) => ui.attempt(() => store.updateSettings(mutator));

  function download(name, content) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  const exportBackup = () => download(`agape-backup-${today()}.json`, store.createBackup());

  const summary = (data) => `${plural(Object.keys(data.schedule).length, 'scheduled day')}, ${
    plural(Object.values(data.completions).reduce((n, c) => n + c.oldTestamentCompleted + c.newTestamentCompleted, 0), 'completed reading')}, ${
    plural(data.reflections.length, 'reflection')}`;

  async function restoreFrom(file) {
    try {
      const { data, exportedAt } = store.parseBackup(await file.text());
      ui.modal({
        title: 'Restore this backup?',
        body: [
          h('p', {}, `Backup${exportedAt ? ` from ${new Date(exportedAt).toLocaleString()}` : ''}: ${summary(data)}.`),
          h('p', {}, `It will replace what is on this device: ${summary(store.state)}.`),
          h('button', { type: 'button', class: 'btn', onclick: exportBackup }, 'Download current data first'),
        ],
        actions: [
          { label: 'Cancel', onClick: (close) => close() },
          { label: 'Replace my data', kind: 'danger', onClick: (close) => { if (ui.attempt(() => store.restore(data))) { close(); ui.toast('Backup restored'); } } },
        ],
      });
    } catch (error) {
      ui.toast(error.message, true);
    }
  }

  function resetAll() {
    const input = h('input', { type: 'text', autocomplete: 'off', 'aria-label': 'Type RESET to confirm' });
    ui.modal({
      title: 'Reset all data?',
      body: [
        h('p', {}, `This permanently erases ${summary(store.state)} and your settings.`),
        h('button', { type: 'button', class: 'btn', onclick: exportBackup }, 'Download a backup first'),
        h('label', { class: 'field' }, 'Type RESET to confirm', input),
      ],
      actions: [
        { label: 'Cancel', onClick: (close) => close() },
        {
          label: 'Erase everything', kind: 'danger',
          onClick: (close) => {
            if (input.value.trim() !== 'RESET') { ui.toast('Type RESET to confirm.', true); return; }
            if (ui.attempt(() => store.reset())) { close(); ui.toast('All data erased'); }
          },
        },
      ],
    });
  }

  function filePicker(label, accept, onFile, kind = '') {
    const input = h('input', {
      type: 'file', accept, class: 'visually-hidden',
      onchange: (e) => { const [file] = e.target.files; e.target.value = ''; if (file) onFile(file); },
    });
    return h('label', { class: `btn ${kind}` }, label, input);
  }

  async function enableReminder(enabled, checkbox) {
    if (enabled) {
      if (!notifier.supported()) { checkbox.checked = false; ui.toast('This browser does not support notifications.', true); return; }
      if (await notifier.request() !== 'granted') {
        checkbox.checked = false;
        ui.toast('Notification permission was not granted. Allow it in your browser settings.', true);
        return;
      }
    }
    save((s) => { s.reminder.enabled = enabled; });
    Agape.reminders.check();
  }

  async function testNotification() {
    try {
      if (!notifier.supported()) throw new Error('This browser does not support notifications.');
      if (await notifier.request() !== 'granted') throw new Error('Notification permission was not granted.');
      await notifier.show('Agape', 'This is a test reminder.');
      ui.toast('Test sent. If nothing appeared, check your device notification settings.');
    } catch (error) {
      ui.toast(error.message, true);
    }
  }

  const check = (label, checked, onchange) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked, e.target) }), label);

  function scheduleTable() {
    const entries = Object.values(store.state.schedule).sort((a, b) => a.date.localeCompare(b.date));
    ui.modal({
      title: 'Saved schedule',
      body: h('div', { class: 'table-wrap' }, h('table', {},
        h('thead', {}, h('tr', {}, ['Date', 'Old Testament', 'New Testament / Psalms'].map((t) => h('th', {}, t)))),
        h('tbody', {}, entries.map((e) => h('tr', {},
          h('td', {}, formatDate(e.date, { month: 'short', day: 'numeric', year: 'numeric' })),
          h('td', {}, e.oldTestament || '—'), h('td', {}, e.newTestament || '—')))))),
      actions: [{ label: 'Close', kind: 'primary', onClick: (close) => close() }],
    });
  }

  function formatSyncStatus({ syncState, lastError, lastSyncedAt }) {
    if (syncState === 'syncing') return 'Syncing…';
    if (syncState === 'error') return `Sync error: ${lastError}`;
    if (lastSyncedAt) return `Synced (${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    return 'Connected';
  }

  function updateSyncStatus() {
    const el = document.getElementById('firebase-status-text');
    const sync = Agape.firebaseSync;
    if (!el || !sync) return;
    const status = sync.getStatus();
    el.className = status.syncState === 'error' ? 'notice small' : 'muted small';
    el.textContent = formatSyncStatus(status);
  }

  Agape.settings = { updateSyncStatus };

  function firebaseCard() {
    const sync = Agape.firebaseSync;
    if (!sync) return null;
    const { configured, available, user, syncState, lastError, lastSyncedAt } = sync.getStatus();
    if (!configured) {
      return h('section', { class: 'card' },
        h('h2', {}, 'Cloud sync (Firebase)'),
        h('p', { class: 'muted small' }, 'Paste your Firebase project keys into js/firebase/firebaseConfig.js to enable Google Sign-In and cross-device Firestore sync.'));
    }
    if (!available) {
      return h('section', { class: 'card' },
        h('h2', {}, 'Cloud sync (Firebase)'),
        h('p', { class: 'muted small' }, 'Firebase SDK is unavailable offline. Your changes are saved locally and will sync when online.'));
    }
    if (!user) {
      return h('section', { class: 'card' },
        h('h2', {}, 'Cloud sync (Firebase)'),
        h('p', { class: 'muted small' }, 'Sign in with Google to back up and sync your reading schedule, progress, and reflections across devices.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', onclick: () => sync.signInWithGoogle().catch((e) => ui.toast(e.message, true)) }, 'Sign in with Google')));
    }
    const status = sync.getStatus();
    return h('section', { class: 'card' },
      h('h2', {}, 'Cloud sync (Firebase)'),
      h('p', {}, `Signed in as ${user.name || user.email || 'Google user'}`),
      h('p', { id: 'firebase-status-text', class: syncState === 'error' ? 'notice small' : 'muted small' }, formatSyncStatus(status)),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => sync.syncNow() }, 'Sync now'),
        h('button', { type: 'button', class: 'btn', onclick: () => sync.signOut().catch((e) => ui.toast(e.message, true)) }, 'Sign out')));
  }

  const THEME_COLOR_OPTIONS = [
    ['sage', 'Sage', '#C8E6C9', '#29392F'],
    ['parchment', 'Parchment', '#EBD9B5', '#3D3224'],
    ['galilee', 'Galilee', '#C6E0F5', '#253542'],
    ['sharon', 'Rose of Sharon', '#F2CDD6', '#38262D'],
    ['hyssop', 'Hyssop', '#DCD0F0', '#2E273B'],
    ['bethlehem', 'Bethlehem', '#F2E2B3', '#332E20'],
    ['jordan', 'Jordan', '#BCE5DF', '#243634'],
    ['cinnamon', 'Cinnamon', '#F2D2C4', '#382823'],
    ['manna', 'Manna', '#F0D9B5', '#362A1E'],
    ['eden', 'Eden', '#CEE8BC', '#2A3725'],
  ];

  Agape.views = Agape.views || {};
  Agape.views.settings = () => {
    const { theme, themeColor = 'sage', markMissed, reminder } = store.state.settings;
    const count = Object.keys(store.state.schedule).length;
    const permission = notifier.permission();
    return [
      h('header', { class: 'page-header' }, h('h1', {}, 'Settings')),
      h('section', { class: 'card' },
        h('h2', {}, 'Appearance'),
        h('div', { class: 'segmented', role: 'group', 'aria-label': 'Theme mode' }, [['light', 'Light'], ['dark', 'Dark']].map(([value, label]) =>
          h('button', { type: 'button', class: `btn${theme === value ? ' primary' : ''}`, 'aria-pressed': String(theme === value),
            onclick: () => save((s) => { s.theme = value; }) }, label))),
        h('p', { class: 'small muted' }, 'Theme color'),
        (() => {
          const active = THEME_COLOR_OPTIONS.find(([v]) => v === themeColor) || THEME_COLOR_OPTIONS[0];
          const wrap = h('div', { class: 'color-dropdown' });
          const trigger = h('button', {
            type: 'button',
            class: 'btn dropdown-trigger',
            'aria-haspopup': 'listbox',
            'aria-expanded': 'false',
            'aria-label': `Theme color: ${active[1]}`,
            onclick: (e) => {
              e.stopPropagation();
              const open = wrap.classList.toggle('open');
              trigger.setAttribute('aria-expanded', String(open));
            },
          },
            h('span', { class: 'swatch-dot', style: `background:${theme === 'dark' ? active[3] : active[2]}` }),
            h('span', {}, active[1]),
            h('span', { class: 'dropdown-chevron', 'aria-hidden': 'true' }, '▾'));
          const menu = h('div', { class: 'dropdown-menu', role: 'listbox', 'aria-label': 'Theme color' },
            THEME_COLOR_OPTIONS.map(([value, label, lightDot, darkDot]) =>
              h('button', {
                type: 'button',
                class: 'dropdown-option',
                role: 'option',
                'aria-selected': String(themeColor === value),
                onclick: () => {
                  wrap.classList.remove('open');
                  trigger.setAttribute('aria-expanded', 'false');
                  save((s) => { s.themeColor = value; });
                },
              },
                h('span', { class: 'swatch-dot', style: `background:${theme === 'dark' ? darkDot : lightDot}` }),
                h('span', {}, label),
                themeColor === value && h('span', { class: 'dropdown-check', 'aria-hidden': 'true' }, '✓'))));
          wrap.append(trigger, menu);
          const closeOutside = (e) => {
            if (!wrap.isConnected) { document.removeEventListener('click', closeOutside); return; }
            if (!wrap.contains(e.target)) {
              wrap.classList.remove('open');
              trigger.setAttribute('aria-expanded', 'false');
            }
          };
          document.addEventListener('click', closeOutside);
          return wrap;
        })(),
        check('Show past unread days as "Missed"', markMissed, (v) => save((s) => { s.markMissed = v; }))),
      h('section', { class: 'card' },
        h('h2', {}, 'Reminders'),
        check('Daily reminder', reminder.enabled, enableReminder),
        h('label', { class: 'field' }, 'Reminder time',
          h('input', { type: 'time', value: reminder.time, onchange: (e) => {
            if (!e.target.value) return;
            if (save((s) => { s.reminder.time = e.target.value; })) { localStorage.removeItem('agape.reminderFired'); Agape.reminders.check(); ui.toast('Reminder time saved'); }
          } })),
        check('Skip the reminder when today is already done', reminder.onlyIfPending, (v) => save((s) => { s.reminder.onlyIfPending = v; })),
        h('button', { type: 'button', class: 'btn', onclick: testNotification }, 'Send test notification'),
        h('p', { class: 'muted small' }, `Permission: ${permission}.`),
        h('p', { class: 'notice small' }, 'Reminders are not guaranteed. This web version can only notify you while Agape is open (a background tab may be delayed or paused by your device). If you open it after the set time, you are reminded then. For a dependable alarm, also set one in your phone\'s clock or calendar.')),
      h('section', { class: 'card' },
        h('h2', {}, 'Reading schedule'),
        h('p', { class: 'muted' }, count ? `${plural(count, 'day')} saved.` : 'No schedule imported yet.'),
        h('div', { class: 'row' },
          filePicker('Import Excel (.xlsx)', '.xlsx', Agape.importer.fromFile, 'primary'),
          count > 0 && h('button', { type: 'button', class: 'btn', onclick: scheduleTable }, 'Review entries'))),
      firebaseCard(),
      h('section', { class: 'card' },
        h('h2', {}, 'Your data'),
        h('p', { class: 'muted small' }, 'Everything stays in this browser. Clearing browser data erases it, so export a backup now and then. Backups include your reflections in readable text.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn', onclick: exportBackup }, 'Export backup (JSON)'),
          filePicker('Restore backup', '.json,application/json', restoreFrom),
          h('button', { type: 'button', class: 'btn danger-text', onclick: resetAll }, 'Reset all data'))),
    ];
  };
})();
