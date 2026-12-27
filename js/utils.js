/** Shared helpers. Everything hangs off one `Agape` namespace so the app
 *  runs by double-clicking index.html (ES modules are blocked on file://). */
window.Agape = window.Agape || {};

(() => {
  const pad = (n) => String(n).padStart(2, '0');

  /** Local calendar date as YYYY-MM-DD (never use toISOString: it is UTC). */
  const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const addDays = (key, n) => {
    const d = fromKey(key);
    d.setDate(d.getDate() + n);
    return toKey(d);
  };
  const isDateKey = (s) =>
    typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toKey(fromKey(s)) === s;
  const today = () => toKey(new Date());
  const formatDate = (key, opts = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) =>
    fromKey(key).toLocaleDateString('en-US', opts);

  /** Tiny DOM builder. Text is always inserted as text, so user data cannot inject HTML. */
  const h = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
      else if (name === 'class') node.className = value;
      else if (name === 'value') node.value = value;
      else if (name === 'checked') node.checked = !!value;
      else node.setAttribute(name, value === true ? '' : value);
    }
    node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  };

  const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

  Agape.utils = { toKey, fromKey, addDays, isDateKey, today, formatDate, h, uid, plural };
})();
