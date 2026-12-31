/** Journal: reflections grouped by date, with keyword search and date filter. */
(() => {
  const { h, formatDate, today, plural } = Agape.utils;
  const store = Agape.store;
  const ui = Agape.ui;

  let query = '';
  let dateFilter = '';

  function matches(r) {
    if (dateFilter && r.date !== dateFilter) return false;
    const haystack = `${r.title || ''} ${r.content} ${r.reference} ${formatDate(r.date)}`.toLowerCase();
    return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
  }

  function results() {
    const found = store.state.reflections.filter(matches)
      .sort((a, b) => b.date.localeCompare(a.date));
    if (!found.length) {
      return [h('p', { class: 'card muted' }, store.state.reflections.length
        ? 'No reflections match your search.'
        : 'No reflections yet. Choose a date above, or tap Reflect on any reading.')];
    }
    const dates = [...new Set(found.map((r) => r.date))];
    return [
      h('p', { class: 'muted' }, plural(found.length, 'reflection')),
      ...dates.map((date) => h('section', { class: 'entry-day' },
        h('h2', {}, formatDate(date)),
        found.filter((r) => r.date === date)
          .sort((a, b) => (a.testament === 'oldTestament' ? -1 : 1) - (b.testament === 'oldTestament' ? -1 : 1))
          .map((r) => h('article', { class: 'card entry' },
            h('p', { class: 'eyebrow' }, store.LABELS[r.testament]),
            h('h3', { class: 'reference' }, r.reference || 'No reference'),
            r.title && h('p', { class: 'entry-title' }, r.title),
            h('p', { class: 'entry-text' }, r.content),
            h('div', { class: 'row' },
              h('button', { type: 'button', class: 'btn', onclick: () => ui.openEditor(r.date, r.testament) }, ui.icon('pen'), 'Edit'),
              h('button', {
                type: 'button', class: 'btn danger-text',
                onclick: () => ui.confirmDialog('Delete reflection?', 'This cannot be undone.', 'Delete',
                  () => store.deleteReflection(r.id)),
              }, 'Delete')))))),
    ];
  }

  Agape.views = Agape.views || {};
  Agape.views.journal = () => {
    const list = h('div', { class: 'stack' }, results());
    const writeArea = h('div', { class: 'row' });
    let writeDate = dateFilter || today();
    const drawButtons = () => writeArea.replaceChildren(...store.TESTAMENTS
      .filter((t) => store.entry(writeDate)?.[t])
      .map((t) => h('button', { type: 'button', class: 'btn', onclick: () => ui.openEditor(writeDate, t) },
        ui.icon('pen'), store.entry(writeDate)[t])));
    drawButtons();
    if (!writeArea.children.length) writeArea.append(h('span', { class: 'muted' }, 'No reading assigned on this date.'));

    return [
      h('header', { class: 'page-header' }, h('h1', {}, 'Journal')),
      h('section', { class: 'card' },
        h('label', { class: 'field' }, 'Write about the reading on',
          h('input', {
            type: 'date', value: writeDate,
            onchange: (e) => {
              writeDate = e.target.value;
              drawButtons();
              if (!writeArea.children.length) writeArea.append(h('span', { class: 'muted' }, 'No reading assigned on this date.'));
            },
          })),
        writeArea),
      h('div', { class: 'filters' },
        h('label', { class: 'field' }, 'Search',
          h('input', {
            type: 'search', value: query, placeholder: 'Title, keyword, or reference',
            oninput: (e) => { query = e.target.value; list.replaceChildren(...results()); },
          })),
        h('label', { class: 'field' }, 'Filter by date',
          h('input', { type: 'date', value: dateFilter, onchange: (e) => { dateFilter = e.target.value; Agape.app.render(); } })),
        (query || dateFilter) && h('button', {
          type: 'button', class: 'btn', onclick: () => { query = ''; dateFilter = ''; Agape.app.render(); },
        }, 'Clear')),
      list,
    ];
  };
})();
