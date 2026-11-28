import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.quantpulse.app',
  appName: 'Quant-Pulse',
  webDir: 'dist',
  backgroundColor: '#020617',
  zoomEnabled: false,
  loggingBehavior: 'none',
  server: {
    hostname: 'localhost',
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [],
  },
  android: {
    backgroundColor: '#020617',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
    useLegacyBridge: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
  },
};

export default config;
