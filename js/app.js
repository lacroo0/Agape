/** Bootstraps the app: routing (#section), rendering, theme, and optional Firebase sync. */
(() => {
  const { h, today } = Agape.utils;
  const store = Agape.store;
  const ui = Agape.ui;
  const SECTIONS = [['home', 'Home'], ['schedule', 'Schedule'], ['journal', 'Journal'], ['settings', 'Settings']];
  let current = 'home';
  let renderedDay = today();

  const THEME_COLORS = { light: '#F1F8F2', parchment: '#FBF7EE', dark: '#17211B' };

  function applyTheme() {
    const { theme } = store.state.settings;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = THEME_COLORS[theme] || THEME_COLORS.light;
  }

  function render() {
    applyTheme();
    renderedDay = today();
    const main = document.getElementById('main');
    main.replaceChildren(...[
      store.loadProblem && h('p', { class: 'notice', role: 'alert' }, store.loadProblem),
      Agape.views[current](),
    ].flat(Infinity).filter(Boolean));
    document.querySelectorAll('#nav a').forEach((a) => {
      if (a.dataset.section === current) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function route() {
    const [section, param] = location.hash.slice(1).split('/');
    const next = Agape.views[section] ? section : 'home';
    if (next === 'schedule' && param) Agape.schedule.select(param);
    const changed = next !== current;
    current = next;
    render();
    if (changed) window.scrollTo(0, 0);
  }

  function init() {
    store.load();
    document.getElementById('nav').append(...SECTIONS.map(([id, label]) =>
      h('a', { href: `#${id}`, 'data-section': id }, ui.icon(id), h('span', {}, label))));
    store.subscribe(render);
    Agape.firebaseSync?.subscribe?.(() => {
      if (current === 'settings') render();
    });
    window.addEventListener('hashchange', route);
    window.addEventListener('storage', (e) => { if (e.key === store.KEY || e.key === null) { store.load(); render(); } });
    const rollover = () => { if (today() !== renderedDay) render(); };
    setInterval(rollover, 60000);
    document.addEventListener('visibilitychange', rollover);
    route();
    Agape.firebaseSync?.init?.();
    Agape.reminders.start();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Service worker not registered', error));
    }
  }

  Agape.app = { render };
  init();
})();
