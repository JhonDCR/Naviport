// La define `npm run build:android -- --api=https://…` al compilar (`ng build --define`); sin ella queda vacía.
declare const NAVIPORT_NATIVE_API_URL: string | undefined;

export const environment = {
  production: true,
  apiUrl: '/api/v1',
  // URL https de la API desplegada para la app Android; si falta, la app lo muestra como error.
  nativeApiUrl: typeof NAVIPORT_NATIVE_API_URL === 'string' ? NAVIPORT_NATIVE_API_URL : '',
  webApiBaseUrl: '/api/v1',
};
