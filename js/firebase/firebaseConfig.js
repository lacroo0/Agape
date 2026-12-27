/** Firebase project configuration.
 *  Replace the placeholder values below with your own Firebase Web App config
 *  from Firebase Console -> Project settings -> General -> Your apps. */
window.Agape = window.Agape || {};

(() => {
  const firebaseConfig = {
    apiKey: 'AIzaSyChqJtHATe5bwRdCyaFwemv4vuBiWfK2O0',
    authDomain: 'agape-3bfe2.firebaseapp.com',
    projectId: 'agape-3bfe2',
    storageBucket: 'agape-3bfe2.firebasestorage.app',
    messagingSenderId: '318591529751',
    appId: '1:318591529751:web:39cefaa85a1251526cfd52',
    measurementId: 'G-LTD189J9Y9',
  };

  function isConfigured() {
    return Boolean(
      firebaseConfig.apiKey
      && !firebaseConfig.apiKey.startsWith('YOUR_')
      && firebaseConfig.projectId
      && !firebaseConfig.projectId.startsWith('YOUR_'),
    );
  }

  Agape.firebaseConfig = {
    config: firebaseConfig,
    isConfigured,
  };
})();
