/** Daily reminder using browser Notifications and Service Worker when available. */
(() => {
  const { today } = Agape.utils;
  const store = Agape.store;
  const FIRED_KEY = 'agape.reminderFired'; // device state, deliberately not backed up

  const notifier = {
    supported: () => 'Notification' in window,
    permission: () => ('Notification' in window ? Notification.permission : 'unsupported'),
    request: () => Notification.requestPermission(),
    async show(title, body) {
      const options = { body, icon: 'assets/icons/agape-logo.png', tag: 'agape-daily' };
      // Android browsers only allow notifications through a service worker.
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration?.showNotification) await registration.showNotification(title, options);
      else new Notification(title, options);
    },
  };

  function message() {
    const date = today();
    const pending = Agape.stats.assigned(date).filter((t) => !store.isDone(date, t));
    return { pending, body: pending.length
      ? `Today: ${pending.map((t) => store.entry(date)[t]).join(' and ')}`
      : 'Take a quiet moment with today\'s reading.' };
  }

  let busy = false;
  async function check() {
    const { enabled, time, onlyIfPending } = store.state.settings.reminder;
    if (busy || !enabled || notifier.permission() !== 'granted') return;
    const now = new Date();
    const clock = now.toTimeString().slice(0, 5);
    if (clock < time || localStorage.getItem(FIRED_KEY) === today()) return;
    const { pending, body } = message();
    if (onlyIfPending && !pending.length) return;
    busy = true;
    try {
      await notifier.show('Agape reading reminder', body);
      localStorage.setItem(FIRED_KEY, today());
    } catch (error) {
      console.error('Reminder failed', error);
    } finally {
      busy = false;
    }
  }

  function start() {
    setInterval(check, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    check();
  }

  Agape.reminders = { notifier, start, check };
})();
