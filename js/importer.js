/** Import preview dialog: adjust columns, review every row, then confirm. */
(() => {
  const { h, formatDate, plural, today } = Agape.utils;
  const store = Agape.store;
  const excel = Agape.excel;
  const ui = Agape.ui;

  const columnName = (i) => (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));

  function defaultYear(fileName, sheets) {
    const text = [fileName, ...sheets.map((s) => s.sheet),
      ...sheets.flatMap((s) => s.data.slice(0, 5).flat().filter((v) => typeof v === 'string'))].join(' ');
    const found = text.match(/\b20\d{2}\b/);
    if (found) return Number(found[0]);
    const now = new Date();
    return now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0); // late in the year: next year's plan
  }

  /** Column pickers for one sheet. Calls `changed` after every edit. */
  function mappingControls(sheet, map, changed) {
    const width = Math.max(1, ...sheet.data.map((r) => r.length));
    const sample = (c) => {
      const cell = sheet.data[map.headerRow]?.[c] ?? sheet.data.slice(map.headerRow + 1).find((r) => r[c])?.[c];
      return `${columnName(c)}: ${excel.cellText(cell).slice(0, 24) || '(empty)'}`;
    };
    const select = (block, key, label) => h('label', { class: 'field' }, label,
      h('select', { onchange: (e) => { block[key] = Number(e.target.value); changed(); } },
        [-1, ...Array.from({ length: width }, (_, c) => c)].map((c) =>
          h('option', { value: c, selected: c === block[key] }, c < 0 ? 'None' : sample(c)))));
    return h('fieldset', {},
      h('legend', {}, h('label', {},
        h('input', { type: 'checkbox', checked: map.include, onchange: (e) => { map.include = e.target.checked; changed(); } }),
        ` Sheet "${sheet.sheet}"`)),
      h('label', { class: 'field' }, 'Heading row (0 if none)',
        h('input', {
          type: 'number', min: 0, max: sheet.data.length, value: map.headerRow + 1,
          onchange: (e) => { map.headerRow = Math.max(0, Math.floor(Number(e.target.value) || 0)) - 1; changed(); },
        })),
      map.blocks.map((block) => h('div', { class: 'mapping' },
        select(block, 'date', 'Date'), select(block, 'ot', 'Old Testament'),
        select(block, 'nt', 'New Testament / Psalms'), select(block, 'nt2', 'Extra NT / Psalms (optional)'))));
  }

  function open(sheets, fileName) {
    const mappings = sheets.map((s) => {
      const found = excel.detectMapping(s.data);
      // Unrecognised sheets (notes, covers) start unticked when others are clear.
      return { ...found, include: s.data.length > 0 };
    });
    if (mappings.some((m) => m.confident)) mappings.forEach((m) => { if (m.headerRow < 0) m.include = false; });

    const options = { year: defaultYear(fileName, sheets), forceYear: false, dayFirst: false };
    let result;
    let mode = 'replace';
    const hasSchedule = Object.keys(store.state.schedule).length > 0;
    const preview = h('div');

    function refresh() {
      result = excel.buildEntries(sheets, mappings, options);
      const { entries, problems, blank } = result;
      const oneSided = entries.filter((e) => !e.oldTestament || !e.newTestament).length;
      let gaps = 0;
      for (let i = 1; i < entries.length; i += 1) {
        gaps += Math.round((Date.parse(entries[i].date) - Date.parse(entries[i - 1].date)) / 86400000) - 1;
      }
      preview.replaceChildren(...[
        mappings.some((m) => m.include && !m.confident) && h('p', { class: 'notice' },
          'Column headings were not fully recognised. Check the column choices above against the rows below.'),
        h('p', {}, h('strong', {}, plural(entries.length, 'day')),
          entries.length ? ` from ${formatDate(entries[0].date)} to ${formatDate(entries.at(-1).date)}` : ' found'),
        h('ul', { class: 'small' },
          gaps > 0 && h('li', {}, `${plural(gaps, 'date')} in that range ${gaps === 1 ? 'has' : 'have'} no reading.`),
          oneSided > 0 && h('li', {}, `${plural(oneSided, 'day')} ${oneSided === 1 ? 'has' : 'have'} only one reading (left empty).`),
          blank > 0 && h('li', {}, `${plural(blank, 'row')} with no readings skipped.`)),
        problems.length > 0 && h('details', { class: 'notice', open: true },
          h('summary', {}, `${plural(problems.length, 'row')} will not be imported`),
          h('ul', { class: 'small' }, problems.map((p) => h('li', {}, p)))),
        entries.length > 0 && h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, ['Date', 'Old Testament', 'New Testament / Psalms'].map((t) => h('th', {}, t)))),
          h('tbody', {}, entries.map((e) => h('tr', {},
            h('td', {}, formatDate(e.date, { month: 'short', day: 'numeric', year: 'numeric' })),
            h('td', {}, e.oldTestament || '—'), h('td', {}, e.newTestament || '—')))))),
      ].filter(Boolean));
    }

    const modeChoice = (value, label) => h('label', { class: 'check' },
      h('input', { type: 'radio', name: 'mode', checked: mode === value, onchange: () => { mode = value; } }), label);

    const body = [
      h('p', { class: 'muted' }, `${fileName}. Nothing is saved until you press Save schedule.`),
      h('details', { open: mappings.some((m) => m.include && !m.confident) },
        h('summary', {}, 'Columns and date options'),
        h('label', { class: 'field' }, 'Year for dates without one',
          h('input', { type: 'number', min: 2000, max: 2100, value: options.year,
            onchange: (e) => { const y = Number(e.target.value); if (y >= 2000 && y <= 2100) { options.year = y; refresh(); } } })),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { options.forceYear = e.target.checked; refresh(); } }),
          'Use this year for every date, even if the file says otherwise'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { options.dayFirst = e.target.checked; refresh(); } }),
          'Read 03/04 as 3 April (day first)'),
        sheets.map((s, i) => mappingControls(s, mappings[i], refresh))),
      preview,
      hasSchedule && h('fieldset', {}, h('legend', {}, 'You already have a schedule'),
        modeChoice('replace', 'Replace it with this one'),
        modeChoice('merge', 'Keep it and only add new dates')),
    ];
    refresh();

    function commit(close) {
      if (ui.attempt(() => store.importSchedule(result.entries, mode))) {
        close();
        ui.toast('Schedule saved');
        location.hash = store.entry(today()) ? '#home' : `#schedule/${result.entries[0].date}`;
      }
    }

    ui.modal({
      title: 'Review schedule',
      body,
      actions: [
        { label: 'Cancel', onClick: (close) => close() },
        {
          label: 'Save schedule', kind: 'primary',
          onClick: (close) => {
            if (!result.entries.length) { ui.toast('There are no valid days to save. Check the column choices.', true); return; }
            if (!hasSchedule || mode === 'merge') { commit(close); return; }
            const incoming = new Map(result.entries.map((e) => [e.date, e]));
            const affected = Object.values(store.state.completions).filter((c) => store.TESTAMENTS.some((t) =>
              c[`${t}Completed`] && incoming.get(c.date)?.[t] !== store.entry(c.date)?.[t])).length;
            ui.confirmDialog('Replace existing schedule?',
              `Your current schedule will be replaced. Completion marks and reflections are kept by date.${
                affected ? ` ${plural(affected, 'completed day')} will have a different or missing reading.` : ''}`,
              'Replace', () => commit(close));
          },
        },
      ],
    });
  }

  async function fromFile(file) {
    try {
      open(await excel.readWorkbook(file), file.name);
    } catch (error) {
      ui.toast(error.message, true);
    }
  }

  Agape.importer = { fromFile };
})();
