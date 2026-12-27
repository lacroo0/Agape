/** Daily reminder: uses Capacitor LocalNotifications on Android, browser Notification API on web. */
(() => {
  const { today } = Agape.utils;
  const store = Agape.store;
  const FIRED_KEY = 'agape.reminderFired';
  const DAILY_ID = 1001;
  const TEST_ID = 1002;
  const CHANNEL_ID = 'agape-daily-reminders';

  const isNative = () => Agape.dbCore?.isNativeAndroid?.() && Boolean(window.Capacitor?.Plugins?.LocalNotifications);
  const nativePlugin = () => window.Capacitor?.Plugins?.LocalNotifications;

  let cachedNativePerm = 'prompt';

  async function refreshNativePermission() {
    if (!isNative()) return;
    try {
      const res = await nativePlugin().checkPermissions();
      cachedNativePerm = res?.display === 'granted' ? 'granted' : (res?.display === 'denied' ? 'denied' : 'prompt');
    } catch {
      cachedNativePerm = 'prompt';
    }
  }

  async function ensureAndroidChannel() {
    if (!isNative()) return;
    try {
      await nativePlugin().createChannel({
        id: CHANNEL_ID,
        name: 'Daily Reading Reminders',
        description: 'Daily Bible reading reminders from Agape',
        importance: 4,
        visibility: 1,
      });
    } catch {}
  }

  const notifier = {
    supported: () => (isNative() ? true : 'Notification' in window),
    permission: () => {
      if (isNative()) return cachedNativePerm;
      return 'Notification' in window ? Notification.permission : 'unsupported';
    },
    async request() {
      if (isNative()) {
        const res = await nativePlugin().requestPermissions();
        cachedNativePerm = res?.display === 'granted' ? 'granted' : 'denied';
        return cachedNativePerm;
      }
      return Notification.requestPermission();
    },
    async show(title, body) {
      if (isNative()) {
        await ensureAndroidChannel();
        await nativePlugin().schedule({
          notifications: [{
            id: TEST_ID,
            title,
            body,
            channelId: CHANNEL_ID,
            schedule: { at: new Date(Date.now() + 500), allowWhileIdle: true },
          }],
        });
        return;
      }
      const options = { body, icon: 'assets/icons/agape-logo.png', tag: 'agape-daily' };
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration?.showNotification) await registration.showNotification(title, options);
      else new Notification(title, options);
    },
  };

  function message() {
    const date = today();
    const pending = Agape.stats.assigned(date).filter((t) => !store.isDone(date, t));
    return {
      pending,
      body: pending.length
        ? `Today: ${pending.map((t) => store.entry(date)[t]).join(' and ')}`
        : 'Take a quiet moment with today\'s reading.',
    };
  }

  async function syncSchedule() {
    if (!isNative()) return;
    try {
      await refreshNativePermission();
      await nativePlugin().cancel({ notifications: [{ id: DAILY_ID }] });
      const { enabled, time } = store.state.settings.reminder;
      if (!enabled || cachedNativePerm !== 'granted') return;

      await ensureAndroidChannel();
      const [hour, minute] = time.split(':').map(Number);
      await nativePlugin().schedule({
        notifications: [{
          id: DAILY_ID,
          title: 'Agape reading reminder',
          body: 'Take a quiet moment with today\'s Bible reading.',
          channelId: CHANNEL_ID,
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        }],
      });
    } catch (error) {
      console.error('Failed to sync native reminder schedule:', error);
    }
  }

  let busy = false;
  async function check() {
    if (isNative()) return;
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

  async function start() {
    if (isNative()) {
      await syncSchedule();
      return;
    }
    setInterval(check, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    check();
  }

  Agape.reminders = { notifier, start, check, syncSchedule, refreshNativePermission };
})();
