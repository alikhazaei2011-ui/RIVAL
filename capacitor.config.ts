import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alikhazaei.rival',
  appName: 'RIVAL',
  webDir: 'dist',
  // Bundle the interface inside the Android app. Do not load the GitHub Pages website.
  android: {
    allowMixedContent: false,
  },
};

export default config;
