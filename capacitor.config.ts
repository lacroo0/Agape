import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.agape.bibletracker',
  appName: 'Agape',
  webDir: 'www',
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#F1F8F2',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#F1F8F2',
    },
    LocalNotifications: {
      iconColor: '#355E45',
    },
  },
};

export default config;
