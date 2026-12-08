import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.alikhazaei.rival',
  appName: 'RIVAL',
  webDir: 'dist',
  // Load the published RIVAL app inside the native Android shell.
  // This keeps the existing Supabase and Google sign-in origin unchanged.
  server: {
    url: 'https://alikhazaei2011-ui.github.io/RIVAL/',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
