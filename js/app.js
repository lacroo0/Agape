/** Bootstraps the app: startup sequence, DB initialization, routing (#section), rendering, theme. */
(() => {
  const { h, today } = Agape.utils;
  const store = Agape.store;
  const ui = Agape.ui;
  const SECTIONS = [['home', 'Home'], ['schedule', 'Schedule'], ['journal', 'Journal'], ['settings', 'Settings']];
  let current = 'home';
  let renderedDay = today();
  let navInitialized = false;

  function applyTheme() {
    const { theme } = store.state.settings;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#17211B' : '#F1F8F2';
    const statusBar = window.Capacitor?.Plugins?.StatusBar;
    if (statusBar && Agape.dbCore?.isNativeAndroid?.()) {
      statusBar.setStyle({ style: theme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
      statusBar.setBackgroundColor({ color: theme === 'dark' ? '#17211B' : '#F1F8F2' }).catch(() => {});
    }
  }

  function showLoading() {
    const main = document.getElementById('main');
    main.replaceChildren(
      h('section', { class: 'card empty', role: 'status', 'aria-live': 'polite' },
        ui.icon('leaf'),
        h('h2', {}, 'Opening Agape…'),
        h('p', { class: 'muted' }, 'Preparing your local reading database.')),
    );
  }

  function showStartupError(error) {
    const main = document.getElementById('main');
    main.replaceChildren(
      h('section', { class: 'card', role: 'alert' },
        h('h2', {}, 'Could not open Agape database'),
        h('p', {}, error?.message || 'An unexpected database error occurred.'),
        h('p', { class: 'muted small' }, 'Your data was not overwritten. Try restarting the app or retrying below.'),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', onclick: () => init() }, 'Retry'))),
    );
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

  async function init() {
    showLoading();
    try {
      await store.load();
    } catch (error) {
      console.error('Startup failed:', error);
      showStartupError(error);
      window.Capacitor?.Plugins?.SplashScreen?.hide?.().catch?.(() => {});
      return;
    }

    if (!navInitialized) {
      navInitialized = true;
      document.getElementById('nav').append(...SECTIONS.map(([id, label]) =>
        h('a', { href: `#${id}`, 'data-section': id }, ui.icon(id), h('span', {}, label))));
      store.subscribe(render);
      window.addEventListener('hashchange', route);
      const rollover = () => { if (today() !== renderedDay) render(); };
      setInterval(rollover, 60000);
      document.addEventListener('visibilitychange', rollover);
    }

    route();
    await Agape.reminders.start();
    window.Capacitor?.Plugins?.SplashScreen?.hide?.().catch?.(() => {});

    if (!Agape.dbCore.isNativeAndroid() && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Service worker not registered', error));
    }
  }

  Agape.app = { render };
  init();
})();
