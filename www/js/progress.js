/** Statistics, all derived from saved data. */
(() => {
  const { h, plural } = Agape.utils;
  const store = Agape.store;
  const stats = Agape.stats;
  const ui = Agape.ui;

  function chart(title, data) {
    const max = Math.max(1, ...data.map((d) => d.value));
    return h('section', { class: 'card' },
      h('h2', {}, title),
      h('ul', { class: 'bars' }, data.map((d) => h('li', { 'aria-label': `${d.label}: ${d.value}` },
        h('span', { class: 'bar-value' }, String(d.value)),
        h('span', { class: 'bar-track' }, h('span', { class: 'bar', style: `height:${(d.value / max) * 100}%` })),
        h('span', { class: 'bar-label' }, d.label)))),
      h('p', { class: 'muted small' }, 'Readings counted on the day you marked them completed.'));
  }

  Agape.views = Agape.views || {};
  Agape.views.progress = () => {
    const all = stats.totals();
    const streak = stats.streaks();
    return [
      h('header', { class: 'page-header' }, h('h1', {}, 'Progress')),
      !all.total && ui.emptySchedule(),
      h('div', { class: 'grid stats' },
        ui.stat(String(all.done), 'Completed'),
        ui.stat(String(all.pending), 'Pending'),
        ui.stat(plural(streak.current, 'day'), 'Current streak'),
        ui.stat(plural(streak.longest, 'day'), 'Longest streak')),
      h('section', { class: 'card' },
        h('h2', {}, 'Completion'),
        [['Overall', all], ...store.TESTAMENTS.map((t) => [store.LABELS[t], stats.totals(t)])]
          .map(([label, s]) => ui.progressBar(label, s.percent, `${s.percent}% · ${s.done} of ${s.total}`)),
        h('p', { class: 'muted small' }, 'Pending includes future dates. A streak counts scheduled days with every reading done.')),
      h('div', { class: 'grid two' },
        chart('Last 7 days', stats.weeklyActivity()),
        chart('Last 6 months', stats.monthlyActivity())),
    ];
  };
})();
