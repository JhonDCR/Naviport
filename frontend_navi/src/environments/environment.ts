// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

// La define `npm run android:dev -- --api=http://IP-DE-TU-PC:3000/api/v1` al compilar (`ng build --define`).
declare const NAVIPORT_NATIVE_API_URL: string | undefined;

export const environment = {
  production: false,
  apiUrl: 'http://localhost:3000/api/v1',
  // Sin --api, el puente del emulador de Android hacia la PC.
  nativeApiUrl: typeof NAVIPORT_NATIVE_API_URL === 'string' ? NAVIPORT_NATIVE_API_URL : 'http://10.0.2.2:3000/api/v1',
  webApiBaseUrl: 'http://127.0.0.1:3000/api/v1',
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
