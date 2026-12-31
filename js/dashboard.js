/** Home dashboard. */
(() => {
  const { h, today, formatDate, plural } = Agape.utils;
  const store = Agape.store;
  const stats = Agape.stats;
  const ui = Agape.ui;

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    return hour < 18 ? 'Good afternoon' : 'Good evening';
  };

  const VERSES = [
    ['"Your word is a lamp to my feet and a light to my path."', 'Psalm 119:105'],
    ['"The steadfast love of the Lord never ceases; his mercies never come to an end; they are new every morning."', 'Lamentations 3:22–23'],
    ['"Trust in the Lord with all your heart, and do not lean on your own understanding."', 'Proverbs 3:5'],
    ['"Be strong and courageous. Do not be frightened, and do not be dismayed, for the Lord your God is with you wherever you go."', 'Joshua 1:9'],
    ['"Come to me, all who labor and are heavy laden, and I will give you rest."', 'Matthew 11:28'],
    ['"They who wait for the Lord shall renew their strength; they shall mount up with wings like eagles."', 'Isaiah 40:31'],
    ['"Let all that you do be done in love."', '1 Corinthians 16:14'],
    ['"I can do all things through him who strengthens me."', 'Philippians 4:13'],
  ];
  let verseIndex = Math.floor(Math.random() * VERSES.length);

  function verseCard() {
    const quote = h('p', { class: 'verse-quote' }, VERSES[verseIndex][0]);
    const ref = h('p', { class: 'small muted' }, VERSES[verseIndex][1]);
    return h('section', { class: 'card' },
      h('div', { class: 'section-title' },
        h('h2', {}, 'Daily encouragement'),
        h('button', {
          type: 'button', class: 'btn',
          onclick: (e) => {
            verseIndex = (verseIndex + 1 + Math.floor(Math.random() * (VERSES.length - 1))) % VERSES.length;
            quote.textContent = VERSES[verseIndex][0];
            ref.textContent = VERSES[verseIndex][1];
            ui.celebrate(e.currentTarget);
          },
        }, 'New verse')),
      quote,
      ref);
  }

  /** Next scheduled day after today, for the gap before a schedule begins. */
  const nextDate = (from) => Object.keys(store.state.schedule).sort().find((d) => d > from);

  function recentActivity() {
    const items = [
      ...stats.completionLog().map((e) => ({
        at: e.at, date: e.date, text: `Completed ${store.entry(e.date)[e.testament]}`,
      })),
      ...store.state.reflections.map((r) => ({
        at: r.updatedAt, date: r.date,
        text: r.title ? `${r.title} (${r.reference || store.LABELS[r.testament]})` : `Reflection on ${r.reference || store.LABELS[r.testament]}`,
      })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);

    return h('section', { class: 'card' },
      h('h2', {}, 'Recent activity'),
      items.length
        ? h('ul', { class: 'list' }, items.map((item) => h('li', {},
          h('span', {}, item.text),
          h('a', { href: `#schedule/${item.date}` }, formatDate(item.date, { month: 'short', day: 'numeric' })))))
        : h('p', { class: 'muted' }, 'Completed readings and reflections will show up here.'));
  }

  Agape.views = Agape.views || {};
  Agape.views.home = () => {
    const date = today();
    const header = h('header', { class: 'page-header' },
      h('p', { class: 'muted' }, formatDate(date)),
      h('h1', {}, greeting()),
      h('p', { class: 'muted' }, 'Grow in faith, one day at a time.'));

    if (!Object.keys(store.state.schedule).length) return [header, verseCard(), ui.emptySchedule(), recentActivity()];

    const parts = stats.assigned(date);
    const done = parts.filter((t) => store.isDone(date, t)).length;
    const percent = parts.length ? Math.round((done / parts.length) * 100) : 0;
    const overall = stats.totals();
    const next = nextDate(date);

    const todaySection = parts.length
      ? [
        h('div', { class: 'section-title' }, h('h2', {}, "Today's readings"), ui.badge(stats.dayStatus(date))),
        h('div', { class: 'grid two' }, store.TESTAMENTS.map((t) => ui.readingCard(date, t))),
      ]
      : h('section', { class: 'card' },
        h('h2', {}, 'No reading assigned today'),
        next
          ? h('p', {}, 'Next reading: ', h('a', { href: `#schedule/${next}` }, formatDate(next)))
          : h('p', { class: 'muted' }, 'Your imported schedule has no later dates.'));

    return [
      header,
      verseCard(),
      todaySection,
      h('div', { class: 'grid stats' },
        ui.stat(parts.length ? `${percent}%` : '–', "Today's completion"),
        ui.stat(plural(stats.streaks().current, 'day'), 'Current streak'),
        ui.stat(String(overall.done), 'Readings completed'),
        ui.stat(`${overall.percent}%`, 'Overall progress')),
      h('section', { class: 'card' }, ui.progressBar('Overall reading progress', overall.percent, `${overall.done} of ${overall.total}`)),
      recentActivity(),
    ];
  };
})();
