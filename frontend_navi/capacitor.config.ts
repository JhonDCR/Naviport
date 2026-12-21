import type { CapacitorConfig } from '@capacitor/cli';

/**
 * `npm run android:dev` sincroniza con NAVIPORT_ANDROID_DEV=1: la app habla con la API local por http
 * (10.0.2.2 en el emulador o la IP de la red en un teléfono), así que solo ese build permite tráfico
 * sin cifrar. La versión publicable (`npm run build:android -- --api=https://…`) exige una API https.
 */
const devBuild = process.env['NAVIPORT_ANDROID_DEV'] === '1';

const config: CapacitorConfig = {
  appId: 'ec.naviport.app',
  appName: 'NaviPort',
  webDir: 'www',
  ...(devBuild
    ? {
        server: { androidScheme: 'http', cleartext: true },
        android: { allowMixedContent: true },
      }
    : {}),
};

export default config;
