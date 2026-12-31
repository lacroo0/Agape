/** Bootstraps the app: routing (#section), rendering, theme, and optional Firebase sync. */
(() => {
  const { h, today } = Agape.utils;
  const store = Agape.store;
  const ui = Agape.ui;
  const SECTIONS = [['home', 'Home'], ['schedule', 'Schedule'], ['journal', 'Journal'], ['settings', 'Settings']];
  let current = 'home';
  let renderedDay = today();

  const META_COLORS = {
    light: { sage: '#F1F8F2', parchment: '#FBF7EE', galilee: '#F0F6FA', sharon: '#FBF2F4', hyssop: '#F6F3FB', bethlehem: '#FCF9EE', jordan: '#EFF8F7', cinnamon: '#FCF4F0', manna: '#FCF6EC', eden: '#F4F9F0' },
    dark: { sage: '#17211B', parchment: '#1E1913', galilee: '#141D24', sharon: '#21161A', hyssop: '#1A1622', bethlehem: '#1D1A12', jordan: '#141F1E', cinnamon: '#211714', manna: '#1F1811', eden: '#171E14' },
  };

  function applyTheme() {
    const { theme, themeColor = 'sage' } = store.state.settings;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themeColor = themeColor;
    const palette = META_COLORS[theme] || META_COLORS.light;
    document.querySelector('meta[name="theme-color"]').content = palette[themeColor] || palette.sage;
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
    if (changed) {
      const main = document.getElementById('main');
      main.classList.add('page-enter');
      setTimeout(() => main.classList.remove('page-enter'), 260);
      window.scrollTo(0, 0);
    }
  }

  function init() {
    store.load();
    document.querySelector('.brand')?.addEventListener('click', (e) => {
      ui.celebrate(e.currentTarget);
      ui.toast('Keep growing in faith, one day at a time.');
    });
    document.getElementById('nav').append(...SECTIONS.map(([id, label]) =>
      h('a', { href: `#${id}`, 'data-section': id }, ui.icon(id), h('span', {}, label))));
    store.subscribe(render);
    let lastSyncUid = Agape.firebaseSync?.getStatus?.().user?.uid || null;
    Agape.firebaseSync?.subscribe?.(() => {
      const nextUid = Agape.firebaseSync?.getStatus?.().user?.uid || null;
      if (nextUid !== lastSyncUid) {
        lastSyncUid = nextUid;
        if (current === 'settings') render();
      } else if (current === 'settings') {
        Agape.settings?.updateSyncStatus?.();
      }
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
