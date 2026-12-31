/** Firebase Auth & Cloud Firestore sync for Agape (offline-first with localStorage cache). */
window.Agape = window.Agape || {};

(() => {
  const { config, isConfigured } = Agape.firebaseConfig;

  let auth = null;
  let db = null;
  let currentUser = null;
  let unsubscribeSnapshot = null;
  let pushTimer = null;
  let pendingPush = false;
  let pushInFlight = 0;
  let applyingRemote = false;
  let syncState = 'idle'; // 'idle' | 'syncing' | 'synced' | 'error'
  let lastError = '';
  let lastSyncedAt = '';
  const listeners = new Set();

  const notify = () => listeners.forEach((fn) => fn());

  function setStatus(nextState, err = '') {
    syncState = nextState;
    lastError = err;
    if (nextState === 'synced') lastSyncedAt = new Date().toISOString();
    notify();
  }

  function docRef(uid) {
    return db.collection('users').doc(uid).collection('agape').doc('data');
  }

  function hasLocalData(state) {
    return Object.keys(state.schedule || {}).length > 0
      || Object.keys(state.completions || {}).length > 0
      || (state.reflections || []).length > 0;
  }

  async function pushNow(stateSnapshot) {
    if (!db || !currentUser || applyingRemote) return;
    pendingPush = false;
    pushInFlight += 1;
    setStatus('syncing');
    try {
      const payload = JSON.parse(JSON.stringify(stateSnapshot || Agape.store.state));
      await docRef(currentUser.uid).set({
        application: 'Agape',
        version: 1,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        data: payload,
      });
      setStatus('synced');
    } catch (error) {
      console.error('Firebase push failed:', error);
      setStatus('error', error.message || 'Could not sync to Firebase.');
    } finally {
      pushInFlight = Math.max(0, pushInFlight - 1);
    }
  }

  function schedulePush(stateSnapshot) {
    if (!db || !currentUser || applyingRemote) return;
    clearTimeout(pushTimer);
    pendingPush = true;
    setStatus('syncing');
    pushTimer = setTimeout(() => pushNow(stateSnapshot), 400);
  }

  function detachSnapshot() {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    clearTimeout(pushTimer);
    pendingPush = false;
  }

  function attachSnapshot(user) {
    detachSnapshot();
    setStatus('syncing');
    let firstSnap = true;

    unsubscribeSnapshot = docRef(user.uid).onSnapshot(async (doc) => {
      if (doc.metadata?.hasPendingWrites) return;
      if (doc.exists) {
        const remote = doc.data()?.data;
        if (remote && !pendingPush && pushInFlight === 0) {
          applyingRemote = true;
          try {
            Agape.store.applyRemote(remote);
          } catch (error) {
            console.warn('Ignored malformed remote state:', error);
          } finally {
            applyingRemote = false;
          }
        }
        if (!pendingPush && pushInFlight === 0) setStatus('synced');
      } else if (firstSnap) {
        if (hasLocalData(Agape.store.state)) {
          await pushNow(Agape.store.state);
        } else {
          setStatus('synced');
        }
      }
      firstSnap = false;
    }, (error) => {
      console.error('Firestore listener error:', error);
      setStatus('error', error.message || 'Sync listener disconnected.');
    });
  }

  function init() {
    if (!isConfigured() || !window.firebase) return false;
    if (auth && db) return true;

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(config);
      }
      auth = firebase.auth();
      db = firebase.firestore();
      db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

      auth.onAuthStateChanged((user) => {
        currentUser = user || null;
        if (currentUser) {
          attachSnapshot(currentUser);
        } else {
          detachSnapshot();
          setStatus('idle');
        }
        notify();
      });
      return true;
    } catch (error) {
      console.error('Firebase init failed:', error);
      setStatus('error', error.message || 'Firebase initialization failed.');
      return false;
    }
  }

  async function signInWithGoogle() {
    if (!init()) throw new Error('Firebase is not configured yet.');
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      await auth.signInWithPopup(provider);
    } catch (error) {
      if (error?.code === 'auth/popup-blocked') {
        await auth.signInWithRedirect(provider);
      } else {
        throw error;
      }
    }
  }

  async function signOut() {
    if (!auth) return;
    detachSnapshot();
    await auth.signOut();
  }

  Agape.firebaseSync = {
    init,
    signInWithGoogle,
    signOut,
    syncNow: () => pushNow(Agape.store.state),
    schedulePush,
    subscribe: (fn) => listeners.add(fn),
    getStatus: () => ({
      configured: isConfigured(),
      available: Boolean(window.firebase),
      user: currentUser ? { uid: currentUser.uid, email: currentUser.email, name: currentUser.displayName } : null,
      syncState,
      lastError,
      lastSyncedAt,
    }),
  };
})();
