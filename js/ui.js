/** Shared interface pieces: icons, dialogs, toasts, reading cards, editor. */
(() => {
  const { h, formatDate } = Agape.utils;
  const store = Agape.store;

  const PATHS = {
    home: 'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
    schedule: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
    progress: 'M5 20V11M12 20V4M19 20v-6M3 20h18',
    journal: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3',
    settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M10 14v6',
    check: 'M5 12l5 5 9-10',
    pen: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    leaf: 'M5 19C5 9 11 5 20 4c0 10-5 16-13 15M5 20c3-6 6-8 10-10',
  };

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', PATHS[name]);
    svg.append(path);
    return svg;
  }

  function toast(message, isError = false) {
    const region = document.getElementById('toasts');
    const node = h('div', { class: `toast${isError ? ' error' : ''}` }, message);
    region.append(node);
    // Re-open the popover so it sits above any open dialog (top layer order).
    if (region.showPopover) {
      if (region.matches(':popover-open')) region.hidePopover();
      region.showPopover();
    }
    setTimeout(() => node.remove(), isError ? 7000 : 2800);
  }

  /** Runs an action and reports any error to the user. Returns true on success. */
  function attempt(action) {
    try { action(); return true; } catch (error) { console.error(error); toast(error.message, true); return false; }
  }

  /** Native <dialog>: focus trapping and Escape come free. */
  function modal({ title, body, actions = [], onClose }) {
    const dialog = h('dialog', { class: 'modal', 'aria-label': title });
    const close = () => dialog.close();
    dialog.append(
      h('h2', {}, title),
      h('div', { class: 'modal-body' }, body),
      h('div', { class: 'modal-actions' }, actions.map((a) =>
        h('button', { type: 'button', class: `btn ${a.kind || ''}`, onclick: () => a.onClick(close) }, a.label))),
    );
    dialog.addEventListener('close', () => { dialog.remove(); onClose?.(); });
    document.body.append(dialog);
    dialog.showModal();
    return { dialog, close };
  }

  function confirmDialog(title, message, confirmLabel, onConfirm, kind = 'danger') {
    modal({
      title,
      body: h('p', {}, message),
      actions: [
        { label: 'Cancel', onClick: (close) => close() },
        { label: confirmLabel, kind, onClick: (close) => { if (attempt(onConfirm)) close(); } },
      ],
    });
  }

  /** Autosaving editor for one reflection (one per date and testament). */
  function openEditor(date, testament) {
    const existing = store.reflectionFor(date, testament);
    const reference = existing?.reference || store.entry(date)?.[testament] || 'No reading assigned';
    const status = h('p', { class: 'muted save-status', role: 'status' }, existing ? 'Saved' : 'Saves automatically as you write');
    const titleInput = h('input', {
      type: 'text', placeholder: 'Title (optional)',
      'aria-label': `Title for reflection on ${reference}`, value: existing?.title || '',
    });
    const area = h('textarea', {
      class: 'journal-paper', rows: 10, placeholder: 'What stood out to you today?',
      'aria-label': `Reflection on ${reference}`, value: existing?.content || '',
    });
    let timer = 0;
    let discarded = false;
    const save = () => {
      clearTimeout(timer);
      if (discarded) return;
      const ok = attempt(() => store.saveReflection(date, testament, area.value, titleInput.value));
      if (!ok) status.textContent = 'Not saved. Copy your text before closing.';
      else if (area.value.trim()) status.textContent = 'Saved';
      else status.textContent = store.reflectionFor(date, testament)
        ? 'Empty text is not saved. Use Delete to remove this reflection.' : 'Nothing to save yet';
    };
    const onInput = () => {
      status.textContent = 'Saving…';
      clearTimeout(timer);
      timer = setTimeout(save, 500);
    };
    titleInput.addEventListener('input', onInput);
    area.addEventListener('input', onInput);
    window.addEventListener('pagehide', save);

    const { close } = modal({
      title: reference,
      body: [h('p', { class: 'muted' }, `${store.LABELS[testament]} · ${formatDate(date)}`), titleInput, area, status],
      actions: [
        {
          label: 'Delete', kind: 'danger-text',
          onClick: () => {
            save();
            const current = store.reflectionFor(date, testament);
            if (!current) { discarded = true; close(); return; }
            confirmDialog('Delete reflection?', 'This cannot be undone.', 'Delete', () => {
              discarded = true;
              store.deleteReflection(current.id);
              close();
              toast('Reflection deleted');
            });
          },
        },
        { label: 'Done', kind: 'primary', onClick: () => close() },
      ],
      onClose: () => { save(); window.removeEventListener('pagehide', save); },
    });
    area.focus();
  }

  const STATUS_LABELS = {
    none: 'No reading', pending: 'Pending', partial: 'Partially completed', completed: 'Completed', missed: 'Missed',
  };
  const badge = (status) => h('span', { class: `badge ${status}` }, STATUS_LABELS[status]);

  function celebrate(originEl) {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = originEl?.getBoundingClientRect?.();
    const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    const layer = h('div', { class: 'sparkle-layer', 'aria-hidden': 'true' });
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
      const dist = 28 + Math.random() * 44;
      const dot = h('span', {
        class: 'sparkle',
        style: `left:${cx}px;top:${cy}px;--tx:${Math.round(Math.cos(angle) * dist)}px;--ty:${Math.round(Math.sin(angle) * dist - 14)}px;background:${i % 2 ? 'var(--primary)' : 'var(--partial)'}`,
      });
      layer.append(dot);
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 750);
  }

  /** One assignment with its own completion toggle and reflection button. */
  function readingCard(date, testament, { showReflection = false } = {}) {
    const reference = store.entry(date)?.[testament] || '';
    const done = !!reference && store.isDone(date, testament);
    const reflection = store.reflectionFor(date, testament);
    return h('article', { class: `card reading${done ? ' done' : ''}`, 'data-testament': testament },
      h('p', { class: 'eyebrow' }, store.LABELS[testament]),
      h('h3', { class: 'reference' }, reference || 'No reading assigned'),
      reference && h('p', { class: 'muted status' }, done ? 'Completed' : 'Pending'),
      showReflection && reflection && reflection.title && h('p', { class: 'entry-title' }, reflection.title),
      showReflection && reflection && h('p', { class: 'excerpt' }, reflection.content),
      h('div', { class: 'row' },
        reference && h('button', {
          type: 'button', class: `btn ${done ? '' : 'primary'}`, 'data-action': 'toggle',
          onclick: (e) => {
            const nextDone = !done;
            if (attempt(() => store.setCompleted(date, testament, nextDone)) && nextDone) {
              celebrate(e.currentTarget);
              const assigned = store.TESTAMENTS.filter((t) => store.entry(date)?.[t]);
              const allDone = assigned.length > 0 && assigned.every((t) => store.isDone(date, t));
              toast(allDone ? 'All readings for today complete!' : 'Reading completed!');
            }
          },
        }, done ? 'Undo' : [icon('check'), 'Mark as completed']),
        (reference || reflection) && h('button', {
          type: 'button', class: 'btn', 'data-action': 'reflect', onclick: () => openEditor(date, testament),
        }, icon('pen'), reflection ? 'Edit reflection' : 'Reflect')),
    );
  }

  const progressBar = (label, percent, detail) => h('div', { class: 'meter' },
    h('div', { class: 'meter-label' }, h('span', {}, label), h('span', {}, detail || `${percent}%`)),
    h('div', { class: 'track', role: 'progressbar', 'aria-label': label, 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('div', { class: 'fill', style: `width:${percent}%` })));

  const stat = (value, label) => h('div', { class: 'card stat' }, h('strong', {}, value), h('span', {}, label));

  const emptySchedule = () => h('section', { class: 'card empty' },
    icon('leaf'),
    h('h2', {}, 'Add your church reading schedule'),
    h('p', {}, 'Import the Excel workbook and your daily readings will appear here.'),
    h('a', { class: 'btn primary', href: '#settings' }, 'Go to import'));

  Agape.ui = { icon, toast, attempt, modal, confirmDialog, openEditor, celebrate, readingCard, progressBar, stat, badge, emptySchedule };
})();
