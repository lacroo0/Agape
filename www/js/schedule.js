/** Monthly calendar and daily details. */
(() => {
  const { h, today, toKey, fromKey, formatDate, isDateKey } = Agape.utils;
  const store = Agape.store;
  const stats = Agape.stats;
  const ui = Agape.ui;

  let selected = today();
  let month = selected.slice(0, 7);

  function select(date) {
    if (!isDateKey(date)) return;
    selected = date;
    month = date.slice(0, 7);
  }

  const rerender = () => Agape.app.render();

  function shiftMonth(step) {
    const d = fromKey(`${month}-01`);
    d.setMonth(d.getMonth() + step);
    month = toKey(d).slice(0, 7);
    selected = month === today().slice(0, 7) ? today() : `${month}-01`;
    rerender();
  }

  function calendar() {
    const first = fromKey(`${month}-01`);
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const cells = Array.from({ length: first.getDay() }, () => h('span'));
    for (let day = 1; day <= days; day += 1) {
      const date = `${month}-${String(day).padStart(2, '0')}`;
      const status = stats.dayStatus(date);
      cells.push(h('button', {
        type: 'button',
        class: `day ${status}${date === today() ? ' today' : ''}${date === selected ? ' selected' : ''}`,
        'data-date': date,
        'aria-label': `${formatDate(date)}: ${status === 'none' ? 'no reading' : status}`,
        'aria-pressed': String(date === selected),
        onclick: () => { selected = date; rerender(); document.querySelector(`[data-date="${date}"]`)?.focus(); },
      }, String(day), h('i', { 'aria-hidden': 'true' }, { completed: '✓', partial: '◐', pending: '•', missed: '!' }[status] || '')));
    }
    const legend = ['completed', 'partial', 'pending', ...(store.state.settings.markMissed ? ['missed'] : [])];

    return h('section', { class: 'card calendar' },
      h('div', { class: 'cal-head' },
        h('button', { type: 'button', class: 'btn icon-btn', 'aria-label': 'Previous month', onclick: () => shiftMonth(-1) }, ui.icon('left')),
        h('h2', {}, first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })),
        h('button', { type: 'button', class: 'btn icon-btn', 'aria-label': 'Next month', onclick: () => shiftMonth(1) }, ui.icon('right'))),
      h('div', { class: 'cal-grid weekdays', 'aria-hidden': 'true' },
        ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('span', {}, d))),
      h('div', { class: 'cal-grid' }, cells),
      h('div', { class: 'legend' }, legend.map((s) => ui.badge(s))),
      h('button', { type: 'button', class: 'btn', onclick: () => { select(today()); rerender(); } }, 'Go to today'));
  }

  Agape.views = Agape.views || {};
  Agape.views.schedule = () => [
    h('header', { class: 'page-header' }, h('h1', {}, 'Schedule')),
    !Object.keys(store.state.schedule).length && ui.emptySchedule(),
    h('div', { class: 'schedule-layout' },
      calendar(),
      h('section', { class: 'day-details', 'aria-live': 'polite' },
        h('div', { class: 'section-title' }, h('h2', {}, formatDate(selected)), ui.badge(stats.dayStatus(selected))),
        store.TESTAMENTS.map((t) => ui.readingCard(selected, t, { showReflection: true })))),
  ];
  Agape.schedule = { select };
})();
