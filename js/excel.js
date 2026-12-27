/** Schedule import: reads the workbook, finds the columns, validates rows.
 *  Pure functions except `readWorkbook`. It never fills in missing readings. */
(() => {
  const { toKey, isDateKey } = Agape.utils;
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
    'september', 'october', 'november', 'december'];
  const FILIPINO = ['enero', 'pebrero', 'marso', 'abril', 'mayo', 'hunyo', 'hulyo', 'agosto',
    'setyembre', 'oktubre', 'nobyembre', 'disyembre'];

  const HEADERS = {
    date: /\b(date|day|petsa|araw)\b/i,
    ot: /(old\s*test|^\s*o\.?\s?t\.?(\s|$|reading)|lumang\s*tipan)/i,
    nt: /(new\s*test|^\s*n\.?\s?t\.?(\s|$|\/|&|reading)|psalm|salmo|awit|bagong\s*tipan)/i,
  };

  const cellText = (v) => {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v).trim();
  };

  function monthNumber(word) {
    const w = word.toLowerCase().replace(/\.$/, '');
    if (w.length < 3) return 0;
    for (const list of [MONTHS, FILIPINO]) {
      const i = list.findIndex((m) => m.startsWith(w) || (w === 'sept' && m === 'september'));
      if (i >= 0) return i + 1;
    }
    return 0;
  }

  /** A "JANUARY" or "February 2027" heading row or sheet name. */
  function monthHeading(value) {
    const m = cellText(value).match(/^([a-z]+)\.?,?\s*(\d{4})?$/i);
    const month = m ? monthNumber(m[1]) : 0;
    return month ? { month, year: m[2] ? Number(m[2]) : 0 } : null;
  }

  /** Returns { month, day, year|0 } or null. `ctx.month` resolves bare day numbers. */
  function parseDateParts(value, ctx) {
    if (value instanceof Date) {
      return { year: value.getUTCFullYear(), month: value.getUTCMonth() + 1, day: value.getUTCDate() };
    }
    if (typeof value === 'number') {
      if (Number.isInteger(value) && value >= 1 && value <= 31 && ctx.month) {
        return { year: ctx.year || 0, month: ctx.month, day: value };
      }
      if (value > 30000 && value < 80000) { // Excel serial date
        return parseDateParts(new Date(Math.round((value - 25569) * 86400000)), ctx);
      }
      return null;
    }
    const s = cellText(value)
      .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '')
      .replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
    let m;
    if (/^\d{1,2}$/.test(s)) return parseDateParts(Number(s), ctx);
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return { year: +m[1], month: +m[2], day: +m[3] };
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/))) {
      const [month, day] = ctx.dayFirst ? [+m[2], +m[1]] : [+m[1], +m[2]];
      const year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : 0;
      return { year, month, day };
    }
    if ((m = s.match(/^([a-z]+)\.?[\s-]*(\d{1,2})(?:[,\s-]+(\d{4}))?$/i)) && monthNumber(m[1])) {
      return { month: monthNumber(m[1]), day: +m[2], year: +(m[3] || 0) };
    }
    if ((m = s.match(/^(\d{1,2})[\s-]+([a-z]+)\.?(?:[,\s-]+(\d{2}|\d{4}))?$/i)) && monthNumber(m[2])) {
      const year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : 0;
      return { month: monthNumber(m[2]), day: +m[1], year };
    }
    return null;
  }

  /** Finds the header row and column groups. Supports side-by-side month blocks. */
  function detectMapping(rows) {
    for (let r = 0; r < Math.min(rows.length, 40); r += 1) {
      const blocks = [];
      let block = null;
      rows[r].forEach((value, c) => {
        const label = cellText(value);
        if (!label) return;
        if (HEADERS.ot.test(label)) {
          if (!block || block.ot >= 0) block = null;
          if (block) block.ot = c;
          else blocks.push((block = { date: -1, ot: c, nt: -1, nt2: -1 }));
        } else if (HEADERS.nt.test(label) && block) {
          if (block.nt < 0) block.nt = c; else if (block.nt2 < 0) block.nt2 = c;
        } else if (HEADERS.date.test(label)) {
          // Prefer "Date" over a weekday column labelled "Day".
          if (block && block.ot < 0) { if (/date|petsa/i.test(label)) block.date = c; }
          else blocks.push((block = { date: c, ot: -1, nt: -1, nt2: -1 }));
        }
      });
      const usable = blocks.filter((b) => b.ot >= 0 && b.nt >= 0);
      if (usable.length) {
        for (const b of usable) if (b.date < 0) b.date = guessDateColumn(rows, r, b.ot);
        return { headerRow: r, blocks: usable, confident: usable.every((b) => b.date >= 0) };
      }
    }
    // No recognisable headings: guess from the content and ask the user to check.
    const date = guessDateColumn(rows, -1, Infinity);
    return { headerRow: -1, confident: false, blocks: [{ date, ot: date + 1, nt: date + 2, nt2: -1 }] };
  }

  /** The column left of `before` that holds the most date-like values. */
  function guessDateColumn(rows, headerRow, before) {
    const width = Math.max(0, ...rows.map((row) => row.length));
    let best = -1;
    let score = 0;
    for (let c = 0; c < Math.min(width, before); c += 1) {
      const n = rows.slice(headerRow + 1, headerRow + 60)
        .filter((row) => parseDateParts(row[c], { month: 1 })).length;
      if (n > score || (n === score && n && Number.isFinite(before))) { best = c; score = n; }
    }
    return best;
  }

  /** sheets: [{ sheet, data }]; mappings: one per sheet. */
  function buildEntries(sheets, mappings, { year, forceYear, dayFirst }) {
    const byDate = new Map();
    const problems = [];
    let blank = 0;
    sheets.forEach(({ sheet, data }, i) => {
      const map = mappings[i];
      if (!map.include) return;
      for (const block of map.blocks) {
        const named = monthHeading(sheet);
        const ctx = { month: named?.month || 0, year: named?.year || 0, dayFirst };
        let rolled = 0;
        let lastMonth = 0;
        // Month headings can sit above the header row, so read those first.
        for (let r = 0; r <= map.headerRow; r += 1) {
          const head = monthHeading(data[r]?.[block.date]) || monthHeading(data[r]?.[0]);
          if (head) Object.assign(ctx, { month: head.month, year: head.year || ctx.year });
        }
        for (let r = map.headerRow + 1; r < data.length; r += 1) {
          const row = data[r] || [];
          const rawDate = block.date >= 0 ? row[block.date] : null;
          const ot = cellText(row[block.ot]);
          const nt = [block.nt, block.nt2].map((c) => (c >= 0 ? cellText(row[c]) : '')).filter(Boolean).join('; ');
          const head = monthHeading(rawDate) || (!cellText(rawDate) ? monthHeading(row[block.ot]) : null);
          if (head) { Object.assign(ctx, { month: head.month, year: head.year || ctx.year }); continue; }
          if (HEADERS.ot.test(ot) || HEADERS.nt.test(cellText(row[block.nt])) && HEADERS.date.test(cellText(rawDate))) continue;
          if (!ot && !nt) { if (cellText(rawDate)) blank += 1; continue; }
          const where = `${sheet}, row ${r + 1}`;
          const parts = parseDateParts(rawDate, ctx);
          if (!parts) {
            problems.push(`${where}: ${cellText(rawDate) ? `unrecognised date "${cellText(rawDate)}"` : 'no date'} (${[ot, nt].filter(Boolean).join(' / ')})`);
            continue;
          }
          // Year-less schedules that run from December into January.
          if (!parts.year && lastMonth === 12 && parts.month === 1) rolled += 1;
          lastMonth = parts.month;
          const y = forceYear ? year + rolled : parts.year || year + rolled;
          const date = toKey(new Date(y, parts.month - 1, parts.day));
          if (!isDateKey(date) || Number(date.slice(5, 7)) !== parts.month || Number(date.slice(8)) !== parts.day) {
            problems.push(`${where}: "${cellText(rawDate)}" is not a real calendar date`);
            continue;
          }
          if ([row[block.ot], row[block.nt]].some((v) => v instanceof Date)) {
            problems.push(`${where}: a reading cell was saved by Excel as a date; format it as text`);
            continue;
          }
          const next = { date, oldTestament: ot, newTestament: nt };
          const seen = byDate.get(date);
          if (!seen) byDate.set(date, next);
          else if (seen.oldTestament !== ot || seen.newTestament !== nt) {
            problems.push(`${where}: second, different entry for ${date}; the first one is kept`);
          }
        }
      }
    });
    const entries = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    return { entries, problems, blank };
  }

  async function readWorkbook(file) {
    if (!/\.xlsx$/i.test(file.name)) {
      throw new Error('Please choose an .xlsx file. For .xls or Google Sheets, save or download it as .xlsx first.');
    }
    if (file.size > 10 * 1024 * 1024) throw new Error('This file is larger than 10 MB, which is unexpected for a schedule.');
    try {
      const sheets = await window.readXlsxFile(file);
      if (!sheets.some((s) => s.data.length)) throw new Error('empty');
      return sheets;
    } catch (error) {
      console.error(error);
      throw new Error('The workbook could not be read. It may be empty, damaged or password-protected.');
    }
  }

  Agape.excel = { readWorkbook, detectMapping, buildEntries, parseDateParts, cellText };
})();
